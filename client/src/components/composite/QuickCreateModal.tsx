import React, { useState, useCallback, useEffect, type FC } from 'react';
import { createPortal } from 'react-dom';
import { Modal, Form, Input, Select, InputNumber, DatePicker, Row, Col, Segmented, Space, Typography, Button, Alert } from 'antd';
import { PlusOutlined, FileTextOutlined, ProjectOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { taskService } from '@/services/tasks';
import { requirementService } from '@/services/requirements';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import dayjs from 'dayjs';
import { useFormDraft } from '@/hooks/useFormDraft';

const { Text } = Typography;

type CreateType = 'task' | 'requirement';

interface ProjectOption {
  id: string;
  name: string;
}

const PRIORITY_CONFIG: Record<string, { color: string; label: string }> = {
  low: { color: '#8c8c8c', label: '低' },
  medium: { color: '#0891b2', label: '中' },
  high: { color: '#fa8c16', label: '高' },
  critical: { color: '#ff4d4f', label: '紧急' },
};

const STATUS_OPTIONS = [
  { value: 'todo', label: '待办' },
  { value: 'in_progress', label: '进行中' },
  { value: 'review', label: '评审中' },
  { value: 'done', label: '已完成' },
  { value: 'blocked', label: '已阻塞' },
];

interface QuickCreateModalProps {
  open: boolean;
  onClose: () => void;
  defaultType?: CreateType;
  defaultProjectId?: string;
}

const QuickCreateModal: FC<QuickCreateModalProps> = ({
  open, onClose, defaultType = 'task', defaultProjectId,
}) => {
  const queryClient = useQueryClient();
  const [createType, setCreateType] = useState<CreateType>(defaultType);
  const [form] = Form.useForm();
  const draft = useFormDraft({
    draftKey: 'quick-create',
    form,
    enabled: open,
  });

  const { data: projects } = useQuery({
    queryKey: ['projects-quick-create'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ data: ProjectOption[] }>>('/api/projects', { params: { pageSize: 100 } });
      return extractDataWithDefault(res, [] as ProjectOption[]);
    },
  });

  const selectedProjectId = Form.useWatch('projectId', form);

  const { data: epics } = useQuery({
    queryKey: ['epics-quick-create', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<{ data: { id: string; title: string }[] }>>(`/api/projects/${selectedProjectId}/epics`, { params: { pageSize: 100 } });
      return extractDataWithDefault(res, []);
    },
    enabled: createType === 'requirement' && !!selectedProjectId,
  });

  useEffect(() => {
    if (open) {
      setCreateType(defaultType);
      const initValues: Record<string, unknown> = defaultType === 'task'
        ? { priority: 'medium', status: 'todo' }
        : { priority: 'medium' };
      if (defaultProjectId) initValues.projectId = defaultProjectId;
      form.setFieldsValue(initValues);
    }
  }, [open, defaultType, defaultProjectId, form]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => form.focusField?.('title'), 200);
      return () => clearTimeout(timer);
    }
  }, [open, createType, form]);

  const taskCreateMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => taskService.create(data.projectId as string, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
      form.resetFields();
      draft.clearDraft();
      toast.success('任务创建成功');
      onClose();
    },
    onError: () => toast.error('任务创建失败'),
  });

  const reqCreateMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => requirementService.create(data.projectId as string, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      form.resetFields();
      draft.clearDraft();
      toast.success('需求创建成功');
      onClose();
    },
    onError: () => toast.error('需求创建失败'),
  });

  const handleSubmit = useCallback((values: Record<string, unknown>) => {
    const data = { ...values };
    if (values.startDate) data.startDate = (values.startDate as dayjs.Dayjs).format('YYYY-MM-DD');
    if (values.endDate) data.endDate = (values.endDate as dayjs.Dayjs).format('YYYY-MM-DD');
    if (createType === 'task') {
      taskCreateMutation.mutate(data);
    } else {
      reqCreateMutation.mutate(data);
    }
  }, [createType, taskCreateMutation, reqCreateMutation]);

  const handleTypeChange = useCallback((val: string) => {
    const newType = val as CreateType;
    setCreateType(newType);
    const savedProjectId = form.getFieldValue('projectId');
    form.resetFields();
    const initValues: Record<string, unknown> = newType === 'task'
      ? { priority: 'medium', status: 'todo' }
      : { priority: 'medium' };
    if (savedProjectId) initValues.projectId = savedProjectId;
    form.setFieldsValue(initValues);
  }, [form]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      form.submit();
    }
  }, [form]);

  const handleClose = () => {
    draft.saveNow();
    onClose();
  };

  const projectOptions = (projects || []).map((p: ProjectOption) => ({ value: p.id, label: p.name }));
  const isPending = taskCreateMutation.isPending || reqCreateMutation.isPending;

  const modalContent = (
    <Modal
      title={null}
      open={open}
      onCancel={handleClose}
      footer={null}
      width={560}
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      <div style={{ padding: '20px 24px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <Space>
            {createType === 'task' ? <ProjectOutlined style={{ fontSize: 18, color: '#0891b2' }} /> : <FileTextOutlined style={{ fontSize: 18, color: '#9333ea' }} />}
            <Text strong style={{ fontSize: 16 }}>
              {createType === 'task' ? '快速创建任务' : '快速创建需求'}
            </Text>
          </Space>
          <Segmented
            size="small"
            value={createType}
            onChange={handleTypeChange}
            options={[
              { value: 'task', label: <Space size={4}><ProjectOutlined />任务</Space> },
              { value: 'requirement', label: <Space size={4}><FileTextOutlined />需求</Space> },
            ]}
          />
        </div>
      </div>

      <div onKeyDown={handleKeyDown} style={{ padding: '0 24px 24px' }}>
        {draft.showRestore && (
          <Alert
            title="检测到未完成的草稿"
            description="您之前编辑的内容已自动保存"
            type="info"
            showIcon
            action={
              <Space size="small">
                <Button size="small" type="primary" onClick={draft.restoreDraft}>恢复</Button>
                <Button size="small" onClick={draft.discardDraft}>丢弃</Button>
              </Space>
            }
            style={{ marginBottom: 16 }}
          />
        )}
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{ priority: 'medium', status: 'todo' }}
        >
          <Form.Item name="projectId" label="所属项目" rules={[{ required: true, message: '请选择项目' }]}>
            <Select
              showSearch
              placeholder="选择项目"
              optionFilterProp="label"
              options={projectOptions}
            />
          </Form.Item>
          <Form.Item name="title" label={createType === 'task' ? '任务标题' : '需求标题'} rules={[{ required: true, message: createType === 'task' ? '请输入任务标题' : '请输入需求标题' }, ...(createType === 'requirement' ? [{ min: 2, message: '标题至少2个字符' }] : [])]}>
            <Input placeholder={createType === 'task' ? '输入任务标题，按 Ctrl+Enter 快速创建' : '输入需求标题，按 Ctrl+Enter 快速创建'} maxLength={200} showCount={createType === 'requirement'} />
          </Form.Item>
          <Form.Item name="description" label={createType === 'task' ? '描述' : '需求描述'} rules={createType === 'requirement' ? [{ required: true, message: '请输入需求描述' }] : undefined}>
            <Input.TextArea rows={createType === 'task' ? 2 : 3} placeholder={createType === 'task' ? '简要描述（可选）' : '请输入需求描述'} maxLength={createType === 'requirement' ? 2000 : undefined} showCount={createType === 'requirement'} />
          </Form.Item>

          {createType === 'task' ? (
            <>
              <Row gutter={12}>
                <Col span={8}>
                  <Form.Item name="priority" label="优先级">
                    <Select options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({ value: key, label: val.label }))} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="status" label="状态">
                    <Select options={STATUS_OPTIONS} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="estimatedHours" label="预估工时">
                    <InputNumber min={0} step={0.5} placeholder="小时" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item name="startDate" label="开始日期">
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="endDate" label="截止日期">
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
            </>
          ) : (
            <>
              <Row gutter={12}>
                <Col span={8}>
                  <Form.Item name="priority" label="优先级">
                    <Select options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({ value: key, label: val.label }))} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="storyPoints" label="故事点">
                    <Select
                      placeholder="选择"
                      allowClear
                      options={[1, 2, 3, 5, 8, 13, 21].map((n) => ({ label: `${n}`, value: n }))}
                    />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="epicId" label="关联 Epic">
                    <Select
                      placeholder="可选"
                      allowClear
                      options={(epics || []).map((e: { id: string; title: string }) => ({ label: e.title, value: e.id }))}
                    />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item name="tags" label="标签">
                <Select mode="tags" placeholder="输入标签后回车添加" style={{ width: '100%' }} tokenSeparators={[',']} />
              </Form.Item>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              <kbd className="bg-subtle" style={{ border: '1px solid #d9d9d9', borderRadius: 3, padding: '0 4px', fontFamily: 'monospace' }}>Ctrl+Enter</kbd> 快速创建
            </Text>
            <Space>
              <Button onClick={handleClose}>取消</Button>
              <Button type="primary" onClick={() => form.submit()} loading={isPending} icon={<PlusOutlined />}>
                {createType === 'task' ? '创建任务' : '创建需求'}
              </Button>
            </Space>
          </div>
        </Form>
      </div>
    </Modal>
  );

  return createPortal(modalContent, document.body);
};

export default QuickCreateModal;
