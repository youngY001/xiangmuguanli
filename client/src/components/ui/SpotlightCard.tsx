/**
 * SpotlightCard - 鼠标跟踪聚光效果卡片
 *
 * 借鉴 React Bits (36.5K+ GitHub Stars) 的 SpotlightCard 组件概念
 * 当鼠标悬停在卡片上时，产生一个跟随鼠标的径向渐变聚光效果，
 * 营造"手电筒照射"的沉浸式交互体验。
 *
 * 纯 CSS + React 实现，无需额外依赖，兼容 Ant Design Card。
 */
import React, { useRef, useCallback, useEffect, type FC, type ReactNode } from 'react';

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  /** 聚光颜色，默认 #1677ff */
  spotlightColor?: string;
  /** 聚光扩散半径，默认 300 (px) */
  spotlightRadius?: number;
  /** 是否启用边框光效 */
  borderGlow?: boolean;
  /** 点击回调 */
  onClick?: () => void;
  /** aria-label */
  ariaLabel?: string;
}

const SpotlightCard: FC<SpotlightCardProps> = ({
  children,
  className = '',
  style,
  spotlightColor = 'rgba(22, 119, 255, 0.15)',
  spotlightRadius = 300,
  borderGlow = true,
  onClick,
  ariaLabel,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      const card = cardRef.current;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--spotlight-x', `${e.clientX - rect.left}px`);
      card.style.setProperty('--spotlight-y', `${e.clientY - rect.top}px`);
      card.style.setProperty('--spotlight-visible', '1');
      rafRef.current = null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handleMouseLeave = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    card.style.setProperty('--spotlight-visible', '0');
  }, []);

  return (
    <div
      ref={cardRef}
      className={`spotlight-card ${className}`}
      style={{
        '--spotlight-color': spotlightColor,
        '--spotlight-radius': `${spotlightRadius}px`,
        '--spotlight-visible': '0',
        '--spotlight-x': '50%',
        '--spotlight-y': '50%',
        position: 'relative',
        overflow: 'hidden',
        cursor: onClick ? 'pointer' : 'default',
        ...(borderGlow ? {} : {}),
        ...style,
      } as React.CSSProperties}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
    >
      {/* 聚光渐变层 */}
      <div
        className="spotlight-card-glow"
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(
            circle var(--spotlight-radius) at var(--spotlight-x) var(--spotlight-y),
            var(--spotlight-color),
            transparent 70%
          )`,
          opacity: 'var(--spotlight-visible)',
          transition: 'opacity 0.3s ease',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />
      {/* 边框光效 */}
      {borderGlow && (
        <div
          className="spotlight-card-border"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 'inherit',
            background: `radial-gradient(
              800px circle at var(--spotlight-x) var(--spotlight-y),
              rgba(22, 119, 255, 0.06),
              transparent 40%
            )`,
            opacity: 'var(--spotlight-visible)',
            transition: 'opacity 0.3s ease',
            pointerEvents: 'none',
            zIndex: 0,
          }}
        />
      )}
      {/* 内容 */}
      <div style={{ position: 'relative', zIndex: 2 }}>
        {children}
      </div>
    </div>
  );
};

SpotlightCard.displayName = 'SpotlightCard';

export default SpotlightCard;