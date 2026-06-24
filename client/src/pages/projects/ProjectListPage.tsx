import { useState, useEffect, useCallback, useMemo, useRef, memo, type FC, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  Input,
  Button,
  Card,
  Row,
  Col,
  Tag,
  Form,
  DatePicker,
  Typography,
  Space,
  Empty,
  Skeleton,
  Tooltip,
  Select,
  Radio,
  Pagination,
  Popconfirm,
  Segmented,
  Checkbox,
  Dropdown,
  Alert,
  App,
} from 'antd';
import type { InputRef } from 'antd';
import type { MenuProps } from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
  PauseCircleOutlined,
  StopOutlined,
  RocketOutlined,
  StarOutlined,
  StarFilled,
  SortAscendingOutlined,
  DownOutlined,
  ReloadOutlined,
  ClearOutlined,
  HistoryOutlined,
  AppstoreOutlined,
  UnorderedListOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import AnimatedModal from '@/components/common/AnimatedModal';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import AuthGuard from '@/components/auth/AuthGuard';
import { useFormModal } from '@/hooks/useFormModal';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';
import { generateProjectPlanExcel } from './ProjectPlanExport';
import StatsBar from './StatsBar';
import ProjectListItem from './ProjectListItem';
import ProjectCard from './ProjectCard';
import './ProjectListPage.css';

const { Title, Text } = Typography;
const { TextArea } = Input;

interface Member {
  id: string;
  user: { id: string; username: string; avatar?: string };
}

interface Project {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'completed' | 'on_hold' | 'cancelled';
  members: Member[];
  memberCount: number;
  requirementCount: number;
  taskCount: number;
  completedTaskCount: number;
  createdAt: string;
  startDate?: string;
  endDate?: string;
}

interface CreateProjectData {
  name: string;
  description: string;
  startDate?: string;
  endDate?: string;
  templateId?: string;
}

interface TemplateSimple {
  id: string;
  name: string;
  description: string | null;
}

const PAGE_SIZE = 12;

// ── 状态配置（模块级常量，避免重创建） ──
const statusConfig: Record<string, { color: string; label: string; icon: ReactNode; gradient: string }> = {
  active: { color: '#0891b2', label: '进行中', icon: <RocketOutlined />, gradient: 'linear-gradient(135deg, rgba(8, 145, 178, 0.1), rgba(99, 102, 241, 0.06))' },
  completed: { color: '#22c55e', label: '已完成', icon: <CheckCircleOutlined />, gradient: 'linear-gradient(135deg, rgba(34, 197, 94, 0.1), rgba(16, 185, 129, 0.06))' },
  on_hold: { color: '#d97706', label: '已暂停', icon: <PauseCircleOutlined />, gradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1), rgba(234, 179, 8, 0.06))' },
  cancelled: { color: '#ef4444', label: '已取消', icon: <StopOutlined />, gradient: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(249, 115, 22, 0.06))' },
};

const filterTabs = [
  { label: '全部', value: 'all' },
  { label: '进行中', value: 'active' },
  { label: '已完成', value: 'completed' },
  { label: '已暂停', value: 'on_hold' },
  { label: '已取消', value: 'cancelled' },
];

const STATUS_OPTIONS = ['active', 'on_hold', 'completed', 'cancelled'];

// 排序选项
const SORT_OPTIONS: MenuProps['items'] = [
  { key: 'default', label: '默认排序' },
  { type: 'divider' },
  { key: 'name_asc', label: '名称 A-Z' },
  { key: 'name_desc', label: '名称 Z-A' },
  { key: 'date_desc', label: '最近更新' },
  { key: 'date_asc', label: '最早更新' },
  { key: 'progress_desc', label: '进度高→低' },
  { key: 'progress_asc', label: '进度低→高' },
];

// 收藏 localStorage 工具
const FAVORITES_KEY = 'pm_favorite_projects';

const getFavorites = (): Set<string> => {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch { return new Set(); }
};

const saveFavorites = (ids: Set<string>) => {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify([...ids]));
};

// 最近访问 localStorage 工具
const RECENT_KEY = 'pm_recent_projects';
const MAX_RECENT = 5;

interface RecentProject { id: string; name: string; visitedAt: number; }

const getRecentProjects = (): RecentProject[] => {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
};

const addRecentProject = (project: { id: string; name: string }) => {
  const recent = getRecentProjects().filter((r) => r.id !== project.id);
  recent.unshift({ ...project, visitedAt: Date.now() });
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, MAX_RECENT)));
};

// ── 进度百分比（纯函数，提取到模块级） ──
const getProgressPercent = (project: Project): number => {
  if (project.taskCount === 0) return 0;
  return Math.round((project.completedTaskCount / project.taskCount) * 100);
};

// ── 骨架屏卡片（memo 避免重渲染） ──
const SkeletonCard: FC = memo(() => (
  <Card className="skeleton-card" aria-label="加载中">
    <Skeleton active paragraph={{ rows: 1 }} title={{ width: '60%' }} />
    <Skeleton active paragraph={{ rows: 2 }} title={false} />
    <div className="skeleton-card__avatars">
      <Skeleton.Avatar active size="small" />
      <Skeleton.Avatar active size="small" />
      <Skeleton.Avatar active size="small" />
    </div>
  </Card>
));

SkeletonCard.displayName = 'SkeletonCard';

// ── 主页组件 ──
const ProjectListPage: FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [form] = Form.useForm<CreateProjectData>();
  const [createMode, setCreateMode] = useState<'blank' | 'template'>('blank');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const searchInputRef = useRef<InputRef>(null);
  const [sortBy, setSortBy] = useState<string>('default');
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => getFavorites());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [recentProjects, setRecentProjects] = useState<RecentProject[]>(() => getRecentProjects());
  const [showKeyboardHints, setShowKeyboardHints] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // 搜索防抖
  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(searchText); setCurrentPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  // 状态筛选切换
  useEffect(() => { setCurrentPage(1); }, [statusFilter]);

  // ── 全局键盘快捷键 ──
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ctrl+K / Cmd+K → 聚焦搜索
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      // Ctrl+N → 创建项目
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        form.resetFields();
        form.setFieldsValue({ startDate: dayjs() });
        setCreateModalOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [createModalOpen, form]);

  // 获取项目列表（带缓存 + 平滑翻页）
  const { data, isLoading, isFetching, isPlaceholderData, dataUpdatedAt } = useQuery({
    queryKey: ['projects', debouncedSearch, currentPage, statusFilter],
    queryFn: async () => {
      const params: Record<string, unknown> = { page: currentPage, pageSize: PAGE_SIZE };
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter !== 'all') params.status = statusFilter;
      const response = await api.get<ApiResponse<Project[]>>('/api/projects', { params });
      return response.data;
    },
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    placeholderData: keepPreviousData,
  });

  const hasLoaded = dataUpdatedAt > 0;

  // 获取模板列表
  const { data: templates } = useQuery({
    queryKey: ['templates-create'],
    queryFn: async () => {
      const response = await api.get<ApiResponse<TemplateSimple[]>>('/api/project-templates');
      return response.data.data || [];
    },
    enabled: createModalOpen && createMode === 'template',
  });

  // 翻页时预取相邻页
  useEffect(() => {
    const pagination = data?.pagination;
    if (!pagination || isPlaceholderData) return;
    // 预取下一页
    if (currentPage < pagination.totalPages) {
      const nextParams: Record<string, unknown> = { page: currentPage + 1, pageSize: PAGE_SIZE };
      if (debouncedSearch) nextParams.search = debouncedSearch;
      if (statusFilter !== 'all') nextParams.status = statusFilter;
      queryClient.prefetchQuery({
        queryKey: ['projects', debouncedSearch, currentPage + 1, statusFilter],
        queryFn: async () => {
          const response = await api.get<ApiResponse<Project[]>>('/api/projects', { params: nextParams });
          return response.data;
        },
      });
    }
  }, [currentPage, data, isPlaceholderData, debouncedSearch, statusFilter, queryClient]);

  // 创建项目
  const createMutation = useMutation({
    mutationFn: async (values: CreateProjectData) => {
      const payload: Record<string, unknown> = {
        name: values.name,
        description: values.description,
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
      };
      if (createMode === 'template' && selectedTemplateId) payload.templateId = selectedTemplateId;
      const response = await api.post<ApiResponse<Project>>('/api/projects', payload);
      return response.data.data;
    },
    onSuccess: () => {
      toast.success('项目创建成功');
      setCreateModalOpen(false);
      form.resetFields();
      setCreateMode('blank');
      setSelectedTemplateId(null);
      setCurrentPage(1);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: () => toast.error('项目创建失败'),
  });

  // 删除项目（乐观更新）
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => { await api.delete(`/api/projects/${id}`); },
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ['projects'] });
      const previousData = queryClient.getQueryData(['projects', debouncedSearch, currentPage, statusFilter]);
      queryClient.setQueryData(['projects', debouncedSearch, currentPage, statusFilter], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          data: (old.data || []).filter((p: Project) => p.id !== id),
          pagination: old.pagination ? { ...old.pagination, total: old.pagination.total - 1 } : old.pagination,
        };
      });
      return { previousData };
    },
    onError: (_err, id, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(['projects', debouncedSearch, currentPage, statusFilter], context.previousData);
      }
      toast.error('删除失败', {
        description: '请检查网络后重试',
        action: { label: '重试', onClick: () => deleteMutation.mutate(id) },
        duration: 8000,
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  // 更新状态
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await api.put(`/api/projects/${id}`, { status });
    },
    onSuccess: () => { toast.success('项目状态已更新'); queryClient.invalidateQueries({ queryKey: ['projects'] }); },
    onError: () => toast.error('状态更新失败'),
  });

  // 克隆项目
  const cloneMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<ApiResponse<Project>>(`/api/projects/${id}/clone`);
      return response.data.data;
    },
    onSuccess: (data) => {
      toast.success('项目克隆成功');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (data) navigate(`/projects/${data.id}`);
    },
    onError: () => toast.error('克隆项目失败', {
      description: '请检查网络后重试',
      action: { label: '重试', onClick: () => cloneMutation.mutate(cloneMutation.variables as string) },
      duration: 8000,
    }),
  });

  // 批量删除
  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.delete(`/api/projects/${id}`)));
    },
    onSuccess: (_data, ids) => {
      toast.success(`已删除 ${ids.length} 个项目`);
      setSelectedIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: () => toast.error('批量删除失败'),
  });

  // 批量状态变更
  const batchStatusMutation = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: string }) => {
      await Promise.all(ids.map((id) => api.put(`/api/projects/${id}`, { status })));
    },
    onSuccess: (_data, { status }) => {
      const label = statusConfig[status]?.label || status;
      toast.success(`已将选中项目标记为"${label}"`);
      setSelectedIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: () => toast.error('批量操作失败'),
  });

  // useCallback 优化回调
  const handleCreate = useCallback(async () => {
    try {
      const values = await form.validateFields();
      createMutation.mutate({
        name: values.name,
        description: values.description,
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
      });
    } catch { /* 表单校验失败 */ }
  }, [form, createMutation]);

  // 弹窗关闭（重置所有状态）
  const handleCreateClose = useCallback(() => {
    setCreateModalOpen(false);
    form.resetFields();
    setCreateMode('blank');
    setSelectedTemplateId(null);
  }, [form]);

  // 通用弹窗 Hook（快捷键 + 脏检测 + 关闭确认）
  const { handleValuesChange, handleCancel, shortcutHint } = useFormModal({
    modal,
    form,
    open: createModalOpen,
    onSubmit: handleCreate,
    onClose: handleCreateClose,
    enableDirtyCheck: createMode === 'blank', // 模板模式下不需要脏检测
  });

  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '项目导出',
    columns: [
      { key: 'name', title: '项目名称', transform: (val) => String(val || '') },
      { key: 'status', title: '状态', transform: (val) => {
        const map: Record<string, string> = { active: '进行中', completed: '已完成', on_hold: '已暂停', cancelled: '已取消' };
        return map[String(val)] || String(val);
      }},
      { key: 'startDate', title: '开始日期', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '-' },
      { key: 'endDate', title: '结束日期', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '-' },
      { key: 'progress', title: '进度(%)', transform: (val) => String(val ?? 0) },
      { key: 'memberCount', title: '成员数', transform: (val) => String(val ?? 0) },
      { key: 'requirementCount', title: '需求数', transform: (val) => String(val ?? 0) },
      { key: 'taskCount', title: '任务数', transform: (val) => String(val ?? 0) },
      { key: 'description', title: '描述', transform: (val) => String(val || '').replace(/<[^>]*>/g, '').substring(0, 200) },
      { key: 'createdAt', title: '创建时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '' },
      { key: 'id', title: '项目ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'name', title: '项目名称', checked: true, group: '基本信息' },
      { key: 'status', title: '状态', checked: true, group: '基本信息' },
      { key: 'startDate', title: '开始日期', checked: true, group: '时间' },
      { key: 'endDate', title: '结束日期', checked: true, group: '时间' },
      { key: 'progress', title: '进度(%)', checked: true, group: '统计' },
      { key: 'memberCount', title: '成员数', checked: true, group: '统计' },
      { key: 'requirementCount', title: '需求数', checked: false, group: '统计' },
      { key: 'taskCount', title: '任务数', checked: false, group: '统计' },
      { key: 'description', title: '描述', checked: false, group: '详细信息' },
      { key: 'createdAt', title: '创建时间', checked: false, group: '时间' },
      { key: 'id', title: '项目ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总项目数': data.length,
      '进行中': data.filter(d => d.status === 'active').length,
      '已完成': data.filter(d => d.status === 'completed').length,
    }),
  });

  const projects = data?.data || [];
  const pagination = data?.pagination;

  // 排序 + 收藏过滤
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sortedProjects = useMemo(() => {
    let list = [...projects];
    // 收藏筛选
    if (showFavoritesOnly) {
      list = list.filter((p) => favoriteIds.has(p.id));
    }
    // 排序
    switch (sortBy) {
      case 'name_asc': list.sort((a, b) => a.name.localeCompare(b.name)); break;
      case 'name_desc': list.sort((a, b) => b.name.localeCompare(a.name)); break;
      case 'date_desc': list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()); break;
      case 'date_asc': list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()); break;
      case 'progress_desc': list.sort((a, b) => getProgressPercent(b) - getProgressPercent(a)); break;
      case 'progress_asc': list.sort((a, b) => getProgressPercent(a) - getProgressPercent(b)); break;
      default: break; // 默认按后端排序（updatedAt desc）
    }
    return list;
  }, [projects, sortBy, showFavoritesOnly, favoriteIds]);

  const allSelected = sortedProjects.length > 0 && sortedProjects.every((p) => selectedIds.has(p.id));
  const someSelected = selectedIds.size > 0;

  const handleDelete = useCallback((id: string) => deleteMutation.mutate(id), [deleteMutation]);
  const handleStatusChange = useCallback((id: string, status: string) => updateStatusMutation.mutate({ id, status }), [updateStatusMutation]);
  const handleNavigate = useCallback((id: string) => {
    const project = projects.find((p) => p.id === id);
    if (project) {
      addRecentProject({ id, name: project.name });
      setRecentProjects(getRecentProjects());
    }
    navigate(`/projects/${id}`);
  }, [navigate, projects]);
  const handleClone = useCallback((id: string) => cloneMutation.mutate(id), [cloneMutation]);

  const handleToggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      saveFavorites(next);
      return next;
    });
  }, []);

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  }, []);

  const handleSelectAll = useCallback((checked: boolean) => {
    if (checked) setSelectedIds(new Set(sortedProjects.map((p) => p.id)));
    else setSelectedIds(new Set());
  }, [sortedProjects]);

  // 固定回调引用
  const handleSelectAllRef = useRef(handleSelectAll);
  handleSelectAllRef.current = handleSelectAll;

  // 屏幕阅读器提示
  const ariaStatus = useMemo(() => {
    if (data?.pagination) return `共 ${data.pagination.total} 个项目`;
    return '';
  }, [data]);

  return (
    <div className="project-list-page">
      {/* 顶部操作栏 */}
      <div
        role="banner"
        className="project-list-page__banner"
      >
        <Title level={3} className="project-list-page__title">项目管理</Title>
        <Space wrap>
          <Input
            ref={searchInputRef}
            placeholder="搜索项目..."
            prefix={<SearchOutlined />}
            suffix={
              isFetching ? <ReloadOutlined spin className="project-list-page__search-suffix-fetching" /> :
              searchText ? <Text type="secondary" className="project-list-page__search-suffix-hint">Ctrl+K</Text> : null
            }
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 220 }}
            allowClear
            aria-label="搜索项目，快捷键 Ctrl+K"
            role="searchbox"
          />
          <Dropdown
            menu={{
              items: SORT_OPTIONS,
              selectedKeys: [sortBy],
              onClick: ({ key }) => setSortBy(key),
            }}
            trigger={['click']}
          >
            <Button icon={<SortAscendingOutlined />} aria-label="排序方式">
              排序
            </Button>
          </Dropdown>
          <Button
            type={showFavoritesOnly ? 'primary' : 'default'}
            icon={showFavoritesOnly ? <StarFilled /> : <StarOutlined />}
            onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
            aria-label={showFavoritesOnly ? '显示全部项目' : '只看收藏'}
          >
            收藏
          </Button>
          {(debouncedSearch || statusFilter !== 'all' || showFavoritesOnly) && (
            <Tooltip title="清除所有筛选条件">
              <Button
                icon={<ClearOutlined />}
                onClick={() => {
                  setSearchText(''); setDebouncedSearch('');
                  setStatusFilter('all'); setShowFavoritesOnly(false);
                  setSortBy('default');
                }}
                aria-label="清除所有筛选"
              >
                清除
              </Button>
            </Tooltip>
          )}
          <Tooltip title="键盘快捷键 (Ctrl+K 搜索, Ctrl+N 创建)">
            <Button
              type="text"
              icon={<SearchOutlined />}
              onClick={() => setShowKeyboardHints(!showKeyboardHints)}
              className="project-list-page__shortcut-btn"
              aria-label="快捷键提示"
            />
          </Tooltip>
          <Segmented
            size="small"
            value={viewMode}
            onChange={(v) => setViewMode(v as 'grid' | 'list')}
            options={[
              { value: 'grid', icon: <AppstoreOutlined /> },
              { value: 'list', icon: <UnorderedListOutlined /> },
            ]}
          />
          <Dropdown
            menu={{
              items: [
                {
                  key: 'standard',
                  label: '标准导出（Excel/CSV/JSON）',
                  icon: <DownloadOutlined />,
                  onClick: triggerExport,
                },
                {
                  key: 'plan-template',
                  label: '项目推进管制计划表',
                  icon: <DownloadOutlined />,
                  onClick: async () => {
                    if (!projects || projects.length === 0) {
                      toast.warning('暂无项目数据');
                      return;
                    }
                    try {
                      // 获取所有项目的关键任务
                      const keyTasks: any[] = [];
                      for (const p of projects as any[]) {
                        const response = await api.get(`/api/projects/${p.id}/tasks`);
                        const tasks = response.data?.data || [];
                        tasks.filter((t: any) => t.isKeyTask).forEach((t: any) => {
                          keyTasks.push({
                            ...t,
                            projectName: p.name,
                          });
                        });
                      }

                      if (keyTasks.length === 0) {
                        toast.warning('暂无关键任务，请在任务中标记为关键任务');
                        return;
                      }

                      generateProjectPlanExcel({
                        projectName: (projects[0] as any)?.name || '',
                        rows: keyTasks.map((t) => ({
                          projectName: t.projectName || '',
                          description: t.title || '',
                          goal: t.taskGoal || '',
                          assignee: t.assignees?.[0]?.user?.username || '',
                          helper: Array.isArray(t.helpers) ? t.helpers.join(', ') : '',
                          startDate: t.startDate ? dayjs(t.startDate).format('YYYY-MM-DD') : '',
                          endDate: t.endDate ? dayjs(t.endDate).format('YYYY-MM-DD') : '',
                          // 实施方案：优先使用关联方案名称，其次手动填写内容
                          implementationPlan: (t.scheme?.title || t.implementationPlan || ''),
                          acceptanceStandard: t.acceptanceStandard || '',
                          acceptanceDate: t.acceptanceDate ? dayjs(t.acceptanceDate).format('YYYY-MM-DD') : '',
                          acceptanceLeader: t.acceptanceLeader?.username || '',
                          acceptanceParticipant: Array.isArray(t.acceptanceParticipantIds) ? t.acceptanceParticipantIds.join(', ') : '',
                          remark: t.taskRemark || '',
                        })),
                      });
                      toast.success('项目推进管制计划表导出成功');
                    } catch (_error) {
                      toast.error('导出失败，请重试');
                    }
                  },
                },
              ],
            }}
          >
            <Button icon={<DownloadOutlined />}>导出 <DownOutlined /></Button>
          </Dropdown>
          <AuthGuard module="PROJECT_MANAGEMENT" action="create">
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                form.resetFields();
                form.setFieldsValue({ startDate: dayjs() });
                setCreateModalOpen(true);
              }}
              aria-label="创建项目"
            >
              创建项目
            </Button>
          </AuthGuard>
        </Space>
      </div>

      {/* 键盘快捷键提示 */}
      {showKeyboardHints && (
        <Alert
          type="info"
          showIcon={false}
          closable
          onClose={() => setShowKeyboardHints(false)}
          className="project-list-page__keyboard-alert"
          title={
            <Space size={16} wrap>
              <Text keyboard>Ctrl+K</Text><Text type="secondary">搜索项目</Text>
              <Text keyboard>Ctrl+N</Text><Text type="secondary">创建项目</Text>
              <Text keyboard>Esc</Text><Text type="secondary">关闭弹窗（未保存时确认）</Text>
              <Text keyboard>← →</Text><Text type="secondary">翻页</Text>
            </Space>
          }
        />
      )}

      {/* 无障碍通知 */}
      <div role="status" aria-live="polite" className="sr-only project-list-page__sr-only">
        {ariaStatus}
      </div>

      {/* 状态筛选 */}
      <div className="project-list-page__filter">
        <Segmented
          options={filterTabs.map((t) => ({
            label: (
              <span className="project-list-page__filter-tab">
                {t.value === 'all' ? null : statusConfig[t.value]?.icon}{' '}{t.label}
              </span>
            ),
            value: t.value,
          }))}
          value={statusFilter}
          onChange={(val) => setStatusFilter(val as string)}
          aria-label="按状态筛选项目"
        />
      </div>

      {/* 统计摘要栏 */}
      {projects.length > 0 && (
        <StatsBar projects={projects} />
      )}

      {/* 最近访问 */}
      {recentProjects.length > 0 && !debouncedSearch && statusFilter === 'all' && !showFavoritesOnly && (
        <div className="project-list-page__recent">
          <Space size={8} wrap>
            <HistoryOutlined className="project-list-page__recent-icon" />
            <Text type="secondary" className="project-list-page__recent-label">最近访问：</Text>
            {recentProjects.map((r) => (
              <Tooltip key={r.id} title={dayjs(r.visitedAt).format('MM-DD HH:mm')}>
                <Tag
                  style={{ cursor: 'pointer' }}
                  onClick={() => navigate(`/projects/${r.id}`)}
                  color="default"
                >
                  {r.name}
                </Tag>
              </Tooltip>
            ))}
          </Space>
        </div>
      )}

      {/* 批量操作栏 */}
      {someSelected && (
        <Alert
          type="info"
          showIcon
          className="project-list-page__batch-bar"
          title={
            <div className="project-list-page__batch-content">
              <span>
                已选择 <strong>{selectedIds.size}</strong> 个项目
                <Checkbox
                  checked={allSelected}
                  onChange={(e) => handleSelectAllRef.current(e.target.checked)}
                  style={{ marginLeft: 12 }}
                >
                  全选当前页
                </Checkbox>
              </span>
              <Space>
                <Popconfirm
                  title="批量更改状态"
                  description={
                    <Space orientation="vertical" style={{ marginTop: 8 }}>
                      {STATUS_OPTIONS.map((s) => (
                        <Button
                          key={s} size="small" type="text" block style={{ textAlign: 'left' }}
                          onClick={() => batchStatusMutation.mutate({ ids: [...selectedIds], status: s })}
                        >
                          {statusConfig[s]?.icon} {statusConfig[s]?.label}
                        </Button>
                      ))}
                    </Space>
                  }
                  icon={null}
                  okButtonProps={{ style: { display: 'none' } }}
                  cancelButtonProps={{ style: { display: 'none' } }}
                >
                  <Button size="small">批量改状态</Button>
                </Popconfirm>
                <Popconfirm
                  title={`确认删除 ${selectedIds.size} 个项目？`}
                  description="删除后数据将进入回收站"
                  onConfirm={() => batchDeleteMutation.mutate([...selectedIds])}
                  okText="删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                >
                  <Button size="small" danger icon={<DeleteOutlined />}>
                    批量删除
                  </Button>
                </Popconfirm>
                <Button size="small" onClick={() => setSelectedIds(new Set())}>取消选择</Button>
              </Space>
            </div>
          }
        />
      )}

      {/* 骨架屏 / 空 / 卡片/列表 */}
      {isLoading && !hasLoaded ? (
        <PageSkeleton statCards={4} table />
      ) : sortedProjects.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <div>
              <Text type="secondary">
                {debouncedSearch || statusFilter !== 'all' || showFavoritesOnly
                  ? '没有匹配的项目，试试调整筛选条件'
                  : '还没有项目，点击上方按钮创建第一个'}
              </Text>
            </div>
          }
        >
          {!debouncedSearch && statusFilter === 'all' && !showFavoritesOnly && (
            <AuthGuard module="PROJECT_MANAGEMENT" action="create">
              <Button type="primary" icon={<PlusOutlined />} onClick={() => {
                form.resetFields();
                form.setFieldsValue({ startDate: dayjs() });
                setCreateModalOpen(true);
              }} aria-label="创建第一个项目">
                创建项目
              </Button>
            </AuthGuard>
          )}
        </Empty>
      ) : (
        <div className="project-list-page__content">
          {/* 后台刷新遮罩 */}
          {isFetching && !isLoading && (
            <div className="project-list-page__refresh-indicator">
              <Tag color="processing" className="project-list-page__refresh-tag">
                <ReloadOutlined spin style={{ marginRight: 4 }} />刷新中
              </Tag>
            </div>
          )}
          {viewMode === 'grid' ? (
            <Row gutter={[16, 16]} role="list" aria-label="项目列表">
              {sortedProjects.map((project) => (
                <Col xs={24} sm={12} lg={8} key={project.id} role="listitem">
                  <ProjectCard
                    project={project}
                    onClick={() => handleNavigate(project.id)}
                    onDelete={handleDelete}
                    onStatusChange={handleStatusChange}
                    onClone={handleClone}
                    onToggleFavorite={handleToggleFavorite}
                    isFavorite={favoriteIds.has(project.id)}
                    isSelected={selectedIds.has(project.id)}
                    onSelect={handleSelect}
                  />
                </Col>
              ))}
            </Row>
          ) : (
            <div role="list" aria-label="项目列表">
              {sortedProjects.map((project) => (
                <ProjectListItem
                  key={project.id}
                  project={project}
                  onClick={() => handleNavigate(project.id)}
                  onDelete={handleDelete}
                  onStatusChange={handleStatusChange}
                  onClone={handleClone}
                  onToggleFavorite={handleToggleFavorite}
                  isFavorite={favoriteIds.has(project.id)}
                  isSelected={selectedIds.has(project.id)}
                  onSelect={handleSelect}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 分页 */}
      {pagination && pagination.total > PAGE_SIZE && (
        <div className="project-list-page__pagination">
          <Pagination
            current={currentPage}
            pageSize={PAGE_SIZE}
            total={pagination.total}
            onChange={(page) => setCurrentPage(page)}
            showTotal={(total) => `共 ${total} 个项目`}
            showSizeChanger={false}
            aria-label="项目列表分页"
          />
        </div>
      )}

      {/* 创建项目 Modal */}
      <AnimatedModal
        title="创建项目"
        open={createModalOpen}
        onOk={handleCreate}
        onCancel={handleCancel}
        confirmLoading={createMutation.isPending}
        destroyOnHidden
        okText="创建"
        cancelText="取消"
        aria-label="创建项目对话框"
        mask={{ closable: false }}
        keyboard
      >
        <Form form={form} layout="vertical" className="project-list-page__create-form" onValuesChange={handleValuesChange}>
          <Form.Item label="创建方式">
            <Radio.Group value={createMode} onChange={(e) => setCreateMode(e.target.value)} className="project-list-page__create-mode">
              <Radio.Button value="blank">空白项目</Radio.Button>
              <Radio.Button value="template">从模板创建</Radio.Button>
            </Radio.Group>
          </Form.Item>

          {createMode === 'template' && (
            <Form.Item label="选择模板">
              <Select
                placeholder="选择一个项目模板"
                value={selectedTemplateId}
                onChange={setSelectedTemplateId}
                options={(templates || []).map((t: any) => ({
                  value: t.id,
                  label: (
                    <span>
                      {t.config?.type === 'standard_plan' && (
                        <Tag color="blue" style={{ marginRight: 6 }}>标准</Tag>
                      )}
                      {t.name}
                    </span>
                  ),
                }))}
                notFoundContent="暂无可用模板"
              />
              {selectedTemplateId && (templates || []).find((t: any) => t.id === selectedTemplateId)?.config?.type === 'standard_plan' && (
                <div className="project-list-page__template-hint">
                  选择标准模板后，项目表单将自动填充模板字段
                </div>
              )}
            </Form.Item>
          )}

          <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
            <Input placeholder="请输入项目名称" autoFocus aria-label="项目名称" />
          </Form.Item>

          <Form.Item name="description" label="项目描述" rules={[{ required: true, message: '请输入项目描述' }]}>
            <TextArea rows={3} placeholder="请输入项目描述" aria-label="项目描述" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="startDate" label="开始日期">
                <DatePicker style={{ width: '100%' }} placeholder="开始日期" aria-label="项目开始日期" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="endDate" label="结束日期">
                <DatePicker style={{ width: '100%' }} placeholder="结束日期" aria-label="项目结束日期" />
              </Form.Item>
            </Col>
          </Row>

          {shortcutHint && (
            <div className="project-list-page__shortcut-hint">
              <Text type="secondary">
                {shortcutHint}
              </Text>
            </div>
          )}
        </Form>
      </AnimatedModal>

      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)((projects || []) as unknown as Record<string, unknown>[], [])}
        totalCount={(projects || []).length}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default ProjectListPage;
