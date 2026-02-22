import React, { useState, useEffect, useRef, useCallback } from 'react';
import HandTracker from './components/HandTracker';
import DrawingCanvas from './components/DrawingCanvas';
import Toolbar, { ToolType } from './components/Toolbar';
import VideoGenerator from './components/VideoGenerator';
import { Shape, Point, distance, snapToGrid, findNearestSnapPoint, getSnapPoints, recognizeShape } from './utils/geometry';
import { exportToDXF } from './utils/dxfExport';
import { KalmanFilter } from './utils/kalman';
import { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { v4 as uuidv4 } from 'uuid';
import { AnimatePresence } from 'motion/react';

function App() {
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [history, setHistory] = useState<Shape[][]>([[]]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [currentShape, setCurrentShape] = useState<Shape | null>(null);
  const [cursorPosition, setCursorPosition] = useState<Point | null>(null);
  const [isPinching, setIsPinching] = useState(false);
  const [activeTool, setActiveTool] = useState<ToolType>('cursor');
  const [activeColor, setActiveColor] = useState<string>('#FFFFFF');
  const [strokeWidth, setStrokeWidth] = useState<number>(2);
  const [showGrid, setShowGrid] = useState(true);
  const [gridSize, setGridSize] = useState(50);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHandReady, setIsHandReady] = useState(false);
  const [isVideoGeneratorOpen, setIsVideoGeneratorOpen] = useState(false);
  
  // Zoom and Pan state
  const [stageScale, setStageScale] = useState(1);
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });
  const prevHandPos = useRef<Point | null>(null);
  const prevPalmPos = useRef<Point | null>(null);
  const [activeSnapPoint, setActiveSnapPoint] = useState<Point | null>(null);

  // Memoize all snap points to avoid recalculating them every frame
  const allSnapPoints = React.useMemo<Point[]>(() => {
    return shapes.flatMap(shape => getSnapPoints(shape));
  }, [shapes]);

  // Kalman filters for smoothing cursor movement
  // R (measurement noise) - higher = more smoothing, more lag
  // Q (process noise) - higher = more responsive, more jitter
  const kalmanX = useRef(new KalmanFilter(0.005, 0.2));
  const kalmanY = useRef(new KalmanFilter(0.005, 0.2));
  
  // Pinch state tracking for hysteresis
  const pinchState = useRef(false);

  // Resize observer for canvas
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setCanvasSize({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight,
        });
      }
    };

    window.addEventListener('resize', updateSize);
    updateSize();

    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const handleLandmarks = useCallback((landmarks: NormalizedLandmark[]) => {
    if (!landmarks || landmarks.length === 0) return;

    // Index finger tip (8)
    const indexTip = landmarks[8];
    // Thumb tip (4)
    const thumbTip = landmarks[4];

    // Calculate raw cursor position (mapped to canvas)
    // Flip x because webcam is mirrored visually
    const rawX = (1 - indexTip.x) * canvasSize.width;
    const rawY = indexTip.y * canvasSize.height;
    
    // Calculate Palm Center (Average of Wrist[0], Index MCP[5], Pinky MCP[17])
    // This provides a stable reference point for hand movement speed
    const palmX = (1 - (landmarks[0].x + landmarks[5].x + landmarks[17].x) / 3) * canvasSize.width;
    const palmY = ((landmarks[0].y + landmarks[5].y + landmarks[17].y) / 3) * canvasSize.height;
    const currentPalmPos = { x: palmX, y: palmY };
    
    // Calculate palm speed
    let palmSpeed = 0;
    if (prevPalmPos.current) {
      palmSpeed = distance(currentPalmPos, prevPalmPos.current);
    }
    prevPalmPos.current = currentPalmPos;

    // Dynamic smoothing based on pinch state AND palm stability
    // Base values - tuned for low latency
    let targetR = 0.005;
    let targetQ = 0.2;

    if (isPinching) {
      // Drawing mode: Slightly more smoothing for precision, but keep it responsive
      targetR = 0.02;
      targetQ = 0.1;
    }

    // Modulate based on palm speed (stability)
    // Only add extra smoothing if the hand is EXTREMELY still
    if (palmSpeed < 1.0) {
      targetR *= 1.5; 
      targetQ *= 0.8;
    } else if (palmSpeed > 10.0) {
      // Fast movement: prioritize zero lag
      targetR *= 0.5;
      targetQ *= 2.0;
    }

    kalmanX.current.R = targetR;
    kalmanX.current.Q = targetQ;
    kalmanY.current.R = targetR;
    kalmanY.current.Q = targetQ;

    // Apply Kalman filter for smoothing
    const smoothX = kalmanX.current.filter(rawX);
    const smoothY = kalmanY.current.filter(rawY);
    
    let screenPoint: Point = { x: smoothX, y: smoothY };
    
    // Transform screen point to world point for drawing
    const worldPoint: Point = {
      x: (screenPoint.x - stagePos.x) / stageScale,
      y: (screenPoint.y - stagePos.y) / stageScale,
    };

    // Check for object snap
    // Threshold in world units. 15px screen units / scale
    const SNAP_THRESHOLD = 15 / stageScale;
    
    // Optimized snap check using memoized points
    let snapPoint: Point | null = null;
    let minDistance = SNAP_THRESHOLD;
    for (const sp of allSnapPoints) {
      const d = distance(worldPoint, sp);
      if (d < minDistance) {
        minDistance = d;
        snapPoint = sp;
      }
    }
    
    // Effective point for drawing (snap > grid > raw)
    let effectivePoint = worldPoint;
    if (snapPoint) {
      effectivePoint = snapPoint;
      setActiveSnapPoint(snapPoint);
    } else {
      setActiveSnapPoint(null);
      if (showGrid) {
        effectivePoint = snapToGrid(worldPoint, gridSize);
      }
    }

    setCursorPosition(screenPoint);

    // Calculate pinch distance (normalized)
    const pinchDist = Math.sqrt(
      Math.pow(indexTip.x - thumbTip.x, 2) + Math.pow(indexTip.y - thumbTip.y, 2)
    );

    // Hysteresis for pinch detection
    const PINCH_THRESHOLD_ENGAGE = 0.03;
    const PINCH_THRESHOLD_RELEASE = 0.05;

    let isPinchingNow = pinchState.current;

    if (!isPinchingNow && pinchDist < PINCH_THRESHOLD_ENGAGE) {
      isPinchingNow = true;
    } else if (isPinchingNow && pinchDist > PINCH_THRESHOLD_RELEASE) {
      isPinchingNow = false;
    }
    
    pinchState.current = isPinchingNow;
    setIsPinching(isPinchingNow);

    // Tool Logic
    if (activeTool === 'pan') {
      if (isPinchingNow) {
        if (prevHandPos.current) {
          const dx = screenPoint.x - prevHandPos.current.x;
          const dy = screenPoint.y - prevHandPos.current.y;
          setStagePos(prev => ({ x: prev.x + dx, y: prev.y + dy }));
        }
        prevHandPos.current = screenPoint;
      } else {
        prevHandPos.current = null;
      }
    } else if (activeTool !== 'cursor') {
      // Drawing tools
      if (isPinchingNow) {
        // Pinching: Either start drawing or continue drawing
        if (!currentShape) {
          // Start drawing
          const startPoint = effectivePoint;
          const newShape: Shape = {
            id: uuidv4(),
            type: activeTool as 'line' | 'circle' | 'rect' | 'polygon' | 'pencil' | 'arc',
            points: [startPoint, startPoint], // Start and end are same initially
            color: activeColor,
            strokeWidth: strokeWidth / stageScale, 
            sides: activeTool === 'polygon' ? 6 : undefined, 
          };
          setCurrentShape(newShape);
        } else {
          // Continue drawing (update end point)
          const endPoint = effectivePoint;
          setCurrentShape((prev) => {
            if (!prev) return null;
            
            if (prev.type === 'pencil' || prev.type === 'arc') {
              const lastPoint = prev.points[prev.points.length - 1];
              if (distance(lastPoint, worldPoint) > 5 / stageScale) {
                 return {
                   ...prev,
                   points: [...prev.points, worldPoint],
                 };
              }
              return prev;
            } else {
              return {
                ...prev,
                points: [prev.points[0], endPoint],
              };
            }
          });
        }
      } else {
        // Not pinching
        if (currentShape) {
          // Just finished drawing
          let finalShape = currentShape;
          
          if (currentShape.type === 'arc' && currentShape.points.length > 3) {
            const pts = currentShape.points;
            const start = pts[0];
            const end = pts[pts.length - 1];
            const mid = pts[Math.floor(pts.length / 2)];
            finalShape = {
              ...currentShape,
              points: [start, mid, end],
            };
          } else if (currentShape.type === 'pencil') {
            // Try to recognize shape
            const recognized = recognizeShape(currentShape.points);
            if (recognized) {
              finalShape = {
                ...currentShape,
                type: recognized.type,
                points: recognized.points,
              };
            }
          }
          
          const newShapes = [...shapes, finalShape];
          setShapes(newShapes);
          
          const newHistory = history.slice(0, historyIndex + 1);
          newHistory.push(newShapes);
          setHistory(newHistory);
          setHistoryIndex(newHistory.length - 1);
          
          setCurrentShape(null);
        }
      }
    }
  }, [canvasSize, activeTool, currentShape, showGrid, gridSize, activeColor, stagePos, stageScale, strokeWidth, shapes, history, historyIndex, allSnapPoints, isPinching]);

  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setShapes(history[newIndex]);
    }
  }, [history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setShapes(history[newIndex]);
    }
  }, [history, historyIndex]);

  const handleClear = () => {
    setShapes([]);
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push([]);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };
  
  const handleExport = () => {
    const dxfString = exportToDXF(shapes);
    const blob = new Blob([dxfString], { type: 'application/dxf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'drawing.dxf';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleZoomIn = () => setStageScale(prev => Math.min(prev * 1.2, 5));
  const handleZoomOut = () => setStageScale(prev => Math.max(prev / 1.2, 0.2));
  const handleResetZoom = () => {
    setStageScale(1);
    setStagePos({ x: 0, y: 0 });
  };

  return (
    <div className="flex h-screen w-screen bg-neutral-950 text-white overflow-hidden font-sans">
      {/* Sidebar / Toolbar */}
      <div className="absolute left-4 top-4 z-50 flex flex-col gap-4">
        <div className="bg-black/50 backdrop-blur-md p-4 rounded-xl border border-white/10 shadow-xl">
          <h1 className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent mb-1">
            Gesture CAD
          </h1>
          <p className="text-xs text-white/50">
            Pinch to draw. Release to finish.
          </p>
        </div>
        
        <Toolbar
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          activeColor={activeColor}
          onSelectColor={setActiveColor}
          strokeWidth={strokeWidth}
          onStrokeWidthChange={setStrokeWidth}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={historyIndex > 0}
          canRedo={historyIndex < history.length - 1}
          onClear={handleClear}
          onExport={handleExport}
          onOpenVideoGenerator={() => setIsVideoGeneratorOpen(true)}
          onToggleGrid={() => setShowGrid(!showGrid)}
          showGrid={showGrid}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetZoom={handleResetZoom}
        />

        {/* Webcam Preview */}
        <div className="w-48 overflow-hidden rounded-xl border border-white/10 shadow-xl bg-black">
           <HandTracker onLandmarks={handleLandmarks} onReady={() => setIsHandReady(true)} />
           {!isHandReady && (
             <div className="absolute inset-0 flex items-center justify-center bg-black/80 text-xs text-white/50">
               Loading Model...
             </div>
           )}
        </div>
      </div>

      {/* Main Canvas Area */}
      <div ref={containerRef} className="flex-1 relative bg-neutral-900">
        <DrawingCanvas
          width={canvasSize.width}
          height={canvasSize.height}
          shapes={shapes}
          currentShape={currentShape}
          cursorPosition={cursorPosition}
          isPinching={isPinching}
          showGrid={showGrid}
          gridSize={gridSize}
          scale={stageScale}
          stagePos={stagePos}
          snapPoint={activeSnapPoint}
        />
      </div>

      <AnimatePresence>
        {isVideoGeneratorOpen && (
          <VideoGenerator onClose={() => setIsVideoGeneratorOpen(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
