/**
 * 基于 Anime.js v4 的增强版数字滚动动画组件
 * 支持多种缓动曲线：spring、elastic、bounce、expo 等
 * 借鉴 Anime.js (47K+ GitHub Stars) 的动画引擎能力
 */
import React, { useRef, useEffect, type FC } from 'react';
import { animate } from 'animejs';

interface AnimatedCounterProps {
  value: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  style?: React.CSSProperties;
  className?: string;
  /** 缓动类型，默认 'easeOutExpo' */
  easing?: 'easeOutExpo' | 'easeOutElastic' | 'easeOutBounce' | 'easeOutBack' | 'linear';
  /** 小数位数，默认0 */
  decimals?: number;
  /** 是否启用动画 */
  enabled?: boolean;
}

// 缓动函数映射 (v4 兼容)
const EASING_MAP: Record<string, string> = {
  easeOutExpo: 'easeOutExpo',
  easeOutElastic: 'easeOutElastic(1, .6)',
  easeOutBounce: 'easeOutBounce',
  easeOutBack: 'easeOutBack(1.5)',
  linear: 'linear',
};

const AnimatedCounter: FC<AnimatedCounterProps> = React.memo(({
  value,
  duration = 1000,
  prefix = '',
  suffix = '',
  style,
  className,
  easing = 'easeOutExpo',
  decimals = 0,
  enabled = true,
}) => {
  const spanRef = useRef<HTMLSpanElement>(null);
  const animRef = useRef<ReturnType<typeof animate> | null>(null);

  useEffect(() => {
    if (!spanRef.current || !enabled) return;

    // 停止之前的动画
    animRef.current?.pause();

    const animObj = { val: 0 };

    const anim = animate(animObj, {
      val: value,
      duration,
      ease: EASING_MAP[easing],
      onUpdate: () => {
        if (spanRef.current) {
          const displayVal = decimals > 0
            ? animObj.val.toFixed(decimals)
            : Math.round(animObj.val);
          spanRef.current.textContent = `${prefix}${displayVal}${suffix}`;
        }
      },
      onComplete: () => {
        if (spanRef.current) {
          const finalVal = decimals > 0
            ? value.toFixed(decimals)
            : value;
          spanRef.current.textContent = `${prefix}${finalVal}${suffix}`;
        }
      },
    });

    animRef.current = anim;

    return () => {
      animRef.current?.pause();
    };
  }, [value, duration, prefix, suffix, easing, decimals, enabled]);

  if (!enabled) {
    return (
      <span className={className} style={style}>
        {prefix}{value}{suffix}
      </span>
    );
  }

  return (
    <span
      ref={spanRef}
      className={className}
      style={{
        fontVariantNumeric: 'tabular-nums',
        letterSpacing: '-0.5px',
        ...style,
      }}
    >
      {prefix}0{suffix}
    </span>
  );
});

AnimatedCounter.displayName = 'AnimatedCounter';

export default AnimatedCounter;