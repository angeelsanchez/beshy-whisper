'use client';

import { useState, useEffect, useRef, ReactNode, useCallback } from 'react';
import { ArrowDown, ArrowUp, Loader2 } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: ReactNode;
  refreshThreshold?: number;
  maxPullDistance?: number;
}

export default function PullToRefresh({ 
  onRefresh, 
  children, 
  refreshThreshold = 60,
  maxPullDistance = 120
}: PullToRefreshProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [startY, setStartY] = useState(0);
  const [canPull, setCanPull] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const refreshIndicatorRef = useRef<HTMLDivElement>(null);

  // Detect iOS device
  useEffect(() => {
    const detectIOS = () => {
      return /iPad|iPhone|iPod/.test(navigator.userAgent) || 
             (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    };
    setIsIOS(detectIOS());
  }, []);

  // Check if we're at the top and can start pulling
  const checkCanPull = () => {
    if (containerRef.current) {
      const scrollTop = containerRef.current.scrollTop || window.scrollY;
      return scrollTop === 0;
    }
    return false;
  };

  // Handle touch start
  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (isRefreshing || !isIOS) return;
    
    const canStartPull = checkCanPull();
    setCanPull(canStartPull);
    
    if (canStartPull) {
      setStartY(e.touches[0].clientY);
      setIsPulling(false);
    }
  }, [isRefreshing, isIOS]);

  // Handle touch move
  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (isRefreshing || !canPull || !isIOS) return;

    const currentY = e.touches[0].clientY;
    const deltaY = currentY - startY;

    if (deltaY > 0) {
      // Prevent default scrolling when pulling down
      e.preventDefault();
      
      if (!isPulling) {
        setIsPulling(true);
      }

      // Calculate pull distance with diminishing returns for smoother feel
      const distance = Math.min(
        Math.pow(deltaY * 0.5, 0.8),
        maxPullDistance
      );
      
      setPullDistance(distance);
    }
  }, [isRefreshing, canPull, startY, isPulling, maxPullDistance, isIOS]);

  // Handle touch end
  const handleTouchEnd = useCallback(() => {
    if (isRefreshing || !isPulling || !isIOS) return;

    if (pullDistance >= refreshThreshold) {
      // Trigger refresh
      setIsRefreshing(true);
      onRefresh().finally(() => {
        setIsRefreshing(false);
        setPullDistance(0);
        setIsPulling(false);
        setCanPull(false);
      });
    } else {
      // Snap back
      setPullDistance(0);
      setIsPulling(false);
      setCanPull(false);
    }
  }, [isRefreshing, isPulling, pullDistance, refreshThreshold, onRefresh, isIOS]);

  // Add event listeners only for iOS
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isIOS) return;

    // Use passive: false to allow preventDefault
    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
    };
  }, [handleTouchStart, handleTouchMove, handleTouchEnd, isIOS]);

  // Animation for pull distance
  useEffect(() => {
    if (refreshIndicatorRef.current) {
      const indicator = refreshIndicatorRef.current;
      
      if (isPulling || isRefreshing) {
        indicator.style.transform = `translateY(${pullDistance}px)`;
        indicator.style.opacity = Math.min(pullDistance / refreshThreshold, 1).toString();
      } else {
        indicator.style.transform = 'translateY(0px)';
        indicator.style.opacity = '0';
      }
    }
  }, [pullDistance, isPulling, isRefreshing, refreshThreshold]);

  return (
    <div 
      ref={containerRef}
      className="w-full h-full overflow-auto"
    >
      {/* Refresh Indicator - Only show on iOS */}
      {isIOS && (
        <div
          ref={refreshIndicatorRef}
          className={`fixed z-40 pointer-events-none transition-opacity duration-200 ${
            isPulling || isRefreshing ? 'visible' : 'invisible'
          }`}
          style={{
            top: 'env(safe-area-inset-top, 0px)',
            left: '35%',
            transform: `translateX(-50%) translateY(${Math.max(pullDistance - 40, -40)}px)`,
            opacity: isPulling || isRefreshing ? Math.min(pullDistance / refreshThreshold, 1) : 0
          }}
        >
        <div className="flex flex-col items-center justify-center rounded-full bg-canvas p-3 text-ink">
          {isRefreshing ? (
            <Loader2 size={20} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
          ) : pullDistance >= refreshThreshold ? (
            <ArrowUp size={20} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <ArrowDown size={20} strokeWidth={1.5} aria-hidden="true" />
          )}
          <span className="mt-1 text-meta">
            {isRefreshing
              ? 'Actualizando…'
              : pullDistance >= refreshThreshold
                ? 'Suelta para actualizar'
                : 'Desliza hacia abajo'
            }
          </span>
        </div>
        </div>
      )}

      {/* Content */}
      <div>
        {children}
      </div>
    </div>
  );
}