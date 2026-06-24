import React, { useState, useCallback, useEffect, useRef, useMemo, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import HighlightText from '@/components/ui/HighlightText';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
  Alert,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { MenuProps } from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  HolderOutlined,
  SaveOutlined,
  DownloadOutlined,
  FilterOutlined,
  ClearOutlined,
  ReloadOutlined,
  EyeOutlined,
  CheckOutlined,
  AuditOutlined,
  SafetyOutlined,
  ApartmentOutlined,
  PlusCircleOutlined,
  ExpandOutlined,
  ShrinkOutlined,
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
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import AnimatedModal from '@/components/common/AnimatedModal';
import AuthGuard from '@/components/auth/AuthGuard';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import EmptyState from '@/components/feedback/EmptyState';
import { useFormModal } from '@/hooks/useFormModal';
import useAuthStore from '@/stores/authStore';
import ViewSelector from '@/components/composite/ViewSelector';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';


const { Title, Text, Paragraph } = Typography;

// ============ 类型定义 ============

type RequirementStatus = 'pending_review' | 'reviewing' | 'final_review' | 'approved' | 'rejected';
type RequirementPriority = 'low' | 'medium' | 'high' | 'critical';

interface Requirement {
  id: string;
  title: string;
  description: string;
  status: RequirementStatus;
  priority: RequirementPriority;
  projectId: string;
  projectName?: string;
  parentId?: string | null;
  creator?: { id: string; username: string; avatar?: string };
  reviewer?: { id: string; username: string; avatar?: string };
  createdAt: string;
  sortOrder: number;
  storyPoints?: number;
  reviewNote?: string;
  reviewLevel?: number;
  tags: string[];
  _count?: { tasks: number; children: number };
  children?: Requirement[];
}

interface RequirementDetail extends Requirement {
  tasks?: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    progress: number;
    assignees?: Array<{ user: { id: string; username: string; avatar: string | null } }>;
  }>;
  project?: { id: string; name: string };
  epic?: { id: string; title: string; color: string } | null;
}

interface Project {
  id: string;
  name: string;
}

// ============ 常量 ============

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

const KANBAN_COLUMNS_SINGLE: RequirementStatus[] = [
  'pending_review',
  'approved',
  'rejected',
];

const KANBAN_COLUMNS_MULTI: RequirementStatus[] = [
  'pending_review',
  'reviewing',
  'final_review',
  'approved',
  'rejected',
];

const KANBAN_BG_COLORS: Record<RequirementStatus, string> = {
  pending_review: 'var(--color-bg-orange)',
  reviewing: 'var(--color-bg-blue)',
  final_review: 'var(--color-bg-purple)',
  approved: 'var(--color-bg-green)',
  rejected: 'var(--color-bg-red)',
};

const KANBAN_BORDER_COLORS: Record<RequirementStatus, string> = {
  pending_review: '#ffd591',
  reviewing: '#91caff',
  final_review: '#d3adf7',
  approved: '#b7eb8f',
  rejected: '#ffa39e',
};

// ============ 可排序卡片组件 ============

interface SortableCardProps {
  requirement: Requirement;
  searchText?: string;
  onClick: (req: Requirement) => void;
  onEdit?: (req: Requirement) => void;
  onDelete?: (req: Requirement) => void;
  onStartReview?: (req: Requirement) => void;
  onStartFinalReview?: (req: Requirement) => void;
  onApprove?: (req: Requirement) => void;
  onReject?: (req: Requirement) => void;
  canStartReview?: boolean;
  canStartFinalReview?: boolean;
  canApprove?: boolean;
}

const SortableCard: FC<SortableCardProps> = React.memo(({ requirement, searchText, onClick, onEdit, onDelete, onStartReview, onStartFinalReview, onApprove, onReject, canStartReview, canStartFinalReview, canApprove }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: requirement.id });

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
      onClick: () => onClick(requirement),
    },
    {
      key: 'edit',
      label: '编辑',
      icon: <EditOutlined />,
      onClick: () => onEdit?.(requirement),
    },
    { type: 'divider' },
    ...(canStartReview && requirement.status === 'pending_review'
      ? [{
          key: 'start_review',
          label: '开始初审',
          icon: <AuditOutlined />,
          onClick: () => onStartReview?.(requirement),
        }]
      : []),
    ...(canStartFinalReview && requirement.status === 'reviewing'
      ? [{
          key: 'start_final_review',
          label: '开始终审',
          icon: <SafetyOutlined />,
          onClick: () => onStartFinalReview?.(requirement),
        }]
      : []),
    ...(canApprove && (requirement.status === 'reviewing' || requirement.status === 'final_review' || requirement.status === 'pending_review')
      ? [{
          key: 'approve',
          label: '通过',
          icon: <CheckOutlined />,
          onClick: () => onApprove?.(requirement),
        }]
      : []),
    ...(canApprove && (requirement.status === 'reviewing' || requirement.status === 'final_review' || requirement.status === 'pending_review')
      ? [{
          key: 'reject',
          label: '驳回',
          icon: <DeleteOutlined />,
          danger: true,
          onClick: () => onReject?.(requirement),
        }]
      : []),
    { type: 'divider' },
    {
      key: 'delete',
      label: '删除',
      icon: <DeleteOutlined />,
      danger: true,
      onClick: () => onDelete?.(requirement),
    },
  ];

  return (
    <div ref={setNodeRef} style={{ ...style, marginBottom: 8 }} {...attributes}>
      <Dropdown menu={{ items: contextMenuItems }} trigger={['contextMenu']}>
        <Card
          size="small"
          hoverable
          style={{
            cursor: 'pointer',
            borderRadius: 6,
            border: '1px solid #f0f0f0',
            boxShadow: isDragging
              ? '0 4px 12px rgba(0,0,0,0.15)'
              : '0 1px 3px rgba(0,0,0,0.06)',
            transition: 'box-shadow 0.2s',
          }}
          styles={{ body: { padding: '10px 12px' } }}
          onClick={() => onClick(requirement)}
          onDoubleClick={() => onEdit?.(requirement)}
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
                ellipsis={{ tooltip: requirement.title }}
                style={{ fontSize: 13, display: 'block', marginBottom: 8 }}
              >
                <HighlightText text={requirement.title} highlight={searchText || ''} />
              </Text>
              {requirement.tags && requirement.tags.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <Space size={2} wrap>
                    {requirement.tags.slice(0, 3).map((tag) => (
                      <Tag key={tag} color="cyan" style={{ fontSize: 11, lineHeight: '18px', margin: '1px 0' }}>
                        {tag}
                      </Tag>
                    ))}
                    {requirement.tags.length > 3 && (
                      <Text type="secondary" style={{ fontSize: 11 }}>+{requirement.tags.length - 3}</Text>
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
                      backgroundColor: PRIORITY_CONFIG[requirement.priority as RequirementPriority]?.color || '#8c8c8c',
                    }}
                  />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {requirement.creator?.username || '未知'}
                  </Text>
                </Space>
                {requirement.storyPoints != null && (
                  <Tag style={{ margin: 0, fontSize: 11, lineHeight: '18px', padding: '0 6px' }} color="purple">
                    {requirement.storyPoints}SP
                  </Tag>
                )}
              </div>
              {(requirement.status === 'reviewing' || requirement.status === 'final_review') && requirement.reviewer && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 6 }}>
                  <Badge status="processing" />
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {requirement.reviewer.username}{requirement.status === 'reviewing' ? ' 初审中' : ' 终审中'}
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

// ============ 主组件 ============

interface RequirementListPageProps {
  projectId?: string;
  embedded?: boolean;
}

const RequirementListPage: FC<RequirementListPageProps> = ({
  projectId: propProjectId,
  embedded = false,
}) => {
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const navigate = useNavigate();
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(null);
  const currentUser = useAuthStore((s) => s.user);

  // 从 localStorage 恢复偏好
  const getSavedPref = <T,>(key: string, fallback: T): T => {
    try {
      const raw = localStorage.getItem(`req_pref_${key}`);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  };

  const [searchInputValue, setSearchInputValue] = useState('');
  const [searchText, setSearchText] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(propProjectId);
  
  // 如果是从外部传入 projectId，同步
  const effectiveProjectId = propProjectId ?? selectedProjectId;
  
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>(
    getSavedPref<'kanban' | 'list'>('viewMode', 'kanban'),
  );
  const [collapsedColumns, setCollapsedColumns] = useState<Set<RequirementStatus>>(
    () => new Set(getSavedPref<string[]>('collapsedColumns', []) as RequirementStatus[]),
  );
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [drawerReq, setDrawerReq] = useState<Requirement | null>(null);

  // 分页状态（仅列表视图使用）
  const [page, setPage] = useState(1);
  const [pageSize, _setPageSize] = useState(getSavedPref<number>('pageSize', 20));
  const [total, setTotal] = useState(0);

  // 排序状态（仅列表视图使用）
  const [sortField, setSortField] = useState<string>('sortOrder');
  const [sortOrder, setSortOrder] = useState<'ascend' | 'descend'>('ascend');

  // 搜索防抖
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

  // 筛选状态
  const [filterStatus, setFilterStatus] = useState<RequirementStatus | undefined>();
  const [filterPriority, setFilterPriority] = useState<RequirementPriority | undefined>();
  const [showFilters, setShowFilters] = useState(false);

  // 编辑模式
  const [editingReq, setEditingReq] = useState<Requirement | null>(null);

  // 持久化用户偏好
  const persistPref = (key: string, value: unknown) => {
    try {
      localStorage.setItem(`req_pref_${key}`, JSON.stringify(value));
    } catch { /* ignore */ }
  };

  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const saveEditRef = useRef<() => void>(() => {});
  const [expandedRowKeys, setExpandedRowKeys] = useState<React.Key[]>([]);

  // 键盘快捷键
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

      // Ctrl+Enter：在输入框中保存当前表单（创建弹窗或编辑Drawer）
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && isInput) {
        e.preventDefault();
        if (createModalOpen) {
          createForm.submit();
          return;
        }
        if (editingReq) {
          saveEditRef.current();
          return;
        }
      }

      // Ctrl+N / Cmd+N：创建需求（不在输入框中时）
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

      // Escape：关闭弹窗/Drawer（不在输入框中时）
      if (e.key === 'Escape' && !isInput) {
        if (createModalOpen) { setCreateModalOpen(false); createForm.resetFields(); return; }
        if (drawerReq) { setDrawerReq(null); setEditingReq(null); editForm.resetFields(); return; }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [effectiveProjectId, createModalOpen, drawerReq, editingReq, createForm, editForm]);

  // 当 Drawer 打开时，获取需求的完整详情
  const { data: requirementDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['requirement-detail', drawerReq?.id],
    queryFn: async () => {
      if (!drawerReq) return null;
      const res = await api.get<ApiResponse<RequirementDetail>>(`/api/requirements/${drawerReq.id}`);
      return res.data.data;
    },
    enabled: !!drawerReq,
  });

  const { data: linkedSchemes = [] } = useQuery({
    queryKey: ['requirement-schemes', drawerReq?.id],
    queryFn: async () => {
      if (!drawerReq) return [];
      const res = await api.get<ApiResponse<any[]>>(`/api/requirements/${drawerReq.id}/schemes`);
      return res.data.data || [];
    },
    enabled: !!drawerReq,
  });

  // 获取项目列表
  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data.data;
    },
    enabled: !embedded,
  });

  // 获取需求列表（看板视图全量，列表视图使用需求树）
  const { data: requirements = [], isLoading, isError, refetch } = useQuery({
    queryKey: [
      'requirements',
      effectiveProjectId,
      searchText,
      filterStatus,
      filterPriority,
      viewMode === 'list' ? page : 1,
      viewMode === 'list' ? pageSize : 1000,
      viewMode === 'list' ? `${sortField}_${sortOrder}` : '',
      viewMode === 'list' ? 'tree' : 'flat',
    ],
    queryFn: async () => {
      if (!effectiveProjectId) return [];
      if (viewMode === 'list') {
        // 列表视图使用需求树 API 获取带层级的数据
        const res = await api.get<ApiResponse<Requirement[]>>(
          `/api/projects/${effectiveProjectId}/requirements-tree`,
        );
        const treeData = res.data.data || [];
        // 应用筛选
        let filtered = treeData;
        if (searchText || filterStatus || filterPriority) {
          filtered = filterTree(treeData);
        }
        // 计算总数（包含子需求）
        const totalCount = countAllNodes(filtered);
        setTotal(totalCount);
        return filtered;
      }
      // 看板视图使用普通列表 API
      const params: Record<string, string | undefined | number> = {
        search: searchText || undefined,
        status: filterStatus,
        priority: filterPriority,
        page: 1,
        pageSize: 1000,
      };
      const res = await api.get<ApiResponse<Requirement[]> & { pagination?: { total: number } }>(
        `/api/projects/${effectiveProjectId}/requirements`,
        { params },
      );
      if (res.data.pagination) {
        setTotal(res.data.pagination.total);
      }
      return res.data.data;
    },
    enabled: !!effectiveProjectId,
  });

  // 递归过滤需求树
  const filterTree = (nodes: Requirement[]): Requirement[] => {
    return nodes.reduce<Requirement[]>((acc, node) => {
      const matchesSelf = (!searchText || node.title.includes(searchText) || node.description?.includes(searchText))
        && (!filterStatus || node.status === filterStatus)
        && (!filterPriority || node.priority === filterPriority);
      const filteredChildren = node.children ? filterTree(node.children) : [];
      if (matchesSelf || filteredChildren.length > 0) {
        acc.push({ ...node, children: filteredChildren.length > 0 ? filteredChildren : node.children ? filterTree(node.children) : undefined });
      }
      return acc;
    }, []);
  };

  // 递归计算节点总数
  const countAllNodes = (nodes: Requirement[]): number => {
    return nodes.reduce((count, node) => {
      return count + 1 + (node.children ? countAllNodes(node.children) : 0);
    }, 0);
  };

  // 获取 Epic 列表
  const { data: epics = [] } = useQuery({
    queryKey: ['project-epics', effectiveProjectId],
    queryFn: async () => {
      if (!effectiveProjectId) return [];
      const res = await api.get<
        ApiResponse<Array<{ id: string; title: string }>>
      >(`/api/projects/${effectiveProjectId}/epics`);
      return res.data.data || [];
    },
    enabled: !!effectiveProjectId,
  });

  // 获取项目成员（判断审核层级）
  const { data: projectMembers = [] } = useQuery({
    queryKey: ['project-members-review', effectiveProjectId],
    queryFn: async () => {
      if (!effectiveProjectId) return [];
      const res = await api.get<ApiResponse<Array<{ userId: string; role: string }>>>(
        `/api/projects/${effectiveProjectId}/members`,
      );
      return res.data.data || [];
    },
    enabled: !!effectiveProjectId,
  });

  const hasPm = projectMembers.some((m: { role: string }) => m.role === 'project_manager');
  const hasAdmin = projectMembers.some((m: { role: string }) => m.role === 'admin');
  const hasMultiLevel = hasPm && hasAdmin;

  const isCurrentUserPm = currentUser?.role === 'project_manager' || projectMembers.some((m: { userId: string; role: string }) => m.userId === currentUser?.id && m.role === 'project_manager');
  const isCurrentUserAdmin = currentUser?.role === 'admin' || projectMembers.some((m: { userId: string; role: string }) => m.userId === currentUser?.id && m.role === 'admin');
  const canStartReview = isCurrentUserPm || isCurrentUserAdmin;
  const canStartFinalReview = isCurrentUserAdmin;
  const canApprove = isCurrentUserPm || isCurrentUserAdmin;

  const kanbanColumns = hasMultiLevel ? KANBAN_COLUMNS_MULTI : KANBAN_COLUMNS_SINGLE;

  // 创建需求
  const createMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.post<ApiResponse<Requirement>>(
        `/api/projects/${effectiveProjectId}/requirements`,
        values,
      );
      return res.data.data;
    },
    onSuccess: (data: Requirement) => {
      toast.success('需求创建成功');
      setCreateModalOpen(false);
      createForm.resetFields();
      // 快速创建：如果点的是看板列"+"按钮，立即更新状态
      if (quickCreateStatusRef.current && quickCreateStatusRef.current !== 'pending_review') {
        updateMutation.mutate({ id: data.id, data: { status: quickCreateStatusRef.current } });
      }
      quickCreateStatusRef.current = null;
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '需求创建失败');
    },
  });

  // 更新需求（乐观更新）
  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const res = await api.put<ApiResponse<Requirement>>(`/api/requirements/${id}`, data);
      return res.data.data;
    },
    onMutate: async ({ id, data }) => {
      // 取消正在进行的查询，避免覆盖乐观更新
      await queryClient.cancelQueries({ queryKey: ['requirements'] });
      // 保存旧数据用于回滚
      const prev = queryClient.getQueriesData<Requirement[]>({ queryKey: ['requirements'] });
      // 乐观更新所有匹配缓存
      queryClient.setQueriesData<Requirement[]>(
        { queryKey: ['requirements'] },
        (old) => old?.map((r) => (r.id === id ? { ...r, ...data } as Requirement : r)),
      );
      return { prev };
    },
    onSuccess: (data) => {
      toast.success('需求更新成功');
      setEditingReq(null);
      if (drawerReq?.id === data.id) {
        setDrawerReq({ ...drawerReq, ...data });
      }
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error, _vars, context) => {
      // 回滚乐观更新
      if (context?.prev) {
        for (const [key, data] of context.prev) {
          if (data) { queryClient.setQueryData(key, data); }
        }
      }
      toast.error(err?.message || '需求更新失败');
    },
  });

  // 删除需求（支持撤销）
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/requirements/${id}`);
    },
    onSuccess: () => {
      setDrawerReq(null);
      setEditingReq(null);
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      toast.success('需求已删除');
    },
    onError: (err: Error) => {
      toast.error(err?.message || '需求删除失败');
    },
  });

  // 开始初审
  const startReviewMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.put<ApiResponse<Requirement>>(`/api/requirements/${id}/review`, { status: 'reviewing' });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('已开始初审');
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '操作失败');
    },
  });

  // 开始终审
  const startFinalReviewMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.put<ApiResponse<Requirement>>(`/api/requirements/${id}/review`, { status: 'final_review' });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('已开始终审');
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '操作失败');
    },
  });

  // 审核通过（需求池内操作）
  const approveInListMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.put<ApiResponse<Requirement>>(`/api/requirements/${id}/review`, { status: 'approved' });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('需求已通过');
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '审核操作失败');
    },
  });

  // 审核驳回（需求池内操作）
  const rejectInListMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const res = await api.put<ApiResponse<Requirement>>(`/api/requirements/${id}/review`, { status: 'rejected', reviewNote: reason });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('需求已驳回');
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '驳回操作失败');
    },
  });

  // 批量删除
  const batchDeleteMutation = useMutation({
    mutationFn: async (requirementIds: string[]) => {
      const res = await api.delete<ApiResponse<{ deletedCount: number }>>(
        '/api/requirements/batch-delete',
        { data: { requirementIds } },
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('批量删除成功');
      setSelectedRowKeys([]);
      setDrawerReq(null);
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '批量删除失败');
    },
  });

  // @dnd-kit 传感器
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  // 拖拽结束
  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const activeId = String(active.id);
      const overId = String(over.id);

      const draggedReq = requirements.find((r: Requirement) => r.id === activeId);
      const targetReq = requirements.find((r: Requirement) => r.id === overId);

      if (!draggedReq || !targetReq) return;

      // 跨列拖拽：更新状态
      if (draggedReq.status !== targetReq.status) {
        updateMutation.mutate({
          id: draggedReq.id,
          data: { status: targetReq.status },
        });
        return;
      }

      // 同列拖拽：更新排序
      const sameColumnReqs = requirements
        .filter((r: Requirement) => r.status === draggedReq.status)
        .sort((a, b) => a.sortOrder - b.sortOrder);

      const draggedIndex = sameColumnReqs.findIndex((r) => r.id === activeId);
      const targetIndex = sameColumnReqs.findIndex((r) => r.id === overId);

      if (draggedIndex === -1 || targetIndex === -1) return;

      // 重新排序
      const reordered = [...sameColumnReqs];
      const [moved] = reordered.splice(draggedIndex, 1);
      reordered.splice(targetIndex, 0, moved);

      // 更新所有受影响项的 sortOrder
      reordered.forEach((req, idx) => {
        if (req.sortOrder !== idx) {
          updateMutation.mutate({
            id: req.id,
            data: { sortOrder: idx },
          });
        }
      });
    },
    [requirements, updateMutation],
  );

  // 创建需求
  const handleCreate = async () => {
    try {
      const values = await createForm.validateFields();
      createMutation.mutate(values);
    } catch {
      // 表单校验失败
    }
  };

  const handleCreateClose = () => {
    setCreateModalOpen(false);
    createForm.resetFields();
    quickCreateStatusRef.current = null;
  };

  // 通用弹窗 Hook - 创建需求
  const { handleValuesChange: handleCreateValuesChange, handleCancel: handleCreateCancel, shortcutHint: createShortcutHint } = useFormModal({
    modal,
    form: createForm,
    open: createModalOpen,
    isEdit: false,
    onSubmit: handleCreate,
    onClose: handleCreateClose,
  });

  // 保存编辑
  const handleSaveEdit = async () => {
    if (!editingReq) return;
    try {
      const values = await editForm.validateFields();
      updateMutation.mutate({ id: editingReq.id, data: values });
    } catch {
      // 表单校验失败
    }
  };
  saveEditRef.current = handleSaveEdit;

  // 开始编辑
  const handleStartEdit = (req: Requirement) => {
    setEditingReq(req);
    editForm.setFieldsValue({
      title: req.title,
      description: req.description,
      priority: req.priority,
      storyPoints: req.storyPoints,
      tags: req.tags || [],
      epicId: (req as any).epicId,
    });
  };

  // 取消编辑
  const handleCancelEdit = () => {
    setEditingReq(null);
    editForm.resetFields();
  };

  // 批量删除
  const handleBatchDelete = () => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: '确认批量删除',
      content: `确认删除选中的 ${selectedRowKeys.length} 个需求？此操作不可撤销。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        batchDeleteMutation.mutate(selectedRowKeys as string[]);
      },
    });
  };

  // 清除筛选
  const handleClearFilters = useCallback(() => {
    setFilterStatus(undefined);
    setFilterPriority(undefined);
    setSearchInputValue('');
    setSearchText('');
    setPage(1);
  }, []);

  // 看板卡片事件处理器（稳定引用，配合 React.memo 使用）
  const handleKanbanClick = useCallback((req: Requirement) => {
    setEditingReq(null);
    setDrawerReq(req);
  }, []);

  const handleKanbanEdit = useCallback((req: Requirement) => {
    setEditingReq(req);
    setDrawerReq(req);
  }, []);

  const handleKanbanDelete = useCallback((req: Requirement) => {
    modal.confirm({
      title: '确认删除',
      content: `确定删除需求"${req.title}"吗？此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => deleteMutation.mutate(req.id),
    });
  }, [deleteMutation]);

  const handleKanbanStartReview = useCallback((req: Requirement) => {
    startReviewMutation.mutate(req.id);
  }, [startReviewMutation]);

  const handleKanbanStartFinalReview = useCallback((req: Requirement) => {
    startFinalReviewMutation.mutate(req.id);
  }, [startFinalReviewMutation]);

  const handleKanbanApprove = useCallback((req: Requirement) => {
    approveInListMutation.mutate(req.id);
  }, [approveInListMutation]);

  const handleKanbanReject = useCallback((req: Requirement) => {
    let rejectReason = '';
    modal.confirm({
      title: '驳回需求',
      content: (
        <div>
          <p>确认驳回需求：<strong>{req.title}</strong></p>
          <Input.TextArea
            rows={3}
            placeholder="请输入驳回原因（可选）"
            onChange={(e) => { rejectReason = e.target.value; }}
          />
        </div>
      ),
      okText: '确认驳回',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => rejectInListMutation.mutate({ id: req.id, reason: rejectReason }),
    });
  }, [rejectInListMutation]);

  // 看板列快速创建（预设状态）
  const quickCreateStatusRef = useRef<RequirementStatus | null>(null);
  const handleKanbanQuickCreate = useCallback((status: RequirementStatus) => {
    quickCreateStatusRef.current = status;
    setCreateModalOpen(true);
    setTimeout(() => createForm.focusField?.('title'), 100);
  }, [createForm]);

  // 看板列折叠切换
  const toggleColumnCollapse = useCallback((status: RequirementStatus) => {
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

  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '需求导出',
    columns: [
      { key: 'title', title: '需求标题', transform: (val) => String(val || '') },
      { key: 'status', title: '状态', transform: (val) => {
        const map: Record<string, string> = { pending_review: '待审核', reviewing: '初审中', final_review: '终审中', approved: '已通过', rejected: '已驳回' };
        return map[String(val)] || String(val);
      }},
      { key: 'priority', title: '优先级', transform: (val) => {
        const map: Record<string, string> = { low: '低', medium: '中', high: '高', critical: '紧急' };
        return map[String(val)] || String(val);
      }},
      { key: 'type', title: '类型', transform: (val) => String(val || '') },
      { key: 'tags', title: '标签', transform: (val) => (val as string[])?.join(';') || '' },
      { key: 'description', title: '描述', transform: (val) => String(val || '').replace(/<[^>]*>/g, '').substring(0, 200) },
      { key: 'storyPoints', title: '故事点', transform: (val) => val != null ? String(val) : '' },
      { key: 'reviewNote', title: '审核意见', transform: (val) => String(val || '') },
      { key: 'createdAt', title: '创建时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '' },
      { key: 'updatedAt', title: '更新时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '' },
      { key: 'id', title: '需求ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'title', title: '需求标题', checked: true, group: '基本信息' },
      { key: 'status', title: '状态', checked: true, group: '基本信息' },
      { key: 'priority', title: '优先级', checked: true, group: '基本信息' },
      { key: 'tags', title: '标签', checked: true, group: '分类' },
      { key: 'storyPoints', title: '故事点', checked: false, group: '统计' },
      { key: 'description', title: '描述', checked: false, group: '详细信息' },
      { key: 'reviewNote', title: '审核意见', checked: false, group: '详细信息' },
      { key: 'createdAt', title: '创建时间', checked: true, group: '时间' },
      { key: 'updatedAt', title: '更新时间', checked: false, group: '时间' },
      { key: 'id', title: '需求ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总需求数': data.length,
      '已通过': data.filter(d => d.status === 'approved').length,
      '已驳回': data.filter(d => d.status === 'rejected').length,
    }),
  });

  const handleApplyView = useCallback((config: Record<string, unknown>) => {
    if (config.status) setFilterStatus(config.status as RequirementStatus);
    if (config.priority) setFilterPriority(config.priority as RequirementPriority);
    if (config.searchText) { setSearchInputValue(config.searchText as string); setSearchText(config.searchText as string); }
  }, []);

  const currentViewConfig = useMemo(() => ({
    status: filterStatus,
    priority: filterPriority,
    searchText,
  }), [filterStatus, filterPriority, searchText]);

  // 计算统计摘要
  const stats = useMemo(() => ({
    total: total || requirements.length,
    pendingReview: requirements.filter((r: Requirement) => r.status === 'pending_review').length,
    reviewing: requirements.filter((r: Requirement) => r.status === 'reviewing').length,
    finalReview: requirements.filter((r: Requirement) => r.status === 'final_review').length,
    approved: requirements.filter((r: Requirement) => r.status === 'approved').length,
    rejected: requirements.filter((r: Requirement) => r.status === 'rejected').length,
  }), [total, requirements]);

  // 行选择
  const rowSelection = useMemo(() => ({
    selectedRowKeys,
    onChange: (keys: React.Key[]) => setSelectedRowKeys(keys),
  }), [selectedRowKeys]);

  // 表格列定义
  const columns: ColumnsType<Requirement> = useMemo(() => [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      sorter: true,
      sortOrder: sortField === 'title' ? sortOrder : null,
      showSorterTooltip: { title: '按标题排序' },
      render: (text: string, record: Requirement) => (
        <a onClick={() => navigate(`/requirements/${record.id}`)}>
          <HighlightText text={text} highlight={searchText} />
        </a>
      ),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      sorter: true,
      sortOrder: sortField === 'priority' ? sortOrder : null,
      filters: Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
        text: val.label,
        value: key,
      })),
      render: (p: RequirementPriority, record: Requirement) => (
        <Select
          size="small"
          value={p}
          variant="borderless"
          style={{ minWidth: 70 }}
          popupMatchSelectWidth={false}
          onChange={(val) => updateMutation.mutate({ id: record.id, data: { priority: val } })}
          options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
            label: (
              <Space size={6}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: val.color }} />
                <span>{val.label}</span>
              </Space>
            ),
            value: key,
          }))}
        />
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      sorter: true,
      sortOrder: sortField === 'status' ? sortOrder : null,
      filters: Object.entries(STATUS_CONFIG).map(([key, val]) => ({
        text: val.label,
        value: key,
      })),
      render: (s: RequirementStatus) => (
        <Space size={6}>
          <Badge color={STATUS_CONFIG[s]?.color || '#8c8c8c'} />
          <span>{STATUS_CONFIG[s]?.label || s}</span>
        </Space>
      ),
    },
    {
      title: '标签',
      dataIndex: 'tags',
      key: 'tags',
      width: 160,
      ellipsis: true,
      render: (tags: string[] | undefined) =>
        tags && tags.length > 0 ? (
          <Space size={2} wrap>
            {tags.slice(0, 3).map((tag) => (
              <Tag key={tag} color="cyan" style={{ fontSize: 11, lineHeight: '18px' }}>{tag}</Tag>
            ))}
            {tags.length > 3 && <Text type="secondary" style={{ fontSize: 11 }}>+{tags.length - 3}</Text>}
          </Space>
        ) : <Text type="secondary">-</Text>,
    },
    {
      title: '故事点',
      dataIndex: 'storyPoints',
      key: 'storyPoints',
      width: 80,
      sorter: true,
      sortOrder: sortField === 'storyPoints' ? sortOrder : null,
      render: (sp: number | undefined) =>
        sp != null ? <Tag color="purple">{sp} SP</Tag> : <Text type="secondary">-</Text>,
    },
    {
      title: '创建人',
      key: 'creator',
      width: 100,
      render: (_: unknown, record: Requirement) =>
        record.creator?.username || '未知',
    },
    {
      title: '创建日期',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 120,
      sorter: (a, b) => dayjs(a.createdAt).unix() - dayjs(b.createdAt).unix(),
      render: (d: string) => (
        <Tooltip title={dayjs(d).format('YYYY-MM-DD HH:mm:ss')}>
          <span>{dayjs(d).format('MM-DD HH:mm')}</span>
        </Tooltip>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      fixed: 'right',
      render: (_: unknown, record: Requirement) => (
        <Space size="small">
          <Tooltip title="编辑">
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                setDrawerReq(record);
                handleStartEdit(record);
              }}
            />
          </Tooltip>
          <Tooltip title="删除">
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                modal.confirm({
                  title: '确认删除',
                  content: `确认删除需求 "${record.title}"？`,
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
  ], [sortField, sortOrder, updateMutation, searchText]);

  // 空态判断
  if (embedded && !propProjectId) {
    return <Empty description="请选择一个项目" />;
  }

  return (
    <div>
      {/* 顶部工具栏 - 非嵌入模式 */}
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
              需求池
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
                placeholder="搜索需求标题/描述..."
                prefix={<SearchOutlined />}
                value={searchInputValue}
                onChange={(e) => debouncedSearch(e.target.value)}
                style={{ width: 240 }}
                allowClear
                onClear={() => { setSearchInputValue(''); setSearchText(''); setPage(1); }}
              />
              <Tooltip title={showFilters ? '隐藏筛选' : '展开筛选'}>
                <Button
                  icon={<FilterOutlined />}
                  type={hasActiveFilters ? 'primary' : 'default'}
                  onClick={() => setShowFilters(!showFilters)}
                />
              </Tooltip>
              <ViewSelector
                entityType="requirement"
                projectId={effectiveProjectId}
                currentConfig={currentViewConfig}
                onApplyView={handleApplyView}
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
              <Tooltip title="导出">
                <Button
                  icon={<DownloadOutlined />}
                  onClick={triggerExport}
                  disabled={requirements.length === 0}
                >
                  导出
                </Button>
              </Tooltip>
              <Tooltip title="刷新">
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => queryClient.invalidateQueries({ queryKey: ['requirements'] })}
                />
              </Tooltip>
              <AuthGuard module="REQUIREMENT_MANAGEMENT" action="create">
                <Tooltip title="快捷键 Ctrl+N">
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
                    创建需求
                  </Button>
                </Tooltip>
              </AuthGuard>
            </Space>
          </div>

          {/* 扩展筛选栏 */}
          {showFilters && (
            <Card
              size="small"
              style={{ marginBottom: 16, borderRadius: 6 }}
              className="bg-subtle"
            >
              <Space wrap size="middle">
                <Space>
                  <Text type="secondary">状态：</Text>
                  <Select
                    placeholder="全部状态"
                    allowClear
                    style={{ width: 130 }}
                    value={filterStatus}
                    onChange={setFilterStatus}
                    options={Object.entries(STATUS_CONFIG).map(([k, v]) => ({
                      label: v.label,
                      value: k,
                    }))}
                  />
                </Space>
                <Space>
                  <Text type="secondary">优先级：</Text>
                  <Select
                    placeholder="全部优先级"
                    allowClear
                    style={{ width: 130 }}
                    value={filterPriority}
                    onChange={setFilterPriority}
                    options={Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({
                      label: v.label,
                      value: k,
                    }))}
                  />
                </Space>
                {hasActiveFilters && (
                  <Button
                    size="small"
                    icon={<ClearOutlined />}
                    onClick={handleClearFilters}
                  >
                    清除筛选
                  </Button>
                )}
              </Space>
            </Card>
          )}
        </>
      )}

      {/* 统计摘要栏 */}
      {effectiveProjectId && requirements.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: 12,
            marginBottom: 16,
            flexWrap: 'wrap',
          }}
        >
          {[
            { label: '总计', count: viewMode === 'list' ? stats.total : requirements.length, color: '#0891b2', status: undefined as RequirementStatus | undefined },
            { label: '待审核', count: stats.pendingReview, color: '#fa8c16', status: 'pending_review' as RequirementStatus },
            ...(hasMultiLevel ? [{ label: '初审中', count: stats.reviewing, color: '#0891b2', status: 'reviewing' as RequirementStatus }] : []),
            ...(hasMultiLevel ? [{ label: '终审中', count: stats.finalReview, color: '#9333ea', status: 'final_review' as RequirementStatus }] : []),
            { label: '已通过', count: stats.approved, color: '#52c41a', status: 'approved' as RequirementStatus },
            { label: '已驳回', count: stats.rejected, color: '#ff4d4f', status: 'rejected' as RequirementStatus },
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

      {/* 内容区域 */}
      {!effectiveProjectId && !embedded ? (
          <Empty description="请选择一个项目查看需求" />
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
        ) : requirements.length === 0 && !isLoading ? (
          hasActiveFilters ? (
            <EmptyState
              description="没有匹配的需求"
              secondaryAction={{ text: '清除筛选', onClick: handleClearFilters }}
            />
          ) : (
            <EmptyState
              description="暂无需求"
              actionText="创建需求"
              actionIcon={<PlusOutlined />}
              onAction={() => setCreateModalOpen(true)}
            />
          )
        ) : isLoading && viewMode === 'kanban' ? (
          <PageSkeleton statCards={3} />
        ) : isLoading && viewMode === 'list' ? (
          <PageSkeleton statCards={3} table />
        ) : viewMode === 'list' ? (
          /* 列表视图 */
          <>
            {selectedRowKeys.length > 0 && (
              <Card
                size="small"
                style={{
                  marginBottom: 12,
                  background: 'linear-gradient(135deg, var(--color-bg-blue) 0%, var(--color-bg-blue-light) 100%)',
                  borderColor: '#91caff',
                  borderRadius: 8,
                  boxShadow: '0 2px 8px rgba(22, 119, 255, 0.1)',
                }}
              >
                <Space size="middle" wrap>
                  <Text strong style={{ color: '#0891b2' }}>
                    已选择 {selectedRowKeys.length} 项
                  </Text>
                  <Select
                    placeholder="批量修改状态"
                    style={{ width: 140 }}
                    onChange={(status: string) => {
                      requirementService.batchUpdate(
                        selectedRowKeys as string[],
                        { status },
                      ).then(() => {
                        toast.success(`已将 ${selectedRowKeys.length} 项状态更新`);
                        queryClient.invalidateQueries({ queryKey: ['requirements'] });
                        setSelectedRowKeys([]);
                      }).catch(() => toast.error('批量修改状态失败'));
                    }}
                    options={[
                      { value: 'pending_review', label: '待审核' },
                      { value: 'reviewing', label: '审核中' },
                      { value: 'approved', label: '已通过' },
                      { value: 'rejected', label: '已驳回' },
                    ]}
                  />
                  <Select
                    placeholder="批量修改优先级"
                    style={{ width: 140 }}
                    onChange={(priority: RequirementPriority) => {
                      requirementService.batchUpdate(
                        selectedRowKeys as string[],
                        { priority },
                      ).then(() => {
                        toast.success(`已将 ${selectedRowKeys.length} 项优先级更新为 ${PRIORITY_CONFIG[priority]?.label || priority}`);
                        queryClient.invalidateQueries({ queryKey: ['requirements'] });
                        setSelectedRowKeys([]);
                      }).catch(() => toast.error('批量修改优先级失败'));
                    }}
                    options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
                      label: val.label,
                      value: key,
                    }))}
                  />
                  <AuthGuard module="REQUIREMENT_MANAGEMENT" action="delete">
                    <Button
                      danger
                      icon={<DeleteOutlined />}
                      onClick={handleBatchDelete}
                      loading={batchDeleteMutation.isPending}
                      size="small"
                    >
                      批量删除
                    </Button>
                  </AuthGuard>
                  <Button onClick={() => setSelectedRowKeys([])} size="small" type="link">
                    取消选择
                  </Button>
                </Space>
              </Card>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>共 {total} 条需求</Text>
              <Space size={8}>
                <Tooltip title="展开全部子需求">
                  <Button
                    size="small"
                    icon={<ExpandOutlined />}
                    onClick={() => {
                      const allParentKeys = requirements
                        .filter((r: Requirement) => (r._count?.children ?? 0) > 0 || (r.children && r.children.length > 0))
                        .map((r: Requirement) => r.id);
                      setExpandedRowKeys(allParentKeys);
                    }}
                  >
                    展开全部
                  </Button>
                </Tooltip>
                <Tooltip title="折叠全部子需求">
                  <Button
                    size="small"
                    icon={<ShrinkOutlined />}
                    onClick={() => setExpandedRowKeys([])}
                  >
                    折叠全部
                  </Button>
                </Tooltip>
              </Space>
            </div>
            <Table
              rowKey="id"
              dataSource={requirements}
              columns={columns}
              rowSelection={rowSelection}
              expandable={{
                expandedRowKeys,
                onExpandedRowsChange: (keys) => setExpandedRowKeys(keys as React.Key[]),
                childrenColumnName: 'children',
                expandIcon: ({ expanded, onExpand, record }) => {
                  const hasChildren = (record._count?.children ?? 0) > 0 || (record.children && record.children.length > 0);
                  if (!hasChildren) {
                    return <span style={{ display: 'inline-block', width: 17 }} />;
                  }
                  return expanded ? (
                    <ShrinkOutlined
                      style={{ color: '#0891b2', cursor: 'pointer' }}
                      onClick={(e) => onExpand(record, e)}
                    />
                  ) : (
                    <ExpandOutlined
                      style={{ color: '#0891b2', cursor: 'pointer' }}
                      onClick={(e) => onExpand(record, e)}
                    />
                  );
                },
              }}
              pagination={false}
              onChange={(_pagination, _filters, sorter) => {
                const s = sorter as { field?: string; order?: 'ascend' | 'descend' | null };
                if (s.order) {
                  setSortField(s.field || 'sortOrder');
                  setSortOrder(s.order);
                } else {
                  setSortField('sortOrder');
                  setSortOrder('ascend');
                }
                setSelectedRowKeys([]);
              }}
              scroll={{ x: 900 }}
              size="middle"
            />
          </>
        ) : (
          /* 看板视图 */
          <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8, flexDirection: 'column' }}>
            {requirements.length >= 100 && (
              <Alert
                title={`当前看板共 ${requirements.length} 条需求，数量较多时建议切换到列表视图以获得更好性能`}
                type="info"
                showIcon
                closable
                style={{ flexShrink: 0 }}
              />
            )}
            <div style={{ display: 'flex', gap: 16, flex: 1 }}>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCorners}
              onDragEnd={handleDragEnd}
            >
              {kanbanColumns.map((status) => {
                const columnReqs = requirements.filter(
                  (r: Requirement) => r.status === status,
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
                        <Badge color={STATUS_CONFIG[status]?.color || '#8c8c8c'} />
                        <Text strong style={{ fontSize: 14 }}>
                          {isCollapsed ? (STATUS_CONFIG[status]?.label || status).slice(0, 2) : (STATUS_CONFIG[status]?.label || status)}
                        </Text>
                      </Space>
                      {!isCollapsed && (
                        <Space size={4}>
                          <Tag
                            style={{
                              borderRadius: 10,
                              background: '#fff',
                              border: `1px solid ${KANBAN_BORDER_COLORS[status] || '#d9d9d9'}`,
                            }}
                          >
                            {columnReqs.length}
                          </Tag>
                          <Tooltip title={`在「${STATUS_CONFIG[status]?.label || status}」列创建需求`}>
                            <Button
                              type="text"
                              size="small"
                              icon={<PlusOutlined />}
                              style={{ color: '#8c8c8c', fontSize: 12, minWidth: 24, height: 24 }}
                              onClick={() => handleKanbanQuickCreate(status)}
                            />
                          </Tooltip>
                        </Space>
                      )}
                    </div>
                    {!isCollapsed && (
                    <SortableContext
                      items={columnReqs.map((r: Requirement) => r.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div style={{ minHeight: 60 }}>
                        {columnReqs.map((req: Requirement) => (
                          <SortableCard
                            key={req.id}
                            requirement={req}
                            searchText={searchText}
                            onClick={handleKanbanClick}
                            onEdit={handleKanbanEdit}
                            onDelete={handleKanbanDelete}
                            onStartReview={handleKanbanStartReview}
                            onStartFinalReview={handleKanbanStartFinalReview}
                            onApprove={handleKanbanApprove}
                            onReject={handleKanbanReject}
                            canStartReview={canStartReview}
                            canStartFinalReview={canStartFinalReview}
                            canApprove={canApprove}
                          />
                        ))}
                        {columnReqs.length === 0 && (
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
                            <div style={{ marginBottom: 10 }}>拖拽需求卡片到此列</div>
                            <Button
                              type="dashed"
                              size="small"
                              icon={<PlusOutlined />}
                              onClick={() => handleKanbanQuickCreate(status)}
                            >
                              在此列创建
                            </Button>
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
          </div>
        )}

      {/* 创建需求 Modal */}
      <AnimatedModal
        title="创建需求"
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
            label="需求标题"
            rules={[{ required: true, message: '请输入需求标题' }, { min: 2, message: '标题至少2个字符' }]}
          >
            <Input placeholder="请输入需求标题" maxLength={200} showCount />
          </Form.Item>
          <Form.Item
            name="description"
            label="需求描述"
            rules={[{ required: true, message: '请输入需求描述' }]}
          >
            <Input.TextArea rows={3} placeholder="请输入需求描述" maxLength={2000} showCount />
          </Form.Item>
          <Form.Item
            name="priority"
            label="优先级"
            initialValue="medium"
            rules={[{ required: true, message: '请选择优先级' }]}
          >
            <Select
              options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
                label: val.label,
                value: key,
              }))}
            />
          </Form.Item>
          <Form.Item name="storyPoints" label="故事点">
            <Select
              placeholder="选择故事点"
              allowClear
              options={[1, 2, 3, 5, 8, 13, 21].map((n) => ({
                label: `${n}`,
                value: n,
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
          <Form.Item name="epicId" label="关联 Epic">
            <Select
              placeholder="选择 Epic（可选）"
              allowClear
              options={epics.map((e) => ({
                label: e.title,
                value: e.id,
              }))}
              notFoundContent={
                epics.length === 0 ? '暂无 Epic' : '无匹配 Epic'
              }
            />
          </Form.Item>
          <div style={{ textAlign: 'right', marginTop: 4 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              <kbd className="bg-subtle" style={{ border: '1px solid #d9d9d9', borderRadius: 3, padding: '0 4px' }}>Ctrl+Enter</kbd> 快捷保存
            </Text>
          </div>
        </Form>
      </AnimatedModal>

      {/* 需求详情/编辑 Drawer */}
      <Drawer
        title={
          editingReq ? (
            <Space>
              <EditOutlined />
              <span>编辑需求</span>
            </Space>
          ) : (
            '需求详情'
          )
        }
        open={!!drawerReq}
        onClose={() => {
          setDrawerReq(null);
          setEditingReq(null);
          editForm.resetFields();
        }}
        size="large"
        extra={
          drawerReq &&
          (editingReq ? (
            /* 编辑模式按钮 */
            <Space>
              <Button onClick={handleCancelEdit}>
                取消
              </Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                onClick={handleSaveEdit}
                loading={updateMutation.isPending}
              >
                保存
              </Button>
            </Space>
          ) : (
            /* 查看模式按钮 */
            <Space>
              {canStartReview && drawerReq.status === 'pending_review' && (
                <Button
                  icon={<AuditOutlined />}
                  onClick={() => startReviewMutation.mutate(drawerReq.id)}
                  loading={startReviewMutation.isPending}
                >
                  开始初审
                </Button>
              )}
              {canStartFinalReview && drawerReq.status === 'reviewing' && (
                <Button
                  icon={<SafetyOutlined />}
                  onClick={() => startFinalReviewMutation.mutate(drawerReq.id)}
                  loading={startFinalReviewMutation.isPending}
                >
                  开始终审
                </Button>
              )}
              {canApprove && (drawerReq.status === 'reviewing' || drawerReq.status === 'final_review' || drawerReq.status === 'pending_review') && (
                <>
                  <Button
                    type="primary"
                    icon={<CheckOutlined />}
                    onClick={() => approveInListMutation.mutate(drawerReq.id)}
                    loading={approveInListMutation.isPending}
                  >
                    通过
                  </Button>
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => {
                      let rejectReason = '';
                      modal.confirm({
                        title: '驳回需求',
                        content: (
                          <div>
                            <p>确认驳回需求：<strong>{drawerReq.title}</strong></p>
                            <Input.TextArea
                              rows={3}
                              placeholder="请输入驳回原因（可选）"
                              onChange={(e) => { rejectReason = e.target.value; }}
                            />
                          </div>
                        ),
                        okText: '确认驳回',
                        okType: 'danger',
                        cancelText: '取消',
                        onOk: () => rejectInListMutation.mutate({ id: drawerReq.id, reason: rejectReason }),
                      });
                    }}
                  >
                    驳回
                  </Button>
                </>
              )}
              <Button
                icon={<EditOutlined />}
                onClick={() => handleStartEdit(drawerReq)}
              >
                编辑
              </Button>
              <Button
                type="default"
                icon={<ApartmentOutlined />}
                onClick={() => {
                  const projectId = drawerReq.projectId || drawerReq.projectName;
                  if (projectId) {
                    navigate(`/schemes?fromReq=${drawerReq.id}&projectId=${projectId}&reqTitle=${encodeURIComponent(drawerReq.title)}`);
                  }
                }}
              >
                创建方案
              </Button>
              <Button
                danger
                icon={<DeleteOutlined />}
                onClick={() => {
                  modal.confirm({
                    title: '确认删除',
                    content: `确认删除需求 "${drawerReq.title}"？此操作不可撤销。`,
                    onOk: () => deleteMutation.mutate(drawerReq.id),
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
        {drawerReq && (
          editingReq ? (
            /* ====== 编辑表单 ====== */
            <Form form={editForm} layout="vertical" style={{ marginTop: 8 }}>
              <Form.Item
                name="title"
                label="需求标题"
                rules={[{ required: true, message: '请输入需求标题' }, { min: 2, message: '标题至少2个字符' }]}
              >
                <Input placeholder="请输入需求标题" maxLength={200} showCount />
              </Form.Item>
              <Form.Item
                name="description"
                label="需求描述"
                rules={[{ required: true, message: '请输入需求描述' }]}
              >
                <Input.TextArea rows={5} placeholder="请输入需求描述" maxLength={2000} showCount />
              </Form.Item>
              <Form.Item
                name="priority"
                label="优先级"
                rules={[{ required: true, message: '请选择优先级' }]}
              >
                <Select
                  options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
                    label: val.label,
                    value: key,
                  }))}
                />
              </Form.Item>
              <Form.Item name="storyPoints" label="故事点">
                <Select
                  placeholder="选择故事点"
                  allowClear
                  options={[1, 2, 3, 5, 8, 13, 21].map((n) => ({
                    label: `${n}`,
                    value: n,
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
              <Form.Item name="epicId" label="关联 Epic">
                <Select
                  placeholder="选择 Epic（可选）"
                  allowClear
                  options={epics.map((e) => ({
                    label: e.title,
                    value: e.id,
                  }))}
                  notFoundContent={
                    epics.length === 0 ? '暂无 Epic' : '无匹配 Epic'
                  }
                />
              </Form.Item>
              <div style={{ textAlign: 'right', marginTop: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <kbd className="bg-subtle" style={{ border: '1px solid #d9d9d9', borderRadius: 3, padding: '0 4px' }}>Ctrl+Enter</kbd> 快捷保存
                </Text>
              </div>
            </Form>
          ) : (
          /* ====== 查看详情 ====== */
          <div>
            <Title level={4} style={{ marginBottom: 16 }}>{drawerReq.title}</Title>

            {/* 标签区域 */}
            <div style={{ marginBottom: 20, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <Tag color={STATUS_CONFIG[drawerReq.status as RequirementStatus]?.color || '#8c8c8c'} style={{ fontSize: 13, padding: '2px 10px' }}>
                {STATUS_CONFIG[drawerReq.status as RequirementStatus]?.label || drawerReq.status}
              </Tag>
              <Tag color={PRIORITY_CONFIG[drawerReq.priority as RequirementPriority]?.color || '#8c8c8c'} style={{ fontSize: 13, padding: '2px 10px' }}>
                {PRIORITY_CONFIG[drawerReq.priority as RequirementPriority]?.label || drawerReq.priority}优先级
              </Tag>
              {drawerReq.storyPoints != null && (
                <Tag color="purple" style={{ fontSize: 13, padding: '2px 10px' }}>
                  {drawerReq.storyPoints} 故事点
                </Tag>
              )}
              {requirementDetail?.epic && (
                <Tag color={requirementDetail.epic.color || 'blue'} style={{ fontSize: 13, padding: '2px 10px' }}>
                  {requirementDetail.epic.title}
                </Tag>
              )}
              {drawerReq.tags && drawerReq.tags.length > 0 && drawerReq.tags.map((tag) => (
                <Tag key={tag} color="cyan" style={{ fontSize: 13, padding: '2px 10px' }}>
                  {tag}
                </Tag>
              ))}
            </div>

            {/* 元信息 */}
            <Card size="small" style={{ marginBottom: 20, borderRadius: 6 }} className="bg-subtle">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px' }}>
                <div>
                  <Text type="secondary">创建人</Text>
                  <br />
                  <Text strong>{drawerReq.creator?.username || '未知'}</Text>
                </div>
                <div>
                  <Text type="secondary">审核人</Text>
                  <br />
                  <Text strong>{requirementDetail?.reviewer?.username || drawerReq.reviewer?.username || '未指定'}</Text>
                </div>
                <div>
                  <Text type="secondary">创建日期</Text>
                  <br />
                  <Text strong>{dayjs(drawerReq.createdAt).format('YYYY-MM-DD HH:mm')}</Text>
                </div>
                <div>
                  <Text type="secondary">所属项目</Text>
                  <br />
                  <Text strong>{requirementDetail?.project?.name || drawerReq.projectName || '未知'}</Text>
                </div>
              </div>
            </Card>

            {/* 审核意见 */}
            {drawerReq.reviewNote && (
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
                  {drawerReq.reviewNote}
                </Paragraph>
              </Card>
            )}

            {/* 需求描述 */}
            <Card
              size="small"
              title={<Text strong>需求描述</Text>}
              style={{ marginBottom: 20, borderRadius: 6 }}
            >
              <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap', minHeight: 40 }}>
                {drawerReq.description || '暂无描述'}
              </Paragraph>
            </Card>

            {/* 关联任务 */}
            {detailLoading ? (
              <Card size="small" style={{ borderRadius: 6 }}>
                <Skeleton active paragraph={{ rows: 4 }} />
              </Card>
            ) : (
              <Card
                size="small"
                title={
                  <Text strong>
                    关联任务 ({requirementDetail?.tasks?.length ?? 0})
                  </Text>
                }
                style={{ borderRadius: 6, marginBottom: 20 }}
              >
                {requirementDetail?.tasks && requirementDetail.tasks.length > 0 ? (
                  <Table
                    rowKey="id"
                    dataSource={requirementDetail.tasks}
                    size="small"
                    pagination={false}
                    columns={[
                      { title: '任务名称', dataIndex: 'title', key: 'title', ellipsis: true },
                      {
                        title: '状态', dataIndex: 'status', key: 'status', width: 80,
                        render: (s: string) => {
                          const labelMap: Record<string, string> = { todo: '待办', in_progress: '进行中', done: '已完成', blocked: '阻塞' };
                          const colorMap: Record<string, string> = { todo: '#8c8c8c', in_progress: '#0891b2', done: '#52c41a', blocked: '#ff4d4f' };
                          return <Tag color={colorMap[s] || '#8c8c8c'}>{labelMap[s] || s}</Tag>;
                        },
                      },
                      {
                        title: '优先级', dataIndex: 'priority', key: 'priority', width: 70,
                        render: (p: string) => {
                          const labelMap: Record<string, string> = { low: '低', medium: '中', high: '高', critical: '紧急' };
                          const colorMap: Record<string, string> = { low: '#8c8c8c', medium: '#0891b2', high: '#fa8c16', critical: '#ff4d4f' };
                          return <Tag color={colorMap[p]}>{labelMap[p]}</Tag>;
                        },
                      },
                      {
                        title: '指派人', key: 'assignees', width: 120,
                        render: (_: unknown, r: any) =>
                          r.assignees?.map((a: any) => a.user.username).join(', ') || '-',
                      },
                      {
                        title: '进度', dataIndex: 'progress', key: 'progress', width: 100,
                        render: (v: number) => `${v ?? 0}%`,
                      },
                    ]}
                  />
                ) : (
                  <Empty description="暂无关联任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                )}
              </Card>
            )}

            {/* 关联方案 */}
            <Card
              size="small"
              title={
                <Space>
                  <ApartmentOutlined />
                  <Text strong>关联方案 ({linkedSchemes.length})</Text>
                </Space>
              }
              style={{ borderRadius: 6 }}
            >
              {linkedSchemes.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {linkedSchemes.map((scheme: any) => {
                    const statusMap: Record<string, { label: string; color: string }> = {
                      draft: { label: '草稿', color: '#8c8c8c' },
                      submitted: { label: '已提交', color: '#0891b2' },
                      reviewing: { label: '审核中', color: '#fa8c16' },
                      approved: { label: '已通过', color: '#52c41a' },
                      revision_needed: { label: '需修改', color: '#ff4d4f' },
                    };
                    const cfg = statusMap[scheme.status] || { label: scheme.status, color: '#8c8c8c' };
                    return (
                      <Card
                        key={scheme.id}
                        size="small"
                        hoverable
                        style={{ borderRadius: 6, cursor: 'pointer' }}
                        onClick={() => navigate(`/schemes/${scheme.id}?fromReq=${drawerReq.id}`)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Space>
                            <Tag color={cfg.color}>{cfg.label}</Tag>
                            <Text strong>{scheme.title}</Text>
                          </Space>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {dayjs(scheme.updatedAt).format('YYYY-MM-DD HH:mm')}
                          </Text>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <Empty
                  description="暂无关联方案"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                >
                  <Button
                    type="primary"
                    size="small"
                    icon={<PlusCircleOutlined />}
                    onClick={() => {
                      const projectId = drawerReq.projectId || drawerReq.projectName;
                      if (projectId) {
                        navigate(`/schemes?fromReq=${drawerReq.id}&projectId=${projectId}&reqTitle=${encodeURIComponent(drawerReq.title)}`);
                      }
                    }}
                  >
                    创建方案
                  </Button>
                </Empty>
              )}
            </Card>
          </div>
        ))}
      </Drawer>
      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={createForm} style={{ display: 'none' }} />
      <Form form={editForm} style={{ display: 'none' }} />

      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)((requirements || []) as unknown as Record<string, unknown>[], [])}
        totalCount={(requirements || []).length}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default RequirementListPage;