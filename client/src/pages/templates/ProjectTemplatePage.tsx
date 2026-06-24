import { useState, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  Table,
  Button,
  Modal,
  Form,
  Input,
  Select,
  Typography,
  Popconfirm,
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Text } = Typography;
const { TextArea } = Input;

// ============ 类型定义 ============

interface ProjectTemplate {
  id: string;
  name: string;
  description: string | null;
  config: unknown;
  createdBy: { id: string; username: string; avatar: string | null };
  createdAt: string;
  updatedAt: string;
}

interface ProjectSimple {
  id: string;
  name: string;
}

// ============ 主组件 ============

const ProjectTemplatePage: FC = () => {
  const queryClient = useQueryClient();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [form] = Form.useForm();

  // 获取模板列表
  const { data: templates, isLoading } = useQuery({
    queryKey: ['project-templates'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectTemplate[]>>('/api/project-templates');
      return res.data.data || [];
    },
  });

  // 获取项目列表（用于选择源项目）
  const { data: projects } = useQuery({
    queryKey: ['projects-for-template'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectSimple[]>>('/api/projects', {
        params: { pageSize: 100 },
      });
      return res.data.data || [];
    },
    enabled: createModalOpen,
  });

  // 创建模板 mutation
  const createMutation = useMutation({
    mutationFn: async (values: { projectId: string; name: string; description: string }) => {
      const res = await api.post<ApiResponse<ProjectTemplate>>('/api/project-templates', values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('模板创建成功');
      setCreateModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['project-templates'] });
    },
    onError: () => {
      toast.error('模板创建失败');
    },
  });

  // 删除模板 mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/project-templates/${id}`);
    },
    onSuccess: () => {
      toast.success('模板已删除');
      queryClient.invalidateQueries({ queryKey: ['project-templates'] });
    },
    onError: () => {
      toast.error('模板删除失败');
    },
  });

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      createMutation.mutate(values);
    } catch {
      // 表单校验失败
    }
  };

  const handleDelete = (id: string) => {
    deleteMutation.mutate(id);
  };

  const columns = [
    {
      title: '模板名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string) => <Text strong>{name}</Text>,
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      render: (desc: string | null) => (
        <Text type="secondary" ellipsis style={{ maxWidth: 300 }}>
          {desc || '暂无描述'}
        </Text>
      ),
    },
    {
      title: '创建者',
      dataIndex: 'createdBy',
      key: 'createdBy',
      width: 120,
      render: (createdBy: ProjectTemplate['createdBy']) => (
        <Text>{createdBy?.username || '未知'}</Text>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (date: string) => dayjs(date).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      render: (_: unknown, record: ProjectTemplate) => (
        <Popconfirm
          title="确认删除模板？"
          description="删除后无法恢复"
          onConfirm={() => handleDelete(record.id)}
          okText="删除"
          cancelText="取消"
        >
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            size="small"
          >
            删除
          </Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <SystemPageLayout
      title="项目模板管理"
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateModalOpen(true)}
        >
          从项目创建模板
        </Button>
      }
    >

      <Card>
        <Table<ProjectTemplate>
          columns={columns}
          dataSource={templates || []}
          rowKey="id"
          loading={isLoading}
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: '暂无模板' }}
        />
      </Card>

      {/* 创建模板 Modal */}
      <Modal
        title="从项目创建模板"
        open={createModalOpen}
        onOk={handleCreate}
        onCancel={() => {
          setCreateModalOpen(false);
          form.resetFields();
        }}
        confirmLoading={createMutation.isPending}
        okText="创建"
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="projectId"
            label="源项目"
            rules={[{ required: true, message: '请选择源项目' }]}
          >
            <Select
              showSearch
              placeholder="选择要快照的项目"
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={(projects || []).map((p) => ({
                value: p.id,
                label: p.name,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="name"
            label="模板名称"
            rules={[{ required: true, message: '请输入模板名称' }]}
          >
            <Input placeholder="请输入模板名称" />
          </Form.Item>

          <Form.Item name="description" label="模板描述">
            <TextArea rows={3} placeholder="请输入模板描述（可选）" />
          </Form.Item>
        </Form>
      </Modal>
      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={form} style={{ display: 'none' }} />
    </SystemPageLayout>
  );
};

export default ProjectTemplatePage;