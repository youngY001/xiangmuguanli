import { useState, useCallback, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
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
  Segmented,
  Input as AntInput,
  Dropdown,
} from 'antd';
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table';
import type { MenuProps } from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  DeleteOutlined,
  EditOutlined,
  MoreOutlined,
  FilterOutlined,
  SortAscendingOutlined,
  AppstoreOutlined,
  UnorderedListOutlined,
  CalendarOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import EmptyState from '@/components/feedback/EmptyState';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';

const { Title, Text } = Typography;

// ============ 类型定义 ============

type EpicStatus = 'planning' | 'active' | 'completed' | 'archived';

interface EpicListItem {
  id: string;
  title: string;
  description: string | null;
  color: string | null;
  status: EpicStatus;
  startDate: string | null;
  endDate: string | null;
  sortOrder: number;
  requirementCount: number;
  totalTasks: number;
  doneTasks: number;
  totalStoryPoints: number;
  completionRate: number;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

interface Project {
  id: string;
  name: string;
}

interface PaginationInfo {
  page: number;
  pageSize: number;
  total: number;
}

// ============ 常量 ============

const STATUS_CONFIG: Record<EpicStatus, { color: string; label: string }> = {
  planning: { color: '#0891b2', label: '规划中' },
  active: { color: '#52c41a', label: '进行中' },
  completed: { color: '#8c8c8c', label: '已完成' },
  archived: { color: '#d9d9d9', label: '已归档' },
};

const STATUS_OPTIONS = Object.entries(STATUS_CONFIG).map(([value, { label }]) => ({
  label,
  value,
}));

const SORT_OPTIONS = [
  { label: '默认排序', value: 'sortOrder' },
  { label: '按标题', value: 'title' },
  { label: '按状态', value: 'status' },
  { label: '按创建时间', value: 'createdAt' },
  { label: '按开始日期', value: 'startDate' },
  { label: '按结束日期', value: 'endDate' },
];

// ============ 主组件 ============

const EpicListPage: FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { modal } = App.useApp();

  // 筛选状态
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>();
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<EpicStatus | undefined>();
  const [sortBy, setSortBy] = useState('sortOrder');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [viewMode, setViewMode] = useState<'table' | 'card'>('table');
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);

  // Modal 状态
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingEpic, setEditingEpic] = useState<EpicListItem | null>(null);
  const [form] = Form.useForm();

  // 导出功能
  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: 'Epic导出',
    columns: [
      { key: 'title', title: 'Epic名称', transform: (val) => String(val || '') },
      { key: 'status', title: '状态', transform: (val) => {
        const map: Record<string, string> = { planning: '规划中', active: '进行中', completed: '已完成', cancelled: '已取消' };
        return map[String(val)] || String(val);
      }},
      { key: 'startDate', title: '开始日期', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '-' },
      { key: 'endDate', title: '结束日期', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '-' },
      { key: 'requirementCount', title: '需求数', transform: (val) => String(val ?? 0) },
      { key: 'doneTasks', title: '已完成任务', transform: (val) => String(val ?? 0) },
      { key: 'totalTasks', title: '总任务数', transform: (val) => String(val ?? 0) },
      { key: 'completionRate', title: '完成率(%)', transform: (val) => String(val ?? 0) },
      { key: 'description', title: '描述', transform: (val) => String(val || '').replace(/<[^>]*>/g, '').substring(0, 200) },
      { key: 'id', title: 'Epic ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'title', title: 'Epic名称', checked: true, group: '基本信息' },
      { key: 'status', title: '状态', checked: true, group: '基本信息' },
      { key: 'startDate', title: '开始日期', checked: true, group: '时间' },
      { key: 'endDate', title: '结束日期', checked: true, group: '时间' },
      { key: 'requirementCount', title: '需求数', checked: true, group: '统计' },
      { key: 'doneTasks', title: '已完成任务', checked: true, group: '统计' },
      { key: 'totalTasks', title: '总任务数', checked: true, group: '统计' },
      { key: 'completionRate', title: '完成率(%)', checked: true, group: '统计' },
      { key: 'description', title: '描述', checked: false, group: '详细信息' },
      { key: 'id', title: 'Epic ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总Epic数': data.length,
      '进行中': data.filter(d => d.status === 'active').length,
      '已完成': data.filter(d => d.status === 'completed').length,
    }),
  });

  // 搜索防抖
  const handleSearchChange = useCallback((value: string) => {
    setSearchText(value);
    const timer = setTimeout(() => {
      setDebouncedSearch(value);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  // 获取项目列表
  const { data: projects = [] } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data.data;
    },
  });

  // 获取 Epic 列表
  const { data, isLoading } = useQuery({
    queryKey: ['epics', selectedProjectId, debouncedSearch, statusFilter, sortBy, sortOrder, page, pageSize],
    queryFn: async () => {
      if (!selectedProjectId) return { list: [], pagination: { page: 1, pageSize: 20, total: 0 } };
      const params: Record<string, string> = {
        page: String(page),
        pageSize: String(pageSize),
        sortBy,
        sortOrder,
      };
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter) params.status = statusFilter;

      const res = await api.get<ApiResponse<EpicListItem[]> & { pagination: PaginationInfo }>(
        `/api/projects/${selectedProjectId}/epics`,
        { params },
      );
      return {
        list: res.data.data || [],
        pagination: res.data.pagination || { page: 1, pageSize: 20, total: 0 },
      };
    },
    enabled: !!selectedProjectId,
  });

  const epics = data?.list || [];
  const pagination = data?.pagination || { page: 1, pageSize: 20, total: 0 };

  // 创建 Epic
  const createMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.post<ApiResponse<EpicListItem>>(
        `/api/projects/${selectedProjectId}/epics`,
        values,
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('Epic 创建成功');
      setCreateModalOpen(false);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['epics'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || 'Epic 创建失败';
      toast.error(msg);
    },
  });

  // 更新 Epic
  const updateMutation = useMutation({
    mutationFn: async ({ id, ...values }: Record<string, unknown>) => {
      const res = await api.put<ApiResponse<EpicListItem>>(`/api/epics/${id}`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('Epic 更新成功');
      setEditModalOpen(false);
      setEditingEpic(null);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['epics'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || 'Epic 更新失败';
      toast.error(msg);
    },
  });

  // 批量状态变更
  const batchStatusMutation = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: EpicStatus }) => {
      await api.patch('/api/epics/batch-status', { ids, status });
    },
    onSuccess: () => {
      toast.success('批量状态更新成功');
      setSelectedRowKeys([]);
      queryClient.invalidateQueries({ queryKey: ['epics'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || '批量操作失败';
      toast.error(msg);
    },
  });

  // 批量删除
  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.delete(`/api/epics/${id}`)));
    },
    onSuccess: () => {
      toast.success('批量删除成功');
      setSelectedRowKeys([]);
      queryClient.invalidateQueries({ queryKey: ['epics'] });
    },
    onError: () => {
      toast.error('批量删除失败');
    },
  });

  // 删除单个 Epic
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/epics/${id}`);
    },
    onSuccess: () => {
      toast.success('Epic 已删除');
      queryClient.invalidateQueries({ queryKey: ['epics'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || 'Epic 删除失败';
      toast.error(msg);
    },
  });

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      const payload: Record<string, unknown> = {
        title: values.title,
        description: values.description || null,
        color: typeof values.color === 'string' ? values.color : values.color?.toHexString?.() || '#0891b2',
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
      const values = await form.validateFields();
      const payload: Record<string, unknown> = {
        title: values.title,
        description: values.description || null,
        color: typeof values.color === 'string' ? values.color : values.color?.toHexString?.() || '#0891b2',
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
      };
      updateMutation.mutate({ id: editingEpic!.id, ...payload });
    } catch {
      // 校验失败
    }
  };

  const handleDelete = (epic: EpicListItem) => {
    modal.confirm({
      title: '确认删除',
      content: `确认删除 Epic "${epic.title}"？删除后可在回收站中恢复。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => deleteMutation.mutate(epic.id),
    });
  };

  const handleBatchDelete = () => {
    if (selectedRowKeys.length === 0) {
      toast.warning('请先选择 Epic');
      return;
    }
    modal.confirm({
      title: '批量删除',
      content: `确认删除选中的 ${selectedRowKeys.length} 个 Epic？`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => batchDeleteMutation.mutate(selectedRowKeys),
    });
  };

  const handleBatchStatus = (status: EpicStatus) => {
    if (selectedRowKeys.length === 0) {
      toast.warning('请先选择 Epic');
      return;
    }
    const label = STATUS_CONFIG[status].label;
    modal.confirm({
      title: '批量状态变更',
      content: `确认将选中的 ${selectedRowKeys.length} 个 Epic 状态变更为"${label}"？`,
      okText: '确认',
      cancelText: '取消',
      onOk: () => batchStatusMutation.mutate({ ids: selectedRowKeys, status }),
    });
  };

  const openEditModal = (epic: EpicListItem) => {
    setEditingEpic(epic);
    form.setFieldsValue({
      title: epic.title,
      description: epic.description,
      color: epic.color,
      startDate: epic.startDate ? dayjs(epic.startDate) : undefined,
      endDate: epic.endDate ? dayjs(epic.endDate) : undefined,
    });
    setEditModalOpen(true);
  };

  // 批量操作菜单
  const batchMenuItems: MenuProps['items'] = [
    {
      key: 'planning',
      label: '设为规划中',
      onClick: () => handleBatchStatus('planning'),
    },
    {
      key: 'active',
      label: '设为进行中',
      onClick: () => handleBatchStatus('active'),
    },
    {
      key: 'completed',
      label: '设为已完成',
      onClick: () => handleBatchStatus('completed'),
    },
    {
      key: 'archived',
      label: '归档',
      onClick: () => handleBatchStatus('archived'),
    },
    { type: 'divider' },
    {
      key: 'delete',
      label: '批量删除',
      danger: true,
      icon: <DeleteOutlined />,
      onClick: handleBatchDelete,
    },
  ];

  // 表格列定义
  const columns: ColumnsType<EpicListItem> = [
    {
      title: 'Epic 名称',
      dataIndex: 'title',
      key: 'title',
      width: 220,
      sorter: true,
      render: (text: string, record: EpicListItem) => (
        <Space>
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              backgroundColor: record.color || '#0891b2',
              flexShrink: 0,
            }}
          />
          <a onClick={() => navigate(`/epics/${record.id}`)}>{text}</a>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (s: EpicStatus) => (
        <Tag color={STATUS_CONFIG[s]?.color}>{STATUS_CONFIG[s]?.label || s}</Tag>
      ),
    },
    {
      title: '时间范围',
      key: 'duration',
      width: 180,
      render: (_: unknown, record: EpicListItem) => {
        if (!record.startDate && !record.endDate) return <Text type="secondary">-</Text>;
        return (
          <Space size={4}>
            <CalendarOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
            <Text style={{ fontSize: 12 }}>
              {record.startDate ? dayjs(record.startDate).format('MM-DD') : '?'}
              {' ~ '}
              {record.endDate ? dayjs(record.endDate).format('MM-DD') : '?'}
            </Text>
          </Space>
        );
      },
    },
    {
      title: '需求数',
      key: 'requirementCount',
      width: 80,
      align: 'center',
      render: (_: unknown, record: EpicListItem) => (
        <Tag>{record.requirementCount}</Tag>
      ),
    },
    {
      title: '任务进度',
      key: 'taskProgress',
      width: 130,
      render: (_: unknown, record: EpicListItem) => (
        <Space size={8}>
          <Text style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
            {record.doneTasks}/{record.totalTasks}
          </Text>
          <Progress
            percent={record.completionRate}
            size="small"
            style={{ width: 60, minWidth: 60 }}
            showInfo={false}
          />
        </Space>
      ),
    },
    {
      title: '故事点',
      dataIndex: 'totalStoryPoints',
      key: 'totalStoryPoints',
      width: 90,
      align: 'center',
      render: (sp: number) => (sp > 0 ? <Tag color="blue">{sp}</Tag> : '-'),
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      width: 160,
      ellipsis: true,
      render: (text: string | null) => (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {text || '-'}
        </Text>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      fixed: 'right',
      render: (_: unknown, record: EpicListItem) => (
        <Space size="small">
          <Button
            size="small"
            type="link"
            icon={<EditOutlined />}
            onClick={() => openEditModal(record)}
          >
            编辑
          </Button>
          <Button
            size="small"
            type="link"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDelete(record)}
            loading={deleteMutation.isPending}
          >
            删除
          </Button>
        </Space>
      ),
    },
  ];

  // 表格分页
  const tablePagination: TablePaginationConfig = {
    current: pagination.page,
    pageSize: pagination.pageSize,
    total: pagination.total,
    showSizeChanger: true,
    showTotal: (total) => `共 ${total} 个 Epic`,
    onChange: (p, ps) => {
      setPage(p);
      setPageSize(ps);
    },
  };

  // 卡片视图渲染
  const renderCardView = () => (
    <Spin spinning={isLoading}>
      {epics.length === 0 && !isLoading ? (
        <EmptyState description="暂无史诗" actionText="创建史诗" actionIcon={<PlusOutlined />} onAction={() => { form.resetFields(); setCreateModalOpen(true); }} />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {epics.map((epic) => (
            <Card
              key={epic.id}
              hoverable
              onClick={() => navigate(`/epics/${epic.id}`)}
              size="small"
              style={{ transition: 'all 0.2s ease' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <Space size={8}>
                  <div
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      backgroundColor: epic.color || '#0891b2',
                      flexShrink: 0,
                    }}
                  />
                  <Text strong style={{ fontSize: 14 }}>{epic.title}</Text>
                </Space>
                <Tag color={STATUS_CONFIG[epic.status]?.color}>{STATUS_CONFIG[epic.status]?.label}</Tag>
              </div>

              {epic.description && (
                <Typography.Paragraph
                  type="secondary"
                  ellipsis={{ rows: 2 }}
                  style={{ marginBottom: 8, fontSize: 12 }}
                >
                  {epic.description}
                </Typography.Paragraph>
              )}

              {(epic.startDate || epic.endDate) && (
                <div style={{ marginBottom: 8 }}>
                  <Space size={4}>
                    <CalendarOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
                    <Text style={{ fontSize: 12 }} type="secondary">
                      {epic.startDate ? dayjs(epic.startDate).format('MM-DD') : '?'}
                      {' ~ '}
                      {epic.endDate ? dayjs(epic.endDate).format('MM-DD') : '?'}
                    </Text>
                  </Space>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                <Space size={8}>
                  <Tag style={{ fontSize: 11 }}>{epic.requirementCount} 需求</Tag>
                  <Tag style={{ fontSize: 11 }}>{epic.totalStoryPoints > 0 ? `${epic.totalStoryPoints} SP` : '-'}</Tag>
                </Space>
                <div style={{ width: 80 }}>
                  <Progress
                    percent={epic.completionRate}
                    size="small"
                    style={{ marginBottom: 0 }}
                    showInfo={false}
                  />
                  <Text style={{ fontSize: 10 }} type="secondary">
                    {epic.doneTasks}/{epic.totalTasks} 任务
                  </Text>
                </div>
              </div>

              <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  size="small"
                  type="link"
                  danger
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(epic);
                  }}
                >
                  删除
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </Spin>
  );

  // 主渲染
  if (!selectedProjectId && projects.length === 0) {
    return <PageSkeleton statCards={0} table tableRows={6} />;
  }

  return (
    <div className="page-fade-in">
      {/* 顶部工具栏 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Title level={3} style={{ margin: 0 }}>
          Epic 管理
        </Title>
        <Space wrap>
          <Select
            placeholder="选择项目"
            style={{ width: 200 }}
            value={selectedProjectId}
            onChange={(val) => {
              setSelectedProjectId(val);
              setPage(1);
              setSelectedRowKeys([]);
            }}
            options={projects.map((p) => ({ label: p.name, value: p.id }))}
            allowClear
            showSearch
            optionFilterProp="label"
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
            创建 Epic
          </Button>
        </Space>
      </div>

      {/* 筛选工具栏 */}
      {selectedProjectId && (
        <Card
          size="small"
          style={{ marginBottom: 16 }}
          styles={{ body: { padding: '12px 16px' } }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <Space wrap>
              <AntInput
                placeholder="搜索 Epic 标题或描述..."
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => handleSearchChange(e.target.value)}
                style={{ width: 240 }}
                allowClear
              />
              <Select
                placeholder="状态筛选"
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                options={STATUS_OPTIONS}
                style={{ width: 120 }}
                allowClear
                suffixIcon={<FilterOutlined />}
              />
              <Select
                value={sortBy}
                onChange={(val) => {
                  setSortBy(val);
                  setPage(1);
                }}
                options={SORT_OPTIONS}
                style={{ width: 130 }}
                suffixIcon={<SortAscendingOutlined />}
              />
              <Button
                type="text"
                icon={sortOrder === 'asc' ? <SortAscendingOutlined /> : <SortAscendingOutlined rotate={180} />}
                onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
              />
            </Space>

            <Space>
              <Segmented
                size="small"
                value={viewMode}
                onChange={(val) => setViewMode(val as 'table' | 'card')}
                options={[
                  { label: '列表', value: 'table', icon: <UnorderedListOutlined /> },
                  { label: '卡片', value: 'card', icon: <AppstoreOutlined /> },
                ]}
              />

              {selectedRowKeys.length > 0 && (
                <Dropdown menu={{ items: batchMenuItems }}>
                  <Button size="small">
                    批量操作 ({selectedRowKeys.length})
                    <MoreOutlined />
                  </Button>
                </Dropdown>
              )}
            </Space>
          </div>
        </Card>
      )}

      {/* 内容区域 */}
      {!selectedProjectId ? (
        <Card>
          <Empty description="请先选择一个项目查看 Epic" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        </Card>
      ) : viewMode === 'table' ? (
        <Table
          rowKey="id"
          dataSource={epics}
          columns={columns}
          pagination={tablePagination}
          loading={isLoading}
          size="middle"
          rowSelection={{
            selectedRowKeys,
            onChange: (keys) => setSelectedRowKeys(keys as string[]),
          }}
          locale={{ emptyText: <Empty description="暂无 Epic，点击上方按钮创建" /> }}
          scroll={{ x: 1100 }}
          onChange={(_pagination, _filters, sorter: any) => {
            if (sorter.field) {
              setSortBy(sorter.field as string);
              setSortOrder(sorter.order === 'ascend' ? 'asc' : 'desc');
            }
          }}
          onRow={(record) => ({
            style: { cursor: 'pointer' },
            onDoubleClick: () => navigate(`/epics/${record.id}`),
          })}
        />
      ) : (
        renderCardView()
      )}

      {/* 创建 Epic Modal */}
      <Modal
        title="创建 Epic"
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
          <Form.Item name="color" label="颜色标识" initialValue="#0891b2">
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

      {/* 编辑 Epic Modal */}
      <Modal
        title="编辑 Epic"
        open={editModalOpen}
        onOk={handleEdit}
        onCancel={() => {
          setEditModalOpen(false);
          setEditingEpic(null);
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
      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={form} style={{ display: 'none' }} />
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)((epics || []) as unknown as Record<string, unknown>[], [])}
        totalCount={(epics || []).length}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default EpicListPage;