import { useState, useMemo, useCallback, type FC } from 'react';
import {
  Card, Table, Button, Tag, Space, Typography, App, Modal, Form, Input,
  Select, Row, Col, Statistic, Popconfirm, Empty, DatePicker, Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, BugOutlined,
  UserOutlined, LinkOutlined, DownloadOutlined,
  AppstoreOutlined, UnorderedListOutlined, SearchOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import EmptyState from '@/components/feedback/EmptyState';
import BatchOperationsBar from '@/components/composite/BatchOperationsBar';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';
import useViewPreference from '@/hooks/useViewPreference';
import DefectDetailPanel from './DefectDetailPanel';
import type { DefectData as DetailDefectData } from './DefectDetailPanel';
import DefectKanbanView from './DefectKanbanView';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { TextArea } = Input;

// ============ 类型 ============

interface DefectData {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  severity: string;
  status: string;
  priority: string;
  stepsToRepro: string | null;
  environment: string | null;
  version: string | null;
  fixedVersion: string | null;
  resolution: string | null;
  dueDate: string | null;
  requirementId: string | null;
  taskId: string | null;
  assignedToId: string | null;
  reportedById: string;
  resolvedAt: string | null;
  createdAt: string;
  deletedAt: string | null;
  reportedBy: { id: string; username: string; avatar: string | null };
  assignedTo: { id: string; username: string; avatar: string | null } | null;
  requirement: { id: string; title: string } | null;
  task: { id: string; title: string; status: string } | null;
}

interface ProjectOption {
  id: string;
  name: string;
}

interface MemberOption {
  id: string;
  username: string;
  avatar: string | null;
}

interface RequirementOption {
  id: string;
  title: string;
}

interface TaskOption {
  id: string;
  title: string;
  status: string;
}

// ============ 常量 ============

const SEVERITY_OPTIONS = [
  { value: 'low', label: '低', color: '#52c41a' },
  { value: 'medium', label: '中', color: '#faad14' },
  { value: 'high', label: '高', color: '#fa8c16' },
  { value: 'critical', label: '严重', color: '#ff4d4f' },
];

const STATUS_OPTIONS = [
  { value: 'new', label: '新建', color: '#0891b2' },
  { value: 'confirmed', label: '已确认', color: '#9333ea' },
  { value: 'fixing', label: '修复中', color: '#fa8c16' },
  { value: 'fixed', label: '已修复', color: '#52c41a' },
  { value: 'verified', label: '已验证', color: '#13c2c2' },
  { value: 'closed', label: '已关闭', color: '#8c8c8c' },
  { value: 'reopened', label: '重新打开', color: '#ff4d4f' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: '低', color: '#8c8c8c' },
  { value: 'medium', label: '中', color: '#0891b2' },
  { value: 'high', label: '高', color: '#fa8c16' },
  { value: 'critical', label: '紧急', color: '#ff4d4f' },
];

const RESOLUTION_OPTIONS = [
  { value: 'fixed', label: '已修复' },
  { value: 'wontfix', label: '不予修复' },
  { value: 'duplicate', label: '重复' },
  { value: 'notabug', label: '非缺陷' },
  { value: 'cannotrepro', label: '无法复现' },
  { value: 'postponed', label: '延期处理' },
];

// 导出映射：统一使用 STATUS_OPTIONS 和 SEVERITY_OPTIONS 中定义的映射
const SEVERITY_EXPORT_MAP: Record<string, string> = Object.fromEntries(
  SEVERITY_OPTIONS.map((o) => [o.value, o.label]),
);

const STATUS_EXPORT_MAP: Record<string, string> = Object.fromEntries(
  STATUS_OPTIONS.map((o) => [o.value, o.label]),
);

const PRIORITY_EXPORT_MAP: Record<string, string> = Object.fromEntries(
  PRIORITY_OPTIONS.map((o) => [o.value, o.label]),
);

const RESOLUTION_EXPORT_MAP: Record<string, string> = Object.fromEntries(
  RESOLUTION_OPTIONS.map((o) => [o.value, o.label]),
);

// ============ 主组件 ============

const DefectPage: FC = () => {
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const [selectedProject, setSelectedProject] = useState<string | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDefect, setEditingDefect] = useState<DefectData | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [form] = Form.useForm();

  // 筛选状态
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [severityFilter, setSeverityFilter] = useState<string[]>([]);
  const [assigneeFilter, setAssigneeFilter] = useState<string | undefined>(undefined);

  // 视图模式
  const [viewMode, setViewMode] = useViewPreference<'list' | 'kanban'>('defect_view_mode', 'list');

  // 详情面板
  const [detailPanelOpen, setDetailPanelOpen] = useState(false);
  const [detailDefect, setDetailDefect] = useState<DefectData | null>(null);
  const [detailIndex, setDetailIndex] = useState(0);

  // 分页
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // ============ 数据查询 ============

  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectOption[]>>('/api/projects', { params: { pageSize: 100 } });
      return extractDataWithDefault(res, [] as ProjectOption[]);
    },
  });

  const { data: defects, isLoading } = useQuery({
    queryKey: ['defects', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return [];
      const res = await api.get<ApiResponse<DefectData[]>>(`/api/projects/${selectedProject}/defects`);
      return extractDataWithDefault(res, [] as DefectData[]);
    },
    enabled: !!selectedProject,
  });

  // 项目成员
  const { data: members } = useQuery({
    queryKey: ['project-members', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return [];
      const res = await api.get<ApiResponse<MemberOption[]>>(`/api/projects/${selectedProject}/members`);
      return extractDataWithDefault(res, [] as MemberOption[]);
    },
    enabled: !!selectedProject,
  });

  // 项目需求
  const { data: requirements } = useQuery({
    queryKey: ['project-requirements', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return [];
      const res = await api.get<ApiResponse<RequirementOption[]>>(`/api/projects/${selectedProject}/requirements`, {
        params: { pageSize: 200 },
      });
      return extractDataWithDefault(res, [] as RequirementOption[]);
    },
    enabled: !!selectedProject,
  });

  // 项目任务
  const { data: tasks } = useQuery({
    queryKey: ['project-tasks-select', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return [];
      const res = await api.get<ApiResponse<TaskOption[]>>(`/api/projects/${selectedProject}/tasks`, {
        params: { pageSize: 200 },
      });
      return extractDataWithDefault(res, [] as TaskOption[]);
    },
    enabled: !!selectedProject,
  });

  // ============ 筛选后的数据 ============

  const filteredDefects = useMemo(() => {
    let result = defects || [];

    if (searchText.trim()) {
      const keyword = searchText.trim().toLowerCase();
      result = result.filter((d) => d.title.toLowerCase().includes(keyword));
    }

    if (statusFilter.length > 0) {
      result = result.filter((d) => statusFilter.includes(d.status));
    }

    if (severityFilter.length > 0) {
      result = result.filter((d) => severityFilter.includes(d.severity));
    }

    if (assigneeFilter) {
      result = result.filter((d) => d.assignedToId === assigneeFilter);
    }

    return result;
  }, [defects, searchText, statusFilter, severityFilter, assigneeFilter]);

  // 分页后的数据
  const paginatedDefects = useMemo(() => {
    if (viewMode === 'kanban') return filteredDefects;
    const start = (currentPage - 1) * pageSize;
    return filteredDefects.slice(start, start + pageSize);
  }, [filteredDefects, currentPage, pageSize, viewMode]);

  // ============ Mutations ============

  const saveMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      if (editingDefect) {
        return api.put(`/api/defects/${editingDefect.id}`, values);
      }
      return api.post(`/api/projects/${selectedProject}/defects`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['defects'] });
      setModalOpen(false);
      setEditingDefect(null);
      form.resetFields();
      toast.success(editingDefect ? '缺陷已更新' : '缺陷已创建');
    },
    onError: () => toast.error('操作失败'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/defects/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['defects'] });
      toast.success('缺陷已删除');
      if (detailDefect?.id === deleteMutation.variables) {
        setDetailPanelOpen(false);
        setDetailDefect(null);
      }
    },
    onError: () => toast.error('删除失败'),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      return api.put(`/api/defects/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['defects'] });
      queryClient.invalidateQueries({ queryKey: ['defect-detail'] });
      toast.success('缺陷已更新');
    },
    onError: () => toast.error('更新失败'),
  });

  const batchUpdateMutation = useMutation({
    mutationFn: async ({ ids, data }: { ids: string[]; data: Record<string, unknown> }) => {
      const res = await api.patch<ApiResponse<{ updatedCount: number }>>('/api/defects/batch-update', { ids, data });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('批量更新成功');
      queryClient.invalidateQueries({ queryKey: ['defects'] });
      setSelectedRowKeys([]);
    },
    onError: () => toast.error('批量更新失败'),
  });

  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await api.delete<ApiResponse<{ deletedCount: number }>>('/api/defects/batch-delete', { data: { ids } });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('批量删除成功');
      queryClient.invalidateQueries({ queryKey: ['defects'] });
      setSelectedRowKeys([]);
    },
    onError: () => toast.error('批量删除失败'),
  });

  // ============ 批量操作 ============

  const handleBatchStatusChange = (status: string) => {
    if (selectedRowKeys.length === 0) return;
    batchUpdateMutation.mutate({ ids: selectedRowKeys as string[], data: { status } });
  };

  const handleBatchSeverityChange = (severity: string) => {
    if (selectedRowKeys.length === 0) return;
    batchUpdateMutation.mutate({ ids: selectedRowKeys as string[], data: { severity } });
  };

  const handleBatchDelete = () => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: '确认批量删除',
      content: `确认删除选中的 ${selectedRowKeys.length} 个缺陷？此操作不可撤销。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => batchDeleteMutation.mutate(selectedRowKeys as string[]),
    });
  };

  // ============ 创建/编辑 ============

  const openCreate = () => {
    setEditingDefect(null);
    form.resetFields();
    form.setFieldsValue({
      severity: 'medium',
      priority: 'medium',
    });
    setModalOpen(true);
  };

  const openEdit = (defect: DefectData) => {
    setEditingDefect(defect);
    form.setFieldsValue({
      title: defect.title,
      description: defect.description,
      severity: defect.severity,
      status: defect.status,
      priority: defect.priority || 'medium',
      stepsToRepro: defect.stepsToRepro,
      environment: defect.environment,
      version: defect.version,
      fixedVersion: defect.fixedVersion,
      resolution: defect.resolution,
      assignedToId: defect.assignedToId,
      requirementId: defect.requirementId,
      taskId: defect.taskId,
      dueDate: defect.dueDate ? dayjs(defect.dueDate) : null,
    });
    setModalOpen(true);
  };

  // ============ 详情面板 ============

  const openDetailPanel = useCallback((defect: DefectData) => {
    setDetailDefect(defect);
    const idx = filteredDefects.findIndex((d) => d.id === defect.id);
    setDetailIndex(idx);
    setDetailPanelOpen(true);
  }, [filteredDefects]);

  const handleDetailUpdate = useCallback((defectId: string, values: Record<string, unknown>) => {
    updateMutation.mutate({ id: defectId, data: values });
  }, [updateMutation]);

  const handleDetailDelete = useCallback((defectId: string) => {
    deleteMutation.mutate(defectId);
  }, [deleteMutation]);

  const handleNavigatePrev = useCallback(() => {
    if (detailIndex > 0) {
      const prevDefect = filteredDefects[detailIndex - 1];
      setDetailDefect(prevDefect);
      setDetailIndex(detailIndex - 1);
    }
  }, [detailIndex, filteredDefects]);

  const handleNavigateNext = useCallback(() => {
    if (detailIndex < filteredDefects.length - 1) {
      const nextDefect = filteredDefects[detailIndex + 1];
      setDetailDefect(nextDefect);
      setDetailIndex(detailIndex + 1);
    }
  }, [detailIndex, filteredDefects]);

  // 看板编辑回调
  const handleKanbanEdit = useCallback((defect: { id: string; title: string; severity: string; status: string; assignedTo: { id: string; username: string; avatar: string | null } | null; createdAt: string; dueDate: string | null }) => {
    const fullDefect = (defects || []).find((d) => d.id === defect.id);
    if (fullDefect) {
      openDetailPanel(fullDefect);
    }
  }, [defects, openDetailPanel]);

  const handleKanbanUpdate = useCallback((defectId: string, data: Record<string, unknown>) => {
    updateMutation.mutate({ id: defectId, data });
  }, [updateMutation]);

  // ============ 统计数据 ============

  const stats = {
    total: (defects || []).length,
    open: (defects || []).filter((d) => !['closed', 'verified'].includes(d.status)).length,
    critical: (defects || []).filter((d) => d.severity === 'critical').length,
    fixed: (defects || []).filter((d) => ['fixed', 'verified', 'closed'].includes(d.status)).length,
  };

  // ============ 导出 ============

  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '缺陷导出',
    columns: [
      { key: 'title', title: '缺陷标题', transform: (val) => String(val || '') },
      { key: 'severity', title: '严重级别', transform: (val) => SEVERITY_EXPORT_MAP[String(val)] || String(val) },
      { key: 'status', title: '状态', transform: (val) => STATUS_EXPORT_MAP[String(val)] || String(val) },
      { key: 'priority', title: '优先级', transform: (val) => PRIORITY_EXPORT_MAP[String(val)] || String(val) },
      { key: 'reportedBy', title: '报告人', transform: (val) => (val as Record<string, unknown>)?.username ? String((val as Record<string, unknown>).username) : '' },
      { key: 'assignedTo', title: '处理人', transform: (val) => (val as Record<string, unknown>)?.username ? String((val as Record<string, unknown>).username) : '未分配' },
      { key: 'requirement', title: '关联需求', transform: (val) => (val as Record<string, unknown>)?.title ? String((val as Record<string, unknown>).title) : '-' },
      { key: 'task', title: '关联任务', transform: (val) => (val as Record<string, unknown>)?.title ? String((val as Record<string, unknown>).title) : '-' },
      { key: 'resolution', title: '解决方式', transform: (val) => val ? (RESOLUTION_EXPORT_MAP[String(val)] || String(val)) : '-' },
      { key: 'version', title: '发现版本', transform: (val) => val ? String(val) : '-' },
      { key: 'fixedVersion', title: '修复版本', transform: (val) => val ? String(val) : '-' },
      { key: 'dueDate', title: '截止日期', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '-' },
      { key: 'description', title: '描述', transform: (val) => String(val || '').replace(/<[^>]*>/g, '').substring(0, 200) },
      { key: 'createdAt', title: '创建时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '' },
      { key: 'updatedAt', title: '更新时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '' },
      { key: 'id', title: '缺陷ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'title', title: '缺陷标题', checked: true, group: '基本信息' },
      { key: 'severity', title: '严重级别', checked: true, group: '基本信息' },
      { key: 'status', title: '状态', checked: true, group: '基本信息' },
      { key: 'priority', title: '优先级', checked: true, group: '基本信息' },
      { key: 'reportedBy', title: '报告人', checked: true, group: '人员' },
      { key: 'assignedTo', title: '处理人', checked: true, group: '人员' },
      { key: 'requirement', title: '关联需求', checked: false, group: '关联' },
      { key: 'task', title: '关联任务', checked: true, group: '关联' },
      { key: 'resolution', title: '解决方式', checked: false, group: '详细信息' },
      { key: 'version', title: '发现版本', checked: false, group: '详细信息' },
      { key: 'fixedVersion', title: '修复版本', checked: false, group: '详细信息' },
      { key: 'dueDate', title: '截止日期', checked: false, group: '时间' },
      { key: 'description', title: '描述', checked: false, group: '详细信息' },
      { key: 'createdAt', title: '创建时间', checked: true, group: '时间' },
      { key: 'updatedAt', title: '更新时间', checked: false, group: '时间' },
      { key: 'id', title: '缺陷ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总缺陷数': data.length,
      '未关闭': data.filter(d => !['closed', 'verified'].includes(String(d.status))).length,
      '已修复': data.filter(d => ['fixed', 'verified', 'closed'].includes(String(d.status))).length,
      '严重': data.filter(d => d.severity === 'critical').length,
    }),
  });

  // ============ 表格列 ============

  const columns: ColumnsType<DefectData> = [
    {
      title: '缺陷标题',
      dataIndex: 'title',
      key: 'title',
      width: 280,
      render: (title: string, record: DefectData) => (
        <Space orientation="vertical" size={2}>
          <a
            onClick={() => openDetailPanel(record)}
            style={{ fontWeight: 500 }}
          >
            {title}
          </a>
          {record.requirement && (
            <Tag color="blue" style={{ fontSize: 11 }}>
              <LinkOutlined /> {record.requirement.title}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: '严重级别',
      dataIndex: 'severity',
      key: 'severity',
      width: 90,
      render: (s: string) => {
        const cfg = SEVERITY_OPTIONS.find((o) => o.value === s);
        return <Tag color={cfg?.color}>{cfg?.label || s}</Tag>;
      },
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (p: string) => {
        const cfg = PRIORITY_OPTIONS.find((o) => o.value === p);
        return cfg ? <Tag color={cfg.color}>{cfg.label}</Tag> : <Text type="secondary">-</Text>;
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (s: string) => {
        const cfg = STATUS_OPTIONS.find((o) => o.value === s);
        return <Tag color={cfg?.color}>{cfg?.label || s}</Tag>;
      },
    },
    {
      title: '报告人',
      dataIndex: 'reportedBy',
      key: 'reportedBy',
      width: 100,
      render: (u: DefectData['reportedBy']) => <Tag>{u.username}</Tag>,
    },
    {
      title: '处理人',
      dataIndex: 'assignedTo',
      key: 'assignedTo',
      width: 100,
      render: (u: DefectData['assignedTo']) =>
        u ? <Tag icon={<UserOutlined />}>{u.username}</Tag> : <Text type="secondary">未分配</Text>,
    },
    {
      title: '关联任务',
      dataIndex: 'task',
      key: 'task',
      width: 140,
      render: (t: DefectData['task']) =>
        t ? <Tag color="purple">{t.title}</Tag> : <Text type="secondary">-</Text>,
    },
    {
      title: '截止日期',
      dataIndex: 'dueDate',
      key: 'dueDate',
      width: 110,
      render: (v: string | null, record: DefectData) => {
        if (!v) return <Text type="secondary">-</Text>;
        const isOverdue = dayjs(v).isBefore(dayjs(), 'day') && !['closed', 'verified'].includes(record.status);
        return <Text type={isOverdue ? 'danger' : 'secondary'}>{dayjs(v).format('YYYY-MM-DD')}</Text>;
      },
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 130,
      render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      render: (_: unknown, record: DefectData) => (
        <Space>
          <Button type="link" size="small" onClick={() => openEdit(record)}>编辑</Button>
          <Popconfirm title="确定删除此缺陷？" onConfirm={() => deleteMutation.mutate(record.id)}>
            <Button type="link" size="small" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // ============ 渲染 ============

  return (
    <div>
      {/* 页面头部 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}>
          <BugOutlined style={{ marginRight: 8, color: '#ff4d4f' }} />
          缺陷管理
        </Title>
        <Space>
          <Select
            showSearch
            placeholder="选择项目"
            style={{ width: 220 }}
            value={selectedProject}
            onChange={(val) => {
              setSelectedProject(val);
              setSearchText('');
              setStatusFilter([]);
              setSeverityFilter([]);
              setAssigneeFilter(undefined);
              setCurrentPage(1);
            }}
            optionFilterProp="label"
            allowClear
            options={(projects || []).map((p: ProjectOption) => ({ value: p.id, label: p.name }))}
          />
          <Button icon={<DownloadOutlined />} onClick={triggerExport}>导出</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate} disabled={!selectedProject}>
            提交缺陷
          </Button>
        </Space>
      </div>

      {/* 统计卡片 */}
      {selectedProject && (
        <Row gutter={16} style={{ marginBottom: 20 }}>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="总缺陷" value={stats.total} prefix={<BugOutlined />} /></Card></Col>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="未关闭" value={stats.open} styles={{ content: { color: '#fa8c16' } }} /></Card></Col>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="严重" value={stats.critical} styles={{ content: { color: '#ff4d4f' } }} /></Card></Col>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="已修复" value={stats.fixed} styles={{ content: { color: '#52c41a' } }} /></Card></Col>
        </Row>
      )}

      {/* 筛选和搜索工具栏 */}
      {selectedProject && (
        <Card size="small" style={{ marginBottom: 16 }}>
          <Space wrap size={8}>
            <Input
              placeholder="搜索缺陷标题..."
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setCurrentPage(1);
              }}
              style={{ width: 220 }}
              allowClear
            />
            <Select
              mode="multiple"
              placeholder="状态筛选"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setCurrentPage(1);
              }}
              style={{ minWidth: 160 }}
              allowClear
              maxTagCount={2}
              options={STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <Select
              mode="multiple"
              placeholder="严重级别筛选"
              value={severityFilter}
              onChange={(val) => {
                setSeverityFilter(val);
                setCurrentPage(1);
              }}
              style={{ minWidth: 160 }}
              allowClear
              maxTagCount={2}
              options={SEVERITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <Select
              placeholder="处理人筛选"
              value={assigneeFilter}
              onChange={(val) => {
                setAssigneeFilter(val);
                setCurrentPage(1);
              }}
              style={{ width: 150 }}
              allowClear
              showSearch
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={(members || []).map((m: MemberOption) => ({ value: m.id, label: m.username }))}
            />
            {(searchText || statusFilter.length > 0 || severityFilter.length > 0 || assigneeFilter) && (
              <Button
                size="small"
                onClick={() => {
                  setSearchText('');
                  setStatusFilter([]);
                  setSeverityFilter([]);
                  setAssigneeFilter(undefined);
                  setCurrentPage(1);
                }}
              >
                清除筛选
              </Button>
            )}

            <div style={{ flex: 1 }} />

            {/* 视图切换 */}
            <Space size={4}>
              <Tooltip title="列表视图">
                <Button
                  type={viewMode === 'list' ? 'primary' : 'default'}
                  icon={<UnorderedListOutlined />}
                  size="small"
                  onClick={() => setViewMode('list')}
                />
              </Tooltip>
              <Tooltip title="看板视图">
                <Button
                  type={viewMode === 'kanban' ? 'primary' : 'default'}
                  icon={<AppstoreOutlined />}
                  size="small"
                  onClick={() => setViewMode('kanban')}
                />
              </Tooltip>
            </Space>
          </Space>
        </Card>
      )}

      {/* 主内容区 */}
      <Card>
        {!selectedProject ? (
          <Empty description="请先选择一个项目以查看缺陷列表" />
        ) : viewMode === 'kanban' ? (
          /* 看板视图 */
          <DefectKanbanView
            defects={filteredDefects.map((d) => ({
              id: d.id,
              title: d.title,
              severity: d.severity,
              status: d.status,
              assignedTo: d.assignedTo,
              createdAt: d.createdAt,
              dueDate: d.dueDate,
            }))}
            onUpdate={handleKanbanUpdate}
            onEdit={handleKanbanEdit}
          />
        ) : (
          /* 列表视图 */
          <>
            <BatchOperationsBar
              selectedCount={selectedRowKeys.length}
              statusOptions={STATUS_OPTIONS}
              showPriority={false}
              showAssignee={false}
              onStatusChange={handleBatchStatusChange}
              onPriorityChange={handleBatchSeverityChange}
              onDelete={handleBatchDelete}
              onClearSelection={() => setSelectedRowKeys([])}
              isDeleting={batchDeleteMutation.isPending}
            />
            <Table<DefectData>
              columns={columns}
              dataSource={paginatedDefects}
              rowKey="id"
              loading={isLoading}
              pagination={{
                current: currentPage,
                pageSize,
                total: filteredDefects.length,
                showSizeChanger: true,
                showQuickJumper: true,
                pageSizeOptions: ['10', '20', '50', '100'],
                showTotal: (total) => `共 ${total} 条`,
                onChange: (page, size) => {
                  setCurrentPage(page);
                  setPageSize(size);
                },
              }}
              rowSelection={{
                selectedRowKeys,
                onChange: (keys) => setSelectedRowKeys(keys),
              }}
              onRow={(record) => ({
                onClick: () => openDetailPanel(record),
                style: { cursor: 'pointer' },
              })}
              locale={{ emptyText: <EmptyState description="暂无缺陷" actionText="报告缺陷" actionIcon={<PlusOutlined />} onAction={openCreate} /> }}
              size="middle"
            />
          </>
        )}
      </Card>

      {/* 创建/编辑 Modal */}
      <Modal
        title={editingDefect ? '编辑缺陷' : '提交缺陷'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditingDefect(null); form.resetFields(); }}
        onOk={() => form.submit()}
        confirmLoading={saveMutation.isPending}
        width={680}
      >
        <Form form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="title" label="缺陷标题" rules={[{ required: true, message: '请输入缺陷标题' }]}>
            <Input placeholder="简述缺陷" />
          </Form.Item>
          <Form.Item name="description" label="详细描述">
            <TextArea rows={3} placeholder="详细描述该缺陷" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="severity" label="严重级别" initialValue="medium">
                <Select options={SEVERITY_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="priority" label="优先级" initialValue="medium">
                <Select options={PRIORITY_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>
          {editingDefect && (
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="status" label="状态">
                  <Select options={STATUS_OPTIONS} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="resolution" label="解决方式">
                  <Select options={RESOLUTION_OPTIONS} placeholder="选择解决方式" allowClear />
                </Form.Item>
              </Col>
            </Row>
          )}
          <Form.Item name="stepsToRepro" label="复现步骤">
            <TextArea rows={2} placeholder="描述如何复现该缺陷" />
          </Form.Item>
          <Form.Item name="environment" label="环境信息">
            <Input placeholder="例如：浏览器版本、操作系统等" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="version" label="发现版本">
                <Input placeholder="例如：v1.0.0" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="fixedVersion" label="修复版本">
                <Input placeholder="例如：v1.0.1" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="assignedToId" label="处理人">
                <Select
                  showSearch
                  placeholder="选择处理人"
                  allowClear
                  filterOption={(input, option) =>
                    (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                  }
                  options={(members || []).map((m: MemberOption) => ({ value: m.id, label: m.username }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="dueDate" label="截止日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="requirementId" label="关联需求">
                <Select
                  showSearch
                  placeholder="选择关联需求"
                  allowClear
                  filterOption={(input, option) =>
                    (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                  }
                  options={(requirements || []).map((r: RequirementOption) => ({ value: r.id, label: r.title }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="taskId" label="关联任务">
                <Select
                  showSearch
                  placeholder="选择关联任务"
                  allowClear
                  filterOption={(input, option) =>
                    (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                  }
                  options={(tasks || []).map((t: TaskOption) => ({ value: t.id, label: t.title }))}
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* 缺陷详情面板 */}
      <DefectDetailPanel
        open={detailPanelOpen}
        defect={detailDefect as DetailDefectData | null}
        projectId={selectedProject}
        members={(members || []) as Array<{ id: string; username: string; avatar: string | null }>}
        requirements={(requirements || []) as Array<{ id: string; title: string }>}
        tasks={(tasks || []) as Array<{ id: string; title: string; status: string }>}
        isUpdating={updateMutation.isPending}
        isDeleting={deleteMutation.isPending}
        onClose={() => {
          setDetailPanelOpen(false);
          setDetailDefect(null);
        }}
        onUpdate={handleDetailUpdate}
        onDelete={handleDetailDelete}
        onNavigatePrev={detailIndex > 0 ? handleNavigatePrev : undefined}
        onNavigateNext={detailIndex < filteredDefects.length - 1 ? handleNavigateNext : undefined}
        hasPrev={detailIndex > 0}
        hasNext={detailIndex < filteredDefects.length - 1}
      />

      {/* 导出配置弹窗 */}
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)((filteredDefects) as unknown as Record<string, unknown>[], [])}
        totalCount={filteredDefects.length}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default DefectPage;
