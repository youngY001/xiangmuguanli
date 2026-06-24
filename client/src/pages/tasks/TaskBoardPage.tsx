import React, { useState, useMemo, useCallback, useRef, useEffect, type FC } from 'react';
import {
  Card, Table, Select, Input, Tag, Avatar, Space, Button, Progress,
  Tooltip, Typography, Row, Col, Statistic, Segmented,
  Modal, Form, DatePicker, InputNumber, Empty, Switch, Dropdown, Divider,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { MenuProps } from 'antd';
import {
  SearchOutlined, ReloadOutlined, PlusOutlined,
  DeleteOutlined, AppstoreOutlined, UnorderedListOutlined,
  ClockCircleOutlined, UserOutlined,
  ProjectOutlined, CheckCircleOutlined, SyncOutlined,
  ExclamationCircleOutlined, RocketOutlined, FlagOutlined,
  SettingOutlined, SaveOutlined, EditOutlined, SwapOutlined,
  PushpinOutlined, EyeOutlined, CloseOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { taskService, type TaskCreateData, type TaskUpdateData } from '@/services/tasks';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault, extractPagination } from '@/utils/apiHelpers';
import useAuthStore from '@/stores/authStore';
import { useUndo } from '@/hooks/useUndo';
import AuthGuard from '@/components/auth/AuthGuard';
import ConfirmDeleteModal from '@/components/feedback/ConfirmDeleteModal';
import dayjs from 'dayjs';
import './TaskBoardView.css';

const { Title, Text } = Typography;

interface TaskAssignee {
  user: { id: string; username: string; avatar: string | null };
}

interface TaskTag {
  tag: { id: string; name: string; color: string };
}

interface TaskData {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  progress: number;
  startDate: string | null;
  endDate: string | null;
  estimatedHours: number | null;
  storyPoints: number | null;
  projectId: string;
  project: { id: string; name: string };
  assignees: TaskAssignee[];
  children?: { id: string; title: string; status: string; priority: string }[];
  tags?: TaskTag[];
  sprint?: { id: string; name: string } | null;
  milestone?: { id: string; name: string; dueDate: string | null } | null;
  _count?: { comments: number };
  createdAt: string;
  updatedAt: string;
}

interface ProjectOption {
  id: string;
  name: string;
}

type ViewMode = 'list' | 'board';
type GroupBy = 'none' | 'assignee' | 'priority';

interface SavedView {
  id: string;
  name: string;
  filters: {
    projectId?: string;
    status?: string;
    priority?: string;
    myTasks: boolean;
    search: string;
  };
  groupBy: GroupBy;
  wipLimits: Record<string, number>;
}

const STATUS_CONFIG: Record<string, { color: string; label: string; icon: React.ReactNode }> = {
  todo: { color: '#8c8c8c', label: '待办', icon: <ClockCircleOutlined /> },
  in_progress: { color: '#0891b2', label: '进行中', icon: <SyncOutlined spin /> },
  review: { color: '#faad14', label: '评审中', icon: <ExclamationCircleOutlined /> },
  done: { color: '#52c41a', label: '已完成', icon: <CheckCircleOutlined /> },
  blocked: { color: '#ff4d4f', label: '已阻塞', icon: <ExclamationCircleOutlined /> },
  cancelled: { color: '#d9d9d9', label: '已取消', icon: <DeleteOutlined /> },
};

const PRIORITY_CONFIG: Record<string, { color: string; label: string }> = {
  low: { color: '#8c8c8c', label: '低' },
  medium: { color: '#0891b2', label: '中' },
  high: { color: '#fa8c16', label: '高' },
  critical: { color: '#ff4d4f', label: '紧急' },
};

const BOARD_COLUMNS = ['todo', 'in_progress', 'review', 'done', 'blocked'];

const DEFAULT_WIP_LIMITS: Record<string, number> = {
  todo: 0,
  in_progress: 5,
  review: 3,
  done: 0,
  blocked: 0,
};

const STORAGE_KEY_VIEWS = 'task-board-saved-views';
const STORAGE_KEY_WIP = 'task-board-wip-limits';

function getTargetColumnFromOver(
  over: { id: string | number; data?: { current?: { type?: string } } },
  columnOrder: Record<string, string[]>,
): string | null {
  const overData = over.data?.current as { type?: string } | undefined;
  if (overData?.type === 'column') return String(over.id);
  if (overData?.type === 'card') {
    const overIdStr = String(over.id);
    for (const [col, ids] of Object.entries(columnOrder)) {
      if ((ids as string[]).includes(overIdStr)) return col;
    }
  }
  return null;
}

function loadSavedViews(): SavedView[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY_VIEWS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

function persistSavedViews(views: SavedView[]) {
  localStorage.setItem(STORAGE_KEY_VIEWS, JSON.stringify(views));
}

function loadWipLimits(): Record<string, number> {
  try {
    const data = localStorage.getItem(STORAGE_KEY_WIP);
    return data ? { ...DEFAULT_WIP_LIMITS, ...JSON.parse(data) } : DEFAULT_WIP_LIMITS;
  } catch {
    return DEFAULT_WIP_LIMITS;
  }
}

function persistWipLimits(limits: Record<string, number>) {
  localStorage.setItem(STORAGE_KEY_WIP, JSON.stringify(limits));
}

const TaskCardContent: FC<{ task: TaskData }> = ({ task }) => {
  const isOverdue = task.endDate && dayjs(task.endDate).isBefore(dayjs(), 'day') && task.status !== 'done' && task.status !== 'cancelled';

  return (
    <>
      <div className="task-board-card__header">
        <Text strong ellipsis={{ tooltip: task.title }} style={{ flex: 1, fontSize: 13 }}>
          {task.title}
        </Text>
        <Tag
          color={PRIORITY_CONFIG[task.priority]?.color || '#8c8c8c'}
          style={{ margin: 0, fontSize: 11, lineHeight: '18px', flexShrink: 0 }}
        >
          {PRIORITY_CONFIG[task.priority]?.label || task.priority}
        </Tag>
      </div>

      {task.project && (
        <Tag color="blue" style={{ fontSize: 11, margin: 0, alignSelf: 'flex-start' }}>
          <ProjectOutlined /> {task.project.name}
        </Tag>
      )}

      {task.progress > 0 && (
        <div className="task-board-card__progress">
          <Progress
            percent={task.progress}
            size="small"
            strokeColor={task.progress === 100 ? '#52c41a' : '#0891b2'}
            showInfo={false}
            style={{ margin: 0 }}
          />
          <Text style={{ fontSize: 11, color: '#8c8c8c', flexShrink: 0, marginLeft: 8 }}>
            {task.progress}%
          </Text>
        </div>
      )}

      <div className="task-board-card__footer">
        <div className="task-board-card__assignees">
          {task.assignees?.length > 0 ? (
            <Avatar.Group max={{ count: 2 }} size="small">
              {task.assignees.map((a) => (
                <Tooltip key={a.user.id} title={a.user.username}>
                  <Avatar size={24} style={{ backgroundColor: '#0891b2', fontSize: 12 }}>
                    {a.user.username.charAt(0).toUpperCase()}
                  </Avatar>
                </Tooltip>
              ))}
            </Avatar.Group>
          ) : (
            <Text type="secondary" style={{ fontSize: 12 }}>
              <UserOutlined /> 未指派
            </Text>
          )}
        </div>
        {task.endDate && (
          <Text
            type={isOverdue ? 'danger' : 'secondary'}
            style={{ fontSize: 12, whiteSpace: 'nowrap' }}
          >
            <ClockCircleOutlined style={{ marginRight: 4 }} />
            {dayjs(task.endDate).format('MM-DD')}
          </Text>
        )}
      </div>
    </>
  );
};

interface DraggableTaskCardProps {
  task: TaskData;
  onDoubleClick: (task: TaskData) => void;
  contextMenuItems: MenuProps['items'];
  onContextMenuClick: (info: { key: string }, task: TaskData) => void;
}

const DraggableTaskCard: FC<DraggableTaskCardProps> = ({
  task, onDoubleClick, contextMenuItems, onContextMenuClick,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, data: { type: 'card', task } });

  const isOverdue = task.endDate && dayjs(task.endDate).isBefore(dayjs(), 'day') && task.status !== 'done' && task.status !== 'cancelled';

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    cursor: isDragging ? 'grabbing' : 'grab',
    zIndex: isDragging ? 999 : undefined,
  };

  const handleMenuClick = useCallback((info: { key: string }) => {
    onContextMenuClick(info, task);
  }, [onContextMenuClick, task]);

  return (
    <Dropdown
      menu={{ items: contextMenuItems, onClick: handleMenuClick }}
      trigger={['contextMenu']}
    >
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        style={style}
        className={`task-board-card task-board-card--priority-${task.priority}${isOverdue ? ' task-board-card--overdue' : ''}`}
        onDoubleClick={() => { if (!isDragging) onDoubleClick(task); }}
        role="button"
        tabIndex={0}
        aria-label={`任务: ${task.title}`}
      >
        <TaskCardContent task={task} />
      </div>
    </Dropdown>
  );
};

interface BoardColumnProps {
  status: string;
  tasks: TaskData[];
  groupBy: GroupBy;
  wipLimit: number;
  onDoubleClick: (task: TaskData) => void;
  contextMenuItems: (task: TaskData) => MenuProps['items'];
  onContextMenuClick: (info: { key: string }, task: TaskData) => void;
}

const BoardColumn: FC<BoardColumnProps> = ({
  status, tasks, groupBy, wipLimit, onDoubleClick, contextMenuItems, onContextMenuClick,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: 'column', status },
  });

  const config = STATUS_CONFIG[status] || { color: '#8c8c8c', label: status };
  const isOverWip = wipLimit > 0 && tasks.length >= wipLimit;

  const groupedTasks = useMemo(() => {
    if (groupBy === 'none') return null;
    const groups: Record<string, TaskData[]> = {};
    if (groupBy === 'assignee') {
      tasks.forEach((t) => {
        const key = t.assignees?.length > 0 ? t.assignees[0].user.username : '未指派';
        if (!groups[key]) groups[key] = [];
        groups[key].push(t);
      });
    } else if (groupBy === 'priority') {
      tasks.forEach((t) => {
        const key = PRIORITY_CONFIG[t.priority]?.label || t.priority;
        if (!groups[key]) groups[key] = [];
        groups[key].push(t);
      });
    }
    return groups;
  }, [tasks, groupBy]);

  return (
    <div
      ref={setNodeRef}
      className={`task-board-column ${isOver ? 'task-board-column--over' : ''} ${isOverWip ? 'task-board-column--wip-warning' : ''}`}
      style={{ borderTopColor: config.color }}
    >
      <div className="task-board-column__header">
        <div className="task-board-column__header-left">
          <span className="task-board-column__dot" style={{ backgroundColor: config.color }} />
          <span className="task-board-column__label">{config.label}</span>
          <span className={`task-board-column__count ${isOverWip ? 'task-board-column__count--over-wip' : ''}`}>
            {tasks.length}
          </span>
          {wipLimit > 0 && (
            <span className={`task-board-column__wip-badge ${isOverWip ? 'task-board-column__wip-badge--over' : ''}`}>
              / {wipLimit}
            </span>
          )}
        </div>
      </div>

      <div className="task-board-column__body">
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {groupBy === 'none' ? (
            tasks.map((task) => (
              <DraggableTaskCard
                key={task.id}
                task={task}
                onDoubleClick={onDoubleClick}
                contextMenuItems={contextMenuItems(task)}
                onContextMenuClick={onContextMenuClick}
              />
            ))
          ) : (
            groupedTasks && Object.entries(groupedTasks).map(([group, groupTasks]) => (
              <div key={group} className="task-board-swimlane">
                <div className="task-board-swimlane__header">
                  <PushpinOutlined style={{ fontSize: 11 }} />
                  <span>{group}</span>
                  <span className="task-board-swimlane__count">({groupTasks.length})</span>
                </div>
                {groupTasks.map((task) => (
                  <DraggableTaskCard
                    key={task.id}
                    task={task}
                    onDoubleClick={onDoubleClick}
                    contextMenuItems={contextMenuItems(task)}
                    onContextMenuClick={onContextMenuClick}
                  />
                ))}
              </div>
            ))
          )}
          {tasks.length === 0 && (
            <div className="task-board-column__empty">
              <Text type="secondary" style={{ fontSize: 13 }}>拖拽任务到此处</Text>
            </div>
          )}
        </SortableContext>
      </div>
    </div>
  );
};

const TaskBoardPage: FC = () => {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const { withUndo } = useUndo();

  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [batchStatus, setBatchStatus] = useState<string | undefined>();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [batchDeleteModalOpen, setBatchDeleteModalOpen] = useState(false);

  const [filters, setFilters] = useState({
    projectId: undefined as string | undefined,
    status: undefined as string | undefined,
    priority: undefined as string | undefined,
    myTasks: false,
    search: '',
  });

  const [groupBy, setGroupBy] = useState<GroupBy>('none');
  const [wipLimits, setWipLimits] = useState<Record<string, number>>(loadWipLimits);
  const [wipModalOpen, setWipModalOpen] = useState(false);
  const [wipForm] = Form.useForm();
  const [activeTask, setActiveTask] = useState<TaskData | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskData | null>(null);
  const [editForm] = Form.useForm();
  const [savedViews, setSavedViews] = useState<SavedView[]>(loadSavedViews);
  const [saveViewModalOpen, setSaveViewModalOpen] = useState(false);
  const [saveViewForm] = Form.useForm();

  const buildColumnOrder = useCallback((taskList: TaskData[]): Record<string, string[]> => {
    const order: Record<string, string[]> = {};
    BOARD_COLUMNS.forEach((col) => { order[col] = []; });
    taskList.forEach((t) => {
      if (order[t.status]) order[t.status].push(t.id);
    });
    return order;
  }, []);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ data: ProjectOption[] }>>('/api/projects', { params: { pageSize: 100 } });
      return res.data?.data?.data ?? [];
    },
  });

  const { data: allUsers = [] } = useQuery({
    queryKey: ['users-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ data: { id: string; username: string }[] }>>('/api/users', { params: { pageSize: 200 } });
      return res.data?.data?.data ?? [];
    },
  });

  const { data: taskRes, isLoading } = useQuery({
    queryKey: ['global-tasks', filters, page, pageSize],
    queryFn: () => taskService.listAll({
      projectId: filters.projectId || undefined,
      status: filters.status || undefined,
      priority: filters.priority || undefined,
      myTasks: filters.myTasks ? 'true' : undefined,
      search: filters.search || undefined,
      page,
      pageSize,
    }),
  });

  const { data: boardTaskRes, isLoading: _isBoardLoading } = useQuery({
    queryKey: ['global-tasks-board', filters],
    queryFn: () => taskService.listAll({
      projectId: filters.projectId || undefined,
      status: filters.status || undefined,
      priority: filters.priority || undefined,
      myTasks: filters.myTasks ? 'true' : undefined,
      search: filters.search || undefined,
      pageSize: 200,
    }),
    enabled: viewMode === 'board',
  });

  const tasks = extractDataWithDefault(taskRes, [] as TaskData[]);
  const _total = taskRes ? extractPagination(taskRes).total : 0;
  const allBoardTasks = extractDataWithDefault(boardTaskRes, [] as TaskData[]);

  const [columnOrder, setColumnOrder] = useState<Record<string, string[]>>(() =>
    buildColumnOrder([]),
  );
  const columnOrderRef = useRef(columnOrder);
  columnOrderRef.current = columnOrder;

  useEffect(() => {
    const taskIds = new Set(allBoardTasks.map((t) => t.id));
    const currentIds = new Set(Object.values(columnOrderRef.current).flat());
    if (
      taskIds.size !== currentIds.size ||
      [...taskIds].some((id) => !currentIds.has(id)) ||
      [...currentIds].some((id) => !taskIds.has(id))
    ) {
      setColumnOrder(buildColumnOrder(allBoardTasks));
    }
  }, [allBoardTasks, buildColumnOrder]);

  const taskMap = useMemo(() => {
    const map = new Map<string, TaskData>();
    allBoardTasks.forEach((t) => map.set(t.id, t));
    return map;
  }, [allBoardTasks]);

  const batchUpdateMutation = useMutation({
    mutationFn: (data: { taskIds: string[]; data: Record<string, unknown> }) =>
      taskService.batchUpdate(data.taskIds, data.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
      setSelectedRowKeys([]);
      setBatchStatus(undefined);
      toast.success('批量操作成功');
    },
    onError: () => toast.error('批量操作失败'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      taskService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
      toast.success('任务已更新');
    },
    onError: () => toast.error('更新失败'),
  });

  const batchDeleteMutation = useMutation({
    mutationFn: (taskIds: string[]) => taskService.batchDelete(taskIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
      setSelectedRowKeys([]);
      toast.success('批量删除成功');
    },
    onError: () => toast.error('批量删除失败'),
  });

  const createMutation = useMutation({
    mutationFn: (data: TaskCreateData & { projectId: string }) => {
      const { projectId, ...taskData } = data;
      return taskService.create(projectId, taskData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
      setCreateModalOpen(false);
      createForm.resetFields();
      toast.success('任务创建成功');
    },
    onError: () => toast.error('任务创建失败'),
  });

  const editMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: TaskUpdateData }) =>
      taskService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
      setEditModalOpen(false);
      setEditingTask(null);
      editForm.resetFields();
      toast.success('任务更新成功');
    },
    onError: () => toast.error('任务更新失败'),
  });

  const handleBatchStatusChange = useCallback(() => {
    if (!batchStatus || selectedRowKeys.length === 0) return;
    batchUpdateMutation.mutate({
      taskIds: selectedRowKeys,
      data: { status: batchStatus },
    });
  }, [batchStatus, selectedRowKeys, batchUpdateMutation]);

  const handleStatusChange = useCallback((taskId: string, newStatus: string) => {
    updateMutation.mutate({ id: taskId, data: { status: newStatus } });
  }, [updateMutation]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
  );

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const task = taskMap.get(event.active.id as string);
      if (task) setActiveTask(task);
    },
    [taskMap],
  );

  const dragOverRafRef = useRef<number | null>(null);
  const pendingDragOverRef = useRef<DragOverEvent | null>(null);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    pendingDragOverRef.current = event;
    if (dragOverRafRef.current) return;

    dragOverRafRef.current = requestAnimationFrame(() => {
      dragOverRafRef.current = null;
      const evt = pendingDragOverRef.current;
      if (!evt) return;

      const { active, over } = evt;
      if (!over) return;

      const activeId = active.id as string;

      setColumnOrder((prev) => {
        let sourceCol: string | null = null;
        for (const [col, ids] of Object.entries(prev)) {
          if ((ids as string[]).includes(activeId)) {
            sourceCol = col;
            break;
          }
        }
        if (!sourceCol) return prev;

        const targetCol = getTargetColumnFromOver(over, prev);
        if (!targetCol || sourceCol === targetCol) return prev;

        const wipLimit = wipLimits[targetCol];
        if (wipLimit > 0 && prev[targetCol].length >= wipLimit) {
          toast.warning(`"${STATUS_CONFIG[targetCol]?.label || targetCol}" 列已达到 WIP 限制 (${wipLimit})`);
          return prev;
        }

        const overData = over.data?.current as { type?: string } | undefined;
        const newOrder = { ...prev };
        newOrder[sourceCol] = [...prev[sourceCol]].filter((id) => id !== activeId);
        newOrder[targetCol] = [...prev[targetCol]];

        if (overData?.type === 'card') {
          const overIndex = prev[targetCol].indexOf(over.id as string);
          newOrder[targetCol].splice(
            overIndex >= 0 ? overIndex : newOrder[targetCol].length,
            0,
            activeId,
          );
        } else {
          newOrder[targetCol].push(activeId);
        }

        return newOrder;
      });
    });
  }, [wipLimits]);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveTask(null);

      if (!over) return;

      const activeId = active.id as string;
      const task = taskMap.get(activeId);
      if (!task) return;

      const currentOrder = columnOrderRef.current;
      const targetCol = getTargetColumnFromOver(over, currentOrder);

      if (!targetCol) return;

      if (task.status !== targetCol) {
        updateMutation.mutate({ id: activeId, data: { status: targetCol } });
      }
    },
    [taskMap, updateMutation],
  );

  const handleDragCancel = useCallback(() => {
    setActiveTask(null);
  }, []);

  const buildContextMenuItems = useCallback((task: TaskData): MenuProps['items'] => [
    {
      key: 'status-group',
      label: '修改状态',
      icon: <SwapOutlined />,
      children: Object.entries(STATUS_CONFIG).map(([key, val]) => ({
        key: `status-${key}`,
        label: val.label,
        icon: task.status === key ? <CheckCircleOutlined /> : undefined,
      })),
    },
    {
      key: 'priority-group',
      label: '修改优先级',
      icon: <FlagOutlined />,
      children: Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
        key: `priority-${key}`,
        label: val.label,
        icon: task.priority === key ? <CheckCircleOutlined /> : undefined,
      })),
    },
    { type: 'divider' },
    {
      key: 'assign-me',
      label: '指派给我',
      icon: <UserOutlined />,
    },
    {
      key: 'edit',
      label: '编辑详情',
      icon: <EditOutlined />,
    },
    { type: 'divider' },
    {
      key: 'delete',
      label: '删除任务',
      icon: <DeleteOutlined />,
      danger: true,
    },
  ], []);

  const handleContextMenuClick = useCallback((info: { key: string }, task: TaskData) => {
    const { key } = info;

    if (key.startsWith('status-')) {
      const newStatus = key.replace('status-', '');
      updateMutation.mutate({ id: task.id, data: { status: newStatus } });
    } else if (key.startsWith('priority-')) {
      const newPriority = key.replace('priority-', '');
      updateMutation.mutate({ id: task.id, data: { priority: newPriority } });
    } else if (key === 'assign-me' && currentUser) {
      const existingIds = task.assignees?.map((a) => a.user.id) || [];
      if (!existingIds.includes(currentUser.id)) {
        updateMutation.mutate({
          id: task.id,
          data: { assigneeIds: [...existingIds, currentUser.id] },
        });
      } else {
        toast.info('您已是该任务的负责人');
      }
    } else if (key === 'edit') {
      setEditingTask(task);
      editForm.setFieldsValue({
        title: task.title,
        description: task.description || '',
        status: task.status,
        priority: task.priority,
        progress: task.progress,
        startDate: task.startDate ? dayjs(task.startDate) : undefined,
        endDate: task.endDate ? dayjs(task.endDate) : undefined,
      });
      setEditModalOpen(true);
    } else if (key === 'delete') {
      taskService.delete(task.id).then(() => {
        queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
        queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
        withUndo({
          description: `已删除任务「${task.title}」`,
          restoreFn: () => api.post(`/api/trash/task/${task.id}/restore`),
        });
      });
    }
  }, [currentUser, updateMutation, editForm, queryClient]);

  const handleDoubleClick = useCallback((task: TaskData) => {
    setEditingTask(task);
    editForm.setFieldsValue({
      title: task.title,
      description: task.description || '',
      status: task.status,
      priority: task.priority,
      progress: task.progress,
      startDate: task.startDate ? dayjs(task.startDate) : undefined,
      endDate: task.endDate ? dayjs(task.endDate) : undefined,
    });
    setEditModalOpen(true);
  }, [editForm]);

  const handleWipModalOpen = useCallback(() => {
    wipForm.setFieldsValue(wipLimits);
    setWipModalOpen(true);
  }, [wipForm, wipLimits]);

  const handleWipSave = useCallback(() => {
    const values = wipForm.getFieldsValue();
    const newLimits: Record<string, number> = {};
    BOARD_COLUMNS.forEach((col) => {
      newLimits[col] = values[col] ?? 0;
    });
    setWipLimits(newLimits);
    persistWipLimits(newLimits);
    setWipModalOpen(false);
    toast.success('WIP 限制已保存');
  }, [wipForm]);

  const handleSaveView = useCallback(() => {
    saveViewForm.resetFields();
    setSaveViewModalOpen(true);
  }, [saveViewForm]);

  const handleSaveViewConfirm = useCallback(() => {
    const name = saveViewForm.getFieldValue('name');
    if (!name?.trim()) return;
    const newView: SavedView = {
      id: Date.now().toString(),
      name: name.trim(),
      filters: { ...filters },
      groupBy,
      wipLimits: { ...wipLimits },
    };
    const newViews = [...savedViews, newView];
    setSavedViews(newViews);
    persistSavedViews(newViews);
    setSaveViewModalOpen(false);
    toast.success('视图已保存');
  }, [saveViewForm, filters, groupBy, wipLimits, savedViews]);

  const handleLoadView = useCallback((viewId: string) => {
    const view = savedViews.find((v) => v.id === viewId);
    if (!view) return;
    setFilters({
      projectId: view.filters.projectId,
      status: view.filters.status,
      priority: view.filters.priority,
      myTasks: view.filters.myTasks,
      search: view.filters.search,
    });
    setGroupBy(view.groupBy);
    setWipLimits(view.wipLimits);
    toast.success(`已切换到视图 "${view.name}"`);
  }, [savedViews]);

  const handleDeleteView = useCallback((viewId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const newViews = savedViews.filter((v) => v.id !== viewId);
    setSavedViews(newViews);
    persistSavedViews(newViews);
    toast.success('视图已删除');
  }, [savedViews]);

  const stats = useMemo(() => {
    const allTasks = tasks as TaskData[];
    const total = allTasks.length;
    const todoCount = allTasks.filter((t) => t.status === 'todo').length;
    const inProgressCount = allTasks.filter((t) => t.status === 'in_progress').length;
    const doneCount = allTasks.filter((t) => t.status === 'done').length;
    const blockedCount = allTasks.filter((t) => t.status === 'blocked').length;
    const now = dayjs();
    const overdueCount = allTasks.filter(
      (t) => t.endDate && dayjs(t.endDate).isBefore(now) && t.status !== 'done' && t.status !== 'cancelled',
    ).length;
    return { total, todoCount, inProgressCount, doneCount, blockedCount, overdueCount };
  }, [tasks]);

  const boardColumns = useMemo(() => {
    return BOARD_COLUMNS.map((status) => {
      const ids = columnOrder[status] || [];
      const columnTasks = ids
        .map((id) => taskMap.get(id))
        .filter((t): t is TaskData => !!t);

      const orderedIds = new Set(ids);
      allBoardTasks.forEach((t) => {
        if (t.status === status && !orderedIds.has(t.id)) {
          columnTasks.push(t);
        }
      });

      return { status, tasks: columnTasks };
    });
  }, [columnOrder, taskMap, allBoardTasks]);

  const columns: ColumnsType<TaskData> = useMemo(() => [
    {
      title: '任务标题',
      dataIndex: 'title',
      key: 'title',
      width: 280,
      render: (title: string, record: TaskData) => (
        <Space orientation="vertical" size={2}>
          <Text strong style={{ fontSize: 14 }}>{title}</Text>
          <Space size={4} wrap>
            {record.project && (
              <Tag color="blue" style={{ fontSize: 11 }}>
                <ProjectOutlined /> {record.project.name}
              </Tag>
            )}
            {record.sprint && (
              <Tag color="purple" style={{ fontSize: 11 }}>
                <RocketOutlined /> {record.sprint.name}
              </Tag>
            )}
            {record.milestone && (
              <Tag color="cyan" style={{ fontSize: 11 }}>
                <FlagOutlined /> {record.milestone.name}
              </Tag>
            )}
          </Space>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (status: string, record: TaskData) => (
        <Select
          size="small"
          value={status}
          style={{ width: 110 }}
          onChange={(val) => handleStatusChange(record.id, val)}
          options={Object.entries(STATUS_CONFIG).map(([key, val]) => ({
            value: key,
            label: (
              <Space size={4}>
                {val.icon}
                <span>{val.label}</span>
              </Space>
            ),
          }))}
        />
      ),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (priority: string) => {
        const config = PRIORITY_CONFIG[priority] || { color: '#8c8c8c', label: priority };
        return <Tag color={config.color}>{config.label}</Tag>;
      },
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 120,
      render: (progress: number) => (
        <Progress percent={progress} size="small" style={{ minWidth: 80 }} />
      ),
    },
    {
      title: '负责人',
      dataIndex: 'assignees',
      key: 'assignees',
      width: 160,
      render: (assignees: TaskAssignee[]) => (
        <Avatar.Group max={{ count: 3 }} size="small">
          {assignees?.map((a) => (
            <Tooltip key={a.user.id} title={a.user.username}>
              <Avatar size={28} style={{ backgroundColor: '#0891b2' }}>
                {a.user.username.charAt(0).toUpperCase()}
              </Avatar>
            </Tooltip>
          ))}
        </Avatar.Group>
      ),
    },
    {
      title: '截止日期',
      dataIndex: 'endDate',
      key: 'endDate',
      width: 120,
      sorter: (a, b) => {
        if (!a.endDate) return 1;
        if (!b.endDate) return -1;
        return dayjs(a.endDate).unix() - dayjs(b.endDate).unix();
      },
      render: (endDate: string | null, record: TaskData) => {
        if (!endDate) return <Text type="secondary">-</Text>;
        const isOverdue = dayjs(endDate).isBefore(dayjs()) && record.status !== 'done' && record.status !== 'cancelled';
        return (
          <Text type={isOverdue ? 'danger' : 'secondary'} style={{ fontSize: 13 }}>
            {isOverdue && <ClockCircleOutlined style={{ marginRight: 4 }} />}
            {dayjs(endDate).format('MM-DD HH:mm')}
          </Text>
        );
      },
    },
  ], [handleStatusChange]);

  const savedViewItems = useMemo<MenuProps['items']>(() => {
    if (savedViews.length === 0) {
      return [{ key: 'empty', label: '暂无保存的视图', disabled: true }];
    }
    return savedViews.map((v) => ({
      key: v.id,
      label: (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minWidth: 160 }}>
          <span><EyeOutlined style={{ marginRight: 8 }} />{v.name}</span>
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={(e) => handleDeleteView(v.id, e)}
            style={{ marginLeft: 8 }}
          />
        </div>
      ),
    }));
  }, [savedViews, handleDeleteView]);

  const handleSavedViewClick = useCallback((info: { key: string }) => {
    if (info.key !== 'empty') {
      handleLoadView(info.key);
    }
  }, [handleLoadView]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}>任务看板</Title>
        <Space>
          {viewMode === 'board' && (
            <>
              <Select
                size="small"
                value={groupBy}
                onChange={setGroupBy}
                style={{ width: 130 }}
                options={[
                  { value: 'none', label: '无分组' },
                  { value: 'assignee', label: '按指派人' },
                  { value: 'priority', label: '按优先级' },
                ]}
              />
              <Button size="small" icon={<SettingOutlined />} onClick={handleWipModalOpen}>
                WIP 限制
              </Button>
              <Dropdown menu={{ items: savedViewItems, onClick: handleSavedViewClick }}>
                <Button size="small" icon={<EyeOutlined />}>视图</Button>
              </Dropdown>
              <Button size="small" icon={<SaveOutlined />} onClick={handleSaveView}>保存视图</Button>
            </>
          )}
          <Segmented
            value={viewMode}
            onChange={(val) => setViewMode(val as ViewMode)}
            options={[
              { value: 'list', icon: <UnorderedListOutlined />, label: '列表' },
              { value: 'board', icon: <AppstoreOutlined />, label: '看板' },
            ]}
          />
          <AuthGuard module="TASK_MANAGEMENT" action="create">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateModalOpen(true)}>
              新建任务
            </Button>
          </AuthGuard>
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title="全部任务" value={stats.total} prefix={<ProjectOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title="待办" value={stats.todoCount} styles={{ content: { color: '#8c8c8c' } }} prefix={<ClockCircleOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title="进行中" value={stats.inProgressCount} styles={{ content: { color: '#0891b2' } }} prefix={<SyncOutlined spin />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title="已完成" value={stats.doneCount} styles={{ content: { color: '#52c41a' } }} prefix={<CheckCircleOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title="已阻塞" value={stats.blockedCount} styles={{ content: { color: '#ff4d4f' } }} prefix={<ExclamationCircleOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Card size="small">
            <Statistic title="已逾期" value={stats.overdueCount} styles={{ content: { color: '#cf1322' } }} />
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }}>
        <Space wrap size={12}>
          <Select
            allowClear
            showSearch
            placeholder="筛选项目"
            style={{ width: 180 }}
            value={filters.projectId}
            onChange={(val) => setFilters((f) => ({ ...f, projectId: val }))}
            optionFilterProp="label"
            options={projects.map((p: ProjectOption) => ({ value: p.id, label: p.name }))}
          />
          <Select
            allowClear
            placeholder="筛选状态"
            style={{ width: 130 }}
            value={filters.status}
            onChange={(val) => setFilters((f) => ({ ...f, status: val }))}
            options={Object.entries(STATUS_CONFIG).map(([key, val]) => ({
              value: key,
              label: val.label,
            }))}
          />
          <Select
            allowClear
            placeholder="筛选优先级"
            style={{ width: 120 }}
            value={filters.priority}
            onChange={(val) => setFilters((f) => ({ ...f, priority: val }))}
            options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
              value: key,
              label: val.label,
            }))}
          />
          <Input
            placeholder="搜索任务标题..."
            prefix={<SearchOutlined />}
            style={{ width: 200 }}
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            allowClear
          />
          <Space>
            <Text type="secondary">我的任务</Text>
            <Switch
              checked={filters.myTasks}
              onChange={(val) => setFilters((f) => ({ ...f, myTasks: val }))}
              size="small"
            />
          </Space>
          <Button icon={<ReloadOutlined />} onClick={() => {
            queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
            queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
            setSelectedRowKeys([]);
          }}>
            刷新
          </Button>
        </Space>

        {selectedRowKeys.length > 0 && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f0f0f0' }}>
            <Space wrap>
              <Text strong style={{ color: '#0891b2' }}>已选择 {selectedRowKeys.length} 项</Text>
              <Select
                placeholder="批量修改状态"
                style={{ width: 140 }}
                value={batchStatus}
                onChange={setBatchStatus}
                options={Object.entries(STATUS_CONFIG).map(([key, val]) => ({
                  value: key,
                  label: val.label,
                }))}
              />
              <Button type="primary" size="small" onClick={handleBatchStatusChange} disabled={!batchStatus}>
                应用状态
              </Button>
              <Select
                placeholder="批量修改优先级"
                style={{ width: 140 }}
                onChange={(val) => {
                  batchUpdateMutation.mutate({ taskIds: selectedRowKeys, data: { priority: val } });
                }}
                options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
                  value: key,
                  label: val.label,
                }))}
              />
              <Select
                placeholder="批量指派"
                style={{ width: 140 }}
                showSearch
                filterOption={(input, option) =>
                  (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                }
                onChange={(val) => {
                  batchUpdateMutation.mutate({ taskIds: selectedRowKeys, data: { assigneeIds: [val] } });
                }}
                options={allUsers.map((u) => ({ label: u.username, value: u.id }))}
              />
              <DatePicker
                placeholder="批量设置截止日期"
                style={{ width: 160 }}
                onChange={(_, dateString) => {
                  if (dateString) {
                    batchUpdateMutation.mutate({ taskIds: selectedRowKeys, data: { endDate: dateString as string } });
                  }
                }}
              />
              <AuthGuard module="TASK_MANAGEMENT" action="delete">
                <Button danger icon={<DeleteOutlined />} size="small" onClick={() => setBatchDeleteModalOpen(true)}>批量删除</Button>
              </AuthGuard>
              <Button onClick={() => setSelectedRowKeys([])} size="small" type="link">取消选择</Button>
            </Space>
          </div>
        )}
      </Card>

      {viewMode === 'list' && (
        <Card>
          <Table<TaskData>
            columns={columns}
            dataSource={tasks}
            rowKey="id"
            loading={isLoading}
            virtual
            scroll={{ y: 'calc(100vh - 400px)' }}
            rowSelection={{
              selectedRowKeys,
              onChange: (keys) => setSelectedRowKeys(keys as string[]),
            }}
            pagination={false}
            locale={{ emptyText: <Empty description="暂无任务数据" /> }}
            size="middle"
          />
        </Card>
      )}

      {viewMode === 'board' && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="task-board">
            {boardColumns.map((col) => (
              <BoardColumn
                key={col.status}
                status={col.status}
                tasks={col.tasks}
                groupBy={groupBy}
                wipLimit={wipLimits[col.status] || 0}
                onDoubleClick={handleDoubleClick}
                contextMenuItems={buildContextMenuItems}
                onContextMenuClick={handleContextMenuClick}
              />
            ))}
          </div>

          <DragOverlay dropAnimation={null}>
            {activeTask ? (
              <div className="task-board-card task-board-card--overlay">
                <TaskCardContent task={activeTask} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <Modal
        title="新建任务"
        open={createModalOpen}
        onCancel={() => { setCreateModalOpen(false); createForm.resetFields(); }}
        onOk={() => createForm.submit()}
        confirmLoading={createMutation.isPending}
        width={560}
      >
        <Form
          form={createForm}
          layout="vertical"
          onFinish={(values) => createMutation.mutate(values)}
        >
          <Form.Item name="projectId" label="所属项目" rules={[{ required: true, message: '请选择项目' }]}>
            <Select
              showSearch
              placeholder="选择项目"
              optionFilterProp="label"
              options={projects.map((p: ProjectOption) => ({ value: p.id, label: p.name }))}
            />
          </Form.Item>
          <Form.Item name="title" label="任务标题" rules={[{ required: true, message: '请输入任务标题' }]}>
            <Input placeholder="输入任务标题" />
          </Form.Item>
          <Form.Item name="description" label="任务描述">
            <Input.TextArea rows={3} placeholder="输入任务描述（可选）" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="priority" label="优先级" initialValue="medium">
                <Select
                  options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
                    value: key,
                    label: val.label,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="estimatedHours" label="预估工时">
                <InputNumber min={0} step={0.5} placeholder="小时" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="startDate" label="开始日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="endDate" label="截止日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title="编辑任务"
        open={editModalOpen}
        onCancel={() => { setEditModalOpen(false); setEditingTask(null); editForm.resetFields(); }}
        footer={null}
        width={0}
        style={{ display: 'none' }}
        closable={false}
      >
        <div />
      </Modal>

      {editModalOpen && editingTask && (
        <>
          <div
            style={{
              position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
              background: 'rgba(0,0,0,0.2)', zIndex: 999,
              animation: 'fadeIn 0.15s ease',
            }}
            onClick={() => { setEditModalOpen(false); setEditingTask(null); editForm.resetFields(); }}
          />
          <div
            style={{
              position: 'fixed', top: 0, right: 0, width: 520, maxWidth: '90vw',
              height: '100vh', background: '#fff', zIndex: 1000,
              boxShadow: '-4px 0 24px rgba(0,0,0,0.12)',
              display: 'flex', flexDirection: 'column',
              transform: 'translateX(0)',
              transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <div style={{ padding: '16px 20px 12px', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Tag color={STATUS_CONFIG[editingTask.status]?.color || '#8c8c8c'} style={{ margin: 0, fontSize: 12 }}>
                    {STATUS_CONFIG[editingTask.status]?.label || editingTask.status}
                  </Tag>
                  <Tag color={PRIORITY_CONFIG[editingTask.priority]?.color || '#8c8c8c'} style={{ margin: 0, fontSize: 11 }}>
                    {PRIORITY_CONFIG[editingTask.priority]?.label || editingTask.priority}优先级
                  </Tag>
                  {editingTask.endDate && dayjs(editingTask.endDate).isBefore(dayjs(), 'day') && editingTask.status !== 'done' && (
                    <Tag color="error" style={{ margin: 0, fontSize: 11 }}>
                      <ExclamationCircleOutlined /> 已逾期
                    </Tag>
                  )}
                </div>
                <Button
                  type="text"
                  size="small"
                  icon={<CloseOutlined />}
                  onClick={() => { setEditModalOpen(false); setEditingTask(null); editForm.resetFields(); }}
                  style={{ width: 28, height: 28, borderRadius: 6 }}
                />
              </div>
              <Text strong style={{ fontSize: 17, display: 'block', marginTop: 8, lineHeight: 1.4 }}>
                {editingTask.title}
              </Text>
              <div style={{ marginTop: 8 }}>
                <Space size={16} wrap>
                  {editingTask.assignees && editingTask.assignees.length > 0 ? (
                    <Space size={4}>
                      <Avatar.Group size={22} max={{ count: 3 }}>
                        {editingTask.assignees.map((a) => (
                          <Tooltip key={a.user.id} title={a.user.username}>
                            <Avatar size={22} style={{ backgroundColor: '#0891b2', fontSize: 11 }}>
                              {a.user.username.charAt(0).toUpperCase()}
                            </Avatar>
                          </Tooltip>
                        ))}
                      </Avatar.Group>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {editingTask.assignees.map((a) => a.user.username).join(', ')}
                      </Text>
                    </Space>
                  ) : (
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      <UserOutlined style={{ marginRight: 4 }} />未指派
                    </Text>
                  )}
                  {editingTask.endDate && (
                    <Text type={dayjs(editingTask.endDate).isBefore(dayjs(), 'day') && editingTask.status !== 'done' ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
                      <ClockCircleOutlined style={{ marginRight: 4 }} />
                      截止 {dayjs(editingTask.endDate).format('YYYY-MM-DD')}
                    </Text>
                  )}
                  {editingTask.project && (
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      <ProjectOutlined style={{ marginRight: 4 }} />
                      {editingTask.project.name}
                    </Text>
                  )}
                </Space>
              </div>
            </div>

            <Divider style={{ marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0 }} />

            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
              <Form
                form={editForm}
                layout="vertical"
                onFinish={(values) => {
                  if (!editingTask) return;
                  const data: Record<string, unknown> = {};
                  if (values.title !== undefined) data.title = values.title;
                  if (values.description !== undefined) data.description = values.description;
                  if (values.status !== undefined) data.status = values.status;
                  if (values.priority !== undefined) data.priority = values.priority;
                  if (values.progress !== undefined) data.progress = values.progress;
                  if (values.startDate) data.startDate = values.startDate.format('YYYY-MM-DD');
                  if (values.endDate) data.endDate = values.endDate.format('YYYY-MM-DD');
                  editMutation.mutate({ id: editingTask.id, data });
                }}
              >
                <Form.Item name="title" label="任务标题" rules={[{ required: true, message: '请输入任务标题' }]}>
                  <Input placeholder="输入任务标题" />
                </Form.Item>
                <Form.Item name="description" label="任务描述">
                  <Input.TextArea rows={3} placeholder="输入任务描述" />
                </Form.Item>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
                  <Form.Item name="status" label="状态">
                    <Select
                      options={Object.entries(STATUS_CONFIG).map(([key, val]) => ({
                        value: key, label: val.label,
                      }))}
                    />
                  </Form.Item>
                  <Form.Item name="priority" label="优先级">
                    <Select
                      options={Object.entries(PRIORITY_CONFIG).map(([key, val]) => ({
                        value: key, label: val.label,
                      }))}
                    />
                  </Form.Item>
                  <Form.Item name="progress" label="进度 (%)">
                    <InputNumber min={0} max={100} step={5} style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item name="estimatedHours" label="预估工时">
                    <InputNumber min={0} step={0.5} placeholder="小时" style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item name="startDate" label="开始日期">
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item name="endDate" label="截止日期">
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                </div>
              </Form>
            </div>

            <div className="bg-subtle" style={{
              padding: '12px 20px', borderTop: '1px solid #f0f0f0',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              flexShrink: 0,
            }}>
              <Button
                danger
                icon={<DeleteOutlined />}
                size="small"
                onClick={() => {
                  if (!editingTask) return;
                  taskService.delete(editingTask.id).then(() => {
                    queryClient.invalidateQueries({ queryKey: ['global-tasks'] });
                    queryClient.invalidateQueries({ queryKey: ['global-tasks-board'] });
                    setEditModalOpen(false);
                    setEditingTask(null);
                    editForm.resetFields();
                    withUndo({
                      description: `已删除任务「${editingTask.title}」`,
                      restoreFn: () => api.post(`/api/trash/task/${editingTask.id}/restore`),
                    });
                  });
                }}
              >
                删除
              </Button>
              <Space size={8}>
                <Button size="small" onClick={() => { setEditModalOpen(false); setEditingTask(null); editForm.resetFields(); }}>
                  取消
                </Button>
                <Button type="primary" size="small" icon={<SaveOutlined />} onClick={() => editForm.submit()} loading={editMutation.isPending}>
                  保存
                </Button>
              </Space>
            </div>
          </div>
        </>
      )}

      <Modal
        title="WIP（在制品）限制配置"
        open={wipModalOpen}
        onCancel={() => setWipModalOpen(false)}
        onOk={handleWipSave}
        width={480}
      >
        <Form form={wipForm} layout="vertical">
          <Text type="secondary" style={{ marginBottom: 16, display: 'block' }}>
            设置每列最大任务数，0 表示不限制。当列任务数达到限制时，将阻止拖入新任务。
          </Text>
          {BOARD_COLUMNS.map((col) => (
            <Form.Item key={col} name={col} label={STATUS_CONFIG[col]?.label || col}>
              <InputNumber min={0} max={50} placeholder="0 = 不限制" style={{ width: '100%' }} />
            </Form.Item>
          ))}
        </Form>
      </Modal>

      <Modal
        title="保存当前视图"
        open={saveViewModalOpen}
        onCancel={() => setSaveViewModalOpen(false)}
        onOk={handleSaveViewConfirm}
        width={400}
      >
        <Form form={saveViewForm} layout="vertical">
          <Form.Item name="name" label="视图名称" rules={[{ required: true, message: '请输入视图名称' }]}>
            <Input placeholder="例如：我的进行中任务" />
          </Form.Item>
          <Text type="secondary">
            将保存当前筛选条件、分组方式和 WIP 限制配置
          </Text>
        </Form>
      </Modal>

      <ConfirmDeleteModal
        open={batchDeleteModalOpen}
        title="批量删除任务"
        description={`确定要删除选中的 ${selectedRowKeys.length} 个任务吗？此操作不可撤销。`}
        confirmText="确认删除"
        onConfirm={() => batchDeleteMutation.mutate(selectedRowKeys)}
        onCancel={() => setBatchDeleteModalOpen(false)}
        loading={batchDeleteMutation.isPending}
      />
    </div>
  );
};

export default TaskBoardPage;
