import React, { useRef, useEffect } from 'react';
import { Stage, Layer, Line, Circle, Rect, Group, RegularPolygon, Arc } from 'react-konva';
import { Shape, Point, getArcParams } from '../utils/geometry';

interface DrawingCanvasProps {
  width: number;
  height: number;
  shapes: Shape[];
  currentShape: Shape | null;
  cursorPosition: Point | null;
  isPinching: boolean;
  showGrid: boolean;
  gridSize: number;
  scale: number;
  stagePos: { x: number; y: number };
  snapPoint: Point | null;
}

const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  width,
  height,
  shapes,
  currentShape,
  cursorPosition,
  isPinching,
  showGrid,
  gridSize,
  scale,
  stagePos,
  snapPoint,
}) => {
  const stageRef = useRef<any>(null);

  // Grid generation - Memoized to prevent recalculation on every cursor move
  const gridLines = React.useMemo(() => {
    if (!showGrid) return [];
    const lines = [];
    const startX = Math.floor((-stagePos.x / scale) / gridSize) * gridSize - gridSize;
    const startY = Math.floor((-stagePos.y / scale) / gridSize) * gridSize - gridSize;
    const endX = startX + (width / scale) + 2 * gridSize;
    const endY = startY + (height / scale) + 2 * gridSize;

    for (let i = startX; i < endX; i += gridSize) {
      lines.push(
        <Line
          key={`v-${i}`}
          points={[i, startY, i, endY]}
          stroke="rgba(255, 255, 255, 0.1)"
          strokeWidth={1 / scale}
        />
      );
    }
    for (let i = startY; i < endY; i += gridSize) {
      lines.push(
        <Line
          key={`h-${i}`}
          points={[startX, i, endX, i]}
          stroke="rgba(255, 255, 255, 0.1)"
          strokeWidth={1 / scale}
        />
      );
    }
    return lines;
  }, [showGrid, stagePos, scale, gridSize, width, height]);

  const renderShape = (shape: Shape, isPreview: boolean = false) => {
    const commonProps = {
      stroke: shape.color,
      strokeWidth: shape.strokeWidth, // This is defined in world units, so it scales up when zoomed in
      dash: isPreview ? [10 / scale, 5 / scale] : undefined,
    };

    if (shape.type === 'line') {
      return (
        <Line
          key={shape.id}
          points={[shape.points[0].x, shape.points[0].y, shape.points[1].x, shape.points[1].y]}
          lineCap="round"
          lineJoin="round"
          {...commonProps}
        />
      );
    } else if (shape.type === 'circle') {
      const center = shape.points[0];
      const radiusPoint = shape.points[1];
      const radius = Math.sqrt(
        Math.pow(radiusPoint.x - center.x, 2) + Math.pow(radiusPoint.y - center.y, 2)
      );
      return (
        <Circle
          key={shape.id}
          x={center.x}
          y={center.y}
          radius={radius}
          {...commonProps}
        />
      );
    } else if (shape.type === 'rect') {
      const p1 = shape.points[0];
      const p2 = shape.points[1];
      return (
        <Rect
          key={shape.id}
          x={Math.min(p1.x, p2.x)}
          y={Math.min(p1.y, p2.y)}
          width={Math.abs(p2.x - p1.x)}
          height={Math.abs(p2.y - p1.y)}
          {...commonProps}
        />
      );
    } else if (shape.type === 'polygon') {
      const center = shape.points[0];
      const radiusPoint = shape.points[1];
      const radius = Math.sqrt(
        Math.pow(radiusPoint.x - center.x, 2) + Math.pow(radiusPoint.y - center.y, 2)
      );
      // Calculate rotation based on radius point
      const rotation = (Math.atan2(radiusPoint.y - center.y, radiusPoint.x - center.x) * 180) / Math.PI;
      
      return (
        <RegularPolygon
          key={shape.id}
          x={center.x}
          y={center.y}
          sides={shape.sides || 5}
          radius={radius}
          rotation={rotation}
          {...commonProps}
        />
      );
    } else if (shape.type === 'arc') {
      // If we have many points, it's being drawn (preview as pencil)
      if (shape.points.length > 3) {
        const points = shape.points.flatMap(p => [p.x, p.y]);
        return (
          <Line
            key={shape.id}
            points={points}
            lineCap="round"
            lineJoin="round"
            tension={0.5}
            {...commonProps}
          />
        );
      }

      const params = getArcParams(shape.points[0], shape.points[1], shape.points[2]);
      if (params) {
        const { center, radius, startAngle, endAngle, midAngle } = params;
        // Konva Arc angles are in degrees
        let startDeg = (startAngle * 180) / Math.PI;
        let endDeg = (endAngle * 180) / Math.PI;
        let midDeg = (midAngle * 180) / Math.PI;
        
        // Normalize angles
        if (startDeg < 0) startDeg += 360;
        if (endDeg < 0) endDeg += 360;
        if (midDeg < 0) midDeg += 360;

        // Calculate sweep angle
        let isCCW = false;
        if (startDeg < endDeg) {
          if (midDeg > startDeg && midDeg < endDeg) isCCW = true;
        } else {
          if (midDeg > startDeg || midDeg < endDeg) isCCW = true;
        }
        
        let angle = endDeg - startDeg;
        if (isCCW) {
           if (angle < 0) angle += 360;
        } else {
           if (angle > 0) angle -= 360;
        }

        return (
          <Arc
            key={shape.id}
            x={center.x}
            y={center.y}
            innerRadius={radius}
            outerRadius={radius}
            angle={angle}
            rotation={startDeg}
            lineCap="round"
            lineJoin="round"
            {...commonProps}
          />
        );
      } else {
        // Fallback to line if collinear
        return (
          <Line
            key={shape.id}
            points={[shape.points[0].x, shape.points[0].y, shape.points[2].x, shape.points[2].y]}
            lineCap="round"
            lineJoin="round"
            {...commonProps}
          />
        );
      }
    } else if (shape.type === 'pencil') {
      const points = shape.points.flatMap(p => [p.x, p.y]);
      return (
        <Line
          key={shape.id}
          points={points}
          lineCap="round"
          lineJoin="round"
          tension={0.5} // Smooth curve
          {...commonProps}
        />
      );
    }
    return null;
  };

  const renderedShapes = React.useMemo(() => {
    return shapes.map((shape) => renderShape(shape));
  }, [shapes, scale]); // Re-render if shapes or scale change (scale affects strokeWidth if not handled otherwise)

  return (
    <Stage width={width} height={height} className="bg-neutral-900 rounded-xl overflow-hidden shadow-2xl border border-white/10">
      <Layer>
        <Group scaleX={scale} scaleY={scale} x={stagePos.x} y={stagePos.y}>
          {/* Grid */}
          {gridLines}

          {/* Existing Shapes */}
          {renderedShapes}

          {/* Current Shape (Preview) */}
          {currentShape && (
            <Group>
              {renderShape(currentShape, true)}
            </Group>
          )}
          
          {/* Snap Indicator */}
          {snapPoint && (
            <Rect
              x={snapPoint.x - 5 / scale}
              y={snapPoint.y - 5 / scale}
              width={10 / scale}
              height={10 / scale}
              stroke="#F59E0B" // Yellow/Orange
              strokeWidth={2 / scale}
              rotation={45} // Diamond shape
            />
          )}
        </Group>

        {/* Cursor - Drawn in screen coordinates (not transformed) */}
        {cursorPosition && (
          <Group x={cursorPosition.x} y={cursorPosition.y}>
            {/* Pulsing Ring for feedback */}
            {(snapPoint || isPinching) && (
              <Circle
                radius={isPinching ? 15 : 18}
                stroke={snapPoint ? '#F59E0B' : '#10B981'}
                strokeWidth={1}
                opacity={0.6}
                scaleX={1 + 0.2 * Math.sin(Date.now() / 150)}
                scaleY={1 + 0.2 * Math.sin(Date.now() / 150)}
              />
            )}

            {/* Main Cursor Body */}
            <Circle
              radius={isPinching ? 6 : 4}
              fill={isPinching ? '#10B981' : (snapPoint ? '#F59E0B' : 'transparent')} 
              stroke={snapPoint ? '#F59E0B' : (isPinching ? '#10B981' : '#F43F5E')}
              strokeWidth={2}
            />
            
            {/* Crosshairs */}
            <Line
              points={[-20, 0, 20, 0]}
              stroke={snapPoint ? '#F59E0B' : (isPinching ? '#10B981' : '#F43F5E')}
              strokeWidth={1}
              opacity={0.8}
            />
            <Line
              points={[0, -20, 0, 20]}
              stroke={snapPoint ? '#F59E0B' : (isPinching ? '#10B981' : '#F43F5E')}
              strokeWidth={1}
              opacity={0.8}
            />
          </Group>
        )}
      </Layer>
    </Stage>
  );
};

export default DrawingCanvas;
