import React, { useState, useMemo, useCallback, useRef, useEffect, type FC } from 'react';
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
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useDroppable } from '@dnd-kit/core';
import {
  Tag,
  Typography,
  Avatar,
  Tooltip,
  Space,
  Progress,
  Select,
  Button,
  Checkbox,
  Input,
  Popconfirm,
  App,
} from 'antd';
import {
  ClockCircleOutlined,
  UserOutlined,
  SortAscendingOutlined,
  PlusOutlined,
  CheckSquareOutlined,
  BorderOutlined,
  LeftOutlined,
  RightOutlined,
  DeleteOutlined,
  CloseOutlined,
  ExclamationCircleOutlined,
  TeamOutlined,
  CheckCircleOutlined,
  AppstoreOutlined,
  WarningOutlined,
  FieldNumberOutlined,
} from '@ant-design/icons';
import { useOnlineUsers } from '@/hooks/useOnlineUsers';
import useViewPreference from '@/hooks/useViewPreference';
import type { User } from './types';
import dayjs from 'dayjs';
import './KanbanView.css';

const { Text } = Typography;

type TaskStatus = string;
type TaskPriority = 'low' | 'medium' | 'high' | 'critical';
type SortMode = 'priority' | 'endDate' | 'default';
type SwimlaneMode = 'none' | 'assignee' | 'priority';

interface TaskAssignee {
  id: string;
  username: string;
}

interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignees: TaskAssignee[];
  startDate: string;
  endDate: string;
  progress: number;
  parentId: string | null;
  requirementId?: string;
  estimatedHours?: number;
  storyPoints?: number | null;
  tags?: Array<{ id: string; name: string; color: string }>;
  children?: Task[];
}

export interface KanbanViewProps {
  projectId: string | undefined;
  tasks: Task[];
  onUpdate: (taskId: string, data: Record<string, unknown>) => void;
  onEdit: (task: Task) => void;
  users: User[];
  statusConfig?: Record<string, { color: string; label: string }>;
  selectedTaskIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchPriorityChange?: (priority: string) => void;
  onBatchAssigneeChange?: (assigneeId: string) => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
  isBatchDeleting?: boolean;
  onCreateTask?: (status: string, title: string) => void;
}

const DEFAULT_COLUMNS: TaskStatus[] = ['todo', 'in_progress', 'done', 'blocked'];

const DEFAULT_STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  todo: { color: '#8c8c8c', label: '待办' },
  in_progress: { color: '#0891b2', label: '进行中' },
  done: { color: '#52c41a', label: '已完成' },
  blocked: { color: '#ff4d4f', label: '已阻塞' },
};

const PRIORITY_CONFIG: Record<TaskPriority, { color: string; label: string }> = {
  low: { color: '#8c8c8c', label: '低' },
  medium: { color: '#0891b2', label: '中' },
  high: { color: '#fa8c16', label: '高' },
  critical: { color: '#ff4d4f', label: '紧急' },
};

const PRIORITY_SORT_ORDER: Record<TaskPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const WIP_STORAGE_KEY_PREFIX = 'pm_kanban_wip_limits_';

const getWIPLimits = (projectId?: string): Record<string, number> => {
  try {
    const raw = localStorage.getItem(`${WIP_STORAGE_KEY_PREFIX}${projectId || 'default'}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const saveWIPLimits = (limits: Record<string, number>, projectId?: string) => {
  localStorage.setItem(`${WIP_STORAGE_KEY_PREFIX}${projectId || 'default'}`, JSON.stringify(limits));
};

const CARD_CONFIG_KEY_PREFIX = 'pm_kanban_card_config_';

type CardFieldKey = 'assignees' | 'priority' | 'tags' | 'endDate' | 'estimatedHours' | 'progress' | 'storyPoints';

const CARD_FIELD_OPTIONS: { key: CardFieldKey; label: string }[] = [
  { key: 'assignees', label: '指派人' },
  { key: 'priority', label: '优先级' },
  { key: 'tags', label: '标签' },
  { key: 'endDate', label: '截止日期' },
  { key: 'estimatedHours', label: '预估工时' },
  { key: 'progress', label: '进度' },
  { key: 'storyPoints', label: '故事点数' },
];

const DEFAULT_CARD_FIELDS: CardFieldKey[] = ['assignees', 'priority', 'endDate'];

const getCardConfig = (projectId?: string): CardFieldKey[] => {
  try {
    const raw = localStorage.getItem(`${CARD_CONFIG_KEY_PREFIX}${projectId || 'default'}`);
    return raw ? JSON.parse(raw) : DEFAULT_CARD_FIELDS;
  } catch {
    return DEFAULT_CARD_FIELDS;
  }
};

const saveCardConfig = (fields: CardFieldKey[], projectId?: string) => {
  localStorage.setItem(`${CARD_CONFIG_KEY_PREFIX}${projectId || 'default'}`, JSON.stringify(fields));
};

const DEFAULT_WIP_LIMITS: Record<string, number> = {
  todo: 0,
  in_progress: 5,
  done: 0,
  blocked: 0,
};

function getTargetColumnFromOver(
  over: { id: string | number; data?: { current?: { type?: string } } },
  columnOrder: Record<string, string[]>,
): TaskStatus | null {
  const overData = over.data?.current as { type?: string } | undefined;

  if (overData?.type === 'column') {
    return String(over.id) as TaskStatus;
  }

  if (overData?.type === 'card') {
    const overIdStr = String(over.id);
    for (const [col, ids] of Object.entries(columnOrder)) {
      if ((ids as string[]).includes(overIdStr)) {
        return col as TaskStatus;
      }
    }
  }

  return null;
}

function sortTasks(tasks: Task[], mode: SortMode): Task[] {
  if (mode === 'default' || tasks.length <= 1) return tasks;

  return [...tasks].sort((a, b) => {
    if (mode === 'priority') {
      return PRIORITY_SORT_ORDER[a.priority] - PRIORITY_SORT_ORDER[b.priority];
    }
    if (mode === 'endDate') {
      if (!a.endDate && !b.endDate) return 0;
      if (!a.endDate) return 1;
      if (!b.endDate) return -1;
      return dayjs(a.endDate).valueOf() - dayjs(b.endDate).valueOf();
    }
    return 0;
  });
}

const KanbanCardContent = React.memo<{
  task: Task;
  userMap: Map<string, string>;
  onlineUserIds?: Set<string>;
  visibleFields?: CardFieldKey[];
}>(function KanbanCardContent({ task, userMap: _userMap, onlineUserIds, visibleFields }) {
  const isOverdue = task.endDate && dayjs(task.endDate).isBefore(dayjs(), 'day');
  const fields = visibleFields || DEFAULT_CARD_FIELDS;
  const showPriority = fields.includes('priority');
  const showAssignees = fields.includes('assignees');
  const showEndDate = fields.includes('endDate');
  const showTags = fields.includes('tags');
  const showProgress = fields.includes('progress');
  const showEstimatedHours = fields.includes('estimatedHours');
  const showStoryPoints = fields.includes('storyPoints');

  const hasFooterFields = showAssignees || showEndDate || showEstimatedHours || showStoryPoints;

  return (
    <>
      <div className="kanban-card__header">
        <Text strong ellipsis={{ tooltip: task.title }} style={{ flex: 1, fontSize: 13 }}>
          {task.title}
        </Text>
        {showPriority && (
          <Tag
            color={PRIORITY_CONFIG[task.priority]?.color || '#8c8c8c'}
            style={{ margin: 0, fontSize: 11, lineHeight: '18px', flexShrink: 0 }}
          >
            {PRIORITY_CONFIG[task.priority]?.label || task.priority}
          </Tag>
        )}
      </div>

      {showProgress && task.progress > 0 && (
        <div className="kanban-card__progress">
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

      {showTags && task.tags && task.tags.length > 0 && (
        <div style={{ marginBottom: 2 }}>
          <Space size={[2, 2]} wrap>
            {task.tags.slice(0, 3).map((tag) => (
              <Tag
                key={tag.id}
                color={tag.color}
                style={{ fontSize: 10, lineHeight: '16px', margin: 0, padding: '0 4px' }}
              >
                {tag.name}
              </Tag>
            ))}
            {task.tags.length > 3 && (
              <Text type="secondary" style={{ fontSize: 10 }}>
                +{task.tags.length - 3}
              </Text>
            )}
          </Space>
        </div>
      )}

      {hasFooterFields && (
        <div className="kanban-card__footer">
          <div className="kanban-card__footer-left">
            {showAssignees && (
              <div className="kanban-card__assignees">
                {task.assignees.length > 0 ? (
                  <Avatar.Group size="small" max={{ count: 3 }}>
                    {task.assignees.map((a) => (
                      <Tooltip key={a.id} title={`${a.username}${onlineUserIds?.has(a.id) ? ' · 在线' : ''}`}>
                        <span style={{ position: 'relative', display: 'inline-block' }}>
                          <Avatar
                            size={24}
                            style={{ backgroundColor: '#0891b2', fontSize: 12 }}
                          >
                            {a.username.charAt(0).toUpperCase()}
                          </Avatar>
                          {onlineUserIds?.has(a.id) && (
                            <span style={{
                              position: 'absolute', bottom: -1, right: -1,
                              width: 8, height: 8, borderRadius: '50%',
                              backgroundColor: '#52c41a', border: '1.5px solid #fff',
                            }} />
                          )}
                        </span>
                      </Tooltip>
                    ))}
                  </Avatar.Group>
                ) : (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    <UserOutlined /> 未指派
                  </Text>
                )}
              </div>
            )}
            {showEstimatedHours && task.estimatedHours != null && task.estimatedHours > 0 && (
              <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                <FieldNumberOutlined style={{ marginRight: 3 }} />
                {task.estimatedHours}h
              </Text>
            )}
            {showStoryPoints && task.storyPoints != null && task.storyPoints > 0 && (
              <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                <AppstoreOutlined style={{ marginRight: 3 }} />
                {task.storyPoints}SP
              </Text>
            )}
          </div>
          {showEndDate && task.endDate && (
            <Text
              type={isOverdue ? 'danger' : 'secondary'}
              style={{ fontSize: 12, whiteSpace: 'nowrap' }}
            >
              <ClockCircleOutlined style={{ marginRight: 4 }} />
              {dayjs(task.endDate).format('MM-DD')}
            </Text>
          )}
        </div>
      )}
    </>
  );
});

interface KanbanCardProps {
  task: Task;
  userMap: Map<string, string>;
  onEdit: (task: Task) => void;
  batchMode: boolean;
  isSelected: boolean;
  onToggleSelect: (taskId: string, e: React.MouseEvent | React.ChangeEvent) => void;
  onlineUserIds?: Set<string>;
  visibleFields?: CardFieldKey[];
}

const KanbanCard = React.memo<KanbanCardProps>(function KanbanCard({ task, userMap, onEdit, batchMode, isSelected, onToggleSelect, onlineUserIds: cardOnlineIds, visibleFields }) {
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
    disabled: batchMode,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    cursor: batchMode ? 'pointer' : isDragging ? 'grabbing' : 'grab',
    zIndex: isDragging ? 999 : undefined,
  };

  const isOverdue = task.endDate && dayjs(task.endDate).isBefore(dayjs(), 'day') && task.status !== 'done';

  return (
    <div
      ref={setNodeRef}
      {...(batchMode ? {} : attributes)}
      {...(batchMode ? {} : listeners)}
      style={style}
      className={`kanban-card kanban-card--priority-${task.priority}${isOverdue ? ' kanban-card--overdue' : ''}${isSelected ? ' kanban-card--selected' : ''}`}
      onClick={(e) => {
        if (isDragging) return;
        e.stopPropagation();
        if (batchMode) {
          onToggleSelect(task.id, e);
        } else {
          onEdit(task);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!isDragging) onEdit(task);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`任务: ${task.title}${isSelected ? ' (已选中)' : ''}`}
    >
      {batchMode && (
        <div className="kanban-card__checkbox" onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={isSelected}
            onChange={(e) => onToggleSelect(task.id, e as any)}
          />
        </div>
      )}
      <KanbanCardContent task={task} userMap={userMap} onlineUserIds={cardOnlineIds} visibleFields={visibleFields} />
    </div>
  );
});

interface QuickAddProps {
  status: TaskStatus;
  onAdd: (status: string, title: string) => void;
}

const QuickAdd: FC<QuickAddProps> = ({ status, onAdd }) => {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [editing]);

  const handleSubmit = useCallback(() => {
    const trimmed = title.trim();
    if (trimmed) {
      onAdd(status, trimmed);
      setTitle('');
    }
    setEditing(false);
  }, [status, title, onAdd]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'Escape') {
      setTitle('');
      setEditing(false);
    }
  }, [handleSubmit]);

  if (editing) {
    return (
      <div className="kanban-quick-add--editing">
        <Input
          ref={inputRef as any}
          size="small"
          placeholder="输入任务标题，回车创建..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleSubmit}
          style={{ fontSize: 13 }}
          maxLength={100}
        />
      </div>
    );
  }

  return (
    <button
      className="kanban-quick-add"
      onClick={() => setEditing(true)}
      type="button"
    >
      <PlusOutlined style={{ fontSize: 12, marginRight: 4 }} />
      <span>添加任务</span>
    </button>
  );
};

interface KanbanColumnProps {
  status: TaskStatus;
  tasks: Task[];
  userMap: Map<string, string>;
  onEdit: (task: Task) => void;
  statusConfig: Record<string, { color: string; label: string }>;
  batchMode: boolean;
  selectedTaskIds: Set<string>;
  onToggleSelect: (taskId: string, e: React.MouseEvent) => void;
  wipLimit: number;
  collapsed: boolean;
  onToggleCollapse: (status: string) => void;
  onCreateTask: (status: string, title: string) => void;
  onlineUserIds?: Set<string>;
  visibleFields?: CardFieldKey[];
}

const KanbanColumn = React.memo<KanbanColumnProps>(function KanbanColumn({
  status,
  tasks,
  userMap,
  onEdit,
  statusConfig,
  batchMode,
  selectedTaskIds,
  onToggleSelect,
  wipLimit,
  collapsed,
  onToggleCollapse,
  onCreateTask,
  onlineUserIds,
  visibleFields,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: 'column', status },
    disabled: batchMode,
  });

  const config = statusConfig[status] || { color: '#8c8c8c', label: status };
  const wipExceeded = wipLimit > 0 && tasks.length > wipLimit;
  const totalHours = useMemo(() => tasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0), [tasks]);
  const avgProgress = useMemo(() => {
    if (tasks.length === 0) return 0;
    return Math.round(tasks.reduce((sum, t) => sum + (t.progress || 0), 0) / tasks.length);
  }, [tasks]);

  if (collapsed) {
    return (
      <div
        className="kanban-column kanban-column--collapsed"
        style={{ borderTopColor: config.color }}
      >
        <div className="kanban-column__header" style={{ flexDirection: 'column', gap: 8 }}>
          <div className="kanban-column__header-left">
            <span className="kanban-column__dot" style={{ backgroundColor: config.color }} />
            <span className="kanban-column__label">{config.label}</span>
            <span className={`kanban-column__count${wipExceeded ? ' kanban-column__count--over' : ''}`}>
              {tasks.length}
            </span>
          </div>
          <Button
            type="text"
            size="small"
            icon={<RightOutlined />}
            onClick={() => onToggleCollapse(status)}
            style={{ fontSize: 10, padding: '0 4px' }}
          />
        </div>
        <div className="kanban-column__stats">
          {totalHours > 0 && (
            <span className="kanban-column__stat">
              <ClockCircleOutlined style={{ fontSize: 10 }} />
              {totalHours}h
            </span>
          )}
          {tasks.length > 0 && avgProgress > 0 && (
            <span className="kanban-column__stat">
              <CheckCircleOutlined style={{ fontSize: 10 }} />
              {avgProgress}%
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      className={`kanban-column ${isOver ? 'kanban-column--over' : ''}`}
      style={{ borderTopColor: config.color }}
    >
      <div className="kanban-column__header">
        <div className="kanban-column__header-left">
          <Button
            type="text"
            size="small"
            icon={<LeftOutlined style={{ fontSize: 10 }} />}
            onClick={() => onToggleCollapse(status)}
            style={{ padding: '0 4px', marginRight: -4, minWidth: 20 }}
            aria-label={`折叠 ${config.label} 列`}
          />
          <span className="kanban-column__dot" style={{ backgroundColor: config.color }} />
          <span className="kanban-column__label">{config.label}</span>
          <span className={`kanban-column__count${wipExceeded ? ' kanban-column__count--over' : ''}`}>
            {tasks.length}
          </span>
          {wipLimit > 0 && (
            <Tooltip title={`WIP 限制: ${tasks.length}/${wipLimit}${wipExceeded ? ' (已超出!)' : ''}`}>
              <span className={`kanban-column__wip${wipExceeded ? ' kanban-column__wip--over' : ''}`}>
                {tasks.length}/{wipLimit}
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      <div className="kanban-column__body">
        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.map((task) => (
            <KanbanCard
              key={task.id}
              task={task}
              userMap={userMap}
              onEdit={onEdit}
              batchMode={batchMode}
              isSelected={selectedTaskIds.has(task.id)}
              onToggleSelect={onToggleSelect}
              onlineUserIds={onlineUserIds}
              visibleFields={visibleFields}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && !batchMode && (
          <div className="kanban-column__empty">
            <Text type="secondary" style={{ fontSize: 13 }}>
              拖拽任务到此处
            </Text>
          </div>
        )}

        {!batchMode && (
          <QuickAdd status={status} onAdd={onCreateTask} />
        )}
      </div>
    </div>
  );
});

interface WIPLimitModalProps {
  open: boolean;
  onClose: () => void;
  columns: string[];
  statusConfig: Record<string, { color: string; label: string }>;
  wipLimits: Record<string, number>;
  onSave: (limits: Record<string, number>) => void;
}

const WIPLimitModal: FC<WIPLimitModalProps> = ({ open, onClose, columns, statusConfig, wipLimits, onSave }) => {
  const [localLimits, setLocalLimits] = useState<Record<string, number>>(wipLimits);

  useEffect(() => {
    if (open) setLocalLimits(wipLimits);
  }, [open, wipLimits]);

  if (!open) return null;

  return (
    <div className="kanban-wip-modal-overlay" onClick={onClose}>
      <div className="kanban-wip-modal" onClick={(e) => e.stopPropagation()}>
        <div className="kanban-wip-modal__header">
          <Text strong style={{ fontSize: 15 }}>WIP 限制设置</Text>
          <Button type="text" size="small" icon={<CloseOutlined />} onClick={onClose} />
        </div>
        <Text type="secondary" style={{ fontSize: 12, marginBottom: 12, display: 'block' }}>
          设置为 0 表示不限制该列的在制品数量
        </Text>
        <div className="kanban-wip-modal__body">
          {columns.map((col) => {
            const config = statusConfig[col];
            return (
              <div key={col} className="kanban-wip-modal__row">
                <span className="kanban-column__dot" style={{ backgroundColor: config?.color || '#8c8c8c' }} />
                <Text style={{ flex: 1, fontSize: 13 }}>{config?.label || col}</Text>
                <Input
                  type="number"
                  min={0}
                  max={99}
                  size="small"
                  value={localLimits[col] ?? 0}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 0;
                    setLocalLimits((prev) => ({ ...prev, [col]: Math.max(0, val) }));
                  }}
                  style={{ width: 72, textAlign: 'center' }}
                />
              </div>
            );
          })}
        </div>
        <div className="kanban-wip-modal__footer">
          <Button size="small" onClick={onClose}>取消</Button>
          <Button
            type="primary"
            size="small"
            onClick={() => { onSave(localLimits); onClose(); }}
          >
            保存
          </Button>
        </div>
      </div>
    </div>
  );
};

interface CardConfigModalProps {
  open: boolean;
  onClose: () => void;
  visibleFields: CardFieldKey[];
  onSave: (fields: CardFieldKey[]) => void;
}

const CardConfigModal: FC<CardConfigModalProps> = ({ open, onClose, visibleFields, onSave }) => {
  const [localFields, setLocalFields] = useState<CardFieldKey[]>(visibleFields);

  useEffect(() => {
    if (open) setLocalFields(visibleFields);
  }, [open, visibleFields]);

  if (!open) return null;

  return (
    <div className="kanban-wip-modal-overlay" onClick={onClose}>
      <div className="kanban-wip-modal" onClick={(e) => e.stopPropagation()}>
        <div className="kanban-wip-modal__header">
          <Text strong style={{ fontSize: 15 }}>卡片字段设置</Text>
          <Button type="text" size="small" icon={<CloseOutlined />} onClick={onClose} />
        </div>
        <Text type="secondary" style={{ fontSize: 12, marginBottom: 12, display: 'block' }}>
          选择在看板卡片中显示的字段
        </Text>
        <div className="kanban-wip-modal__body">
          <Checkbox.Group
            value={localFields}
            onChange={(vals) => setLocalFields(vals as CardFieldKey[])}
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            {CARD_FIELD_OPTIONS.map((opt) => (
              <Checkbox key={opt.key} value={opt.key} style={{ fontSize: 13 }}>
                {opt.label}
              </Checkbox>
            ))}
          </Checkbox.Group>
        </div>
        <div className="kanban-wip-modal__footer">
          <Button size="small" onClick={() => setLocalFields(DEFAULT_CARD_FIELDS)}>
            恢复默认
          </Button>
          <Button size="small" onClick={onClose}>取消</Button>
          <Button
            type="primary"
            size="small"
            onClick={() => { onSave(localFields); onClose(); }}
          >
            保存
          </Button>
        </div>
      </div>
    </div>
  );
};

const KanbanView: FC<KanbanViewProps> = ({
  projectId: _projectId,
  tasks,
  onUpdate,
  onEdit,
  users,
  statusConfig,
  selectedTaskIds: externalSelectedIds,
  onSelectionChange,
  onBatchStatusChange,
  onBatchPriorityChange,
  onBatchAssigneeChange,
  onBatchDelete,
  onClearSelection,
  isBatchDeleting,
  onCreateTask,
}) => {
  const { message } = App.useApp();
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [batchMode, setBatchMode] = useState(false);
  const [internalSelectedIds, setInternalSelectedIds] = useState<Set<string>>(new Set());
  const [collapsedColumns, setCollapsedColumns] = useState<Set<string>>(new Set());
  const [wipLimits, setWipLimits] = useState<Record<string, number>>(() => {
    const saved = getWIPLimits(_projectId);
    return { ...DEFAULT_WIP_LIMITS, ...saved };
  });
  const [wipModalOpen, setWipModalOpen] = useState(false);
  const [swimlaneMode, setSwimlaneMode] = useViewPreference<SwimlaneMode>('kanban_swimlane', 'none');
  const [cardConfigModalOpen, setCardConfigModalOpen] = useState(false);
  const [visibleFields, setVisibleFields] = useState<CardFieldKey[]>(() => getCardConfig(_projectId));
  const { onlineUserIds } = useOnlineUsers();
  const onlineUserSet = useMemo(() => new Set(onlineUserIds), [onlineUserIds]);

  const selectedIds = useMemo(() =>
    externalSelectedIds ? new Set(externalSelectedIds) : internalSelectedIds,
    [externalSelectedIds, internalSelectedIds],
  );

  const STATUS_CONFIG = statusConfig || DEFAULT_STATUS_CONFIG;
  const COLUMNS = useMemo(
    () => (statusConfig ? Object.keys(statusConfig) : DEFAULT_COLUMNS),
    [statusConfig],
  );

  const userMap = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach((u) => map.set(u.id, u.username));
    return map;
  }, [users]);

  const buildColumnOrder = useCallback((taskList: Task[]): Record<string, string[]> => {
    const order: Record<string, string[]> = {};
    COLUMNS.forEach((col) => {
      order[col] = [];
    });
    taskList.forEach((t) => {
      if (order[t.status]) {
        order[t.status].push(t.id);
      } else {
        const firstCol = COLUMNS[0];
        if (firstCol) {
          order[firstCol].push(t.id);
        }
      }
    });
    return order;
  }, [COLUMNS]);

  const [columnOrder, setColumnOrder] = useState<Record<string, string[]>>(() =>
    buildColumnOrder(tasks),
  );

  const columnOrderRef = useRef(columnOrder);
  columnOrderRef.current = columnOrder;

  useEffect(() => {
    const taskIds = new Set(tasks.map((t) => t.id));
    const currentIds = new Set(Object.values(columnOrderRef.current).flat());
    if (
      taskIds.size !== currentIds.size ||
      [...taskIds].some((id) => !currentIds.has(id)) ||
      [...currentIds].some((id) => !taskIds.has(id))
    ) {
      setColumnOrder(buildColumnOrder(tasks));
    }
  }, [tasks, buildColumnOrder]);

  const taskMap = useMemo(() => {
    const map = new Map<string, Task>();
    tasks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tasks]);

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
        let sourceCol: TaskStatus | null = null;
        for (const [col, ids] of Object.entries(prev)) {
          if ((ids as string[]).includes(activeId)) {
            sourceCol = col as TaskStatus;
            break;
          }
        }
        if (!sourceCol) return prev;

        const targetCol = getTargetColumnFromOver(over, prev);

        if (!targetCol || sourceCol === targetCol) return prev;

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
  }, []);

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
        const wipLimit = wipLimits[targetCol] ?? 0;
        if (wipLimit > 0) {
          const currentCount = (currentOrder[targetCol] || []).length;
          if (currentCount >= wipLimit) {
            const cfg = STATUS_CONFIG[targetCol];
            message.warning(`${cfg?.label || targetCol} 列已达到 WIP 限制 (${currentCount}/${wipLimit})，仍允许拖入`);
          }
        }
      }

      const payload: Record<string, unknown> = {};

      if (task.status !== targetCol) {
        payload.status = targetCol;
      }

      const colIds = currentOrder[targetCol] || [];
      const newIndex = colIds.indexOf(activeId);
      payload.sortOrder = newIndex >= 0 ? newIndex : colIds.length;

      onUpdate(activeId, payload);
    },
    [taskMap, onUpdate, wipLimits, STATUS_CONFIG],
  );

  const handleDragCancel = useCallback(() => {
    setActiveTask(null);
  }, []);

  const handleToggleSelect = useCallback((taskId: string, _e: React.MouseEvent) => {
    const next = new Set(selectedIds);
    if (next.has(taskId)) next.delete(taskId);
    else next.add(taskId);

    if (onSelectionChange) {
      onSelectionChange([...next]);
    } else {
      setInternalSelectedIds(next);
    }
  }, [selectedIds, onSelectionChange]);

  const handleSelectAll = useCallback(() => {
    const allIds = tasks.map((t) => t.id);
    if (onSelectionChange) {
      onSelectionChange(allIds);
    } else {
      setInternalSelectedIds(new Set(allIds));
    }
  }, [tasks, onSelectionChange]);

  const handleClearSelection = useCallback(() => {
    if (onClearSelection) {
      onClearSelection();
    } else if (onSelectionChange) {
      onSelectionChange([]);
    } else {
      setInternalSelectedIds(new Set());
    }
  }, [onClearSelection, onSelectionChange]);

  const handleToggleBatchMode = useCallback(() => {
    setBatchMode((prev) => {
      if (prev) handleClearSelection();
      return !prev;
    });
  }, [handleClearSelection]);

  const handleToggleCollapse = useCallback((status: string) => {
    setCollapsedColumns((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }, []);

  const handleSaveWIPLimits = useCallback((limits: Record<string, number>) => {
    setWipLimits(limits);
    saveWIPLimits(limits, _projectId);
  }, [_projectId]);

  const handleSaveCardConfig = useCallback((fields: CardFieldKey[]) => {
    setVisibleFields(fields);
    saveCardConfig(fields, _projectId);
  }, [_projectId]);

  const handleQuickCreate = useCallback((status: string, title: string) => {
    if (onCreateTask) {
      onCreateTask(status, title);
    }
  }, [onCreateTask]);

  const columns = useMemo(() => {
    return COLUMNS.map((status) => {
      const ids = columnOrder[status] || [];
      const columnTasks = ids
        .map((id) => taskMap.get(id))
        .filter((t): t is Task => !!t);

      return {
        status,
        tasks: sortTasks(columnTasks, sortMode),
      };
    });
  }, [columnOrder, taskMap, COLUMNS, sortMode]);

  const swimlaneGroups = useMemo(() => {
    if (swimlaneMode === 'none') return [];

    const groups = new Map<string, { key: string; label: string; color: string; tasks: Task[] }>();

    if (swimlaneMode === 'assignee') {
      const unassignedKey = '__unassigned__';
      tasks.forEach((t) => {
        if (t.assignees && t.assignees.length > 0) {
          t.assignees.forEach((a) => {
            const existing = groups.get(a.id);
            if (existing) existing.tasks.push(t);
            else groups.set(a.id, { key: a.id, label: a.username, color: '#0891b2', tasks: [t] });
          });
        } else {
          const existing = groups.get(unassignedKey);
          if (existing) existing.tasks.push(t);
          else groups.set(unassignedKey, { key: unassignedKey, label: '未指派', color: '#8c8c8c', tasks: [t] });
        }
      });
    } else if (swimlaneMode === 'priority') {
      const order: TaskPriority[] = ['critical', 'high', 'medium', 'low'];
      order.forEach((p) => {
        const cfg = PRIORITY_CONFIG[p];
        groups.set(p, { key: p, label: cfg.label, color: cfg.color, tasks: [] });
      });
      tasks.forEach((t) => {
        const existing = groups.get(t.priority);
        if (existing) existing.tasks.push(t);
      });
    }

    return [...groups.values()].filter((g) => g.tasks.length > 0);
  }, [swimlaneMode, tasks]);

  const getSwimlaneColumnTasks = useCallback((groupTasks: Task[], status: TaskStatus) => {
    return sortTasks(groupTasks.filter((t) => t.status === status), sortMode);
  }, [sortMode]);

  const selectedCount = selectedIds.size;
  const someSelected = selectedCount > 0;

  return (
    <div>
      <div className="kanban-toolbar">
        <Space size={8} wrap>
          <Button
            size="small"
            type={batchMode ? 'primary' : 'default'}
            icon={batchMode ? <CheckSquareOutlined /> : <BorderOutlined />}
            onClick={handleToggleBatchMode}
          >
            {batchMode ? '退出选择' : '批量选择'}
          </Button>

          {batchMode && someSelected && (
            <>
              <Text strong style={{ color: '#0891b2', fontSize: 12 }}>
                已选 {selectedCount} 项
              </Text>
              <Button size="small" onClick={handleSelectAll}>全选</Button>
              <Button size="small" onClick={handleClearSelection}>取消选择</Button>
              {onBatchStatusChange && (
                <Select
                  size="small"
                  placeholder="改状态"
                  style={{ width: 110 }}
                  onChange={onBatchStatusChange}
                  options={Object.entries(STATUS_CONFIG).map(([k, v]) => ({
                    label: v.label,
                    value: k,
                  }))}
                />
              )}
              {onBatchPriorityChange && (
                <Select
                  size="small"
                  placeholder="改优先级"
                  style={{ width: 110 }}
                  onChange={onBatchPriorityChange}
                  options={Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({
                    label: v.label,
                    value: k,
                  }))}
                />
              )}
              {onBatchAssigneeChange && (
                <Select
                  size="small"
                  placeholder="改指派"
                  style={{ width: 110 }}
                  showSearch
                  filterOption={(input, option) =>
                    (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                  }
                  onChange={onBatchAssigneeChange}
                  options={users.map((u) => ({ label: u.username, value: u.id }))}
                />
              )}
              {onBatchDelete && (
                <Popconfirm
                  title={`确认删除 ${selectedCount} 个任务？`}
                  description="此操作不可撤销"
                  onConfirm={onBatchDelete}
                  okText="删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                >
                  <Button size="small" danger icon={<DeleteOutlined />} loading={isBatchDeleting}>
                    删除
                  </Button>
                </Popconfirm>
              )}
            </>
          )}
        </Space>

        <Space size={8}>
          <TeamOutlined style={{ color: '#8c8c8c', fontSize: 14 }} />
          <Select
            size="small"
            value={swimlaneMode}
            onChange={(v) => setSwimlaneMode(v)}
            style={{ width: 130 }}
            options={[
              { value: 'none', label: '无泳道' },
              { value: 'assignee', label: '按指派人' },
              { value: 'priority', label: '按优先级' },
            ]}
          />
          <Tooltip title="WIP 限制设置">
            <Button
              size="small"
              type="text"
              icon={<WarningOutlined />}
              onClick={() => setWipModalOpen(true)}
            />
          </Tooltip>
          <Tooltip title="卡片字段设置">
            <Button
              size="small"
              type="text"
              icon={<AppstoreOutlined />}
              onClick={() => setCardConfigModalOpen(true)}
            />
          </Tooltip>
          <SortAscendingOutlined style={{ color: '#8c8c8c', fontSize: 14 }} />
          <Select
            size="small"
            value={sortMode}
            onChange={(v) => setSortMode(v)}
            style={{ width: 140 }}
            options={[
              { value: 'default', label: '默认排序' },
              { value: 'priority', label: '按优先级' },
              { value: 'endDate', label: '按截止日期' },
            ]}
          />
        </Space>
      </div>

      {someSelected && !batchMode && (
        <div className="kanban-batch-hint">
          <ExclamationCircleOutlined style={{ marginRight: 6, color: '#0891b2' }} />
          <Text type="secondary" style={{ fontSize: 12 }}>
            提示：点击「批量选择」按钮可多选任务进行批量操作
          </Text>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        {swimlaneMode === 'none' ? (
          <div className="kanban-board">
            {columns.map((col) => (
              <KanbanColumn
                key={col.status}
                status={col.status}
                tasks={col.tasks}
                userMap={userMap}
                onEdit={onEdit}
                statusConfig={STATUS_CONFIG}
                batchMode={batchMode}
                selectedTaskIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                wipLimit={wipLimits[col.status] ?? 0}
                collapsed={collapsedColumns.has(col.status)}
                onToggleCollapse={handleToggleCollapse}
                onCreateTask={handleQuickCreate}
                onlineUserIds={onlineUserSet}
                visibleFields={visibleFields}
              />
            ))}
          </div>
        ) : (
          <div className="kanban-swimlane-container">
            <div className="kanban-swimlane-header">
              <div className="kanban-swimlane-header__spacer" />
              {COLUMNS.map((status) => {
                const cfg = STATUS_CONFIG[status] || { color: '#8c8c8c', label: status };
                return (
                  <div
                    key={status}
                    className="kanban-swimlane-header__col"
                    style={{ borderTopColor: cfg.color }}
                  >
                    <span className="kanban-column__dot" style={{ backgroundColor: cfg.color }} />
                    <span className="kanban-column__label" style={{ fontSize: 13 }}>{cfg.label}</span>
                  </div>
                );
              })}
            </div>
            {swimlaneGroups.map((group) => (
              <div key={group.key} className="kanban-swimlane-row">
                <div className="kanban-swimlane-row__label" style={{ borderLeftColor: group.color }}>
                  <div className="kanban-swimlane-row__label-content">
                    {swimlaneMode === 'assignee' && group.key !== '__unassigned__' ? (
                      <Avatar size={24} style={{ backgroundColor: group.color, fontSize: 12, flexShrink: 0 }}>
                        {group.label.charAt(0).toUpperCase()}
                      </Avatar>
                    ) : (
                      <span
                        className="kanban-column__dot"
                        style={{ backgroundColor: group.color, flexShrink: 0 }}
                      />
                    )}
                    <Text strong style={{ fontSize: 13, flex: 1, minWidth: 0 }} ellipsis>
                      {group.label}
                    </Text>
                    <span className="kanban-column__count" style={{ fontSize: 11 }}>
                      {group.tasks.length}
                    </span>
                  </div>
                </div>
                {COLUMNS.map((status) => {
                  const colTasks = getSwimlaneColumnTasks(group.tasks, status);
                  return (
                    <div key={status} className="kanban-swimlane-row__cell">
                      {colTasks.length > 0 ? (
                        colTasks.map((task) => (
                          <KanbanCard
                            key={task.id}
                            task={task}
                            userMap={userMap}
                            onEdit={onEdit}
                            batchMode={batchMode}
                            isSelected={selectedIds.has(task.id)}
                            onToggleSelect={handleToggleSelect}
                            onlineUserIds={onlineUserSet}
                            visibleFields={visibleFields}
                          />
                        ))
                      ) : (
                        <div className="kanban-swimlane-row__cell-empty" />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        <DragOverlay dropAnimation={null}>
          {activeTask ? (
            <div className="kanban-card kanban-card--overlay">
              <KanbanCardContent task={activeTask} userMap={userMap} visibleFields={visibleFields} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <WIPLimitModal
        open={wipModalOpen}
        onClose={() => setWipModalOpen(false)}
        columns={COLUMNS}
        statusConfig={STATUS_CONFIG}
        wipLimits={wipLimits}
        onSave={handleSaveWIPLimits}
      />

      <CardConfigModal
        open={cardConfigModalOpen}
        onClose={() => setCardConfigModalOpen(false)}
        visibleFields={visibleFields}
        onSave={handleSaveCardConfig}
      />
    </div>
  );
};

export default KanbanView;
