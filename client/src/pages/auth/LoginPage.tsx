import { type FC } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Form, Input, Button, Typography, Divider } from 'antd';
import { toast } from 'sonner';
import { UserOutlined, LockOutlined, GithubOutlined, RocketOutlined, SafetyOutlined, ThunderboltOutlined, TeamOutlined } from '@ant-design/icons';
import useAuthStore from '@/stores/authStore';

const { Title, Text } = Typography;

interface LoginFormData {
  account: string;
  password: string;
}

const API_BASE = import.meta.env.VITE_API_BASE || '';

const LoginPage: FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);
  const [form] = Form.useForm<LoginFormData>();

  const oauthError = searchParams.get('error');

  const onFinish = async (values: LoginFormData) => {
    try {
      await login(values.account, values.password);
      toast.success('登录成功');
      navigate('/');
    } catch {
      toast.error('登录失败，请检查账号和密码');
    }
  };

  const handleGithubLogin = () => {
    window.location.href = `${API_BASE}/api/auth/oauth/github`;
  };

  const features = [
    { icon: <RocketOutlined />, title: '现代化体验', desc: '全新界面设计，操作效率大幅提升' },
    { icon: <ThunderboltOutlined />, title: '智能快捷操作', desc: 'Ctrl+K 命令面板，一键直达' },
    { icon: <SafetyOutlined />, title: '无缝数据迁移', desc: '支持多平台数据导入，零丢失迁移' },
    { icon: <TeamOutlined />, title: '实时团队协作', desc: '多人在线，实时通知推送' },
  ];

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      background: '#0c0a09',
    }}>
      {/* 左侧品牌展示区 */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '60px 80px',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* 背景装饰 */}
        <div style={{
          position: 'absolute',
          top: '-20%',
          right: '-10%',
          width: 600,
          height: 600,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(8, 145, 178, 0.12) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute',
          bottom: '-15%',
          left: '-5%',
          width: 400,
          height: 400,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(217, 119, 6, 0.06) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        {/* Logo + 标题 */}
        <div style={{ marginBottom: 48, position: 'relative' }}>
          <div style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: '#0891b2',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 24,
          }}>
            <span style={{ color: '#fff', fontWeight: 800, fontSize: 26 }}>P</span>
          </div>
          <h1 style={{
            color: '#fff',
            marginBottom: 8,
            fontSize: 'clamp(32px, 4vw, 44px)',
            fontWeight: 800,
            lineHeight: 1.15,
            fontFamily: 'var(--font-display)',
            letterSpacing: '-0.02em',
          }}>
            项目管理器
          </h1>
          <p style={{ color: 'rgba(255, 255, 255, 0.45)', fontSize: 17, maxWidth: 480, lineHeight: 1.6, marginBottom: 0 }}>
            下一代项目管理工具，为高效协作而生
          </p>
        </div>

        {/* 功能亮点 */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 16,
          maxWidth: 520,
          position: 'relative',
        }}>
          {features.map((f, i) => (
            <div key={i} style={{
              padding: '16px 18px',
              borderRadius: 12,
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
              e.currentTarget.style.borderColor = 'rgba(8, 145, 178, 0.25)';
              e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.05)';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
            >
              <div style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'rgba(8, 145, 178, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 10,
                color: '#67e8f9',
                fontSize: 18,
              }}>
                {f.icon}
              </div>
              <span style={{ color: 'rgba(255, 255, 255, 0.88)', display: 'block', fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                {f.title}
              </span>
              <span style={{ color: 'rgba(255, 255, 255, 0.35)', fontSize: 12, lineHeight: 1.5 }}>
                {f.desc}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 右侧登录表单区 */}
      <div style={{
        width: 480,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '60px 48px',
        background: '#1c1917',
        borderLeft: '1px solid rgba(255, 255, 255, 0.05)',
      }}>
        <div style={{ maxWidth: 360, width: '100%', margin: '0 auto' }}>
          <Title level={3} style={{ color: '#fff', marginBottom: 4, fontWeight: 700, fontFamily: 'var(--font-display)' }}>
            欢迎回来
          </Title>
          <Text style={{ color: 'rgba(255, 255, 255, 0.45)', fontSize: 14, display: 'block', marginBottom: 32 }}>
            登录您的账户以继续
          </Text>

          {oauthError && (
            <div style={{
              background: 'rgba(220, 38, 38, 0.1)',
              border: '1px solid rgba(220, 38, 38, 0.2)',
              borderRadius: 8,
              padding: '10px 14px',
              marginBottom: 16,
              color: '#fca5a5',
              fontSize: 13,
            }}>
              {oauthError}
            </div>
          )}

          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            autoComplete="off"
            size="large"
            requiredMark={false}
          >
            <Form.Item
              name="account"
              rules={[{ required: true, message: '请输入邮箱或工号' }]}
            >
              <Input
                prefix={<UserOutlined style={{ color: 'rgba(255, 255, 255, 0.25)' }} />}
                placeholder="邮箱地址 / 工号"
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: 10,
                  color: '#fff',
                  height: 48,
                }}
              />
            </Form.Item>

            <Form.Item
              name="password"
              rules={[
                { required: true, message: '请输入密码' },
                { min: 6, message: '密码至少6位' },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: 'rgba(255, 255, 255, 0.25)' }} />}
                placeholder="密码"
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: 10,
                  color: '#fff',
                  height: 48,
                }}
              />
            </Form.Item>

            <Form.Item style={{ marginBottom: 16, marginTop: 8 }}>
              <Button
                type="primary"
                htmlType="submit"
                block
                loading={loading}
                style={{
                  height: 48,
                  borderRadius: 10,
                  fontWeight: 600,
                  fontSize: 15,
                  background: '#0891b2',
                  border: 'none',
                  boxShadow: '0 4px 16px rgba(8, 145, 178, 0.3)',
                }}
              >
                登录
              </Button>
            </Form.Item>
          </Form>

          <Divider style={{ borderColor: 'rgba(255, 255, 255, 0.06)', marginTop: 20, marginRight: 0, marginBottom: 20, marginLeft: 0 }}>
            <Text style={{ color: 'rgba(255, 255, 255, 0.25)', fontSize: 12 }}>或</Text>
          </Divider>

          <Button
            icon={<GithubOutlined />}
            block
            size="large"
            onClick={handleGithubLogin}
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              color: 'rgba(255, 255, 255, 0.75)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 10,
              height: 48,
            }}
          >
            使用 GitHub 登录
          </Button>

          <div style={{ textAlign: 'center', marginTop: 24 }}>
            <Text style={{ color: 'rgba(255, 255, 255, 0.35)', fontSize: 13 }}>
              还没有账户？{' '}
              <Link to="/register" style={{ color: '#22d3ee', fontWeight: 500 }}>
                立即注册
              </Link>
            </Text>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
