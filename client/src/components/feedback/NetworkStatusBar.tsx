import { type FC, useEffect, useState } from 'react';
import { Alert, Space } from 'antd';
import { WifiOutlined, DisconnectOutlined } from '@ant-design/icons';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

const NetworkStatusBar: FC = () => {
  const isOnline = useNetworkStatus();
  const [wasOffline, setWasOffline] = useState(false);
  const [showBackOnline, setShowBackOnline] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setWasOffline(true);
      setShowBackOnline(false);
    } else if (wasOffline) {
      setShowBackOnline(true);
      const timer = setTimeout(() => setShowBackOnline(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [isOnline, wasOffline]);

  if (isOnline && !showBackOnline) return null;

  if (!isOnline) {
    return (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0,
        zIndex: 9999, display: 'flex', justifyContent: 'center',
        padding: '8px 16px',
      }}>
        <Alert
          title={
            <Space>
              <DisconnectOutlined />
              <span>网络连接已断开，部分功能可能不可用</span>
            </Space>
          }
          type="error"
          showIcon={false}
          style={{ maxWidth: 600, borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.15)' }}
        />
      </div>
    );
  }

  if (showBackOnline) {
    return (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0,
        zIndex: 9999, display: 'flex', justifyContent: 'center',
        padding: '8px 16px',
      }}>
        <Alert
          title={
            <Space>
              <WifiOutlined />
              <span>网络连接已恢复</span>
            </Space>
          }
          type="success"
          showIcon={false}
          style={{ maxWidth: 600, borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.15)' }}
        />
      </div>
    );
  }

  return null;
};

export default NetworkStatusBar;
