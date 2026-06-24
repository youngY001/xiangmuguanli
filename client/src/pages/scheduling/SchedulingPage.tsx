import { useState, type FC, useCallback, useMemo, useEffect } from 'react';
import { App, Empty } from 'antd';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';
import ViewSelector from '@/components/composite/ViewSelector';
import TaskTemplateManager from '@/components/composite/TaskTemplateManager';
import type { TaskTemplateData } from '@/services/taskTemplates';
import {
  useTaskData,
  useProjects,
  useRequirements,
  useSprints,
  useTags,
  useWorkflowStates,
  useUsers,
} from './hooks/useTaskData';
import { useTaskOperations, useBatchOperations, useUpdateTaskTags } from './hooks/useTaskOperations';
import { DEFAULT_STATUS_CONFIG } from './types';
import type { Task } from './types';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import { exportData } from '@/services/exportService';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import type { ExportField } from '@/components/composite/ExportConfigModal';
import SchedulingHeader from './components/SchedulingHeader';
import SchedulingContent from './components/SchedulingContent';
import TaskFormModal from './components/TaskFormModal';
import TaskDetailSidePanel from './components/TaskDetailSidePanel';
import type { FilterValues } from './components/FilterBar';
import './scheduling.css';

// ============ 主组件（容器） ============

interface SchedulingPageProps {
  projectId?: string;
  embedded?: boolean;
}

const SchedulingPage: FC<SchedulingPageProps> = ({
  projectId: propProjectId,
  embedded = false,
}) => {
  // ---- 本地状态 ----
  const { modal } = App.useApp();
  const [searchText, setSearchText] = useState('');
  const [filterValues, setFilterValues] = useState<FilterValues>({
    searchText: '',
    assigneeIds: [],
    tagIds: [],
    dateRange: null,
    priority: undefined,
    status: [],
  });
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(propProjectId);
  const [viewMode, setViewMode] = useState<'list' | 'gantt' | 'load' | 'kanban'>('list');
  const [modalOpen, setModalOpen] = useState(false);
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [templateManagerOpen, setTemplateManagerOpen] = useState(false);
  const [templateSelectOpen, setTemplateSelectOpen] = useState(false);
  const [templateDefaults, setTemplateDefaults] = useState<Record<string, unknown> | undefined>(undefined);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const effectiveProjectId = propProjectId ?? selectedProjectId;

  // ---- 数据查询 Hooks ----
  const { tasks: allTasks, isLoading } = useTaskData(effectiveProjectId, searchText);
  const { data: projects = [] } = useProjects(!embedded);
  const { data: requirements = [] } = useRequirements(effectiveProjectId);
  const { data: sprints = [] } = useSprints(effectiveProjectId);
  const { data: tags = [] } = useTags(effectiveProjectId);
  const { data: workflowStatesData } = useWorkflowStates(effectiveProjectId);
  const { data: users = [] } = useUsers();

  // ---- 客户端过滤（高级筛选） ----
  const tasks = useMemo(() => {
    let filtered = allTasks;
    if (filterValues.assigneeIds.length > 0) {
      filtered = filtered.filter((t) =>
        t.assignees?.some((a) => filterValues.assigneeIds.includes(a.id)),
      );
    }
    if (filterValues.tagIds.length > 0) {
      filtered = filtered.filter((t) =>
        t.tags?.some((tag) => filterValues.tagIds.includes(tag.id)),
      );
    }
    if (filterValues.dateRange && filterValues.dateRange[0] && filterValues.dateRange[1]) {
      const start = filterValues.dateRange[0].startOf('day');
      const end = filterValues.dateRange[1].endOf('day');
      filtered = filtered.filter((t) => {
        if (!t.startDate && !t.endDate) return false;
        const tStart = t.startDate ? dayjs(t.startDate) : null;
        const tEnd = t.endDate ? dayjs(t.endDate) : null;
        return (tStart && tStart.isBefore(end) && (!tEnd || tEnd.isAfter(start))) ||
               (tEnd && tEnd.isAfter(start) && (!tStart || tStart.isBefore(end)));
      });
    }
    if (filterValues.priority) {
      filtered = filtered.filter((t) => t.priority === filterValues.priority);
    }
    if (filterValues.status.length > 0) {
      filtered = filtered.filter((t) => filterValues.status.includes(t.status));
    }
    // 只返回顶级任务，子任务通过children关系展示
    return filtered.filter(t => !t.parentId);
  }, [allTasks, filterValues]);

  // ---- 重置筛选 ----
  const handleApplyView = useCallback((config: Record<string, unknown>) => {
    if (config.assigneeIds) setFilterValues(prev => ({ ...prev, assigneeIds: config.assigneeIds as string[] }));
    if (config.tagIds) setFilterValues(prev => ({ ...prev, tagIds: config.tagIds as string[] }));
    if (config.priority) setFilterValues(prev => ({ ...prev, priority: config.priority as string }));
    if (config.dateRange) setFilterValues(prev => ({ ...prev, dateRange: config.dateRange as [dayjs.Dayjs, dayjs.Dayjs] }));
    if (config.status) setFilterValues(prev => ({ ...prev, status: config.status as string[] }));
  }, []);

  const currentViewConfig = useMemo(() => ({
    assigneeIds: filterValues.assigneeIds,
    tagIds: filterValues.tagIds,
    priority: filterValues.priority,
    dateRange: filterValues.dateRange,
    status: filterValues.status,
  }), [filterValues]);

  const handleResetFilters = useCallback(() => {
    setFilterValues({
      searchText: '',
      assigneeIds: [],
      tagIds: [],
      dateRange: null,
      priority: undefined,
      status: [],
    });
    setSearchText('');
  }, []);

  // ---- 业务操作 Hooks ----
  const { updateTags } = useUpdateTaskTags();

  const { createMutation, updateMutation, deleteMutation } = useTaskOperations({
    projectId: effectiveProjectId,
    onSuccess: () => {
      setModalOpen(false);
      setSidePanelOpen(false);
      setEditingTask(null);
    },
  });

  const { batchUpdateMutation, batchDeleteMutation } = useBatchOperations({
    onSuccess: () => {
      setSelectedRowKeys([]);
    },
  });

  // ---- 动态状态配置 ----
  const statusConfig = useMemo(() => {
    if (workflowStatesData?.states && workflowStatesData.states.length > 0) {
      const config: Record<string, { color: string; label: string }> = {};
      workflowStatesData.states.forEach((s) => {
        config[s.name] = { color: s.color, label: s.label };
      });
      return config;
    }
    return DEFAULT_STATUS_CONFIG;
  }, [workflowStatesData]);

  const defaultExportFields: ExportField[] = useMemo(() => [
    { key: 'title', title: '标题', checked: true, group: '基本信息' },
    { key: 'status', title: '状态', checked: true, group: '基本信息' },
    { key: 'priority', title: '优先级', checked: true, group: '基本信息' },
    { key: 'assignees', title: '指派人', checked: true, group: '基本信息' },
    { key: 'tags', title: '标签', checked: true, group: '基本信息' },
    { key: 'startDate', title: '开始日期', checked: true, group: '时间' },
    { key: 'endDate', title: '结束日期', checked: true, group: '时间' },
    { key: 'progress', title: '进度(%)', checked: true, group: '进度' },
    { key: 'estimatedHours', title: '预估工时(h)', checked: false, group: '工时' },
    { key: 'storyPoints', title: '故事点', checked: false, group: '工时' },
    { key: 'requirementId', title: '关联需求', checked: false, group: '关联' },
    { key: 'parentId', title: '父任务ID', checked: false, group: '关联' },
    { key: 'description', title: '描述', checked: false, group: '详细信息' },
    { key: 'id', title: '任务ID', checked: false, group: '系统' },
  ], []);

  // ---- 事件处理 ----
  const handleCreateClick = useCallback(() => {
    if (!effectiveProjectId) {
      toast.warning('请先选择项目');
      return;
    }
    if (modalOpen) return;
    setEditingTask(null);
    setTemplateDefaults(undefined);
    setModalOpen(true);
  }, [effectiveProjectId, modalOpen]);

  const handleOpenTemplateSelect = useCallback(() => {
    setTemplateSelectOpen(true);
  }, []);

  const handleSelectTemplate = useCallback((template: TaskTemplateData) => {
    if (!effectiveProjectId) {
      toast.warning('请先选择项目');
      return;
    }
    setEditingTask(null);
    setTemplateDefaults({
      title: template.titlePattern || template.name,
      priority: template.priority || 'medium',
      estimatedHours: template.estimatedHours || undefined,
      description: template.description || '',
    });
    setModalOpen(true);
    setTemplateSelectOpen(false);
  }, [effectiveProjectId]);

  const handleEditTask = useCallback((task: Task) => {
    setEditingTask(task);
    setSidePanelOpen(true);
  }, []);

  const handleCloseSidePanel = useCallback(() => {
    setSidePanelOpen(false);
    setEditingTask(null);
  }, []);

  const handleCloseModal = useCallback(() => {
    setModalOpen(false);
    setEditingTask(null);
  }, []);

  const handleCreate = useCallback(
    (values: Record<string, unknown>) => {
      const tagIds = (values as any)._tagIds;
      const cleanValues = { ...values };
      delete (cleanValues as any)._tagIds;
      createMutation.mutate(cleanValues, {
        onSuccess: (data: any) => {
          if (tagIds && Array.isArray(tagIds) && tagIds.length > 0) {
            updateTags(data?.id, tagIds);
          }
        },
      });
    },
    [createMutation, updateTags],
  );

  const handleUpdate = useCallback(
    (taskId: string, values: Record<string, unknown>) => {
      updateMutation.mutate({ id: taskId, data: values });
    },
    [updateMutation],
  );

  const handleDelete = useCallback(
    (taskId: string) => {
      deleteMutation.mutate(taskId);
    },
    [deleteMutation],
  );

  const handleBatchStatusChange = useCallback(
    (status: string) => {
      if (selectedRowKeys.length === 0) return;
      batchUpdateMutation.mutate({
        taskIds: selectedRowKeys as string[],
        data: { status },
      });
    },
    [selectedRowKeys, batchUpdateMutation],
  );

  const handleBatchPriorityChange = useCallback(
    (priority: string) => {
      if (selectedRowKeys.length === 0) return;
      batchUpdateMutation.mutate({
        taskIds: selectedRowKeys as string[],
        data: { priority },
      });
    },
    [selectedRowKeys, batchUpdateMutation],
  );

  const handleBatchDelete = useCallback(() => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: '确认批量删除',
      content: `确认删除选中的 ${selectedRowKeys.length} 个任务？此操作不可撤销。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        batchDeleteMutation.mutate(selectedRowKeys as string[]);
      },
    });
  }, [selectedRowKeys, batchDeleteMutation]);

  const handleBatchAssigneeChange = useCallback(
    (assigneeId: string) => {
      if (selectedRowKeys.length === 0) return;
      batchUpdateMutation.mutate({
        taskIds: selectedRowKeys as string[],
        data: { assigneeIds: [assigneeId] },
      });
    },
    [selectedRowKeys, batchUpdateMutation],
  );

  // ---- 任务克隆 ----
  const handleCloneTask = useCallback(
    (task: Task) => {
      if (!effectiveProjectId) {
        toast.warning('请先选择项目');
        return;
      }
      const cloneValues = {
        title: `${task.title} (副本)`,
        description: task.description,
        priority: task.priority,
        status: 'todo',
        startDate: task.startDate || undefined,
        endDate: task.endDate || undefined,
        estimatedHours: task.estimatedHours,
        parentId: task.parentId || null,
        requirementId: task.requirementId || null,
        sprintId: task.sprintId || null,
        assigneeIds: task.assignees?.map((a) => a.id) || [],
        storyPoints: task.storyPoints || null,
        _tagIds: task.tags?.map((t) => t.id) || [],
      };
      createMutation.mutate(cloneValues, {
        onSuccess: (data: any) => {
          const tagIds = cloneValues._tagIds;
          if (tagIds && Array.isArray(tagIds) && tagIds.length > 0) {
            updateTags(data?.id, tagIds);
          }
        },
      });
    },
    [effectiveProjectId, createMutation, updateTags],
  );

  // ---- 导出 ----
  const handleExport = useCallback((_format: 'csv' | 'excel' | 'json', _exportType: 'all' | 'selected') => {
    setExportModalOpen(true);
  }, []);

  const handleExportConfirm = useCallback((config: {
    format: 'csv' | 'excel' | 'json';
    fields: ExportField[];
    includeProjectHeader: boolean;
  }) => {
    const exportTasks = selectedRowKeys.length > 0
      ? tasks.filter(t => selectedRowKeys.includes(t.id))
      : tasks;

    if (exportTasks.length === 0) {
      toast.warning('暂无数据可导出');
      return;
    }

    try {
      const allColumns = [
        { key: 'title', title: '标题', transform: (val: unknown) => String(val || '') },
        { key: 'status', title: '状态', transform: (val: unknown) => statusConfig[String(val)]?.label || String(val) },
        { key: 'priority', title: '优先级', transform: (val: unknown) => {
          const map: Record<string, string> = { low: '低', medium: '中', high: '高', critical: '紧急' };
          return map[String(val)] || String(val);
        }},
        { key: 'assignees', title: '指派人', transform: (val: unknown) => (val as Array<{ username: string }>)?.map((a) => a.username).join(';') || '' },
        { key: 'tags', title: '标签', transform: (val: unknown) => (val as Array<{ name: string }>)?.map((t) => t.name).join(';') || '' },
        { key: 'startDate', title: '开始日期', transform: (val: unknown) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '' },
        { key: 'endDate', title: '结束日期', transform: (val: unknown) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '' },
        { key: 'progress', title: '进度(%)', transform: (val: unknown) => String(val || 0) },
        { key: 'estimatedHours', title: '预估工时(h)', transform: (val: unknown) => val != null ? String(val) : '' },
        { key: 'storyPoints', title: '故事点', transform: (val: unknown) => val != null ? String(val) : '' },
        { key: 'requirementId', title: '关联需求', transform: (val: unknown) => val ? String(val) : '' },
        { key: 'parentId', title: '父任务ID', transform: (val: unknown) => val ? String(val) : '' },
        { key: 'description', title: '描述', transform: (val: unknown) => String(val || '').replace(/<[^>]*>/g, '').substring(0, 200) },
        { key: 'id', title: '任务ID', transform: (val: unknown) => String(val || '') },
      ];

      const projectHeader = config.includeProjectHeader ? {
        projectName: projects.find(p => p.id === effectiveProjectId)?.name || '未知项目',
        exportTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
        stats: {
          '总任务数': exportTasks.length,
          '已完成': exportTasks.filter(t => t.status === 'done').length,
          '进行中': exportTasks.filter(t => t.status === 'in_progress').length,
          '完成率': exportTasks.length > 0 ? Math.round(exportTasks.filter(t => t.status === 'done').length / exportTasks.length * 100) + '%' : '0%',
        },
      } : undefined;

      exportData({
        filename: `任务导出_${dayjs().format('YYYYMMDD_HHmm')}`,
        format: config.format,
        data: exportTasks as unknown as Record<string, unknown>[],
        columns: allColumns,
        fields: config.fields,
        projectHeader,
      });

      toast.success(`已导出 ${exportTasks.length} 条任务数据 (${config.format.toUpperCase()})`);
      setExportModalOpen(false);
    } catch {
      toast.error('导出失败');
    }
  }, [tasks, statusConfig, selectedRowKeys, projects, effectiveProjectId]);

  const handleViewModeChange = useCallback(
    (mode: 'list' | 'gantt' | 'load' | 'kanban') => {
      setViewMode(mode);
      setSelectedRowKeys([]);
    },
    [],
  );

  // ---- 看板快速创建任务 ----
  const handleKanbanQuickCreate = useCallback(
    (status: string, title: string) => {
      if (!effectiveProjectId) {
        toast.warning('请先选择项目');
        return;
      }
      createMutation.mutate({
        title,
        status,
        priority: 'medium',
        projectId: effectiveProjectId,
      });
    },
    [effectiveProjectId, createMutation],
  );

  // ---- 监听子任务相关自定义事件 ----
  useEffect(() => {
    const handleCreateSubTask = (e: Event) => {
      const { parentId } = (e as CustomEvent).detail;
      if (!effectiveProjectId) {
        toast.warning('请先选择项目');
        return;
      }
      setEditingTask(null);
      setTemplateDefaults({ parentId });
      setModalOpen(true);
    };

    const handleEditTaskEvent = (e: Event) => {
      const task = (e as CustomEvent).detail as Task;
      if (task) {
        setEditingTask(task);
        setSidePanelOpen(true);
      }
    };

    window.addEventListener('createSubTask', handleCreateSubTask);
    window.addEventListener('editTask', handleEditTaskEvent);
    return () => {
      window.removeEventListener('createSubTask', handleCreateSubTask);
      window.removeEventListener('editTask', handleEditTaskEvent);
    };
  }, [effectiveProjectId]);

  // ---- 键盘快捷键 ----
  useKeyboardShortcuts({ onOpenCreateTask: handleCreateClick });

  // ---- 渲染 ----
  if (embedded && !propProjectId) {
    return <Empty description="请选择一个项目" />;
  }

  return (
    <div>
      <SchedulingHeader
        embedded={embedded}
        selectedProjectId={selectedProjectId}
        projects={projects}
        onProjectChange={setSelectedProjectId}
        searchText={searchText}
        onSearchChange={setSearchText}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        onCreateTask={handleCreateClick}
        effectiveProjectId={effectiveProjectId}
        onOpenTemplateManager={() => setTemplateManagerOpen(true)}
        onOpenTemplateSelect={handleOpenTemplateSelect}
      />

      {!embedded && effectiveProjectId && (
        <div style={{ marginBottom: 12 }}>
          <ViewSelector
            entityType="task"
            projectId={effectiveProjectId}
            currentConfig={currentViewConfig}
            onApplyView={handleApplyView}
          />
        </div>
      )}

      <div key={viewMode} className="scheduling-view-enter">
        {isLoading ? (
          <PageSkeleton statCards={4} table />
        ) : (
        <SchedulingContent
        effectiveProjectId={effectiveProjectId}
        embedded={embedded}
        viewMode={viewMode}
        tasks={tasks}
        allTasks={allTasks}
        isLoading={isLoading}
        statusConfig={statusConfig}
        selectedRowKeys={selectedRowKeys}
        onSelectionChange={setSelectedRowKeys}
        onEditTask={handleEditTask}
        onCloneTask={handleCloneTask}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchPriorityChange={handleBatchPriorityChange}
        onBatchAssigneeChange={handleBatchAssigneeChange}
        onBatchDelete={handleBatchDelete}
        onClearSelection={() => setSelectedRowKeys([])}
        isBatchDeleting={batchDeleteMutation.isPending}
        updateTask={(id, data) => updateMutation.mutate({ id, data })}
        users={users}
        tags={tags}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        onResetFilters={handleResetFilters}
        onExport={handleExport}
        onCreateTask={handleKanbanQuickCreate}
      />
        )}
      </div>

      <TaskFormModal
        open={modalOpen}
        editingTask={null}
        projectId={effectiveProjectId}
        users={users}
        requirements={requirements}
        sprints={sprints}
        tasks={allTasks}
        tags={tags}
        statusConfig={statusConfig}
        isCreating={createMutation.isPending}
        isUpdating={false}
        isDeleting={false}
        onClose={handleCloseModal}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
        onDelete={handleDelete}
        defaultValues={templateDefaults}
      />

      <TaskDetailSidePanel
        open={sidePanelOpen}
        editingTask={editingTask}
        projectId={effectiveProjectId}
        users={users}
        requirements={requirements}
        sprints={sprints}
        tasks={allTasks}
        tags={tags}
        statusConfig={statusConfig}
        isUpdating={updateMutation.isPending}
        isDeleting={deleteMutation.isPending}
        onClose={handleCloseSidePanel}
        onUpdate={handleUpdate}
        onDelete={handleDelete}
      />

      <TaskTemplateManager
        open={templateManagerOpen}
        onClose={() => setTemplateManagerOpen(false)}
        projectId={effectiveProjectId}
      />

      <TaskTemplateManager
        open={templateSelectOpen}
        onClose={() => setTemplateSelectOpen(false)}
        projectId={effectiveProjectId}
        onSelectTemplate={handleSelectTemplate}
      />

      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={handleExportConfirm}
        projectName={projects.find(p => p.id === effectiveProjectId)?.name}
        totalCount={tasks.length}
        selectedCount={selectedRowKeys.length}
        defaultFields={defaultExportFields}
      />
    </div>
  );
};

export default SchedulingPage;