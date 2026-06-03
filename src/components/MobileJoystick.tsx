import React, { useRef, useState } from 'react';

interface MobileJoystickProps {
  onMove: (deltaX: number, deltaY: number) => void;
  onEnd: () => void;
}

export default function MobileJoystick({ onMove, onEnd }: MobileJoystickProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    setActive(true);
    updateJoystick(e);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    updateJoystick(e);
  };

  const handleTouchEnd = () => {
    setActive(false);
    if (handleRef.current) {
      handleRef.current.style.transform = 'translate(0px, 0px)';
    }
    onEnd();
  };

  const updateJoystick = (e: React.TouchEvent) => {
    if (!containerRef.current || !handleRef.current) return;
    const touch = e.touches[0];
    const rect = containerRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = touch.clientX - centerX;
    const dy = touch.clientY - centerY;

    const maxRadius = rect.width / 2;
    const distance = Math.min(maxRadius, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);

    const normalX = (Math.cos(angle) * distance) / maxRadius;
    const normalY = (Math.sin(angle) * distance) / maxRadius;

    // Use direct native DOM manipulation to achieve ultra-high framerate feedback on mobile GPUs
    const translateAmount = distance;
    const translateX = Math.cos(angle) * translateAmount;
    const translateY = Math.sin(angle) * translateAmount;

    handleRef.current.style.transform = `translate(${translateX}px, ${translateY}px)`;

    // Dispatch normalized coordinates (-1 to 1) upward for movement mechanics
    onMove(normalX, normalY);
  };

  return (
    <div className="select-none touch-none">
      <div
        ref={containerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="w-28 h-28 bg-slate-950/75 border-2 border-slate-800 rounded-full flex items-center justify-center shadow-2xl backdrop-blur-md transition-colors duration-200"
      >
        <div
          ref={handleRef}
          className={`w-11 h-11 rounded-full shadow-lg border-2 flex items-center justify-center transition-all duration-75 ${
            active 
              ? 'bg-indigo-500 border-indigo-300 scale-105' 
              : 'bg-slate-700 border-slate-500 scale-100'
          }`}
        >
          {/* Subtle design accents */}
          <div className="w-3.5 h-3.5 rounded-full bg-white/20" />
        </div>
      </div>
    </div>
  );
}
