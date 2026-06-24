import { type FC, useState } from 'react';
import { Card, Select, Switch, Button, Input, Form, Typography, Divider, Space, Spin, Tag, Row, Col } from 'antd';
import {
  GithubOutlined,
  GitlabOutlined,
  WechatWorkOutlined,
  DingtalkOutlined,
  SlackOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ApiOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Text } = Typography;

interface IntegrationConfig {
  enabled: boolean;
  webhookUrl: string;
  secret?: string;
}

interface IntegrationsData {
  github: IntegrationConfig;
  gitlab: IntegrationConfig;
  wechat_work: IntegrationConfig;
  feishu: IntegrationConfig;
  dingtalk: IntegrationConfig;
  slack: IntegrationConfig;
}

interface ProjectOption {
  id: string;
  name: string;
}

const INTEGRATION_LIST = [
  { key: 'github', label: 'GitHub', icon: <GithubOutlined style={{ fontSize: 28 }} />, color: '#333', hasSecret: true },
  { key: 'gitlab', label: 'GitLab', icon: <GitlabOutlined style={{ fontSize: 28 }} />, color: '#fc6d26', hasSecret: true },
  { key: 'wechat_work', label: '企业微信', icon: <WechatWorkOutlined style={{ fontSize: 28 }} />, color: '#07c160', hasSecret: false },
  { key: 'feishu', label: '飞书', icon: <ApiOutlined style={{ fontSize: 28 }} />, color: '#3370ff', hasSecret: false },
  { key: 'dingtalk', label: '钉钉', icon: <DingtalkOutlined style={{ fontSize: 28 }} />, color: '#0089ff', hasSecret: false },
  { key: 'slack', label: 'Slack', icon: <SlackOutlined style={{ fontSize: 28 }} />, color: '#4a154b', hasSecret: false },
];

const IntegrationPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProjectId = searchParams.get('projectId') || '';
  const queryClient = useQueryClient();
  const [testingKey, setTestingKey] = useState<string | null>(null);

  // 获取项目列表
  const { data: projectsData } = useQuery({
    queryKey: ['projects-list'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ list: ProjectOption[] }>>('/api/projects');
      return res.data.data?.list ?? [];
    },
  });

  // 获取集成配置
  const { data: integrations, isLoading } = useQuery({
    queryKey: ['integrations', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return null;
      const res = await api.get<ApiResponse<IntegrationsData>>(`/api/projects/${selectedProjectId}/integrations`);
      return res.data.data;
    },
    enabled: !!selectedProjectId,
  });

  // 更新集成配置
  const updateMutation = useMutation({
    mutationFn: async ({ type, data }: { type: string; data: Record<string, unknown> }) => {
      const res = await api.put(`/api/projects/${selectedProjectId}/integrations/${type}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['integrations', selectedProjectId] });
    },
    onError: () => {
      toast.error('保存配置失败');
    },
  });

  // 测试连接
  const testMutation = useMutation({
    mutationFn: async (type: string) => {
      const res = await api.post(`/api/projects/${selectedProjectId}/integrations/${type}/test`);
      return res.data;
    },
    onSuccess: () => {
      toast.success('测试连接成功');
    },
    onError: (error: unknown) => {
      const err = error as { response?: { data?: { error?: { message?: string } } } };
      toast.error(err?.response?.data?.error?.message || '测试连接失败');
    },
  });

  const handleToggle = (type: string, enabled: boolean) => {
    updateMutation.mutate({ type, data: { enabled } });
  };

  const handleSave = (type: string, values: Record<string, unknown>) => {
    updateMutation.mutate(
      { type, data: values },
      {
        onSuccess: () => toast.success(`${INTEGRATION_LIST.find((i) => i.key === type)?.label} 配置已保存`),
      }
    );
  };

  const handleTest = (type: string) => {
    setTestingKey(type);
    testMutation.mutate(type, {
      onSettled: () => setTestingKey(null),
    });
  };

  const handleProjectChange = (projectId: string) => {
    setSearchParams({ projectId });
  };

  return (
    <SystemPageLayout title="第三方集成">

      <Card style={{ marginBottom: 24 }}>
        <Space align="center" size="middle">
          <Text strong>选择项目：</Text>
          <Select
            placeholder="请选择项目"
            value={selectedProjectId || undefined}
            onChange={handleProjectChange}
            style={{ minWidth: 280 }}
            options={projectsData?.map((p) => ({ label: p.name, value: p.id })) || []}
            allowClear={false}
            showSearch
            optionFilterProp="label"
          />
        </Space>
      </Card>

      {!selectedProjectId ? (
        <Card>
          <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>
            请先选择一个项目以查看和配置集成
          </div>
        </Card>
      ) : isLoading ? (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin size="large" />
        </div>
      ) : (
        <Row gutter={[16, 16]}>
          {INTEGRATION_LIST.map((item) => {
            const currentConfig: IntegrationConfig | undefined = integrations?.[item.key as keyof IntegrationsData];
            const enabled = currentConfig?.enabled ?? false;

            return (
              <Col xs={24} sm={12} lg={8} key={item.key}>
                <Card
                  hoverable
                  title={
                    <Space>
                      <span style={{ color: item.color }}>{item.icon}</span>
                      <span>{item.label}</span>
                      {currentConfig && (
                        <Tag
                          icon={enabled ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                          color={enabled ? 'success' : 'default'}
                        >
                          {enabled ? '已启用' : '已禁用'}
                        </Tag>
                      )}
                    </Space>
                  }
                  extra={
                    <Switch
                      checked={enabled}
                      onChange={(checked) => handleToggle(item.key, checked)}
                      loading={updateMutation.isPending}
                    />
                  }
                >
                  {enabled && (
                    <IntegrationForm
                      type={item.key}
                      label={item.label}
                      hasSecret={item.hasSecret}
                      initialValues={{
                        webhookUrl: currentConfig?.webhookUrl || '',
                        secret: currentConfig?.secret || '',
                      }}
                      onSave={(values) => handleSave(item.key, values)}
                      onTest={() => handleTest(item.key)}
                      saving={updateMutation.isPending}
                      testing={testingKey === item.key}
                    />
                  )}
                </Card>
              </Col>
            );
          })}
        </Row>
      )}
    </SystemPageLayout>
  );
};

interface IntegrationFormProps {
  type: string;
  label: string;
  hasSecret: boolean;
  initialValues: Record<string, string>;
  onSave: (values: Record<string, unknown>) => void;
  onTest: () => void;
  saving: boolean;
  testing: boolean;
}

const IntegrationForm: FC<IntegrationFormProps> = ({
  type,
  label: _label,
  hasSecret,
  initialValues,
  onSave,
  onTest,
  saving,
  testing,
}) => {
  const [form] = Form.useForm();

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      onSave(values);
    } catch {
      // 表单验证失败
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={initialValues}
      size="small"
    >
      <Form.Item
        name="webhookUrl"
        label="Webhook URL"
        rules={[
          { required: true, message: '请输入Webhook URL' },
          { type: 'url', message: '请输入有效的URL' },
        ]}
      >
        <Input placeholder={type === 'github' || type === 'gitlab' ? 'Git 仓库 Webhook URL' : 'IM 机器人 Webhook 地址'} />
      </Form.Item>

      {hasSecret && (
        <Form.Item
          name="secret"
          label="Secret Token"
        >
          <Input.Password placeholder="Webhook Secret Token（可选）" />
        </Form.Item>
      )}

      <Divider style={{ marginTop: 8, marginRight: 0, marginBottom: 8, marginLeft: 0 }} />

      <Space>
        <Button type="primary" onClick={handleSave} loading={saving}>
          保存配置
        </Button>
        <Button onClick={onTest} loading={testing}>
          测试连接
        </Button>
      </Space>
    </Form>
  );
};

export default IntegrationPage;