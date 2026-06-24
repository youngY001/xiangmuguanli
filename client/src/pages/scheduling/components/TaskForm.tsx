import { type FC, useState, lazy, Suspense } from 'react';
import { Form, Input, InputNumber, Select, DatePicker, Typography, Row, Col, Switch, Card, Tag, Button, Modal } from 'antd';
import type { FormInstance } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { LinkOutlined, FileTextOutlined, PlusOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { PRIORITY_CONFIG } from '../types';
import type { Task, User, Requirement, Sprint, TagItem } from '../types';
const LazyMentionEditor = lazy(() => import('@/components/composite/MentionEditor'));
import CustomFieldValues from '@/components/custom-fields/CustomFieldValues';
import api from '@/services/api';
import { toast } from 'sonner';

const { Text } = Typography;
const { TextArea } = Input;

interface SchemeOption {
  id: string;
  title: string;
  status: string;
  priority: string;
}

interface TaskFormProps {
  form: FormInstance;
  users: User[];
  requirements: Requirement[];
  sprints: Sprint[];
  tasks: Task[];
  tags: TagItem[];
  statusConfig: Record<string, { color: string; label: string }>;
  editingTask: Task | null;
  isEditing: boolean;
  projectId?: string;
}

const formItemStyle = { marginBottom: 16 };

// 方案状态颜色映射
const schemeStatusConfig: Record<string, { color: string; label: string }> = {
  draft: { color: 'default', label: '草稿' },
  submitted: { color: 'blue', label: '已提交' },
  reviewing: { color: 'processing', label: '审查中' },
  approved: { color: 'success', label: '已批准' },
  revision_needed: { color: 'warning', label: '需修订' },
};

// 快速创建方案的优先级选项
const schemePriorityOptions = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
  { value: 'critical', label: '紧急' },
];

// 快速新建方案弹窗组件
const CreateSchemeModalInner: FC<{
  open: boolean;
  onCancel: () => void;
  onSuccess: (data: SchemeOption) => void;
  projectId: string;
  initialTitle?: string;
}> = ({ open, onCancel, onSuccess, projectId, initialTitle }) => {
  const [newSchemeForm] = Form.useForm();
  const queryClient = useQueryClient();

  const createSchemeMutation = useMutation({
    mutationFn: async (values: { title: string; content?: string; priority?: string }) => {
      const res = await api.post(`/api/projects/${projectId}/schemes`, values);
      return res.data.data as SchemeOption;
    },
    onSuccess: (data) => {
      toast.success('方案创建成功');
      queryClient.invalidateQueries({ queryKey: ['schemes-for-task'] });
      onSuccess(data);
    },
    onError: () => {
      toast.error('方案创建失败');
    },
  });

  return (
    <Modal
      title="快速新建方案"
      open={open}
      onOk={async () => {
        try {
          const values = await newSchemeForm.validateFields();
          createSchemeMutation.mutate(values);
        } catch {
          // 校验失败
        }
      }}
      onCancel={onCancel}
      confirmLoading={createSchemeMutation.isPending}
      okText="创建并关联"
      cancelText="取消"
      destroyOnHidden
      width={520}
    >
      <Form
        form={newSchemeForm}
        layout="vertical"
        initialValues={{ priority: 'medium', title: initialTitle }}
      >
        <Form.Item
          name="title"
          label="方案标题"
          rules={[{ required: true, message: '请输入方案标题' }]}
        >
          <Input placeholder="输入方案标题" autoFocus />
        </Form.Item>

        <Form.Item name="content" label="方案内容">
          <TextArea rows={4} placeholder="输入方案详细内容（支持 Markdown）" />
        </Form.Item>

        <Form.Item name="priority" label="优先级">
          <Select options={schemePriorityOptions} />
        </Form.Item>

        <div style={{ background: '#fafafa', padding: '10px 12px', borderRadius: 6, marginTop: 8 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            提示：创建后可在方案管理页面补充流程图、版本管理等详细信息。
            如需立即编辑完整内容，可在创建后点击&quot;前往完整编辑&quot;。
          </Text>
        </div>
      </Form>
    </Modal>
  );
};

const TaskForm: FC<TaskFormProps> = ({
  form,
  users,
  requirements,
  sprints,
  tasks,
  tags,
  statusConfig,
  editingTask,
  isEditing: _isEditing,
  projectId,
}) => {
  const isKeyTask = Form.useWatch('isKeyTask', form) || false;
  const selectedSchemeId = Form.useWatch('schemeId', form);
  const _queryClient = useQueryClient();

  // 快速新建方案状态
  const [createSchemeModalOpen, setCreateSchemeModalOpen] = useState(false);

  // 获取项目方案列表（仅关键任务时需要）
  const { data: schemeListData } = useQuery({
    queryKey: ['schemes-for-task', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await api.get(`/api/projects/${projectId}/schemes`, {
        params: { pageSize: 1000 },
      });
      return (res.data?.data?.items || []) as SchemeOption[];
    },
    enabled: !!projectId && isKeyTask,
  });

  // 获取选中方案的详情
  const selectedScheme = schemeListData?.find((s) => s.id === selectedSchemeId);

  const handleCreateSchemeSuccess = (data: SchemeOption) => {
    // 自动选中刚创建的方案
    form.setFieldsValue({
      schemeId: data.id,
    });
    setCreateSchemeModalOpen(false);
  };

  return (
    <Form form={form} layout="vertical" initialValues={{ priority: 'medium', status: 'todo', isKeyTask: false }}>
      {/* ===== 标题 & 描述 ===== */}
      <Form.Item
        name="title"
        label="任务标题"
        rules={[{ required: true, message: '请输入任务标题' }]}
        style={formItemStyle}
      >
        <Input placeholder="输入任务名称" size="large" />
      </Form.Item>

      <Form.Item name="description" label="描述" style={formItemStyle}>
        <Suspense fallback={<div style={{ minHeight: 100, border: '1px solid #d9d9d9', borderRadius: 8, padding: 8, color: '#999' }}>加载编辑器...</div>}>
          <LazyMentionEditor
            placeholder="描述任务详情，输入 @ 提及成员..."
            style={{ minHeight: 100, borderRadius: 8 }}
          />
        </Suspense>
      </Form.Item>

      {/* ===== 属性 & 时间 ---- 双列 ===== */}
      <div className="task-form-grid">
        <Form.Item name="priority" label="优先级" rules={[{ required: true }]} style={formItemStyle}>
          <Select
            options={Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ label: v.label, value: k }))}
          />
        </Form.Item>

        <Form.Item name="status" label="状态" rules={[{ required: true }]} style={formItemStyle}>
          <Select
            options={Object.entries(statusConfig).map(([k, v]) => ({ label: v.label, value: k }))}
          />
        </Form.Item>

        <Form.Item name="estimatedHours" label="预估工时 (h)" style={formItemStyle}>
          <InputNumber min={0} step={0.5} style={{ width: '100%' }} placeholder="0" />
        </Form.Item>

        <Form.Item name="storyPoints" label="故事点" style={formItemStyle}>
          <Select
            placeholder="--"
            allowClear
            options={[1, 2, 3, 5, 8, 13, 21].map((n) => ({ label: `${n}`, value: n }))}
          />
        </Form.Item>

        <Form.Item name="startDate" label="开始日期" style={formItemStyle}>
          <DatePicker
            style={{ width: '100%' }}
            placeholder="选择日期"
            onChange={() => form.getFieldValue('endDate') && form.validateFields(['endDate'])}
          />
        </Form.Item>

        <Form.Item
          name="endDate"
          label="截止日期"
          style={formItemStyle}
          rules={[
            ({ getFieldValue }) => ({
              validator(_, value) {
                const start = getFieldValue('startDate');
                if (!value || !start) return Promise.resolve();
                return dayjs(value).isBefore(dayjs(start), 'day')
                  ? Promise.reject(new Error('不可早于开始日期'))
                  : Promise.resolve();
              },
            }),
          ]}
        >
          <DatePicker style={{ width: '100%' }} placeholder="选择日期" />
        </Form.Item>
      </div>

      <Text type="secondary" style={{ fontSize: 12, display: 'block', margin: '4px 0 16px 0' }}>
        关联设置 &mdash; 可选
      </Text>

      {/* ===== 关联 ---- 双列 ===== */}
      <div className="task-form-grid">
        <Form.Item name="parentId" label="父任务" style={formItemStyle}>
          <Select
            placeholder="不选择则为顶级任务"
            allowClear
            options={tasks.filter((t) => t.id !== editingTask?.id).map((t) => ({ label: t.title, value: t.id }))}
          />
        </Form.Item>

        <Form.Item name="requirementId" label="关联需求" style={formItemStyle}>
          <Select
            placeholder="不选择"
            allowClear
            showSearch
            optionFilterProp="label"
            options={requirements.map((r) => ({ label: r.title, value: r.id }))}
            notFoundContent={requirements.length === 0 ? '暂无可关联的需求' : '无匹配'}
          />
        </Form.Item>

        <Form.Item name="sprintId" label="所属 Sprint" style={formItemStyle}>
          <Select
            placeholder="不选择"
            allowClear
            showSearch
            optionFilterProp="label"
            options={sprints
              .filter((s) => s.status === 'planning' || s.status === 'active')
              .map((s) => ({ label: s.name, value: s.id }))}
            notFoundContent={sprints.length === 0 ? '暂无可用 Sprint' : '无匹配'}
          />
        </Form.Item>
      </div>

      <Text type="secondary" style={{ fontSize: 12, display: 'block', margin: '4px 0 16px 0' }}>
        人员 &amp; 标签
      </Text>

      {/* ===== 人员 & 标签 ===== */}
      <Form.Item name="assigneeIds" label="负责人" style={formItemStyle}>
        <Select
          mode="multiple"
          placeholder="指派任务负责人"
          options={users.map((u) => ({ label: u.username, value: u.id }))}
        />
      </Form.Item>

      <Form.Item name="tagIds" label="标签" style={{ marginBottom: 0 }}>
        <Select
          mode="multiple"
          placeholder="添加标签分类"
          options={tags.map((t) => ({ label: t.name, value: t.id }))}
        />
      </Form.Item>

      {/* ===== 关键任务 & 管制计划 ===== */}
      <Card
        size="small"
        style={{ marginTop: 16 }}
        title={
          <span style={{ fontSize: 13 }}>
            <Switch
              size="small"
              checked={isKeyTask}
              onChange={(checked) => form.setFieldsValue({ isKeyTask: checked })}
              style={{ marginRight: 8 }}
            />
            关键任务（纳入项目推进管制计划表）
          </span>
        }
      >
        <Form.Item name="isKeyTask" hidden><Input /></Form.Item>

        {isKeyTask && (
          <>
            <Form.Item name="taskGoal" label="任务目标" style={formItemStyle}>
              <TextArea rows={2} placeholder="请输入任务目标" />
            </Form.Item>

            <Form.Item name="helpers" label="协助人" style={formItemStyle}>
              <Select
                mode="tags"
                placeholder="输入协助人名称，按回车确认"
              />
            </Form.Item>

            {/* ===== 实施方案：关联方案管理模块（含快速新建） ===== */}
            <Row gutter={[8, 0]} align="middle">
              <Col flex="auto">
                <Form.Item
                  name="schemeId"
                  label={
                    <span>
                      实施方案{' '}
                      <Text type="secondary" style={{ fontSize: 11 }}>（关联方案管理模块）</Text>
                    </span>
                  }
                  style={{ ...formItemStyle, marginBottom: 8 }}
                  rules={[{ required: true, message: '请选择或新建方案' }]}
                >
                  <Select
                    placeholder="选择已有方案，或点击右侧新建"
                    showSearch
                    optionFilterProp="label"
                    loading={!schemeListData && !!projectId}
                    options={(schemeListData || []).map((s) => ({
                      value: s.id,
                      label: (
                        <span>
                          {s.title}
                          {' '}
                          <Tag
                            color={schemeStatusConfig[s.status]?.color || 'default'}
                            style={{ marginLeft: 4, fontSize: 10 }}
                          >
                            {schemeStatusConfig[s.status]?.label || s.status}
                          </Tag>
                        </span>
                      ),
                    }))}
                    notFoundContent={projectId ? '暂无可用方案，可点击右侧新建' : '请先选择项目'}
                  />
                </Form.Item>
              </Col>
              <Col>
                <Button
                  icon={<PlusOutlined />}
                  size="small"
                  onClick={() => setCreateSchemeModalOpen(true)}
                  style={{ marginTop: 28 }}
                  disabled={!projectId}
                >
                  新建方案
                </Button>
              </Col>
            </Row>

            {/* 已选方案信息展示 */}
            {selectedScheme && projectId && (
              <div
                style={{
                  marginBottom: 16,
                  padding: '8px 12px',
                  background: '#f6ffed',
                  border: '1px solid #b7eb8f',
                  borderRadius: 6,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <FileTextOutlined style={{ color: '#52c41a', fontSize: 16 }} />
                <span style={{ flex: 1 }}>
                  <strong>{selectedScheme.title}</strong>
                  {' '}
                  <Tag color={schemeStatusConfig[selectedScheme.status]?.color || 'default'} style={{ fontSize: 10 }}>
                    {schemeStatusConfig[selectedScheme.status]?.label || selectedScheme.status}
                  </Tag>
                </span>
                <Link
                  to={`/schemes/${selectedScheme.id}`}
                  style={{ fontSize: 12 }}
                >
                  编辑方案 <LinkOutlined />
                </Link>
              </div>
            )}

            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="acceptanceStandard" label="验收标准" style={formItemStyle}>
                  <TextArea rows={2} placeholder="请输入验收标准" />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="acceptanceDate" label="验收日期" style={formItemStyle}>
                  <DatePicker style={{ width: '100%' }} placeholder="选择验收日期" />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item name="taskRemark" label="备注" style={formItemStyle}>
              <TextArea rows={2} placeholder="请输入备注信息" />
            </Form.Item>
          </>
        )}

        {!isKeyTask && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            开启后可填写任务目标、实施方案、验收标准等信息，该任务将纳入项目推进管制计划表
          </Text>
        )}
      </Card>

      {/* ===== 快速新建方案弹窗 ===== */}
      {projectId && (
        <CreateSchemeModalInner
          open={createSchemeModalOpen}
          onCancel={() => setCreateSchemeModalOpen(false)}
          onSuccess={handleCreateSchemeSuccess}
          projectId={projectId}
          initialTitle={form.getFieldValue('title') ? `实施方案：${form.getFieldValue('title')}` : undefined}
        />
      )}

      {projectId && (
        <CustomFieldValues
          projectId={projectId}
          entityId={editingTask?.id}
          entityType="task"
          form={form}
        />
      )}
    </Form>
  );
};

export default TaskForm;
