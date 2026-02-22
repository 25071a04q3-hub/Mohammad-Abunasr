import React from 'react';
import { MousePointer2, Minus, Circle, Square, Trash2, Download, Grid3X3, Hexagon, PenTool, Hand, ZoomIn, ZoomOut, RotateCcw, Move, Undo2, Redo2, Video } from 'lucide-react';
import clsx from 'clsx';

export type ToolType = 'cursor' | 'line' | 'circle' | 'rect' | 'polygon' | 'pencil' | 'pan' | 'arc';

interface ToolbarProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  activeColor: string;
  onSelectColor: (color: string) => void;
  strokeWidth: number;
  onStrokeWidthChange: (width: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onExport: () => void;
  onOpenVideoGenerator: () => void;
  onToggleGrid: () => void;
  showGrid: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

const Toolbar: React.FC<ToolbarProps> = ({
  activeTool,
  onSelectTool,
  activeColor,
  onSelectColor,
  strokeWidth,
  onStrokeWidthChange,
  onUndo,
  onRedo,
  onClear,
  onExport,
  onOpenVideoGenerator,
  onToggleGrid,
  showGrid,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  canUndo = false,
  canRedo = false,
}) => {
  const tools = [
    { id: 'cursor', icon: MousePointer2, label: 'Select' },
    { id: 'pan', icon: Hand, label: 'Pan' },
    { id: 'line', icon: Minus, label: 'Line' },
    { id: 'arc', icon: Move, label: 'Arc' }, // Using Move icon as placeholder for Arc/Curve
    { id: 'circle', icon: Circle, label: 'Circle' },
    { id: 'rect', icon: Square, label: 'Rectangle' },
    { id: 'polygon', icon: Hexagon, label: 'Polygon' },
    { id: 'pencil', icon: PenTool, label: 'Freehand' },
  ];

  const colors = [
    '#FFFFFF', // White
    '#EF4444', // Red
    '#10B981', // Green
    '#3B82F6', // Blue
    '#F59E0B', // Yellow
    '#8B5CF6', // Purple
  ];

  return (
    <div className="flex flex-col gap-2 bg-white/10 backdrop-blur-md p-2 rounded-xl border border-white/20 shadow-xl max-h-[90vh] overflow-y-auto">
      {tools.map((tool) => (
        <button
          key={tool.id}
          onClick={() => onSelectTool(tool.id as ToolType)}
          className={clsx(
            'p-3 rounded-lg transition-all duration-200 hover:bg-white/10 flex items-center justify-center group relative',
            activeTool === tool.id ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20' : 'text-white/70 hover:text-white'
          )}
          title={tool.label}
        >
          <tool.icon size={24} />
          <span className="absolute left-full ml-2 px-2 py-1 bg-black/80 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50">
            {tool.label}
          </span>
        </button>
      ))}
      
      <div className="h-px bg-white/10 my-1" />

      <div className="flex flex-col gap-2 p-1">
        {colors.map((color) => (
          <button
            key={color}
            onClick={() => onSelectColor(color)}
            className={clsx(
              'w-6 h-6 rounded-full border-2 transition-all duration-200 hover:scale-110',
              activeColor === color ? 'border-white scale-110 shadow-lg' : 'border-transparent opacity-70 hover:opacity-100'
            )}
            style={{ backgroundColor: color }}
            title={color}
          />
        ))}
      </div>

      <div className="h-px bg-white/10 my-1" />

      <div className="flex flex-col gap-1 px-1">
        <label className="text-[10px] text-white/50 uppercase font-bold tracking-wider text-center">
          Width: {strokeWidth}px
        </label>
        <input
          type="range"
          min="1"
          max="20"
          step="1"
          value={strokeWidth}
          onChange={(e) => onStrokeWidthChange(parseInt(e.target.value))}
          className="w-full h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-indigo-500"
          title="Stroke Width"
        />
      </div>

      <div className="h-px bg-white/10 my-1" />

      <div className="flex flex-col gap-1">
        <button
          onClick={onZoomIn}
          className="p-2 rounded-lg hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center"
          title="Zoom In"
        >
          <ZoomIn size={20} />
        </button>
        <button
          onClick={onZoomOut}
          className="p-2 rounded-lg hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center"
          title="Zoom Out"
        >
          <ZoomOut size={20} />
        </button>
        <button
          onClick={onResetZoom}
          className="p-2 rounded-lg hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center"
          title="Reset Zoom"
        >
          <RotateCcw size={20} />
        </button>
      </div>

      <div className="h-px bg-white/10 my-1" />

      <button
        onClick={onToggleGrid}
        className={clsx(
          'p-3 rounded-lg transition-all duration-200 hover:bg-white/10 flex items-center justify-center group relative',
          showGrid ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white'
        )}
        title="Toggle Grid"
      >
        <Grid3X3 size={24} />
      </button>

      <div className="flex flex-col gap-1">
        <button
          onClick={onUndo}
          disabled={!canUndo}
          className={clsx(
            "p-3 rounded-lg transition-all duration-200 flex items-center justify-center",
            canUndo ? "hover:bg-white/10 text-white/70 hover:text-white" : "text-white/20 cursor-not-allowed"
          )}
          title="Undo"
        >
          <Undo2 size={24} />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          className={clsx(
            "p-3 rounded-lg transition-all duration-200 flex items-center justify-center",
            canRedo ? "hover:bg-white/10 text-white/70 hover:text-white" : "text-white/20 cursor-not-allowed"
          )}
          title="Redo"
        >
          <Redo2 size={24} />
        </button>
      </div>

      <div className="h-px bg-white/10 my-1" />

      <button
        onClick={onClear}
        className="p-3 rounded-lg transition-all duration-200 hover:bg-red-500/20 text-white/70 hover:text-red-400 flex items-center justify-center group relative"
        title="Clear Canvas"
      >
        <Trash2 size={24} />
      </button>

      <button
        onClick={onExport}
        className="p-3 rounded-lg transition-all duration-200 hover:bg-emerald-500/20 text-white/70 hover:text-emerald-400 flex items-center justify-center group relative"
        title="Export DXF"
      >
        <Download size={24} />
      </button>

      <button
        onClick={onOpenVideoGenerator}
        className="p-3 rounded-lg transition-all duration-200 hover:bg-indigo-500/20 text-white/70 hover:text-indigo-400 flex items-center justify-center group relative"
        title="Generate Video Simulation"
      >
        <Video size={24} />
      </button>
    </div>
  );
};

export default Toolbar;
