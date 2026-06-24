import { type FC } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Form, Input, Button, Typography, Divider } from 'antd';
import { toast } from 'sonner';
import { MailOutlined, LockOutlined, UserOutlined, IdcardOutlined, GithubOutlined, SafetyOutlined, RocketOutlined } from '@ant-design/icons';
import useAuthStore from '@/stores/authStore';

const { Title, Text, Paragraph } = Typography;

interface RegisterFormData {
  email?: string;
  employeeId?: string;
  username: string;
  password: string;
  confirmPassword: string;
}

const API_BASE = import.meta.env.VITE_API_BASE || '';

const RegisterPage: FC = () => {
  const navigate = useNavigate();
  const register = useAuthStore((s) => s.register);
  const loading = useAuthStore((s) => s.loading);
  const [form] = Form.useForm<RegisterFormData>();

  const onFinish = async (values: RegisterFormData) => {
    try {
      await register({
        email: values.email,
        employeeId: values.employeeId,
        username: values.username,
        password: values.password,
      });
      toast.success('注册成功，已自动登录');
      navigate('/');
    } catch {
      toast.error('注册失败，请稍后重试');
    }
  };

  const handleGithubLogin = () => {
    window.location.href = `${API_BASE}/api/auth/oauth/github`;
  };

  const benefits = [
    { icon: <RocketOutlined />, text: '免费使用所有核心功能' },
    { icon: <SafetyOutlined />, text: '数据安全，支持私有化部署' },
    { icon: <SafetyOutlined />, text: '支持多平台数据无缝迁移' },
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
        <div style={{
          position: 'absolute',
          top: '-20%',
          right: '-10%',
          width: 600,
          height: 600,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(139, 92, 246, 0.12) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute',
          bottom: '-15%',
          left: '-5%',
          width: 400,
          height: 400,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(8, 145, 178, 0.1) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        <div style={{ marginBottom: 48, position: 'relative' }}>
          <div style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: 'linear-gradient(135deg, #0891b2, #9333ea)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 8px 24px rgba(8, 145, 178, 0.4)',
            marginBottom: 24,
          }}>
            <span style={{ color: '#fff', fontWeight: 800, fontSize: 26 }}>P</span>
          </div>
          <Title level={1} style={{ color: '#fff', marginBottom: 8, fontSize: 40, fontWeight: 800, lineHeight: 1.2 }}>
            开始使用
          </Title>
          <Paragraph style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: 18, maxWidth: 480, lineHeight: 1.6, marginBottom: 32 }}>
            创建账户，开启高效项目管理之旅
          </Paragraph>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 400, position: 'relative' }}>
          {benefits.map((b, i) => (
            <div key={i} style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '14px 18px',
              borderRadius: 10,
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}>
              <div style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'linear-gradient(135deg, rgba(8, 145, 178, 0.2), rgba(139, 92, 246, 0.15))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#93c5fd',
                fontSize: 16,
                flexShrink: 0,
              }}>
                {b.icon}
              </div>
              <Text style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: 14 }}>
                {b.text}
              </Text>
            </div>
          ))}
        </div>
      </div>

      {/* 右侧注册表单区 */}
      <div style={{
        width: 480,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '48px 48px',
        background: '#1c1917',
        borderLeft: '1px solid rgba(255, 255, 255, 0.06)',
        overflowY: 'auto',
      }}>
        <div style={{ maxWidth: 360, width: '100%', margin: '0 auto' }}>
          <Title level={3} style={{ color: '#fff', marginBottom: 4, fontWeight: 700 }}>
            创建账户
          </Title>
          <Text style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: 14, display: 'block', marginBottom: 28 }}>
            填写以下信息完成注册
          </Text>

          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            autoComplete="off"
            size="large"
            requiredMark={false}
          >
            <Form.Item
              name="username"
              rules={[
                { required: true, message: '请输入用户名' },
                { min: 2, message: '用户名至少2个字符' },
              ]}
            >
              <Input
                prefix={<UserOutlined style={{ color: 'rgba(255, 255, 255, 0.3)' }} />}
                placeholder="用户名 *"
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: 10,
                  color: '#fff',
                  height: 48,
                }}
              />
            </Form.Item>

            <Form.Item
              name="email"
              rules={[
                { type: 'email', message: '请输入有效的邮箱地址' },
              ]}
            >
              <Input
                prefix={<MailOutlined style={{ color: 'rgba(255, 255, 255, 0.3)' }} />}
                placeholder="邮箱地址（选填）"
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: 10,
                  color: '#fff',
                  height: 48,
                }}
              />
            </Form.Item>

            <Form.Item
              name="employeeId"
            >
              <Input
                prefix={<IdcardOutlined style={{ color: 'rgba(255, 255, 255, 0.3)' }} />}
                placeholder="工号（选填）"
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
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
                prefix={<LockOutlined style={{ color: 'rgba(255, 255, 255, 0.3)' }} />}
                placeholder="密码 *"
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: 10,
                  color: '#fff',
                  height: 48,
                }}
              />
            </Form.Item>

            <Form.Item
              name="confirmPassword"
              dependencies={['password']}
              rules={[
                { required: true, message: '请确认密码' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('password') === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error('两次输入的密码不一致'));
                  },
                }),
              ]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: 'rgba(255, 255, 255, 0.3)' }} />}
                placeholder="确认密码 *"
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: 10,
                  color: '#fff',
                  height: 48,
                }}
              />
            </Form.Item>

            <Form.Item style={{ marginBottom: 16, marginTop: 4 }}>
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
                  background: 'linear-gradient(135deg, #0891b2, #6366f1)',
                  border: 'none',
                  boxShadow: '0 4px 16px rgba(8, 145, 178, 0.4)',
                }}
              >
                注册
              </Button>
            </Form.Item>
          </Form>

          <Divider style={{ borderColor: 'rgba(255, 255, 255, 0.08)', marginTop: 16, marginRight: 0, marginBottom: 16, marginLeft: 0 }}>
            <Text style={{ color: 'rgba(255, 255, 255, 0.3)', fontSize: 12 }}>或</Text>
          </Divider>

          <Button
            icon={<GithubOutlined />}
            block
            size="large"
            onClick={handleGithubLogin}
            style={{
              background: 'rgba(255, 255, 255, 0.06)',
              color: 'rgba(255, 255, 255, 0.8)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: 10,
              height: 48,
            }}
          >
            使用 GitHub 注册
          </Button>

          <div style={{ textAlign: 'center', marginTop: 24 }}>
            <Text style={{ color: 'rgba(255, 255, 255, 0.4)', fontSize: 13 }}>
              已有账户？{' '}
              <Link to="/login" style={{ color: '#22d3ee', fontWeight: 500 }}>
                返回登录
              </Link>
            </Text>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
