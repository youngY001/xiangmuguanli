import React, { useState, useEffect, type FC } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Card, Form, Input, Switch, Typography, Spin, Alert, Tag, Space, Button, Descriptions,
} from 'antd';
import { GithubOutlined, GoogleOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Title, Text } = Typography;

interface OAuthProvider {
  provider: string;
  label: string;
  enabled: boolean;
  configured: boolean;
  config: {
    clientId: string;
    callbackUrl: string;
  };
}

const PROVIDER_ICONS: Record<string, React.ReactNode> = {
  github: <GithubOutlined style={{ fontSize: 24 }} />,
  google: <GoogleOutlined style={{ fontSize: 24 }} />,
};

const OAuthConfigPage: FC = () => {
  const [selectedProvider, setSelectedProvider] = useState<string>('github');
  const [form] = Form.useForm();

  const { data: oauthData, isLoading } = useQuery({
    queryKey: ['oauth-config'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ providers: OAuthProvider[] }>>('/api/admin/oauth-config');
      return res.data.data;
    },
  });

  // 切换提供商时重置表单
  const providers = oauthData?.providers || [];
  const currentProvider = providers.find((p) => p.provider === selectedProvider);

  useEffect(() => {
    if (currentProvider) {
      form.setFieldsValue({
        enabled: currentProvider.enabled,
        clientId: currentProvider.config?.clientId || '',
        clientSecret: currentProvider.configured ? '***已配置***' : '',
      });
    }
  }, [selectedProvider, currentProvider, form]);

  const saveMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      await api.put('/api/admin/oauth-config', values);
    },
    onSuccess: () => toast.success('配置已保存，请重启服务生效'),
    onError: () => toast.error('保存失败'),
  });

  const selected = currentProvider;

  if (isLoading) return <Spin spinning style={{ width: '100%', padding: 100 }} />;

  return (
    <SystemPageLayout title="OAuth 认证配置">

      <Alert
        title="配置第三方登录提供商。修改后需要重启服务器生效。"
        type="info"
        showIcon
        style={{ marginBottom: 24, maxWidth: 720 }}
      />

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        {(oauthData?.providers || []).map((p) => (
          <Card
            key={p.provider}
            size="small"
            hoverable
            style={{
              width: 200,
              borderColor: selectedProvider === p.provider ? '#0891b2' : undefined,
              borderWidth: selectedProvider === p.provider ? 2 : 1,
            }}
            onClick={() => setSelectedProvider(p.provider)}
          >
            <div style={{ textAlign: 'center' }}>
              <Space>
                {PROVIDER_ICONS[p.provider]}
                <Title level={5} style={{ margin: 0 }}>{p.label}</Title>
              </Space>
              <div style={{ marginTop: 8 }}>
                {p.configured ? (
                  <Tag color="green" icon={<CheckCircleOutlined />}>已配置</Tag>
                ) : (
                  <Tag color="default">未配置</Tag>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>

      {selected && (
        <Card style={{ maxWidth: 640 }}>
          <Descriptions column={1} size="small" style={{ marginBottom: 24 }} items={[
            { key: '1', label: '提供商', children: selected.label },
            { key: '2', label: '状态', children: selected.configured ? (
              <Tag color="green">已配置</Tag>
            ) : (
              <Tag color="default">未配置</Tag>
            ) },
            ...(selected.config.callbackUrl ? [{ key: '3', label: '回调地址', children: <Text code>{selected.config.callbackUrl}</Text> }] : []),
          ]} />

          <Form
            form={form}
            layout="vertical"
            onFinish={(values) => {
              const payload: Record<string, unknown> = {
                provider: selected.provider,
                enabled: values.enabled,
                clientId: values.clientId,
                callbackUrl: values.callbackUrl,
              };
              // 仅在用户输入了新的 clientSecret 时才发送（掩码或空值不发送，避免覆盖已有配置）
              if (values.clientSecret && values.clientSecret !== '***已配置***') {
                payload.clientSecret = values.clientSecret;
              }
              saveMutation.mutate(payload);
            }}
          >
            <Form.Item label="启用此提供商" name="enabled" valuePropName="checked" initialValue={selected.enabled}>
              <Switch checkedChildren="开" unCheckedChildren="关" />
            </Form.Item>

            <Form.Item
              label="Client ID"
              name="clientId"
              help="从OAuth提供商开发者控制台获取"
            >
              <Input placeholder="your-client-id" />
            </Form.Item>

            <Form.Item
              label="Client Secret"
              name="clientSecret"
              help="已配置时显示掩码，仅在新输入时更新"
            >
              <Input.Password placeholder="输入新的 Client Secret 以更新" />
            </Form.Item>

            <Form.Item
              label="回调 URL"
              name="callbackUrl"
              help="OAuth授权后的回调地址"
            >
              <Input placeholder="http://your-domain.com/api/auth/callback" />
            </Form.Item>

            <Button type="primary" htmlType="submit" loading={saveMutation.isPending}>
              保存配置
            </Button>
          </Form>
        </Card>
      )}
    </SystemPageLayout>
  );
};

export default OAuthConfigPage;