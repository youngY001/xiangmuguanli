import { type FC } from 'react';
import { Button, Typography, Space } from 'antd';
import { useNavigate } from 'react-router-dom';
import { LockOutlined, HomeOutlined } from '@ant-design/icons';

const { Title, Paragraph } = Typography;

const ForbiddenPage: FC = () => {
  const navigate = useNavigate();

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0c0a09',
      padding: 24,
    }}>
      <div style={{ textAlign: 'center', maxWidth: 480 }}>
        <div style={{
          width: 140,
          height: 140,
          borderRadius: 28,
          background: 'linear-gradient(135deg, rgba(217, 119, 6, 0.1), rgba(217, 119, 6, 0.05))',
          border: '1px solid rgba(217, 119, 6, 0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 28px',
        }}>
          <LockOutlined style={{ fontSize: 52, color: '#d97706' }} />
        </div>

        <Title level={2} style={{ color: '#fff', marginBottom: 8, fontWeight: 700 }}>
          访问被拒绝
        </Title>

        <Paragraph style={{ color: 'rgba(255, 255, 255, 0.45)', fontSize: 15, lineHeight: 1.7, marginBottom: 32 }}>
          抱歉，您没有权限访问此页面。请联系管理员获取相应权限。
        </Paragraph>

        <Space size={12} style={{ justifyContent: 'center' }}>
          <Button
            type="primary"
            icon={<HomeOutlined />}
            onClick={() => navigate('/')}
            style={{
              borderRadius: 8,
              height: 42,
              fontWeight: 600,
              background: 'linear-gradient(135deg, #0891b2, #6366f1)',
              border: 'none',
              boxShadow: '0 4px 12px rgba(8, 145, 178, 0.35)',
            }}
          >
            返回首页
          </Button>
          <Button
            onClick={() => navigate(-1)}
            style={{
              borderRadius: 8,
              height: 42,
              borderColor: 'rgba(255, 255, 255, 0.15)',
              color: 'rgba(255, 255, 255, 0.7)',
              background: 'rgba(255, 255, 255, 0.04)',
            }}
          >
            返回上页
          </Button>
        </Space>
      </div>
    </div>
  );
};

export default ForbiddenPage;
