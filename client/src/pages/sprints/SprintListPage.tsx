import { useState, useMemo, type FC, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Select,
  Table,
  Tag,
  App,
  Modal,
  Form,
  Input,
  DatePicker,
  Progress,
  Typography,
  Space,
  Empty,
  Spin,
  Card,
  Tooltip,
  Badge,
  Row,
  Col,
  Segmented,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined,
  RocketOutlined,
  EditOutlined,
  DownloadOutlined,
  SearchOutlined,
  ExclamationCircleOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  FilterOutlined,
  ClearOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { STATUS_CONFIG } from './types';
import type { SprintStatus } from './types';
import EmptyState from '@/components/feedback/EmptyState';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

// ============ 类型定义 ============

interface Sprint {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  startDate: string | null;
  endDate: string | null;
  status: SprintStatus;
  sortOrder: number;
  totalTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  avgProgress: number;
  createdAt: string;
  updatedAt: string;
}

interface Project {
  id: string;
  name: string;
}

// ============ 工具函数 ============

/** 判断Sprint是否即将到期（3天内） */
function isDeadlineNear(endDate: string | null): boolean {
  if (!endDate) return false;
  const end = dayjs(endDate);
  const now = dayjs();
  return end.isAfter(now) && end.diff(now, 'day') <= 3;
}

/** 判断Sprint是否已过期 */
function isOverdue(endDate: string | null): boolean {
  if (!endDate) return false;
  return dayjs(endDate).isBefore(dayjs(), 'day');
}

// ============ 主组件 ============

const SprintListPage: FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState<Sprint | null>(null);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<SprintStatus | 'all'>('all');
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [form] = Form.useForm();
  const [editForm] = Form.useForm();

  // 获取项目列表
  const { data: projects = [] } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data.data;
    },
  });

  // 获取 Sprint 列表
  const { data: sprints = [], isLoading } = useQuery({
    queryKey: ['sprints', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<Sprint[]>>(
        `/api/projects/${selectedProjectId}/sprints`,
      );
      return res.data.data || [];
    },
    enabled: !!selectedProjectId,
  });

  // 创建 Sprint
  const createMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.post<ApiResponse<Sprint>>(
        `/api/projects/${selectedProjectId}/sprints`,
        values,
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('Sprint 创建成功');
      setCreateModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || 'Sprint 创建失败';
      toast.error(msg);
    },
  });

  // 更新 Sprint（编辑 + 状态变更）
  const updateMutation = useMutation({
    mutationFn: async ({ id, ...values }: { id: string } & Record<string, unknown>) => {
      const res = await api.put<ApiResponse<Sprint>>(`/api/sprints/${id}`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('更新成功');
      setEditModalOpen(false);
      setEditingSprint(null);
      editForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || '更新失败';
      toast.error(msg);
    },
  });

  // 删除 Sprint
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/sprints/${id}`);
    },
    onSuccess: () => {
      toast.success('Sprint 已删除');
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
    },
    onError: () => {
      toast.error('Sprint 删除失败');
    },
  });

  // 筛选过滤后的数据
  const filteredSprints = useMemo(() => {
    let result = [...sprints];

    // 关键词搜索
    if (searchKeyword.trim()) {
      const kw = searchKeyword.trim().toLowerCase();
      result = result.filter(
        (s) =>
          s.name.toLowerCase().includes(kw) ||
          (s.goal && s.goal.toLowerCase().includes(kw)),
      );
    }

    // 状态筛选
    if (statusFilter !== 'all') {
      result = result.filter((s) => s.status === statusFilter);
    }

    // 日期范围筛选
    if (dateRange && dateRange[0] && dateRange[1]) {
      const rangeStart = dateRange[0].startOf('day');
      const rangeEnd = dateRange[1].endOf('day');
      result = result.filter((s) => {
        if (!s.startDate && !s.endDate) return false;
        const start = s.startDate ? dayjs(s.startDate) : null;
        const end = s.endDate ? dayjs(s.endDate) : null;
        // Sprint 的时间范围与筛选范围有交集
        if (start && end) {
          return !start.isAfter(rangeEnd) && !end.isBefore(rangeStart);
        }
        if (start) {
          return !start.isAfter(rangeEnd);
        }
        if (end) {
          return !end.isBefore(rangeStart);
        }
        return false;
      });
    }

    return result;
  }, [sprints, searchKeyword, statusFilter, dateRange]);

  // 统计信息
  const stats = useMemo(() => {
    const total = sprints.length;
    const active = sprints.filter((s) => s.status === 'active').length;
    const planning = sprints.filter((s) => s.status === 'planning').length;
    const completed = sprints.filter((s) => s.status === 'completed').length;
    const overdue = sprints.filter((s) => s.status === 'active' && isOverdue(s.endDate)).length;
    return { total, active, planning, completed, overdue };
  }, [sprints]);

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      const payload: Record<string, unknown> = {
        name: values.name,
        goal: values.goal || null,
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
      };
      createMutation.mutate(payload);
    } catch {
      // 校验失败
    }
  };

  const handleEdit = async () => {
    try {
      const values = await editForm.validateFields();
      const payload: Record<string, unknown> = {
        name: values.name,
        goal: values.goal || null,
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
      };
      updateMutation.mutate({ id: editingSprint!.id, ...payload });
    } catch {
      // 校验失败
    }
  };

  const openEditModal = useCallback(
    (sprint: Sprint) => {
      setEditingSprint(sprint);
      editForm.setFieldsValue({
        name: sprint.name,
        goal: sprint.goal,
        startDate: sprint.startDate ? dayjs(sprint.startDate) : null,
        endDate: sprint.endDate ? dayjs(sprint.endDate) : null,
      });
      setEditModalOpen(true);
    },
    [editForm],
  );

  const handleStartSprint = (sprint: Sprint) => {
    modal.confirm({
      title: '开始 Sprint',
      content: `确认将 "${sprint.name}" 从"规划中"切换为"进行中"？`,
      okText: '确认开始',
      cancelText: '取消',
      onOk: () => {
        updateMutation.mutate({ id: sprint.id, status: 'active' as SprintStatus });
      },
    });
  };

  const handleCompleteSprint = (sprint: Sprint) => {
    modal.confirm({
      title: '完成 Sprint',
      content: `确认将 "${sprint.name}" 标记为"已完成"？`,
      okText: '确认完成',
      cancelText: '取消',
      onOk: () => {
        updateMutation.mutate({ id: sprint.id, status: 'completed' as SprintStatus });
      },
    });
  };

  const handleDelete = (sprint: Sprint) => {
    modal.confirm({
      title: '删除 Sprint',
      content: `确认删除 Sprint "${sprint.name}"？删除后可在回收站中恢复。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        deleteMutation.mutate(sprint.id);
      },
    });
  };

  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: 'Sprint导出',
    columns: [
      { key: 'name', title: 'Sprint名称', transform: (val) => String(val || '') },
      { key: 'goal', title: '目标', transform: (val) => String(val || '-') },
      { key: 'status', title: '状态', transform: (val) => {
        const map: Record<string, string> = { planning: '规划中', active: '进行中', completed: '已完成', cancelled: '已取消' };
        return map[String(val)] || String(val);
      }},
      { key: 'startDate', title: '开始日期', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '未设置' },
      { key: 'endDate', title: '结束日期', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '未设置' },
      { key: 'description', title: '描述', transform: (val) => String(val || '').replace(/<[^>]*>/g, '').substring(0, 200) },
      { key: 'id', title: 'Sprint ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'name', title: 'Sprint名称', checked: true, group: '基本信息' },
      { key: 'goal', title: '目标', checked: true, group: '基本信息' },
      { key: 'status', title: '状态', checked: true, group: '基本信息' },
      { key: 'startDate', title: '开始日期', checked: true, group: '时间' },
      { key: 'endDate', title: '结束日期', checked: true, group: '时间' },
      { key: 'description', title: '描述', checked: false, group: '详细信息' },
      { key: 'id', title: 'Sprint ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总Sprint数': data.length,
      '进行中': data.filter(d => d.status === 'active').length,
      '已完成': data.filter(d => d.status === 'completed').length,
    }),
  });

  const handleClearFilters = () => {
    setSearchKeyword('');
    setStatusFilter('all');
    setDateRange(null);
  };

  const hasFilters = searchKeyword || statusFilter !== 'all' || dateRange;

  // 表格列
  const columns: ColumnsType<Sprint> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
      render: (text: string, record: Sprint) => {
        const near = record.status === 'active' && isDeadlineNear(record.endDate);
        const overdue = record.status === 'active' && isOverdue(record.endDate);
        return (
          <Space>
            <a onClick={() => navigate(`/sprints/${record.id}`)}>{text}</a>
            {overdue && (
              <Tooltip title="Sprint 已过期">
                <Badge status="error" />
              </Tooltip>
            )}
            {near && !overdue && (
              <Tooltip title="即将到期（3天内）">
                <Badge status="warning" />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
    {
      title: '目标',
      dataIndex: 'goal',
      key: 'goal',
      ellipsis: true,
      width: 200,
      render: (text: string | null) => text || '-',
    },
    {
      title: '起止日期',
      key: 'duration',
      width: 200,
      render: (_: unknown, record: Sprint) => {
        if (!record.startDate && !record.endDate) return '-';
        const start = record.startDate ? dayjs(record.startDate).format('YYYY-MM-DD') : '未设置';
        const end = record.endDate ? dayjs(record.endDate).format('YYYY-MM-DD') : '未设置';
        const overdue = record.status === 'active' && isOverdue(record.endDate);
        return (
          <Space size={4}>
            <span>{start}</span>
            <span style={{ color: '#8c8c8c' }}>~</span>
            <span style={overdue ? { color: '#ff4d4f', fontWeight: 500 } : undefined}>{end}</span>
            {overdue && (
              <Tooltip title="已超过截止日期">
                <ExclamationCircleOutlined style={{ color: '#ff4d4f', fontSize: 14 }} />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (s: SprintStatus, record: Sprint) => {
        const overdueActive = s === 'active' && isOverdue(record.endDate);
        return (
          <Tag
            color={overdueActive ? '#ff4d4f' : (STATUS_CONFIG[s]?.color || '#8c8c8c')}
            icon={overdueActive ? <ClockCircleOutlined /> : undefined}
          >
            {overdueActive ? '已逾期' : (STATUS_CONFIG[s]?.label || s)}
          </Tag>
        );
      },
    },
    {
      title: '任务数',
      key: 'taskCount',
      width: 100,
      render: (_: unknown, record: Sprint) => (
        <Text>
          {record.doneTasks}/{record.totalTasks}
        </Text>
      ),
    },
    {
      title: '进度',
      key: 'progress',
      width: 160,
      render: (_: unknown, record: Sprint) => (
        <Progress
          percent={record.avgProgress}
          size="small"
          style={{ minWidth: 120 }}
          format={() => `${record.avgProgress}%`}
          status={record.avgProgress === 100 ? 'success' : 'active'}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 300,
      render: (_: unknown, record: Sprint) => (
        <Space size="small">
          {record.status === 'planning' && (
            <Button
              size="small"
              type="primary"
              icon={<RocketOutlined />}
              onClick={() => handleStartSprint(record)}
              loading={updateMutation.isPending}
            >
              开始
            </Button>
          )}
          {record.status === 'active' && (
            <Button
              size="small"
              icon={<CheckCircleOutlined />}
              style={{ color: '#52c41a', borderColor: '#52c41a' }}
              onClick={() => handleCompleteSprint(record)}
              loading={updateMutation.isPending}
            >
              完成
            </Button>
          )}
          {record.status !== 'completed' && (
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEditModal(record)}
            >
              编辑
            </Button>
          )}
          <Button size="small" onClick={() => navigate(`/sprints/${record.id}`)}>
            详情
          </Button>
          <Button
            size="small"
            danger
            onClick={() => handleDelete(record)}
            loading={deleteMutation.isPending}
          >
            删除
          </Button>
        </Space>
      ),
    },
  ];

  // ============ 渲染 ============

  return (
    <div className="page-fade-in">
      {/* 顶部标题栏 */}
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
        <Title level={3} style={{ margin: 0 }}>
          冲刺管理
        </Title>
        <Space wrap>
          <Select
            placeholder="选择项目"
            style={{ width: 220 }}
            value={selectedProjectId}
            onChange={(val) => {
              setSelectedProjectId(val);
              handleClearFilters();
            }}
            options={(projects || []).map((p) => ({ label: p.name, value: p.id }))}
            allowClear
          />
          <Button icon={<DownloadOutlined />} onClick={triggerExport}>导出</Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            disabled={!selectedProjectId}
            onClick={() => {
              if (!selectedProjectId) {
                toast.warning('请先选择项目');
                return;
              }
              form.resetFields();
              setCreateModalOpen(true);
            }}
          >
            创建 Sprint
          </Button>
        </Space>
      </div>

      {/* 空项目提示 */}
      {!selectedProjectId ? (
        <Card>
          <Empty description="请先选择一个项目查看 Sprint" />
        </Card>
      ) : (
        <>
          {/* 统计卡片 */}
          {sprints.length > 0 && (
            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
              <Col xs={12} sm={6} md={4}>
                <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>全部</Text>
                  <div style={{ fontSize: 24, fontWeight: 600, marginTop: 4 }}>{stats.total}</div>
                </Card>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    <RocketOutlined style={{ marginRight: 4 }} />进行中
                  </Text>
                  <div style={{ fontSize: 24, fontWeight: 600, color: '#52c41a', marginTop: 4 }}>
                    {stats.active}
                  </div>
                </Card>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>规划中</Text>
                  <div style={{ fontSize: 24, fontWeight: 600, color: '#0891b2', marginTop: 4 }}>
                    {stats.planning}
                  </div>
                </Card>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>已完成</Text>
                  <div style={{ fontSize: 24, fontWeight: 600, color: '#8c8c8c', marginTop: 4 }}>
                    {stats.completed}
                  </div>
                </Card>
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    <ExclamationCircleOutlined style={{ marginRight: 4 }} />已逾期
                  </Text>
                  <div style={{ fontSize: 24, fontWeight: 600, color: '#ff4d4f', marginTop: 4 }}>
                    {stats.overdue}
                  </div>
                </Card>
              </Col>
            </Row>
          )}

          {/* 筛选栏 */}
          <Card size="small" style={{ marginBottom: 16 }}>
            <Row gutter={[12, 12]} align="middle">
              <Col xs={24} sm={8} md={6}>
                <Input
                  placeholder="搜索名称或目标"
                  prefix={<SearchOutlined />}
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  allowClear
                />
              </Col>
              <Col xs={12} sm={6} md={4}>
                <Segmented
                  options={[
                    { label: '全部', value: 'all' },
                    { label: '规划中', value: 'planning' },
                    { label: '进行中', value: 'active' },
                    { label: '已完成', value: 'completed' },
                  ]}
                  value={statusFilter}
                  onChange={(val) => setStatusFilter(val as SprintStatus | 'all')}
                  block
                />
              </Col>
              <Col xs={12} sm={6} md={6}>
                <RangePicker
                  value={dateRange}
                  onChange={(dates) => setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null)}
                  placeholder={['开始日期', '结束日期']}
                  style={{ width: '100%' }}
                  size="middle"
                  allowClear
                />
              </Col>
              <Col xs={24} sm={4} md={4}>
                <Space>
                  {hasFilters && (
                    <Button icon={<ClearOutlined />} onClick={handleClearFilters} size="small">
                      清除筛选
                    </Button>
                  )}
                </Space>
              </Col>
              <Col xs={24} sm={0}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <FilterOutlined /> 筛选结果: {filteredSprints.length} / {sprints.length} 个 Sprint
                </Text>
              </Col>
            </Row>
          </Card>

          {/* Sprint 表格 */}
          <Spin spinning={isLoading}>
            <Table
              rowKey="id"
              dataSource={filteredSprints}
              columns={columns}
              pagination={{
                pageSize: 20,
                showSizeChanger: true,
                showTotal: (t) => `共 ${t} 个 Sprint`,
              }}
              size="middle"
              scroll={{ x: 1100 }}
              locale={{
                emptyText: sprints.length === 0
                  ? <EmptyState description="暂无迭代" actionText="创建迭代" actionIcon={<PlusOutlined />} onAction={() => { form.resetFields(); setCreateModalOpen(true); }} />
                  : <Empty description="没有匹配的 Sprint，请调整筛选条件" />,
              }}
            />
          </Spin>
        </>
      )}

      {/* 创建 Modal */}
      <Modal
        title="创建 Sprint"
        open={createModalOpen}
        onOk={handleCreate}
        onCancel={() => {
          setCreateModalOpen(false);
          form.resetFields();
        }}
        confirmLoading={createMutation.isPending}
        destroyOnHidden
        okText="创建"
        cancelText="取消"
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="Sprint 名称"
            rules={[{ required: true, message: '请输入 Sprint 名称' }]}
          >
            <Input placeholder="例如：Sprint 1" maxLength={100} />
          </Form.Item>

          <Form.Item name="goal" label="Sprint 目标">
            <Input.TextArea rows={3} placeholder="请输入 Sprint 目标（可选）" maxLength={500} showCount />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="startDate" label="开始日期">
                <DatePicker style={{ width: '100%' }} placeholder="选择开始日期" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="endDate"
                label="结束日期"
                dependencies={['startDate']}
                rules={[
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      const start = getFieldValue('startDate');
                      if (start && value && dayjs(value).isBefore(dayjs(start), 'day')) {
                        return Promise.reject(new Error('结束日期不能早于开始日期'));
                      }
                      return Promise.resolve();
                    },
                  }),
                ]}
              >
                <DatePicker style={{ width: '100%' }} placeholder="选择结束日期" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* 编辑 Modal */}
      <Modal
        title={`编辑 Sprint: ${editingSprint?.name || ''}`}
        open={editModalOpen}
        onOk={handleEdit}
        onCancel={() => {
          setEditModalOpen(false);
          setEditingSprint(null);
          editForm.resetFields();
        }}
        confirmLoading={updateMutation.isPending}
        destroyOnHidden
        okText="保存"
        cancelText="取消"
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="Sprint 名称"
            rules={[{ required: true, message: '请输入 Sprint 名称' }]}
          >
            <Input placeholder="例如：Sprint 1" maxLength={100} />
          </Form.Item>

          <Form.Item name="goal" label="Sprint 目标">
            <Input.TextArea rows={3} placeholder="请输入 Sprint 目标（可选）" maxLength={500} showCount />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="startDate" label="开始日期">
                <DatePicker style={{ width: '100%' }} placeholder="选择开始日期" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="endDate"
                label="结束日期"
                dependencies={['startDate']}
                rules={[
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      const start = getFieldValue('startDate');
                      if (start && value && dayjs(value).isBefore(dayjs(start), 'day')) {
                        return Promise.reject(new Error('结束日期不能早于开始日期'));
                      }
                      return Promise.resolve();
                    },
                  }),
                ]}
              >
                <DatePicker style={{ width: '100%' }} placeholder="选择结束日期" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={form} style={{ display: 'none' }} />
      <Form form={editForm} style={{ display: 'none' }} />
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)((filteredSprints || []) as unknown as Record<string, unknown>[], [])}
        totalCount={(filteredSprints || []).length}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default SprintListPage;