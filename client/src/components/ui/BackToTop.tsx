/** ========================================
 *  BackToTop - 回到顶部按钮
 *  页面滚动超过 400px 时显示，带平滑滚动动画
 * ======================================== */

import { useState, useEffect, useCallback } from 'react';
import { Button, Tooltip } from 'antd';
import { VerticalAlignTopOutlined } from '@ant-design/icons';

export default function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          setVisible(window.scrollY > 400);
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (!visible) return null;

  return (
    <Tooltip title="回到顶部" placement="left">
      <Button
        type="primary"
        shape="circle"
        size="large"
        icon={<VerticalAlignTopOutlined />}
        onClick={scrollToTop}
        style={{
          position: 'fixed',
          bottom: 80,
          right: 32,
          zIndex: 999,
          boxShadow: '0 4px 12px rgba(22, 119, 255, 0.35)',
          animation: 'backToTopIn 0.3s ease-out',
          opacity: visible ? 1 : 0,
          transition: 'opacity 0.25s ease',
        }}
      />
    </Tooltip>
  );
}
