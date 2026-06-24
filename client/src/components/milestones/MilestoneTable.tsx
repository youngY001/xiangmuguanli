import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Table, Tag, Space, Button, Typography, Progress, Popconfirm, Tooltip,
  Input, Select, Dropdown, Badge, Timeline, Empty, Skeleton, theme,
  Segmented,
} from 'antd';
import type { InputRef } from 'antd';
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table';
import type { MenuProps } from 'antd';
import type { FilterValue, SorterResult } from 'antd/es/table/interface';
import {
  EditOutlined, DeleteOutlined, FlagOutlined, ClockCircleOutlined,
  SearchOutlined, WarningOutlined, CheckCircleOutlined,
  SyncOutlined, MoreOutlined, ClearOutlined, HolderOutlined,
  PlusOutlined, SwapOutlined, PartitionOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import MilestoneGantt from './MilestoneGantt';
import { motion, AnimatePresence } from 'framer-motion';
import { ResizableTitle } from '../common/ResizableTableHeader';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Text } = Typography;

// ===== 类型定义 =====

export interface MilestoneRecord {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  dueDate: string | null;
  actualStartDate?: string | null;
  actualEndDate?: string | null;
  status: string;
  sortOrder: number;
  progress: number;
  priority?: string;
  tags?: string[];
  isOverdue?: boolean;
  taskStats?: { total: number; completed: number };
  _count: { tasks: number };
  createdAt: string;
  updatedAt: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending: '待开始',
  in_progress: '进行中',
  completed: '已完成',
};

const STATUS_COLORS: Record<string, string> = {
  pending: 'default',
  in_progress: 'processing',
  completed: 'success',
};

const PRIORITY_LABELS: Record<string, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

const PRIORITY_COLORS: Record<string, string> = {
  high: '#ff4d4f',
  medium: '#faad14',
  low: '#52c41a',
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  pending: <ClockCircleOutlined />,
  in_progress: <SyncOutlined />,
  completed: <CheckCircleOutlined />,
};

// 状态切换选项（排除当前状态）
function getStatusChangeOptions(currentStatus: string) {
  const all = [
    { value: 'pending', label: '待开始', icon: <ClockCircleOutlined /> },
    { value: 'in_progress', label: '进行中', icon: <SyncOutlined /> },
    { value: 'completed', label: '已完成', icon: <CheckCircleOutlined /> },
  ];
  return all.filter((o) => o.value !== currentStatus);
}

const PAGE_SIZE_OPTIONS = [10, 20, 50];

// ===== 组件 Props =====

interface Props {
  milestones: MilestoneRecord[];
  loading: boolean;
  compact?: boolean;
  sortable?: boolean;
  onEdit: (milestone: MilestoneRecord) => void;
  onDelete: (id: string) => void;
  onUndoDelete?: (id: string) => void;
  onCreate?: () => void;
  onStatusChange?: (id: string, status: string) => void;
  onBatchDelete?: (ids: string[]) => void;
  onBatchStatus?: (ids: string[], status: string) => void;
  onReorder?: (items: { id: string; sortOrder: number }[]) => void;
}

// ===== 搜索防抖 Hook =====

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

// ===== 组件（React.memo 优化） =====

const MilestoneTable: React.FC<Props> = React.memo(
  ({
    milestones,
    loading,
    compact = false,
    sortable = false,
    onEdit,
    onDelete,
    onUndoDelete: _onUndoDelete,
    onCreate,
    onStatusChange,
    onBatchDelete,
    onBatchStatus,
    onReorder: _onReorder,
  }) => {
    const { token } = theme.useToken();
    const searchInputRef = useRef<InputRef>(null);

    const [searchText, setSearchText] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
    const [viewMode, setViewMode] = useState<'table' | 'timeline' | 'gantt'>('table');
    
    // ===== 列宽状态管理 =====
    const [columnWidths, setColumnWidths] = useState<Record<string, number>>({
      name: compact ? 180 : 220,
      description: 180,
      dueDate: compact ? 100 : 125,
      priority: compact ? 36 : 80,
      status: compact ? 90 : 105,
      progress: 145,
      tags: 150,
      taskCount: compact ? 55 : 95,
      actions: compact ? 120 : 175,
    });
    
    // ===== 可拖拽表头配置 =====
    const tableComponents = useMemo(() => {
      return {
        header: {
          cell: (props: any) => {
            const column = props.column;
            
            if (!column) {
              return <th {...props} />;
            }
            
            const key = column.key || column.dataIndex;
            
            if (key && columnWidths[key]) {
              return (
                <ResizableTitle
                  {...props}
                  width={columnWidths[key]}
                  minWidth={key === 'actions' ? 100 : key === 'priority' ? 36 : 60}
                  onResize={(_e, data) => {
                    setColumnWidths((prev) => ({
                      ...prev,
                      [key]: data.size.width,
                    }));
                  }}
                />
              );
            }
            
            return <th {...props} />;
          },
        },
      };
    }, [columnWidths]);

    // 搜索防抖 300ms
    const debouncedSearch = useDebounce(searchText, 300);

    // 键盘快捷键：Escape 清除筛选
    useEffect(() => {
      const handler = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setSearchText('');
          setStatusFilter('all');
          setSelectedRowKeys([]);
        }
        // Ctrl+K / Cmd+K 聚焦搜索
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      };
      window.addEventListener('keydown', handler);
      return () => window.removeEventListener('keydown', handler);
    }, []);

    // 本地筛选（基于防抖后的搜索文本）
    const filteredData = useMemo(() => {
      return milestones.filter((m) => {
        const matchSearch =
          !debouncedSearch ||
          m.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
          (m.description && m.description.toLowerCase().includes(debouncedSearch.toLowerCase())) ||
          (m.tags && m.tags.some((tag) => tag.toLowerCase().includes(debouncedSearch.toLowerCase())));
        const matchStatus = statusFilter === 'all' || m.status === statusFilter;
        return matchSearch && matchStatus;
      });
    }, [milestones, debouncedSearch, statusFilter]);

    const hasSelection = selectedRowKeys.length > 0;
    const isFiltered = debouncedSearch !== '' || statusFilter !== 'all';

    // 清除所有筛选
    const clearFilters = useCallback(() => {
      setSearchText('');
      setStatusFilter('all');
      setSelectedRowKeys([]);
    }, []);

    // 批量操作菜单
    const batchMenuItems: MenuProps['items'] = useMemo(
      () => [
        {
          key: 'batch-complete',
          label: `标记为已完成 (${selectedRowKeys.length})`,
          icon: <CheckCircleOutlined />,
          onClick: () => {
            onBatchStatus?.(selectedRowKeys, 'completed');
            setSelectedRowKeys([]);
          },
        },
        {
          key: 'batch-progress',
          label: `标记为进行中 (${selectedRowKeys.length})`,
          icon: <SyncOutlined />,
          onClick: () => {
            onBatchStatus?.(selectedRowKeys, 'in_progress');
            setSelectedRowKeys([]);
          },
        },
        { type: 'divider' },
        {
          key: 'batch-delete',
          label: `批量删除 (${selectedRowKeys.length})`,
          icon: <DeleteOutlined />,
          danger: true,
          onClick: () => {
            onBatchDelete?.(selectedRowKeys);
            setSelectedRowKeys([]);
          },
        },
      ],
      [selectedRowKeys, onBatchDelete, onBatchStatus],
    );

    // ===== 表格列定义（useMemo 缓存） =====
    const columns: ColumnsType<MilestoneRecord> = useMemo(() => {
      const cols: ColumnsType<MilestoneRecord> = [
        // 名称列
        {
          title: '名称',
          dataIndex: 'name',
          key: 'name',
          width: columnWidths.name,
          sorter: (a, b) => a.name.localeCompare(b.name),
          render: (name: string, record: MilestoneRecord) => (
            <Space size={8}>
              {sortable && (
                <HolderOutlined
                  className="milestone-drag-handle"
                  style={{ cursor: 'grab', color: token.colorTextQuaternary, fontSize: 14 }}
                  aria-label="拖拽排序"
                />
              )}
              <FlagOutlined
                aria-hidden="true"
                style={{
                  color:
                    record.status === 'completed'
                      ? token.colorSuccess
                      : record.isOverdue
                        ? token.colorError
                        : token.colorPrimary,
                }}
              />
              <span>
                <Text
                  strong={record.status === 'in_progress'}
                  delete={record.status === 'completed'}
                  style={record.isOverdue ? { color: token.colorError } : undefined}
                >
                  {name}
                </Text>
                {record.isOverdue && (
                  <Tooltip title={`已超过截止日期 ${dayjs(record.dueDate!).fromNow()}`}>
                    <WarningOutlined
                      style={{ color: token.colorError, marginLeft: 6, fontSize: 13 }}
                      aria-label="已过期"
                    />
                  </Tooltip>
                )}
              </span>
            </Space>
          ),
        },
      ];

      // 描述列（非 compact 模式）
      if (!compact) {
        cols.push({
          title: '描述',
          dataIndex: 'description',
          key: 'description',
          width: columnWidths.description,
          ellipsis: true,
          render: (val: string | null) =>
            val ? (
              <Tooltip title={val} mouseEnterDelay={0.5}>
                <Text type="secondary" ellipsis style={{ maxWidth: 160 }}>
                  {val}
                </Text>
              </Tooltip>
            ) : (
              <Text type="secondary" italic>-</Text>
            ),
        });
      }

      // 截止日期列
      cols.push({
        title: '截止日期',
        dataIndex: 'dueDate',
        key: 'dueDate',
        width: columnWidths.dueDate,
        sorter: (a, b) => {
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        },
        render: (val: string | null, record: MilestoneRecord) => {
          if (!val)
            return (
              <Text type="secondary" italic>
                未设置
              </Text>
            );

          const date = dayjs(val);
          const dateStr = date.format(compact ? 'MM-DD' : 'YYYY-MM-DD');
          const isOverdue = record.isOverdue;
          const daysLeft = date.diff(dayjs(), 'day');
          const daysLabel =
            isOverdue ? `已过期${Math.abs(daysLeft)}天` : daysLeft <= 7 ? `剩余${daysLeft}天` : '';

          return (
            <Tooltip
              title={`${date.format('YYYY年MM月DD日')}${daysLabel ? ` · ${daysLabel}` : ''}`}
            >
              <span
                style={{
                  color: isOverdue ? token.colorError : daysLeft <= 3 && !isOverdue ? token.colorWarning : undefined,
                  fontWeight: isOverdue || daysLeft <= 3 ? 600 : undefined,
                }}
              >
                {dateStr}
                {isOverdue && <Badge status="error" style={{ marginLeft: 4 }} />}
                {!isOverdue && daysLeft <= 3 && daysLeft >= 0 && (
                  <Badge status="warning" style={{ marginLeft: 4 }} />
                )}
              </span>
            </Tooltip>
          );
        },
      });

      // 优先级列（compact 显示色点，非 compact 显示 badge）
      cols.push({
        title: compact ? 'P' : '优先级',
        key: 'priority',
        width: columnWidths.priority,
        sorter: (a, b) => (a.priority || 'medium').localeCompare(b.priority || 'medium'),
        filters: [
          { text: '高', value: 'high' },
          { text: '中', value: 'medium' },
          { text: '低', value: 'low' },
        ],
        onFilter: (value, record) => (record.priority || 'medium') === value,
        render: (_: unknown, record: MilestoneRecord) => {
          const p = record.priority || 'medium';
          if (compact) {
            return (
              <span
                style={{
                  display: 'inline-block',
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: PRIORITY_COLORS[p],
                }}
                title={PRIORITY_LABELS[p]}
              />
            );
          }
          return (
            <Tag
              style={{
                background: `${PRIORITY_COLORS[p]}15`,
                color: PRIORITY_COLORS[p],
                border: `1px solid ${PRIORITY_COLORS[p]}30`,
                fontSize: 12,
              }}
            >
              {PRIORITY_LABELS[p]}
            </Tag>
          );
        },
      });

      // 状态列
      cols.push({
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        width: columnWidths.status,
        filters: [
          { text: '待开始', value: 'pending' },
          { text: '进行中', value: 'in_progress' },
          { text: '已完成', value: 'completed' },
        ],
        onFilter: (value, record) => record.status === value,
        render: (status: string, record: MilestoneRecord) => {
          // 内联状态切换（非 compact 模式且有 onStatusChange）
          if (!compact && onStatusChange) {
            const options = getStatusChangeOptions(status);
            const menuItems: MenuProps['items'] = options.map((opt) => ({
              key: opt.value,
              label: opt.label,
              icon: opt.icon,
              onClick: () => onStatusChange(record.id, opt.value),
            }));
            return (
              <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomLeft">
                <Tag
                  color={STATUS_COLORS[status] || 'default'}
                  icon={STATUS_ICONS[status]}
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                  aria-label={`当前状态: ${STATUS_LABELS[status]}，点击切换`}
                >
                  {STATUS_LABELS[status] || status} <SwapOutlined style={{ marginLeft: 2, fontSize: 10 }} />
                </Tag>
              </Dropdown>
            );
          }
          return (
            <Tag color={STATUS_COLORS[status] || 'default'} icon={STATUS_ICONS[status]}>
              {STATUS_LABELS[status] || status}
            </Tag>
          );
        },
      });

      // 进度列（非 compact 模式）
      if (!compact) {
        cols.push({
          title: '进度',
          key: 'progress',
          width: columnWidths.progress,
          sorter: (a, b) => a.progress - b.progress,
          render: (_: unknown, record: MilestoneRecord) => {
            const taskTotal = record.taskStats?.total ?? record._count?.tasks ?? 0;
            const taskCompleted = record.taskStats?.completed ?? 0;
            const tooltipTitle =
              taskTotal > 0 ? `关联 ${taskTotal} 个任务，${taskCompleted} 个已完成` : '无关联任务';
            return (
              <Tooltip title={tooltipTitle}>
                <Progress
                  percent={record.progress}
                  size="small"
                  status={record.isOverdue && record.progress < 100 ? 'exception' : undefined}
                  strokeColor={{
                    '0%': token.colorPrimary,
                    '100%': token.colorSuccess,
                  }}
                  format={(p) => `${p}%`}
                  style={{ minWidth: 100 }}
                />
              </Tooltip>
            );
          },
        });
      }

      // 标签列（非 compact 模式）
      if (!compact) {
        cols.push({
          title: '标签',
          key: 'tags',
          width: columnWidths.tags,
          filters: (() => {
            const allTags = new Set<string>();
            milestones.forEach((m) => (m.tags || []).forEach((t) => allTags.add(t)));
            return Array.from(allTags).map((t) => ({ text: t, value: t }));
          })(),
          onFilter: (value, record) => (record.tags || []).includes(value as string),
          render: (_: unknown, record: MilestoneRecord) => {
            const tags = record.tags || [];
            if (tags.length === 0) return <Text type="secondary" italic>-</Text>;
            return (
              <Space size={4} wrap>
                {tags.slice(0, 3).map((tag) => (
                  <Tag key={tag} style={{ fontSize: 11, margin: 0 }}>{tag}</Tag>
                ))}
                {tags.length > 3 && (
                  <Tooltip title={tags.slice(3).join(', ')}>
                    <Tag style={{ fontSize: 11, margin: 0 }}>+{tags.length - 3}</Tag>
                  </Tooltip>
                )}
              </Space>
            );
          },
        });
      }

      // 关联任务列
      cols.push({
        title: compact ? '任务' : '关联任务',
        key: 'taskCount',
        width: columnWidths.taskCount,
        align: 'center' as const,
        render: (_: unknown, record: MilestoneRecord) => {
          const total = record.taskStats?.total ?? record._count?.tasks ?? 0;
          const completed = record.taskStats?.completed ?? 0;
          return (
            <Tooltip title={total > 0 ? `${completed}/${total} 已完成` : undefined}>
              <Text>
                {total > 0 ? `${completed}/${total}` : '-'}
              </Text>
            </Tooltip>
          );
        },
      });

      // 操作列
      cols.push({
        title: '操作',
        key: 'actions',
        width: columnWidths.actions,
        fixed: 'right' as const,
        render: (_: unknown, record: MilestoneRecord) => (
          <Space size={compact ? 0 : 4}>
            {/* 快速完成按钮 */}
            {!compact && onStatusChange && record.status !== 'completed' && (
              <Tooltip title="标记为已完成">
                <Button
                  type="text"
                  size="small"
                  icon={<CheckCircleOutlined />}
                  style={{ color: token.colorSuccess }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onStatusChange(record.id, 'completed');
                  }}
                  aria-label={`将「${record.name}」标记为已完成`}
                />
              </Tooltip>
            )}

            {/* 编辑按钮 */}
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(record);
              }}
              aria-label={`编辑「${record.name}」`}
            >
              {compact ? '' : '编辑'}
            </Button>

            {/* 删除按钮 */}
            <Popconfirm
              title="确认删除此里程碑？"
              description="删除后关联任务不受影响。"
              onConfirm={() => onDelete(record.id)}
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              placement="topRight"
            >
              <Button
                type="link"
                size="small"
                danger
                icon={<DeleteOutlined />}
                aria-label={`删除「${record.name}」`}
              >
                {compact ? '' : '删除'}
              </Button>
            </Popconfirm>
          </Space>
        ),
      });

      return cols;
    }, [compact, sortable, onStatusChange, onEdit, onDelete, token, milestones, columnWidths]);

    // ===== 骨架屏配置 =====
    const skeletonRows = compact ? 4 : 8;

    // ===== 空状态 =====
    const emptyContent = useMemo(() => {
      if (loading) return null;
      if (isFiltered) {
        return (
          <Empty
            description="没有匹配的里程碑"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          >
            <Button icon={<ClearOutlined />} onClick={clearFilters}>
              清除筛选条件
            </Button>
          </Empty>
        );
      }
      return (
        <Empty
          description="还没有里程碑"
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        >
          {onCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={onCreate}>
              创建第一个里程碑
            </Button>
          )}
        </Empty>
      );
    }, [loading, isFiltered, clearFilters, onCreate]);

    // ===== 时间线数据（useMemo 缓存） =====
  const timelineItems = useMemo(() => {
    if (compact || filteredData.length === 0) return [];
    return filteredData
      .slice()
      .sort((a, b) => {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      })
      .map((m) => {
        const isOverdue = m.isOverdue;
        const isCompleted = m.status === 'completed';
        let color: string;
        if (isOverdue) color = 'red';
        else if (isCompleted) color = 'green';
        else if (m.status === 'in_progress') color = 'blue';
        else color = 'gray';

        return {
          color,
          icon: isOverdue ? <WarningOutlined style={{ fontSize: 14 }} aria-label="已过期" /> : undefined,
          content: (
            <div
              className="milestone-timeline-item"
              style={{ padding: '6px 0', opacity: isCompleted ? 0.7 : 1, cursor: 'pointer' }}
              onClick={() => onEdit(m)}
              role="button"
              tabIndex={0}
              aria-label={`里程碑: ${m.name}, 状态: ${STATUS_LABELS[m.status]}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onEdit(m);
                }
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Text strong={m.status === 'in_progress'} delete={isCompleted}>
                  {m.name}
                </Text>
                <Tag color={STATUS_COLORS[m.status]} style={{ margin: 0 }}>
                  {STATUS_LABELS[m.status]}
                </Tag>
              </div>
              <div style={{ marginTop: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {m.dueDate ? dayjs(m.dueDate).format('YYYY年MM月DD日') : '无截止日期'}
                </Text>
                {m.actualEndDate && (
                  <Text type="secondary" style={{ fontSize: 12, marginLeft: 12 }}>
                    实际完成: {dayjs(m.actualEndDate).format('MM-DD')}
                  </Text>
                )}
              </div>
              {isOverdue && (
                <Text type="danger" style={{ fontSize: 11 }}>
                  已过期 {dayjs(m.dueDate!).fromNow()}
                </Text>
              )}
              {m.description && (
                <Text type="secondary" ellipsis style={{ fontSize: 11, marginTop: 2 }}>
                  {m.description}
                </Text>
              )}
            </div>
          ),
        };
      });
  }, [compact, filteredData, onEdit]);

    // ===== 分页配置 =====
    const pagination: TablePaginationConfig | false = compact
      ? false
      : {
          pageSize: 10,
          showSizeChanger: true,
          pageSizeOptions: PAGE_SIZE_OPTIONS,
          showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条，共 ${total} 条`,
          size: 'middle',
        };

    return (
      <div className="milestone-table-container" role="region" aria-label="里程碑列表">
        {/* ===== 工具栏 ===== */}
        <div
          className="milestone-toolbar"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Space wrap size={8}>
            <Input
              ref={searchInputRef}
              placeholder={`搜索名称、描述、标签... (${navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+'}K)`}
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              allowClear
              style={{ width: compact ? 160 : 240 }}
              size={compact ? 'small' : 'middle'}
              aria-label="搜索里程碑"
            />
            {debouncedSearch && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                找到 {filteredData.length} 条结果
              </Text>
            )}
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: compact ? 100 : 120 }}
              size={compact ? 'small' : 'middle'}
              aria-label="按状态筛选"
              options={[
                { value: 'all', label: '全部状态' },
                { value: 'pending', label: '待开始' },
                { value: 'in_progress', label: '进行中' },
                { value: 'completed', label: '已完成' },
              ]}
            />
            {isFiltered && (
              <Button size="small" icon={<ClearOutlined />} onClick={clearFilters} aria-label="清除所有筛选条件">
                清除
              </Button>
            )}
          </Space>

          <Space size={8}>
            {!compact && (
              <Segmented
                size="small"
                value={viewMode}
                onChange={(val) => setViewMode(val as 'table' | 'timeline' | 'gantt')}
                options={[
                  { value: 'table', label: '表格', icon: <HolderOutlined /> },
                  { value: 'timeline', label: '时间线', icon: <ClockCircleOutlined /> },
                  { value: 'gantt', label: '甘特图', icon: <PartitionOutlined /> },
                ]}
                aria-label="切换视图"
              />
            )}
            {hasSelection && (onBatchDelete || onBatchStatus) && (
              <Space size={4}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  已选 {selectedRowKeys.length} 项
                </Text>
                <Dropdown menu={{ items: batchMenuItems }} trigger={['click']} placement="bottomRight">
                  <Button size="small" icon={<MoreOutlined />} aria-label="批量操作">
                    批量操作
                  </Button>
                </Dropdown>
                <Button size="small" onClick={() => setSelectedRowKeys([])} aria-label="取消选择">
                  取消
                </Button>
              </Space>
            )}
          </Space>
        </div>

        {/* ===== 表格视图 / 时间线视图 ===== */}
        {viewMode === 'table' || compact ? (
          loading ? (
            <Skeleton
              active
              paragraph={{ rows: skeletonRows }}
              title={{ width: '30%' }}
              style={{ padding: 16 }}
            />
          ) : (
            <Table<MilestoneRecord>
              columns={columns}
              dataSource={filteredData}
              rowKey="id"
              pagination={pagination}
              size={compact ? 'small' : 'middle'}
              locale={{ emptyText: emptyContent }}
              rowSelection={
                onBatchDelete || onBatchStatus
                  ? {
                      selectedRowKeys,
                      onChange: (keys) => setSelectedRowKeys(keys as string[]),
                      columnWidth: 40,
                    }
                  : undefined
              }
              onChange={(
                _pag: TablePaginationConfig,
                _fil: Record<string, FilterValue | null>,
                _sor: SorterResult<MilestoneRecord> | SorterResult<MilestoneRecord>[],
              ) => {
                // 排序和筛选由 antd Table 内置处理
              }}
              rowClassName={(record) => {
                if (record.isOverdue) return 'milestone-row-overdue';
                if (record.status === 'completed') return 'milestone-row-completed';
                return 'milestone-row';
              }}
              onRow={(record) => ({
                onClick: () => {
                  // 双击编辑，单击选中
                },
                onDoubleClick: () => onEdit(record),
                style: { cursor: 'pointer' },
                'aria-label': `${record.name} - ${STATUS_LABELS[record.status]}`,
              })}
              components={tableComponents}
              scroll={{ x: compact ? 600 : 900 }}
              tableLayout="fixed"
            />
          )
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={viewMode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              style={{ padding: '0 8px' }}
            >
              {viewMode === 'gantt' ? (
                filteredData.length > 0 ? (
                  <MilestoneGantt milestones={filteredData} onEdit={onEdit} loading={loading} />
                ) : (
                  emptyContent
                )
              ) : (
                timelineItems.length > 0 ? (
                  <Timeline mode="start" items={timelineItems} />
                ) : (
                  emptyContent
                )
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    );
  },
);

MilestoneTable.displayName = 'MilestoneTable';

export default MilestoneTable;
export { STATUS_LABELS, STATUS_COLORS };