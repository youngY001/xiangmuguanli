import { useState, useCallback, type FC } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  Row,
  Col,
  Button,
  Select,
  App,
  Modal,
  Form,
  Input,
  Tag,
  Typography,
  Space,
  Table,
  Progress,
  Statistic,
  DatePicker,
  Empty,
  Descriptions,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  ArrowLeftOutlined,
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import ConfirmDeleteModal from '@/components/feedback/ConfirmDeleteModal';

const { Title, Text } = Typography;

// ============ 类型定义 ============

type EpicStatus = 'planning' | 'active' | 'completed' | 'archived';

interface EpicRequirement {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  storyPoints: number | null;
  totalTasks: number;
  doneTasks: number;
  completionRate: number;
  totalStoryPoints: number;
  creator?: { id: string; username: string; avatar?: string | null };
  reviewer?: { id: string; username: string } | null;
  createdAt: string;
}

interface EpicDetail {
  id: string;
  title: string;
  description: string | null;
  color: string | null;
  status: EpicStatus;
  startDate: string | null;
  endDate: string | null;
  sortOrder: number;
  projectId: string;
  project?: { id: string; name: string };
  requirements: EpicRequirement[];
  requirementCount: number;
  totalTasks: number;
  doneTasks: number;
  completionRate: number;
  totalStoryPoints: number;
  createdAt: string;
  updatedAt: string;
}

interface RequirementOption {
  id: string;
  title: string;
  status: string;
  priority: string;
  epicId: string | null;
}

// ============ 常量 ============

const PRIORITY_CONFIG: Record<string, { color: string; label: string }> = {
  low: { color: '#8c8c8c', label: '低' },
  medium: { color: '#0891b2', label: '中' },
  high: { color: '#fa8c16', label: '高' },
  critical: { color: '#ff4d4f', label: '紧急' },
};

const REQUIREMENT_STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  pending_review: { color: 'orange', label: '待审核' },
  reviewing: { color: 'blue', label: '审核中' },
  approved: { color: 'green', label: '已通过' },
  rejected: { color: 'red', label: '已驳回' },
};

const EPIC_STATUS_CONFIG: Record<EpicStatus, { color: string; label: string }> = {
  planning: { color: '#0891b2', label: '规划中' },
  active: { color: '#52c41a', label: '进行中' },
  completed: { color: '#8c8c8c', label: '已完成' },
  archived: { color: '#d9d9d9', label: '已归档' },
};

// ============ 主组件 ============

const EpicDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { modal } = App.useApp();

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [addReqModalOpen, setAddReqModalOpen] = useState(false);
  const [selectedReqIds, setSelectedReqIds] = useState<string[]>([]);
  const [reqSearchText, setReqSearchText] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState<string | undefined>();
  const [selectedReqRowKeys, setSelectedReqRowKeys] = useState<string[]>([]);
  const [form] = Form.useForm();

  // 获取 Epic 详情
  const { data: epic, isLoading } = useQuery({
    queryKey: ['epic', id],
    queryFn: async () => {
      if (!id) return null;
      const res = await api.get<ApiResponse<EpicDetail>>(`/api/epics/${id}`);
      return res.data.data;
    },
    enabled: !!id,
  });

  // 获取项目需求列表（用于添加需求弹窗）
  const existingReqIds = epic?.requirements?.map((r) => r.id) || [];

  const { data: projectRequirements = [] } = useQuery({
    queryKey: ['project-requirements', epic?.projectId],
    queryFn: async () => {
      if (!epic?.projectId) return [];
      const res = await api.get<ApiResponse<RequirementOption[]>>(
        `/api/projects/${epic.projectId}/requirements`,
      );
      return (res.data.data || []).filter((r) => !existingReqIds.includes(r.id));
    },
    enabled: !!epic?.projectId && addReqModalOpen,
  });

  // 更新 Epic
  const updateMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.put<ApiResponse<EpicDetail>>(`/api/epics/${id}`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('Epic 更新成功');
      setEditModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['epic', id] });
      queryClient.invalidateQueries({ queryKey: ['epics'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || 'Epic 更新失败';
      toast.error(msg);
    },
  });

  // 删除 Epic
  const deleteMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/api/epics/${id}`);
    },
    onSuccess: () => {
      toast.success('Epic 已删除');
      navigate('/epics');
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || 'Epic 删除失败';
      toast.error(msg);
    },
  });

  // 添加需求到 Epic（使用批量接口）
  const addRequirementsMutation = useMutation({
    mutationFn: async (requirementIds: string[]) => {
      await api.post(`/api/epics/${id}/requirements`, { requirementIds });
    },
    onSuccess: () => {
      toast.success('需求已添加到 Epic');
      setAddReqModalOpen(false);
      setSelectedReqIds([]);
      queryClient.invalidateQueries({ queryKey: ['epic', id] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || '添加需求失败';
      toast.error(msg);
    },
  });

  // 从 Epic 移除需求（使用专用接口）
  const removeRequirementMutation = useMutation({
    mutationFn: async (requirementId: string) => {
      await api.delete(`/api/epics/${id}/requirements/${requirementId}`);
    },
    onSuccess: () => {
      toast.success('需求已从 Epic 移除');
      queryClient.invalidateQueries({ queryKey: ['epic', id] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || '移除需求失败';
      toast.error(msg);
    },
  });

  // 批量移除需求
  const batchRemoveMutation = useMutation({
    mutationFn: async (requirementIds: string[]) => {
      await Promise.all(requirementIds.map((reqId) => api.delete(`/api/epics/${id}/requirements/${reqId}`)));
    },
    onSuccess: () => {
      toast.success('批量移除成功');
      setSelectedReqRowKeys([]);
      queryClient.invalidateQueries({ queryKey: ['epic', id] });
    },
    onError: () => {
      toast.error('批量移除失败');
    },
  });

  const handleStatusChange = useCallback(
    (newStatus: EpicStatus) => {
      if (!epic || newStatus === epic.status) return;
      const label = EPIC_STATUS_CONFIG[newStatus].label;
      modal.confirm({
        title: '确认状态变更',
        content: `确认将 Epic 状态从"${EPIC_STATUS_CONFIG[epic.status].label}"切换为"${label}"？`,
        okText: '确认',
        cancelText: '取消',
        onOk: () => updateMutation.mutate({ status: newStatus }),
      });
    },
    [epic, updateMutation],
  );

  const handleEdit = async () => {
    try {
      const values = await form.validateFields();
      const payload: Record<string, unknown> = {
        title: values.title,
        description: values.description || null,
        color: typeof values.color === 'string' ? values.color : values.color?.toHexString?.() || '#0891b2',
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
      };
      updateMutation.mutate(payload);
    } catch {
      // 校验失败
    }
  };

  const handleDelete = () => {
    setDeleteModalOpen(true);
  };

  const handleRemoveReq = (req: EpicRequirement) => {
    modal.confirm({
      title: '确认移除',
      content: `确认将需求 "${req.title}" 从 Epic 中移除？`,
      okText: '移除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => removeRequirementMutation.mutate(req.id),
    });
  };

  // 筛选后的需求列表
  const filteredRequirements = (epic?.requirements || []).filter((req) => {
    if (reqSearchText) {
      const lower = reqSearchText.toLowerCase();
      const matchTitle = req.title.toLowerCase().includes(lower);
      const matchDesc = req.description?.toLowerCase().includes(lower);
      if (!matchTitle && !matchDesc) return false;
    }
    if (reqStatusFilter && req.status !== reqStatusFilter) return false;
    return true;
  });

  // 需求表格列定义
  const requirementColumns: ColumnsType<EpicRequirement> = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (p: string) =>
        PRIORITY_CONFIG[p] ? (
          <Tag color={PRIORITY_CONFIG[p].color}>{PRIORITY_CONFIG[p].label}</Tag>
        ) : (
          <Tag>{p}</Tag>
        ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (s: string) =>
        REQUIREMENT_STATUS_CONFIG[s] ? (
          <Tag color={REQUIREMENT_STATUS_CONFIG[s].color}>
            {REQUIREMENT_STATUS_CONFIG[s].label}
          </Tag>
        ) : (
          <Tag>{s}</Tag>
        ),
    },
    {
      title: '故事点',
      dataIndex: 'storyPoints',
      key: 'storyPoints',
      width: 80,
      align: 'center',
      render: (sp: number | null) => (sp != null ? <Tag color="blue">{sp}</Tag> : '-'),
    },
    {
      title: '任务进度',
      key: 'taskProgress',
      width: 150,
      render: (_: unknown, record: EpicRequirement) => (
        <Space size={8}>
          <Text style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
            {record.doneTasks}/{record.totalTasks}
          </Text>
          <Progress
            percent={record.completionRate}
            size="small"
            style={{ width: 60 }}
            showInfo={false}
            strokeColor={
              record.completionRate === 100
                ? '#52c41a'
                : record.completionRate > 50
                  ? '#0891b2'
                  : '#fa8c16'
            }
          />
        </Space>
      ),
    },
    {
      title: '创建人',
      key: 'creator',
      width: 100,
      ellipsis: true,
      render: (_: unknown, record: EpicRequirement) =>
        record.creator?.username || '未知',
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_: unknown, record: EpicRequirement) => (
        <Button
          type="link"
          danger
          size="small"
          onClick={() => handleRemoveReq(record)}
          loading={removeRequirementMutation.isPending}
        >
          移除
        </Button>
      ),
    },
  ];

  // 加载状态
  if (isLoading) {
    return <PageSkeleton statCards={4} chart chartHeight={200} table tableRows={6} />;
  }

  if (!epic) {
    return (
      <div className="page-fade-in">
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/epics')} style={{ marginBottom: 24 }}>
          返回列表
        </Button>
        <Empty description="Epic 不存在或已被删除" />
      </div>
    );
  }

  const isArchived = epic.status === 'archived';

  // 渲染状态选择器
  const renderStatusSelect = () => {
    const allowedStatuses: EpicStatus[] = [];
    switch (epic.status) {
      case 'planning':
        allowedStatuses.push('planning', 'active', 'completed', 'archived');
        break;
      case 'active':
        allowedStatuses.push('active', 'completed', 'archived');
        break;
      case 'completed':
        allowedStatuses.push('completed', 'archived');
        break;
      case 'archived':
        allowedStatuses.push('archived');
        break;
    }

    return (
      <Select
        value={epic.status}
        onChange={(val) => handleStatusChange(val as EpicStatus)}
        style={{ width: 120 }}
        loading={updateMutation.isPending}
        options={allowedStatuses.map((s) => ({
          label: EPIC_STATUS_CONFIG[s].label,
          value: s,
        }))}
      />
    );
  };

  return (
    <div className="page-fade-in">
      {/* 头部 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Space wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/epics')}>
            返回
          </Button>
          <div
            style={{
              width: 16,
              height: 16,
              borderRadius: '50%',
              backgroundColor: epic.color || '#0891b2',
              flexShrink: 0,
            }}
          />
          <Title level={3} style={{ margin: 0 }}>
            {epic.title}
          </Title>
          {renderStatusSelect()}
          {epic.project && (
            <Tag color="processing" style={{ marginLeft: 8 }}>
              {epic.project.name}
            </Tag>
          )}
        </Space>
        <Space>
          <Button
            icon={<EditOutlined />}
            disabled={isArchived}
            onClick={() => {
              form.setFieldsValue({
                title: epic.title,
                description: epic.description,
                color: epic.color,
                startDate: epic.startDate ? dayjs(epic.startDate) : undefined,
                endDate: epic.endDate ? dayjs(epic.endDate) : undefined,
              });
              setEditModalOpen(true);
            }}
          >
            编辑
          </Button>
          <Button
            danger
            icon={<DeleteOutlined />}
            onClick={handleDelete}
            loading={deleteMutation.isPending}
          >
            删除
          </Button>
        </Space>
      </div>

      {/* Epic 基本信息 */}
      <Card style={{ marginBottom: 24 }}>
        <Descriptions column={{ xs: 1, sm: 2, md: 4 }} size="small" colon={false} items={[
          {
            key: '1',
            label: <><CalendarOutlined /> 时间范围</>,
            children: epic.startDate || epic.endDate ? (
              <Text>
                {epic.startDate ? dayjs(epic.startDate).format('YYYY-MM-DD') : '未设置'}
                {' ~ '}
                {epic.endDate ? dayjs(epic.endDate).format('YYYY-MM-DD') : '未设置'}
              </Text>
            ) : (
              <Text type="secondary">未设置</Text>
            ),
          },
          {
            key: '2',
            label: <><ClockCircleOutlined /> 创建时间</>,
            children: dayjs(epic.createdAt).format('YYYY-MM-DD HH:mm'),
          },
          {
            key: '3',
            label: <><ClockCircleOutlined /> 更新时间</>,
            children: dayjs(epic.updatedAt).format('YYYY-MM-DD HH:mm'),
          },
          {
            key: '4',
            label: <><FileTextOutlined /> 描述</>,
            children: epic.description || <Text type="secondary">暂无描述</Text>,
          },
        ]} />
      </Card>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={6}>
          <Card hoverable size="small">
            <Statistic
              title="需求总数"
              value={epic.requirementCount}
              prefix={<FileTextOutlined />}
              styles={{ content: { color: '#0891b2' } }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card hoverable size="small">
            <Statistic
              title="任务进度"
              value={epic.doneTasks}
              suffix={`/ ${epic.totalTasks}`}
              prefix={<CheckCircleOutlined />}
              styles={{ content: { color: epic.completionRate === 100 ? '#52c41a' : '#0891b2' } }}
            />
            {epic.totalTasks > 0 && (
              <Progress
                percent={epic.completionRate}
                size="small"
                style={{ marginTop: 8 }}
                strokeColor={
                  epic.completionRate === 100
                    ? '#52c41a'
                    : epic.completionRate > 50
                      ? '#0891b2'
                      : '#fa8c16'
                }
              />
            )}
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card hoverable size="small">
            <Statistic
              title="完成率"
              value={epic.completionRate}
              suffix="%"
              prefix={<TrophyOutlined />}
              styles={{
                content: {
                  color:
                    epic.completionRate === 100
                      ? '#52c41a'
                      : epic.completionRate > 50
                        ? '#0891b2'
                        : '#fa8c16',
                },
              }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card hoverable size="small">
            <Statistic
              title="故事点汇总"
              value={epic.totalStoryPoints}
              prefix={<TrophyOutlined />}
              styles={{ content: { color: '#9333ea' } }}
            />
          </Card>
        </Col>
      </Row>

      {/* 需求进度可视化 */}
      {epic.totalTasks > 0 && (
        <Card style={{ marginBottom: 24 }} size="small" title="整体进度">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Progress
              type="circle"
              percent={epic.completionRate}
              size={80}
              strokeColor={{
                '0%': '#0891b2',
                '50%': '#fa8c16',
                '100%': '#52c41a',
              }}
            />
            <div>
              <div>
                <Text strong>已完成任务：</Text>
                <Text>{epic.doneTasks} / {epic.totalTasks}</Text>
              </div>
              <div>
                <Text strong>需求数：</Text>
                <Text>{epic.requirementCount}</Text>
              </div>
              <div>
                <Text strong>故事点汇总：</Text>
                <Text>{epic.totalStoryPoints}</Text>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* 关联需求 */}
      <Card
        title={
          <Space>
            <span>关联需求</span>
            <Tag>{filteredRequirements.length}</Tag>
          </Space>
        }
        extra={
          <Space>
            {selectedReqRowKeys.length > 0 && (
              <Button
                size="small"
                danger
                onClick={() => {
                  modal.confirm({
                    title: '批量移除',
                    content: `确认将选中的 ${selectedReqRowKeys.length} 个需求从 Epic 中移除？`,
                    okText: '移除',
                    okType: 'danger',
                    cancelText: '取消',
                    onOk: () => batchRemoveMutation.mutate(selectedReqRowKeys),
                  });
                }}
                loading={batchRemoveMutation.isPending}
              >
                批量移除 ({selectedReqRowKeys.length})
              </Button>
            )}
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setAddReqModalOpen(true)}
              disabled={isArchived}
            >
              添加需求
            </Button>
          </Space>
        }
        style={{ marginBottom: 24 }}
      >
        {/* 需求表格内搜索 */}
        {epic.requirements.length > 0 && (
          <div style={{ marginBottom: 12, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Input
              placeholder="搜索需求标题..."
              value={reqSearchText}
              onChange={(e) => {
                setReqSearchText(e.target.value);
                setSelectedReqRowKeys([]);
              }}
              style={{ width: 200 }}
              allowClear
            />
            <Select
              placeholder="状态筛选"
              value={reqStatusFilter}
              onChange={setReqStatusFilter}
              style={{ width: 120 }}
              allowClear
              options={Object.entries(REQUIREMENT_STATUS_CONFIG).map(([k, v]) => ({
                label: v.label,
                value: k,
              }))}
            />
          </div>
        )}

        <Table
          rowKey="id"
          dataSource={filteredRequirements}
          columns={requirementColumns}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 个需求`,
          }}
          size="middle"
          rowSelection={{
            selectedRowKeys: selectedReqRowKeys,
            onChange: (keys) => setSelectedReqRowKeys(keys as string[]),
          }}
          locale={{ emptyText: <Empty description="暂无关联需求，点击右上角按钮添加" /> }}
          scroll={{ x: 850 }}
        />
      </Card>

      {/* 编辑 Epic Modal */}
      <Modal
        title="编辑 Epic"
        open={editModalOpen}
        onOk={handleEdit}
        onCancel={() => {
          setEditModalOpen(false);
          form.resetFields();
        }}
        confirmLoading={updateMutation.isPending}
        destroyOnHidden
        okText="保存"
        cancelText="取消"
        width={520}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="title"
            label="Epic 标题"
            rules={[{ required: true, message: '请输入 Epic 标题' }]}
          >
            <Input placeholder="请输入 Epic 标题" maxLength={100} showCount />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} placeholder="请输入描述（可选）" maxLength={500} showCount />
          </Form.Item>
          <Form.Item name="color" label="颜色标识">
            <Input type="color" style={{ width: 60, height: 32, padding: 2, cursor: 'pointer' }} />
          </Form.Item>
          <Space style={{ display: 'flex' }} align="start">
            <Form.Item name="startDate" label="开始日期" style={{ flex: 1 }}>
              <DatePicker style={{ width: '100%' }} placeholder="选择开始日期" />
            </Form.Item>
            <Form.Item name="endDate" label="结束日期" style={{ flex: 1 }}>
              <DatePicker style={{ width: '100%' }} placeholder="选择结束日期" />
            </Form.Item>
          </Space>
        </Form>
      </Modal>

      {/* 添加需求 Modal */}
      <Modal
        title="添加需求到 Epic"
        open={addReqModalOpen}
        onOk={() => {
          if (selectedReqIds.length === 0) {
            toast.warning('请选择需求');
            return;
          }
          addRequirementsMutation.mutate(selectedReqIds);
        }}
        onCancel={() => {
          setAddReqModalOpen(false);
          setSelectedReqIds([]);
        }}
        confirmLoading={addRequirementsMutation.isPending}
        okText="添加"
        cancelText="取消"
        width={680}
      >
        <Select
          mode="multiple"
          style={{ width: '100%' }}
          placeholder="搜索并选择要添加的需求"
          value={selectedReqIds}
          onChange={(vals) => setSelectedReqIds(vals)}
          options={projectRequirements.map((r) => ({
            label: r.title,
            value: r.id,
          }))}
          filterOption={(input, option) =>
            (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
          }
          notFoundContent={
            projectRequirements.length === 0 ? '项目暂无可用需求' : '无匹配需求'
          }
        />
      </Modal>

      <ConfirmDeleteModal
        open={deleteModalOpen}
        title="删除 Epic"
        description={`确认删除 Epic「${epic?.title}」？此操作不可撤销，删除后可在回收站中恢复。`}
        confirmText="确认删除"
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteModalOpen(false)}
        loading={deleteMutation.isPending}
      />

      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={form} style={{ display: 'none' }} />
    </div>
  );
};

export default EpicDetailPage;