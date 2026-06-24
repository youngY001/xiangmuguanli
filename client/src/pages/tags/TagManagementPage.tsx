import { useState, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Table, Button, Modal, Form, Input, Select, Tag, Space, Typography,
  Popconfirm, Empty, ColorPicker,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, DeleteOutlined, TagsOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';

const { Title, Text } = Typography;

interface TagRecord {
  id: string;
  projectId: string;
  name: string;
  color: string;
  _count?: { tasks: number };
  createdAt: string;
}

interface ProjectSimple {
  id: string;
  name: string;
}

const TagManagementPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProjectId = searchParams.get('projectId') || '';
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectSimple[]>>('/api/projects', { params: { pageSize: 100 } });
      return (res.data.data || []) as ProjectSimple[];
    },
  });

  const { data: tags, isLoading } = useQuery({
    queryKey: ['tags', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<TagRecord[]>>(`/api/projects/${selectedProjectId}/tags`);
      return res.data.data || [];
    },
    enabled: !!selectedProjectId,
  });

  const createMutation = useMutation({
    mutationFn: async (values: { name: string; color: string }) => {
      const res = await api.post<ApiResponse<TagRecord>>(`/api/projects/${selectedProjectId}/tags`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('标签创建成功');
      setModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['tags', selectedProjectId] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || '创建标签失败');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/tags/${id}`);
    },
    onSuccess: () => {
      toast.success('标签已删除');
      queryClient.invalidateQueries({ queryKey: ['tags', selectedProjectId] });
    },
    onError: () => toast.error('删除标签失败'),
  });

  const handleCreate = () => {
    form.resetFields();
    form.setFieldsValue({ color: '#0891b2' });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const colorValue = typeof values.color === 'string'
        ? values.color
        : values.color?.toHexString?.() || '#0891b2';
      createMutation.mutate({ name: values.name, color: colorValue });
    } catch {
      // 表单校验失败
    }
  };

  const columns: ColumnsType<TagRecord> = [
    {
      title: '标签',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: TagRecord) => (
        <Tag color={record.color} style={{ fontSize: 14, padding: '4px 12px' }}>
          {name}
        </Tag>
      ),
    },
    {
      title: '颜色',
      dataIndex: 'color',
      key: 'color',
      width: 120,
      render: (color: string) => (
        <Space>
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: 4,
              backgroundColor: color,
              border: '1px solid #d9d9d9',
            }}
          />
          <Text code>{color}</Text>
        </Space>
      ),
    },
    {
      title: '关联任务',
      key: 'taskCount',
      width: 120,
      render: (_: unknown, record: TagRecord) => (
        <Text>{record._count?.tasks || 0} 个任务</Text>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      render: (_: unknown, record: TagRecord) => (
        <Popconfirm
          title="确认删除此标签？"
          description="删除后所有关联任务将失去此标签"
          onConfirm={() => deleteMutation.mutate(record.id)}
          okText="删除"
          cancelText="取消"
          okButtonProps={{ danger: true }}
        >
          <Button type="link" size="small" danger icon={<DeleteOutlined />}>
            删除
          </Button>
        </Popconfirm>
      ),
    },
  ];

  if (!selectedProjectId) {
    return (
      <div>
        <Title level={3} style={{ marginBottom: 24 }}><TagsOutlined /> 标签管理</Title>
        <Card>
          <Empty description="请先选择一个项目">
            <Select
              showSearch
              placeholder="选择项目"
              style={{ width: 300, marginTop: 16 }}
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
              onChange={(value) => setSearchParams({ projectId: value })}
            />
          </Empty>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Space>
          <TagsOutlined style={{ fontSize: 24, color: '#0891b2' }} />
          <Title level={3} style={{ margin: 0 }}>标签管理</Title>
        </Space>
        <Space>
          <Select
            value={selectedProjectId}
            showSearch
            style={{ width: 200 }}
            placeholder="选择项目"
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
            onChange={(value) => setSearchParams({ projectId: value })}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            创建标签
          </Button>
        </Space>
      </div>

      <Card>
        <Table<TagRecord>
          columns={columns}
          dataSource={tags || []}
          rowKey="id"
          loading={isLoading}
          pagination={false}
          size="middle"
          locale={{ emptyText: <Empty description="暂无标签" /> }}
        />
      </Card>

      <Modal
        title="创建标签"
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => {
          setModalOpen(false);
          form.resetFields();
        }}
        confirmLoading={createMutation.isPending}
        okText="创建"
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="标签名称"
            rules={[{ required: true, message: '请输入标签名称' }]}
          >
            <Input placeholder="例如：紧急、前端、Bug" />
          </Form.Item>
          <Form.Item name="color" label="标签颜色">
            <ColorPicker format="hex" />
          </Form.Item>
        </Form>
      </Modal>
      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={form} style={{ display: 'none' }} />
    </div>
  );
};

export default TagManagementPage;