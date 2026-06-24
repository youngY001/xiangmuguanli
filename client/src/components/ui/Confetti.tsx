/**
 * Confetti - 庆祝粒子效果组件
 *
 * 借鉴 Magic UI (20.3K+ GitHub Stars) 的 Confetti 组件概念
 * 使用 Anime.js 驱动的 Canvas 粒子系统，在任务完成、里程碑达成时触发庆祝反馈。
 *
 * 特点：
 * - 高性能 Canvas 渲染
 * - 多种粒子形状（圆形、矩形、三角形）
 * - 物理模拟（重力、风力、空气阻力）
 * - 支持多次触发
 * - 自动清理
 */
import React, { useRef, useCallback, useImperativeHandle, forwardRef } from 'react';
import { animate } from 'animejs';

/** 粒子接口 */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape: 'circle' | 'rect' | 'triangle';
  rotation: number;
  rotationSpeed: number;
  opacity: number;
  life: number;
  maxLife: number;
}

interface ConfettiProps {
  className?: string;
  style?: React.CSSProperties;
  /** 每次触发的粒子数量，默认 80 */
  particleCount?: number;
  /** 粒子颜色数组 */
  colors?: string[];
  /** 动画持续时间(ms)，默认 3000 */
  duration?: number;
  /** 发射扩散角度，默认 120 (度) */
  spread?: number;
  /** 发射起点 Y 位置比例 (0-1)，默认 0.3 */
  originY?: number;
}

export interface ConfettiRef {
  fire: () => void;
}

const DEFAULT_COLORS = [
  '#0891b2', '#52c41a', '#faad14', '#ff4d4f', '#9333ea',
  '#13c2c2', '#eb2f96', '#fa8c16', '#a0d911', '#2f54eb',
];

const Confetti = forwardRef<ConfettiRef, ConfettiProps>(({
  className,
  style,
  particleCount = 80,
  colors = DEFAULT_COLORS,
  duration = 3000,
  spread = 120,
  originY = 0.3,
}, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<ReturnType<typeof animate> | null>(null);
  const particlesRef = useRef<Particle[]>([]);

  const createParticles = useCallback((width: number, height: number) => {
    const particles: Particle[] = [];
    const startX = width / 2;
    const startY = height * originY;
    const radSpread = (spread * Math.PI) / 180;

    for (let i = 0; i < particleCount; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * radSpread;
      const speed = 3 + Math.random() * 8;
      const shapes: Particle['shape'][] = ['circle', 'rect', 'triangle'];
      const maxLife = 0.6 + Math.random() * 0.4;

      particles.push({
        x: startX + (Math.random() - 0.5) * 40,
        y: startY + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: 4 + Math.random() * 8,
        color: colors[Math.floor(Math.random() * colors.length)],
        shape: shapes[Math.floor(Math.random() * shapes.length)],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.2,
        opacity: 1,
        life: maxLife,
        maxLife,
      });
    }
    return particles;
  }, [particleCount, colors, spread, originY]);

  const drawParticle = useCallback((ctx: CanvasRenderingContext2D, p: Particle) => {
    ctx.save();
    ctx.globalAlpha = p.opacity;
    ctx.fillStyle = p.color;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    switch (p.shape) {
      case 'circle':
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'rect':
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        break;
      case 'triangle':
        ctx.beginPath();
        ctx.moveTo(0, -p.size / 2);
        ctx.lineTo(p.size / 2, p.size / 2);
        ctx.lineTo(-p.size / 2, p.size / 2);
        ctx.closePath();
        ctx.fill();
        break;
    }
    ctx.restore();
  }, []);

  const fire = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 调整 Canvas 尺寸
    const parent = canvas.parentElement;
    if (parent) {
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    }

    // 创建新粒子
    particlesRef.current = createParticles(canvas.width, canvas.height);

    // 物理参数
    const gravity = 0.08;
    const wind = 0.02;
    const drag = 0.98;

    // 停止之前的动画
    animRef.current?.pause();

    // 使用 Anime.js v4 驱动动画循环
    const animObj = { progress: 0 };

    animRef.current = animate(animObj, {
      progress: 1,
      duration,
      ease: 'easeOutQuad',
      onUpdate: () => {
        const canvasEl = canvasRef.current;
        if (!canvasEl) return;
        const context = canvasEl.getContext('2d');
        if (!context) return;

        // 清除画布
        context.clearRect(0, 0, canvasEl.width, canvasEl.height);

        // 更新并绘制粒子
        const particles = particlesRef.current;
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];

          // 更新生命周期
          p.life -= 0.016;
          if (p.life <= 0) {
            particles.splice(i, 1);
            continue;
          }

          // 物理更新
          p.vy += gravity;
          p.vx += (Math.random() - 0.5) * wind;
          p.vx *= drag;
          p.vy *= drag;
          p.x += p.vx;
          p.y += p.vy;
          p.rotation += p.rotationSpeed;

          // 透明度渐变
          p.opacity = Math.max(0, p.life / p.maxLife);

          // 粒子缩小
          const scale = 0.5 + p.life / p.maxLife * 0.5;
          const origSize = p.size;
          p.size = origSize * scale;

          drawParticle(context, p);
          p.size = origSize;
        }
      },
      onComplete: () => {
        const canvasEl = canvasRef.current;
        if (canvasEl) {
          const context = canvasEl.getContext('2d');
          if (context) context.clearRect(0, 0, canvasEl.width, canvasEl.height);
        }
        particlesRef.current = [];
      },
    });
  }, [createParticles, drawParticle, duration]);

  // 暴露 fire 方法
  useImperativeHandle(ref, () => ({ fire }), [fire]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 9999,
        ...style,
      }}
    />
  );
});

Confetti.displayName = 'Confetti';

export default Confetti;