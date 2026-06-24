import { type FC, useState, useEffect, useCallback } from 'react';
import {
  Button, Space, Tabs, Form, Tag, Avatar, Tooltip, Typography, Divider, Popconfirm, Badge, Progress, Modal,
} from 'antd';
import {
  CloseOutlined, DeleteOutlined, SaveOutlined,
  UserOutlined, ClockCircleOutlined, CalendarOutlined,
  FlagOutlined, CheckCircleOutlined, ExclamationCircleOutlined,
  LinkOutlined, FileOutlined, HistoryOutlined,
  LeftOutlined, RightOutlined, CommentOutlined,
  PlusOutlined, DownOutlined, RightCircleOutlined,
  ApartmentOutlined, WarningOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import type { Task, User, Requirement, Sprint, TagItem } from '../types';
import { PRIORITY_CONFIG } from '../types';
import { useUpdateTaskTags } from '../hooks/useTaskOperations';
import TaskForm from './TaskForm';
import FileManagementTab from './FileManagementTab';
import DependencyTab from './DependencyTab';
import ActivityLogTab from './ActivityLogTab';
import CommentTab from './CommentTab';
import TaskTimeEntries from '@/pages/tasks/TaskTimeEntries';
import api from '@/services/api';
import './TaskDetailSidePanel.css';

const { Text } = Typography;

interface TaskDetailSidePanelProps {
  open: boolean;
  editingTask: Task | null;
  projectId: string | undefined;
  users: User[];
  requirements: Requirement[];
  sprints: Sprint[];
  tasks: Task[];
  tags: TagItem[];
  statusConfig: Record<string, { color: string; label: string }>;
  isUpdating: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onUpdate: (taskId: string, values: Record<string, unknown>) => void;
  onDelete: (taskId: string) => void;
  onNavigatePrev?: () => void;
  onNavigateNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

const TaskDetailSidePanel: FC<TaskDetailSidePanelProps> = ({
  open,
  editingTask,
  projectId,
  users,
  requirements,
  sprints,
  tasks,
  tags,
  statusConfig,
  isUpdating,
  isDeleting,
  onClose,
  onUpdate,
  onDelete,
  onNavigatePrev,
  onNavigateNext,
  hasPrev,
  hasNext,
}) => {
  const [form] = Form.useForm();
  const [activeTab, setActiveTab] = useState('info');
  const [isDirty, setIsDirty] = useState(false);
  const [subTasksExpanded, setSubTasksExpanded] = useState(true);
  const [commentsPage, setCommentsPage] = useState(1);
  const { updateTags } = useUpdateTaskTags();
  const _queryClient = useQueryClient();

  const { data: taskDetailResponse } = useQuery({
    queryKey: ['task-detail', editingTask?.id, commentsPage],
    queryFn: async () => {
      if (!editingTask?.id) return null;
      const res = await api.get(`/api/tasks/${editingTask.id}`, {
        params: { commentsPage },
      });
      return res.data || null;
    },
    enabled: open && !!editingTask?.id,
  });

  const taskDetail = (taskDetailResponse as any)?.data || null;
  const commentsPagination = (taskDetailResponse as any)?.commentsPagination
    ? {
        page: (taskDetailResponse as any).commentsPagination.page,
        pageSize: (taskDetailResponse as any).commentsPagination.pageSize,
        total: (taskDetailResponse as any).commentsPagination.total,
        totalPages: (taskDetailResponse as any).commentsPagination.totalPages,
      }
    : undefined;

  const handleLoadMoreComments = useCallback(() => {
    setCommentsPage((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!open || !editingTask) return;
    form.setFieldsValue({
      title: editingTask.title,
      description: editingTask.description,
      priority: editingTask.priority,
      status: editingTask.status,
      startDate: editingTask.startDate ? dayjs(editingTask.startDate) : null,
      endDate: editingTask.endDate ? dayjs(editingTask.endDate) : null,
      estimatedHours: editingTask.estimatedHours,
      parentId: editingTask.parentId,
      requirementId: editingTask.requirementId || undefined,
      sprintId: editingTask.sprintId || undefined,
      assigneeIds: editingTask.assignees?.map((a) => a.id) || [],
      storyPoints: editingTask.storyPoints || undefined,
      tagIds: editingTask.tags?.map((t) => t.id) || [],
      isKeyTask: editingTask.isKeyTask || false,
      schemeId: editingTask.schemeId,
      taskGoal: editingTask.taskGoal,
      helpers: editingTask.helpers,
      acceptanceStandard: editingTask.acceptanceStandard,
      acceptanceDate: editingTask.acceptanceDate ? dayjs(editingTask.acceptanceDate) : null,
      taskRemark: editingTask.taskRemark,
    });
    setActiveTab('info');
    setIsDirty(false);
    setCommentsPage(1);
    setSubTasksExpanded(true);
  }, [open, editingTask, form]);

  const _handleValuesChange = useCallback(() => {
    setIsDirty(true);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!editingTask) return;
    try {
      const values = await form.validateFields();
      const payload: Record<string, unknown> = {
        title: values.title,
        description: values.description || '',
        priority: values.priority,
        status: values.status,
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
        estimatedHours: values.estimatedHours,
        parentId: values.parentId || null,
        requirementId: values.requirementId || null,
        sprintId: values.sprintId || null,
        assigneeIds: values.assigneeIds || [],
        storyPoints: values.storyPoints || null,
        isKeyTask: values.isKeyTask || false,
        schemeId: values.schemeId || null,
        taskGoal: values.taskGoal || null,
        helpers: values.helpers || null,
        acceptanceStandard: values.acceptanceStandard || null,
        acceptanceDate: values.acceptanceDate ? dayjs(values.acceptanceDate).format('YYYY-MM-DD') : null,
        taskRemark: values.taskRemark || null,
      };
      const tagIds = values.tagIds || [];
      const { tagIds: _tagIds, ...restPayload } = payload;

      // 依赖约束检查：当状态变为"进行中"时，检查未完成的前置依赖
      const newStatus = values.status;
      const currentStatus = editingTask.status;
      const inProgressStatuses = ['in_progress', '进行中'];
      const isStarting = newStatus && inProgressStatuses.includes(newStatus) && !inProgressStatuses.includes(currentStatus);

      if (isStarting && taskDetail?.dependencies?.length > 0) {
        const unfinishedDeps = taskDetail.dependencies.filter(
          (d: any) => d.targetTask?.status !== 'done' && d.targetTask?.status !== '已完成'
        );
        if (unfinishedDeps.length > 0) {
          Modal.confirm({
            title: '前置依赖未完成提醒',
            icon: <WarningOutlined style={{ color: 'var(--color-warning, #faad14)' }} />,
            content: (
              <div>
                <p>此任务有 <strong>{unfinishedDeps.length}</strong> 个前置依赖尚未完成：</p>
                <div style={{ margin: '8px 0', padding: '8px 12px', background: 'var(--color-warning-bg, #fffbe6)', borderRadius: 6, border: '1px solid var(--color-warning-border, #ffe58f)' }}>
                  {unfinishedDeps.map((d: any, idx: number) => (
                    <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: idx < unfinishedDeps.length - 1 ? 4 : 0 }}>
                      <ExclamationCircleOutlined style={{ color: 'var(--color-warning, #faad14)', fontSize: 12 }} />
                      <span style={{ fontSize: 13 }}>{d.targetTask.title}</span>
                      <Tag style={{ fontSize: 10, margin: 0 }}>{d.targetTask.status}</Tag>
                    </div>
                  ))}
                </div>
                <p style={{ marginTop: 8, color: 'var(--color-text-secondary, #8c8c8c)' }}>确定要开始此任务吗？</p>
              </div>
            ),
            okText: '确定开始',
            cancelText: '取消',
            onOk: () => {
              onUpdate(editingTask.id, restPayload);
              updateTags(editingTask.id, tagIds);
              setIsDirty(false);
            },
          });
          return;
        }
      }

      onUpdate(editingTask.id, restPayload);
      updateTags(editingTask.id, tagIds);
      setIsDirty(false);
    } catch {
      // 表单校验未通过时无需额外处理，Ant Design Form 会自动展示校验提示
    }
  }, [editingTask, form, onUpdate, updateTags, taskDetail]);

  const handleDelete = useCallback(() => {
    if (!editingTask) return;
    onDelete(editingTask.id);
  }, [editingTask, onDelete]);

  const handleClose = useCallback(() => {
    if (isDirty) {
      onClose();
    } else {
      onClose();
    }
  }, [isDirty, onClose]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, handleSubmit, handleClose]);

  // 添加子任务的处理函数
  const handleAddSubTask = useCallback(() => {
    if (!editingTask) return;
    // 触发创建任务，自动设置 parentId
    const event = new CustomEvent('createSubTask', { detail: { parentId: editingTask.id } });
    window.dispatchEvent(event);
  }, [editingTask]);

  // 点击子任务跳转
  const handleSubTaskClick = useCallback((subTaskId: string) => {
    const subTask = tasks.find((t) => t.id === subTaskId);
    if (subTask) {
      // 触发编辑任务事件
      const event = new CustomEvent('editTask', { detail: subTask });
      window.dispatchEvent(event);
    }
  }, [tasks]);

  if (!editingTask) return null;

  const statusCfg = statusConfig[editingTask.status] || { color: '#8c8c8c', label: editingTask.status };
  const priorityCfg = PRIORITY_CONFIG[editingTask.priority] || { color: '#8c8c8c', label: editingTask.priority };
  const isOverdue = editingTask.endDate && dayjs(editingTask.endDate).isBefore(dayjs(), 'day') && editingTask.status !== 'done';

  const commentCount = taskDetail?.comments?.length || 0;

  // 子任务相关数据
  const subTasks = (taskDetail?.children || []) as Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    progress?: number;
    assignees?: Array<{ id: string; username: string; avatar?: string | null }>;
  }>;
  const parentTask = taskDetail?.parent as { id: string; title: string; status: string } | null | undefined;
  const hasSubTasks = subTasks.length > 0;
  const completedSubTasks = subTasks.filter((st) => st.status === 'done').length;
  const subTaskProgress = hasSubTasks ? Math.round((completedSubTasks / subTasks.length) * 100) : 0;

  const tabItems = [
    {
      key: 'info',
      label: <Space size={4}><FlagOutlined />信息</Space>,
      children: (
        <>
          <TaskForm
            form={form}
            users={users}
            requirements={requirements}
            sprints={sprints}
            tasks={tasks}
            tags={tags}
            statusConfig={statusConfig}
            editingTask={editingTask}
            isEditing
            projectId={projectId}
          />

          {/* 子任务区域 */}
          <Divider style={{ margin: '16px 0 12px' }} />
          <div className="subtask-section">
            <div className="subtask-section__header">
              <Space size={6}>
                <ApartmentOutlined style={{ color: 'var(--color-text-secondary)' }} />
                <Text strong style={{ fontSize: 13 }}>子任务</Text>
                {hasSubTasks && (
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {completedSubTasks}/{subTasks.length} 已完成
                  </Text>
                )}
              </Space>
              <Space size={4}>
                <Button
                  type="text"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={handleAddSubTask}
                  style={{ fontSize: 12, color: 'var(--color-primary)' }}
                >
                  添加
                </Button>
                {hasSubTasks && (
                  <Button
                    type="text"
                    size="small"
                    icon={subTasksExpanded ? <DownOutlined /> : <RightCircleOutlined />}
                    onClick={() => setSubTasksExpanded(!subTasksExpanded)}
                    style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}
                  />
                )}
              </Space>
            </div>

            {/* 父任务链接 */}
            {parentTask && (
              <div
                className="subtask-section__parent"
                onClick={() => handleSubTaskClick(parentTask.id)}
                role="button"
                tabIndex={0}
              >
                <Space size={6}>
                  <ApartmentOutlined style={{ fontSize: 12, color: 'var(--color-text-secondary)' }} />
                  <Text type="secondary" style={{ fontSize: 12 }}>父任务：</Text>
                  <a style={{ fontSize: 12 }}>{parentTask.title}</a>
                  <Tag
                    color={statusConfig[parentTask.status]?.color || 'default'}
                    style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0 }}
                  >
                    {statusConfig[parentTask.status]?.label || parentTask.status}
                  </Tag>
                </Space>
              </div>
            )}

            {/* 子任务进度条 */}
            {hasSubTasks && (
              <div className="subtask-section__progress" style={{ margin: '8px 0' }}>
                <Progress
                  percent={subTaskProgress}
                  size="small"
                  strokeColor={subTaskProgress === 100 ? '#52c41a' : undefined}
                  format={() => `${subTaskProgress}%`}
                />
              </div>
            )}

            {/* 子任务列表 */}
            {hasSubTasks && subTasksExpanded && (
              <div className="subtask-section__list">
                {subTasks.map((subTask) => {
                  const subStatusCfg = statusConfig[subTask.status] || { color: '#8c8c8c', label: subTask.status };
                  const assigneeNames = subTask.assignees?.map((a) => a.username).join(', ') || '-';
                  return (
                    <div
                      key={subTask.id}
                      className="subtask-item"
                      onClick={() => handleSubTaskClick(subTask.id)}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="subtask-item__main">
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: 500,
                            flex: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {subTask.title}
                        </Text>
                        <Tag
                          color={subStatusCfg.color}
                          style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0, flexShrink: 0 }}
                        >
                          {subStatusCfg.label}
                        </Tag>
                      </div>
                      <div className="subtask-item__meta">
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          <UserOutlined style={{ marginRight: 4 }} />
                          {assigneeNames}
                        </Text>
                        {subTask.progress !== undefined && subTask.progress > 0 && (
                          <Progress
                            percent={subTask.progress}
                            size="small"
                            style={{ width: 60, margin: 0 }}
                            strokeColor={subTask.progress === 100 ? '#52c41a' : undefined}
                            format={() => ''}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!hasSubTasks && !parentTask && (
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                暂无子任务
              </Text>
            )}
          </div>
        </>
      ),
    },
    {
      key: 'comments',
      label: (
        <Space size={4}>
          <CommentOutlined />
          评论{commentCount > 0 ? ` (${commentCount})` : ''}
        </Space>
      ),
      children: (
        <div style={{ marginTop: 16 }}>
          <CommentTab
            taskId={editingTask.id}
            comments={taskDetail?.comments || []}
            currentUserId={currentUser?.id}
            commentsPagination={commentsPagination}
            onLoadMore={handleLoadMoreComments}
          />
        </div>
      ),
    },
    {
      key: 'dependencies',
      label: <Space size={4}><LinkOutlined />依赖</Space>,
      children: <DependencyTab editingTask={editingTask} allTasks={tasks} />,
    },
    {
      key: 'time-entries',
      label: <Space size={4}><ClockCircleOutlined />工时</Space>,
      children: (
        <div style={{ marginTop: 16 }}>
          <TaskTimeEntries taskId={editingTask.id} embedded />
        </div>
      ),
    },
    {
      key: 'attachments',
      label: <Space size={4}><FileOutlined />附件</Space>,
      children: <FileManagementTab taskId={editingTask.id} projectId={projectId} />,
    },
    {
      key: 'activity',
      label: <Space size={4}><HistoryOutlined />活动</Space>,
      children: <ActivityLogTab taskId={editingTask.id} />,
    },
  ];

  return (
    <>
      {open && <div className="side-panel-backdrop" onClick={handleClose} />}
      <div className={`side-panel ${open ? 'side-panel--open' : ''}`}>
        <div className="side-panel__header">
          <div className="side-panel__header-top">
            <div className="side-panel__header-left">
              <Tag color={statusCfg.color} style={{ margin: 0, fontSize: 12 }}>
                {statusCfg.label}
              </Tag>
              <Tag color={priorityCfg.color} style={{ margin: 0, fontSize: 11 }}>
                {priorityCfg.label}优先级
              </Tag>
              {isOverdue && (
                <Tag color="error" style={{ margin: 0, fontSize: 11 }}>
                  <ExclamationCircleOutlined /> 已逾期
                </Tag>
              )}
              {isDirty && (
                <Badge status="processing" style={{ marginLeft: 4 }} />
              )}
            </div>
            <Space size={4}>
              {onNavigatePrev && (
                <Tooltip title="上一个任务 (Alt+↑)">
                  <Button
                    type="text"
                    size="small"
                    icon={<LeftOutlined />}
                    onClick={onNavigatePrev}
                    disabled={!hasPrev}
                    className="side-panel__nav-btn"
                  />
                </Tooltip>
              )}
              {onNavigateNext && (
                <Tooltip title="下一个任务 (Alt+↓)">
                  <Button
                    type="text"
                    size="small"
                    icon={<RightOutlined />}
                    onClick={onNavigateNext}
                    disabled={!hasNext}
                    className="side-panel__nav-btn"
                />
                </Tooltip>
              )}
              <Button
                type="text"
                size="small"
                icon={<CloseOutlined />}
                onClick={handleClose}
                className="side-panel__close-btn"
              />
            </Space>
          </div>

          <Text strong style={{ fontSize: 17, display: 'block', marginTop: 8, lineHeight: 1.4 }}>
            {editingTask.title}
          </Text>

          <div className="side-panel__meta">
            <Space size={16} wrap>
              {editingTask.assignees && editingTask.assignees.length > 0 ? (
                <Space size={4}>
                  <Avatar.Group size={22} max={{ count: 3 }}>
                    {editingTask.assignees.map((a) => (
                      <Tooltip key={a.id} title={a.username}>
                        <Avatar size={22} style={{ backgroundColor: '#0891b2', fontSize: 11 }}>
                          {a.username.charAt(0).toUpperCase()}
                        </Avatar>
                      </Tooltip>
                    ))}
                  </Avatar.Group>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {editingTask.assignees.map((a) => a.username).join(', ')}
                  </Text>
                </Space>
              ) : (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <UserOutlined style={{ marginRight: 4 }} />未指派
                </Text>
              )}

              {editingTask.endDate && (
                <Text type={isOverdue ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
                  <CalendarOutlined style={{ marginRight: 4 }} />
                  截止 {dayjs(editingTask.endDate).format('YYYY-MM-DD')}
                </Text>
              )}

              {editingTask.estimatedHours && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <ClockCircleOutlined style={{ marginRight: 4 }} />
                  预估 {editingTask.estimatedHours}h
                </Text>
              )}

              {editingTask.storyPoints && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <CheckCircleOutlined style={{ marginRight: 4 }} />
                  {editingTask.storyPoints} SP
                </Text>
              )}
            </Space>

            {editingTask.tags && editingTask.tags.length > 0 && (
              <div style={{ marginTop: 6 }}>
                {editingTask.tags.map((tag) => (
                  <Tag key={tag.id} color={tag.color} style={{ fontSize: 11, margin: '0 4px 0 0' }}>
                    {tag.name}
                  </Tag>
                ))}
              </div>
            )}
          </div>
        </div>

        <Divider style={{ marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0 }} />

        <div className="side-panel__body">
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={tabItems}
            size="small"
            tabBarStyle={{ marginBottom: 16, paddingLeft: 4, paddingRight: 4 }}
          />
        </div>

        <div className="side-panel__footer">
          <Popconfirm
            title="确认删除此任务？"
            description="删除后数据将无法恢复"
            onConfirm={handleDelete}
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button danger icon={<DeleteOutlined />} loading={isDeleting} size="small">
              删除
            </Button>
          </Popconfirm>
          <Space size={8}>
            <Button size="small" onClick={handleClose}>
              取消
            </Button>
            <Button
              type="primary"
              size="small"
              icon={<SaveOutlined />}
              onClick={handleSubmit}
              loading={isUpdating}
            >
              保存
            </Button>
          </Space>
        </div>
      </div>
    </>
  );
};

export default TaskDetailSidePanel;
