import { useCallback, useRef, useEffect } from 'react';

interface LongPressOptions {
  delay?: number; // 触发长按的持续时间，默认 500ms
  onStart?: (e: React.MouseEvent | React.TouchEvent) => void; // 长按触发回调
  onCancel?: () => void; // 长按取消回调（提前松开）
  onMove?: (x: number, y: number) => void; // 长按触发后的移动回调
  onEnd?: (x: number, y: number) => void; // 长按触发后松开回调
  enabled?: boolean;
}

/**
 * 长按检测 Hook，支持 PC 鼠标和移动端触摸
 * 长按 delay ms 后触发 onStart，之后的移动触发 onMove，松开触发 onEnd
 */
export function useLongPress({
  delay = 500,
  onStart,
  onCancel,
  onMove,
  onEnd,
  enabled = true,
}: LongPressOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const MOVE_THRESHOLD = 5; // 移动超过 5px 视为取消

  const clear = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // 清理 effect
  useEffect(() => {
    return () => clear();
  }, [clear]);

  const getCoords = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if ('touches' in e && e.touches.length > 0) {
      return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    if ('changedTouches' in e && e.changedTouches.length > 0) {
      return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
    }
    return { x: (e as React.MouseEvent).clientX, y: (e as React.MouseEvent).clientY };
  }, []);

  const handleStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (!enabled) return;
    // 忽略右键
    if ('button' in e && e.button !== 0) return;

    const coords = getCoords(e);
    startPosRef.current = coords;
    isLongPressRef.current = false;

    clear();
    timerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      onStart?.(e);
    }, delay);
  }, [enabled, delay, onStart, clear, getCoords]);

  const handleMove = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (!startPosRef.current) return;
    const coords = getCoords(e);
    const dx = coords.x - startPosRef.current.x;
    const dy = coords.y - startPosRef.current.y;

    // 未触发长按前，移动超过阈值则取消
    if (!isLongPressRef.current) {
      if (Math.abs(dx) > MOVE_THRESHOLD || Math.abs(dy) > MOVE_THRESHOLD) {
        clear();
        startPosRef.current = null;
        onCancel?.();
      }
      return;
    }

    // 已触发长按，传递移动事件
    onMove?.(coords.x, coords.y);
  }, [getCoords, clear, onCancel, onMove]);

  const handleEnd = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    clear();
    if (isLongPressRef.current) {
      const coords = getCoords(e);
      onEnd?.(coords.x, coords.y);
    } else {
      onCancel?.();
    }
    isLongPressRef.current = false;
    startPosRef.current = null;
  }, [clear, getCoords, onCancel, onEnd]);

  return {
    onMouseDown: handleStart,
    onMouseMove: handleMove,
    onMouseUp: handleEnd,
    onMouseLeave: handleEnd,
    onTouchStart: handleStart,
    onTouchMove: handleMove,
    onTouchEnd: handleEnd,
    isLongPress: isLongPressRef,
  };
}
