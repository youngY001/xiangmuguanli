/** ========================================
 *  ActivityLog - 操作日志组件
 *  展示项目或全局的操作记录时间线
 * ======================================== */

import React, { type FC, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Timeline, Typography, Tag, Space, Skeleton, Empty, Segmented, Button,
} from 'antd';
import {
  UserOutlined,
  ClockCircleOutlined, ReloadOutlined, AuditOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { ACTION_LABELS, ACTION_COLORS, ENTITY_LABELS } from '@/constants/status';

dayjs.extend(relativeTime);

const { Text } = Typography;

// ============ 类型 ============

interface ActivityLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  entityName?: string | null;
  changes?: Record<string, { old: unknown; new: unknown }>;
  userId: string;
  user?: {
    id: string;
    username: string;
    avatar: string | null;
    role: string;
  } | null;
  projectId?: string | null;
  project?: {
    id: string;
    name: string;
  } | null;
  createdAt: string;
}

// ============ 常量 ============

const FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'CREATE', label: '创建' },
  { value: 'UPDATE', label: '更新' },
  { value: 'DELETE', label: '删除' },
  { value: 'APPROVE', label: '审批' },
];

// ============ 渲染字段变更 ============

function renderChangeItem(key: string, oldVal: unknown, newVal: unknown) {
  const fieldLabels: Record<string, string> = {
    name: '名称', title: '标题', status: '状态', priority: '优先级',
    progress: '进度', description: '描述', dueDate: '截止日期',
    totalBudget: '总预算', amount: '金额', category: '分类',
    role: '角色', hours: '工时', startDate: '开始日期', endDate: '结束日期',
    assigneeId: '指派人', parentId: '父级', content: '内容',
    goal: '目标', sortOrder: '排序', isPinned: '置顶',
    type: '类型', version: '版本', severity: '严重程度',
    probability: '概率', impact: '影响', category: '分类',
    updatedFields: '更新字段', customRoleId: '自定义角色',
    budgetId: '预算ID', laborRate: '工时费率', description: '描述',
    notes: '备注', isRecurring: '定期费用', recurringInterval: '重复周期',
    timeEntryId: '工时记录ID', categoryId: '分类ID', lastRecurredAt: '上次重复时间',
    avatar: '头像', email: '邮箱', username: '用户名',
    password: '密码', isActive: '是否激活', lastLoginAt: '最后登录时间',
    createdAt: '创建时间', updatedAt: '更新时间', deletedAt: '删除时间',
    completedAt: '完成时间', startedAt: '开始时间', endedAt: '结束时间',
    estimatedHours: '预估工时', actualHours: '实际工时', remainingHours: '剩余工时',
    tags: '标签', attachments: '附件', comments: '评论',
    customFields: '自定义字段', metadata: '元数据', config: '配置',
    settings: '设置', preferences: '偏好设置', theme: '主题',
    locale: '语言', timezone: '时区', currency: '货币',
    color: '颜色', icon: '图标', image: '图片',
    url: '链接', path: '路径', size: '大小',
    mimeType: '文件类型', extension: '扩展名', duration: '时长',
    percentage: '百分比', ratio: '比率', value: '值',
    count: '数量', total: '总计', sum: '总和',
    avg: '平均值', min: '最小值', max: '最大值',
    limit: '限制', offset: '偏移量', page: '页码',
    pageSize: '每页数量', sort: '排序', filter: '过滤器',
    search: '搜索', query: '查询', keyword: '关键词',
    scope: '范围', mode: '模式', view: '视图',
    layout: '布局', format: '格式', style: '样式',
    template: '模板', theme: '主题', skin: '皮肤',
    colorScheme: '配色方案', font: '字体', fontSize: '字号',
    lineHeight: '行高', spacing: '间距', margin: '外边距',
    padding: '内边距', border: '边框', background: '背景',
    foreground: '前景', primaryColor: '主色', secondaryColor: '辅色',
    accentColor: '强调色', dangerColor: '危险色', warningColor: '警告色',
    successColor: '成功色', infoColor: '信息色', textColor: '文字色',
    linkColor: '链接色', hoverColor: '悬停色', activeColor: '激活色',
    disabledColor: '禁用色', visitedColor: '已访问色', focusColor: '聚焦色',
    shadowColor: '阴影色', overlayColor: '遮罩色', glassColor: '毛玻璃色',
    borderRadius: '圆角', shadow: '阴影', elevation: '层级',
    zIndex: 'Z轴索引', index: '索引', order: '顺序',
    position: '位置', alignment: '对齐方式', justification: '对齐方式',
    direction: '方向', orientation: '方向', rotation: '旋转',
    scale: '缩放', opacity: '透明度', visibility: '可见性',
    display: '显示', hidden: '隐藏', collapsed: '折叠',
    expanded: '展开', locked: '锁定', unlocked: '解锁',
    enabled: '启用', disabled: '禁用', active: '激活',
    inactive: '未激活', current: '当前', previous: '上一个',
    next: '下一个', first: '第一个', last: '最后一个',
    index: '索引', position: '位置', rank: '排名',
    score: '评分', rating: '评分', grade: '等级',
    level: '级别', stage: '阶段', phase: '阶段',
    step: '步骤', task: '任务', subtask: '子任务',
    issue: '问题', bug: '缺陷', feature: '功能',
    enhancement: '增强', improvement: '改进', fix: '修复',
    hotfix: '紧急修复', patch: '补丁', release: '发布',
    version: '版本', tag: '标签', branch: '分支',
    commit: '提交', merge: '合并', checkout: '检出',
    pullRequest: '拉取请求', push: '推送', fetch: '获取',
    pull: '拉取', rebase: '变基', cherryPick: '挑拣',
    revert: '恢复', reset: '重置', stash: '暂存',
    unstash: '取消暂存', apply: '应用', save: '保存',
    update: '更新', refresh: '刷新', reload: '重新加载',
    clear: '清空', reset: '重置', cancel: '取消',
    confirm: '确认', submit: '提交', publish: '发布',
    draft: '草稿', preview: '预览', review: '审核',
    approval: '审批', rejection: '驳回', acceptance: '接受',
    verification: '验证', validation: '校验', check: '检查',
    test: '测试', audit: '审计', log: '日志',
    history: '历史', record: '记录', entry: '条目',
    note: '备注', comment: '评论', feedback: '反馈',
    review: '评审', rating: '评级', score: '分数',
    grade: '等级', rank: '排名', position: '位置',
    status: '状态', priority: '优先级', severity: '严重程度',
    urgency: '紧急程度', impact: '影响范围', scope: '范围',
    complexity: '复杂度', difficulty: '难度', effort: '工作量',
    estimate: '预估', actual: '实际', remaining: '剩余',
    spent: '已花费', used: '已使用', available: '可用',
    total: '总计', capacity: '容量', limit: '限制',
    quota: '配额', allocation: '分配', budget: '预算',
    cost: '成本', expense: '支出', income: '收入',
    revenue: '收益', profit: '利润', margin: '利润率',
    percentage: '百分比', rate: '比率', ratio: '比例',
    amount: '金额', value: '数值', count: '数量',
    quantity: '数量', sum: '总和', average: '平均值',
    minimum: '最小值', maximum: '最大值', median: '中位数',
    mode: '众数', range: '范围', variance: '方差',
    standardDeviation: '标准差', percentile: '百分位数',
  };
  const label = fieldLabels[key] || key;
  
  // 特殊处理 updatedFields 和其他可能是数组/对象的字段
  const formatValue = (val: unknown): string => {
    if (val === null || val === undefined) return '空';
    if (Array.isArray(val)) {
      if (val.length === 0) return '[]';
      return val.map(v => fieldLabels[v] || String(v)).join(', ');
    }
    if (typeof val === 'object') {
      return JSON.stringify(val);
    }
    return String(val);
  };
  
  // 对于 updatedFields，只显示变更内容，不显示 from/to
  if (key === 'updatedFields') {
    const displayVal = newVal || oldVal;
    return (
      <div key={key} style={{ fontSize: 12, marginTop: 2 }}>
        <Text type="secondary">{label}: </Text>
        <Text strong style={{ color: '#0891b2' }}>{formatValue(displayVal)}</Text>
      </div>
    );
  }
  
  return (
    <div key={key} style={{ fontSize: 12, marginTop: 2 }}>
      <Text type="secondary">{label}: </Text>
      <Text delete style={{ color: '#cf1322' }}>{formatValue(oldVal)}</Text>
      <Text type="secondary"> → </Text>
      <Text strong style={{ color: '#0891b2' }}>{formatValue(newVal)}</Text>
    </div>
  );
}

// ============ 组件 ============

interface Props {
  projectId?: string;
  limit?: number;
}

const ActivityLog: FC<Props> = ({ projectId, limit = 50 }) => {
  const [filter, setFilter] = useState<string>('all');

  const queryKey = projectId
    ? ['activity-log', projectId]
    : ['activity-log-all'];

  const queryFn = async () => {
    const url = projectId
      ? `/api/audit-logs?projectId=${projectId}&limit=${limit}`
      : `/api/audit-logs?limit=${limit}`;
    const res = await api.get<ApiResponse<ActivityLogEntry[]>>(url);
    return (res.data.data || []) as ActivityLogEntry[];
  };

  const { data: logs, isLoading, refetch } = useQuery({
    queryKey,
    queryFn,
    staleTime: 30000,
    gcTime: 180000,
    enabled: true,
  });

  const filteredLogs = useMemo(() => {
    if (!logs) return [];
    if (filter === 'all') return logs;
    return logs.filter((l) => l.action === filter);
  }, [logs, filter]);

  const timelineItems = useMemo(() => {
    if (!filteredLogs?.length) return [];
    return filteredLogs.map((entry) => {
      const actionLabel = ACTION_LABELS[entry.action] || entry.action;
      const actionColor = ACTION_COLORS[entry.action] || 'default';
      const entityLabel = ENTITY_LABELS[entry.entityType] || entry.entityType;
      const userName = entry.user?.username || '未知用户';

      return {
        color: entry.action === 'DELETE' ? 'red' : entry.action === 'CREATE' ? 'green' : 'blue',
        content: (
          <div style={{ padding: '4px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <UserOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
              <Text strong style={{ fontSize: 13 }}>{userName}</Text>
              <Tag color={actionColor}>{actionLabel}</Tag>
              <Tag>{entityLabel}</Tag>
              {entry.entityName && (
                <Text style={{ fontSize: 13 }}>{entry.entityName}</Text>
              )}
            </div>
            {entry.changes && Object.keys(entry.changes).length > 0 && (
              <div style={{ marginTop: 4, marginLeft: 20 }}>
                {Object.entries(entry.changes).map(([key, val]: [string, any]) =>
                  renderChangeItem(key, val.old ?? val.from, val.new ?? val.to),
                )}
              </div>
            )}
            <div style={{ marginTop: 4, marginLeft: 20 }}>
              <Space size={8}>
                <ClockCircleOutlined style={{ color: '#bfbfbf', fontSize: 11 }} />
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {dayjs(entry.createdAt).fromNow()}
                </Text>
                {entry.project?.name && !projectId && (
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    · {entry.project.name}
                  </Text>
                )}
              </Space>
            </div>
          </div>
        ),
      };
    });
  }, [filteredLogs, projectId]);

  return (
    <div role="region" aria-label="操作日志">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Space>
          <AuditOutlined style={{ color: '#0891b2' }} />
          <Text strong>操作记录</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {(filteredLogs || []).length} 条
          </Text>
        </Space>
        <Space>
          <Segmented
            size="small"
            value={filter}
            onChange={(val) => setFilter(val as string)}
            options={FILTER_OPTIONS}
          />
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => refetch()}
            loading={isLoading}
          >
            刷新
          </Button>
        </Space>
      </div>

      {isLoading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : filteredLogs.length === 0 ? (
        <Empty
          description={filter === 'all' ? '暂无操作记录' : '无匹配的操作记录'}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      ) : (
        <Timeline items={timelineItems} />
      )}
    </div>
  );
};

export default React.memo(ActivityLog);
