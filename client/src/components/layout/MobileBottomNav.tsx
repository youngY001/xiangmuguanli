import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { DashboardOutlined, ProjectOutlined, FileTextOutlined, BellOutlined, UserOutlined } from '@ant-design/icons';

interface NavItem {
  key: string;
  icon: React.ReactNode;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: '/', icon: <DashboardOutlined />, label: '首页' },
  { key: '/tasks', icon: <ProjectOutlined />, label: '任务' },
  { key: '/requirements', icon: <FileTextOutlined />, label: '需求' },
  { key: '/notifications', icon: <BellOutlined />, label: '通知' },
  { key: '/profile', icon: <UserOutlined />, label: '我的' },
];

export default function MobileBottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const selectedKey = location.pathname === '/' ? '/' : '/' + location.pathname.split('/')[1];

  return (
    <nav
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        height: 56,
        background: 'var(--color-bg-container, #ffffff)',
        borderTop: '1px solid var(--color-border, #e2e8f0)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-around',
        zIndex: 100,
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        boxShadow: '0 -2px 8px rgba(0, 0, 0, 0.04)',
      }}
    >
      {NAV_ITEMS.map((item) => {
        const isActive = selectedKey === item.key;
        return (
          <div
            key={item.key}
            onClick={() => navigate(item.key)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flex: 1,
              height: '100%',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              color: isActive ? '#0891b2' : 'var(--color-text-tertiary, #a8a29e)',
              gap: 2,
              position: 'relative',
            }}
          >
            <span style={{ fontSize: 20, lineHeight: 1, transition: 'transform 0.15s ease', transform: isActive ? 'scale(1.1)' : 'scale(1)' }}>
              {item.icon}
            </span>
            <span style={{ fontSize: 10, fontWeight: isActive ? 600 : 400 }}>
              {item.label}
            </span>
            {isActive && (
              <div style={{
                position: 'absolute',
                top: 0,
                width: 24,
                height: 3,
                borderRadius: '0 0 3px 3px',
                background: '#0891b2',
              }} />
            )}
          </div>
        );
      })}
    </nav>
  );
}
