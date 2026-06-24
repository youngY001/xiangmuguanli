import React, { type FC, useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  Card, Table, Button, Modal, Form, InputNumber, Input, Select, Tag, Progress,
  Space, Typography, DatePicker, Row, Col, Empty, Skeleton, Tooltip,
  Alert, Segmented, Descriptions, Dropdown, Checkbox, Popover, Divider,
  Timeline, ColorPicker, Switch,
} from 'antd';
import type { TableRowSelection } from 'antd/es/table/interface';
import type { MenuProps } from 'antd';
import {
  PlusOutlined, EditOutlined, DollarOutlined, DownloadOutlined,
  WarningOutlined, FilterOutlined, DeleteOutlined, EyeOutlined,
  UndoOutlined, ClearOutlined, CopyOutlined, SearchOutlined,
  ReloadOutlined, ColumnHeightOutlined, UpOutlined, DownOutlined,
  SettingOutlined, FireOutlined, ClockCircleOutlined,
  TagOutlined, HistoryOutlined, SyncOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';
import LazyChart from '@/components/ui/LazyChart';
import dayjs from 'dayjs';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';
import AnimatedCounter from '@/components/ui/AnimatedCounter';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

// ============ 类型 ============

interface BudgetCategoryItem { id: string; budgetId: string; name: string; color: string; sortOrder: number; }
interface AuditLogItem { id: string; userId: string; action: string; entityType: string; entityId: string; entityName: string | null; changes: Record<string, { old: unknown; new: unknown }> | null; createdAt: string; user: { id: string; username: string; avatar: string | null }; }

interface BudgetData {
  budget: { id: string; totalBudget: number; laborRate: number | null; name: string | null; description: string | null } | null;
  totalBudget: number; totalCost: number; laborCost: number; materialCost: number; otherCost: number;
  remaining: number; percentage: number;
  costEntries: CostEntryItem[];
  categories: BudgetCategoryItem[];
}

interface CostEntryItem {
  id: string; category: string; categoryId: string | null;
  description: string; amount: number; date: string;
  timeEntryId: string | null; createdById: string;
  isRecurring: boolean; recurringInterval: string | null; lastRecurredAt: string | null;
  createdAt?: string;
  createdBy: { id: string; username: string; avatar: string | null };
  categoryRel: { id: string; name: string; color: string } | null;
  timeEntry: { id: string; hours: number; description: string | null; date: string; taskId: string } | null;
}

interface TrendItem {
  month: string;
  labor: number;
  material: number;
  other: number;
  total: number;
  cumulative: number;
  budgetLine: number;
}

// ============ 常量 ============

const categoryLabels: Record<string, string> = { labor: '人力成本', material: '材料成本', other: '其他成本' };
const categoryTagColors: Record<string, string> = { labor: 'blue', material: 'orange', other: 'purple' };
const ALERT_THRESHOLD = 80;

function resolveCategoryLabel(cat: string): string { return categoryLabels[cat] || cat; }
function getCatColor(entry: CostEntryItem): string { return entry.categoryRel?.color || { labor: '#0891b2', material: '#fa8c16', other: '#9333ea' }[entry.category] || '#8c8c8c'; }

// ============ 组件 ============

const BudgetPage: FC = () => {
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get('projectId');
  const queryClient = useQueryClient();

  // 核心状态
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(() => {
    // 优先级: URL参数 > localStorage > null
    if (projectId) return projectId;
    try { return localStorage.getItem('budget-last-project'); } catch { return null; }
  });

  // ============ 数据获取 ============

  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<any[]>>('/api/projects?pageSize=100');
      return (res.data.data || []) as Array<{ id: string; name: string }>;
    },
  });

  // 持久化最后选择的项目 & 验证项目ID有效性
  useEffect(() => {
    if (selectedProjectId) {
      try { localStorage.setItem('budget-last-project', selectedProjectId); } catch { /* ignore */ }
    }
  }, [selectedProjectId]);

  // 验证选中的项目是否存在于项目列表中
  useEffect(() => {
    if (projects && selectedProjectId) {
      const projectExists = projects.some((p: { id: string }) => p.id === selectedProjectId);
      if (!projectExists) {
        setSelectedProjectId(null);
      }
    }
  }, [projects, selectedProjectId]);

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [costEntryModalOpen, setCostEntryModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CostEntryItem | null>(null);
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<CostEntryItem | null>(null);

  // 筛选状态
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [quickFilter, setQuickFilter] = useState<string | null>(null);
  const [trendMonths, setTrendMonths] = useState<number>(6);

  // 批量选择状态
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [batchDeleteModalOpen, setBatchDeleteModalOpen] = useState(false);

  // 搜索 & 数据新鲜度
  const [searchText, setSearchText] = useState('');
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);

  // 右键上下文菜单
  const [contextTarget, setContextTarget] = useState<CostEntryItem | null>(null);

  // 视图控制
  const [tableSize, setTableSize] = useState<'small' | 'middle' | 'large'>('small');
  const [trendCollapsed, setTrendCollapsed] = useState(false);
  const [pieCollapsed, setPieCollapsed] = useState(false);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);

  // 行内编辑
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditField, setInlineEditField] = useState<'description' | 'amount' | null>(null);
  const [inlineEditValue, setInlineEditValue] = useState('');
  const [inlineEditLoading, setInlineEditLoading] = useState(false);

  // 分页
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [entryTotal, setEntryTotal] = useState(0);

  // 分类管理
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<BudgetCategoryItem | null>(null);
  const [categoryForm] = Form.useForm<{ name: string; color: string }>();

  // 审计日志
  const [auditLogOpen, setAuditLogOpen] = useState(false);

  // 表单
  const [budgetForm] = Form.useForm();
  const [costEntryForm] = Form.useForm();
  const [editingBudget, setEditingBudget] = useState(false);
  const [editingCostEntry, setEditingCostEntry] = useState<CostEntryItem | null>(null);

  // 数据是否已加载（用于控制数字动画）
  const [dataReady, setDataReady] = useState(false);

  const { data: budgetData, isLoading, error: budgetError, refetch: refetchBudget } = useQuery({
    queryKey: ['budget', selectedProjectId, currentPage, pageSize],
    queryFn: async () => {
      if (!selectedProjectId) return null;
      const res = await api.get<ApiResponse<BudgetData & { pagination: { total: number } }>>(
        `/api/projects/${selectedProjectId}/budget?page=${currentPage}&pageSize=${pageSize}`
      );
      const d = res.data.data;
      if (d?.pagination) setEntryTotal(d.pagination.total);
      return d;
    },
    enabled: !!selectedProjectId,
    staleTime: 30_000, // 30秒内不重复请求
  });

  const { data: trendData } = useQuery({
    queryKey: ['budget-trend', budgetData?.budget?.id, trendMonths],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ trend: TrendItem[]; totalBudget: number }>>(
        `/api/budgets/${budgetData!.budget!.id}/trend?months=${trendMonths}`
      );
      return res.data.data;
    },
    enabled: !!budgetData?.budget?.id,
    staleTime: 60_000,
  });

  // 数据加载完成后标记，触发数字动画；记录更新时间
  useEffect(() => {
    if (!isLoading && budgetData) {
      const timer = setTimeout(() => setDataReady(true), 100);
      setLastUpdate(Date.now());
      return () => clearTimeout(timer);
    }
    setDataReady(false);
  }, [isLoading, budgetData]);

  // ============ 统计卡片 ============

  const statCards = useMemo(() => {
    if (!budgetData) return null;
    return [
      { title: '总预算', rawValue: budgetData.totalBudget || 0, color: '#0891b2', prefix: '¥', isInt: true, duration: 1000 },
      { title: '已花费', rawValue: budgetData.totalCost || 0, color: '#cf1322', prefix: '¥', isInt: true, duration: 800 },
      {
        title: '剩余预算', rawValue: Math.abs(budgetData.remaining || 0), color: isOverBudget ? '#cf1322' : '#3f8600',
        prefix: isOverBudget ? '-¥' : '¥', isInt: true, duration: 800,
      },
      {
        title: '预算使用率', rawValue: Math.min(budgetData.percentage || 0, 100), color: isOverBudget ? '#cf1322' : isNearLimit ? '#fa8c16' : '#0891b2',
        suffix: '%', isInt: false, duration: 600,
      },
    ];
  }, [budgetData, isOverBudget, isNearLimit]);

  const budgetMutation = useMutation({
    mutationFn: async (values: { totalBudget: number; laborRate?: number; name?: string; description?: string }) => {
      if (budgetData?.budget) {
        return api.put(`/api/budgets/${budgetData.budget.id}`, values);
      }
      return api.post(`/api/projects/${selectedProjectId}/budget`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setBudgetModalOpen(false);
      budgetForm.resetFields();
      setDataReady(false);
      toast.success(budgetData?.budget ? '预算已更新' : '预算已设置');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.error?.message || '操作失败，请重试');
    },
  });

  // 乐观更新用缓存快照
  const budgetCacheRef = useRef<BudgetData | null>(null);

  const costEntryMutation = useMutation({
    mutationFn: async (values: { category: string; description: string; amount: number; date: string }) => {
      if (editingCostEntry) {
        return api.put(`/api/cost-entries/${editingCostEntry.id}`, values);
      }
      return api.post(`/api/budgets/${budgetData!.budget!.id}/cost-entries`, values);
    },
    onMutate: async () => {
      // 保存当前缓存快照用于回滚
      const previous = queryClient.getQueryData<BudgetData>(['budget', selectedProjectId]);
      if (previous) budgetCacheRef.current = previous;
      return { previous };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setCostEntryModalOpen(false);
      costEntryForm.resetFields();
      setEditingCostEntry(null);
      setDataReady(false);
      budgetCacheRef.current = null;
      toast.success(editingCostEntry ? '成本条目已更新' : '成本条目已添加');
    },
    onError: (error: any, _variables, context) => {
      // 回滚缓存
      if (context?.previous) {
        queryClient.setQueryData(['budget', selectedProjectId], context.previous);
      }
      const msg = error?.response?.data?.error?.message;
      if (error?.code === 'ERR_NETWORK') {
        toast.error('网络连接失败，请检查网络后重试');
      } else if (error?.response?.status === 409) {
        toast.error('数据冲突，请刷新后重试');
      } else {
        toast.error(msg || '操作失败，请重试');
      }
    },
  });

  // ============ 删除（带撤销） ============

  const deletedEntryRef = useRef<CostEntryItem | null>(null);

  const deleteEntryMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/cost-entries/${id}`),
    onMutate: async (id) => {
      const previous = queryClient.getQueryData<BudgetData>(['budget', selectedProjectId]);
      // 乐观移除：立即从列表删除
      if (previous) {
        queryClient.setQueryData<BudgetData>(['budget', selectedProjectId], {
          ...previous,
          costEntries: previous.costEntries.filter((e) => e.id !== id),
          totalCost: previous.totalCost - (previous.costEntries.find((e) => e.id === id)?.amount || 0),
        });
      }
      return { previous };
    },
    onSuccess: (_data, id) => {
      const entry = budgetData?.costEntries.find((e) => e.id === id);
      if (entry) deletedEntryRef.current = entry;

      queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setDeleteModalOpen(false);
      setDeleteTarget(null);
      setDataReady(false);

      toast.success(
        <span>
          成本条目已删除
          <Button type="link" size="small" icon={<UndoOutlined />}
            style={{ marginLeft: 8, padding: 0 }}
            onClick={() => handleUndoDelete()}>撤销</Button>
        </span>,
        { duration: 5000 }
      );
    },
    onError: (error: any, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['budget', selectedProjectId], context.previous);
      }
      if (error?.code === 'ERR_NETWORK') {
        toast.error('网络连接失败，删除未完成，请检查网络后重试');
      } else {
        toast.error(error?.response?.data?.error?.message || '删除失败，请重试');
      }
    },
  });

  const undoDeleteMutation = useMutation({
    mutationFn: async (entry: CostEntryItem) => {
      return api.post(`/api/cost-entries/${entry.id}/restore`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      deletedEntryRef.current = null;
      setDataReady(false);
      toast.success('已撤销删除');
    },
    onError: () => toast.error('撤销失败，请重试'),
  });

  const handleUndoDelete = useCallback(() => {
    if (deletedEntryRef.current) {
      undoDeleteMutation.mutate(deletedEntryRef.current);
      toast.dismiss();
    }
  }, [undoDeleteMutation]);

  // ============ 批量删除 ============

  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.delete(`/api/cost-entries/${id}`)));
    },
    onSuccess: (_data, ids) => {
      queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setBatchDeleteModalOpen(false);
      setSelectedRowKeys([]);
      setDataReady(false);
      toast.success(`已批量删除 ${ids.length} 条记录`);
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.error?.message || '批量删除失败');
    },
  });

  // ============ 审计日志 ============

  const { data: auditLogs } = useQuery<AuditLogItem[]>({
    queryKey: ['budget-audit', budgetData?.budget?.id],
    queryFn: async () => {
      const res = await api.get<ApiResponse<AuditLogItem[]>>(`/api/budgets/${budgetData!.budget!.id}/audit-logs`);
      return res.data.data;
    },
    enabled: !!budgetData?.budget?.id && auditLogOpen,
  });

  // ============ 分类管理 ============

  const categoryMutation = useMutation({
    mutationFn: async (values: { name: string; color: string }) => {
      if (editingCategory) {
        return api.put(`/api/budgets/${budgetData!.budget!.id}/categories/${editingCategory.id}`, values);
      }
      return api.post(`/api/budgets/${budgetData!.budget!.id}/categories`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
      setCategoryModalOpen(false); categoryForm.resetFields(); setEditingCategory(null);
      toast.success(editingCategory ? '分类已更新' : '分类已添加');
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.error?.message || '操作失败');
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/budgets/${budgetData!.budget!.id}/categories/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
      toast.success('分类已删除');
    },
    onError: (error: any) => toast.error(error?.response?.data?.error?.message || '删除失败'),
  });

  // ============ 导出 ============

  const handleExport = useCallback(async () => {
    if (!budgetData?.budget?.id) return;
    try {
      const res = await api.get(`/api/budgets/${budgetData.budget.id}/export`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `budget-${budgetData.budget.id}-${dayjs().format('YYYY-MM-DD')}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('导出成功');
    } catch {
      toast.error('导出失败，请重试');
    }
  }, [budgetData?.budget?.id]);

  // ============ 键盘快捷键 ============

  const hasAnyModalOpen = budgetModalOpen || costEntryModalOpen || deleteModalOpen || batchDeleteModalOpen || detailDrawerOpen;

  useKeyboardShortcuts({
    onCloseModal: useCallback(() => {
      if (detailDrawerOpen) { setDetailDrawerOpen(false); return; }
      if (costEntryModalOpen) { setCostEntryModalOpen(false); setEditingCostEntry(null); return; }
      if (deleteModalOpen) { setDeleteModalOpen(false); setDeleteTarget(null); return; }
      if (batchDeleteModalOpen) { setBatchDeleteModalOpen(false); return; }
      if (budgetModalOpen) { setBudgetModalOpen(false); return; }
    }, [detailDrawerOpen, costEntryModalOpen, deleteModalOpen, batchDeleteModalOpen, budgetModalOpen]),
    onOpenCreateTask: useCallback(() => {
      if (hasAnyModalOpen || !budgetData?.budget) return;
      setEditingCostEntry(null);
      costEntryForm.resetFields();
      costEntryForm.setFieldsValue({ date: dayjs() });
      setCostEntryModalOpen(true);
    }, [hasAnyModalOpen, budgetData?.budget, costEntryForm]),
  });

  // ============ 快捷筛选 ============

  const handleQuickFilter = useCallback((key: string | null) => {
    setQuickFilter(key);
    const now = dayjs();
    switch (key) {
      case 'thisMonth':
        setDateRange([now.startOf('month'), now.endOf('month')]);
        break;
      case 'thisQuarter':
        setDateRange([now.startOf('quarter'), now.endOf('quarter')]);
        break;
      case 'last30':
        setDateRange([now.subtract(30, 'day'), now]);
        break;
      case 'labor':
      case 'material':
      case 'other':
        setCategoryFilter(key);
        setDateRange(null);
        break;
      default:
        setDateRange(null);
        setCategoryFilter(null);
    }
  }, []);

  // 复制条目
  const handleCopyEntry = useCallback((record: CostEntryItem) => {
    setEditingCostEntry(null);
    costEntryForm.setFieldsValue({
      category: record.category,
      description: `${record.description} (副本)`,
      amount: record.amount,
      date: dayjs(),
    });
    setCostEntryModalOpen(true);
  }, [costEntryForm]);

  // 右键菜单项
  const contextMenuItems = useMemo((): MenuProps['items'] => [
    { key: 'view', label: '查看详情', icon: <EyeOutlined /> },
    { key: 'edit', label: '编辑', icon: <EditOutlined /> },
    { key: 'copy', label: '复制条目', icon: <CopyOutlined /> },
    { type: 'divider' },
    { key: 'delete', label: '删除', icon: <DeleteOutlined />, danger: true },
  ], []);

  const handleContextMenuAction = useCallback((key: string) => {
    if (!contextTarget) return;
    switch (key) {
      case 'view': setDetailTarget(contextTarget); setDetailDrawerOpen(true); break;
      case 'edit':
        setEditingCostEntry(contextTarget);
        costEntryForm.setFieldsValue({
          category: contextTarget.category, description: contextTarget.description,
          amount: contextTarget.amount, date: dayjs(contextTarget.date),
        });
        setCostEntryModalOpen(true);
        break;
      case 'copy': handleCopyEntry(contextTarget); break;
      case 'delete': setDeleteTarget(contextTarget); setDeleteModalOpen(true); break;
    }
  }, [contextTarget, costEntryForm, handleCopyEntry]);

  // 手动刷新
  const handleRefresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
    queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
    setDataReady(false);
    toast.success('数据已刷新');
  }, [queryClient, selectedProjectId]);

  // ============ 行内编辑 ============

  const inlineEditMutation = useMutation({
    mutationFn: async ({ id, ...values }: { id: string; description?: string; amount?: number }) =>
      api.put(`/api/cost-entries/${id}`, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', selectedProjectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setInlineEditId(null);
      setInlineEditField(null);
      setInlineEditLoading(false);
      setDataReady(false);
      toast.success('已更新');
    },
    onError: (error: any) => {
      setInlineEditLoading(false);
      if (error?.code === 'ERR_NETWORK') {
        toast.error('网络连接失败，编辑未保存');
      } else {
        toast.error(error?.response?.data?.error?.message || '更新失败');
      }
    },
  });

  const startInlineEdit = useCallback((record: CostEntryItem, field: 'description' | 'amount') => {
    setInlineEditId(record.id);
    setInlineEditField(field);
    setInlineEditValue(field === 'amount' ? String(record.amount) : record.description);
  }, []);

  const commitInlineEdit = useCallback(() => {
    if (!inlineEditId || !inlineEditField) return;
    setInlineEditLoading(true);
    if (inlineEditField === 'amount') {
      const amount = parseFloat(inlineEditValue);
      if (isNaN(amount) || amount < 0) {
        toast.error('请输入有效金额');
        setInlineEditLoading(false);
        return;
      }
      inlineEditMutation.mutate({ id: inlineEditId, amount });
    } else {
      if (!inlineEditValue.trim()) {
        toast.error('描述不能为空');
        setInlineEditLoading(false);
        return;
      }
      inlineEditMutation.mutate({ id: inlineEditId, description: inlineEditValue.trim() });
    }
  }, [inlineEditId, inlineEditField, inlineEditValue, inlineEditMutation]);

  const cancelInlineEdit = useCallback(() => {
    setInlineEditId(null);
    setInlineEditField(null);
    setInlineEditValue('');
    setInlineEditLoading(false);
  }, []);

  // ============ 行选择配置 ============

  const rowSelection: TableRowSelection<CostEntryItem> = useMemo(() => ({
    selectedRowKeys,
    onChange: (keys) => setSelectedRowKeys(keys),
    selections: [
      Table.SELECTION_ALL,
      Table.SELECTION_INVERT,
      Table.SELECTION_NONE,
    ],
  }), [selectedRowKeys]);

  // ============ 图表配置 ============

  const pieOption = useMemo(() => {
    if (!budgetData) return {};
    return {
      tooltip: { trigger: 'item' as const, formatter: '{b}: ¥{c} ({d}%)' },
      legend: { bottom: '0%' },
      series: [{
        name: '成本分布', type: 'pie' as const,
        radius: ['50%', '75%'], avoidLabelOverlap: false,
        itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' }, scaleSize: 8 },
        animationDuration: 1000,
        animationEasing: 'cubicOut' as const,
        data: [
          { value: budgetData.laborCost, name: '人力成本', itemStyle: { color: '#0891b2' } },
          { value: budgetData.materialCost, name: '材料成本', itemStyle: { color: '#fa8c16' } },
          { value: budgetData.otherCost, name: '其他成本', itemStyle: { color: '#9333ea' } },
        ].filter(d => d.value > 0),
      }],
    };
  }, [budgetData]);

  const trendOption = useMemo(() => {
    if (!trendData?.trend?.length) return {};
    const months = trendData.trend.map((t) => t.month);
    return {
      animationDuration: 800,
      tooltip: {
        trigger: 'axis' as const,
        formatter: (params: any[]) => {
          let r = `<strong>${params[0]?.axisValue}</strong><br/>`;
          params.forEach((p: any) => {
            if (p.seriesName !== '预算线') r += `${p.marker} ${p.seriesName}: ¥${p.value.toLocaleString()}<br/>`;
          });
          const bp = params.find((p: any) => p.seriesName === '预算线');
          if (bp) r += `${bp.marker} 预算上限: ¥${bp.value.toLocaleString()}`;
          return r;
        },
      },
      legend: { data: ['人力成本', '材料成本', '其他成本', '累计成本', '预算线'], bottom: '0%' },
      grid: { left: '3%', right: '4%', bottom: '12%', top: '8%', containLabel: true },
      xAxis: { type: 'category' as const, data: months, axisLabel: { rotate: 30, fontSize: 11 } },
      yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => `¥${(v / 1000).toFixed(0)}k` } },
      series: [
        { name: '人力成本', type: 'bar', stack: 'cost', data: trendData.trend.map((t) => t.labor), itemStyle: { color: '#0891b2' }, barWidth: '50%' },
        { name: '材料成本', type: 'bar', stack: 'cost', data: trendData.trend.map((t) => t.material), itemStyle: { color: '#fa8c16' } },
        { name: '其他成本', type: 'bar', stack: 'cost', data: trendData.trend.map((t) => t.other), itemStyle: { color: '#9333ea', borderRadius: [4, 4, 0, 0] } },
        { name: '累计成本', type: 'line', data: trendData.trend.map((t) => t.cumulative), smooth: true, lineStyle: { color: '#cf1322', width: 2 }, itemStyle: { color: '#cf1322' }, symbol: 'circle', symbolSize: 6 },
        { name: '预算线', type: 'line', data: trendData.trend.map((t) => t.budgetLine), lineStyle: { color: '#52c41a', width: 2, type: 'dashed' as const }, itemStyle: { color: '#52c41a' }, symbol: 'none' },
      ],
    };
  }, [trendData]);

  // ============ 表格列 ============

  const columns = useMemo(() => [
    {
      title: '分类', dataIndex: 'category', key: 'category', width: 100,
      render: (_: string, record: CostEntryItem) => (
        <Tag color={getCatColor(record)}>
          {record.categoryRel?.name || resolveCategoryLabel(record.category)}
          {record.isRecurring && <SyncOutlined style={{ marginLeft: 4, fontSize: 10 }} spin />}
        </Tag>
      ),
    },
    {
      title: '描述', dataIndex: 'description', key: 'description', ellipsis: true,
      render: (v: string, record: CostEntryItem) => {
        if (inlineEditId === record.id && inlineEditField === 'description') {
          return (
            <Input
              size="small"
              value={inlineEditValue}
              onChange={(e) => setInlineEditValue(e.target.value)}
              onPressEnter={commitInlineEdit}
              onBlur={cancelInlineEdit}
              onKeyDown={(e) => { if (e.key === 'Escape') cancelInlineEdit(); }}
              autoFocus
              suffix={inlineEditLoading ? <span style={{ fontSize: 11, color: '#999' }}>保存中...</span> : <Text type="secondary" style={{ fontSize: 11 }}>Enter</Text>}
            />
          );
        }
        return <span onDoubleClick={() => startInlineEdit(record, 'description')}>{v}</span>;
      },
    },
    {
      title: '金额', dataIndex: 'amount', key: 'amount', width: 130,
      sorter: (a: CostEntryItem, b: CostEntryItem) => a.amount - b.amount,
      render: (v: number, record: CostEntryItem) => {
        if (inlineEditId === record.id && inlineEditField === 'amount') {
          return (
            <InputNumber
              size="small"
              value={parseFloat(inlineEditValue) || 0}
              onChange={(val) => setInlineEditValue(String(val || 0))}
              onPressEnter={commitInlineEdit}
              onBlur={cancelInlineEdit}
              onKeyDown={(e) => { if (e.key === 'Escape') cancelInlineEdit(); }}
              autoFocus
              style={{ width: 110 }}
              min={0}
              precision={2}
              prefix="¥"
            />
          );
        }
        return (
          <span onDoubleClick={() => startInlineEdit(record, 'amount')} style={{ cursor: 'text' }}>
            <Text strong style={{ color: '#cf1322' }}>¥{v.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</Text>
          </span>
        );
      },
    },
    {
      title: '日期', dataIndex: 'date', key: 'date', width: 120,
      sorter: (a: CostEntryItem, b: CostEntryItem) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      defaultSortOrder: 'descend' as const,
      render: (v: string) => dayjs(v).format('YYYY-MM-DD'),
    },
    {
      title: '关联工时', dataIndex: 'timeEntry', key: 'timeEntry', width: 100,
      render: (te: CostEntryItem['timeEntry']) => te ? (
        <Tooltip title={`${te.description || '无描述'} | 任务: ${te.taskId}`}>
          <Tag color="cyan">{te.hours}h</Tag>
        </Tooltip>
      ) : <Text type="secondary">-</Text>,
    },
    {
      title: '创建人', dataIndex: 'createdBy', key: 'createdBy', width: 90,
      render: (cb: CostEntryItem['createdBy']) => cb?.username || '-',
    },
    {
      title: '审批状态', dataIndex: 'status', key: 'status', width: 100,
      render: (status: string) => {
        const statusMap: Record<string, { label: string; color: string }> = {
          pending_approval: { label: '待审批', color: '#fa8c16' },
          approved: { label: '已通过', color: '#52c41a' },
          rejected: { label: '已驳回', color: '#ff4d4f' },
        };
        const cfg = statusMap[status] || { label: status || '未知', color: '#8c8c8c' };
        return <Tag color={cfg.color}>{cfg.label}</Tag>;
      },
    },
    {
      title: '操作', key: 'actions', width: 170, fixed: 'right' as const,
      render: (_: unknown, record: CostEntryItem) => (
        <Space size="small">
          <Tooltip title="查看详情">
            <Button type="link" size="small" icon={<EyeOutlined />}
              onClick={(e) => { e.stopPropagation(); setDetailTarget(record); setDetailDrawerOpen(true); }} />
          </Tooltip>
          <Tooltip title="编辑">
            <Button type="link" size="small" icon={<EditOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                setEditingCostEntry(record);
                costEntryForm.setFieldsValue({
                  category: record.category, description: record.description,
                  amount: record.amount, date: dayjs(record.date),
                });
                setCostEntryModalOpen(true);
              }} />
          </Tooltip>
          <Tooltip title="复制">
            <Button type="link" size="small" icon={<CopyOutlined />}
              onClick={(e) => { e.stopPropagation(); handleCopyEntry(record); }} />
          </Tooltip>
          <Tooltip title="删除">
            <Button type="link" size="small" danger icon={<DeleteOutlined />}
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(record); setDeleteModalOpen(true); }} />
          </Tooltip>
        </Space>
      ),
    },
  ], [costEntryForm, handleCopyEntry, inlineEditId, inlineEditField, inlineEditValue, inlineEditLoading, commitInlineEdit, cancelInlineEdit, startInlineEdit]);

  // 按隐藏列过滤
  const visibleColumns = useMemo(
    () => columns.filter((col) => !hiddenColumns.includes(String(col.key))),
    [columns, hiddenColumns]
  );

  // 列可见性 Popover 内容
  const columnVisibilityContent = useMemo(() => (
    <div style={{ minWidth: 150 }}>
      {columns.map((col) => {
        const key = String(col.key);
        if (key === 'actions') return null;
        return (
          <Checkbox
            key={key}
            checked={!hiddenColumns.includes(key)}
            onChange={(e) => {
              setHiddenColumns((prev) =>
                e.target.checked ? prev.filter((k) => k !== key) : [...prev, key]
              );
            }}
            style={{ display: 'block', marginBottom: 4 }}
          >
            {col.title as string}
          </Checkbox>
        );
      })}
    </div>
  ), [columns, hiddenColumns]);

  // ============ 过滤后数据 ============

  const filteredEntries = useMemo(() => {
    if (!budgetData?.costEntries) return [];
    let entries = budgetData.costEntries;
    if (searchText) {
      const lower = searchText.toLowerCase();
      entries = entries.filter((e) =>
        e.description.toLowerCase().includes(lower) ||
        categoryLabels[e.category]?.includes(searchText)
      );
    }
    if (dateRange) {
      entries = entries.filter((e) => {
        const d = dayjs(e.date);
        return d.isAfter(dateRange[0].startOf('day')) && d.isBefore(dateRange[1].endOf('day'));
      });
    }
    if (categoryFilter) {
      entries = entries.filter((e) => e.category === categoryFilter);
    }
    return entries;
  }, [budgetData, dateRange, categoryFilter, searchText]);

  // ============ 预警判断 ============

  const isOverBudget = budgetData ? budgetData.remaining < 0 : false;
  const isNearLimit = budgetData ? budgetData.percentage >= ALERT_THRESHOLD && budgetData.remaining >= 0 : false;
  const hasCostData = budgetData ? (budgetData.laborCost + budgetData.materialCost + budgetData.otherCost) > 0 : false;

  // ============ 燃尽预估 ============

  const burnRate = useMemo(() => {
    if (!trendData?.trend?.length || !budgetData) return null;
    const monthsWithData = trendData.trend.filter((t) => t.total > 0);
    if (monthsWithData.length === 0) return null;
    const avgMonthly = monthsWithData.reduce((sum, t) => sum + t.total, 0) / monthsWithData.length;
    if (avgMonthly <= 0 || budgetData.remaining <= 0) return null;
    const estimatedMonths = budgetData.remaining / avgMonthly;
    const estimatedDays = Math.round(estimatedMonths * 30);
    return {
      avgMonthly: Math.round(avgMonthly * 100) / 100,
      estimatedMonths: Math.round(estimatedMonths * 10) / 10,
      estimatedDays,
      dailyBurn: Math.round((avgMonthly / 30) * 100) / 100,
    };
  }, [trendData, budgetData]);

  // ============ 快捷筛选标签 ============

  const quickFilterTags = [
    { key: 'thisMonth', label: '本月' },
    { key: 'thisQuarter', label: '本季度' },
    { key: 'last30', label: '近30天' },
    { key: 'labor', label: '人力成本' },
    { key: 'material', label: '材料成本' },
    { key: 'other', label: '其他成本' },
  ];

  // ============ 渲染 ============

  return (
    <div className="budget-page page-fade-in">
      {/* 页面标题 */}
      <div className="budget-page-header">
        <Title level={3} style={{ margin: 0 }}>
          <DollarOutlined style={{ marginRight: 8 }} />成本管理
        </Title>
        {budgetData?.budget && (
          <Space>
            <Segmented
              size="small"
              value={trendMonths}
              onChange={(val) => setTrendMonths(val as number)}
              options={[
                { label: '近3月', value: 3 },
                { label: '近6月', value: 6 },
                { label: '近12月', value: 12 },
              ]}
            />
            <Button icon={<DownloadOutlined />} onClick={handleExport}>
              导出CSV
            </Button>
          </Space>
        )}
      </div>

      {/* 项目选择器 */}
      <Card className="budget-project-selector" style={{ marginBottom: 16 }}>
        <Space>
          <Text strong>选择项目：</Text>
          <Select
            style={{ width: 280 }}
            placeholder="请选择项目"
            value={selectedProjectId}
            onChange={(val) => {
              setSelectedProjectId(val);
              setDateRange(null);
              setCategoryFilter(null);
              setQuickFilter(null);
              setSelectedRowKeys([]);
            }}
            options={projects?.map((p: { id: string; name: string }) => ({ label: p.name, value: p.id })) || []}
            allowClear
            showSearch
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            labelRender={(option) => {
              const project = projects?.find((p: { id: string }) => p.id === option?.value);
              return <span>{project?.name || option?.label || option?.value}</span>;
            }}
          />
        </Space>
      </Card>

      {/* 空项目提示 */}
      {!selectedProjectId ? (
        <Card className="budget-empty-card">
          <Empty description="请先选择一个项目以查看成本管理数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        </Card>
      ) : budgetError ? (
        <Card className="budget-error-card">
          <Empty
            description={
              <div>
                <Text type="danger">数据加载失败</Text>
                <br />
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {getErrorMessage(budgetError) || '请检查网络连接'}
                </Text>
              </div>
            }
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          >
            <Button type="primary" onClick={() => refetchBudget()}>重新加载</Button>
          </Empty>
        </Card>
      ) : isLoading ? (
        /* 骨架屏 */
        <div className="budget-skeleton">
          <Row gutter={16} style={{ marginBottom: 16 }}>
            {[1, 2, 3, 4].map((i) => (
              <Col span={6} key={`stat-skeleton-${i}`}>
                <Card><Skeleton active paragraph={{ rows: 1 }} title={{ width: '60%' }} /></Card>
              </Col>
            ))}
          </Row>
          <Card style={{ marginBottom: 16 }}>
            <Skeleton active paragraph={{ rows: 1 }} title={{ width: '30%' }} />
          </Card>
          <Row gutter={16}>
            <Col span={8}><Card><Skeleton active paragraph={{ rows: 4 }} /></Card></Col>
            <Col span={16}><Card><Skeleton active paragraph={{ rows: 6 }} /></Card></Col>
          </Row>
        </div>
      ) : (
        <>
          {/* 预算预警 */}
          {(isOverBudget || isNearLimit) && (
            <Alert
              type={isOverBudget ? 'error' : 'warning'}
              showIcon
              icon={<WarningOutlined />}
              title={isOverBudget ? '预算超支警告' : '预算预警'}
              description={
                isOverBudget
                  ? `当前已超出预算 ¥${Math.abs(budgetData!.remaining).toLocaleString()}，使用率已达 ${budgetData!.percentage}%，请及时关注成本控制。`
                  : `预算使用率已达 ${budgetData!.percentage}%，剩余 ¥${budgetData!.remaining.toLocaleString()}，建议关注后续支出。`
              }
              style={{ marginBottom: 16 }}
              closable
            />
          )}

          {/* 统计卡片（数字滚动动画） */}
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            {statCards?.map((card) => (
              <Col xs={24} sm={12} lg={6} key={card.title}>
                <Card
                  className={`budget-stat-card${card.title === '剩余预算' && isOverBudget ? ' is-over' : ''}${card.title === '预算使用率' && isNearLimit && !isOverBudget ? ' is-warn' : ''}`}
                  style={{ ['--stat-accent' as string]: card.color }}
                >
                  <div className="budget-stat-inner">
                    <Text type="secondary" className="budget-stat-title">{card.title}</Text>
                    <Text strong className="budget-stat-value" style={{ color: card.color }}>
                      <AnimatedCounter value={card.rawValue} duration={card.duration} prefix={card.prefix} suffix={card.suffix} enabled={dataReady} />
                    </Text>
                  </div>
                  {card.title === '预算使用率' && (
                    <Progress
                      percent={budgetData!.percentage}
                      size="small"
                      status={isOverBudget ? 'exception' : isNearLimit ? 'active' : 'normal'}
                      strokeColor={isOverBudget ? '#cf1322' : isNearLimit ? '#fa8c16' : '#0891b2'}
                      style={{ marginTop: 8 }}
                    />
                  )}
                </Card>
              </Col>
            ))}
          </Row>

          {/* 燃尽预估 */}
          {burnRate && !isOverBudget && budgetData!.remaining > 0 && (
            <Alert
              type="info"
              showIcon
              icon={<FireOutlined />}
              title={
                <Space size="middle">
                  <span>
                    <ClockCircleOutlined /> 预估剩余
                    <Text strong style={{ margin: '0 4px', color: '#0891b2' }}>{burnRate.estimatedDays}天</Text>
                    ({burnRate.estimatedMonths}个月)
                  </span>
                  <Text type="secondary">|</Text>
                  <span>
                    月均花费 <Text strong>¥{burnRate.avgMonthly.toLocaleString()}</Text>
                  </span>
                  <Text type="secondary">|</Text>
                  <span>
                    日均 <Text strong>¥{burnRate.dailyBurn.toLocaleString()}</Text>
                  </span>
                </Space>
              }
              style={{ marginBottom: 16 }}
            />
          )}

          {/* 操作工具栏 */}
          <Card className="budget-toolbar" style={{ marginBottom: 16, position: 'sticky', top: 0, zIndex: 10 }}>
            <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
              <Space wrap>
                <Button
                  type="primary"
                  icon={budgetData?.budget ? <EditOutlined /> : <PlusOutlined />}
                  onClick={() => {
                    if (budgetData?.budget) {
                      setEditingBudget(true);
                      budgetForm.setFieldsValue({
                        totalBudget: budgetData.budget.totalBudget,
                        laborRate: budgetData.budget.laborRate,
                        name: budgetData.budget.name,
                        description: budgetData.budget.description,
                      });
                    } else {
                      setEditingBudget(false);
                      budgetForm.resetFields();
                    }
                    setBudgetModalOpen(true);
                  }}
                >
                  {budgetData?.budget ? '编辑预算' : '设置预算'}
                </Button>
                {budgetData?.budget && (
                  <>
                    <Button icon={<PlusOutlined />} onClick={() => {
                      setEditingCostEntry(null);
                      costEntryForm.resetFields();
                      costEntryForm.setFieldsValue({ date: dayjs() });
                      setCostEntryModalOpen(true);
                    }}>
                      添加成本条目 <Text type="secondary" style={{ fontSize: 11 }}>Ctrl+N</Text>
                    </Button>
                    <Button icon={<DownloadOutlined />} onClick={handleExport}>导出CSV</Button>
                  </>
                )}
                {/* 表格密度切换 */}
                <Divider orientation="vertical" />
                <Segmented
                  size="small"
                  value={tableSize}
                  onChange={(val) => setTableSize(val as typeof tableSize)}
                  options={[
                    { value: 'small', icon: <ColumnHeightOutlined style={{ transform: 'scaleY(0.6)' }} /> },
                    { value: 'middle', icon: <ColumnHeightOutlined /> },
                  ]}
                  title="表格密度"
                />
              </Space>
              <Space>
                <Input
                  placeholder="搜索描述..."
                  prefix={<SearchOutlined />}
                  allowClear
                  size="small"
                  style={{ width: 180 }}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
                <Popover content={columnVisibilityContent} title="显示列" trigger="click" placement="bottomRight">
                  <Tooltip title="列可见性">
                    <Button size="small" type="text" icon={<SettingOutlined />} />
                  </Tooltip>
                </Popover>
                {lastUpdate && (
                  <Tooltip title={`上次更新: ${dayjs(lastUpdate).format('HH:mm:ss')}`}>
                    <Button
                      size="small"
                      type="text"
                      icon={<ReloadOutlined />}
                      onClick={handleRefresh}
                    >
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {dayjs(lastUpdate).format('HH:mm')}
                      </Text>
                    </Button>
                  </Tooltip>
                )}
              </Space>
            </Space>
            {budgetData?.budget?.name && (
              <Tag color="blue" style={{ marginLeft: 12 }}>{budgetData.budget.name}</Tag>
            )}
            {budgetData?.budget?.description && (
              <Text type="secondary" style={{ marginLeft: 8, maxWidth: 300 }} ellipsis={{ tooltip: true }}>
                {budgetData.budget.description}
              </Text>
            )}
          </Card>

          {/* 分类管理条 */}
          {budgetData?.categories && (
            <Card size="small" className="budget-category-bar" style={{ marginBottom: 16 }}>
              <Space wrap size={[4, 4]}>
                <Text type="secondary" style={{ marginRight: 4 }}>分类管理:</Text>
                {(budgetData.categories as BudgetCategoryItem[]).map((c) => (
                  <Tag
                    key={c.id}
                    closable
                    color={c.color}
                    onClose={(e) => { e.preventDefault(); deleteCategoryMutation.mutate(c.id); }}
                  >
                    <span
                      style={{ cursor: 'pointer' }}
                      onClick={() => { setEditingCategory(c); categoryForm.setFieldsValue(c); setCategoryModalOpen(true); }}
                    >{c.name}</span>
                  </Tag>
                ))}
                <Button size="small" type="dashed" icon={<TagOutlined />}
                  onClick={() => { setEditingCategory(null); categoryForm.resetFields(); setCategoryModalOpen(true); }}>
                  添加分类
                </Button>
                <Divider orientation="vertical" />
                <Button size="small" type="text" icon={<HistoryOutlined />}
                  onClick={() => setAuditLogOpen(true)}>
                  审计日志
                </Button>
              </Space>
            </Card>
          )}

          {/* 趋势图 */}
          {trendData?.trend?.length ? (
            <Card
              title="预算趋势"
              className="budget-trend-card"
              style={{ marginBottom: 16 }}
              extra={
                <Button type="text" size="small"
                  icon={trendCollapsed ? <DownOutlined /> : <UpOutlined />}
                  onClick={() => setTrendCollapsed(!trendCollapsed)}>
                  {trendCollapsed ? '展开' : '收起'}
                </Button>
              }
            >
              {!trendCollapsed && <LazyChart option={trendOption} style={{ height: 320 }} />}
            </Card>
          ) : null}

          {/* 成本分布 + 条目列表 */}
          <Row gutter={[16, 16]}>
            <Col xs={24} lg={8}>
              <Card
                title="成本分布"
                className="budget-pie-card"
                extra={
                  <Button type="text" size="small"
                    icon={pieCollapsed ? <DownOutlined /> : <UpOutlined />}
                    onClick={() => setPieCollapsed(!pieCollapsed)}>
                    {pieCollapsed ? '展开' : '收起'}
                  </Button>
                }
              >
                {!pieCollapsed && (hasCostData ? (
                  <LazyChart option={pieOption} style={{ height: 280 }} />
                ) : (
                  <Empty description="暂无成本数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                ))}
              </Card>
            </Col>
            <Col xs={24} lg={16}>
              <Dropdown menu={{ items: contextMenuItems, onClick: ({ key }) => handleContextMenuAction(key) }} trigger={['contextMenu']}>
                <Card
                title={
                  <Space>
                    <span>成本条目</span>
                    {selectedRowKeys.length > 0 && (
                      <Tag color="blue">{selectedRowKeys.length} 条已选</Tag>
                    )}
                  </Space>
                }
                className="budget-table-card"
                extra={
                  <Space size="small" wrap>
                    {/* 快捷筛选标签 */}
                    <Space size={4} wrap>
                      {quickFilterTags.map((tag) => (
                        <Tag
                          key={tag.key}
                          color={quickFilter === tag.key ? 'blue' : 'default'}
                          style={{ cursor: 'pointer', margin: 0 }}
                          onClick={() => handleQuickFilter(quickFilter === tag.key ? null : tag.key)}
                        >
                          {tag.label}
                        </Tag>
                      ))}
                      {(quickFilter || dateRange || categoryFilter) && (
                        <Button
                          type="link" size="small" icon={<ClearOutlined />}
                          onClick={() => handleQuickFilter(null)}
                          style={{ padding: '0 4px' }}
                        >
                          清除
                        </Button>
                      )}
                    </Space>
                    <Select
                      allowClear
                      placeholder={<><FilterOutlined /> 分类</>}
                      style={{ width: 120 }}
                      size="small"
                      value={categoryFilter}
                      onChange={(val) => { setCategoryFilter(val || null); setQuickFilter(null); }}
                      options={[
                        { label: '人力成本', value: 'labor' },
                        { label: '材料成本', value: 'material' },
                        { label: '其他成本', value: 'other' },
                      ]}
                    />
                    <RangePicker
                      size="small"
                      value={dateRange}
                      onChange={(dates) => { setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null); setQuickFilter(null); }}
                      allowClear
                    />
                  </Space>
                }
              >
                {/* 批量操作栏 */}
                {selectedRowKeys.length > 0 && (
                  <div style={{ marginBottom: 12, padding: '8px 12px', background: 'var(--color-bg-blue)', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text>已选择 <Text strong>{selectedRowKeys.length}</Text> 条记录</Text>
                    <Space>
                      <Button size="small" onClick={() => setSelectedRowKeys([])}>取消选择</Button>
                      <Button size="small" danger icon={<DeleteOutlined />}
                        onClick={() => setBatchDeleteModalOpen(true)}>
                        批量删除
                      </Button>
                    </Space>
                  </div>
                )}
                <Table
                  dataSource={filteredEntries}
                  columns={visibleColumns}
                  rowKey="id"
                  rowSelection={rowSelection}
                  pagination={{
                    current: currentPage,
                    pageSize,
                    total: entryTotal,
                    showSizeChanger: true,
                    pageSizeOptions: ['20', '50', '100'],
                    showTotal: (total, range) => `${range[0]}-${range[1]} / 共 ${total} 条`,
                    onChange: (p, ps) => {
                      if (ps !== pageSize) { setPageSize(ps); setCurrentPage(1); }
                      else setCurrentPage(p);
                    },
                  }}
                  size={tableSize}
                  sticky={{ offsetHeader: 0 }}
                  scroll={{ x: 860 }}
                  onRow={(record) => ({
                    onClick: () => { if (!inlineEditId) { setDetailTarget(record); setDetailDrawerOpen(true); } },
                    onDoubleClick: () => { startInlineEdit(record, 'description'); },
                    onContextMenu: (e) => { e.preventDefault(); setContextTarget(record); },
                    style: { cursor: inlineEditId === record.id ? 'default' : 'pointer' },
                    title: inlineEditId ? undefined : '单击查看详情 / 双击编辑描述',
                  })}
                  locale={{ emptyText: <Empty description={<span>暂无成本条目<br /><Text type="secondary" style={{ fontSize: 12 }}>点击「添加成本条目」开始记录 · 双击单元格可快速编辑</Text></span>} image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
                />
              </Card>
              </Dropdown>
            </Col>
          </Row>
        </>
      )}

      {/* ============ 预算 Modal ============ */}
      <Modal
        title={editingBudget ? '编辑预算' : '设置预算'}
        open={budgetModalOpen}
        onCancel={() => setBudgetModalOpen(false)}
        onOk={() => budgetForm.submit()}
        confirmLoading={budgetMutation.isPending}
        destroyOnHidden
      >
        <Form form={budgetForm} layout="vertical" onFinish={(values) => budgetMutation.mutate(values)}>
          <Form.Item name="totalBudget" label="总预算 (¥)" rules={[
            { required: true, message: '请输入总预算' },
            { type: 'number', min: 1, message: '预算金额需大于0' },
          ]}>
            <InputNumber style={{ width: '100%' }} min={0} step={1000} placeholder="输入总预算金额" />
          </Form.Item>
          <Form.Item name="laborRate" label="默认工时费率 (¥/小时)">
            <InputNumber style={{ width: '100%' }} min={0} step={10} placeholder="输入工时费率" />
          </Form.Item>
          <Form.Item name="name" label="预算名称">
            <Input placeholder="可选，如 '2024 Q3 预算'" />
          </Form.Item>
          <Form.Item name="description" label="备注">
            <Input.TextArea rows={2} placeholder="可选备注信息" />
          </Form.Item>
        </Form>
      </Modal>

      {/* ============ 成本条目 Modal ============ */}
      <Modal
        title={editingCostEntry ? '编辑成本条目' : '添加成本条目'}
        open={costEntryModalOpen}
        onCancel={() => { setCostEntryModalOpen(false); setEditingCostEntry(null); }}
        onOk={() => costEntryForm.submit()}
        confirmLoading={costEntryMutation.isPending}
        destroyOnHidden
      >
        <Form form={costEntryForm} layout="vertical" onFinish={(values) => costEntryMutation.mutate({
          ...values, date: values.date.format ? values.date.format('YYYY-MM-DD') : values.date,
        })}>
          <Form.Item name="category" label="分类" rules={[{ required: true, message: '请选择分类' }]}>
            <Select options={[
              { label: '人力成本', value: 'labor' },
              { label: '材料/设备成本', value: 'material' },
              { label: '其他费用', value: 'other' },
              ...((budgetData?.categories || []) as BudgetCategoryItem[]).map((c) => ({
                label: <span><Tag color={c.color} style={{ marginRight: 0 }}>{c.name}</Tag></span>,
                value: `custom:${c.id}`,
              })),
            ]} />
          </Form.Item>
          <Form.Item name="description" label="描述" rules={[{ required: true, message: '请输入描述' }]}>
            <Input placeholder="例如：采购开发服务器、外包设计费..." />
          </Form.Item>
          <Form.Item name="amount" label="金额 (¥)" rules={[
            { required: true, message: '请输入金额' },
            { type: 'number', min: 0.01, message: '金额需大于0' },
          ]}>
            <InputNumber style={{ width: '100%' }} min={0} step={100} placeholder="输入金额" precision={2} />
          </Form.Item>
          <Form.Item name="date" label="日期" rules={[{ required: true, message: '请选择日期' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="isRecurring" label="定期费用" valuePropName="checked">
                <Switch checkedChildren="是" unCheckedChildren="否" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item noStyle shouldUpdate={(prev, cur) => prev.isRecurring !== cur.isRecurring}>
                {({ getFieldValue }) => getFieldValue('isRecurring') ? (
                  <Form.Item name="recurringInterval" label="周期" rules={[{ required: true }]}>
                    <Select options={[
                      { label: '每月', value: 'monthly' },
                      { label: '每季度', value: 'quarterly' },
                      { label: '每年', value: 'yearly' },
                    ]} />
                  </Form.Item>
                ) : null}
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* ============ 删除确认 Modal ============ */}
      <Modal
        title="确认删除"
        open={deleteModalOpen}
        onOk={() => deleteTarget && deleteEntryMutation.mutate(deleteTarget.id)}
        onCancel={() => { setDeleteModalOpen(false); setDeleteTarget(null); }}
        confirmLoading={deleteEntryMutation.isPending}
        okText="确认删除"
        cancelText="取消"
        okButtonProps={{ danger: true }}
      >
        <Space orientation="vertical">
          <Text>确定要删除以下成本条目吗？删除后可在5秒内撤销。</Text>
          {deleteTarget && (
            <Card size="small" className="bg-subtle">
              <Space orientation="vertical" size="small">
                <Text><Text strong>分类：</Text><Tag color={categoryTagColors[deleteTarget.category]}>{categoryLabels[deleteTarget.category]}</Tag></Text>
                <Text><Text strong>描述：</Text>{deleteTarget.description}</Text>
                <Text><Text strong>金额：</Text><Text style={{ color: '#cf1322' }}>¥{deleteTarget.amount.toLocaleString()}</Text></Text>
                <Text><Text strong>日期：</Text>{dayjs(deleteTarget.date).format('YYYY-MM-DD')}</Text>
              </Space>
            </Card>
          )}
        </Space>
      </Modal>

      {/* ============ 批量删除确认 Modal ============ */}
      <Modal
        title="批量删除确认"
        open={batchDeleteModalOpen}
        onOk={() => batchDeleteMutation.mutate(selectedRowKeys as string[])}
        onCancel={() => setBatchDeleteModalOpen(false)}
        confirmLoading={batchDeleteMutation.isPending}
        okText="确认删除"
        cancelText="取消"
        okButtonProps={{ danger: true }}
      >
        <Text>确定要删除已选择的 <Text strong>{selectedRowKeys.length}</Text> 条成本条目吗？此操作不可恢复。</Text>
      </Modal>

      {/* ============ 详情抽屉 ============ */}
      <Modal
        title="成本条目详情"
        open={detailDrawerOpen}
        onCancel={() => setDetailDrawerOpen(false)}
        width={640}
        centered
        footer={
          <Space>
            <Button icon={<CopyOutlined />} onClick={() => {
              if (detailTarget) { handleCopyEntry(detailTarget); setDetailDrawerOpen(false); }
            }}>复制</Button>
            <Button type="primary" icon={<EditOutlined />} onClick={() => {
              if (detailTarget) {
                setEditingCostEntry(detailTarget);
                costEntryForm.setFieldsValue({
                  category: detailTarget.category, description: detailTarget.description,
                  amount: detailTarget.amount, date: dayjs(detailTarget.date),
                });
                setDetailDrawerOpen(false);
                setCostEntryModalOpen(true);
              }
            }}>编辑</Button>
            <Button danger icon={<DeleteOutlined />} onClick={() => {
              if (detailTarget) {
                setDeleteTarget(detailTarget);
                setDetailDrawerOpen(false);
                setDeleteModalOpen(true);
              }
            }}>删除</Button>
            <Button onClick={() => setDetailDrawerOpen(false)}>关闭</Button>
          </Space>
        }
        destroyOnHidden
      >
        {detailTarget && (
          <>
            <Descriptions column={1} bordered size="small" style={{ marginBottom: 16 }} items={[
              { key: '1', label: '分类', children: <Tag color={categoryTagColors[detailTarget.category]}>{categoryLabels[detailTarget.category]}</Tag> },
              { key: '2', label: '金额', children: <Text strong style={{ color: '#cf1322', fontSize: 16 }}>¥{detailTarget.amount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</Text> },
              { key: '3', label: '日期', children: dayjs(detailTarget.date).format('YYYY年MM月DD日') },
              { key: '4', label: '描述', children: detailTarget.description },
              { key: '5', label: '创建人', children: detailTarget.createdBy?.username || '-' },
              { key: '6', label: '创建时间', children: (detailTarget as CostEntryItem).createdAt ? dayjs((detailTarget as CostEntryItem).createdAt).format('YYYY-MM-DD HH:mm') : '-' },
            ]} />

            {detailTarget.timeEntry && (
              <Card title="关联工时记录" size="small" style={{ marginTop: 16 }}>
                <Descriptions column={1} size="small" items={[
                  { key: '1', label: '工时', children: <Tag color="cyan">{detailTarget.timeEntry.hours}h</Tag> },
                  { key: '2', label: '描述', children: detailTarget.timeEntry.description || '-' },
                  { key: '3', label: '日期', children: dayjs(detailTarget.timeEntry.date).format('YYYY-MM-DD') },
                  { key: '4', label: '关联任务', children: <Text code>{detailTarget.timeEntry.taskId}</Text> },
                ]} />
              </Card>
            )}

            {budgetData && budgetData.totalBudget > 0 && (
              <Card title="预算占比" size="small" style={{ marginTop: 16 }}>
                <Space orientation="vertical" style={{ width: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Text type="secondary">单项占比</Text>
                    <Text strong>{((detailTarget.amount / budgetData.totalBudget) * 100).toFixed(1)}%</Text>
                  </div>
                  <Progress
                    percent={Math.min((detailTarget.amount / budgetData.totalBudget) * 100, 100)}
                    size="small"
                    status={detailTarget.amount > budgetData.totalBudget ? 'exception' : 'normal'}
                    strokeColor={detailTarget.amount > budgetData.remaining ? '#cf1322' : '#0891b2'}
                  />
                </Space>
              </Card>
            )}
          </>
        )}
      </Modal>

      {/* ============ 分类管理 Modal ============ */}
      <Modal
        title={editingCategory ? '编辑分类' : '添加分类'}
        open={categoryModalOpen}
        onOk={() => categoryForm.submit()}
        onCancel={() => { setCategoryModalOpen(false); setEditingCategory(null); categoryForm.resetFields(); }}
        okText="保存"
        confirmLoading={categoryMutation.isPending}
      >
        <Form form={categoryForm} layout="vertical" onFinish={(values) => categoryMutation.mutate(values)}>
          <Form.Item name="name" label="分类名称" rules={[{ required: true, message: '请输入分类名称' }]}>
            <Input placeholder="例如：差旅费、培训费、软件许可..." />
          </Form.Item>
          <Form.Item name="color" label="颜色" rules={[{ required: true }]}
            getValueFromEvent={(_, hex) => hex}
          >
            <ColorPicker format="hex" showText />
          </Form.Item>
        </Form>
      </Modal>

      {/* ============ 审计日志 Drawer ============ */}
      <Modal
        title="预算审计日志"
        open={auditLogOpen}
        onCancel={() => setAuditLogOpen(false)}
        width={600}
        centered
        footer={<Button onClick={() => setAuditLogOpen(false)}>关闭</Button>}
        destroyOnHidden
      >
        <div style={{ maxHeight: 480, overflowY: 'auto', paddingRight: 8 }}>
          {!auditLogs?.length ? (
            <Empty description="暂无审计记录" />
          ) : (
            <Timeline
              items={auditLogs.map((log) => {
                const actionColors: Record<string, string> = { CREATE: 'green', UPDATE: 'blue', DELETE: 'red', RESTORE: 'orange' };
                const actionLabel: Record<string, string> = { CREATE: '创建', UPDATE: '更新', DELETE: '删除', RESTORE: '恢复' };
                return {
                  color: actionColors[log.action] || 'gray',
                  content: (
                    <div key={log.id}>
                      <Space size={4}>
                        <Text strong>{log.user.username}</Text>
                        <Tag color={actionColors[log.action]}>{actionLabel[log.action] || log.action}</Tag>
                      </Space>
                      {log.changes && (
                        <div style={{ marginTop: 4 }}>
                          {Object.entries(log.changes).map(([key, val]) => (
                            <Text key={key} type="secondary" style={{ fontSize: 12 }}>
                              {key}: <Text delete>{String(val.old ?? '-')}</Text> → <Text>{String(val.new ?? '-')}</Text>
                              <br />
                            </Text>
                          ))}
                        </div>
                      )}
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {dayjs(log.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                      </Text>
                    </div>
                  ),
                };
              })}
            />
          )}
        </div>
      </Modal>
      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={budgetForm} style={{ display: 'none' }} />
      <Form form={costEntryForm} style={{ display: 'none' }} />
      <Form form={categoryForm} style={{ display: 'none' }} />
    </div>
  );
};

export default BudgetPage;