import { useState, useMemo, useCallback, useEffect, type FC } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useDroppable } from '@dnd-kit/core';
import {
  Tag,
  Typography,
  Avatar,
  Tooltip,
  Space,
  Checkbox,
  Select,
  Spin,
  Empty,
  Input,
} from 'antd';
import {
  ClockCircleOutlined,
  UserOutlined,
  SearchOutlined,
  FilterOutlined,
} from '@ant-design/icons';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { taskService } from '@/services/tasks';
import { TASK_STATUS_CONFIG, PRIORITY_CONFIG } from '@/constants/status';
import dayjs from 'dayjs';
import '../scheduling/KanbanView.css';

const { Text } = Typography;

const COLUMNS = ['todo', 'in_progress', 'done', 'blocked'];

const PROJECT_COLORS = [
  '#0891b2', '#52c41a', '#fa8c16', '#9333ea', '#eb2f96',
  '#13c2c2', '#faad14', '#f5222d', '#2f54eb', '#a0d911',
];

interface CrossProjectTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  startDate?: string;
  endDate?: string;
  progress?: number;
  projectId: string;
  project: { id: string; name: string };
  assignees: Array<{ id: string; userId: string; user: { id: string; username: string; avatar?: string } }>;
  tags?: Array<{ id: string; tag: { id: string; name: string; color: string } }>;
}

interface ProjectInfo {
  id: string;
  name: string;
  status: string;
}

const CrossProjectKanban: FC = () => {
  const queryClient = useQueryClient();
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [assigneeFilter, setAssigneeFilter] = useState<string | undefined>(undefined);
  const [searchText, setSearchText] = useState('');
  const [activeTask, setActiveTask] = useState<CrossProjectTask | null>(null);
  const [columnOrder, setColumnOrder] = useState<Record<string, string[]>>(() => {
    const order: Record<string, string[]> = {};
    COLUMNS.forEach(col => { order[col] = []; });
    return order;
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const { data: projects = [], isLoading: projectsLoading } = useQuery({
    queryKey: ['cross-project-projects'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectInfo[]>>('/api/cross-project/projects');
      return res.data.data || [];
    },
  });

  const projectIdsParam = selectedProjectIds.length > 0 ? selectedProjectIds.join(',') : undefined;

  const { data: tasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['cross-project-tasks', projectIdsParam, assigneeFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (projectIdsParam) params.projectIds = projectIdsParam;
      if (assigneeFilter) params.assigneeId = assigneeFilter;
      const res = await api.get<ApiResponse<CrossProjectTask[]>>('/api/cross-project/tasks', { params });
      return res.data.data || [];
    },
  });

  const projectColorMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p, idx) => {
      map.set(p.id, PROJECT_COLORS[idx % PROJECT_COLORS.length]);
    });
    return map;
  }, [projects]);

  const allAssignees = useMemo(() => {
    const map = new Map<string, string>();
    tasks.forEach(t => {
      t.assignees.forEach(a => {
        map.set(a.user.id, a.user.username);
      });
    });
    return [...map.entries()].map(([id, username]) => ({ id, username }));
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (!searchText) return tasks;
    const lower = searchText.toLowerCase();
    return tasks.filter(t => t.title.toLowerCase().includes(lower));
  }, [tasks, searchText]);

  const taskMap = useMemo(() => {
    const map = new Map<string, CrossProjectTask>();
    filteredTasks.forEach(t => map.set(t.id, t));
    return map;
  }, [filteredTasks]);

  const buildColumnOrder = useCallback((taskList: CrossProjectTask[]) => {
    const order: Record<string, string[]> = {};
    COLUMNS.forEach(col => { order[col] = []; });
    taskList.forEach(t => {
      if (order[t.status]) {
        order[t.status].push(t.id);
      } else {
        order[COLUMNS[0]].push(t.id);
      }
    });
    return order;
  }, []);

  useEffect(() => {
    setColumnOrder(buildColumnOrder(filteredTasks));
  }, [filteredTasks, buildColumnOrder]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const task = taskMap.get(event.active.id as string);
    if (task) setActiveTask(task);
  }, [taskMap]);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = active.id as string;

    setColumnOrder(prev => {
      let sourceCol: string | null = null;
      for (const [col, ids] of Object.entries(prev)) {
        if (ids.includes(activeId)) {
          sourceCol = col;
          break;
        }
      }
      if (!sourceCol) return prev;

      const overData = over.data?.current as { type?: string } | undefined;
      let targetCol: string | null = null;

      if (overData?.type === 'column') {
        targetCol = String(over.id);
      } else if (overData?.type === 'card') {
        for (const [col, ids] of Object.entries(prev)) {
          if (ids.includes(String(over.id))) {
            targetCol = col;
            break;
          }
        }
      }

      if (!targetCol || sourceCol === targetCol) return prev;

      const newOrder = { ...prev };
      newOrder[sourceCol] = [...prev[sourceCol]].filter(id => id !== activeId);
      newOrder[targetCol] = [...prev[targetCol]];

      if (overData?.type === 'card') {
        const overIndex = prev[targetCol].indexOf(over.id as string);
        newOrder[targetCol].splice(overIndex >= 0 ? overIndex : newOrder[targetCol].length, 0, activeId);
      } else {
        newOrder[targetCol].push(activeId);
      }

      return newOrder;
    });
  }, []);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);
    if (!over) return;

    const activeId = active.id as string;
    const task = taskMap.get(activeId);
    if (!task) return;

    let targetCol: string | null = null;
    const overData = over.data?.current as { type?: string } | undefined;

    if (overData?.type === 'column') {
      targetCol = String(over.id);
    } else if (overData?.type === 'card') {
      for (const [col, ids] of Object.entries(columnOrder)) {
        if (ids.includes(String(over.id))) {
          targetCol = col;
          break;
        }
      }
    }

    if (targetCol && task.status !== targetCol) {
      taskService.update(activeId, { status: targetCol }).then(() => {
        queryClient.invalidateQueries({ queryKey: ['cross-project-tasks'] });
      });
    }
  }, [taskMap, columnOrder, queryClient]);

  const handleDragCancel = useCallback(() => {
    setActiveTask(null);
  }, []);

  const handleProjectFilterChange = useCallback((checkedValues: string[]) => {
    setSelectedProjectIds(checkedValues);
  }, []);

  const isLoading = projectsLoading || tasksLoading;

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (projects.length === 0) {
    return <Empty description="暂无可访问的项目" />;
  }

  const columns = COLUMNS.map(status => {
    const ids = columnOrder[status] || [];
    const columnTasks = ids.map(id => taskMap.get(id)).filter((t): t is CrossProjectTask => !!t);
    return { status, tasks: columnTasks };
  });

  return (
    <div style={{ display: 'flex', gap: 16, height: 'calc(100vh - 220px)' }}>
      <div style={{
        width: 220,
        flexShrink: 0,
        background: 'var(--color-bg-container, #fff)',
        borderRadius: 8,
        border: '1px solid var(--color-border, #f0f0f0)',
        padding: 16,
        overflow: 'auto',
      }}>
        <div style={{ marginBottom: 16 }}>
          <Text strong style={{ fontSize: 14 }}>
            <FilterOutlined style={{ marginRight: 6 }} />
            项目筛选
          </Text>
        </div>
        <Checkbox.Group
          value={selectedProjectIds}
          onChange={handleProjectFilterChange as any}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          {projects.map(p => (
            <Checkbox key={p.id} value={p.id}>
              <span style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: projectColorMap.get(p.id),
                marginRight: 6,
              }} />
              <Text ellipsis style={{ fontSize: 13, maxWidth: 140 }}>{p.name}</Text>
            </Checkbox>
          ))}
        </Checkbox.Group>

        <div style={{ margin: '16px 0', borderTop: '1px solid var(--color-border, #f0f0f0)' }} />

        <div style={{ marginBottom: 12 }}>
          <Text strong style={{ fontSize: 14 }}>
            <UserOutlined style={{ marginRight: 6 }} />
            指派人筛选
          </Text>
        </div>
        <Select
          allowClear
          placeholder="全部指派人"
          style={{ width: '100%' }}
          size="small"
          value={assigneeFilter}
          onChange={setAssigneeFilter}
          showSearch
          filterOption={(input, option) =>
            (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
          }
          options={allAssignees.map(a => ({ label: a.username, value: a.id }))}
        />

        <div style={{ margin: '16px 0', borderTop: '1px solid var(--color-border, #f0f0f0)' }} />

        <div style={{ marginBottom: 12 }}>
          <Text strong style={{ fontSize: 14 }}>
            <SearchOutlined style={{ marginRight: 6 }} />
            搜索
          </Text>
        </div>
        <Input
          size="small"
          placeholder="搜索任务标题..."
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          allowClear
        />
      </div>

      <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="kanban-board">
            {columns.map(col => (
              <KanbanColumn
                key={col.status}
                status={col.status}
                tasks={col.tasks}
                projectColorMap={projectColorMap}
              />
            ))}
          </div>

          <DragOverlay dropAnimation={null}>
            {activeTask ? (
              <div className="kanban-card kanban-card--overlay">
                <KanbanCardContent task={activeTask} projectColorMap={projectColorMap} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
};

const KanbanCardContent: FC<{
  task: CrossProjectTask;
  projectColorMap: Map<string, string>;
}> = ({ task, projectColorMap }) => {
  const isOverdue = task.endDate && dayjs(task.endDate).isBefore(dayjs(), 'day') && task.status !== 'done';
  const priorityCfg = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.medium;
  const projectColor = projectColorMap.get(task.projectId) || '#0891b2';

  return (
    <>
      <div className="kanban-card__header">
        <Text strong ellipsis={{ tooltip: task.title }} style={{ flex: 1, fontSize: 13 }}>
          {task.title}
        </Text>
        <Tag
          color={priorityCfg.color}
          style={{ margin: 0, fontSize: 11, lineHeight: '18px', flexShrink: 0 }}
        >
          {priorityCfg.label}
        </Tag>
      </div>

      <div style={{ marginBottom: 4 }}>
        <Tag
          color={projectColor}
          style={{ fontSize: 10, lineHeight: '16px', margin: 0, padding: '0 6px', borderRadius: 3 }}
        >
          {task.project?.name || '未知项目'}
        </Tag>
        {task.tags && task.tags.length > 0 && (
          <Space size={[2, 2]} wrap style={{ marginLeft: 4 }}>
            {task.tags.slice(0, 2).map(t => (
              <Tag
                key={t.id}
                color={t.tag.color}
                style={{ fontSize: 10, lineHeight: '16px', margin: 0, padding: '0 4px' }}
              >
                {t.tag.name}
              </Tag>
            ))}
          </Space>
        )}
      </div>

      <div className="kanban-card__footer">
        <div className="kanban-card__footer-left">
          <div className="kanban-card__assignees">
            {task.assignees && task.assignees.length > 0 ? (
              <Avatar.Group size="small" max={{ count: 3 }}>
                {task.assignees.map(a => (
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

interface KanbanCardProps {
  task: CrossProjectTask;
  projectColorMap: Map<string, string>;
}

const KanbanCard: FC<KanbanCardProps> = ({ task, projectColorMap }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: 'card', task },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    cursor: isDragging ? 'grabbing' : 'grab',
    zIndex: isDragging ? 999 : undefined,
  };

  const isOverdue = task.endDate && dayjs(task.endDate).isBefore(dayjs(), 'day') && task.status !== 'done';

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={style}
      className={`kanban-card kanban-card--priority-${task.priority}${isOverdue ? ' kanban-card--overdue' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={`任务: ${task.title}`}
    >
      <KanbanCardContent task={task} projectColorMap={projectColorMap} />
    </div>
  );
};

interface KanbanColumnProps {
  status: string;
  tasks: CrossProjectTask[];
  projectColorMap: Map<string, string>;
}

const KanbanColumn: FC<KanbanColumnProps> = ({ status, tasks, projectColorMap }) => {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: 'column', status },
  });

  const config = TASK_STATUS_CONFIG[status] || { color: '#8c8c8c', label: status };

  return (
    <div
      ref={setNodeRef}
      className={`kanban-column ${isOver ? 'kanban-column--over' : ''}`}
      style={{ borderTopColor: config.color }}
    >
      <div className="kanban-column__header">
        <div className="kanban-column__header-left">
          <span className="kanban-column__dot" style={{ backgroundColor: config.color }} />
          <span className="kanban-column__label">{config.label}</span>
          <span className="kanban-column__count">{tasks.length}</span>
        </div>
      </div>

      <div className="kanban-column__body">
        <SortableContext
          items={tasks.map(t => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.map(task => (
            <KanbanCard
              key={task.id}
              task={task}
              projectColorMap={projectColorMap}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className="kanban-column__empty">
            <Text type="secondary" style={{ fontSize: 13 }}>
              拖拽任务到此处
            </Text>
          </div>
        )}
      </div>
    </div>
  );
};

export default CrossProjectKanban;
