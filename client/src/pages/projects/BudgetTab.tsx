import { type FC, useState, useMemo, useCallback, useEffect, useRef, memo, type Key, useDeferredValue } from 'react';
import {
  Card, Table, Button, Modal, Form, InputNumber, Input, Select, Tag, Progress,
  Space, Typography, DatePicker, Row, Col, Empty, Tooltip, Alert, Skeleton,
  Descriptions, Dropdown, Checkbox, Popover, Divider, Segmented, Upload,
  Timeline, ColorPicker, Switch,
} from 'antd';
import type { TableRowSelection } from 'antd/es/table/interface';
import type { MenuProps } from 'antd';
import {
  PlusOutlined, EditOutlined, DownloadOutlined, WarningOutlined,
  DeleteOutlined, EyeOutlined, UndoOutlined, ClearOutlined, CopyOutlined,
  ReloadOutlined, ClockCircleOutlined, ColumnHeightOutlined,
  UpOutlined, DownOutlined, SettingOutlined, FireOutlined,
  ImportOutlined, TagOutlined, HistoryOutlined, SyncOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import LazyChart from '@/components/ui/LazyChart';
import ChartErrorBoundary from '@/components/feedback/ChartErrorBoundary';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import dayjs from 'dayjs';

const { Text } = Typography;
const { RangePicker } = DatePicker;

// ============ 类型 ============

interface BudgetCategoryItem { id: string; budgetId: string; name: string; color: string; sortOrder: number; }
interface AuditLogItem { id: string; userId: string; action: string; entityType: string; entityId: string; entityName: string | null; changes: Record<string, { old: unknown; new: unknown }> | null; createdAt: string; user: { id: string; username: string; avatar: string | null }; }

interface BudgetData {
  budget: { id: string; totalBudget: number; laborRate: number | null; name: string | null; description: string | null } | null;
  totalBudget: number;
  totalCost: number;
  laborCost: number;
  materialCost: number;
  otherCost: number;
  remaining: number;
  percentage: number;
  costEntries: CostEntryItem[];
  categories: BudgetCategoryItem[];
}

interface CostEntryItem {
  id: string;
  category: string;
  categoryId: string | null;
  description: string;
  amount: number;
  date: string;
  timeEntryId: string | null;
  createdById: string;
  isRecurring: boolean;
  recurringInterval: string | null;
  lastRecurredAt: string | null;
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

interface ApiError { response?: { data?: { error?: { message?: string } }; status?: number }; code?: string; }

// ============ 常量 ============

const categoryLabels: Record<string, string> = { labor: '人力成本', material: '材料成本', other: '其他成本' };
const categoryTagColors: Record<string, string> = { labor: 'blue', material: 'orange', other: 'purple' };
const ALERT_THRESHOLD = 80;
const CHART_COLLAPSE_KEY = 'pm_budget_chart_collapsed';

function resolveCategoryLabel(cat: string): string { return categoryLabels[cat] || cat; }
function getCatColor(entry: CostEntryItem): string { return entry.categoryRel?.color || { labor: '#0891b2', material: '#fa8c16', other: '#9333ea' }[entry.category] || '#8c8c8c'; }

const getChartCollapsed = (): { trend: boolean; pie: boolean } => {
  try {
    const raw = localStorage.getItem(CHART_COLLAPSE_KEY);
    return raw ? JSON.parse(raw) : { trend: false, pie: false };
  } catch { return { trend: false, pie: false }; }
};

const saveChartCollapsed = (state: { trend: boolean; pie: boolean }) => {
  localStorage.setItem(CHART_COLLAPSE_KEY, JSON.stringify(state));
};

// ============ 组件 ============

interface Props { projectId: string; embedded?: boolean; }

const BudgetTab: FC<Props> = ({ projectId }) => {
  const queryClient = useQueryClient();
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [costEntryModalOpen, setCostEntryModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CostEntryItem | null>(null);
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<CostEntryItem | null>(null);
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [quickFilter, setQuickFilter] = useState<string | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [batchDeleteModalOpen, setBatchDeleteModalOpen] = useState(false);

  // 搜索 & 数据新鲜度
  const [searchText, setSearchText] = useState('');
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [contextTarget, setContextTarget] = useState<CostEntryItem | null>(null);

  // 视图控制
  const [budgetForm] = Form.useForm();
  const [costEntryForm] = Form.useForm();
  const [editingBudget, setEditingBudget] = useState(false);
  const [editingCostEntry, setEditingCostEntry] = useState<CostEntryItem | null>(null);
  const [dataReady, setDataReady] = useState(false);
  const [_importResult, setImportResult] = useState<{ imported: number; errors: string[]; total: number } | null>(null);
  const [tableSize, setTableSize] = useState<'small' | 'middle' | 'large'>('small');
  const [trendCollapsed, setTrendCollapsed] = useState(() => getChartCollapsed().trend);
  const [pieCollapsed, setPieCollapsed] = useState(() => getChartCollapsed().pie);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const [pieActiveCategory, setPieActiveCategory] = useState<string | null>(null);

  // 行内编辑
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditField, setInlineEditField] = useState<'description' | 'amount' | null>(null);
  const [inlineEditValue, setInlineEditValue] = useState('');
  const [inlineEditLoading, setInlineEditLoading] = useState(false);

  // 分类管理
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<BudgetCategoryItem | null>(null);
  const [categoryForm] = Form.useForm<{ name: string; color: string }>();

  // 审计日志
  const [auditLogOpen, setAuditLogOpen] = useState(false);

  // 延迟搜索值：避免快速输入时频繁重算 filteredEntries
  const deferredSearchText = useDeferredValue(searchText);
  const deferredCategoryFilter = useDeferredValue(categoryFilter);
  const deferredDateRange = useDeferredValue(dateRange);

  // 分页
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [entryTotal, setEntryTotal] = useState(0);

  const { data: budgetData, isLoading } = useQuery({
    queryKey: ['budget', projectId, currentPage, pageSize],
    queryFn: async () => {
      const res = await api.get<ApiResponse<BudgetData & { pagination: { total: number } }>>(
        `/api/projects/${projectId}/budget?page=${currentPage}&pageSize=${pageSize}`
      );
      const d = res.data.data;
      if (d?.pagination) setEntryTotal(d.pagination.total);
      return d;
    },
    enabled: !!projectId,
    staleTime: 60000,
    gcTime: 300000,
  });

  const { data: trendData } = useQuery({
    queryKey: ['budget-trend', budgetData?.budget?.id],
    queryFn: async () => {
      if (!budgetData?.budget?.id) return null;
      const res = await api.get<ApiResponse<{ trend: TrendItem[]; totalBudget: number }>>(
        `/api/budgets/${budgetData.budget.id}/trend?months=6`
      );
      return res.data.data;
    },
    enabled: !!budgetData?.budget?.id,
    staleTime: 120000,
    gcTime: 300000,
  });

  useEffect(() => {
    if (!isLoading && budgetData) {
      const t = setTimeout(() => setDataReady(true), 100);
      setLastUpdate(Date.now());
      return () => clearTimeout(t);
    }
    setDataReady(false);
  }, [isLoading, budgetData]);

  const budgetMutation = useMutation({
    mutationFn: async (values: { totalBudget: number; laborRate?: number; name?: string; description?: string }) => {
      if (budgetData?.budget) return api.put(`/api/budgets/${budgetData.budget.id}`, values);
      return api.post(`/api/projects/${projectId}/budget`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setBudgetModalOpen(false); budgetForm.resetFields(); setDataReady(false);
      toast.success(budgetData?.budget ? '预算已更新' : '预算已设置');
    },
    onError: (error: ApiError) => {
      if (error?.code === 'ERR_NETWORK') {
        toast.error('网络连接失败，请检查网络后重试');
      } else {
        toast.error(error?.response?.data?.error?.message || '预算操作失败');
      }
    },
  });

  const costEntryMutation = useMutation({
    mutationFn: async (values: { category: string; description: string; amount: number; date: string }) => {
      if (editingCostEntry) return api.put(`/api/cost-entries/${editingCostEntry.id}`, values);
      return api.post(`/api/budgets/${budgetData!.budget!.id}/cost-entries`, values);
    },
    onMutate: async () => {
      const previous = queryClient.getQueryData<BudgetData>(['budget', projectId]);
      return { previous };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setCostEntryModalOpen(false); costEntryForm.resetFields(); setEditingCostEntry(null); setDataReady(false);
      toast.success(editingCostEntry ? '成本条目已更新' : '成本条目已添加');
    },
    onError: (error: ApiError, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(['budget', projectId], context.previous);
      if (error?.code === 'ERR_NETWORK') {
        toast.error('网络连接失败，请检查网络后重试');
      } else if (error?.response?.status === 409) {
        toast.error('数据冲突，请刷新后重试');
      } else {
        toast.error(error?.response?.data?.error?.message || '操作失败，请重试');
      }
    },
  });

  // ============ 删除（带撤销） ============

  const deletedEntryRef = useRef<CostEntryItem | null>(null);

  const deleteEntryMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/cost-entries/${id}`),
    onMutate: async (id) => {
      const previous = queryClient.getQueryData<BudgetData>(['budget', projectId]);
      if (previous) {
        const entryToDelete = previous.costEntries.find((e) => e.id === id);
        queryClient.setQueryData<BudgetData>(['budget', projectId], {
          ...previous,
          costEntries: previous.costEntries.filter((e) => e.id !== id),
          totalCost: previous.totalCost - (entryToDelete?.amount || 0),
        });
      }
      return { previous };
    },
    onSuccess: (_data, id) => {
      const entry = budgetData?.costEntries.find((e) => e.id === id);
      if (entry) deletedEntryRef.current = entry;
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setDeleteModalOpen(false); setDeleteTarget(null); setDataReady(false);
      toast.success(
        <span>成本条目已删除<Button type="link" size="small" icon={<UndoOutlined />} style={{ marginLeft: 8, padding: 0 }} onClick={() => handleUndoDelete()}>撤销</Button></span>,
        { duration: 5000 }
      );
    },
    onError: (error: ApiError, _id, context) => {
      if (context?.previous) queryClient.setQueryData(['budget', projectId], context.previous);
      if (error?.code === 'ERR_NETWORK') {
        toast.error('网络连接失败，删除未完成，请检查网络后重试');
      } else {
        toast.error(error?.response?.data?.error?.message || '删除失败，请重试');
      }
    },
  });

  const undoDeleteMutation = useMutation({
    mutationFn: async (entry: CostEntryItem) => {
      await api.post(`/api/cost-entries/${entry.id}/restore`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      deletedEntryRef.current = null; setDataReady(false);
      toast.success('已撤销删除');
    },
    onError: () => toast.error('撤销失败'),
  });

  const handleUndoDelete = useCallback(() => {
    if (deletedEntryRef.current) { undoDeleteMutation.mutate(deletedEntryRef.current); toast.dismiss(); }
  }, [undoDeleteMutation]);

  // ============ 行内编辑 ============

  const inlineEditMutation = useMutation({
    mutationFn: async ({ id, ...values }: { id: string; description?: string; amount?: number }) =>
      api.put(`/api/cost-entries/${id}`, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setInlineEditId(null); setInlineEditField(null); setInlineEditLoading(false); setDataReady(false);
      toast.success('已更新');
    },
    onError: (error: ApiError) => {
      setInlineEditLoading(false);
      toast.error(error?.code === 'ERR_NETWORK' ? '网络连接失败，编辑未保存' : error?.response?.data?.error?.message || '更新失败');
    },
  });

  const startInlineEdit = useCallback((record: CostEntryItem, field: 'description' | 'amount') => {
    setInlineEditId(record.id); setInlineEditField(field);
    setInlineEditValue(field === 'amount' ? String(record.amount) : record.description);
  }, []);

  const commitInlineEdit = useCallback(() => {
    if (!inlineEditId || !inlineEditField) return;
    setInlineEditLoading(true);
    if (inlineEditField === 'amount') {
      const amount = parseFloat(inlineEditValue);
      if (isNaN(amount) || amount < 0) { toast.error('请输入有效金额'); setInlineEditLoading(false); return; }
      inlineEditMutation.mutate({ id: inlineEditId, amount });
    } else {
      if (!inlineEditValue.trim()) { toast.error('描述不能为空'); setInlineEditLoading(false); return; }
      inlineEditMutation.mutate({ id: inlineEditId, description: inlineEditValue.trim() });
    }
  }, [inlineEditId, inlineEditField, inlineEditValue, inlineEditMutation]);

  const cancelInlineEdit = useCallback(() => {
    setInlineEditId(null); setInlineEditField(null); setInlineEditValue(''); setInlineEditLoading(false);
  }, []);

  // ============ 分类管理 ============

  const categoryMutation = useMutation({
    mutationFn: async (values: { name: string; color: string }) => {
      if (editingCategory) {
        return api.put(`/api/budgets/${budgetData!.budget!.id}/categories/${editingCategory.id}`, values);
      }
      return api.post(`/api/budgets/${budgetData!.budget!.id}/categories`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      setCategoryModalOpen(false); categoryForm.resetFields(); setEditingCategory(null);
      toast.success(editingCategory ? '分类已更新' : '分类已添加');
    },
    onError: (error: ApiError) => toast.error(error?.response?.data?.error?.message || '操作失败'),
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/budgets/${budgetData!.budget!.id}/categories/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      toast.success('分类已删除');
    },
    onError: (error: ApiError) => toast.error(error?.response?.data?.error?.message || '删除失败'),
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

  // ============ 批量删除 ============

  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await api.post('/api/cost-entries/batch-delete', { ids });
    },
    onSuccess: (_data, ids) => {
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setBatchDeleteModalOpen(false); setSelectedRowKeys([]); setDataReady(false);
      toast.success(`已批量删除${ids.length} 条记录`);
    },
    onError: (error: ApiError) => toast.error(error?.response?.data?.error?.message || '批量删除失败'),
  });

  // ============ CSV导入 ============

  const importMutation = useMutation({
    mutationFn: async (entries: Array<{ category: string; description: string; amount: number; date: string }>) => {
      if (!budgetData?.budget?.id) throw new Error('预算未设置');
      const res = await api.post<ApiResponse<{ imported: number; errors: string[]; total: number }>>(
        `/api/budgets/${budgetData.budget.id}/import`, { entries }
      );
      return res.data.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
      queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      setDataReady(false);
      setImportResult(result);
      if (result.errors.length === 0) {
        toast.success(`成功导入 ${result.imported} 条记录`);
      } else {
        toast.warning(`部分成功，${result.imported}/${result.total} 条已导入，${result.errors.length} 条失败`);
      }
    },
    onError: (error: ApiError) => toast.error(error?.response?.data?.error?.message || '导入失败'),
  });

  const handleCSVUpload = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const lines = text.trim().split('\n');
        if (lines.length < 2) { toast.error('CSV文件至少需要包含表头和一行数据'); return; }
        // 跳过表头，解析数据行
        const entries = lines.slice(1).map((line, _idx) => {
          const cols = line.split(',').map(c => c.replace(/^"|"$/g, '').trim());
          const categoryMap: Record<string, string> = { '人力成本': 'labor', '材料成本': 'material', '其他成本': 'other', 'labor': 'labor', 'material': 'material', 'other': 'other' };
          return {
            category: categoryMap[cols[0]] || 'other',
            description: cols[1] || '',
            amount: parseFloat(cols[2]) || 0,
            date: cols[3] || dayjs().format('YYYY-MM-DD'),
          };
        }).filter(e => e.amount > 0 && e.description);
        if (entries.length === 0) { toast.error('未解析到有效数据'); return; }
        setImportResult(null);
        importMutation.mutate(entries);
      } catch { toast.error('CSV文件格式不正确'); }
    };
    reader.readAsText(file);
    return false; // 阻止 Upload 自动上传
  }, [importMutation]);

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
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('导出成功');
    } catch {
      toast.error('导出失败，请重试');
    }
  }, [budgetData?.budget?.id]);

  const handleRefresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
    queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
    setDataReady(false);
    toast.success('数据已刷新');
  }, [queryClient, projectId]);

  // 键盘快捷键：Esc 关闭弹窗
  useKeyboardShortcuts({
    onCloseModal: () => {
      if (detailDrawerOpen) setDetailDrawerOpen(false);
      else if (budgetModalOpen) setBudgetModalOpen(false);
      else if (costEntryModalOpen) { setCostEntryModalOpen(false); setEditingCostEntry(null); }
      else if (deleteModalOpen) { setDeleteModalOpen(false); setDeleteTarget(null); }
      else if (batchDeleteModalOpen) setBatchDeleteModalOpen(false);
      else if (contextTarget) setContextTarget(null);
    },
    onRefresh: handleRefresh,
  });

  const handleCopyEntry = useCallback((record: CostEntryItem) => {
    setEditingCostEntry(null);
    costEntryForm.setFieldsValue({
      category: record.category, description: `${record.description} (副本)`,
      amount: record.amount, date: dayjs(),
    });
    setCostEntryModalOpen(true);
  }, [costEntryForm]);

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
      case 'edit': setEditingCostEntry(contextTarget); costEntryForm.setFieldsValue({ category: contextTarget.category, description: contextTarget.description, amount: contextTarget.amount, date: dayjs(contextTarget.date) }); setCostEntryModalOpen(true); break;
      case 'copy': handleCopyEntry(contextTarget); break;
      case 'delete': setDeleteTarget(contextTarget); setDeleteModalOpen(true); break;
    }
  }, [contextTarget, costEntryForm, handleCopyEntry]);

  // ============ 表格行操作 (useCallback/useMemo) ============

  const handleViewDetail = useCallback((record: CostEntryItem) => {
    setDetailTarget(record); setDetailDrawerOpen(true);
  }, []);

  const handleEditEntry = useCallback((record: CostEntryItem) => {
    setEditingCostEntry(record);
    costEntryForm.setFieldsValue({
      category: record.category, description: record.description,
      amount: record.amount, date: dayjs(record.date),
    });
    setCostEntryModalOpen(true);
  }, [costEntryForm]);

  const handleDeleteEntry = useCallback((record: CostEntryItem) => {
    setDeleteTarget(record); setDeleteModalOpen(true);
  }, []);

  const tableRowActions = useMemo(() => {
    const TableRowActions = (_: unknown, record: CostEntryItem) => (
      <Space size="small">
        <Tooltip title="详情"><Button type="link" size="small" icon={<EyeOutlined />} onClick={(e) => { e.stopPropagation(); handleViewDetail(record); }} /></Tooltip>
        <Tooltip title="编辑"><Button type="link" size="small" icon={<EditOutlined />} onClick={(e) => { e.stopPropagation(); handleEditEntry(record); }} /></Tooltip>
        <Tooltip title="复制"><Button type="link" size="small" icon={<CopyOutlined />} onClick={(e) => { e.stopPropagation(); handleCopyEntry(record); }} /></Tooltip>
        <Tooltip title="删除"><Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={(e) => { e.stopPropagation(); handleDeleteEntry(record); }} /></Tooltip>
      </Space>
    );
    TableRowActions.displayName = 'TableRowActions';
    return TableRowActions;
  }, [handleViewDetail, handleEditEntry, handleCopyEntry, handleDeleteEntry]);

  // ============ 快捷筛选 ============

  const handleQuickFilter = useCallback((key: string | null) => {
    setQuickFilter(key);
    const now = dayjs();
    switch (key) {
      case 'thisMonth': setDateRange([now.startOf('month'), now.endOf('month')]); break;
      case 'thisQuarter': { const qStart = now.startOf('month').month(Math.floor(now.month() / 3) * 3); setDateRange([qStart, qStart.add(3, 'month').subtract(1, 'day')]); break; }
      case 'last30': setDateRange([now.subtract(30, 'day'), now]); break;
      case 'labor': case 'material': case 'other': setCategoryFilter(key); setDateRange(null); break;
      default: setDateRange(null); setCategoryFilter(null);
    }
  }, []);

  const rowSelection: TableRowSelection<CostEntryItem> = useMemo(() => ({
    selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys),
    selections: [Table.SELECTION_ALL, Table.SELECTION_INVERT, Table.SELECTION_NONE],
  }), [selectedRowKeys]);

  // ============ 图表 ============

  const pieOption = useMemo(() => {
    if (!budgetData) return {};
    const allZero = budgetData.laborCost === 0 && budgetData.materialCost === 0 && budgetData.otherCost === 0;
    return {
      tooltip: { trigger: 'item' as const, formatter: '{b}: ¥{c} ({d}%)' },
      legend: { bottom: '0%' },
      graphic: allZero ? [{ type: 'text', left: 'center', top: 'center', style: { text: '暂无数据\n点击下方按钮添加花费', textAlign: 'center', fill: '#999', fontSize: 13 } }] : undefined,
      series: [{
        name: '成本分布', type: 'pie' as const, radius: ['50%', '75%'], avoidLabelOverlap: false,
        itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' }, scaleSize: 8 },
        animationDuration: 1000, animationEasing: 'cubicOut' as const,
        data: [
          { value: budgetData.laborCost, name: '人力成本', itemStyle: { color: '#0891b2' }, _category: 'labor' },
          { value: budgetData.materialCost, name: '材料成本', itemStyle: { color: '#fa8c16' }, _category: 'material' },
          { value: budgetData.otherCost, name: '其他成本', itemStyle: { color: '#9333ea' }, _category: 'other' },
        ].filter(d => d.value > 0),
      }],
    };
  }, [budgetData]);

  const onPieClick = useCallback((params: { data?: { _category?: string } }) => {
    if (params.data?._category) {
      const cat = params.data._category;
      if (pieActiveCategory === cat) {
        setPieActiveCategory(null);
        setCategoryFilter(null);
        setQuickFilter(null);
      } else {
        setPieActiveCategory(cat);
        setCategoryFilter(cat);
        setQuickFilter(null);
        setDateRange(null);
      }
    }
  }, [pieActiveCategory]);

  const trendOption = useMemo(() => {
    if (!trendData?.trend?.length) return {};
    const months = trendData.trend.map((t) => t.month);
    return {
      animationDuration: 800,
      tooltip: {
        trigger: 'axis' as const,
        formatter: (params: Array<{ axisValue?: string; marker?: string; seriesName?: string; value?: number }>) => {
          let r = `<strong>${params[0]?.axisValue}</strong><br/>`;
          params.forEach((p) => { if (p.seriesName !== '预算上限') r += `${p.marker} ${p.seriesName}: ¥${(p.value ?? 0).toLocaleString()}<br/>`; });
          const bp = params.find((p) => p.seriesName === '预算上限');
          if (bp) r += `${bp.marker} 预算上限: ¥${bp.value.toLocaleString()}`;
          return r;
        },
      },
      legend: { data: ['人力成本', '材料成本', '其他成本', '累计成本', '预算上限'], bottom: '0%' },
      grid: { left: '3%', right: '4%', bottom: '12%', top: '8%', containLabel: true },
      xAxis: { type: 'category' as const, data: months, axisLabel: { rotate: 30, fontSize: 11 } },
      yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => `¥${(v / 1000).toFixed(0)}k` } },
      series: [
        { name: '人力成本', type: 'bar', stack: 'cost', data: trendData.trend.map((t) => t.labor), itemStyle: { color: '#0891b2' }, barWidth: '50%' },
        { name: '材料成本', type: 'bar', stack: 'cost', data: trendData.trend.map((t) => t.material), itemStyle: { color: '#fa8c16' } },
        { name: '其他成本', type: 'bar', stack: 'cost', data: trendData.trend.map((t) => t.other), itemStyle: { color: '#9333ea', borderRadius: [4, 4, 0, 0] } },
        { name: '累计成本', type: 'line', data: trendData.trend.map((t) => t.cumulative), smooth: true, lineStyle: { color: '#cf1322', width: 2 }, itemStyle: { color: '#cf1322' }, symbol: 'circle', symbolSize: 6 },
        { name: '预算上限', type: 'line', data: trendData.trend.map((t) => t.budgetLine), lineStyle: { color: '#52c41a', width: 2, type: 'dashed' as const }, itemStyle: { color: '#52c41a' }, symbol: 'none' },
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
            <Input size="small" value={inlineEditValue}
              onChange={(e) => setInlineEditValue(e.target.value)}
              onPressEnter={commitInlineEdit} onBlur={cancelInlineEdit}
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
            <InputNumber size="small" value={parseFloat(inlineEditValue) || 0}
              onChange={(val) => setInlineEditValue(String(val || 0))}
              onPressEnter={commitInlineEdit} onBlur={cancelInlineEdit}
              onKeyDown={(e) => { if (e.key === 'Escape') cancelInlineEdit(); }}
              autoFocus style={{ width: 110 }} min={0} precision={2} prefix="¥"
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
    { title: '日期', dataIndex: 'date', key: 'date', width: 120, sorter: (a: CostEntryItem, b: CostEntryItem) => new Date(a.date).getTime() - new Date(b.date).getTime(), defaultSortOrder: 'descend' as const, render: (v: string) => dayjs(v).format('YYYY-MM-DD') },
    { title: '关联工时', dataIndex: 'timeEntry', key: 'timeEntry', width: 100, render: (te: CostEntryItem['timeEntry']) => te ? <Tooltip title={`${te.description || '无描述'} | ${te.taskId}`}><Tag color="cyan">{te.hours}h</Tag></Tooltip> : <Text type="secondary">-</Text> },
    { title: '创建人', dataIndex: 'createdBy', key: 'createdBy', width: 90, render: (cb: CostEntryItem['createdBy']) => cb?.username || '-' },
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
      title: '操作', key: 'actions', width: 160, fixed: 'right' as const,
      render: tableRowActions,
    },
  ], [tableRowActions, inlineEditId, inlineEditField, inlineEditValue, inlineEditLoading, commitInlineEdit, cancelInlineEdit, startInlineEdit]);

  const visibleColumns = useMemo(
    () => columns.filter((col) => !hiddenColumns.includes(String(col.key))),
    [columns, hiddenColumns]
  );
  const columnVisibilityContent = useMemo(() => (
    <div style={{ minWidth: 150 }}>
      {columns.map((col) => {
        const key = String(col.key);
        if (key === 'actions') return null;
        return (
          <Checkbox key={key} checked={!hiddenColumns.includes(key)}
            onChange={(e) => setHiddenColumns((prev) => e.target.checked ? prev.filter((k) => k !== key) : [...prev, key])}
            style={{ display: 'block', marginBottom: 4 }}>{col.title as string}</Checkbox>
        );
      })}
    </div>
  ), [columns, hiddenColumns]);

  const filteredEntries = useMemo(() => {
    if (!budgetData?.costEntries) return [];
    let entries = budgetData.costEntries;
    if (deferredSearchText) {
      const lower = deferredSearchText.toLowerCase();
      entries = entries.filter((e) => e.description.toLowerCase().includes(lower) || categoryLabels[e.category]?.includes(deferredSearchText));
    }
    if (deferredDateRange) entries = entries.filter((e) => { const d = dayjs(e.date); return d.isAfter(deferredDateRange[0].startOf('day')) && d.isBefore(deferredDateRange[1].endOf('day')); });
    if (deferredCategoryFilter) entries = entries.filter((e) => e.category === deferredCategoryFilter);
    return entries;
  }, [budgetData, deferredDateRange, deferredCategoryFilter, deferredSearchText]);

  const isOverBudget = budgetData ? budgetData.remaining < 0 : false;
  const isNearLimit = budgetData ? budgetData.percentage >= ALERT_THRESHOLD && budgetData.remaining >= 0 : false;
  const hasCostData = budgetData ? (budgetData.laborCost + budgetData.materialCost + budgetData.otherCost) > 0 : false;
  const _isSearchActive = searchText !== deferredSearchText || categoryFilter !== deferredCategoryFilter;

  // 预算分配百分比
  const budgetAllocation = useMemo(() => {
    if (!budgetData || budgetData.totalCost === 0) return null;
    return {
      labor: Math.round((budgetData.laborCost / budgetData.totalCost) * 100),
      material: Math.round((budgetData.materialCost / budgetData.totalCost) * 100),
      other: Math.round((budgetData.otherCost / budgetData.totalCost) * 100),
    };
  }, [budgetData]);

  // 燃尽预估
  const burnRate = useMemo(() => {
    if (!trendData?.trend?.length || !budgetData) return null;
    const mwd = trendData.trend.filter((t) => t.total > 0);
    if (mwd.length === 0) return null;
    const avg = mwd.reduce((s, t) => s + t.total, 0) / mwd.length;
    if (avg <= 0 || budgetData.remaining <= 0) return null;
    return {
      avgMonthly: Math.round(avg * 100) / 100,
      estimatedMonths: Math.round((budgetData.remaining / avg) * 10) / 10,
      estimatedDays: Math.round((budgetData.remaining / avg) * 30),
      dailyBurn: Math.round((avg / 30) * 100) / 100,
    };
  }, [trendData, budgetData]);

  const quickFilterTags = [
    { key: 'thisMonth', label: '本月' }, { key: 'thisQuarter', label: '本季度' }, { key: 'last30', label: '近30天' },
    { key: 'labor', label: '人力成本' }, { key: 'material', label: '材料成本' }, { key: 'other', label: '其他成本' },
  ];

  // ============ 渲染 ============

  if (isLoading) {
    return (
      <div className="budget-skeleton">
        <Row gutter={16} style={{ marginBottom: 16 }}>
          {[1, 2, 3, 4].map((i) => (<Col xs={12} sm={6} key={i}><Card size="small"><Skeleton active paragraph={{ rows: 1 }} title={{ width: '60%' }} /></Card></Col>))}
        </Row>
        <Card size="small" style={{ marginBottom: 16 }}><Skeleton active paragraph={{ rows: 1 }} title={{ width: '30%' }} /></Card>
        <Row gutter={16}>
          <Col xs={24} md={8}><Card size="small"><Skeleton active paragraph={{ rows: 4 }} /></Card></Col>
          <Col xs={24} md={16}><Card size="small"><Skeleton active paragraph={{ rows: 6 }} /></Card></Col>
        </Row>
      </div>
    );
  }

  return (
    <div className="budget-tab">
      {/* 未设置预算*/}
      {!budgetData?.budget && (
        <Card style={{ marginBottom: 16, textAlign: 'center', padding: '32px 0 24px' }}>
          <Empty
            description={
              <div>
                <Text strong style={{ fontSize: 15 }}>尚未设置项目预算</Text>
                <br />
                <Text type="secondary" style={{ fontSize: 12 }}>
                  设置预算后可记录花费、查看成本分析和趋势图表
                </Text>
              </div>
            }
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          >
            <Space orientation="vertical" style={{ marginTop: 8 }} size="small">
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => {
                  setEditingBudget(false);
                  budgetForm.resetFields();
                  setBudgetModalOpen(true);
                }}
              >
                设置预算
              </Button>
              <Text type="secondary" style={{ fontSize: 11 }}>
                提示：设置预算后可在右上角工具栏编辑和导出
              </Text>
            </Space>
          </Empty>
        </Card>
      )}

      {(isOverBudget || isNearLimit) && budgetData && (
        <Alert type={isOverBudget ? 'error' : 'warning'} showIcon icon={<WarningOutlined />}
          title={isOverBudget ? '预算超支警告' : '预算预警'}
          description={isOverBudget ? `当前已超出预算 ¥${Math.abs(budgetData.remaining).toLocaleString()}，使用率已达 ${budgetData.percentage}%` : `预算使用率已达 ${budgetData.percentage}%，剩余 ¥${budgetData.remaining.toLocaleString()}`}
          style={{ marginBottom: 16 }} closable />
      )}

      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col xs={12} sm={6}><Card size="small" className="budget-stat-card budget-stat-card--total"><div className="budget-stat-inner"><Text type="secondary" className="budget-stat-title">总预算</Text><Text strong className="budget-stat-value budget-stat-value--primary"><AnimatedCounter value={budgetData?.totalBudget || 0} duration={800} prefix="¥" enabled={dataReady} /></Text></div></Card></Col>
        <Col xs={12} sm={6}><Card size="small" className="budget-stat-card budget-stat-card--spent"><div className="budget-stat-inner"><Text type="secondary" className="budget-stat-title">已花费</Text><Text strong className="budget-stat-value budget-stat-value--danger"><AnimatedCounter value={budgetData?.totalCost || 0} duration={600} prefix="¥" enabled={dataReady} /></Text>{budgetAllocation && <div style={{ display: 'flex', gap: 6, marginTop: 2 }}><Tag color="blue" style={{ margin: 0, fontSize: 10, lineHeight: '18px' }}>人力{budgetAllocation.labor}%</Tag><Tag color="orange" style={{ margin: 0, fontSize: 10, lineHeight: '18px' }}>材料{budgetAllocation.material}%</Tag><Tag color="purple" style={{ margin: 0, fontSize: 10, lineHeight: '18px' }}>其他{budgetAllocation.other}%</Tag></div>}</div></Card></Col>
        <Col xs={12} sm={6}><Card size="small" className={`budget-stat-card budget-stat-card--remain${isOverBudget ? ' is-over' : ''}`}><div className="budget-stat-inner"><Text type="secondary" className="budget-stat-title">剩余预算</Text><Text strong className={`budget-stat-value ${isOverBudget ? 'budget-stat-value--danger' : 'budget-stat-value--success'}`}><AnimatedCounter value={Math.abs(budgetData?.remaining || 0)} duration={600} prefix={isOverBudget ? '-¥' : '¥'} enabled={dataReady} /></Text></div></Card></Col>
        <Col xs={12} sm={6}><Card size="small" className={`budget-stat-card budget-stat-card--usage${isOverBudget ? ' is-over' : isNearLimit ? ' is-warn' : ''}`}><div className="budget-stat-inner"><Text type="secondary" className="budget-stat-title">预算使用率</Text><Text strong className={`budget-stat-value ${isOverBudget ? 'budget-stat-value--danger' : isNearLimit ? 'budget-stat-value--warn' : 'budget-stat-value--primary'}`}><AnimatedCounter value={Math.min(budgetData?.percentage || 0, 100)} duration={500} suffix="%" enabled={dataReady} /></Text></div><Progress percent={Math.min(budgetData?.percentage || 0, 100)} size="small" status={isOverBudget ? 'exception' : isNearLimit ? 'active' : 'normal'} strokeColor={isOverBudget ? '#cf1322' : isNearLimit ? '#fa8c16' : '#0891b2'} style={{ marginTop: 4 }} /></Card></Col>
      </Row>

      <Card size="small" className="budget-toolbar" style={{ marginBottom: 16, position: 'sticky', top: 0 }} role="toolbar" aria-label="预算操作工具栏">
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap size={8}>
            <Button type="primary" size="small" icon={budgetData?.budget ? <EditOutlined /> : <PlusOutlined />}
              onClick={() => {
                if (budgetData?.budget) { setEditingBudget(true); budgetForm.setFieldsValue({ totalBudget: budgetData.budget.totalBudget, laborRate: budgetData.budget.laborRate, name: budgetData.budget.name, description: budgetData.budget.description }); }
                else { setEditingBudget(false); budgetForm.resetFields(); }
                setBudgetModalOpen(true);
              }}>{budgetData?.budget ? '编辑预算' : '设置预算'}</Button>
            {budgetData?.budget && (
              <>
                <Button type="default" size="small" icon={<PlusOutlined />} onClick={() => { setEditingCostEntry(null); costEntryForm.resetFields(); costEntryForm.setFieldsValue({ date: dayjs() }); setCostEntryModalOpen(true); }}>记录花费</Button>
                <Button type="default" size="small" icon={<DownloadOutlined />} onClick={handleExport}>导出</Button>
                <Upload accept=".csv" showUploadList={false} beforeUpload={handleCSVUpload}>
                  <Tooltip title="从CSV文件批量导入花费记录（分类,描述,金额,日期）">
                    <Button type="default" size="small" icon={<ImportOutlined />}>导入</Button>
                  </Tooltip>
                </Upload>
              </>
            )}
            {budgetData?.budget?.name && <Tag color="blue" style={{ margin: 0 }}>{budgetData.budget.name}</Tag>}
            <Divider orientation="vertical" style={{ height: 24 }} />
            <Segmented size="small" value={tableSize}
              onChange={(val) => setTableSize(val as typeof tableSize)}
              options={[
                { value: 'small', icon: <ColumnHeightOutlined style={{ transform: 'scaleY(0.6)' }} /> },
                { value: 'middle', icon: <ColumnHeightOutlined /> },
              ]} 
            />
          </Space>
          <Space size={4}>
            <Popover content={columnVisibilityContent} title="显示列" trigger="click" placement="bottomRight">
              <Tooltip title="列可见性"><Button size="small" type="text" icon={<SettingOutlined />} /></Tooltip>
            </Popover>
            {lastUpdate && (
              <Tooltip title={`上次更新: ${dayjs(lastUpdate).format('HH:mm:ss')}`}>
                <Button size="small" type="text" icon={<ReloadOutlined />} onClick={handleRefresh}>
                  <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(lastUpdate).format('HH:mm')}</Text>
                </Button>
              </Tooltip>
            )}
          </Space>
        </Space>
      </Card>

      {/* 分类管理*/}
      {budgetData?.categories && (
        <Card size="small" className="budget-category-bar" style={{ marginBottom: 16 }}>
          <Space wrap size={[4, 4]}>
            <Text type="secondary" style={{ marginRight: 4 }}>分类管理:</Text>
            {(budgetData.categories as BudgetCategoryItem[]).map((c) => (
              <Tag key={c.id} closable color={c.color}
                onClose={(e) => { e.preventDefault(); deleteCategoryMutation.mutate(c.id); }}>
                <span style={{ cursor: 'pointer' }}
                  onClick={() => { setEditingCategory(c); categoryForm.setFieldsValue(c); setCategoryModalOpen(true); }}>
                  {c.name}
                </span>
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

      {trendData?.trend?.length ? (
        <Card size="small" title="预算趋势" className="budget-trend-card" style={{ marginBottom: 16 }}
          extra={<Button type="text" size="small" icon={trendCollapsed ? <DownOutlined /> : <UpOutlined />} onClick={() => { const next = !trendCollapsed; setTrendCollapsed(next); saveChartCollapsed({ trend: next, pie: pieCollapsed }); }}>{trendCollapsed ? '展开' : '收起'}</Button>}>
          {!trendCollapsed && <ChartErrorBoundary><LazyChart option={trendOption} style={{ height: 280 }} /></ChartErrorBoundary>}
        </Card>
      ) : null}

      {/* 燃尽预估 */}
      {burnRate && !isOverBudget && budgetData!.remaining > 0 && (
        <Alert type="info" showIcon icon={<FireOutlined />}
          title={<Space size="middle"><span><ClockCircleOutlined /> 预估剩余 <Text strong style={{ margin: '0 4px', color: '#0891b2' }}>{burnRate.estimatedDays}天</Text>({burnRate.estimatedMonths}个月)</span><Text type="secondary">|</Text><span>月均 ¥{burnRate.avgMonthly.toLocaleString()}</span><Text type="secondary">|</Text><span>日均 ¥{burnRate.dailyBurn.toLocaleString()}</span></Space>}
          style={{ marginBottom: 16 }} />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} md={8}>
          <Card size="small" title="成本分布" className="budget-pie-card"
            extra={<Button type="text" size="small" icon={pieCollapsed ? <DownOutlined /> : <UpOutlined />} onClick={() => { const next = !pieCollapsed; setPieCollapsed(next); saveChartCollapsed({ trend: trendCollapsed, pie: next }); }}>{pieCollapsed ? '展开' : '收起'}</Button>}>
            {!pieCollapsed && (hasCostData ? <ChartErrorBoundary><LazyChart option={pieOption} onEvents={{ click: onPieClick }} style={{ height: 240 }} /></ChartErrorBoundary> : (
              <div style={{ textAlign: 'center', padding: '40px 0' }}>
                <Empty description="暂无成本数据" image={Empty.PRESENTED_IMAGE_SIMPLE}>
                  <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => { setEditingCostEntry(null); costEntryForm.resetFields(); costEntryForm.setFieldsValue({ date: dayjs() }); setCostEntryModalOpen(true); }}>添加第一笔花费</Button>
                </Empty>
              </div>
            ))}
          </Card>
        </Col>
        <Col xs={24} md={16}>
          <Dropdown menu={{ items: contextMenuItems, onClick: ({ key }) => handleContextMenuAction(key) }} trigger={['contextMenu']}>
          <Card size="small"
          title={<Space><span>花费记录</span>{selectedRowKeys.length > 0 && <Tag color="blue">{selectedRowKeys.length} 条已选</Tag>}</Space>}
          className="budget-table-card"
          role="region"
          aria-label="花费记录表格"
          extra={
              <Space size={6} wrap>
                <Space size={4} wrap>
                  {quickFilterTags.map((tag) => (
                    <Button 
                      key={tag.key} 
                      type={quickFilter === tag.key ? 'primary' : 'text'} 
                      size="small"
                      onClick={() => handleQuickFilter(quickFilter === tag.key ? null : tag.key)}
                    >
                      {tag.label}
                    </Button>
                  ))}
                  {(quickFilter || dateRange || categoryFilter) && (
                    <Button type="text" size="small" icon={<ClearOutlined />} onClick={() => handleQuickFilter(null)}>
                      清除
                    </Button>
                  )}
                </Space>
                <Divider orientation="vertical" style={{ marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0, height: 24 }} />
                <Select 
                  allowClear 
                  placeholder="分类" 
                  style={{ width: 90 }} 
                  size="small" 
                  value={categoryFilter} 
                  onChange={(val) => { setCategoryFilter(val || null); setQuickFilter(null); }} 
                  options={[
                    { label: '人力成本', value: 'labor' }, 
                    { label: '材料成本', value: 'material' }, 
                    { label: '其他成本', value: 'other' }
                  ]} 
                />
                <RangePicker size="small" value={dateRange} onChange={(dates) => { setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null); setQuickFilter(null); }} allowClear style={{ width: 200 }} />
              </Space>
            }>
            {selectedRowKeys.length > 0 && (
              <div className="budget-batch-bar">
                <Text>已选择 <Text strong>{selectedRowKeys.length}</Text> 条记录</Text>
                <Space><Button size="small" onClick={() => setSelectedRowKeys([])}>取消选择</Button><Button size="small" danger icon={<DeleteOutlined />} onClick={() => setBatchDeleteModalOpen(true)}>批量删除</Button></Space>
              </div>
            )}
            <Table dataSource={filteredEntries} columns={visibleColumns} rowKey="id" rowSelection={rowSelection}
              pagination={{
                current: currentPage, pageSize, total: entryTotal,
                size: 'small', showSizeChanger: true, pageSizeOptions: ['20', '50', '100'],
                showTotal: (total) => `共${total} 条`,
                onChange: (p, ps) => { if (ps !== pageSize) { setPageSize(ps); setCurrentPage(1); } else setCurrentPage(p); },
              }} size={tableSize} scroll={{ x: 820 }}
              onRow={(record) => ({ onClick: () => { if (!inlineEditId) { setDetailTarget(record); setDetailDrawerOpen(true); } }, onDoubleClick: () => { startInlineEdit(record, 'description'); }, onContextMenu: (e) => { e.preventDefault(); setContextTarget(record); }, style: { cursor: inlineEditId === record.id ? 'default' : 'pointer' } })}
              locale={{ emptyText: <Empty description="暂无花费记录" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }} />
          </Card>
          </Dropdown>
        </Col>
      </Row>

      {/* ============ Modals ============ */}

      <Modal title={editingBudget ? '编辑预算' : '设置预算'} open={budgetModalOpen} onCancel={() => setBudgetModalOpen(false)} onOk={() => budgetForm.submit()} confirmLoading={budgetMutation.isPending} destroyOnHidden>
        <Form form={budgetForm} layout="vertical" onFinish={(values) => budgetMutation.mutate(values)}>
          <Form.Item name="totalBudget" label="总预算(¥)" rules={[{ required: true, message: '请输入总预算' }, { type: 'number', min: 1, message: '预算金额需大于0' }]}><InputNumber style={{ width: '100%' }} min={1} step={1000} placeholder="输入总预算金额" /></Form.Item>
          <Form.Item name="laborRate" label="默认工时费率 (¥/小时)"><InputNumber style={{ width: '100%' }} min={0} step={10} placeholder="输入工时费率" /></Form.Item>
          <Form.Item name="name" label="预算名称"><Input placeholder="可选，例如：'2026 Q2 预算'" /></Form.Item>
          <Form.Item name="description" label="备注"><Input.TextArea rows={2} placeholder="可选备注信息" /></Form.Item>
        </Form>
      </Modal>

      <Modal title={editingCostEntry ? '编辑花费' : '记录花费'} open={costEntryModalOpen} onCancel={() => { setCostEntryModalOpen(false); setEditingCostEntry(null); }} onOk={() => costEntryForm.submit()} confirmLoading={costEntryMutation.isPending} destroyOnHidden>
        <Form form={costEntryForm} layout="vertical" onFinish={(values) => costEntryMutation.mutate({ ...values, date: values.date.format ? values.date.format('YYYY-MM-DD') : values.date })}>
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
          <Form.Item name="description" label="描述" rules={[{ required: true, message: '请输入描述' }]}><Input placeholder="例如：采购开发服务器、外包设计费..." /></Form.Item>
          <Form.Item name="amount" label="金额 (¥)" rules={[{ required: true, message: '请输入金额' }, { type: 'number', min: 0.01, message: '金额需大于0' }]}>
            <InputNumber style={{ width: '100%' }} min={0} step={100} placeholder="输入金额" precision={2} />
          </Form.Item>
          <Form.Item label="快捷金额">
            <Space wrap size={[4, 4]}>
              {[100, 500, 1000, 5000, 10000, 50000].map((val) => (
                <Button key={val} size="small" onClick={() => {
                  const current = costEntryForm.getFieldValue('amount') || 0;
                  costEntryForm.setFieldsValue({ amount: current + val });
                }}>+{val >= 10000 ? `¥${val / 10000}万` : `¥${val.toLocaleString()}`}</Button>
              ))}
            </Space>
          </Form.Item>
          <Form.Item name="date" label="日期" rules={[{ required: true, message: '请选择日期' }]}><DatePicker style={{ width: '100%' }} /></Form.Item>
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

      <Modal title="确认删除" open={deleteModalOpen} onOk={() => deleteTarget && deleteEntryMutation.mutate(deleteTarget.id)} onCancel={() => { setDeleteModalOpen(false); setDeleteTarget(null); }} confirmLoading={deleteEntryMutation.isPending} okText="确认删除" cancelText="取消" okButtonProps={{ danger: true }}>
        <Space orientation="vertical"><Text>确定要删除以下成本条目吗？删除后可在5秒内撤销。</Text>
          {deleteTarget && <Card size="small" className="bg-subtle"><Space orientation="vertical" size="small"><Text><Text strong>分类：</Text><Tag color={categoryTagColors[deleteTarget.category]}>{categoryLabels[deleteTarget.category]}</Tag></Text><Text><Text strong>描述：</Text>{deleteTarget.description}</Text><Text><Text strong>金额：</Text><Text style={{ color: '#cf1322' }}>¥{deleteTarget.amount.toLocaleString()}</Text></Text><Text><Text strong>日期：</Text>{dayjs(deleteTarget.date).format('YYYY-MM-DD')}</Text></Space></Card>}
        </Space>
      </Modal>

      <Modal title="批量删除确认" open={batchDeleteModalOpen} onOk={() => batchDeleteMutation.mutate(selectedRowKeys as string[])} onCancel={() => setBatchDeleteModalOpen(false)} confirmLoading={batchDeleteMutation.isPending} okText="确认删除" cancelText="取消" okButtonProps={{ danger: true }}>
        <Text>确定要删除已选择的 <Text strong>{selectedRowKeys.length}</Text> 条成本条目吗？此操作不可恢复。</Text>
      </Modal>

      <Modal title="成本条目详情" open={detailDrawerOpen} onCancel={() => setDetailDrawerOpen(false)} width={640} centered destroyOnHidden
        footer={<Space><Button icon={<CopyOutlined />} onClick={() => { if (detailTarget) { handleCopyEntry(detailTarget); setDetailDrawerOpen(false); } }}>复制</Button><Button type="primary" icon={<EditOutlined />} onClick={() => { if (detailTarget) { setEditingCostEntry(detailTarget); costEntryForm.setFieldsValue({ category: detailTarget.category, description: detailTarget.description, amount: detailTarget.amount, date: dayjs(detailTarget.date) }); setDetailDrawerOpen(false); setCostEntryModalOpen(true); } }}>编辑</Button><Button danger icon={<DeleteOutlined />} onClick={() => { if (detailTarget) { setDeleteTarget(detailTarget); setDetailDrawerOpen(false); setDeleteModalOpen(true); } }}>删除</Button><Button onClick={() => setDetailDrawerOpen(false)}>关闭</Button></Space>}>
        {detailTarget && (<>
          <Descriptions column={1} bordered size="small" style={{ marginBottom: 16 }} items={[
            { key: '1', label: '分类', children: <Tag color={categoryTagColors[detailTarget.category]}>{categoryLabels[detailTarget.category]}</Tag> },
            { key: '2', label: '金额', children: <Text strong style={{ color: '#cf1322', fontSize: 16 }}>¥{detailTarget.amount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</Text> },
            { key: '3', label: '日期', children: dayjs(detailTarget.date).format('YYYY年MM月DD日') },
            { key: '4', label: '描述', children: detailTarget.description },
            { key: '5', label: '创建人', children: detailTarget.createdBy?.username || '-' },
          ]} />
          {detailTarget.timeEntry && <Card title="关联工时记录" size="small" style={{ marginTop: 16 }}><Descriptions column={1} size="small" items={[{ key: '1', label: '工时', children: <Tag color="cyan">{detailTarget.timeEntry.hours}h</Tag> }, { key: '2', label: '描述', children: detailTarget.timeEntry.description || '-' }, { key: '3', label: '日期', children: dayjs(detailTarget.timeEntry.date).format('YYYY-MM-DD') }, { key: '4', label: '关联任务', children: <Text code>{detailTarget.timeEntry.taskId}</Text> }]} /></Card>}
          {budgetData && budgetData.totalBudget > 0 && (
            <Card title="预算占比" size="small" style={{ marginTop: 16 }}><Space orientation="vertical" style={{ width: '100%' }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><Text type="secondary">单项占比</Text><Text strong>{((detailTarget.amount / budgetData.totalBudget) * 100).toFixed(1)}%</Text></div><Progress percent={Math.min((detailTarget.amount / budgetData.totalBudget) * 100, 100)} size="small" status={detailTarget.amount > budgetData.totalBudget ? 'exception' : 'normal'} strokeColor={detailTarget.amount > budgetData.remaining ? '#cf1322' : '#0891b2'} /></Space></Card>
          )}
        </>)}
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
            <Input placeholder="例如：差旅费、培训费、软件许可费..." />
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

export default memo(BudgetTab);