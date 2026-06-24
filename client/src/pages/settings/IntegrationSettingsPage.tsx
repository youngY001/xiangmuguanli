import { useState, type FC } from 'react';
import {
  Card, Row, Col, Modal, Tabs, Form, Input, Switch, Button, Select, Tag, Space, Spin, Typography, Divider, Timeline, Empty,
} from 'antd';
import {
  GithubOutlined, GitlabOutlined, DingtalkOutlined, SlackOutlined,
  CheckCircleOutlined, CloseCircleOutlined, ApiOutlined, ThunderboltOutlined,
  HistoryOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Text } = Typography;

// ============ 类型定义 ============

interface EventSubscription {
  type: string;
  enabled: boolean;
}

interface IntegrationConfig {
  enabled: boolean;
  webhookUrl: string;
  secret?: string;
  token?: string;
  repository?: string;
  projectId?: string;
  appId?: string;
  appSecret?: string;
  corpId?: string;
  corpSecret?: string;
  agentId?: string;
  accessToken?: string;
  channel?: string;
  events?: EventSubscription[];
  projectFilter?: string[];
  pushLogs?: PushLogEntry[];
  lastPushAt?: string;
  lastPushStatus?: 'success' | 'failure';
}

interface PushLogEntry {
  timestamp: string;
  event: string;
  status: 'success' | 'failure';
  error?: string;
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

// ============ 常量 ============

const INTEGRATION_LIST = [
  { key: 'feishu', label: '飞书', icon: <ApiOutlined style={{ fontSize: 28 }} />, color: '#3370ff' },
  { key: 'dingtalk', label: '钉钉', icon: <DingtalkOutlined style={{ fontSize: 28 }} />, color: '#0089ff' },
  { key: 'wechat_work', label: '企业微信', icon: <ApiOutlined style={{ fontSize: 28 }} />, color: '#07c160' },
  { key: 'github', label: 'GitHub', icon: <GithubOutlined style={{ fontSize: 28 }} />, color: '#333' },
  { key: 'gitlab', label: 'GitLab', icon: <GitlabOutlined style={{ fontSize: 28 }} />, color: '#fc6d26' },
  { key: 'slack', label: 'Slack', icon: <SlackOutlined style={{ fontSize: 28 }} />, color: '#4a154b' },
] as const;

const EVENT_GROUPS = [
  {
    group: '任务',
    events: [
      { type: 'task.created', label: '任务创建' },
      { type: 'task.updated', label: '任务更新' },
      { type: 'task.deleted', label: '任务删除' },
      { type: 'task.status_changed', label: '任务状态变更' },
      { type: 'task.assignee_changed', label: '任务指派变更' },
    ],
  },
  {
    group: '缺陷',
    events: [
      { type: 'defect.created', label: '缺陷创建' },
      { type: 'defect.updated', label: '缺陷更新' },
      { type: 'defect.status_changed', label: '缺陷状态变更' },
    ],
  },
  {
    group: '评论',
    events: [
      { type: 'comment.mention', label: '评论@提及' },
    ],
  },
  {
    group: '需求',
    events: [
      { type: 'requirement.status_changed', label: '需求状态变更' },
    ],
  },
  {
    group: 'Sprint',
    events: [
      { type: 'sprint.started', label: 'Sprint开始' },
      { type: 'sprint.ended', label: 'Sprint结束' },
    ],
  },
];

// ============ 主页面组件 ============

const IntegrationSettingsPage: FC = () => {
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [activeIntegration, setActiveIntegration] = useState<string>('');

  // 获取项目列表
  const { data: projectsData } = useQuery({
    queryKey: ['projects-list-for-integration'],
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

  // 获取推送日志
  const { data: pushLogs } = useQuery({
    queryKey: ['integration-logs', selectedProjectId, activeIntegration],
    queryFn: async () => {
      if (!selectedProjectId || !activeIntegration) return [];
      const res = await api.get<ApiResponse<PushLogEntry[]>>(`/api/projects/${selectedProjectId}/integrations/${activeIntegration}/logs`);
      return res.data.data ?? [];
    },
    enabled: !!selectedProjectId && !!activeIntegration && modalOpen,
  });

  const handleCardClick = (key: string) => {
    setActiveIntegration(key);
    setModalOpen(true);
  };

  const handleToggle = (key: string, enabled: boolean) => {
    updateMutation.mutate({ type: key, data: { enabled } });
  };

  const currentConfig = activeIntegration ? integrations?.[activeIntegration as keyof IntegrationsData] : null;

  return (
    <SystemPageLayout title="集成配置" subtitle="管理第三方平台集成与事件推送">

      <Card style={{ marginBottom: 24 }}>
        <Space align="center" size="middle">
          <Text strong>选择项目：</Text>
          <Select
            placeholder="请选择项目"
            value={selectedProjectId || undefined}
            onChange={setSelectedProjectId}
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
          <Empty description="请先选择一个项目以查看和配置集成" />
        </Card>
      ) : isLoading ? (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin size="large" />
        </div>
      ) : (
        <Row gutter={[16, 16]}>
          {INTEGRATION_LIST.map((item) => {
            const cfg = integrations?.[item.key as keyof IntegrationsData];
            const enabled = cfg?.enabled ?? false;
            const hasWebhook = !!(cfg?.webhookUrl);

            return (
              <Col xs={24} sm={12} lg={8} key={item.key}>
                <Card
                  hoverable
                  style={{ cursor: 'pointer' }}
                  onClick={() => handleCardClick(item.key)}
                  styles={{
                    body: { padding: '20px 24px' },
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Space size={12} align="center">
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 12,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: enabled ? `${item.color}15` : 'var(--color-bg-secondary, #f5f5f5)',
                          color: enabled ? item.color : 'var(--color-text-tertiary, #999)',
                          transition: 'all 0.3s',
                        }}
                      >
                        {item.icon}
                      </div>
                      <div>
                        <Text strong style={{ fontSize: 15 }}>{item.label}</Text>
                        <div style={{ marginTop: 4 }}>
                          {enabled && hasWebhook ? (
                            <Tag icon={<CheckCircleOutlined />} color="success" style={{ margin: 0 }}>已连接</Tag>
                          ) : enabled ? (
                            <Tag icon={<CloseCircleOutlined />} color="warning" style={{ margin: 0 }}>未完成</Tag>
                          ) : (
                            <Tag style={{ margin: 0 }}>未连接</Tag>
                          )}
                        </div>
                      </div>
                    </Space>
                    <Switch
                      checked={enabled}
                      onChange={(checked) => handleToggle(item.key, checked)}
                      onClick={(_, e) => e.stopPropagation()}
                      loading={updateMutation.isPending}
                    />
                  </div>
                  {cfg?.lastPushAt && (
                    <div style={{ marginTop: 12, fontSize: 12, color: 'var(--color-text-tertiary, #999)' }}>
                      <HistoryOutlined style={{ marginRight: 4 }} />
                      最近推送: {new Date(cfg.lastPushAt).toLocaleString('zh-CN')}
                      {cfg.lastPushStatus === 'success' ? (
                        <CheckCircleOutlined style={{ marginLeft: 8, color: 'var(--color-success, #22c55e)' }} />
                      ) : cfg.lastPushStatus === 'failure' ? (
                        <CloseCircleOutlined style={{ marginLeft: 8, color: 'var(--color-error, #ef4444)' }} />
                      ) : null}
                    </div>
                  )}
                </Card>
              </Col>
            );
          })}
        </Row>
      )}

      {/* 配置弹窗 */}
      <Modal
        title={
          <Space>
            {INTEGRATION_LIST.find((i) => i.key === activeIntegration)?.icon}
            <span>{INTEGRATION_LIST.find((i) => i.key === activeIntegration)?.label} 集成配置</span>
          </Space>
        }
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
        width={680}
        destroyOnClose
      >
        {activeIntegration && currentConfig && (
          <IntegrationConfigTabs
            type={activeIntegration}
            config={currentConfig}
            projectId={selectedProjectId}
            projects={projectsData || []}
            pushLogs={pushLogs || []}
            onSave={(data) => updateMutation.mutate({ type: activeIntegration, data })}
            onTest={() => testMutation.mutate(activeIntegration)}
            saving={updateMutation.isPending}
            testing={testMutation.isPending}
          />
        )}
      </Modal>
    </SystemPageLayout>
  );
};

// ============ 配置弹窗 Tabs 组件 ============

interface IntegrationConfigTabsProps {
  type: string;
  config: IntegrationConfig;
  projectId: string;
  projects: ProjectOption[];
  pushLogs: PushLogEntry[];
  onSave: (data: Record<string, unknown>) => void;
  onTest: () => void;
  saving: boolean;
  testing: boolean;
}

const IntegrationConfigTabs: FC<IntegrationConfigTabsProps> = ({
  type, config, projectId, projects, pushLogs, onSave, onTest, saving, testing,
}) => {
  const [activeTab, setActiveTab] = useState('config');

  const tabItems = [
    {
      key: 'config',
      label: '基本配置',
      children: (
        <ConfigForm
          type={type}
          config={config}
          onSave={onSave}
          onTest={onTest}
          saving={saving}
          testing={testing}
        />
      ),
    },
    {
      key: 'events',
      label: '事件订阅',
      children: (
        <EventSubscriptionPanel
          events={config.events || []}
          projectFilter={config.projectFilter || []}
          projectId={projectId}
          projects={projects}
          onSave={onSave}
          saving={saving}
        />
      ),
    },
    {
      key: 'logs',
      label: '推送日志',
      children: <PushLogsPanel logs={pushLogs} />,
    },
  ];

  return <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />;
};

// ============ 配置表单组件 ============

interface ConfigFormProps {
  type: string;
  config: IntegrationConfig;
  onSave: (data: Record<string, unknown>) => void;
  onTest: () => void;
  saving: boolean;
  testing: boolean;
}

const ConfigForm: FC<ConfigFormProps> = ({ type, config, onSave, onTest, saving, testing }) => {
  const [form] = Form.useForm();

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      onSave(values);
    } catch {
      // 表单验证失败
    }
  };

  // 根据集成类型渲染不同的配置字段
  const renderFields = () => {
    switch (type) {
      case 'feishu':
        return (
          <>
            <Form.Item name="webhookUrl" label="Webhook URL" rules={[{ required: true, message: '请输入Webhook URL' }, { type: 'url', message: '请输入有效的URL' }]}>
              <Input placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..." />
            </Form.Item>
            <Form.Item name="appId" label="App ID">
              <Input placeholder="飞书应用 App ID" />
            </Form.Item>
            <Form.Item name="appSecret" label="App Secret">
              <Input.Password placeholder="飞书应用 App Secret" />
            </Form.Item>
          </>
        );
      case 'dingtalk':
        return (
          <>
            <Form.Item name="webhookUrl" label="Webhook URL" rules={[{ required: true, message: '请输入Webhook URL' }, { type: 'url', message: '请输入有效的URL' }]}>
              <Input placeholder="https://oapi.dingtalk.com/robot/send?access_token=..." />
            </Form.Item>
            <Form.Item name="accessToken" label="Access Token">
              <Input.Password placeholder="钉钉机器人 Access Token" />
            </Form.Item>
            <Form.Item name="secret" label="Secret">
              <Input.Password placeholder="钉钉机器人加签 Secret" />
            </Form.Item>
          </>
        );
      case 'wechat_work':
        return (
          <>
            <Form.Item name="webhookUrl" label="Webhook URL" rules={[{ required: true, message: '请输入Webhook URL' }, { type: 'url', message: '请输入有效的URL' }]}>
              <Input placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..." />
            </Form.Item>
            <Form.Item name="corpId" label="Corp ID">
              <Input placeholder="企业微信 Corp ID" />
            </Form.Item>
            <Form.Item name="corpSecret" label="Corp Secret">
              <Input.Password placeholder="企业微信 Corp Secret" />
            </Form.Item>
            <Form.Item name="agentId" label="Agent ID">
              <Input placeholder="企业微信应用 Agent ID" />
            </Form.Item>
          </>
        );
      case 'github':
        return (
          <>
            <Form.Item name="webhookUrl" label="Webhook URL" rules={[{ required: true, message: '请输入Webhook URL' }, { type: 'url', message: '请输入有效的URL' }]}>
              <Input placeholder="GitHub Webhook URL" />
            </Form.Item>
            <Form.Item name="token" label="Token">
              <Input.Password placeholder="GitHub Personal Access Token" />
            </Form.Item>
            <Form.Item name="secret" label="Secret">
              <Input.Password placeholder="Webhook Secret" />
            </Form.Item>
            <Form.Item name="repository" label="Repository">
              <Input placeholder="owner/repo" />
            </Form.Item>
          </>
        );
      case 'gitlab':
        return (
          <>
            <Form.Item name="webhookUrl" label="Webhook URL" rules={[{ required: true, message: '请输入Webhook URL' }, { type: 'url', message: '请输入有效的URL' }]}>
              <Input placeholder="GitLab Webhook URL" />
            </Form.Item>
            <Form.Item name="token" label="Token">
              <Input.Password placeholder="GitLab Access Token" />
            </Form.Item>
            <Form.Item name="secret" label="Secret">
              <Input.Password placeholder="Webhook Secret Token" />
            </Form.Item>
            <Form.Item name="projectId" label="Project ID">
              <Input placeholder="GitLab Project ID" />
            </Form.Item>
          </>
        );
      case 'slack':
        return (
          <>
            <Form.Item name="webhookUrl" label="Webhook URL" rules={[{ required: true, message: '请输入Webhook URL' }, { type: 'url', message: '请输入有效的URL' }]}>
              <Input placeholder="https://hooks.slack.com/services/..." />
            </Form.Item>
            <Form.Item name="channel" label="Channel">
              <Input placeholder="#channel-name" />
            </Form.Item>
          </>
        );
      default:
        return (
          <Form.Item name="webhookUrl" label="Webhook URL" rules={[{ required: true, message: '请输入Webhook URL' }]}>
            <Input placeholder="Webhook URL" />
          </Form.Item>
        );
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{
        webhookUrl: config.webhookUrl || '',
        secret: config.secret || '',
        token: config.token || '',
        repository: config.repository || '',
        projectId: config.projectId || '',
        appId: config.appId || '',
        appSecret: config.appSecret || '',
        corpId: config.corpId || '',
        corpSecret: config.corpSecret || '',
        agentId: config.agentId || '',
        accessToken: config.accessToken || '',
        channel: config.channel || '',
      }}
      onFinish={handleSave}
    >
      {renderFields()}

      <Divider style={{ margin: '12px 0' }} />

      <Space>
        <Button type="primary" htmlType="submit" loading={saving}>
          保存配置
        </Button>
        <Button onClick={onTest} loading={testing} icon={<ThunderboltOutlined />}>
          测试连接
        </Button>
      </Space>
    </Form>
  );
};

// ============ 事件订阅面板组件 ============

interface EventSubscriptionPanelProps {
  events: EventSubscription[];
  projectFilter: string[];
  projectId: string;
  projects: ProjectOption[];
  onSave: (data: Record<string, unknown>) => void;
  saving: boolean;
}

const EventSubscriptionPanel: FC<EventSubscriptionPanelProps> = ({
  events, projectFilter, projectId: _projectId, projects, onSave, saving,
}) => {
  const [localEvents, setLocalEvents] = useState<EventSubscription[]>(events);
  const [localFilter, setLocalFilter] = useState<string[]>(projectFilter);

  const handleEventToggle = (eventType: string, enabled: boolean) => {
    setLocalEvents((prev) =>
      prev.map((e) => (e.type === eventType ? { ...e, enabled } : e))
    );
  };

  const handleGroupToggle = (groupEvents: Array<{ type: string; label: string }>, enabled: boolean) => {
    const groupTypes = new Set(groupEvents.map((e) => e.type));
    setLocalEvents((prev) =>
      prev.map((e) => (groupTypes.has(e.type) ? { ...e, enabled } : e))
    );
  };

  const handleSelectAll = () => {
    setLocalEvents((prev) => prev.map((e) => ({ ...e, enabled: true })));
  };

  const handleDeselectAll = () => {
    setLocalEvents((prev) => prev.map((e) => ({ ...e, enabled: false })));
  };

  const handleSave = () => {
    onSave({
      events: localEvents,
      projectFilter: localFilter,
    });
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Text strong>选择要推送的事件类型</Text>
        <Space size={4}>
          <Button size="small" type="link" onClick={handleSelectAll}>全选</Button>
          <Button size="small" type="link" onClick={handleDeselectAll}>全不选</Button>
        </Space>
      </div>

      {EVENT_GROUPS.map((group) => {
        const groupEvents = group.events;
        const allEnabled = groupEvents.every((ge) =>
          localEvents.find((e) => e.type === ge.type)?.enabled
        );

        return (
          <Card
            key={group.group}
            size="small"
            style={{ marginBottom: 12 }}
            title={
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text strong style={{ fontSize: 13 }}>{group.group}</Text>
                <Switch
                  size="small"
                  checked={allEnabled}
                  onChange={(checked) => handleGroupToggle(groupEvents, checked)}
                />
              </div>
            }
          >
            <Row gutter={[8, 8]}>
              {groupEvents.map((ge) => {
                const eventConfig = localEvents.find((e) => e.type === ge.type);
                const enabled = eventConfig?.enabled ?? true;

                return (
                  <Col key={ge.type}>
                    <Tag
                      style={{
                        cursor: 'pointer',
                        userSelect: 'none',
                        padding: '4px 12px',
                        borderRadius: 6,
                        background: enabled ? 'var(--color-primary-bg, rgba(8,145,178,0.06))' : 'transparent',
                        borderColor: enabled ? 'var(--color-primary-border, rgba(8,145,178,0.2))' : 'var(--color-border, #d9d9d9)',
                        color: enabled ? 'var(--color-primary, #0891b2)' : 'var(--color-text-tertiary, #999)',
                        transition: 'all 0.2s',
                      }}
                      onClick={() => handleEventToggle(ge.type, !enabled)}
                    >
                      {enabled ? <CheckCircleOutlined style={{ marginRight: 4 }} /> : <CloseCircleOutlined style={{ marginRight: 4 }} />}
                      {ge.label}
                    </Tag>
                  </Col>
                );
              })}
            </Row>
          </Card>
        );
      })}

      <Divider style={{ margin: '16px 0 12px' }} />

      <div style={{ marginBottom: 16 }}>
        <Text strong style={{ display: 'block', marginBottom: 8 }}>项目筛选</Text>
        <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
          仅推送指定项目的事件，留空则推送所有项目
        </Text>
        <Select
          mode="multiple"
          placeholder="选择项目（留空则推送所有项目）"
          value={localFilter}
          onChange={setLocalFilter}
          style={{ width: '100%' }}
          options={projects.map((p) => ({ label: p.name, value: p.id }))}
          showSearch
          optionFilterProp="label"
          allowClear
        />
      </div>

      <Button type="primary" onClick={handleSave} loading={saving}>
        保存事件配置
      </Button>
    </div>
  );
};

// ============ 推送日志面板组件 ============

interface PushLogsPanelProps {
  logs: PushLogEntry[];
}

const PushLogsPanel: FC<PushLogsPanelProps> = ({ logs }) => {
  if (!logs || logs.length === 0) {
    return <Empty description="暂无推送日志" />;
  }

  return (
    <Timeline
      items={logs.map((log) => ({
        color: log.status === 'success' ? 'green' : 'red',
        children: (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Space>
                {log.status === 'success' ? (
                  <Tag color="success" icon={<CheckCircleOutlined />} style={{ margin: 0 }}>成功</Tag>
                ) : (
                  <Tag color="error" icon={<CloseCircleOutlined />} style={{ margin: 0 }}>失败</Tag>
                )}
                <Text style={{ fontSize: 13 }}>{log.event}</Text>
              </Space>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {new Date(log.timestamp).toLocaleString('zh-CN')}
              </Text>
            </div>
            {log.error && (
              <Text type="danger" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                {log.error}
              </Text>
            )}
          </div>
        ),
      }))}
    />
  );
};

export default IntegrationSettingsPage;
