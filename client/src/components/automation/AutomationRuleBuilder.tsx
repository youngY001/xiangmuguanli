import { useState, type FC } from 'react';
import {
  Card, Select, Button, Space, Input, Tag, Typography, Switch, Form,
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, ThunderboltOutlined,
  BranchesOutlined, SwapOutlined,
} from '@ant-design/icons';

const { Text } = Typography;

interface ConditionRule {
  id: string;
  field: string;
  operator: string;
  value: string;
}

interface ConditionGroup {
  id: string;
  type: 'and' | 'or';
  rules: ConditionRule[];
}

interface ActionStep {
  id: string;
  type: string;
  config: Record<string, string>;
}

interface RuleData {
  name: string;
  triggerEvent: string;
  enabled: boolean;
  conditions: ConditionGroup | null;
  actions: ActionStep[];
}

interface AutomationRuleBuilderProps {
  initialData?: Partial<RuleData>;
  onSave: (data: {
    name: string;
    triggerEvent: string;
    triggerCondition: string;
    actionType: string;
    actionConfig: Record<string, unknown>;
    enabled: boolean;
  }) => void;
  onCancel: () => void;
  saving?: boolean;
}

const TRIGGER_EVENTS = [
  { value: 'task_created', label: '任务创建' },
  { value: 'status_change', label: '状态变更' },
  { value: 'task_assigned', label: '任务被分配' },
  { value: 'task_due', label: '到期提醒' },
  { value: 'priority_change', label: '优先级变更' },
];

const CONDITION_FIELDS = [
  { value: 'status', label: '状态' },
  { value: 'priority', label: '优先级' },
  { value: 'oldStatus', label: '旧状态' },
  { value: 'newStatus', label: '新状态' },
];

const CONDITION_OPERATORS = [
  { value: 'eq', label: '等于' },
  { value: 'neq', label: '不等于' },
  { value: 'contains', label: '包含' },
  { value: 'gt', label: '大于' },
  { value: 'lt', label: '小于' },
  { value: 'in', label: '属于' },
];

const ACTION_TYPES = [
  { value: 'send_notification', label: '发送通知' },
  { value: 'add_tag', label: '添加标签' },
  { value: 'assign_user', label: '指派用户' },
  { value: 'change_status', label: '变更状态' },
  { value: 'update_field', label: '更新字段' },
  { value: 'webhook', label: '调用Webhook' },
];

let nextId = 1;
const genId = () => `_${nextId++}`;

const AutomationRuleBuilder: FC<AutomationRuleBuilderProps> = ({
  initialData,
  onSave,
  onCancel,
  saving,
}) => {
  const [name, setName] = useState(initialData?.name || '');
  const [triggerEvent, setTriggerEvent] = useState(initialData?.triggerEvent || 'task_created');
  const [enabled, setEnabled] = useState(initialData?.enabled ?? true);
  const [conditionType, setConditionType] = useState<'and' | 'or'>(
    initialData?.conditions?.type || 'and',
  );
  const [conditions, setConditions] = useState<ConditionRule[]>(
    initialData?.conditions?.rules || [],
  );
  const [actions, setActions] = useState<ActionStep[]>(
    initialData?.actions || [{ id: genId(), type: 'send_notification', config: {} }],
  );

  const addCondition = () => {
    setConditions([...conditions, { id: genId(), field: 'status', operator: 'eq', value: '' }]);
  };

  const removeCondition = (id: string) => {
    setConditions(conditions.filter((c) => c.id !== id));
  };

  const updateCondition = (id: string, key: keyof ConditionRule, value: string) => {
    setConditions(conditions.map((c) => (c.id === id ? { ...c, [key]: value } : c)));
  };

  const addAction = () => {
    setActions([...actions, { id: genId(), type: 'send_notification', config: {} }]);
  };

  const removeAction = (id: string) => {
    if (actions.length <= 1) return;
    setActions(actions.filter((a) => a.id !== id));
  };

  const updateActionType = (id: string, type: string) => {
    setActions(actions.map((a) => (a.id === id ? { ...a, type, config: {} } : a)));
  };

  const updateActionConfig = (id: string, key: string, value: string) => {
    setActions(
      actions.map((a) => (a.id === id ? { ...a, config: { ...a.config, [key]: value } } : a)),
    );
  };

  const buildConditionTree = (): string | null => {
    if (conditions.length === 0) return null;
    if (conditions.length === 1) {
      const c = conditions[0];
      return JSON.stringify({ field: c.field, operator: c.operator, value: c.value });
    }
    return JSON.stringify({
      type: conditionType,
      rules: conditions.map((c) => ({
        field: c.field,
        operator: c.operator,
        value: c.value,
      })),
    });
  };

  const handleSave = () => {
    if (!name.trim()) return;

    const primaryAction = actions[0];
    const mergedConfig: Record<string, string> = {};
    for (const action of actions) {
      Object.assign(mergedConfig, action.config);
    }
    if (actions.length > 1) {
      mergedConfig._steps = JSON.stringify(
        actions.map((a) => ({ type: a.type, config: a.config })),
      );
    }

    onSave({
      name,
      triggerEvent,
      triggerCondition: buildConditionTree() || '',
      actionType: primaryAction?.type || 'send_notification',
      actionConfig: mergedConfig,
      enabled,
    });
  };

  const renderActionConfig = (action: ActionStep) => {
    switch (action.type) {
      case 'send_notification':
        return (
          <>
            <Form.Item label="用户ID" style={{ marginBottom: 8 }}>
              <Input
                placeholder="接收通知的用户ID"
                value={action.config.userId || ''}
                onChange={(e) => updateActionConfig(action.id, 'userId', e.target.value)}
              />
            </Form.Item>
            <Form.Item label="通知标题" style={{ marginBottom: 8 }}>
              <Input
                placeholder="自动化通知"
                value={action.config.title || ''}
                onChange={(e) => updateActionConfig(action.id, 'title', e.target.value)}
              />
            </Form.Item>
            <Form.Item label="通知内容" style={{ marginBottom: 8 }}>
              <Input.TextArea
                placeholder="通知内容"
                rows={2}
                value={action.config.content || ''}
                onChange={(e) => updateActionConfig(action.id, 'content', e.target.value)}
              />
            </Form.Item>
          </>
        );
      case 'add_tag':
        return (
          <Form.Item label="标签名称" style={{ marginBottom: 8 }}>
            <Input
              placeholder="输入标签名称"
              value={action.config.tagName || ''}
              onChange={(e) => updateActionConfig(action.id, 'tagName', e.target.value)}
            />
          </Form.Item>
        );
      case 'assign_user':
        return (
          <Form.Item label="用户ID" style={{ marginBottom: 8 }}>
            <Input
              placeholder="指派给的用户ID"
              value={action.config.userId || ''}
              onChange={(e) => updateActionConfig(action.id, 'userId', e.target.value)}
            />
          </Form.Item>
        );
      case 'change_status':
        return (
          <Form.Item label="目标状态" style={{ marginBottom: 8 }}>
            <Input
              placeholder="例如: done, in_progress"
              value={action.config.status || ''}
              onChange={(e) => updateActionConfig(action.id, 'status', e.target.value)}
            />
          </Form.Item>
        );
      case 'update_field':
        return (
          <>
            <Form.Item label="字段名" style={{ marginBottom: 8 }}>
              <Select
                placeholder="选择字段"
                value={action.config.field || undefined}
                onChange={(v) => updateActionConfig(action.id, 'field', v)}
                options={[
                  { value: 'status', label: '状态' },
                  { value: 'priority', label: '优先级' },
                  { value: 'progress', label: '进度' },
                ]}
              />
            </Form.Item>
            <Form.Item label="字段值" style={{ marginBottom: 8 }}>
              <Input
                placeholder="例如: done, P1, 100"
                value={action.config.value || ''}
                onChange={(e) => updateActionConfig(action.id, 'value', e.target.value)}
              />
            </Form.Item>
          </>
        );
      case 'webhook':
        return (
          <Form.Item label="Webhook URL" style={{ marginBottom: 8 }}>
            <Input
              placeholder="https://example.com/webhook"
              value={action.config.url || ''}
              onChange={(e) => updateActionConfig(action.id, 'url', e.target.value)}
            />
          </Form.Item>
        );
      default:
        return null;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card
        title={<Space><ThunderboltOutlined /> 基本信息</Space>}
        size="small"
      >
        <Form layout="vertical">
          <Form.Item label="规则名称" required style={{ marginBottom: 12 }}>
            <Input
              placeholder="例如：任务完成自动通知"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Form.Item>
          <Form.Item label="触发事件" style={{ marginBottom: 12 }}>
            <Select
              style={{ width: '100%' }}
              value={triggerEvent}
              onChange={setTriggerEvent}
              options={TRIGGER_EVENTS}
            />
          </Form.Item>
          <Form.Item label="启用" style={{ marginBottom: 0 }}>
            <Switch checked={enabled} onChange={setEnabled} />
          </Form.Item>
        </Form>
      </Card>

      <Card
        title={<Space><BranchesOutlined /> 触发条件</Space>}
        size="small"
        extra={
          conditions.length > 1 ? (
            <Space>
              <Tag
                color={conditionType === 'and' ? 'blue' : 'orange'}
                style={{ cursor: 'pointer' }}
                onClick={() => setConditionType(conditionType === 'and' ? 'or' : 'and')}
              >
                {conditionType === 'and' ? 'AND 全部满足' : 'OR 任一满足'}
              </Tag>
              <SwapOutlined
                style={{ cursor: 'pointer', color: '#0891b2' }}
                onClick={() => setConditionType(conditionType === 'and' ? 'or' : 'and')}
              />
            </Space>
          ) : null
        }
      >
        {conditions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '12px 0', color: '#999' }}>
            <Text type="secondary">无条件限制，触发事件即执行</Text>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {conditions.map((c, idx) => (
              <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {idx > 0 && (
                  <Tag color={conditionType === 'and' ? 'blue' : 'orange'} style={{ margin: 0 }}>
                    {conditionType === 'and' ? 'AND' : 'OR'}
                  </Tag>
                )}
                <Select
                  style={{ width: 120 }}
                  value={c.field}
                  onChange={(v) => updateCondition(c.id, 'field', v)}
                  options={CONDITION_FIELDS}
                  placeholder="字段"
                />
                <Select
                  style={{ width: 100 }}
                  value={c.operator}
                  onChange={(v) => updateCondition(c.id, 'operator', v)}
                  options={CONDITION_OPERATORS}
                  placeholder="运算符"
                />
                <Input
                  style={{ flex: 1 }}
                  placeholder="值"
                  value={c.value}
                  onChange={(e) => updateCondition(c.id, 'value', e.target.value)}
                />
                <Button
                  type="text"
                  danger
                  size="small"
                  icon={<DeleteOutlined />}
                  onClick={() => removeCondition(c.id)}
                />
              </div>
            ))}
          </div>
        )}
        <Button
          type="dashed"
          icon={<PlusOutlined />}
          size="small"
          onClick={addCondition}
          style={{ marginTop: 8, width: '100%' }}
        >
          添加条件
        </Button>
      </Card>

      <Card
        title={<Space><ThunderboltOutlined /> 执行动作</Space>}
        size="small"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {actions.map((action, idx) => (
            <Card
              key={action.id}
              size="small"
              type="inner"
              title={
                <Space>
                  <Tag color="purple">步骤 {idx + 1}</Tag>
                  <Select
                    style={{ width: 180 }}
                    value={action.type}
                    onChange={(v) => updateActionType(action.id, v)}
                    options={ACTION_TYPES}
                  />
                </Space>
              }
              extra={
                actions.length > 1 ? (
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={() => removeAction(action.id)}
                  />
                ) : null
              }
            >
              {renderActionConfig(action)}
            </Card>
          ))}
        </div>
        <Button
          type="dashed"
          icon={<PlusOutlined />}
          size="small"
          onClick={addAction}
          style={{ marginTop: 8, width: '100%' }}
        >
          添加动作步骤
        </Button>
      </Card>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 8 }}>
        <Button onClick={onCancel}>取消</Button>
        <Button type="primary" onClick={handleSave} loading={saving} disabled={!name.trim()}>
          保存规则
        </Button>
      </div>
    </div>
  );
};

export default AutomationRuleBuilder;
