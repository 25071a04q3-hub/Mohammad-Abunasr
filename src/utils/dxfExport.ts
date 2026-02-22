import { Shape, getArcParams } from './geometry';

export const exportToDXF = (shapes: Shape[]): string => {
  let dxf = '';
  
  // Header
  dxf += '0\nSECTION\n2\nHEADER\n0\nENDSEC\n';
  
  // Tables
  dxf += '0\nSECTION\n2\nTABLES\n0\nENDSEC\n';
  
  // Blocks
  dxf += '0\nSECTION\n2\nBLOCKS\n0\nENDSEC\n';
  
  // Entities
  dxf += '0\nSECTION\n2\nENTITIES\n';

  shapes.forEach((shape) => {
    if (shape.type === 'line') {
      dxf += '0\nLINE\n';
      dxf += '8\n0\n'; // Layer 0
      dxf += `10\n${shape.points[0].x}\n`; // Start X
      dxf += `20\n${shape.points[0].y}\n`; // Start Y
      dxf += `11\n${shape.points[1].x}\n`; // End X
      dxf += `21\n${shape.points[1].y}\n`; // End Y
    } else if (shape.type === 'circle') {
      const center = shape.points[0];
      const radiusPoint = shape.points[1];
      const radius = Math.sqrt(
        Math.pow(radiusPoint.x - center.x, 2) +
        Math.pow(radiusPoint.y - center.y, 2)
      );
      dxf += '0\nCIRCLE\n';
      dxf += '8\n0\n';
      dxf += `10\n${center.x}\n`; // Center X
      dxf += `20\n${center.y}\n`; // Center Y
      dxf += `40\n${radius}\n`; // Radius
    } else if (shape.type === 'arc') {
      const params = getArcParams(shape.points[0], shape.points[1], shape.points[2]);
      if (params) {
        const { center, radius, startAngle, endAngle, midAngle } = params;
        // DXF angles are in degrees, counter-clockwise from X-axis
        let startDeg = (startAngle * 180) / Math.PI;
        let endDeg = (endAngle * 180) / Math.PI;
        let midDeg = (midAngle * 180) / Math.PI;

        // Normalize angles to 0-360
        if (startDeg < 0) startDeg += 360;
        if (endDeg < 0) endDeg += 360;
        if (midDeg < 0) midDeg += 360;

        let isCCW = false;
        if (startDeg < endDeg) {
          if (midDeg > startDeg && midDeg < endDeg) isCCW = true;
        } else {
          // Wrap around case (e.g. 350 to 10)
          if (midDeg > startDeg || midDeg < endDeg) isCCW = true;
        }

        if (!isCCW) {
           const temp = startDeg;
           startDeg = endDeg;
           endDeg = temp;
        }

        dxf += '0\nARC\n';
        dxf += '8\n0\n';
        dxf += `10\n${center.x}\n`;
        dxf += `20\n${center.y}\n`;
        dxf += `40\n${radius}\n`;
        dxf += `50\n${startDeg}\n`;
        dxf += `51\n${endDeg}\n`;
      }
    } else if (shape.type === 'rect') {
      const p1 = shape.points[0];
      const p2 = shape.points[1];
      const minX = Math.min(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y);
      const maxX = Math.max(p1.x, p2.x);
      const maxY = Math.max(p1.y, p2.y);
      
      // Draw as a POLYLINE (closed)
      dxf += '0\nLWPOLYLINE\n';
      dxf += '8\n0\n';
      dxf += '90\n4\n'; // Number of vertices
      dxf += '70\n1\n'; // Closed flag (1 = closed)
      
      dxf += `10\n${minX}\n20\n${minY}\n`;
      dxf += `10\n${maxX}\n20\n${minY}\n`;
      dxf += `10\n${maxX}\n20\n${maxY}\n`;
      dxf += `10\n${minX}\n20\n${maxY}\n`;
    } else if (shape.type === 'polygon') {
      const center = shape.points[0];
      const radiusPoint = shape.points[1];
      const sides = shape.sides || 5;
      const radius = Math.sqrt(
        Math.pow(radiusPoint.x - center.x, 2) +
        Math.pow(radiusPoint.y - center.y, 2)
      );
      
      dxf += '0\nLWPOLYLINE\n';
      dxf += '8\n0\n';
      dxf += `90\n${sides}\n`; // Number of vertices
      dxf += '70\n1\n'; // Closed flag
      
      for (let i = 0; i < sides; i++) {
        const angle = (i * 2 * Math.PI) / sides;
        // Align first vertex with the radius point direction? 
        // For simplicity, just start from 0 or align with radius vector.
        // Let's align with the radius point vector to match visual rotation.
        const baseAngle = Math.atan2(radiusPoint.y - center.y, radiusPoint.x - center.x);
        const x = center.x + radius * Math.cos(baseAngle + angle);
        const y = center.y + radius * Math.sin(baseAngle + angle);
        dxf += `10\n${x}\n20\n${y}\n`;
      }
    } else if (shape.type === 'pencil') {
      dxf += '0\nLWPOLYLINE\n';
      dxf += '8\n0\n';
      dxf += `90\n${shape.points.length}\n`; // Number of vertices
      dxf += '70\n0\n'; // Open flag
      
      shape.points.forEach(p => {
        dxf += `10\n${p.x}\n20\n${p.y}\n`;
      });
    }
  });

  dxf += '0\nENDSEC\n';
  dxf += '0\nEOF\n';

  return dxf;
};
