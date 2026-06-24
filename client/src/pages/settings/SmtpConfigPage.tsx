import { useState, type FC } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, Form, Input, InputNumber, Button, Typography, Spin, Alert, Tag, Descriptions, Space, Divider, Switch } from 'antd';
import { CheckCircleOutlined, ExclamationCircleOutlined, SendOutlined } from '@ant-design/icons';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Title } = Typography;

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  configured: boolean;
}

const SmtpConfigPage: FC = () => {
  const [testEmail, setTestEmail] = useState('');
  const [testing, setTesting] = useState(false);

  const { data: config, isLoading } = useQuery({
    queryKey: ['smtp-config'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<SmtpConfig>>('/api/admin/smtp-config');
      return res.data.data ?? null;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (values: { host: string; port: number; secure: boolean; user: string; pass: string; from: string }) => {
      await api.put('/api/admin/smtp-config', values);
    },
    onSuccess: () => toast.success('配置已保存，请重启服务生效'),
    onError: () => toast.error('保存失败'),
  });

  const handleTestEmail = async () => {
    if (!testEmail) { toast.error('请输入测试邮箱'); return; }
    setTesting(true);
    try {
      await api.post('/api/admin/smtp-config/test', { to: testEmail });
      toast.success('测试邮件发送成功');
    } catch {
      toast.error('发送失败，请检查配置');
    } finally {
      setTesting(false);
    }
  };

  if (isLoading) return <Spin spinning style={{ width: '100%', padding: 100 }} />;

  return (
    <SystemPageLayout title="邮件服务配置">

      <Card style={{ maxWidth: 640 }}>
        {config && (
          <Descriptions column={1} size="small" style={{ marginBottom: 24 }} items={[
            { key: '1', label: '服务状态', children: config.configured ? (
              <Tag color="green" icon={<CheckCircleOutlined />}>已连接</Tag>
            ) : (
              <Tag color="red" icon={<ExclamationCircleOutlined />}>未配置/不可用</Tag>
            ) },
          ]} />
        )}

        <Alert
          title="SMTP 配置目前通过环境变量管理。修改后需要重启服务器。"
          type="info"
          showIcon
          style={{ marginBottom: 24 }}
        />

        <Form
          layout="vertical"
          initialValues={config || {}}
          onFinish={(values) => {
            const payload: Record<string, unknown> = {
              host: values.host,
              port: values.port,
              secure: values.secure ?? false,
              user: values.user,
              pass: values.password && values.password !== '***已配置***' ? values.password : undefined,
              from: values.from,
            };
            // 过滤掉 undefined 值，避免覆盖已有配置
            Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key]);
            updateMutation.mutate(payload as any);
          }}
        >
          <Form.Item label="SMTP 服务器地址" name="host" rules={[{ required: true, message: '请输入SMTP主机地址' }]}>
            <Input placeholder="smtp.gmail.com" />
          </Form.Item>
          <Form.Item label="端口" name="port" rules={[{ required: true, message: '请输入端口号' }]}>
            <InputNumber min={1} max={65535} style={{ width: '100%' }} placeholder="587" />
          </Form.Item>
          <Form.Item label="SSL/TLS" name="secure" valuePropName="checked">
            <Switch checkedChildren="开" unCheckedChildren="关" />
          </Form.Item>
          <Form.Item label="用户名/邮箱" name="user">
            <Input placeholder="your-email@example.com" />
          </Form.Item>
          <Form.Item label="密码" name="password">
            <Input.Password placeholder="SMTP 密码或应用专用密码" />
          </Form.Item>
          <Form.Item label="发件人地址" name="from">
            <Input placeholder="noreply@example.com" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={updateMutation.isPending}>
            保存配置
          </Button>
        </Form>

        <Divider />

        <Title level={5}>测试邮件发送</Title>
        <Space>
          <Input
            placeholder="输入测试邮箱地址"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            style={{ width: 300 }}
          />
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={handleTestEmail}
            loading={testing}
          >
            发送测试邮件
          </Button>
        </Space>
      </Card>
    </SystemPageLayout>
  );
};

export default SmtpConfigPage;