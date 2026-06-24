import { type FC, useState } from 'react';
import { Table, Tag, Progress, Space, Tooltip, Button, Dropdown } from 'antd';
import { StarFilled, PlusSquareOutlined, MinusSquareOutlined } from '@ant-design/icons';
import {
  ExclamationCircleFilled,
  CopyOutlined,
  DownloadOutlined,
  MoreOutlined,
  FileExcelOutlined,
  FileTextOutlined,
  CodeOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type { MenuProps } from 'antd';
import dayjs from 'dayjs';
import type { Task, TaskStatus, TaskPriority, User, TagItem } from '../types';
import { PRIORITY_CONFIG } from '../types';
import FilterBar from './FilterBar';
import type { FilterValues } from './FilterBar';

const isTaskOverdue = (task: Task): boolean => {
  if (!task.endDate) return false;
  if (task.status === 'done') return false;
  return dayjs(task.endDate).isBefore(dayjs(), 'day');
};

interface TaskListViewProps {
  tasks: Task[];
  allTasks: Task[];
  isLoading: boolean;
  statusConfig: Record<string, { color: string; label: string }>;
  onEditTask: (task: Task) => void;
  onCloneTask: (task: Task) => void;
  selectedRowKeys: React.Key[];
  onSelectionChange: (keys: React.Key[]) => void;
  users: User[];
  tags: TagItem[];
  filterValues: FilterValues;
  onFilterChange: (values: FilterValues) => void;
  onResetFilters: () => void;
  onExport: (format: 'csv' | 'excel' | 'json', exportType: 'all' | 'selected') => void;
}

const TaskListView: FC<TaskListViewProps> = ({
  tasks,
  allTasks: _allTasks,
  isLoading,
  statusConfig,
  onEditTask,
  onCloneTask,
  selectedRowKeys,
  onSelectionChange,
  users,
  tags,
  filterValues,
  onFilterChange,
  onResetFilters,
  onExport,
}) => {
  const [expandedRowKeys, setExpandedRowKeys] = useState<React.Key[]>([]);

  // 构建子任务数据：将子任务信息附加到父任务的 children 中
  const buildTreeData = (flatTasks: Task[]): Task[] => {
    return flatTasks.map((task) => {
      if (task.children && task.children.length > 0) {
        return {
          ...task,
          children: task.children.map((child) => ({
            ...child,
            assignees: child.assignees || [],
            tags: child.tags || [],
          })),
        };
      }
      return task;
    });
  };

  const treeData = buildTreeData(tasks);

  // 全部展开/折叠
  const getAllParentKeys = (): React.Key[] => {
    const keys: React.Key[] = [];
    const collect = (items: Task[]) => {
      items.forEach((t) => {
        if (t.children && t.children.length > 0) {
          keys.push(t.id);
          collect(t.children);
        }
      });
    };
    collect(treeData);
    return keys;
  };

  const handleExpandAll = () => {
    setExpandedRowKeys(getAllParentKeys());
  };

  const handleCollapseAll = () => {
    setExpandedRowKeys([]);
  };

  const hasTreeData = treeData.some((t) => t.children && t.children.length > 0);

  const columns: ColumnsType<Task> = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      sorter: (a, b) => a.title.localeCompare(b.title),
      render: (text: string, record: Task) => (
        <Space>
          {isTaskOverdue(record) && (
            <Tooltip title={`已延期 ${dayjs(record.endDate).fromNow()}`}>
              <ExclamationCircleFilled style={{ color: '#ff4d4f', fontSize: 14 }} />
            </Tooltip>
          )}
          {record.isKeyTask && (
            <Tooltip title="关键任务（纳入管制计划表）">
              <StarFilled style={{ color: '#faad14', fontSize: 14 }} />
            </Tooltip>
          )}
          <a onClick={() => onEditTask(record)} style={{ fontWeight: 500 }}>
            {text}
          </a>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      filters: Object.entries(statusConfig).map(([k, v]) => ({
        text: v.label,
        value: k,
      })),
      onFilter: (value, record) => record.status === value,
      render: (s: TaskStatus) => (
        <Tag color={statusConfig[s]?.color ?? '#8c8c8c'}>
          {statusConfig[s]?.label ?? s}
        </Tag>
      ),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      filters: Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({
        text: v.label,
        value: k,
      })),
      onFilter: (value, record) => record.priority === value,
      render: (p: TaskPriority) => (
        <Tag color={PRIORITY_CONFIG[p]?.color || '#8c8c8c'}>{PRIORITY_CONFIG[p]?.label || p}</Tag>
      ),
    },
    {
      title: '指派人',
      key: 'assignees',
      width: 150,
      render: (_: unknown, record: Task) =>
        record.assignees?.map((a) => a.username).join(', ') || '-',
    },
    {
      title: '标签',
      key: 'tags',
      width: 150,
      render: (_: unknown, record: Task) => {
        const taskTags = record.tags;
        if (!taskTags || taskTags.length === 0) return '-';
        return (
          <Space size={[2, 2]} wrap>
            {taskTags.map((tag) => (
              <Tag key={tag.id} color={tag.color} style={{ fontSize: 11 }}>
                {tag.name}
              </Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: '起止日期',
      key: 'duration',
      width: 200,
      render: (_: unknown, record: Task) => {
        if (!record.startDate && !record.endDate) return '-';
        const overdue = isTaskOverdue(record);
        return (
          <span style={{ color: overdue ? '#ff4d4f' : undefined, fontWeight: overdue ? 500 : undefined }}>
            {record.startDate ? dayjs(record.startDate).format('MM-DD') : '?'}
            {' ~ '}
            {record.endDate ? dayjs(record.endDate).format('MM-DD') : '?'}
            {overdue && <span style={{ fontSize: 11, marginLeft: 4 }}>（延期）</span>}
          </span>
        );
      },
      sorter: (a, b) => dayjs(a.startDate || '').unix() - dayjs(b.startDate || '').unix(),
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 120,
      sorter: (a, b) => a.progress - b.progress,
      render: (p: number) => (
        <Progress percent={p || 0} size="small" style={{ minWidth: 80 }} />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 80,
      fixed: 'right',
      render: (_: unknown, record: Task) => {
        const menuItems: MenuProps['items'] = [
          { key: 'edit', label: '编辑', onClick: () => onEditTask(record) },
          {
            key: 'clone',
            label: '克隆',
            icon: <CopyOutlined />,
            onClick: () => onCloneTask(record),
          },
        ];
        return (
          <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
            <Button type="text" size="small" icon={<MoreOutlined />} />
          </Dropdown>
        );
      },
    },
  ];

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys: React.Key[]) => onSelectionChange(keys),
    getCheckboxProps: (record: Task) => ({
      disabled: false,
      name: record.title,
    }),
  };

  return (
    <>
      {/* 高级筛选栏 */}
      <FilterBar
        filterValues={filterValues}
        onChange={onFilterChange}
        users={users}
        tags={tags}
        onReset={onResetFilters}
      />

      {/* 导出按钮 + 统计 + 树形控制 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 12,
        }}
      >
        <Space size={12}>
          <span style={{ fontSize: 12, color: '#8c8c8c' }}>
            共筛选出 {tasks.length} 条任务
          </span>
          {hasTreeData && (
            <Space size={4}>
              <Button
                type="text"
                size="small"
                icon={<PlusSquareOutlined />}
                onClick={handleExpandAll}
                style={{ fontSize: 12, color: '#8c8c8c' }}
              >
                展开全部
              </Button>
              <Button
                type="text"
                size="small"
                icon={<MinusSquareOutlined />}
                onClick={handleCollapseAll}
                style={{ fontSize: 12, color: '#8c8c8c' }}
              >
                折叠全部
              </Button>
            </Space>
          )}
        </Space>
        <Dropdown
          menu={{
            items: [
              { type: 'group', key: 'all', label: '导出全部', children: [
                { key: 'all-csv', label: 'CSV', icon: <FileTextOutlined /> },
                { key: 'all-excel', label: 'Excel', icon: <FileExcelOutlined /> },
                { key: 'all-json', label: 'JSON', icon: <CodeOutlined /> },
              ]},
              ...(selectedRowKeys.length > 0 ? [{ type: 'group' as const, key: 'selected', label: `仅导出选中 (${selectedRowKeys.length})`, children: [
                { key: 'selected-csv', label: 'CSV', icon: <FileTextOutlined /> },
                { key: 'selected-excel', label: 'Excel', icon: <FileExcelOutlined /> },
                { key: 'selected-json', label: 'JSON', icon: <CodeOutlined /> },
              ]}] : []),
            ],
            onClick: ({ key }) => {
              const [exportType, format] = key.split('-') as ['all' | 'selected', 'csv' | 'excel' | 'json'];
              onExport(format, exportType);
            },
          }}
          trigger={['click']}
        >
          <Button
            icon={<DownloadOutlined />}
            size="small"
            disabled={tasks.length === 0}
          >
            导出
          </Button>
        </Dropdown>
      </div>

      <Table
        rowKey="id"
        dataSource={treeData}
        columns={columns}
        rowSelection={rowSelection}
        loading={isLoading}
        pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `共 ${t} 条` }}
        size="middle"
        scroll={{ x: 1200 }}
        expandable={{
          expandedRowKeys,
          onExpandedRowsChange: (keys) => setExpandedRowKeys(keys as React.Key[]),
          rowExpandable: (record) => !!(record.children && record.children.length > 0),
        }}
        indentSize={20}
      />
    </>
  );
};

export default TaskListView;