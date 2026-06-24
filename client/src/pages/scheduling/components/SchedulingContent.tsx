import React, { type FC } from 'react';
import { Empty, Spin } from 'antd';
import { motion, AnimatePresence } from 'framer-motion';
import type { Task, User, TagItem } from '../types';
import GanttView from '../GanttView';
import ResourceLoad from '../ResourceLoad';
import KanbanView from '../KanbanView';
import BatchOperationsBar from '@/components/composite/BatchOperationsBar';
import TaskListView from './TaskListView';
import type { FilterValues } from './FilterBar';

interface SchedulingContentProps {
  effectiveProjectId: string | undefined;
  embedded: boolean;
  viewMode: 'list' | 'gantt' | 'load' | 'kanban';
  tasks: Task[];
  allTasks: Task[];
  isLoading: boolean;
  statusConfig: Record<string, { color: string; label: string }>;
  selectedRowKeys: React.Key[];
  onSelectionChange: (keys: React.Key[]) => void;
  onEditTask: (task: Task) => void;
  onCloneTask: (task: Task) => void;
  onBatchStatusChange: (status: string) => void;
  onBatchPriorityChange: (priority: string) => void;
  onBatchAssigneeChange: (assigneeId: string) => void;
  onBatchDelete: () => void;
  onClearSelection: () => void;
  isBatchDeleting: boolean;
  updateTask: (taskId: string, data: Record<string, unknown>) => void;
  users: User[];
  tags: TagItem[];
  filterValues: FilterValues;
  onFilterChange: (values: FilterValues) => void;
  onResetFilters: () => void;
  onExport: (format: 'csv' | 'excel' | 'json', exportType: 'all' | 'selected') => void;
  onCreateTask?: (status: string, title: string) => void;
}

// 视图切换动画配置
const viewTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.2, ease: 'easeOut' },
};

const SchedulingContent: FC<SchedulingContentProps> = ({
  effectiveProjectId,
  embedded,
  viewMode,
  tasks,
  allTasks: _allTasks,
  isLoading,
  statusConfig,
  selectedRowKeys,
  onSelectionChange,
  onEditTask,
  onCloneTask,
  onBatchStatusChange,
  onBatchPriorityChange,
  onBatchAssigneeChange,
  onBatchDelete,
  onClearSelection,
  isBatchDeleting,
  updateTask,
  users,
  tags,
  filterValues,
  onFilterChange,
  onResetFilters,
  onExport,
  onCreateTask,
}) => {
  if (!effectiveProjectId && !embedded) {
    return <Empty description="请选择一个项目查看任务" />;
  }

  if (viewMode === 'gantt') {
    return (
      <AnimatePresence mode="wait">
        <motion.div key="gantt" {...viewTransition}>
          <GanttView projectId={effectiveProjectId} onEditTask={onEditTask} />
        </motion.div>
      </AnimatePresence>
    );
  }

  if (viewMode === 'load') {
    return (
      <AnimatePresence mode="wait">
        <motion.div key="load" {...viewTransition}>
          <ResourceLoad projectId={effectiveProjectId} />
        </motion.div>
      </AnimatePresence>
    );
  }

  if (viewMode === 'kanban') {
    return (
      <AnimatePresence mode="wait">
        <motion.div key="kanban" {...viewTransition}>
          <KanbanView
            projectId={effectiveProjectId}
            tasks={tasks}
            onUpdate={(taskId, data) => updateTask(taskId, data)}
            onEdit={onEditTask}
            users={users}
            statusConfig={statusConfig}
            selectedTaskIds={selectedRowKeys as string[]}
            onSelectionChange={onSelectionChange}
            onBatchStatusChange={onBatchStatusChange}
            onBatchPriorityChange={onBatchPriorityChange}
            onBatchAssigneeChange={onBatchAssigneeChange}
            onBatchDelete={onBatchDelete}
            onClearSelection={onClearSelection}
            isBatchDeleting={isBatchDeleting}
            onCreateTask={onCreateTask}
          />
        </motion.div>
      </AnimatePresence>
    );
  }

  // 列表视图
  return (
    <AnimatePresence mode="wait">
      <motion.div key="list" {...viewTransition}>
        <Spin spinning={isLoading}>
          <BatchOperationsBar
            selectedCount={selectedRowKeys.length}
            statusOptions={Object.entries(statusConfig).map(([value, { color, label }]) => ({
              value,
              label,
              color,
            }))}
            users={users}
            showPriority
            showAssignee
            onStatusChange={onBatchStatusChange}
            onPriorityChange={onBatchPriorityChange}
            onAssigneeChange={onBatchAssigneeChange}
            onDelete={onBatchDelete}
            onClearSelection={onClearSelection}
            isDeleting={isBatchDeleting}
          />
      <TaskListView
        tasks={tasks}
        allTasks={_allTasks}
        isLoading={isLoading}
        statusConfig={statusConfig}
        onEditTask={onEditTask}
        onCloneTask={onCloneTask}
        selectedRowKeys={selectedRowKeys}
        onSelectionChange={onSelectionChange}
        users={users}
        tags={tags}
        filterValues={filterValues}
        onFilterChange={onFilterChange}
        onResetFilters={onResetFilters}
        onExport={onExport}
      />
    </Spin>
      </motion.div>
    </AnimatePresence>
  );
};

export default SchedulingContent;