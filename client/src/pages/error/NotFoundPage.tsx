import { type FC } from 'react';
import { Button, Typography, Space } from 'antd';
import { useNavigate } from 'react-router-dom';
import { HomeOutlined, ArrowLeftOutlined } from '@ant-design/icons';

const { Title, Paragraph, Text } = Typography;

interface ErrorPageProps {
  code?: number | string;
  title?: string;
  description?: string;
}

const NotFoundPage: FC<ErrorPageProps> = ({
  code = '404',
  title = '页面未找到',
  description = '抱歉，您访问的页面不存在或已被移除。',
}) => {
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
          background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(217, 119, 6, 0.05))',
          border: '1px solid rgba(239, 68, 68, 0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 28px',
          position: 'relative',
        }}>
          <Text style={{ fontSize: 56, fontWeight: 800, background: 'linear-gradient(135deg, #ef4444, #f97316)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            {code}
          </Text>
          <div style={{
            position: 'absolute',
            top: -4,
            right: -4,
            width: 18,
            height: 18,
            borderRadius: '50%',
            background: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <span style={{ color: '#fff', fontSize: 10, fontWeight: 700 }}>!</span>
          </div>
        </div>

        <Title level={2} style={{ color: '#fff', marginBottom: 8, fontWeight: 700 }}>
          {title}
        </Title>

        <Paragraph style={{ color: 'rgba(255, 255, 255, 0.45)', fontSize: 15, lineHeight: 1.7, marginBottom: 32 }}>
          {description}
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
            icon={<ArrowLeftOutlined />}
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

export default NotFoundPage;
