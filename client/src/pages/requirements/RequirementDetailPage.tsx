import { type FC, useCallback, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Typography, Tag, Space, Button, Empty, Descriptions, Avatar,
  Tooltip, Progress, Row, Col, Table, Badge, App, Modal, Form, Input, Select,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  ArrowLeftOutlined, EditOutlined, DeleteOutlined, CheckCircleOutlined,
  CloseCircleOutlined, UserOutlined, ProjectOutlined,
  FileTextOutlined, AuditOutlined, SafetyOutlined,
  PlusOutlined, SplitCellsOutlined,
  LinkOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import ConfirmDeleteModal from '@/components/feedback/ConfirmDeleteModal';
import TaskFormModal from '@/pages/scheduling/components/TaskFormModal';
import { DEFAULT_STATUS_CONFIG } from '@/constants/status';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Title, Text, Paragraph } = Typography;

type RequirementStatus = 'pending_review' | 'reviewing' | 'final_review' | 'approved' | 'rejected';
type RequirementPriority = 'low' | 'medium' | 'high' | 'critical';

const STATUS_CONFIG: Record<RequirementStatus, { color: string; label: string }> = {
  pending_review: { color: '#fa8c16', label: '待审核' },
  reviewing: { color: '#0891b2', label: '初审中' },
  final_review: { color: '#9333ea', label: '终审中' },
  approved: { color: '#52c41a', label: '已通过' },
  rejected: { color: '#ff4d4f', label: '已驳回' },
};

const PRIORITY_CONFIG: Record<RequirementPriority, { color: string; label: string }> = {
  low: { color: '#8c8c8c', label: '低' },
  medium: { color: '#0891b2', label: '中' },
  high: { color: '#fa8c16', label: '高' },
  critical: { color: '#ff4d4f', label: '紧急' },
};

interface ChildRequirement {
  id: string;
  title: string;
  status: RequirementStatus;
  priority: RequirementPriority;
  creator?: { id: string; username: string; avatar?: string };
  _count?: { tasks: number; children: number };
}

interface RequirementDetail {
  id: string;
  title: string;
  description: string;
  status: RequirementStatus;
  priority: RequirementPriority;
  projectId: string;
  storyPoints?: number;
  reviewNote?: string;
  reviewLevel?: number;
  sortOrder: number;
  tags: string[];
  parentId?: string | null;
  createdAt: string;
  updatedAt: string;
  creator?: { id: string; username: string; avatar?: string };
  reviewer?: { id: string; username: string; avatar?: string };
  project?: { id: string; name: string };
  epic?: { id: string; title: string; color: string } | null;
  parent?: { id: string; title: string; status: string } | null;
  children?: ChildRequirement[];
  tasks?: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    progress: number;
    assignees?: Array<{ user: { id: string; username: string; avatar: string | null } }>;
  }>;
}

const RequirementDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [addChildModalOpen, setAddChildModalOpen] = useState(false);
  const [editForm] = Form.useForm();
  const [splitForm] = Form.useForm();
  const [addChildForm] = Form.useForm();

  const { data: requirement, isLoading } = useQuery({
    queryKey: ['requirement-detail', id],
    queryFn: async () => {
      if (!id) return null;
      const res = await api.get<ApiResponse<RequirementDetail>>(`/api/requirements/${id}`);
      return res.data.data;
    },
    enabled: !!id,
  });

  const updateMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.put(`/api/requirements/${id}`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('需求更新成功');
      queryClient.invalidateQueries({ queryKey: ['requirement-detail', id] });
      setEditModalOpen(false);
    },
    onError: () => toast.error('更新失败'),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/api/requirements/${id}`);
    },
    onSuccess: () => {
      toast.success('需求已删除');
      navigate('/requirements');
    },
    onError: () => toast.error('删除失败'),
  });

  const createTaskMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.post(`/api/requirements/${id}/tasks`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('任务创建成功');
      setTaskModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['requirement-detail', id] });
    },
    onError: () => toast.error('创建任务失败'),
  });

  // 添加子需求
  const addChildMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.post(`/api/projects/${requirement?.projectId}/requirements`, {
        ...values,
        parentId: id,
      });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('子需求创建成功');
      setAddChildModalOpen(false);
      addChildForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['requirement-detail', id] });
    },
    onError: () => toast.error('创建子需求失败'),
  });

  // 拆分需求
  const splitMutation = useMutation({
    mutationFn: async (children: Array<{ title: string; description?: string; priority?: string; storyPoints?: number }>) => {
      const res = await api.post(`/api/requirements/${id}/split`, { children });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('需求拆分成功');
      setSplitModalOpen(false);
      splitForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['requirement-detail', id] });
    },
    onError: () => toast.error('拆分需求失败'),
  });

  const handleEdit = useCallback(() => {
    if (!requirement) return;
    editForm.setFieldsValue({
      title: requirement.title,
      description: requirement.description,
      priority: requirement.priority,
      status: requirement.status,
      storyPoints: requirement.storyPoints,
    });
    setEditModalOpen(true);
  }, [requirement, editForm]);

  const handleEditSubmit = useCallback(async () => {
    try {
      const values = await editForm.validateFields();
      updateMutation.mutate(values);
    } catch {
      // 表单校验未通过时无需额外处理，Ant Design Form 会自动展示校验提示
    }
  }, [editForm, updateMutation]);

  const handleApprove = useCallback(() => {
    modal.confirm({
      title: '通过审核',
      content: '确认通过此需求的审核？',
      okText: '通过',
      cancelText: '取消',
      onOk: () => updateMutation.mutate({ status: 'approved' }),
    });
  }, [updateMutation]);

  const handleReject = useCallback(() => {
    modal.confirm({
      title: '驳回需求',
      content: '确认驳回此需求？',
      okText: '驳回',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => updateMutation.mutate({ status: 'rejected' }),
    });
  }, [updateMutation]);

  if (isLoading) return <PageSkeleton statCards={3} tableRows={4} />;
  if (!requirement) return <Empty description="需求不存在或已被删除" />;

  const statusCfg = STATUS_CONFIG[requirement.status] || { color: '#8c8c8c', label: requirement.status };
  const priorityCfg = PRIORITY_CONFIG[requirement.priority] || { color: '#8c8c8c', label: requirement.priority };

  const tasks = requirement.tasks || [];
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const totalTasks = tasks.length;
  const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const taskColumns: ColumnsType<RequirementDetail['tasks']![0]> = [
    {
      title: '任务',
      dataIndex: 'title',
      key: 'title',
      render: (text: string) => <Text strong ellipsis style={{ fontSize: 13 }}>{text}</Text>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (s: string) => {
        const statusMap: Record<string, { color: string; label: string }> = {
          todo: { color: '#8c8c8c', label: '待办' },
          in_progress: { color: '#0891b2', label: '进行中' },
          done: { color: '#52c41a', label: '已完成' },
          blocked: { color: '#ff4d4f', label: '已阻塞' },
        };
        const cfg = statusMap[s] || { color: '#8c8c8c', label: s };
        return <Tag color={cfg.color} style={{ margin: 0 }}>{cfg.label}</Tag>;
      },
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (p: string) => {
        const cfg = PRIORITY_CONFIG[p as RequirementPriority] || { color: '#8c8c8c', label: p };
        return <Tag color={cfg.color} style={{ margin: 0 }}>{cfg.label}</Tag>;
      },
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 120,
      render: (p: number) => (
        <Progress
          percent={p}
          size="small"
          status={p === 100 ? 'success' : 'active'}
          showInfo={false}
          strokeColor={p === 100 ? '#52c41a' : '#0891b2'}
        />
      ),
    },
    {
      title: '指派人',
      key: 'assignees',
      width: 100,
      render: (_: unknown, record: RequirementDetail['tasks']![0]) => (
        record.assignees && record.assignees.length > 0 ? (
          <Avatar.Group size={22} max={{ count: 2 }}>
            {record.assignees.map((a) => (
              <Tooltip key={a.user.id} title={a.user.username}>
                <Avatar size={22} icon={<UserOutlined />} style={{ backgroundColor: '#0891b2', fontSize: 11 }} />
              </Tooltip>
            ))}
          </Avatar.Group>
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>未指派</Text>
        )
      ),
    },
  ];

  const canApprove = requirement.status === 'reviewing' || requirement.status === 'final_review';
  const canReject = requirement.status === 'reviewing' || requirement.status === 'final_review' || requirement.status === 'pending_review';

  const childReqs = requirement.children || [];
  const approvedChildren = childReqs.filter((c) => c.status === 'approved').length;
  const childCompletionRate = childReqs.length > 0 ? Math.round((approvedChildren / childReqs.length) * 100) : 0;

  const childColumns: ColumnsType<ChildRequirement> = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      render: (text: string, record: ChildRequirement) => (
        <a onClick={() => navigate(`/requirements/${record.id}`)} style={{ fontSize: 13 }}>
          {text}
        </a>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (s: RequirementStatus) => {
        const cfg = STATUS_CONFIG[s] || { color: '#8c8c8c', label: s };
        return <Tag color={cfg.color} style={{ margin: 0 }}>{cfg.label}</Tag>;
      },
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (p: RequirementPriority) => {
        const cfg = PRIORITY_CONFIG[p] || { color: '#8c8c8c', label: p };
        return <Tag color={cfg.color} style={{ margin: 0 }}>{cfg.label}</Tag>;
      },
    },
    {
      title: '创建人',
      key: 'creator',
      width: 100,
      render: (_: unknown, record: ChildRequirement) => (
        record.creator ? (
          <Space size={4}>
            <Avatar size={18} icon={<UserOutlined />} style={{ backgroundColor: '#0891b2', fontSize: 9 }} />
            <Text style={{ fontSize: 12 }}>{record.creator.username}</Text>
          </Space>
        ) : <Text type="secondary" style={{ fontSize: 12 }}>未知</Text>
      ),
    },
    {
      title: '关联任务',
      key: 'taskCount',
      width: 80,
      render: (_: unknown, record: ChildRequirement) => (
        <Text style={{ fontSize: 12 }}>{record._count?.tasks ?? 0}</Text>
      ),
    },
  ];

  return (
    <div className="page-fade-in">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/requirements')}>返回</Button>
          <Tag color={statusCfg.color} style={{ fontSize: 13, padding: '2px 10px', margin: 0 }}>{statusCfg.label}</Tag>
          <Tag color={priorityCfg.color} style={{ fontSize: 12, padding: '2px 8px', margin: 0 }}>{priorityCfg.label}优先级</Tag>
          {requirement.epic && (
            <Tag color={requirement.epic.color || '#0891b2'} style={{ fontSize: 12, padding: '2px 8px', margin: 0 }}>
              {requirement.epic.title}
            </Tag>
          )}
        </Space>
        <Space>
          {canApprove && (
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              onClick={handleApprove}
              loading={updateMutation.isPending}
              style={{ background: '#52c41a', borderColor: '#52c41a' }}
            >
              通过
            </Button>
          )}
          {canReject && (
            <Button
              danger
              icon={<CloseCircleOutlined />}
              onClick={handleReject}
              loading={updateMutation.isPending}
            >
              驳回
            </Button>
          )}
          <Button icon={<SplitCellsOutlined />} onClick={() => setSplitModalOpen(true)}>拆分</Button>
          <Button icon={<EditOutlined />} onClick={handleEdit}>编辑</Button>
          <Button danger icon={<DeleteOutlined />} loading={deleteMutation.isPending} onClick={() => setDeleteModalOpen(true)}>删除</Button>
        </Space>
      </div>

      <Title level={3} style={{ marginBottom: 8 }}>{requirement.title}</Title>

      {requirement.parent && (
        <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 6 }}>
          <LinkOutlined style={{ color: '#0891b2' }} />
          <Text type="secondary" style={{ fontSize: 13 }}>父需求：</Text>
          <a onClick={() => navigate(`/requirements/${requirement.parent!.id}`)} style={{ fontSize: 13, color: '#0891b2' }}>
            {requirement.parent.title}
          </a>
          <Tag
            color={STATUS_CONFIG[requirement.parent.status as RequirementStatus]?.color || '#8c8c8c'}
            style={{ fontSize: 11, margin: 0, padding: '0 6px', lineHeight: '18px' }}
          >
            {STATUS_CONFIG[requirement.parent.status as RequirementStatus]?.label || requirement.parent.status}
          </Tag>
        </div>
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={8}>
          <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ProjectOutlined style={{ color: '#0891b2', fontSize: 16 }} />
              <div>
                <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>所属项目</Text>
                <Text strong style={{ fontSize: 14 }}>{requirement.project?.name || '未知项目'}</Text>
              </div>
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileTextOutlined style={{ color: '#fa8c16', fontSize: 16 }} />
              <div>
                <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>关联任务</Text>
                <Text strong style={{ fontSize: 14 }}>{completedTasks} / {totalTasks} 已完成</Text>
              </div>
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AuditOutlined style={{ color: '#9333ea', fontSize: 16 }} />
              <div>
                <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>审核进度</Text>
                <Text strong style={{ fontSize: 14 }}>{statusCfg.label}</Text>
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {totalTasks > 0 && (
        <Card size="small" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Text type="secondary" style={{ fontSize: 12, flexShrink: 0 }}>任务完成进度</Text>
            <Progress
              percent={progressPercent}
              status={progressPercent === 100 ? 'success' : 'active'}
              strokeColor={progressPercent === 100 ? '#52c41a' : '#0891b2'}
              style={{ flex: 1, margin: 0 }}
            />
            <Text style={{ fontSize: 13, fontWeight: 500, color: progressPercent === 100 ? '#52c41a' : '#0891b2', flexShrink: 0 }}>
              {progressPercent}%
            </Text>
          </div>
        </Card>
      )}

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={16}>
          <Card title={<Space><FileTextOutlined />需求描述</Space>} style={{ marginBottom: 24 }}>
            {requirement.description ? (
              <Paragraph style={{ fontSize: 14, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                {requirement.description}
              </Paragraph>
            ) : (
              <Empty description="暂无描述" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          {tasks.length > 0 && (
            <Card
              title={<Space><ProjectOutlined />关联任务 ({tasks.length})</Space>}
              extra={
                <Button
                  type="primary"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => setTaskModalOpen(true)}
                >
                  创建任务
                </Button>
              }
            >
              <Table
                dataSource={tasks}
                columns={taskColumns}
                rowKey="id"
                pagination={false}
                size="small"
                locale={{ emptyText: <Empty description="暂无关联任务" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
              />
            </Card>
          )}

          {tasks.length === 0 && (
            <Card title={<Space><ProjectOutlined />关联任务</Space>}>
              <Empty
                description="暂无关联任务"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              >
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => setTaskModalOpen(true)}
                >
                  从需求创建任务
                </Button>
              </Empty>
            </Card>
          )}

          {/* 子需求区域 */}
          <Card
            title={
              <Space>
                <SplitCellsOutlined />
                <span>子需求 ({childReqs.length})</span>
              </Space>
            }
            extra={
              <Space size={8}>
                {childReqs.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>完成度</Text>
                    <Progress
                      percent={childCompletionRate}
                      size="small"
                      style={{ width: 80, margin: 0 }}
                      strokeColor={childCompletionRate === 100 ? '#52c41a' : '#0891b2'}
                      format={(p) => `${p}%`}
                    />
                  </div>
                )}
                <Button
                  type="primary"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => setAddChildModalOpen(true)}
                >
                  添加子需求
                </Button>
                <Button
                  size="small"
                  icon={<SplitCellsOutlined />}
                  onClick={() => setSplitModalOpen(true)}
                >
                  拆分
                </Button>
              </Space>
            }
            style={{ marginTop: 24 }}
          >
            {childReqs.length > 0 ? (
              <Table
                dataSource={childReqs}
                columns={childColumns}
                rowKey="id"
                pagination={false}
                size="small"
                locale={{ emptyText: <Empty description="暂无子需求" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
              />
            ) : (
              <Empty
                description="暂无子需求，可以拆分此需求或手动添加"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              >
                <Space>
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setAddChildModalOpen(true)}
                  >
                    添加子需求
                  </Button>
                  <Button
                    icon={<SplitCellsOutlined />}
                    onClick={() => setSplitModalOpen(true)}
                  >
                    拆分需求
                  </Button>
                </Space>
              </Empty>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={8}>
          <Card title="详细信息" size="small" style={{ marginBottom: 16 }}>
            <Descriptions column={1} size="small" items={[
              { key: '1', label: '提交人', children: requirement.creator ? (
                <Space size={6}>
                  <Avatar size={20} icon={<UserOutlined />} style={{ backgroundColor: '#0891b2', fontSize: 10 }} />
                  <Text style={{ fontSize: 13 }}>{requirement.creator.username}</Text>
                </Space>
              ) : '-' },
              ...(requirement.reviewer ? [{ key: '2', label: '审核人', children: (
                <Space size={6}>
                  <Avatar size={20} icon={<UserOutlined />} style={{ backgroundColor: '#9333ea', fontSize: 10 }} />
                  <Text style={{ fontSize: 13 }}>{requirement.reviewer.username}</Text>
                </Space>
              ) }] : []),
              { key: '3', label: '故事点', children: requirement.storyPoints ? <Badge count={requirement.storyPoints} style={{ backgroundColor: '#0891b2' }} /> : '-' },
              { key: '4', label: '审核级别', children: requirement.reviewLevel ? (
                <Space size={4}>
                  {Array.from({ length: requirement.reviewLevel }).map((_, i) => (
                    <SafetyOutlined key={`level-${i}`} style={{ color: '#9333ea', fontSize: 14 }} />
                  ))}
                </Space>
              ) : '-' },
              { key: '5', label: '创建时间', children: (
                <Tooltip title={dayjs(requirement.createdAt).format('YYYY-MM-DD HH:mm:ss')}>
                  <Text style={{ fontSize: 12 }}>{dayjs(requirement.createdAt).fromNow()}</Text>
                </Tooltip>
              ) },
            ]} />
          </Card>

          {requirement.reviewNote && (
            <Card title={<Space><AuditOutlined />审核备注</Space>} size="small" style={{ marginBottom: 16 }}>
              <Paragraph style={{ fontSize: 13, whiteSpace: 'pre-wrap', margin: 0 }}>
                {requirement.reviewNote}
              </Paragraph>
            </Card>
          )}

          {requirement.tags && requirement.tags.length > 0 && (
            <Card title="标签" size="small">
              <Space size={[4, 8]} wrap>
                {requirement.tags.map((tag) => (
                  <Tag key={tag} style={{ margin: 0 }}>{tag}</Tag>
                ))}
              </Space>
            </Card>
          )}
        </Col>
      </Row>

      <Modal
        title="编辑需求"
        open={editModalOpen}
        onOk={handleEditSubmit}
        onCancel={() => { setEditModalOpen(false); editForm.resetFields(); }}
        confirmLoading={updateMutation.isPending}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入标题' }]}>
            <Input placeholder="需求标题" maxLength={200} />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={4} placeholder="需求描述" maxLength={10000} showCount />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="priority" label="优先级">
                <Select options={Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="状态">
                <Select options={Object.entries(STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="storyPoints" label="故事点">
            <Input type="number" min={0} placeholder="故事点" />
          </Form.Item>
        </Form>
      </Modal>

      <ConfirmDeleteModal
        open={deleteModalOpen}
        title="删除需求"
        description="删除后数据将无法恢复，请谨慎操作。"
        confirmText="确认删除"
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteModalOpen(false)}
        loading={deleteMutation.isPending}
      />

      <TaskFormModal
        open={taskModalOpen}
        editingTask={null}
        projectId={requirement?.projectId}
        users={[]}
        requirements={requirement ? [{ id: requirement.id, title: requirement.title, status: requirement.status }] : []}
        sprints={[]}
        tasks={[]}
        tags={[]}
        statusConfig={DEFAULT_STATUS_CONFIG}
        isCreating={createTaskMutation.isPending}
        isUpdating={false}
        isDeleting={false}
        onClose={() => setTaskModalOpen(false)}
        onCreate={(values) => createTaskMutation.mutate(values)}
        onUpdate={() => {}}
        onDelete={() => {}}
        defaultValues={{
          title: requirement ? `${requirement.title} - 子任务` : '',
          priority: requirement?.priority || 'medium',
          requirementId: requirement?.id,
        }}
      />

      {/* 添加子需求弹窗 */}
      <Modal
        title="添加子需求"
        open={addChildModalOpen}
        onOk={async () => {
          try {
            const values = await addChildForm.validateFields();
            addChildMutation.mutate(values);
          } catch { /* 表单校验失败 */ }
        }}
        onCancel={() => { setAddChildModalOpen(false); addChildForm.resetFields(); }}
        confirmLoading={addChildMutation.isPending}
        okText="创建"
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={addChildForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入子需求标题' }]}>
            <Input placeholder="子需求标题" maxLength={200} />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} placeholder="子需求描述" maxLength={5000} showCount />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="priority" label="优先级" initialValue={requirement?.priority || 'medium'}>
                <Select options={Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="storyPoints" label="故事点">
                <Select placeholder="选择故事点" allowClear options={[1, 2, 3, 5, 8, 13, 21].map((n) => ({ label: `${n}`, value: n }))} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* 拆分需求弹窗 */}
      <Modal
        title="拆分需求"
        open={splitModalOpen}
        onOk={async () => {
          try {
            const values = await splitForm.validateFields();
            const children = values.children?.filter((c: { title: string }) => c.title?.trim());
            if (!children || children.length === 0) {
              toast.error('请至少添加一个子需求');
              return;
            }
            splitMutation.mutate(children);
          } catch { /* 表单校验失败 */ }
        }}
        onCancel={() => { setSplitModalOpen(false); splitForm.resetFields(); }}
        confirmLoading={splitMutation.isPending}
        okText="拆分"
        cancelText="取消"
        width={640}
        destroyOnHidden
      >
        <div style={{ marginBottom: 12 }}>
          <Text type="secondary">
            将需求「{requirement?.title}」拆分为多个子需求，子需求将自动继承父需求的项目、Epic、优先级和标签。
          </Text>
        </div>
        <Form form={splitForm} layout="vertical">
          <Form.List name="children" initialValue={[{ title: '', priority: undefined, storyPoints: undefined }]}>
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }) => (
                  <div key={key} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'flex-start' }}>
                    <Form.Item
                      {...restField}
                      name={[name, 'title']}
                      rules={[{ required: true, message: '请输入标题' }]}
                      style={{ flex: 1, marginBottom: 0 }}
                    >
                      <Input placeholder="子需求标题" maxLength={200} />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'priority']}
                      style={{ width: 100, marginBottom: 0 }}
                    >
                      <Select
                        placeholder="优先级"
                        allowClear
                        options={Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))}
                      />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'storyPoints']}
                      style={{ width: 90, marginBottom: 0 }}
                    >
                      <Select
                        placeholder="故事点"
                        allowClear
                        options={[1, 2, 3, 5, 8, 13].map((n) => ({ label: `${n}`, value: n }))}
                      />
                    </Form.Item>
                    {fields.length > 1 && (
                      <Button
                        danger
                        type="text"
                        onClick={() => remove(name)}
                        style={{ marginTop: 4 }}
                      >
                        删除
                      </Button>
                    )}
                  </div>
                ))}
                <Button
                  type="dashed"
                  onClick={() => add({ title: '', priority: undefined, storyPoints: undefined })}
                  icon={<PlusOutlined />}
                  block
                >
                  添加子需求
                </Button>
              </>
            )}
          </Form.List>
        </Form>
      </Modal>

      <Form form={editForm} style={{ display: 'none' }} />
    </div>
  );
};

export default RequirementDetailPage;
