import { type FC, useState, useEffect, useCallback } from 'react';
import {
  Modal, Button, Space, Table, Form, Input, Select, InputNumber,
  Switch, Tag, Popconfirm, Empty, Spin, Typography,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, GlobalOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import { taskTemplateService, type TaskTemplateData } from '@/services/taskTemplates';
import { PRIORITY_CONFIG } from '@/constants/status';

const { Text } = Typography;

interface TaskTemplateManagerProps {
  open: boolean;
  onClose: () => void;
  projectId?: string;
  onSelectTemplate?: (template: TaskTemplateData) => void;
}

const TaskTemplateManager: FC<TaskTemplateManagerProps> = ({
  open,
  onClose,
  projectId,
  onSelectTemplate,
}) => {
  const [templates, setTemplates] = useState<TaskTemplateData[]>([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<TaskTemplateData | null>(null);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const data = await taskTemplateService.getTemplates(projectId);
      setTemplates(data);
    } catch {
      toast.error('获取模板列表失败');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (open) fetchTemplates();
  }, [open, fetchTemplates]);

  const handleCreate = () => {
    setEditingTemplate(null);
    form.resetFields();
    form.setFieldsValue({ priority: 'medium', isShared: false });
    setFormOpen(true);
  };

  const handleEdit = (template: TaskTemplateData) => {
    setEditingTemplate(template);
    form.setFieldsValue({
      name: template.name,
      description: template.description,
      titlePattern: template.titlePattern,
      priority: template.priority,
      estimatedHours: template.estimatedHours,
      isShared: template.isShared,
      checklist: template.checklist,
    });
    setFormOpen(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await taskTemplateService.deleteTemplate(id);
      toast.success('模板已删除');
      fetchTemplates();
    } catch {
      toast.error('删除模板失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const payload = {
        ...values,
        projectId: projectId || null,
      };
      if (editingTemplate) {
        await taskTemplateService.updateTemplate(editingTemplate.id, payload);
        toast.success('模板已更新');
      } else {
        await taskTemplateService.createTemplate(payload);
        toast.success('模板已创建');
      }
      setFormOpen(false);
      fetchTemplates();
    } catch {
      // validation error
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      title: '模板名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: TaskTemplateData) => (
        <Space>
          <Text strong>{text}</Text>
          {record.isShared && <Tag icon={<GlobalOutlined />} color="blue">共享</Tag>}
        </Space>
      ),
    },
    {
      title: '标题模式',
      dataIndex: 'titlePattern',
      key: 'titlePattern',
      width: 160,
      render: (text: string) => text || <Text type="secondary">-</Text>,
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (p: string) => {
        const cfg = PRIORITY_CONFIG[p as keyof typeof PRIORITY_CONFIG];
        return cfg ? <Tag color={cfg.color}>{cfg.label}</Tag> : <Text type="secondary">-</Text>;
      },
    },
    {
      title: '预估工时',
      dataIndex: 'estimatedHours',
      key: 'estimatedHours',
      width: 90,
      render: (h: number) => h != null ? `${h}h` : <Text type="secondary">-</Text>,
    },
    {
      title: '操作',
      key: 'action',
      width: 160,
      render: (_: unknown, record: TaskTemplateData) => (
        <Space size="small">
          {onSelectTemplate && (
            <Button type="link" size="small" onClick={() => { onSelectTemplate(record); onClose(); }}>
              使用
            </Button>
          )}
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
          <Popconfirm
            title="确认删除此模板？"
            onConfirm={() => handleDelete(record.id)}
            okText="删除"
            cancelText="取消"
          >
            <Button type="link" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Modal
        title="任务模板管理"
        open={open}
        onCancel={onClose}
        width={720}
        footer={[
          <Button key="close" onClick={onClose}>关闭</Button>,
          <Button key="create" type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            新建模板
          </Button>,
        ]}
      >
        <Spin spinning={loading}>
          {templates.length > 0 ? (
            <Table
              dataSource={templates}
              columns={columns}
              rowKey="id"
              pagination={false}
              size="small"
            />
          ) : (
            <Empty description="暂无任务模板" image={Empty.PRESENTED_IMAGE_SIMPLE}>
              <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                创建第一个模板
              </Button>
            </Empty>
          )}
        </Spin>
      </Modal>

      <Modal
        title={editingTemplate ? '编辑模板' : '新建模板'}
        open={formOpen}
        onOk={handleSubmit}
        onCancel={() => setFormOpen(false)}
        confirmLoading={submitting}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
        width={520}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="模板名称" rules={[{ required: true, message: '请输入模板名称' }]}>
            <Input placeholder="例如：前端开发任务" maxLength={100} />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} placeholder="模板用途说明" maxLength={500} />
          </Form.Item>
          <Form.Item name="titlePattern" label="标题模式">
            <Input placeholder="例如：[前端] - 任务名称" maxLength={200} />
          </Form.Item>
          <Space size="large" style={{ width: '100%' }}>
            <Form.Item name="priority" label="默认优先级">
              <Select
                style={{ width: 140 }}
                allowClear
                options={Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ label: v.label, value: k }))}
              />
            </Form.Item>
            <Form.Item name="estimatedHours" label="默认预估工时 (h)">
              <InputNumber min={0} step={0.5} style={{ width: 140 }} placeholder="0" />
            </Form.Item>
          </Space>
          <Form.Item name="isShared" label="共享模板" valuePropName="checked">
            <Switch checkedChildren="共享" unCheckedChildren="私有" />
          </Form.Item>
          <Form.Item name="checklist" label="检查清单 (每行一项)">
            <Input.TextArea rows={4} placeholder="检查代码规范&#10;编写单元测试&#10;更新文档" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default TaskTemplateManager;
