import { type FC, useState, useCallback } from 'react';
import { Avatar, Button, Input, Space, Typography, Tooltip, Empty, Popconfirm } from 'antd';
import { SendOutlined, RollbackOutlined, DeleteOutlined, EditOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { taskService } from '@/services/tasks';
import { toast } from 'sonner';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Text } = Typography;
const { TextArea } = Input;

interface CommentUser {
  id: string;
  username: string;
  avatar: string | null;
}

interface CommentItem {
  id: string;
  taskId: string;
  userId: string;
  content: string;
  parentId: string | null;
  createdAt: string;
  user: CommentUser;
  replies?: CommentItem[];
}

interface CommentTabProps {
  taskId: string;
  comments: CommentItem[];
  currentUserId?: string;
  /** 评论分页信息 */
  commentsPagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  /** 加载更多评论的回调 */
  onLoadMore?: () => void;
}

const CommentItemComponent: FC<{
  comment: CommentItem;
  taskId: string;
  currentUserId?: string;
  isReply?: boolean;
  onReply: (comment: CommentItem) => void;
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
  taskId,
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
                    icon={<CloseOutlined />}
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
            <CommentItemComponent
              key={reply.id}
              comment={reply}
              taskId={taskId}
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

const CommentTab: FC<CommentTabProps> = ({ taskId, comments, currentUserId, commentsPagination, onLoadMore }) => {
  const queryClient = useQueryClient();
  const [newComment, setNewComment] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);

  const addCommentMutation = useMutation({
    mutationFn: (data: { content: string; parentId?: string }) =>
      taskService.addComment(taskId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-detail', taskId] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast.success('评论已发送');
    },
    onError: () => {
      toast.error('评论发送失败');
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) =>
      taskService.deleteComment(taskId, commentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-detail', taskId] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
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
      taskService.updateComment(taskId, commentId, { content }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-detail', taskId] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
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

  const handleReply = useCallback((comment: CommentItem) => {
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

  // 加载更多评论
  const handleLoadMore = useCallback(() => {
    onLoadMore?.();
  }, [onLoadMore]);

  const hasMoreComments = commentsPagination
    ? commentsPagination.page < commentsPagination.totalPages
    : false;

  const remainingCount = commentsPagination
    ? Math.max(0, commentsPagination.total - comments.length)
    : 0;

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
            <CommentItemComponent
              key={comment.id}
              comment={comment}
              taskId={taskId}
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

      {/* 加载更多 */}
      {hasMoreComments && (
        <div style={{ textAlign: 'center', padding: '12px 0' }}>
          <Button
            type="link"
            size="small"
            onClick={handleLoadMore}
            style={{ fontSize: 12 }}
          >
            加载更多评论 ({remainingCount} 条未加载)
          </Button>
        </div>
      )}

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
    </div>
  );
};

export default CommentTab;
export type { CommentItem, CommentUser };
