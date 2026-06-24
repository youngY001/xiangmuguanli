import { type FC, useState, useEffect, useCallback } from 'react';
import {
  Button, Space, Tabs, Form, Tag, Avatar, Tooltip, Typography, Divider, Popconfirm, Badge,
  Select, Input, Timeline, Empty, Spin,
} from 'antd';
import {
  CloseOutlined, DeleteOutlined, SaveOutlined,
  UserOutlined, CalendarOutlined, EditOutlined,
  FlagOutlined, HistoryOutlined, CommentOutlined,
  BugOutlined,
  LeftOutlined, RightOutlined,
  SendOutlined, RollbackOutlined,
  CheckOutlined, CloseOutlined as CancelOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { defectService, type DefectCommentItem, type ActivityLogEntry } from '@/services/defects';
import useAuthStore from '@/stores/authStore';
import './DefectDetailPanel.css';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Text } = Typography;
const { TextArea } = Input;

// ============ 常量 ============

const SEVERITY_OPTIONS = [
  { value: 'low', label: '低', color: '#52c41a' },
  { value: 'medium', label: '中', color: '#faad14' },
  { value: 'high', label: '高', color: '#fa8c16' },
  { value: 'critical', label: '严重', color: '#ff4d4f' },
];

const STATUS_OPTIONS = [
  { value: 'new', label: '新建', color: '#0891b2' },
  { value: 'confirmed', label: '已确认', color: '#9333ea' },
  { value: 'fixing', label: '修复中', color: '#fa8c16' },
  { value: 'fixed', label: '已修复', color: '#52c41a' },
  { value: 'verified', label: '已验证', color: '#13c2c2' },
  { value: 'closed', label: '已关闭', color: '#8c8c8c' },
  { value: 'reopened', label: '重新打开', color: '#ff4d4f' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: '低', color: '#8c8c8c' },
  { value: 'medium', label: '中', color: '#0891b2' },
  { value: 'high', label: '高', color: '#fa8c16' },
  { value: 'critical', label: '紧急', color: '#ff4d4f' },
];

const RESOLUTION_OPTIONS = [
  { value: 'fixed', label: '已修复' },
  { value: 'wontfix', label: '不予修复' },
  { value: 'duplicate', label: '重复' },
  { value: 'notabug', label: '非缺陷' },
  { value: 'cannotrepro', label: '无法复现' },
  { value: 'postponed', label: '延期处理' },
];

const ACTION_LABELS: Record<string, string> = {
  CREATE: '创建了缺陷',
  UPDATE: '更新了',
  DELETE: '删除了缺陷',
  STATUS_CHANGE: '变更了状态',
  ASSIGNEE_CHANGE: '变更了处理人',
  SEVERITY_CHANGE: '变更了严重级别',
  COMMENT_ADD: '添加了评论',
  RESOLUTION_CHANGE: '变更了解决方式',
};

// ============ 类型 ============

interface DefectData {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  severity: string;
  status: string;
  priority: string;
  stepsToRepro: string | null;
  environment: string | null;
  version: string | null;
  fixedVersion: string | null;
  resolution: string | null;
  dueDate: string | null;
  requirementId: string | null;
  taskId: string | null;
  assignedToId: string | null;
  reportedById: string;
  resolvedAt: string | null;
  createdAt: string;
  deletedAt: string | null;
  reportedBy: { id: string; username: string; avatar: string | null };
  assignedTo: { id: string; username: string; avatar: string | null } | null;
  requirement: { id: string; title: string } | null;
  task: { id: string; title: string; status: string } | null;
}

interface ProjectMember {
  id: string;
  username: string;
  avatar: string | null;
}

interface RequirementOption {
  id: string;
  title: string;
}

interface TaskOption {
  id: string;
  title: string;
  status: string;
}

interface DefectDetailPanelProps {
  open: boolean;
  defect: DefectData | null;
  projectId: string | undefined;
  members: ProjectMember[];
  requirements: RequirementOption[];
  tasks: TaskOption[];
  isUpdating: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onUpdate: (defectId: string, values: Record<string, unknown>) => void;
  onDelete: (defectId: string) => void;
  onNavigatePrev?: () => void;
  onNavigateNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

// ============ 评论组件 ============

const DefectCommentItemComponent: FC<{
  comment: DefectCommentItem;
  defectId: string;
  currentUserId?: string;
  isReply?: boolean;
  onReply: (comment: DefectCommentItem) => void;
  replyingToId: string | null;
  replyContent: string;
  onReplyContentChange: (value: string) => void;
  onSubmitReply: (parentId: string) => void;
  isSubmittingReply: boolean;
  onDelete: (commentId: string) => void;
  isDeleting: boolean;
  onEdit: (commentId: string, content: string) => void;
  isEditing: boolean;
}> = ({
  comment,
  defectId: _defectId,
  currentUserId,
  isReply = false,
  onReply,
  replyingToId,
  replyContent,
  onReplyContentChange,
  onSubmitReply,
  isSubmittingReply,
  onDelete,
  isDeleting,
  onEdit,
  isEditing,
}) => {
  const isReplying = replyingToId === comment.id;
  const isOwnComment = currentUserId === comment.userId;
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(comment.content);

  const renderContent = (text: string) => {
    return text.replace(/@\[([^\]]+)\]\(([\w-]+)\)/g, (_match, username: string) => {
      return `@${username}`;
    });
  };

  const handleStartEdit = () => {
    setEditContent(comment.content);
    setEditing(true);
  };

  const handleSaveEdit = () => {
    if (!editContent.trim()) return;
    onEdit(comment.id, editContent.trim());
  };

  const handleCancelEdit = () => {
    setEditing(false);
    setEditContent(comment.content);
  };

  return (
    <div className={`comment-item ${isReply ? 'comment-item--reply' : ''}`}>
      {!isReply && comment.replies && comment.replies.length > 0 && (
        <div className="comment-item__thread-line" />
      )}
      <div className="comment-item__content">
        <div className="comment-item__header">
          <Avatar
            size={isReply ? 24 : 28}
            style={{ backgroundColor: '#0891b2', fontSize: isReply ? 11 : 12, flexShrink: 0 }}
          >
            {comment.user.username.charAt(0).toUpperCase()}
          </Avatar>
          <div className="comment-item__body">
            <div className="comment-item__meta">
              <Text strong style={{ fontSize: 13 }}>{comment.user.username}</Text>
              {isOwnComment && (
                <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>(我)</Text>
              )}
              <Tooltip title={dayjs(comment.createdAt).format('YYYY-MM-DD HH:mm:ss')}>
                <Text type="secondary" style={{ fontSize: 11, marginLeft: 8 }}>
                  {dayjs(comment.createdAt).fromNow()}
                </Text>
              </Tooltip>
            </div>

            {/* 评论内容 - 编辑模式 */}
            {editing ? (
              <div className="comment-item__edit-area" style={{ marginTop: 4 }}>
                <TextArea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  autoSize={{ minRows: 2, maxRows: 6 }}
                  style={{ fontSize: 13, marginBottom: 4 }}
                  autoFocus
                />
                <Space size={4}>
                  <Button
                    type="primary"
                    size="small"
                    icon={<CheckOutlined />}
                    onClick={handleSaveEdit}
                    loading={isEditing}
                    disabled={!editContent.trim() || editContent.trim() === comment.content}
                  >
                    保存
                  </Button>
                  <Button
                    size="small"
                    icon={<CancelOutlined />}
                    onClick={handleCancelEdit}
                  >
                    取消
                  </Button>
                </Space>
              </div>
            ) : (
              <>
                <div className="comment-item__text">
                  <Text style={{ fontSize: 13, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {renderContent(comment.content)}
                  </Text>
                </div>
                <Space size={0} style={{ marginTop: 2 }}>
                  <Button
                    type="text"
                    size="small"
                    icon={<RollbackOutlined />}
                    onClick={() => onReply(comment)}
                    className="comment-item__reply-btn"
                    style={{ fontSize: 12, color: '#8c8c8c', padding: '0 4px', height: 22 }}
                  >
                    回复
                  </Button>
                  {isOwnComment && (
                    <>
                      <Button
                        type="text"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={handleStartEdit}
                        className="comment-item__reply-btn"
                        style={{ fontSize: 12, color: '#8c8c8c', padding: '0 4px', height: 22 }}
                      >
                        编辑
                      </Button>
                      <Popconfirm
                        title="确认删除此评论？"
                        description="删除后将无法恢复"
                        onConfirm={() => onDelete(comment.id)}
                        okText="删除"
                        cancelText="取消"
                        okButtonProps={{ danger: true }}
                      >
                        <Button
                          type="text"
                          size="small"
                          icon={<DeleteOutlined />}
                          loading={isDeleting}
                          className="comment-item__reply-btn"
                          style={{ fontSize: 12, color: '#ff4d4f', padding: '0 4px', height: 22 }}
                        >
                          删除
                        </Button>
                      </Popconfirm>
                    </>
                  )}
                </Space>
              </>
            )}
          </div>
        </div>

        {isReplying && (
          <div className="comment-item__reply-input">
            <Input
              size="small"
              placeholder={`回复 ${comment.user.username}...`}
              value={replyContent}
              onChange={(e) => onReplyContentChange(e.target.value)}
              onPressEnter={() => {
                if (replyContent.trim()) onSubmitReply(comment.id);
              }}
              style={{ flex: 1, fontSize: 13 }}
              autoFocus
            />
            <Button
              type="primary"
              size="small"
              icon={<SendOutlined />}
              onClick={() => onSubmitReply(comment.id)}
              loading={isSubmittingReply}
              disabled={!replyContent.trim()}
              style={{ minWidth: 32 }}
            />
          </div>
        )}
      </div>

      {!isReply && comment.replies && comment.replies.length > 0 && (
        <div className="comment-item__replies">
          {comment.replies.map((reply) => (
            <DefectCommentItemComponent
              key={reply.id}
              comment={reply}
              defectId={_defectId}
              currentUserId={currentUserId}
              isReply
              onReply={onReply}
              replyingToId={replyingToId}
              replyContent={replyContent}
              onReplyContentChange={onReplyContentChange}
              onSubmitReply={onSubmitReply}
              isSubmittingReply={isSubmittingReply}
              onDelete={onDelete}
              isDeleting={isDeleting}
              onEdit={onEdit}
              isEditing={isEditing}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// ============ 评论Tab ============

const DefectCommentTab: FC<{
  defectId: string;
  currentUserId?: string;
}> = ({ defectId, currentUserId }) => {
  const queryClient = useQueryClient();
  const [newComment, setNewComment] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);

  const { data: comments = [] } = useQuery({
    queryKey: ['defect-comments', defectId],
    queryFn: () => defectService.getComments(defectId),
    enabled: !!defectId,
  });

  const addCommentMutation = useMutation({
    mutationFn: (data: { content: string; parentId?: string }) =>
      defectService.addComment(defectId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['defect-comments', defectId] });
      queryClient.invalidateQueries({ queryKey: ['defect-detail', defectId] });
      toast.success('评论已发送');
    },
    onError: () => {
      toast.error('评论发送失败');
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) =>
      defectService.deleteComment(defectId, commentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['defect-comments', defectId] });
      queryClient.invalidateQueries({ queryKey: ['defect-detail', defectId] });
      toast.success('评论已删除');
      setDeletingCommentId(null);
    },
    onError: () => {
      toast.error('删除评论失败');
      setDeletingCommentId(null);
    },
  });

  const updateCommentMutation = useMutation({
    mutationFn: ({ commentId, content }: { commentId: string; content: string }) =>
      defectService.updateComment(defectId, commentId, { content }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['defect-comments', defectId] });
      queryClient.invalidateQueries({ queryKey: ['defect-detail', defectId] });
      toast.success('评论已更新');
      setEditingCommentId(null);
    },
    onError: () => {
      toast.error('更新评论失败');
      setEditingCommentId(null);
    },
  });

  const handleSubmitComment = useCallback(() => {
    if (!newComment.trim()) return;
    addCommentMutation.mutate({ content: newComment.trim() }, {
      onSuccess: () => {
        setNewComment('');
      },
    });
  }, [newComment, addCommentMutation]);

  const handleReply = useCallback((comment: DefectCommentItem) => {
    setReplyingToId(comment.id);
    setReplyContent(`@${comment.user.username} `);
  }, []);

  const handleSubmitReply = useCallback((parentId: string) => {
    if (!replyContent.trim()) return;
    addCommentMutation.mutate(
      { content: replyContent.trim(), parentId },
      {
        onSuccess: () => {
          setReplyingToId(null);
          setReplyContent('');
        },
      },
    );
  }, [replyContent, addCommentMutation]);

  const handleCancelReply = useCallback(() => {
    setReplyingToId(null);
    setReplyContent('');
  }, []);

  const handleDeleteComment = useCallback((commentId: string) => {
    setDeletingCommentId(commentId);
    deleteCommentMutation.mutate(commentId);
  }, [deleteCommentMutation]);

  const handleEditComment = useCallback((commentId: string, content: string) => {
    setEditingCommentId(commentId);
    updateCommentMutation.mutate({ commentId, content });
  }, [updateCommentMutation]);

  const commentCount = comments.length;

  return (
    <div className="comment-tab">
      <div className="comment-tab__input">
        <Input.TextArea
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          placeholder="添加评论... (支持 @提及用户)"
          autoSize={{ minRows: 2, maxRows: 4 }}
          style={{ fontSize: 13, resize: 'none' }}
        />
        <div className="comment-tab__input-actions">
          <Button
            type="primary"
            size="small"
            icon={<SendOutlined />}
            onClick={handleSubmitComment}
            loading={addCommentMutation.isPending && !replyingToId}
            disabled={!newComment.trim()}
          >
            发送
          </Button>
        </div>
      </div>

      <div className="comment-tab__list">
        {comments.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="暂无评论"
            style={{ marginTop: 32 }}
          />
        ) : (
          comments.map((comment) => (
            <DefectCommentItemComponent
              key={comment.id}
              comment={comment}
              defectId={defectId}
              currentUserId={currentUserId}
              onReply={handleReply}
              replyingToId={replyingToId}
              replyContent={replyContent}
              onReplyContentChange={setReplyContent}
              onSubmitReply={handleSubmitReply}
              isSubmittingReply={addCommentMutation.isPending && !!replyingToId}
              onDelete={handleDeleteComment}
              isDeleting={deleteCommentMutation.isPending && deletingCommentId === comment.id}
              onEdit={handleEditComment}
              isEditing={updateCommentMutation.isPending && editingCommentId === comment.id}
            />
          ))
        )}
      </div>

      {replyingToId && (
        <div className="comment-tab__reply-bar">
          <Space size={8}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              正在回复评论
            </Text>
            <Button
              type="link"
              size="small"
              onClick={handleCancelReply}
              style={{ fontSize: 12, padding: 0 }}
            >
              取消
            </Button>
          </Space>
        </div>
      )}

      {commentCount > 0 && (
        <div style={{ marginTop: 8, textAlign: 'center' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            共 {commentCount} 条评论
          </Text>
        </div>
      )}
    </div>
  );
};

// ============ 活动Tab ============

const DefectActivityTab: FC<{ defectId: string }> = ({ defectId }) => {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['defect-activity-log', defectId],
    queryFn: () => defectService.getActivityLog(defectId),
    enabled: !!defectId,
    staleTime: 30000,
  });

  if (isLoading) {
    return <Spin style={{ display: 'block', marginTop: 24 }} />;
  }

  if (logs.length === 0) {
    return (
      <Empty
        description="暂无活动记录"
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        style={{ marginTop: 24 }}
      />
    );
  }

  return (
    <div className="defect-activity-timeline">
      <Timeline
        items={logs.map((log: ActivityLogEntry) => ({
          icon: <HistoryOutlined style={{ fontSize: 14 }} />,
          content: (
            <div>
              <Text style={{ fontSize: 13 }}>
                <Text strong>{log.username}</Text>{' '}
                {ACTION_LABELS[log.action] || log.action}
                {log.field && (
                  <>
                    {' '}
                    <Text type="secondary">{log.field}</Text>
                  </>
                )}
              </Text>
              {log.oldValue && log.newValue && (
                <div style={{ marginTop: 2 }}>
                  <Tag color="default" style={{ fontSize: 11 }}>
                    {log.oldValue}
                  </Tag>
                  <Text type="secondary" style={{ margin: '0 4px', fontSize: 12 }}>
                    →
                  </Text>
                  <Tag color="blue" style={{ fontSize: 11 }}>
                    {log.newValue}
                  </Tag>
                </div>
              )}
              <div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {dayjs(log.createdAt).format('MM-DD HH:mm')}
                </Text>
              </div>
            </div>
          ),
        }))}
      />
    </div>
  );
};

// ============ 主组件 ============

const DefectDetailPanel: FC<DefectDetailPanelProps> = ({
  open,
  defect,
  projectId: _projectId,
  members,
  requirements,
  tasks,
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
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const _queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);

  // 获取缺陷详情（含评论）
  const { data: defectDetail } = useQuery({
    queryKey: ['defect-detail', defect?.id],
    queryFn: async () => {
      if (!defect?.id) return null;
      const res = await api.get<ApiResponse<DefectData>>(`/api/defects/${defect.id}`);
      return res.data?.data || null;
    },
    enabled: open && !!defect?.id,
  });

  const currentDefect = defectDetail || defect;

  useEffect(() => {
    if (!open || !currentDefect) return;
    form.setFieldsValue({
      title: currentDefect.title,
      description: currentDefect.description,
      severity: currentDefect.severity,
      status: currentDefect.status,
      priority: currentDefect.priority || 'medium',
      stepsToRepro: currentDefect.stepsToRepro,
      environment: currentDefect.environment,
      version: currentDefect.version,
      fixedVersion: currentDefect.fixedVersion,
      resolution: currentDefect.resolution,
      assignedToId: currentDefect.assignedToId,
      requirementId: currentDefect.requirementId,
      taskId: currentDefect.taskId,
      dueDate: currentDefect.dueDate ? dayjs(currentDefect.dueDate) : null,
    });
    setTitleValue(currentDefect.title);
    setActiveTab('info');
    setIsDirty(false);
    setIsEditingTitle(false);
  }, [open, currentDefect, form]);

  const handleValuesChange = useCallback(() => {
    setIsDirty(true);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!currentDefect) return;
    try {
      const values = await form.validateFields();
      const payload: Record<string, unknown> = {
        title: isEditingTitle ? titleValue : values.title,
        description: values.description || '',
        severity: values.severity,
        status: values.status,
        priority: values.priority,
        stepsToRepro: values.stepsToRepro || null,
        environment: values.environment || null,
        version: values.version || null,
        fixedVersion: values.fixedVersion || null,
        resolution: values.resolution || null,
        assignedToId: values.assignedToId || null,
        requirementId: values.requirementId || null,
        taskId: values.taskId || null,
        dueDate: values.dueDate ? dayjs(values.dueDate).format('YYYY-MM-DD') : null,
      };
      onUpdate(currentDefect.id, payload);
      setIsDirty(false);
      setIsEditingTitle(false);
    } catch {
      // 表单校验未通过时无需额外处理
    }
  }, [currentDefect, form, onUpdate, isEditingTitle, titleValue]);

  const handleDelete = useCallback(() => {
    if (!currentDefect) return;
    onDelete(currentDefect.id);
  }, [currentDefect, onDelete]);

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  // 快捷状态变更
  const handleQuickStatusChange = useCallback((status: string) => {
    if (!currentDefect) return;
    onUpdate(currentDefect.id, { status });
  }, [currentDefect, onUpdate]);

  // 快捷处理人变更
  const handleQuickAssigneeChange = useCallback((assignedToId: string) => {
    if (!currentDefect) return;
    onUpdate(currentDefect.id, { assignedToId: assignedToId || null });
  }, [currentDefect, onUpdate]);

  // 键盘快捷键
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

  if (!currentDefect) return null;

  const severityCfg = SEVERITY_OPTIONS.find((o) => o.value === currentDefect.severity);
  const statusCfg = STATUS_OPTIONS.find((o) => o.value === currentDefect.status);
  const priorityCfg = PRIORITY_OPTIONS.find((o) => o.value === (currentDefect.priority || 'medium'));
  const isOverdue = currentDefect.dueDate && dayjs(currentDefect.dueDate).isBefore(dayjs(), 'day') && !['closed', 'verified'].includes(currentDefect.status);

  const commentCount = defectDetail?.comments?.length || 0;

  const tabItems = [
    {
      key: 'info',
      label: <Space size={4}><FlagOutlined />信息</Space>,
      children: (
        <Form
          form={form}
          layout="vertical"
          onValuesChange={handleValuesChange}
          className="defect-info-form"
        >
          <Form.Item name="description" label="详细描述" className="defect-info-form--full">
            <TextArea rows={3} placeholder="详细描述该缺陷" />
          </Form.Item>
          <Form.Item name="severity" label="严重级别" initialValue="medium">
            <Select options={SEVERITY_OPTIONS} />
          </Form.Item>
          <Form.Item name="priority" label="优先级" initialValue="medium">
            <Select options={PRIORITY_OPTIONS} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select options={STATUS_OPTIONS} />
          </Form.Item>
          <Form.Item name="resolution" label="解决方式">
            <Select
              options={RESOLUTION_OPTIONS}
              placeholder="选择解决方式"
              allowClear
            />
          </Form.Item>
          <Form.Item name="stepsToRepro" label="复现步骤" className="defect-info-form--full">
            <TextArea rows={3} placeholder="描述如何复现该缺陷" />
          </Form.Item>
          <Form.Item name="environment" label="环境信息">
            <Input placeholder="例如：浏览器版本、操作系统等" />
          </Form.Item>
          <Form.Item name="version" label="发现版本">
            <Input placeholder="例如：v1.0.0" />
          </Form.Item>
          <Form.Item name="fixedVersion" label="修复版本">
            <Input placeholder="例如：v1.0.1" />
          </Form.Item>
          <Form.Item name="assignedToId" label="处理人">
            <Select
              showSearch
              placeholder="选择处理人"
              allowClear
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={members.map((m) => ({ value: m.id, label: m.username }))}
            />
          </Form.Item>
          <Form.Item name="requirementId" label="关联需求">
            <Select
              showSearch
              placeholder="选择关联需求"
              allowClear
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={requirements.map((r) => ({ value: r.id, label: r.title }))}
            />
          </Form.Item>
          <Form.Item name="taskId" label="关联任务">
            <Select
              showSearch
              placeholder="选择关联任务"
              allowClear
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={tasks.map((t) => ({ value: t.id, label: t.title }))}
            />
          </Form.Item>
          <Form.Item name="dueDate" label="截止日期">
            <Input type="date" style={{ width: '100%' }} />
          </Form.Item>
        </Form>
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
          <DefectCommentTab
            defectId={currentDefect.id}
            currentUserId={currentUser?.id}
          />
        </div>
      ),
    },
    {
      key: 'activity',
      label: <Space size={4}><HistoryOutlined />活动</Space>,
      children: <DefectActivityTab defectId={currentDefect.id} />,
    },
  ];

  return (
    <>
      {open && <div className="defect-panel-backdrop" onClick={handleClose} />}
      <div className={`defect-panel ${open ? 'defect-panel--open' : ''}`}>
        <div className="defect-panel__header">
          <div className="defect-panel__header-top">
            <div className="defect-panel__header-left">
              <Tag color={statusCfg?.color || '#8c8c8c'} style={{ margin: 0, fontSize: 12 }}>
                {statusCfg?.label || currentDefect.status}
              </Tag>
              <Tag color={severityCfg?.color || '#8c8c8c'} style={{ margin: 0, fontSize: 11 }}>
                {severityCfg?.label || currentDefect.severity}
              </Tag>
              {priorityCfg && (
                <Tag color={priorityCfg.color} style={{ margin: 0, fontSize: 11 }}>
                  {priorityCfg.label}优先级
                </Tag>
              )}
              {isOverdue && (
                <Tag color="error" style={{ margin: 0, fontSize: 11 }}>
                  已逾期
                </Tag>
              )}
              {isDirty && (
                <Badge status="processing" style={{ marginLeft: 4 }} />
              )}
            </div>
            <Space size={4}>
              {onNavigatePrev && (
                <Tooltip title="上一个缺陷 (Alt+Up)">
                  <Button
                    type="text"
                    size="small"
                    icon={<LeftOutlined />}
                    onClick={onNavigatePrev}
                    disabled={!hasPrev}
                    className="defect-panel__nav-btn"
                  />
                </Tooltip>
              )}
              {onNavigateNext && (
                <Tooltip title="下一个缺陷 (Alt+Down)">
                  <Button
                    type="text"
                    size="small"
                    icon={<RightOutlined />}
                    onClick={onNavigateNext}
                    disabled={!hasNext}
                    className="defect-panel__nav-btn"
                  />
                </Tooltip>
              )}
              <Button
                type="text"
                size="small"
                icon={<CloseOutlined />}
                onClick={handleClose}
                className="defect-panel__close-btn"
              />
            </Space>
          </div>

          <div className="defect-panel__title-row">
            {isEditingTitle ? (
              <Input
                className="defect-panel__title-input"
                value={titleValue}
                onChange={(e) => setTitleValue(e.target.value)}
                onPressEnter={() => {
                  if (titleValue.trim()) {
                    onUpdate(currentDefect.id, { title: titleValue.trim() });
                    setIsEditingTitle(false);
                  }
                }}
                onBlur={() => setIsEditingTitle(false)}
                autoFocus
              />
            ) : (
              <Text className="defect-panel__title" strong>
                {currentDefect.title}
              </Text>
            )}
            {!isEditingTitle && (
              <Tooltip title="编辑标题">
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => {
                    setTitleValue(currentDefect.title);
                    setIsEditingTitle(true);
                  }}
                  style={{ color: '#8c8c8c', flexShrink: 0 }}
                />
              </Tooltip>
            )}
          </div>

          <div className="defect-panel__meta">
            <div className="defect-panel__meta-row">
              {currentDefect.assignedTo ? (
                <Space size={4}>
                  <Avatar size={22} style={{ backgroundColor: '#0891b2', fontSize: 11 }}>
                    {currentDefect.assignedTo.username.charAt(0).toUpperCase()}
                  </Avatar>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {currentDefect.assignedTo.username}
                  </Text>
                </Space>
              ) : (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <UserOutlined style={{ marginRight: 4 }} />未分配
                </Text>
              )}

              {currentDefect.dueDate && (
                <Text type={isOverdue ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
                  <CalendarOutlined style={{ marginRight: 4 }} />
                  截止 {dayjs(currentDefect.dueDate).format('YYYY-MM-DD')}
                </Text>
              )}

              {currentDefect.reportedBy && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <BugOutlined style={{ marginRight: 4 }} />
                  报告人: {currentDefect.reportedBy.username}
                </Text>
              )}
            </div>
          </div>

          {/* 快捷操作 */}
          <div className="defect-panel__quick-actions">
            <span className="defect-panel__quick-action-label">快捷操作:</span>
            <Select
              size="small"
              value={currentDefect.status}
              onChange={handleQuickStatusChange}
              style={{ width: 110 }}
              options={STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <Select
              size="small"
              value={currentDefect.assignedToId || undefined}
              onChange={handleQuickAssigneeChange}
              placeholder="处理人"
              style={{ width: 120 }}
              showSearch
              allowClear
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={members.map((m) => ({ value: m.id, label: m.username }))}
            />
          </div>
        </div>

        <Divider style={{ marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0 }} />

        <div className="defect-panel__body">
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={tabItems}
            size="small"
            tabBarStyle={{ marginBottom: 16, paddingLeft: 4, paddingRight: 4 }}
          />
        </div>

        <div className="defect-panel__footer">
          <Popconfirm
            title="确认删除此缺陷？"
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

export default DefectDetailPanel;
export type { DefectData, ProjectMember, RequirementOption, TaskOption };
