
export interface Point {
  x: number;
  y: number;
}

export interface Shape {
  id: string;
  type: 'line' | 'circle' | 'rect' | 'polygon' | 'pencil' | 'arc';
  points: Point[]; // For line/rect: [start, end]. For circle/polygon: [center, radiusPoint]. For pencil: [p1, p2, ...]. For arc: [start, mid, end]
  color: string;
  strokeWidth: number;
  sides?: number; // For polygon
}

export const distance = (p1: Point, p2: Point): number => {
  return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
};

export const snapToGrid = (point: Point, gridSize: number): Point => {
  return {
    x: Math.round(point.x / gridSize) * gridSize,
    y: Math.round(point.y / gridSize) * gridSize,
  };
};

export const getMidPoint = (p1: Point, p2: Point): Point => {
  return {
    x: (p1.x + p2.x) / 2,
    y: (p1.y + p2.y) / 2,
  };
};

export const getArcParams = (p1: Point, p2: Point, p3: Point) => {
  const x1 = p1.x, y1 = p1.y;
  const x2 = p2.x, y2 = p2.y;
  const x3 = p3.x, y3 = p3.y;

  const D = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
  
  // Collinear check
  if (Math.abs(D) < 0.001) return null;

  const centerX = ((x1 * x1 + y1 * y1) * (y2 - y3) + (x2 * x2 + y2 * y2) * (y3 - y1) + (x3 * x3 + y3 * y3) * (y1 - y2)) / D;
  const centerY = ((x1 * x1 + y1 * y1) * (x3 - x2) + (x2 * x2 + y2 * y2) * (x1 - x3) + (x3 * x3 + y3 * y3) * (x2 - x1)) / D;

  const center = { x: centerX, y: centerY };
  const radius = distance(center, p1);

  const startAngle = Math.atan2(p1.y - centerY, p1.x - centerX);
  const midAngle = Math.atan2(p2.y - centerY, p2.x - centerX);
  const endAngle = Math.atan2(p3.y - centerY, p3.x - centerX);

  return { center, radius, startAngle, midAngle, endAngle };
};

export const getSnapPoints = (shape: Shape): Point[] => {
  const points: Point[] = [];
  
  if (shape.type === 'line') {
    points.push(shape.points[0]); // Start
    points.push(shape.points[1]); // End
    points.push(getMidPoint(shape.points[0], shape.points[1])); // Mid
  } else if (shape.type === 'rect') {
    const p1 = shape.points[0];
    const p2 = shape.points[1];
    const minX = Math.min(p1.x, p2.x);
    const maxX = Math.max(p1.x, p2.x);
    const minY = Math.min(p1.y, p2.y);
    const maxY = Math.max(p1.y, p2.y);
    
    // Corners
    points.push({ x: minX, y: minY });
    points.push({ x: maxX, y: minY });
    points.push({ x: maxX, y: maxY });
    points.push({ x: minX, y: maxY });
    
    // Midpoints
    points.push({ x: (minX + maxX) / 2, y: minY });
    points.push({ x: maxX, y: (minY + maxY) / 2 });
    points.push({ x: (minX + maxX) / 2, y: maxY });
    points.push({ x: minX, y: (minY + maxY) / 2 });
    
    // Center
    points.push({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 });
  } else if (shape.type === 'circle') {
    const center = shape.points[0];
    const radiusPoint = shape.points[1];
    const radius = distance(center, radiusPoint);
    
    points.push(center);
    points.push({ x: center.x + radius, y: center.y });
    points.push({ x: center.x - radius, y: center.y });
    points.push({ x: center.x, y: center.y + radius });
    points.push({ x: center.x, y: center.y - radius });
  } else if (shape.type === 'polygon') {
    const center = shape.points[0];
    const radiusPoint = shape.points[1];
    const sides = shape.sides || 6;
    const radius = distance(center, radiusPoint);
    const baseAngle = Math.atan2(radiusPoint.y - center.y, radiusPoint.x - center.x);
    
    points.push(center);
    
    for (let i = 0; i < sides; i++) {
      const angle = baseAngle + (i * 2 * Math.PI) / sides;
      points.push({
        x: center.x + radius * Math.cos(angle),
        y: center.y + radius * Math.sin(angle),
      });
    }
  } else if (shape.type === 'pencil') {
    if (shape.points.length > 0) {
      points.push(shape.points[0]);
      points.push(shape.points[shape.points.length - 1]);
    }
  } else if (shape.type === 'arc') {
    points.push(shape.points[0]); // Start
    points.push(shape.points[1]); // Mid
    points.push(shape.points[2]); // End
  }
  
  return points;
};

export const findNearestSnapPoint = (point: Point, shapes: Shape[], threshold: number): Point | null => {
  let nearestPoint: Point | null = null;
  let minDistance = threshold;

  shapes.forEach(shape => {
    const snapPoints = getSnapPoints(shape);
    snapPoints.forEach(sp => {
      const d = distance(point, sp);
      if (d < minDistance) {
        minDistance = d;
        nearestPoint = sp;
      }
    });
  });

  return nearestPoint;
};

export const recognizeShape = (points: Point[]): { type: 'line' | 'circle' | 'rect', points: Point[] } | null => {
  if (points.length < 5) return null;

  const start = points[0];
  const end = points[points.length - 1];
  const totalLen = points.reduce((acc, p, i) => i > 0 ? acc + distance(points[i-1], p) : 0, 0);
  const directLen = distance(start, end);

  // 1. Line Recognition
  // If the path length is close to the direct distance (within 20%)
  if (totalLen < directLen * 1.2) {
    return { type: 'line', points: [start, end] };
  }

  // Bounding Box
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const width = maxX - minX;
  const height = maxY - minY;
  
  // Check if closed (start and end are close relative to total length)
  const isClosed = distance(start, end) < (totalLen * 0.25);

  if (isClosed) {
    // 2. Circle Recognition
    // Aspect ratio close to 1
    const aspectRatio = width / height;
    if (aspectRatio > 0.7 && aspectRatio < 1.3) {
      // Check variance from center
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;
      const center = { x: centerX, y: centerY };
      const avgRadius = (width + height) / 4;
      
      let error = 0;
      for (const p of points) {
        error += Math.abs(distance(p, center) - avgRadius);
      }
      error /= points.length;
      
      // If average error is less than 20% of radius
      if (error < avgRadius * 0.25) {
         return { type: 'circle', points: [center, { x: centerX + avgRadius, y: centerY }] };
      }
    }

    // 3. Rectangle Recognition
    // Check if points are close to the bbox borders
    // Heuristic: Total length should be close to perimeter (2w + 2h)
    const perimeter = 2 * (width + height);
    if (Math.abs(totalLen - perimeter) < perimeter * 0.25) {
       return { type: 'rect', points: [{x: minX, y: minY}, {x: maxX, y: maxY}] };
    }
  }

  return null;
};
