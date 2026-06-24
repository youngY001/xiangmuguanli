import React, { useState, useCallback, useEffect, useRef, useMemo, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import HighlightText from '@/components/ui/HighlightText';
import {
  Input,
  Button,
  Select,
  Table,
  Tag,
  Badge,
  Card,
  App,
  Form,
  Drawer,
  Segmented,
  Typography,
  Space,
  Empty,
  Dropdown,
  Tooltip,
  Skeleton,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { MenuProps } from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  HolderOutlined,
  EyeOutlined,
  CheckOutlined,
  SendOutlined,
  RollbackOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import {
  DndContext,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import AnimatedModal from '@/components/common/AnimatedModal';
import { useFormModal } from '@/hooks/useFormModal';
import useAuthStore from '@/stores/authStore';
import { SCHEME_STATUS_CONFIG, SCHEME_PRIORITY_CONFIG } from '@/constants/status';

const { Title, Text, Paragraph } = Typography;

type SchemeStatus = 'draft' | 'submitted' | 'reviewing' | 'approved' | 'revision_needed';
type SchemePriority = 'low' | 'medium' | 'high' | 'critical';

interface Scheme {
  id: string;
  title: string;
  content?: string;
  contentHtml?: string;
  status: SchemeStatus;
  priority: SchemePriority;
  category?: string;
  tags: string[];
  projectId: string;
  projectName?: string;
  createdBy?: { id: string; username: string; avatar?: string };
  updatedBy?: { id: string; username: string; avatar?: string };
  reviewer?: { id: string; username: string; avatar?: string };
  reviewNote?: string;
  submittedAt?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface Project {
  id: string;
  name: string;
}

const CATEGORY_CONFIG: Record<string, { label: string; color: string }> = {
  general: { label: '通用方案', color: '#0891b2' },
  technical: { label: '技术方案', color: '#9333ea' },
  business: { label: '业务方案', color: '#13c2c2' },
  architecture: { label: '架构方案', color: '#eb2f96' },
  security: { label: '安全方案', color: '#fa541c' },
};

const KANBAN_COLUMNS: SchemeStatus[] = [
  'draft',
  'submitted',
  'reviewing',
  'approved',
  'revision_needed',
];

const KANBAN_BG_COLORS: Record<SchemeStatus, string> = {
  draft: '#f5f5f5',
  submitted: 'var(--color-bg-orange)',
  reviewing: 'var(--color-bg-blue)',
  approved: 'var(--color-bg-green)',
  revision_needed: 'var(--color-bg-red)',
};

const KANBAN_BORDER_COLORS: Record<SchemeStatus, string> = {
  draft: '#d9d9d9',
  submitted: '#ffd591',
  reviewing: '#91caff',
  approved: '#b7eb8f',
  revision_needed: '#ffa39e',
};

interface SortableCardProps {
  scheme: Scheme;
  searchText?: string;
  onClick: (scheme: Scheme) => void;
  onEdit?: (scheme: Scheme) => void;
  onDelete?: (scheme: Scheme) => void;
  onSubmit?: (scheme: Scheme) => void;
  canReview?: boolean;
}

const SortableCard: FC<SortableCardProps> = React.memo(({ scheme, searchText, onClick, onEdit, onDelete, onSubmit, canReview: _canReview }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: scheme.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const contextMenuItems: MenuProps['items'] = [
    {
      key: 'view',
      label: '查看详情',
      icon: <EyeOutlined />,
      onClick: () => onClick(scheme),
    },
    {
      key: 'edit',
      label: '编辑',
      icon: <EditOutlined />,
      onClick: () => onEdit?.(scheme),
    },
    { type: 'divider' },
    ...(scheme.status === 'draft'
      ? [{
          key: 'submit',
          label: '提交审查',
          icon: <SendOutlined />,
          onClick: () => onSubmit?.(scheme),
        }]
      : []),
    { type: 'divider' },
    {
      key: 'delete',
      label: '删除',
      icon: <DeleteOutlined />,
      danger: true,
      onClick: () => onDelete?.(scheme),
    },
  ];

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <Dropdown menu={{ items: contextMenuItems }} trigger={['contextMenu']}>
        <Card
          size="small"
          hoverable
          style={{
            marginBottom: 8,
            cursor: 'pointer',
            borderRadius: 6,
            border: '1px solid #f0f0f0',
            boxShadow: isDragging
              ? '0 4px 12px rgba(0,0,0,0.15)'
              : '0 1px 3px rgba(0,0,0,0.06)',
            transition: 'box-shadow 0.2s',
          }}
          styles={{ body: { padding: '10px 12px' } }}
          onClick={() => onClick(scheme)}
          onDoubleClick={() => onEdit?.(scheme)}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <div {...listeners} style={{ cursor: 'grab', color: '#bfbfbf', marginTop: 2 }}>
              <HolderOutlined />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Text
                strong
                ellipsis={{ tooltip: scheme.title }}
                style={{ fontSize: 13, display: 'block', marginBottom: 8 }}
              >
                <HighlightText text={scheme.title} highlight={searchText || ''} />
              </Text>
              <Space size={4} wrap style={{ marginBottom: 6 }}>
                <Tag
                  color={SCHEME_PRIORITY_CONFIG[scheme.priority]?.color || '#8c8c8c'}
                  style={{ fontSize: 11, lineHeight: '18px', margin: 0, padding: '0 6px' }}
                >
                  {SCHEME_PRIORITY_CONFIG[scheme.priority]?.label || scheme.priority}
                </Tag>
                {scheme.category && CATEGORY_CONFIG[scheme.category] && (
                  <Tag
                    color={CATEGORY_CONFIG[scheme.category].color}
                    style={{ fontSize: 11, lineHeight: '18px', margin: 0, padding: '0 6px' }}
                  >
                    {CATEGORY_CONFIG[scheme.category].label}
                  </Tag>
                )}
              </Space>
              {scheme.tags && scheme.tags.length > 0 && (
                <div style={{ marginBottom: 6 }}>
                  <Space size={2} wrap>
                    {scheme.tags.slice(0, 3).map((tag) => (
                      <Tag key={tag} color="cyan" style={{ fontSize: 11, lineHeight: '18px', margin: '1px 0' }}>
                        {tag}
                      </Tag>
                    ))}
                    {scheme.tags.length > 3 && (
                      <Text type="secondary" style={{ fontSize: 11 }}>+{scheme.tags.length - 3}</Text>
                    )}
                  </Space>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Space size={4}>
                  <div
                    style={{
                      width: 3,
                      height: 14,
                      borderRadius: 2,
                      backgroundColor: SCHEME_PRIORITY_CONFIG[scheme.priority]?.color || '#8c8c8c',
                    }}
                  />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {scheme.createdBy?.username || '未知'}
                  </Text>
                </Space>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {dayjs(scheme.updatedAt).format('MM-DD HH:mm')}
                </Text>
              </div>
              {scheme.status === 'reviewing' && scheme.reviewer && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 6 }}>
                  <Badge status="processing" />
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {scheme.reviewer.username} 审查中
                  </Text>
                </div>
              )}
            </div>
          </div>
        </Card>
      </Dropdown>
    </div>
  );
});
SortableCard.displayName = 'SortableCard';

interface SchemeListPageProps {
  projectId?: string;
  embedded?: boolean;
}

const SchemeListPage: FC<SchemeListPageProps> = ({
  projectId: propProjectId,
  embedded = false,
}) => {
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(null);
  const currentUser = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromReqId = searchParams.get('fromReq');
  const fromReqTitle = searchParams.get('reqTitle');
  const fromReqProjectId = searchParams.get('projectId');

  const getSavedPref = <T,>(key: string, fallback: T): T => {
    try {
      const raw = localStorage.getItem(`scheme_pref_${key}`);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  };

  const [searchInputValue, setSearchInputValue] = useState('');
  const [searchText, setSearchText] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(propProjectId);

  const effectiveProjectId = propProjectId ?? selectedProjectId;

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>(
    getSavedPref<'kanban' | 'list'>('viewMode', 'kanban'),
  );
  const [collapsedColumns, setCollapsedColumns] = useState<Set<SchemeStatus>>(
    () => new Set(getSavedPref<string[]>('collapsedColumns', []) as SchemeStatus[]),
  );
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [drawerScheme, setDrawerScheme] = useState<Scheme | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(getSavedPref<number>('pageSize', 20));
  const [total, setTotal] = useState(0);

  const [sortField, setSortField] = useState<string>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'ascend' | 'descend'>('descend');

  const debouncedSearch = (value: string) => {
    setSearchInputValue(value);
    if (searchTimer.current) { clearTimeout(searchTimer.current); }
    searchTimer.current = setTimeout(() => {
      setSearchText(value);
      setPage(1);
    }, 300);
  };

  useEffect(() => {
    return () => { if (searchTimer.current) { clearTimeout(searchTimer.current); } };
  }, []);

  useEffect(() => {
    if (fromReqId && fromReqTitle) {
      if (fromReqProjectId && !effectiveProjectId) {
        setSelectedProjectId(fromReqProjectId);
      }
      createForm.setFieldsValue({ title: `方案：${decodeURIComponent(fromReqTitle)}` });
      setCreateModalOpen(true);
    }
  }, [fromReqId, fromReqTitle, fromReqProjectId]);

  const [filterStatus, setFilterStatus] = useState<SchemeStatus | undefined>();
  const [filterPriority, setFilterPriority] = useState<SchemePriority | undefined>();

  const [editingScheme, setEditingScheme] = useState<Scheme | null>(null);

  const persistPref = (key: string, value: unknown) => {
    try {
      localStorage.setItem(`scheme_pref_${key}`, JSON.stringify(value));
    } catch { /* ignore */ }
  };

  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const saveEditRef = useRef<() => void>(() => {});

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && isInput) {
        e.preventDefault();
        if (createModalOpen) {
          createForm.submit();
          return;
        }
        if (editingScheme) {
          saveEditRef.current();
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'n' && !isInput) {
        e.preventDefault();
        if (!effectiveProjectId) {
          toast.warning('请先选择项目');
          return;
        }
        setCreateModalOpen(true);
        setTimeout(() => createForm.focusField?.('title'), 100);
        return;
      }

      if (e.key === 'Escape' && !isInput) {
        if (createModalOpen) { setCreateModalOpen(false); createForm.resetFields(); return; }
        if (drawerScheme) { setDrawerScheme(null); setEditingScheme(null); editForm.resetFields(); return; }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [effectiveProjectId, createModalOpen, drawerScheme, editingScheme, createForm, editForm]);

  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data.data;
    },
    enabled: !embedded,
  });

  const { data: schemes = [], isLoading, isError, refetch } = useQuery({
    queryKey: [
      'schemes',
      effectiveProjectId,
      searchText,
      filterStatus,
      filterPriority,
      viewMode === 'list' ? page : 1,
      viewMode === 'list' ? pageSize : 1000,
      viewMode === 'list' ? `${sortField}_${sortOrder}` : '',
    ],
    queryFn: async () => {
      if (!effectiveProjectId) return [];
      const params: Record<string, string | undefined | number> = {
        search: searchText || undefined,
        status: filterStatus,
        priority: filterPriority,
        page: viewMode === 'list' ? page : 1,
        pageSize: viewMode === 'list' ? pageSize : 1000,
      };
      if (viewMode === 'list') {
        params.sortField = sortField;
        params.sortOrder = sortOrder === 'ascend' ? 'asc' : 'desc';
      }
      const res = await api.get<ApiResponse<{ items: Scheme[]; total: number; page: number; pageSize: number; totalPages: number }>>(
        `/api/projects/${effectiveProjectId}/schemes`,
        { params },
      );
      const result = res.data.data;
      if (viewMode === 'list' && result?.total !== undefined) {
        setTotal(result.total);
      }
      return result?.items || [];
    },
    enabled: !!effectiveProjectId,
  });

  const { data: schemeDetail, isLoading: _detailLoading } = useQuery({
    queryKey: ['scheme-detail', drawerScheme?.id],
    queryFn: async () => {
      if (!drawerScheme) return null;
      const res = await api.get<ApiResponse<Scheme>>(`/api/schemes/${drawerScheme.id}`);
      return res.data.data;
    },
    enabled: !!drawerScheme,
  });

  const canReview = currentUser?.role === 'admin' || currentUser?.role === 'project_manager';

  const createMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const pid = effectiveProjectId || fromReqProjectId;
      const res = await api.post<ApiResponse<Scheme>>(
        `/api/projects/${pid}/schemes`,
        values,
      );
      return res.data.data;
    },
    onSuccess: async (data) => {
      toast.success('方案创建成功');
      setCreateModalOpen(false);
      createForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['schemes'] });
      if (fromReqId && data?.id) {
        try {
          await api.post(`/api/schemes/${data.id}/associations`, {
            entityType: 'requirement',
            entityId: fromReqId,
            note: `从需求「${fromReqTitle || ''}」创建`,
          });
          queryClient.invalidateQueries({ queryKey: ['requirement-schemes'] });
        } catch {
          // 关联失败不影响主流程
        }
        navigate(`/schemes/${data.id}?fromReq=${fromReqId}`);
        return;
      }
    },
    onError: (err: Error) => {
      toast.error(err?.message || '方案创建失败');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const res = await api.put<ApiResponse<Scheme>>(`/api/schemes/${id}`, data);
      return res.data.data;
    },
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: ['schemes'] });
      const prev = queryClient.getQueriesData<Scheme[]>({ queryKey: ['schemes'] });
      queryClient.setQueriesData<Scheme[]>(
        { queryKey: ['schemes'] },
        (old) => old?.map((s) => (s.id === id ? { ...s, ...data } as Scheme : s)),
      );
      return { prev };
    },
    onSuccess: (data) => {
      toast.success('方案更新成功');
      setEditingScheme(null);
      if (drawerScheme?.id === data.id) {
        setDrawerScheme({ ...drawerScheme, ...data });
      }
      queryClient.invalidateQueries({ queryKey: ['schemes'] });
      queryClient.invalidateQueries({ queryKey: ['scheme-detail'] });
    },
    onError: (err: Error, _vars, context) => {
      if (context?.prev) {
        for (const [key, data] of context.prev) {
          if (data) { queryClient.setQueryData(key, data); }
        }
      }
      toast.error(err?.message || '方案更新失败');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/schemes/${id}`);
    },
    onSuccess: () => {
      setDrawerScheme(null);
      setEditingScheme(null);
      queryClient.invalidateQueries({ queryKey: ['schemes'] });
      toast.success('方案已删除');
    },
    onError: (err: Error) => {
      toast.error(err?.message || '方案删除失败');
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post<ApiResponse<Scheme>>(`/api/schemes/${id}/submit`);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('方案已提交审查');
      queryClient.invalidateQueries({ queryKey: ['schemes'] });
      queryClient.invalidateQueries({ queryKey: ['scheme-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '提交审查失败');
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post<ApiResponse<Scheme>>(`/api/schemes/${id}/approve`);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('方案已通过');
      queryClient.invalidateQueries({ queryKey: ['schemes'] });
      queryClient.invalidateQueries({ queryKey: ['scheme-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '审批操作失败');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const res = await api.post<ApiResponse<Scheme>>(`/api/schemes/${id}/reject`, { reason });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('方案已驳回');
      queryClient.invalidateQueries({ queryKey: ['schemes'] });
      queryClient.invalidateQueries({ queryKey: ['scheme-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '驳回操作失败');
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post<ApiResponse<Scheme>>(`/api/schemes/${id}/withdraw`);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('方案已撤回');
      queryClient.invalidateQueries({ queryKey: ['schemes'] });
      queryClient.invalidateQueries({ queryKey: ['scheme-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '撤回操作失败');
    },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const activeId = String(active.id);
      const overId = String(over.id);

      const draggedScheme = schemes.find((s: Scheme) => s.id === activeId);
      const targetScheme = schemes.find((s: Scheme) => s.id === overId);

      if (!draggedScheme || !targetScheme) return;

      if (draggedScheme.status !== targetScheme.status) {
        updateMutation.mutate({
          id: draggedScheme.id,
          data: { status: targetScheme.status },
        });
        return;
      }
    },
    [schemes, updateMutation],
  );

  const handleCreate = async () => {
    try {
      const values = await createForm.validateFields();
      createMutation.mutate(values);
    } catch {
      // validation failed
    }
  };

  const handleCreateClose = () => {
    setCreateModalOpen(false);
    createForm.resetFields();
  };

  const { handleValuesChange: handleCreateValuesChange, handleCancel: handleCreateCancel, shortcutHint: createShortcutHint } = useFormModal({
    modal,
    form: createForm,
    open: createModalOpen,
    isEdit: false,
    onSubmit: handleCreate,
    onClose: handleCreateClose,
  });

  const handleSaveEdit = async () => {
    if (!editingScheme) return;
    try {
      const values = await editForm.validateFields();
      updateMutation.mutate({ id: editingScheme.id, data: values });
    } catch {
      // validation failed
    }
  };
  saveEditRef.current = handleSaveEdit;

  const handleStartEdit = (scheme: Scheme) => {
    setEditingScheme(scheme);
    editForm.setFieldsValue({
      title: scheme.title,
      content: scheme.content,
      priority: scheme.priority,
      category: scheme.category || 'general',
      tags: scheme.tags || [],
    });
  };

  const handleCancelEdit = () => {
    setEditingScheme(null);
    editForm.resetFields();
  };

  const handleClearFilters = useCallback(() => {
    setFilterStatus(undefined);
    setFilterPriority(undefined);
    setSearchInputValue('');
    setSearchText('');
    setPage(1);
  }, []);

  const handleKanbanClick = useCallback((scheme: Scheme) => {
    setEditingScheme(null);
    setDrawerScheme(scheme);
  }, []);

  const handleKanbanEdit = useCallback((scheme: Scheme) => {
    setEditingScheme(scheme);
    setDrawerScheme(scheme);
  }, []);

  const handleKanbanDelete = useCallback((scheme: Scheme) => {
    modal.confirm({
      title: '确认删除',
      content: `确定删除方案"${scheme.title}"吗？此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => deleteMutation.mutate(scheme.id),
    });
  }, [deleteMutation]);

  const handleKanbanSubmit = useCallback((scheme: Scheme) => {
    submitMutation.mutate(scheme.id);
  }, [submitMutation]);

  const toggleColumnCollapse = useCallback((status: SchemeStatus) => {
    setCollapsedColumns((prev) => {
      const next = new Set(prev);
      if (next.has(status)) {
        next.delete(status);
      } else {
        next.add(status);
      }
      persistPref('collapsedColumns', [...next]);
      return next;
    });
  }, []);

  const hasActiveFilters = filterStatus || filterPriority || searchText;

  const stats = useMemo(() => ({
    total: total || schemes.length,
    draft: schemes.filter((s: Scheme) => s.status === 'draft').length,
    submitted: schemes.filter((s: Scheme) => s.status === 'submitted').length,
    reviewing: schemes.filter((s: Scheme) => s.status === 'reviewing').length,
    approved: schemes.filter((s: Scheme) => s.status === 'approved').length,
    revisionNeeded: schemes.filter((s: Scheme) => s.status === 'revision_needed').length,
  }), [total, schemes]);

  const rowSelection = useMemo(() => ({
    selectedRowKeys,
    onChange: (keys: React.Key[]) => setSelectedRowKeys(keys),
  }), [selectedRowKeys]);

  const columns: ColumnsType<Scheme> = useMemo(() => [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      sorter: true,
      sortOrder: sortField === 'title' ? sortOrder : null,
      showSorterTooltip: { title: '按标题排序' },
      render: (text: string, record: Scheme) => (
        <a onClick={() => navigate(`/schemes/${record.id}`)}>
          <HighlightText text={text} highlight={searchText} />
        </a>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      sorter: true,
      sortOrder: sortField === 'status' ? sortOrder : null,
      filters: Object.entries(SCHEME_STATUS_CONFIG).map(([key, val]) => ({
        text: val.label,
        value: key,
      })),
      render: (s: SchemeStatus) => (
        <Space size={6}>
          <Badge color={SCHEME_STATUS_CONFIG[s]?.color || '#8c8c8c'} />
          <span>{SCHEME_STATUS_CONFIG[s]?.label || s}</span>
        </Space>
      ),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      sorter: true,
      sortOrder: sortField === 'priority' ? sortOrder : null,
      filters: Object.entries(SCHEME_PRIORITY_CONFIG).map(([key, val]) => ({
        text: val.label,
        value: key,
      })),
      render: (p: SchemePriority) => (
        <Tag color={SCHEME_PRIORITY_CONFIG[p]?.color || '#8c8c8c'} style={{ margin: 0 }}>
          {SCHEME_PRIORITY_CONFIG[p]?.label || p}
        </Tag>
      ),
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      width: 100,
      render: (c: string | undefined) =>
        c && CATEGORY_CONFIG[c] ? (
          <Tag color={CATEGORY_CONFIG[c].color}>{CATEGORY_CONFIG[c].label}</Tag>
        ) : <Text type="secondary">-</Text>,
    },
    {
      title: '创建人',
      key: 'createdBy',
      width: 100,
      render: (_: unknown, record: Scheme) =>
        record.createdBy?.username || '未知',
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 130,
      sorter: (a, b) => dayjs(a.updatedAt).unix() - dayjs(b.updatedAt).unix(),
      render: (d: string) => (
        <Tooltip title={dayjs(d).format('YYYY-MM-DD HH:mm:ss')}>
          <span>{dayjs(d).format('MM-DD HH:mm')}</span>
        </Tooltip>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      fixed: 'right',
      render: (_: unknown, record: Scheme) => (
        <Space size="small">
          <Tooltip title="查看详情">
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/schemes/${record.id}`);
              }}
            />
          </Tooltip>
          {(record.status === 'draft' || record.status === 'revision_needed') && (
            <Tooltip title="编辑">
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  setDrawerScheme(record);
                  handleStartEdit(record);
                }}
              />
            </Tooltip>
          )}
          <Tooltip title="删除">
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                modal.confirm({
                  title: '确认删除',
                  content: `确认删除方案 "${record.title}"？`,
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () => deleteMutation.mutate(record.id),
                });
              }}
            />
          </Tooltip>
        </Space>
      ),
    },
  ], [sortField, sortOrder, searchText, deleteMutation, navigate]);

  if (embedded && !propProjectId) {
    return <Empty description="请选择一个项目" />;
  }

  return (
    <div>
      {!embedded && (
        <>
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
              方案管理
            </Title>
            <Space>
              <Select
                placeholder="选择项目"
                style={{ width: 200 }}
                value={selectedProjectId}
                onChange={(val) => {
                  setSelectedProjectId(val);
                  setSelectedRowKeys([]);
                  setFilterStatus(undefined);
                  setFilterPriority(undefined);
                }}
                options={(projects || []).map((p) => ({ label: p.name, value: p.id }))}
                allowClear
              />
              <Input
                placeholder="搜索方案标题..."
                prefix={<SearchOutlined />}
                value={searchInputValue}
                onChange={(e) => debouncedSearch(e.target.value)}
                style={{ width: 240 }}
                allowClear
                onClear={() => { setSearchInputValue(''); setSearchText(''); setPage(1); }}
              />
              <Select
                placeholder="状态筛选"
                allowClear
                style={{ width: 130 }}
                value={filterStatus}
                onChange={(val) => { setFilterStatus(val); setPage(1); }}
                options={Object.entries(SCHEME_STATUS_CONFIG).map(([k, v]) => ({
                  label: v.label,
                  value: k,
                }))}
              />
              <Select
                placeholder="优先级筛选"
                allowClear
                style={{ width: 130 }}
                value={filterPriority}
                onChange={(val) => { setFilterPriority(val); setPage(1); }}
                options={Object.entries(SCHEME_PRIORITY_CONFIG).map(([k, v]) => ({
                  label: v.label,
                  value: k,
                }))}
              />
              <Segmented
                options={[
                  { label: '看板', value: 'kanban' },
                  { label: '列表', value: 'list' },
                ]}
                value={viewMode}
                onChange={(val) => {
                  setViewMode(val as 'kanban' | 'list');
                  persistPref('viewMode', val);
                  setSelectedRowKeys([]);
                }}
              />
              <Tooltip title="刷新">
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => queryClient.invalidateQueries({ queryKey: ['schemes'] })}
                />
              </Tooltip>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                disabled={!effectiveProjectId}
                onClick={() => {
                  if (!effectiveProjectId) {
                    toast.warning('请先选择项目');
                    return;
                  }
                  setCreateModalOpen(true);
                }}
              >
                创建方案
              </Button>
            </Space>
          </div>
        </>
      )}

      {effectiveProjectId && schemes.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: 12,
            marginBottom: 16,
            flexWrap: 'wrap',
          }}
        >
          {[
            { label: '总计', count: viewMode === 'list' ? stats.total : schemes.length, color: '#0891b2', status: undefined as SchemeStatus | undefined },
            { label: '草稿', count: stats.draft, color: '#8c8c8c', status: 'draft' as SchemeStatus },
            { label: '已提交', count: stats.submitted, color: '#fa8c16', status: 'submitted' as SchemeStatus },
            { label: '审查中', count: stats.reviewing, color: '#0891b2', status: 'reviewing' as SchemeStatus },
            { label: '已通过', count: stats.approved, color: '#52c41a', status: 'approved' as SchemeStatus },
            { label: '需修改', count: stats.revisionNeeded, color: '#ff4d4f', status: 'revision_needed' as SchemeStatus },
          ].map((item) => (
            <Card
              key={item.label}
              size="small"
              hoverable
              style={{
                flex: '1 1 0',
                minWidth: 100,
                borderRadius: 8,
                borderColor: item.color,
                borderLeft: `3px solid ${item.color}`,
                background: filterStatus === item.status && item.status ? 'var(--color-bg-blue-light)' : 'var(--color-bg-blue-light)',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              styles={{ body: { padding: '8px 14px' } }}
              onClick={() => {
                if (item.status === filterStatus) {
                  setFilterStatus(undefined);
                } else if (item.status) {
                  setFilterStatus(item.status);
                } else {
                  handleClearFilters();
                }
                setPage(1);
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>{item.label}</Text>
                <Text strong style={{ fontSize: 22, color: item.color }}>{item.count}</Text>
              </div>
            </Card>
          ))}
        </div>
      )}

      {!effectiveProjectId && !embedded ? (
          <Empty description="请选择一个项目查看方案" />
        ) : isError ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0' }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <div>
                  <Text strong style={{ fontSize: 15, display: 'block', marginBottom: 4 }}>数据加载失败</Text>
                  <Text type="secondary" style={{ fontSize: 13 }}>请检查网络连接后重试</Text>
                </div>
              }
            >
              <Button type="primary" icon={<ReloadOutlined />} onClick={() => refetch()}>
                重新加载
              </Button>
            </Empty>
          </div>
        ) : schemes.length === 0 && !isLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0' }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <div>
                  <Text strong style={{ fontSize: 15, display: 'block', marginBottom: 4 }}>
                    {hasActiveFilters ? '没有匹配的方案' : '暂无方案'}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    {hasActiveFilters
                      ? '尝试调整筛选条件或搜索关键词'
                      : '创建第一个方案，开始管理您的项目'}
                  </Text>
                </div>
              }
            >
              {hasActiveFilters ? (
                <Button onClick={handleClearFilters}>
                  清除筛选
                </Button>
              ) : (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => setCreateModalOpen(true)}
                  size="large"
                >
                  创建方案
                </Button>
              )}
            </Empty>
          </div>
        ) : isLoading && viewMode === 'kanban' ? (
          <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8 }}>
            {KANBAN_COLUMNS.map((status) => (
              <div
                key={status}
                style={{
                  flex: '1 1 0',
                  minWidth: 260,
                  background: KANBAN_BG_COLORS[status],
                  borderRadius: 10,
                  padding: '14px 12px',
                  border: `1px solid ${KANBAN_BORDER_COLORS[status]}`,
                }}
              >
                <div style={{ marginBottom: 14, paddingBottom: 10, borderBottom: `2px solid ${KANBAN_BORDER_COLORS[status]}` }}>
                  <Skeleton.Input active size="small" style={{ width: 80 }} />
                </div>
                {[1, 2, 3].map((i) => (
                  <Card key={`skeleton-card-${i}`} size="small" style={{ marginBottom: 8, borderRadius: 6 }}>
                    <Skeleton active paragraph={{ rows: 1 }} title={{ width: '70%' }} />
                  </Card>
                ))}
              </div>
            ))}
          </div>
        ) : isLoading && viewMode === 'list' ? (
          <Table
            rowKey="key"
            dataSource={Array.from({ length: pageSize }, (_, i) => ({ key: i }))}
            columns={columns.map((col) => ({
              ...col,
              render: () => <Skeleton.Input active size="small" style={{ width: col.width ? (col.width as number) * 0.7 : 120 }} />,
            })) as unknown as ColumnsType<{ key: number }>}
            pagination={false}
            size="middle"
            scroll={{ x: 900 }}
          />
        ) : viewMode === 'list' ? (
          <>
            {selectedRowKeys.length > 0 && (
              <Card
                size="small"
                style={{
                  marginBottom: 12,
                  background: 'var(--color-bg-blue)',
                  borderColor: '#91caff',
                  borderRadius: 6,
                }}
              >
                <Space size="middle">
                  <Text strong style={{ color: '#0891b2' }}>
                    已选择 {selectedRowKeys.length} 项
                  </Text>
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => {
                      modal.confirm({
                        title: '确认批量删除',
                        content: `确认删除选中的 ${selectedRowKeys.length} 个方案？此操作不可撤销。`,
                        okText: '确认删除',
                        okType: 'danger',
                        cancelText: '取消',
                        onOk: async () => {
                          await Promise.all(
                            selectedRowKeys.map((id) => deleteMutation.mutateAsync(String(id))),
                          );
                          toast.success('批量删除成功');
                          setSelectedRowKeys([]);
                        },
                      });
                    }}
                  >
                    批量删除
                  </Button>
                  <Button onClick={() => setSelectedRowKeys([])}>
                    取消选择
                  </Button>
                </Space>
              </Card>
            )}
            <Table
              rowKey="id"
              dataSource={schemes}
              columns={columns}
              rowSelection={rowSelection}
              pagination={{
                current: page,
                pageSize: pageSize,
                total: total,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50', '100'],
                showTotal: (t) => `共 ${t} 条方案`,
                onChange: (p, ps) => {
                  setPage(p);
                  setPageSize(ps);
                  persistPref('pageSize', ps);
                  setSelectedRowKeys([]);
                },
              }}
              onChange={(_pagination, _filters, sorter) => {
                const s = sorter as { field?: string; order?: 'ascend' | 'descend' | null };
                if (s.order) {
                  setSortField(s.field || 'updatedAt');
                  setSortOrder(s.order);
                } else {
                  setSortField('updatedAt');
                  setSortOrder('descend');
                }
                setSelectedRowKeys([]);
              }}
              scroll={{ x: 900 }}
              size="middle"
            />
          </>
        ) : (
          <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8 }}>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCorners}
              onDragEnd={handleDragEnd}
            >
              {KANBAN_COLUMNS.map((status) => {
                const columnSchemes = schemes.filter(
                  (s: Scheme) => s.status === status,
                );
                const isCollapsed = collapsedColumns.has(status);
                return (
                  <div
                    key={status}
                    style={{
                      flex: isCollapsed ? '0 0 auto' : '1 1 0',
                      minWidth: isCollapsed ? 140 : 260,
                      maxWidth: isCollapsed ? 140 : undefined,
                      background: KANBAN_BG_COLORS[status],
                      borderRadius: 10,
                      padding: '14px 12px',
                      border: `1px solid ${KANBAN_BORDER_COLORS[status]}`,
                      transition: 'all 0.3s ease',
                      alignSelf: 'flex-start',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: isCollapsed ? 0 : 14,
                        paddingBottom: isCollapsed ? 0 : 10,
                        borderBottom: isCollapsed ? 'none' : `2px solid ${KANBAN_BORDER_COLORS[status]}`,
                      }}
                    >
                      <Space size={4}>
                        <Tooltip title={isCollapsed ? '展开' : '折叠'}>
                          <Button
                            type="text"
                            size="small"
                            style={{ color: '#8c8c8c', minWidth: 20, height: 20, padding: 0, fontSize: 10 }}
                            onClick={() => toggleColumnCollapse(status)}
                          >
                            {isCollapsed ? '▸' : '▾'}
                          </Button>
                        </Tooltip>
                        <Badge color={SCHEME_STATUS_CONFIG[status]?.color || '#8c8c8c'} />
                        <Text strong style={{ fontSize: 14 }}>
                          {isCollapsed ? (SCHEME_STATUS_CONFIG[status]?.label || status).slice(0, 2) : (SCHEME_STATUS_CONFIG[status]?.label || status)}
                        </Text>
                      </Space>
                      {!isCollapsed && (
                        <Space size={4}>
                          <Tag
                            style={{
                              borderRadius: 10,
                              background: '#fff',
                              border: `1px solid ${KANBAN_BORDER_COLORS[status]}`,
                            }}
                          >
                            {columnSchemes.length}
                          </Tag>
                        </Space>
                      )}
                    </div>
                    {!isCollapsed && (
                    <SortableContext
                      items={columnSchemes.map((s: Scheme) => s.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div style={{ minHeight: 60 }}>
                        {columnSchemes.map((scheme: Scheme) => (
                          <SortableCard
                            key={scheme.id}
                            scheme={scheme}
                            searchText={searchText}
                            onClick={handleKanbanClick}
                            onEdit={handleKanbanEdit}
                            onDelete={handleKanbanDelete}
                            onSubmit={handleKanbanSubmit}
                            canReview={canReview}
                          />
                        ))}
                        {columnSchemes.length === 0 && (
                          <div
                            style={{
                              color: '#bfbfbf',
                              textAlign: 'center',
                              padding: '20px 12px',
                              fontSize: 13,
                              border: '2px dashed #e8e8e8',
                              borderRadius: 8,
                              background: '#fff',
                            }}
                          >
                            拖拽方案卡片到此列
                          </div>
                        )}
                      </div>
                    </SortableContext>
                    )}
                  </div>
                );
              })}
            </DndContext>
          </div>
        )}

      <AnimatedModal
        title="创建方案"
        open={createModalOpen}
        onOk={handleCreate}
        onCancel={handleCreateCancel}
        confirmLoading={createMutation.isPending}
        destroyOnHidden
        okText="创建"
        cancelText="取消"
      >
        <div style={{ margin: '-8px 0', textAlign: 'right' }}>
          {createShortcutHint && (
            <Text type="secondary" style={{ fontSize: 12 }}>{createShortcutHint}</Text>
          )}
        </div>
        <Form form={createForm} layout="vertical" style={{ marginTop: 16 }} onValuesChange={handleCreateValuesChange}>
          <Form.Item
            name="title"
            label="方案标题"
            rules={[{ required: true, message: '请输入方案标题' }, { min: 2, message: '标题至少2个字符' }]}
          >
            <Input placeholder="请输入方案标题" maxLength={200} showCount />
          </Form.Item>
          <Form.Item
            name="content"
            label="方案描述"
          >
            <Input.TextArea rows={4} placeholder="请输入方案描述" maxLength={5000} showCount />
          </Form.Item>
          <Form.Item
            name="priority"
            label="优先级"
            initialValue="medium"
            rules={[{ required: true, message: '请选择优先级' }]}
          >
            <Select
              options={Object.entries(SCHEME_PRIORITY_CONFIG).map(([key, val]) => ({
                label: (
                  <Space size={6}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: val.color }} />
                    <span>{val.label}</span>
                  </Space>
                ),
                value: key,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="category"
            label="分类"
            initialValue="general"
          >
            <Select
              options={Object.entries(CATEGORY_CONFIG).map(([key, val]) => ({
                label: (
                  <Space size={6}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: val.color }} />
                    <span>{val.label}</span>
                  </Space>
                ),
                value: key,
              }))}
            />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Select
              mode="tags"
              placeholder="输入标签后回车添加"
              style={{ width: '100%' }}
              tokenSeparators={[',']}
            />
          </Form.Item>
          <div style={{ textAlign: 'right', marginTop: 4 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              <kbd className="bg-subtle" style={{ border: '1px solid #d9d9d9', borderRadius: 3, padding: '0 4px' }}>Ctrl+Enter</kbd> 快捷保存
            </Text>
          </div>
        </Form>
      </AnimatedModal>

      <Drawer
        title={
          editingScheme ? (
            <Space>
              <EditOutlined />
              <span>编辑方案</span>
            </Space>
          ) : (
            '方案详情'
          )
        }
        open={!!drawerScheme}
        onClose={() => {
          setDrawerScheme(null);
          setEditingScheme(null);
          editForm.resetFields();
        }}
        size="large"
        extra={
          drawerScheme &&
          (editingScheme ? (
            <Space>
              <Button onClick={handleCancelEdit}>
                取消
              </Button>
              <Button
                type="primary"
                onClick={handleSaveEdit}
                loading={updateMutation.isPending}
              >
                保存
              </Button>
            </Space>
          ) : (
            <Space>
              {drawerScheme.status === 'draft' && (
                <Button
                  icon={<SendOutlined />}
                  onClick={() => submitMutation.mutate(drawerScheme.id)}
                  loading={submitMutation.isPending}
                >
                  提交审查
                </Button>
              )}
              {canReview && (drawerScheme.status === 'submitted' || drawerScheme.status === 'reviewing') && (
                <>
                  <Button
                    type="primary"
                    icon={<CheckOutlined />}
                    onClick={() => approveMutation.mutate(drawerScheme.id)}
                    loading={approveMutation.isPending}
                  >
                    通过
                  </Button>
                  <Button
                    danger
                    onClick={() => {
                      let rejectReason = '';
                      modal.confirm({
                        title: '驳回方案',
                        content: (
                          <div>
                            <p>确认驳回方案：<strong>{drawerScheme.title}</strong></p>
                            <Input.TextArea
                              rows={3}
                              placeholder="请输入驳回原因"
                              onChange={(e) => { rejectReason = e.target.value; }}
                            />
                          </div>
                        ),
                        okText: '确认驳回',
                        okType: 'danger',
                        cancelText: '取消',
                        onOk: () => rejectMutation.mutate({ id: drawerScheme.id, reason: rejectReason }),
                      });
                    }}
                  >
                    驳回
                  </Button>
                </>
              )}
              {(drawerScheme.status === 'submitted' || drawerScheme.status === 'reviewing') &&
                drawerScheme.createdBy?.id === currentUser?.id && (
                <Button
                  icon={<RollbackOutlined />}
                  onClick={() => withdrawMutation.mutate(drawerScheme.id)}
                  loading={withdrawMutation.isPending}
                >
                  撤回
                </Button>
              )}
              {(drawerScheme.status === 'draft' || drawerScheme.status === 'revision_needed') && (
                <Button
                  icon={<EditOutlined />}
                  onClick={() => handleStartEdit(drawerScheme)}
                >
                  编辑
                </Button>
              )}
              <Button
                danger
                icon={<DeleteOutlined />}
                onClick={() => {
                  modal.confirm({
                    title: '确认删除',
                    content: `确认删除方案 "${drawerScheme.title}"？此操作不可撤销。`,
                    onOk: () => deleteMutation.mutate(drawerScheme.id),
                  });
                }}
                loading={deleteMutation.isPending}
              >
                删除
              </Button>
            </Space>
          ))
        }
      >
        {drawerScheme && (
          editingScheme ? (
            <Form form={editForm} layout="vertical" style={{ marginTop: 8 }}>
              <Form.Item
                name="title"
                label="方案标题"
                rules={[{ required: true, message: '请输入方案标题' }, { min: 2, message: '标题至少2个字符' }]}
              >
                <Input placeholder="请输入方案标题" maxLength={200} showCount />
              </Form.Item>
              <Form.Item
                name="content"
                label="方案描述"
              >
                <Input.TextArea rows={6} placeholder="请输入方案描述" maxLength={5000} showCount />
              </Form.Item>
              <Form.Item
                name="priority"
                label="优先级"
                rules={[{ required: true, message: '请选择优先级' }]}
              >
                <Select
                  options={Object.entries(SCHEME_PRIORITY_CONFIG).map(([key, val]) => ({
                    label: val.label,
                    value: key,
                  }))}
                />
              </Form.Item>
              <Form.Item
                name="category"
                label="分类"
              >
                <Select
                  options={Object.entries(CATEGORY_CONFIG).map(([key, val]) => ({
                    label: val.label,
                    value: key,
                  }))}
                />
              </Form.Item>
              <Form.Item name="tags" label="标签">
                <Select
                  mode="tags"
                  placeholder="输入标签后回车添加"
                  style={{ width: '100%' }}
                  tokenSeparators={[',']}
                />
              </Form.Item>
              <div style={{ textAlign: 'right', marginTop: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <kbd className="bg-subtle" style={{ border: '1px solid #d9d9d9', borderRadius: 3, padding: '0 4px' }}>Ctrl+Enter</kbd> 快捷保存
                </Text>
              </div>
            </Form>
          ) : (
          <div>
            <Title
              level={4}
              style={{ marginBottom: 16, cursor: 'pointer' }}
              onClick={() => navigate(`/schemes/${drawerScheme.id}`)}
            >
              {drawerScheme.title}
            </Title>

            <div style={{ marginBottom: 20, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <Tag color={SCHEME_STATUS_CONFIG[drawerScheme.status as SchemeStatus]?.color || '#8c8c8c'} style={{ fontSize: 13, padding: '2px 10px' }}>
                {SCHEME_STATUS_CONFIG[drawerScheme.status as SchemeStatus]?.label || drawerScheme.status}
              </Tag>
              <Tag color={SCHEME_PRIORITY_CONFIG[drawerScheme.priority as SchemePriority]?.color || '#8c8c8c'} style={{ fontSize: 13, padding: '2px 10px' }}>
                {SCHEME_PRIORITY_CONFIG[drawerScheme.priority as SchemePriority]?.label || drawerScheme.priority}优先级
              </Tag>
              {drawerScheme.category && CATEGORY_CONFIG[drawerScheme.category] && (
                <Tag color={CATEGORY_CONFIG[drawerScheme.category].color} style={{ fontSize: 13, padding: '2px 10px' }}>
                  {CATEGORY_CONFIG[drawerScheme.category].label}
                </Tag>
              )}
              {drawerScheme.tags && drawerScheme.tags.length > 0 && drawerScheme.tags.map((tag) => (
                <Tag key={tag} color="cyan" style={{ fontSize: 13, padding: '2px 10px' }}>
                  {tag}
                </Tag>
              ))}
            </div>

            <Card size="small" style={{ marginBottom: 20, borderRadius: 6 }} className="bg-subtle">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px' }}>
                <div>
                  <Text type="secondary">创建人</Text>
                  <br />
                  <Text strong>{drawerScheme.createdBy?.username || '未知'}</Text>
                </div>
                <div>
                  <Text type="secondary">审核人</Text>
                  <br />
                  <Text strong>{schemeDetail?.reviewer?.username || drawerScheme.reviewer?.username || '未指定'}</Text>
                </div>
                <div>
                  <Text type="secondary">创建时间</Text>
                  <br />
                  <Text strong>{dayjs(drawerScheme.createdAt).format('YYYY-MM-DD HH:mm')}</Text>
                </div>
                <div>
                  <Text type="secondary">提交时间</Text>
                  <br />
                  <Text strong>{drawerScheme.submittedAt ? dayjs(drawerScheme.submittedAt).format('YYYY-MM-DD HH:mm') : '未提交'}</Text>
                </div>
              </div>
            </Card>

            {drawerScheme.reviewNote && (
              <Card
                size="small"
                style={{
                  marginBottom: 20,
                  borderRadius: 6,
                  background: '#fffbe6',
                  borderColor: '#ffe58f',
                }}
              >
                <Text type="warning" strong style={{ display: 'block', marginBottom: 6 }}>
                  审核意见
                </Text>
                <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                  {drawerScheme.reviewNote}
                </Paragraph>
              </Card>
            )}

            <Card
              size="small"
              title={<Text strong>方案描述</Text>}
              style={{ marginBottom: 20, borderRadius: 6 }}
            >
              <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap', minHeight: 40 }}>
                {schemeDetail?.content || drawerScheme.content || '暂无描述'}
              </Paragraph>
            </Card>

            <Button
              type="link"
              style={{ padding: 0 }}
              onClick={() => navigate(`/schemes/${drawerScheme.id}`)}
            >
              查看完整详情 →
            </Button>
          </div>
        ))}
      </Drawer>
      <Form form={createForm} style={{ display: 'none' }} />
      <Form form={editForm} style={{ display: 'none' }} />
    </div>
  );
};

export default SchemeListPage;
