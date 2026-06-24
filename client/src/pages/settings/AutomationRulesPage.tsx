import { useState, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Button, Select, Typography, Space, Empty, Spin, Tag, Popconfirm, Drawer,
  Switch,
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, EditOutlined,
  NotificationOutlined, BranchesOutlined, FileSearchOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import SystemPageLayout from '@/components/ui/SystemPageLayout';
import AutomationRuleBuilder from '@/components/automation/AutomationRuleBuilder';
import AutomationExecutionLogs from '@/components/automation/AutomationExecutionLogs';

const { Text } = Typography;

interface ProjectSimple {
  id: string;
  name: string;
}

interface AutomationRule {
  id: string;
  projectId: string;
  name: string;
  triggerEvent: string;
  triggerCondition: string;
  actionType: string;
  actionConfig: Record<string, string>;
  enabled: boolean;
}

// 与后端 Prisma schema 对齐的触发事件枚举
const TRIGGER_EVENTS: Record<string, string> = {
  task_created: '任务创建',
  status_change: '状态变更',
  task_assigned: '任务被分配',
  task_due: '到期提醒',
  priority_change: '优先级变更',
  task_completed: '任务完成',
};
// 操作类型 - 去除重复项，统一使用一种命名
const ACTION_TYPES: Record<string, string> = {
  notify: '发送通知',
  add_tag: '添加标签',
  assign: '指派用户',
  change_status: '变更状态',
  set_field: '更新字段',
  webhook: '调用Webhook',
};

const AutomationRulesPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProjectId = searchParams.get('projectId') || '';
  const queryClient = useQueryClient();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [editingRule, setEditingRule] = useState<AutomationRule | null>(null);
  const [logsDrawerVisible, setLogsDrawerVisible] = useState(false);
  const [logsRuleId, setLogsRuleId] = useState<string>('');

  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectSimple[]>>('/api/projects', { params: { pageSize: 100 } });
      return (res.data.data || []) as ProjectSimple[];
    },
  });

  const { data: rules, isLoading } = useQuery({
    queryKey: ['automation-rules', selectedProjectId],
    queryFn: async () => {
      const params = selectedProjectId ? { projectId: selectedProjectId } : {};
      const res = await api.get<ApiResponse<AutomationRule[]>>('/api/automation-rules', { params });
      return res.data.data || [];
    },
    enabled: true,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/automation-rules/${id}`),
    onSuccess: () => {
      toast.success('规则已删除');
      queryClient.invalidateQueries({ queryKey: ['automation-rules', selectedProjectId] });
    },
    onError: () => toast.error('删除失败'),
  });

  const saveMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      if (editingRule) {
        await api.put(`/api/automation-rules/${editingRule.id}`, values);
      } else {
        await api.post('/api/automation-rules', { ...values, projectId: selectedProjectId });
      }
    },
    onSuccess: () => {
      toast.success(editingRule ? '规则已更新' : '规则已创建');
      setDrawerVisible(false);
      setEditingRule(null);
      queryClient.invalidateQueries({ queryKey: ['automation-rules', selectedProjectId] });
    },
    onError: () => toast.error('保存失败'),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) =>
      api.put(`/api/automation-rules/${id}`, { enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['automation-rules', selectedProjectId] }),
    onError: () => toast.error('操作失败'),
  });

  const handleOpenCreate = () => {
    setEditingRule(null);
    setDrawerVisible(true);
  };

  const handleOpenEdit = (rule: AutomationRule) => {
    setEditingRule(rule);
    setDrawerVisible(true);
  };

  const handleViewLogs = (ruleId: string) => {
    setLogsRuleId(ruleId);
    setLogsDrawerVisible(true);
  };

  const parseConditions = (conditionStr: string) => {
    if (!conditionStr) return null;
    try {
      const parsed = JSON.parse(conditionStr);
      if (parsed.type === 'and' || parsed.type === 'or') {
        return {
          type: parsed.type,
          rules: (parsed.rules || []).map((r: any) => ({
            id: r.field + r.operator,
            field: r.field,
            operator: r.operator,
            value: r.value,
          })),
        };
      }
      return {
        type: 'and' as const,
        rules: [{
          id: parsed.field + parsed.operator,
          field: parsed.field,
          operator: parsed.operator,
          value: parsed.value,
        }],
      };
    } catch {
      return null;
    }
  };

  const parseActions = (rule: AutomationRule) => {
    const steps = [];
    steps.push({ id: '1', type: rule.actionType, config: rule.actionConfig || {} });
    if (rule.actionConfig?._steps) {
      try {
        const extraSteps = JSON.parse(rule.actionConfig._steps as string);
        extraSteps.forEach((s: any, idx: number) => {
          if (idx > 0) {
            steps.push({ id: String(idx + 1), type: s.type, config: s.config || {} });
          }
        });
      } catch {
        // actionConfig._steps 解析失败时使用默认的单步骤配置，无需中断流程
        console.warn('解析自动化规则额外步骤失败，将使用默认配置');
      }
    }
    return steps;
  };

  return (
    <SystemPageLayout title="自动化规则配置" extra={
      <Space>
        <Select
          value={selectedProjectId || undefined}
          showSearch
          style={{ width: 200 }}
          placeholder="全部项目"
          allowClear
          filterOption={(input, option) =>
            (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
          }
          options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
          onChange={(value) => setSearchParams(value ? { projectId: value } : {})}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleOpenCreate} disabled={!selectedProjectId}>
          新建规则
        </Button>
      </Space>
    }>

      <Spin spinning={isLoading}>
        {(!rules || rules.length === 0) ? (
          <Card>
            <Empty description="暂无自动化规则" image={Empty.PRESENTED_IMAGE_SIMPLE}>
              <Button type="primary" icon={<PlusOutlined />} onClick={handleOpenCreate}>
                创建第一个规则
              </Button>
            </Empty>
          </Card>
        ) : (
          rules.map((rule) => (
            <Card
              key={rule.id}
              size="small"
              style={{ marginBottom: 12 }}
              styles={{ body: { padding: '12px 16px' } }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Space>
                    <Text strong>{rule.name}</Text>
                    <Tag color={rule.enabled ? 'green' : 'default'}>
                      {rule.enabled ? '启用' : '禁用'}
                    </Tag>
                  </Space>
                  <div style={{ marginTop: 4 }}>
                    <Space size={8}>
                      <Tag icon={<BranchesOutlined />} color="blue">
                        触发: {TRIGGER_EVENTS[rule.triggerEvent] || rule.triggerEvent}
                      </Tag>
                      <Tag icon={<NotificationOutlined />} color="purple">
                        操作: {ACTION_TYPES[rule.actionType] || rule.actionType}
                      </Tag>
                      {rule.actionType === 'notify' && (
                        <Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                          {`模板: ${rule.actionConfig?.messageTemplate || rule.actionConfig?.content || ''}`}
                        </Text>
                      )}
                      {rule.actionType === 'assign' && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          指派给: {rule.actionConfig?.userId || rule.actionConfig?.assigneeId || ''}
                        </Text>
                      )}
                      {rule.actionType === 'add_tag' && rule.actionConfig?.tagName && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          标签: {rule.actionConfig.tagName}
                        </Text>
                      )}
                      {rule.actionType === 'change_status' && rule.actionConfig?.status && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          变更为: {rule.actionConfig.status}
                        </Text>
                      )}
                      {rule.actionType === 'set_field' && rule.actionConfig?.field && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          设置 {rule.actionConfig.field} = {rule.actionConfig.value}
                        </Text>
                      )}
                      {rule.actionType === 'webhook' && rule.actionConfig?.url && (
                        <Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                          URL: {rule.actionConfig.url}
                        </Text>
                      )}
                    </Space>
                  </div>
                </div>
                <Space>
                  <Button
                    size="small"
                    icon={<FileSearchOutlined />}
                    onClick={() => handleViewLogs(rule.id)}
                  >
                    日志
                  </Button>
                  <Switch
                    size="small"
                    checked={rule.enabled}
                    onChange={(checked) =>
                      toggleMutation.mutate({ id: rule.id, enabled: checked })
                    }
                  />
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => handleOpenEdit(rule)}
                  >
                    编辑
                  </Button>
                  <Popconfirm
                    title="确认删除此规则？"
                    onConfirm={() => deleteMutation.mutate(rule.id)}
                  >
                    <Button size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                </Space>
              </div>
            </Card>
          ))
        )}
      </Spin>

      <Drawer
        title={editingRule ? '编辑自动化规则' : '新建自动化规则'}
        open={drawerVisible}
        onClose={() => { setDrawerVisible(false); setEditingRule(null); }}
        width={560}
        destroyOnClose
      >
        <AutomationRuleBuilder
          initialData={
            editingRule
              ? {
                  name: editingRule.name,
                  triggerEvent: editingRule.triggerEvent,
                  enabled: editingRule.enabled,
                  conditions: parseConditions(editingRule.triggerCondition),
                  actions: parseActions(editingRule),
                }
              : undefined
          }
          onSave={(values) => saveMutation.mutate(values)}
          onCancel={() => { setDrawerVisible(false); setEditingRule(null); }}
          saving={saveMutation.isPending}
        />
      </Drawer>

      <Drawer
        title="执行日志"
        open={logsDrawerVisible}
        onClose={() => { setLogsDrawerVisible(false); setLogsRuleId(''); }}
        width={800}
        destroyOnClose
      >
        {logsRuleId && <AutomationExecutionLogs ruleId={logsRuleId} />}
      </Drawer>
    </SystemPageLayout>
  );
};

export default AutomationRulesPage;
