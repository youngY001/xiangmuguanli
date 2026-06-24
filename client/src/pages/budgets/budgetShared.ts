// ============ 预算模块共享类型与常量 ============
// BudgetPage 和 BudgetTab 共用，消除代码重复

import type dayjs from 'dayjs';

// ── 类型 ──

export interface BudgetItem {
  id: string;
  totalBudget: number;
  laborRate: number | null;
  name: string | null;
  description: string | null;
}

export interface BudgetCategoryItem {
  id: string;
  budgetId: string;
  name: string;
  color: string;
  sortOrder: number;
}

export interface CostEntryItem {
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
  timeEntry: {
    id: string;
    hours: number;
    description: string | null;
    date: string;
    taskId: string;
  } | null;
}

export interface BudgetData {
  budget: BudgetItem | null;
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

export interface AuditLogItem {
  id: string;
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  entityName: string | null;
  changes: Record<string, { old: unknown; new: unknown }> | null;
  createdAt: string;
  user: { id: string; username: string; avatar: string | null };
}

export interface TrendItem {
  month: string;
  labor: number;
  material: number;
  other: number;
  total: number;
  cumulative: number;
  budgetLine: number;
}

// ── 常量 ──

export const CATEGORY_COLORS: Record<string, string> = {
  labor: '#0891b2',
  material: '#fa8c16',
  other: '#9333ea',
};

export const categoryLabels: Record<string, string> = {
  labor: '人力成本',
  material: '材料成本',
  other: '其他成本',
};

export function resolveCategoryLabel(cat: string): string {
  return categoryLabels[cat] || cat;
}

export function getCategoryColor(entry: { category: string; categoryRel?: { color?: string } | null }): string {
  if (entry.categoryRel?.color) return entry.categoryRel.color;
  return CATEGORY_COLORS[entry.category] || '#8c8c8c';
}

export const categoryTagColors: Record<string, string> = {
  labor: 'blue',
  material: 'orange',
  other: 'purple',
};

export const ALERT_THRESHOLD = 80;

export const quickFilterTags = [
  { key: 'thisMonth', label: '本月' },
  { key: 'thisQuarter', label: '本季度' },
  { key: 'last30', label: '近30天' },
  { key: 'labor', label: '人力成本' },
  { key: 'material', label: '材料成本' },
  { key: 'other', label: '其他成本' },
];

// ── 工具函数 ──

/** 根据分类获取过滤后的成本条目 */
export function filterEntries(
  entries: CostEntryItem[],
  searchText: string,
  dateRange: [dayjs.Dayjs, dayjs.Dayjs] | null,
  categoryFilter: string | null,
) {
  let result = entries;
  if (searchText) {
    const lower = searchText.toLowerCase();
    result = result.filter(
      (e) =>
        e.description.toLowerCase().includes(lower) ||
        categoryLabels[e.category]?.includes(searchText),
    );
  }
  if (dateRange) {
    result = result.filter((e) => {
      const d = dayjs(e.date);
      return d.isAfter(dateRange[0].startOf('day')) && d.isBefore(dateRange[1].endOf('day'));
    });
  }
  if (categoryFilter) {
    result = result.filter((e) => e.category === categoryFilter);
  }
  return result;
}

/** 计算燃尽预估 */
export function computeBurnRate(
  trendData: { trend: TrendItem[] } | undefined,
  budgetData: BudgetData | undefined | null,
) {
  if (!trendData?.trend?.length || !budgetData) return null;
  const monthsWithData = trendData.trend.filter((t) => t.total > 0);
  if (monthsWithData.length === 0) return null;
  const avgMonthly =
    monthsWithData.reduce((sum, t) => sum + t.total, 0) / monthsWithData.length;
  if (avgMonthly <= 0 || budgetData.remaining <= 0) return null;
  const estimatedMonths = budgetData.remaining / avgMonthly;
  const estimatedDays = Math.round(estimatedMonths * 30);
  return {
    avgMonthly: Math.round(avgMonthly * 100) / 100,
    estimatedMonths: Math.round(estimatedMonths * 10) / 10,
    estimatedDays,
    dailyBurn: Math.round((avgMonthly / 30) * 100) / 100,
  };
}

/** 构建 ECharts 饼图配置 */
export function buildPieOption(budgetData: BudgetData | undefined | null) {
  if (!budgetData) return {};
  return {
    tooltip: { trigger: 'item' as const, formatter: '{b}: ¥{c} ({d}%)' },
    legend: { bottom: '0%' },
    series: [
      {
        name: '成本分布',
        type: 'pie' as const,
        radius: ['50%', '75%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' }, scaleSize: 8 },
        animationDuration: 1000,
        animationEasing: 'cubicOut' as const,
        data: ([
          { value: budgetData.laborCost, name: '人力成本', itemStyle: { color: '#0891b2' } },
          { value: budgetData.materialCost, name: '材料成本', itemStyle: { color: '#fa8c16' } },
          { value: budgetData.otherCost, name: '其他成本', itemStyle: { color: '#9333ea' } },
        ] as const).filter((d) => d.value > 0),
      },
    ],
  };
}

/** 构建 ECharts 趋势图配置 */
export function buildTrendOption(
  trendData: { trend: TrendItem[]; totalBudget?: number } | undefined,
) {
  if (!trendData?.trend?.length) return {};
  const months = trendData.trend.map((t) => t.month);
  return {
    animationDuration: 800,
    tooltip: {
      trigger: 'axis' as const,
      formatter: (params: unknown[]) => {
        const p = params as Array<{ axisValue?: string; seriesName?: string; value?: number; marker?: string }>;
        let r = `<strong>${p[0]?.axisValue}</strong><br/>`;
        p.forEach((item) => {
          if (item.seriesName !== '预算线' && item.value != null)
            r += `${item.marker} ${item.seriesName}: ¥${item.value.toLocaleString()}<br/>`;
        });
        const bp = p.find((item) => item.seriesName === '预算线');
        if (bp?.value != null) r += `${bp.marker} 预算上限: ¥${bp.value.toLocaleString()}`;
        return r;
      },
    },
    legend: {
      data: ['人力成本', '材料成本', '其他成本', '累计成本', '预算线'],
      bottom: '0%',
    },
    grid: { left: '3%', right: '4%', bottom: '12%', top: '8%', containLabel: true },
    xAxis: {
      type: 'category' as const,
      data: months,
      axisLabel: { rotate: 30, fontSize: 11 },
    },
    yAxis: {
      type: 'value' as const,
      axisLabel: { formatter: (v: number) => `¥${(v / 1000).toFixed(0)}k` },
    },
    series: [
      {
        name: '人力成本', type: 'bar', stack: 'cost',
        data: trendData.trend.map((t) => t.labor),
        itemStyle: { color: '#0891b2' }, barWidth: '50%',
      },
      {
        name: '材料成本', type: 'bar', stack: 'cost',
        data: trendData.trend.map((t) => t.material),
        itemStyle: { color: '#fa8c16' },
      },
      {
        name: '其他成本', type: 'bar', stack: 'cost',
        data: trendData.trend.map((t) => t.other),
        itemStyle: { color: '#9333ea', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: '累计成本', type: 'line',
        data: trendData.trend.map((t) => t.cumulative),
        smooth: true,
        lineStyle: { color: '#cf1322', width: 2 },
        itemStyle: { color: '#cf1322' },
        symbol: 'circle', symbolSize: 6,
      },
      {
        name: '预算线', type: 'line',
        data: trendData.trend.map(() => trendData.totalBudget || 0),
        lineStyle: { color: '#52c41a', width: 2, type: 'dashed' as const },
        itemStyle: { color: '#52c41a' },
        symbol: 'none',
      },
    ],
  };
}