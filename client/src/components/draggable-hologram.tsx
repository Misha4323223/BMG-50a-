import { useState, useRef, useEffect, useCallback } from "react";
import { X, Maximize2, Minimize2, RotateCcw, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import AIHologramFace from "@/components/chat/ai-hologram-face";

interface DraggableHologramProps {
  isVisible: boolean;
  onClose: () => void;
  isStreaming?: boolean;
  isListening?: boolean;
  chatType?: "general" | "private" | "design" | "wholesale";
  positionMode?: "fixed" | "absolute";
  hideControls?: boolean;
  storageKey?: string;
  defaultSize?: Size;
}

interface Position {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

const MIN_SIZE = { width: 200, height: 150 };
const MAX_SIZE = { width: 800, height: 600 };
const DEFAULT_SIZE = { width: 350, height: 280 };
const DEFAULT_POSITION_FIXED = { x: (window.innerWidth / 2) - 125, y: 0 };
const DEFAULT_POSITION_ABSOLUTE = { x: 0, y: 10 };

export default function DraggableHologram({
  isVisible,
  onClose,
  isStreaming = false,
  isListening = false,
  chatType = "wholesale",
  positionMode = "fixed",
  hideControls = false,
  storageKey = "draggable-hologram-settings-v2",
  defaultSize
}: DraggableHologramProps) {
  const DEFAULT_POSITION = positionMode === "absolute" ? DEFAULT_POSITION_ABSOLUTE : DEFAULT_POSITION_FIXED;
  const INITIAL_SIZE = defaultSize || DEFAULT_SIZE;
  const containerRef = useRef<HTMLDivElement>(null);
  const dragHandleRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragStart, setDragStart] = useState<Position>({ x: 0, y: 0 });
  const [resizeDirection, setResizeDirection] = useState<string>("");
  
  // Load saved settings from localStorage
  const loadSettings = useCallback(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const settings = JSON.parse(saved);
        return {
          position: settings.position || DEFAULT_POSITION,
          size: settings.size || INITIAL_SIZE,
          isMinimized: settings.isMinimized || false
        };
      }
    } catch (error) {
      console.error("Error loading hologram settings:", error);
    }
    return {
      position: DEFAULT_POSITION,
      size: INITIAL_SIZE,
      isMinimized: false
    };
  }, [storageKey]);

  const [settings, setSettings] = useState(loadSettings);
  const [position, setPosition] = useState<Position>(settings.position);
  const [size, setSize] = useState<Size>(settings.size);
  const [isMinimized, setIsMinimized] = useState(settings.isMinimized);
  const [hideWindow, setHideWindow] = useState(true);

  // Save settings to localStorage
  const saveSettings = useCallback((newPosition: Position, newSize: Size, minimized: boolean) => {
    const settingsToSave = {
      position: newPosition,
      size: newSize,
      isMinimized: minimized
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(settingsToSave));
    } catch (error) {
      console.error("Error saving hologram settings:", error);
    }
  }, [storageKey]);

  // Update saved settings when state changes
  useEffect(() => {
    saveSettings(position, size, isMinimized);
  }, [position, size, isMinimized, saveSettings]);

  // Ensure hologram stays within screen bounds
  const constrainPosition = useCallback((pos: Position, hologramSize: Size): Position => {
    const maxX = window.innerWidth - hologramSize.width;
    const maxY = window.innerHeight - hologramSize.height;
    return {
      x: Math.max(0, Math.min(maxX, pos.x)),
      y: Math.max(0, Math.min(maxY, pos.y))
    };
  }, []);

  // Ensure size stays within bounds
  const constrainSize = useCallback((newSize: Size): Size => {
    return {
      width: Math.max(MIN_SIZE.width, Math.min(MAX_SIZE.width, newSize.width)),
      height: Math.max(MIN_SIZE.height, Math.min(MAX_SIZE.height, newSize.height))
    };
  }, []);

  // Handle mouse down for dragging
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // In hideWindow mode, allow dragging from anywhere. Otherwise, only from drag handle
    if (!hideWindow && e.target !== dragHandleRef.current && !dragHandleRef.current?.contains(e.target as Node)) {
      return;
    }
    e.preventDefault();
    setIsDragging(true);
    setDragStart({
      x: e.clientX - position.x,
      y: e.clientY - position.y
    });
  }, [position, hideWindow]);

  // Handle mouse down for resizing
  const handleResizeMouseDown = useCallback((e: React.MouseEvent, direction: string) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    setResizeDirection(direction);
    setDragStart({
      x: e.clientX,
      y: e.clientY
    });
  }, []);

  // Handle mouse move for dragging and resizing
  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (isDragging) {
      const newPosition = {
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      };
      setPosition(constrainPosition(newPosition, size));
    } else if (isResizing) {
      const deltaX = e.clientX - dragStart.x;
      const deltaY = e.clientY - dragStart.y;
      
      let newSize = { ...size };
      let newPosition = { ...position };

      switch (resizeDirection) {
        case "se": // Bottom-right corner
          newSize.width += deltaX;
          newSize.height += deltaY;
          break;
        case "sw": // Bottom-left corner
          newSize.width -= deltaX;
          newSize.height += deltaY;
          newPosition.x += deltaX;
          break;
        case "ne": // Top-right corner
          newSize.width += deltaX;
          newSize.height -= deltaY;
          newPosition.y += deltaY;
          break;
        case "nw": // Top-left corner
          newSize.width -= deltaX;
          newSize.height -= deltaY;
          newPosition.x += deltaX;
          newPosition.y += deltaY;
          break;
        case "e": // Right edge
          newSize.width += deltaX;
          break;
        case "w": // Left edge
          newSize.width -= deltaX;
          newPosition.x += deltaX;
          break;
        case "n": // Top edge
          newSize.height -= deltaY;
          newPosition.y += deltaY;
          break;
        case "s": // Bottom edge
          newSize.height += deltaY;
          break;
      }

      newSize = constrainSize(newSize);
      newPosition = constrainPosition(newPosition, newSize);

      setSize(newSize);
      setPosition(newPosition);
      setDragStart({ x: e.clientX, y: e.clientY });
    }
  }, [isDragging, isResizing, dragStart, resizeDirection, size, position, constrainPosition, constrainSize]);

  // Handle mouse up
  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setIsResizing(false);
    setResizeDirection("");
  }, []);

  // Add global mouse event listeners
  useEffect(() => {
    if (isDragging || isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = isDragging ? "grabbing" : "resizing";

      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = "auto";
      };
    }
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);

  // Handle window resize to keep hologram in bounds
  useEffect(() => {
    const handleWindowResize = () => {
      setPosition(prevPos => constrainPosition(prevPos, size));
    };

    window.addEventListener("resize", handleWindowResize);
    return () => window.removeEventListener("resize", handleWindowResize);
  }, [size, constrainPosition]);

  // Reset to default position and size
  const resetPosition = useCallback(() => {
    setPosition(DEFAULT_POSITION);
    setSize(INITIAL_SIZE);
    setIsMinimized(false);
  }, [INITIAL_SIZE]);

  // Toggle window visibility mode
  const toggleWindowMode = useCallback(() => {
    setHideWindow(prev => !prev);
  }, []);

  if (!isVisible) return null;

  const currentSize = isMinimized ? { width: 300, height: 40 } : size;

  // Когда hideControls включен, не применяем позиционирование - пусть родитель управляет
  const containerStyle = hideControls 
    ? {
        width: currentSize.width,
        height: currentSize.height,
        zIndex: 9999
      }
    : {
        left: position.x,
        top: position.y,
        width: currentSize.width,
        height: currentSize.height,
        zIndex: 9999
      };

  return (
    <div
      ref={containerRef}
      className={`${hideControls ? 'relative' : (positionMode === "fixed" ? "fixed" : "absolute")} z-[9999] select-none`}
      style={containerStyle}
      onMouseDown={handleMouseDown}
      data-testid="draggable-hologram"
    >
      {/* Main Container */}
      <div className={`relative w-full h-full bg-transparent rounded-lg overflow-hidden ${
        hideWindow ? '' : 'border border-orange-500/50 shadow-2xl'
      }`}>
        {/* Title Bar - Hide in window-less mode */}
        {!hideWindow && (
          <div
            ref={dragHandleRef}
            className="bg-orange-500/20 border-b border-orange-500/30 p-2 cursor-grab active:cursor-grabbing flex items-center justify-between"
            data-testid="hologram-title-bar"
          >
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-orange-500 rounded-full animate-pulse"></div>
              <span className="text-orange-300 text-sm font-medium">AI Hologram</span>
            </div>
            
            <div className="flex items-center space-x-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={resetPosition}
                className="text-orange-400 hover:text-orange-300 hover:bg-orange-900/20 p-1 h-6 w-6"
                title="Сбросить позицию"
                data-testid="button-reset-position"
              >
                <RotateCcw className="h-3 w-3" />
              </Button>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsMinimized(!isMinimized)}
                className="text-orange-400 hover:text-orange-300 hover:bg-orange-900/20 p-1 h-6 w-6"
                title={isMinimized ? "Развернуть" : "Свернуть"}
                data-testid="button-minimize"
              >
                {isMinimized ? <Maximize2 className="h-3 w-3" /> : <Minimize2 className="h-3 w-3" />}
              </Button>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="text-orange-400 hover:text-red-400 hover:bg-red-900/20 p-1 h-6 w-6"
                title="Закрыть"
                data-testid="button-close-hologram"
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          </div>
        )}

        {/* Hologram Content */}
        {!isMinimized && (
          <div 
            className="relative w-full h-full overflow-hidden"
            onDoubleClick={toggleWindowMode}
            data-testid="hologram-content"
          >
            <AIHologramFace
              isStreaming={isStreaming}
              isListening={isListening}
              chatType={chatType}
            />
            
          </div>
        )}

        {/* Resize Handles */}
        {!isMinimized && !hideControls && (
          <>
            {/* Corner handles */}
            <div
              className="absolute top-0 left-0 w-3 h-3 cursor-nw-resize"
              onMouseDown={(e) => handleResizeMouseDown(e, "nw")}
              data-testid="resize-handle-nw"
            />
            <div
              className="absolute top-0 right-0 w-3 h-3 cursor-ne-resize"
              onMouseDown={(e) => handleResizeMouseDown(e, "ne")}
              data-testid="resize-handle-ne"
            />
            <div
              className="absolute bottom-0 left-0 w-3 h-3 cursor-sw-resize"
              onMouseDown={(e) => handleResizeMouseDown(e, "sw")}
              data-testid="resize-handle-sw"
            />
            <div
              className="absolute bottom-0 right-0 w-3 h-3 cursor-se-resize bg-orange-500/30"
              onMouseDown={(e) => handleResizeMouseDown(e, "se")}
              data-testid="resize-handle-se"
            />
            
            {/* Edge handles */}
            <div
              className="absolute top-0 left-3 right-3 h-1 cursor-n-resize"
              onMouseDown={(e) => handleResizeMouseDown(e, "n")}
              data-testid="resize-handle-n"
            />
            <div
              className="absolute bottom-0 left-3 right-3 h-1 cursor-s-resize"
              onMouseDown={(e) => handleResizeMouseDown(e, "s")}
              data-testid="resize-handle-s"
            />
            <div
              className="absolute left-0 top-3 bottom-3 w-1 cursor-w-resize"
              onMouseDown={(e) => handleResizeMouseDown(e, "w")}
              data-testid="resize-handle-w"
            />
            <div
              className="absolute right-0 top-3 bottom-3 w-1 cursor-e-resize"
              onMouseDown={(e) => handleResizeMouseDown(e, "e")}
              data-testid="resize-handle-e"
            />
          </>
        )}
      </div>
    </div>
  );
}