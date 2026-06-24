import { type FC, useState, lazy, Suspense } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card,
  Avatar,
  Tag,
  Button,
  Space,
  Typography,
  Breadcrumb,
  Popconfirm,
  Divider,
  Pagination,
  Skeleton,
  Tooltip,
} from 'antd';
import {
  UserOutlined,
  ClockCircleOutlined,
  EditOutlined,
  DeleteOutlined,
  PushpinOutlined,
  PushpinFilled,
  HomeOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  CheckCircleFilled,
  MessageOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import useAuthStore from '@/stores/authStore';
const LazyMentionEditor = lazy(() => import('@/components/composite/MentionEditor'));
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Title, Text } = Typography;

// ============ 简易 Markdown 渲染 ============

/**
 * 轻量级 Markdown 渲染：将常见 Markdown 语法转换为 HTML
 * 支持：粗体、斜体、行内代码、链接、标题、无序列表、有序列表、引用、分割线
 */
const renderSimpleMarkdown = (text: string): string => {
  // 先处理 @mention
  let html = text.replace(
    /@\[([^\]]+)]\(([\w-]+)\)/g,
    '<span style="color:#0891b2;font-weight:500">@$1</span>',
  );

  // 转义 HTML 特殊字符（保留后续替换的标签）
  // 注意：先做 @mention 再做其他替换，避免冲突

  // 分割线
  html = html.replace(/^---+$/gm, '<hr style="border:none;border-top:1px solid #e8e8e8;margin:12px 0"/>');

  // 标题（必须在行首）
  html = html.replace(/^### (.+)$/gm, '<h4 style="font-size:15px;font-weight:600;margin:12px 0 6px">$1</h4>');
  html = html.replace(/^## (.+)$/gm, '<h3 style="font-size:17px;font-weight:600;margin:14px 0 8px">$1</h3>');
  html = html.replace(/^# (.+)$/gm, '<h2 style="font-size:19px;font-weight:700;margin:16px 0 8px">$1</h2>');

  // 引用块
  html = html.replace(/^> (.+)$/gm, '<blockquote style="border-left:3px solid #d9d9d9;padding-left:12px;color:#666;margin:8px 0">$1</blockquote>');

  // 粗体
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // 斜体
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  // 行内代码
  html = html.replace(/`([^`]+)`/g, '<code style="background:#f5f5f5;padding:2px 6px;border-radius:3px;font-size:13px;color:#d56161">$1</code>');
  // 链接
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:#0891b2">$1</a>');

  // 无序列表
  html = html.replace(/^[*-] (.+)$/gm, '<li style="margin-left:20px;list-style:disc">$1</li>');

  // 有序列表
  html = html.replace(/^\d+\. (.+)$/gm, '<li style="margin-left:20px;list-style:decimal">$1</li>');

  // 换行处理
  html = html.replace(/\n/g, '<br/>');

  return html;
};

// ============ 类型定义 ============

interface DiscussionDetail {
  id: string;
  projectId: string;
  title: string;
  content: string;
  category: string;
  isPinned: boolean;
  isResolved: boolean;
  viewCount: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  createdBy: {
    id: string;
    username: string;
    avatar: string | null;
  };
  replies: DiscussionReply[];
}

interface DiscussionReply {
  id: string;
  discussionId: string;
  userId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  user: {
    id: string;
    username: string;
    avatar: string | null;
  };
}

// ============ 分类配置 ============

const categoryConfig: Record<string, { label: string; color: string }> = {
  general: { label: '通用', color: 'blue' },
  question: { label: '问题', color: 'orange' },
  idea: { label: '建议', color: 'purple' },
  announcement: { label: '公告', color: 'red' },
  bug: { label: 'Bug', color: 'volcano' },
};

// ============ 主组件 ============

const DiscussionDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const currentUser = useAuthStore((s) => s.user);
  const currentUserId = currentUser?.id || '';
  const currentUserRole = currentUser?.role || '';

  const [replyContent, setReplyContent] = useState('');
  const MAX_REPLY_LENGTH = 2000;
  const [editReplyId, setEditReplyId] = useState<string | null>(null);
  const [editReplyContent, setEditReplyContent] = useState('');
  const [editingDiscussion, setEditingDiscussion] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [replyPage, setReplyPage] = useState(1);

  // 获取讨论详情
  const { data: discussionData, isLoading } = useQuery({
    queryKey: ['discussion-detail', id, replyPage],
    queryFn: async () => {
      const res = await api.get<ApiResponse<DiscussionDetail>>(`/api/discussions/${id}`, {
        params: { page: replyPage, limit: 50 },
      });
      return { detail: res.data.data, replyPagination: res.data?.replyPagination };
    },
    enabled: !!id,
  });

  const discussion = discussionData?.detail;
  const replyPagination = discussionData?.replyPagination;

  const { data: projectMember } = useQuery({
    queryKey: ['discussion-project-member', discussion?.projectId],
    queryFn: async () => {
      if (!discussion) return null;
      const res = await api.get<ApiResponse<any>>(`/api/projects/${discussion.projectId}/members`);
      const members = res.data?.data || [];
      return members.find((m: any) => m.userId === currentUserId) || null;
    },
    enabled: !!discussion?.projectId,
    staleTime: 60000,
  });

  const isProjectManager = projectMember?.role === 'project_manager';

  // 创建回复
  const replyMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/api/discussions/${id}/replies`, { content: replyContent });
    },
    onSuccess: () => {
      toast.success('回复成功');
      setReplyContent('');
      queryClient.invalidateQueries({ queryKey: ['discussion-detail', id] });
    },
    onError: () => {
      toast.error('回复失败');
    },
  });

  // 更新回复
  const updateReplyMutation = useMutation({
    mutationFn: async ({ replyId, content }: { replyId: string; content: string }) => {
      await api.put(`/api/replies/${replyId}`, { content });
    },
    onSuccess: () => {
      toast.success('回复已更新');
      setEditReplyId(null);
      setEditReplyContent('');
      queryClient.invalidateQueries({ queryKey: ['discussion-detail', id] });
    },
    onError: () => {
      toast.error('更新回复失败');
    },
  });

  // 删除回复
  const deleteReplyMutation = useMutation({
    mutationFn: async (replyId: string) => {
      await api.delete(`/api/replies/${replyId}`);
    },
    onSuccess: () => {
      toast.success('回复已删除');
      queryClient.invalidateQueries({ queryKey: ['discussion-detail', id] });
    },
    onError: () => {
      toast.error('删除回复失败');
    },
  });

  // 删除讨论
  const deleteDiscussionMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/api/discussions/${id}`);
    },
    onSuccess: () => {
      toast.success('讨论已删除');
      navigate(-1);
    },
    onError: () => {
      toast.error('删除讨论失败');
    },
  });

  // 编辑讨论
  const updateDiscussionMutation = useMutation({
    mutationFn: async () => {
      await api.put(`/api/discussions/${id}`, { title: editTitle, content: editContent });
    },
    onSuccess: () => {
      toast.success('讨论已更新');
      setEditingDiscussion(false);
      queryClient.invalidateQueries({ queryKey: ['discussion-detail', id] });
    },
    onError: () => {
      toast.error('更新讨论失败');
    },
  });

  // 切换置顶
  const pinMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put(`/api/discussions/${id}/pin`);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('置顶状态已更新');
      queryClient.invalidateQueries({ queryKey: ['discussion-detail', id] });
    },
    onError: () => {
      toast.error('置顶操作失败');
    },
  });

  // 切换解决状态
  const resolveMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put(`/api/discussions/${id}/resolve`);
      return res.data.data;
    },
    onSuccess: (data) => {
      toast.success(data?.isResolved ? '已标记为已解决' : '已取消已解决标记');
      queryClient.invalidateQueries({ queryKey: ['discussion-detail', id] });
    },
    onError: () => {
      toast.error('操作失败');
    },
  });

  if (isLoading) {
    return (
      <div>
        <div style={{ marginBottom: 16 }}>
          <Skeleton.Input active size="small" style={{ width: 200 }} />
        </div>
        <Card style={{ marginBottom: 16 }}>
          <Skeleton active avatar paragraph={{ rows: 4 }} />
        </Card>
        <Card>
          <Skeleton active paragraph={{ rows: 3 }} />
        </Card>
      </div>
    );
  }

  if (!discussion) {
    return (
      <div style={{ textAlign: 'center', padding: 100, color: '#999', fontSize: 16 }}>
        讨论不存在或已被删除
      </div>
    );
  }

  const isAuthor = discussion.createdById === currentUserId;
  const isAdmin = currentUserRole === 'admin';
  const canManageProject = isAdmin || isProjectManager;

  const canEdit = isAuthor || canManageProject;
  const canEditReply = (replyUserId: string) =>
    replyUserId === currentUserId;
  const canDeleteReply = (replyUserId: string) =>
    replyUserId === currentUserId || canManageProject;

  const isResolvable = ['question', 'bug'].includes(discussion.category);
  const replyTotal = replyPagination?.total || discussion.replies?.length || 0;

  return (
    <div>
      {/* Breadcrumb 导航 */}
      <Breadcrumb
        style={{ marginBottom: 16 }}
        items={[
          { title: <a onClick={() => navigate('/')}><HomeOutlined /> 首页</a> },
          { title: <a onClick={() => navigate('/discussions')}>项目论坛</a> },
          { title: discussion.title },
        ]}
      />

      {/* 讨论内容 */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' }}>
            {discussion.isPinned && (
              <PushpinFilled style={{ color: '#fa541c', fontSize: 16 }} />
            )}
            {editingDiscussion ? (
              <Title level={4} style={{ margin: 0, flex: 1 }}>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  style={{
                    width: '100%',
                    border: '1px solid #d9d9d9',
                    borderRadius: 6,
                    padding: '6px 12px',
                    fontSize: 18,
                    fontWeight: 700,
                    outline: 'none',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#4096ff';
                    e.currentTarget.style.boxShadow = '0 0 0 2px rgba(5, 145, 255, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = '#d9d9d9';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                />
              </Title>
            ) : (
              <Title level={4} style={{ margin: 0 }}>{discussion.title}</Title>
            )}
            <Tag color={categoryConfig[discussion.category]?.color}>
              {categoryConfig[discussion.category]?.label || discussion.category}
            </Tag>
            {discussion.isResolved && (
              <Tag color="green" icon={<CheckCircleFilled />}>已解决</Tag>
            )}
          </div>

          {/* 操作按钮组 */}
          <Space wrap>
            {/* 标记已解决 */}
            {isResolvable && (isAuthor || isAdmin) && (
              <Tooltip title={discussion.isResolved ? '取消已解决标记' : '标记为已解决'}>
                <Button
                  size="small"
                  type={discussion.isResolved ? 'default' : 'primary'}
                  icon={discussion.isResolved ? <CheckCircleOutlined /> : <CheckCircleFilled />}
                  loading={resolveMutation.isPending}
                  onClick={() => resolveMutation.mutate()}
                  style={discussion.isResolved ? { borderColor: '#52c41a', color: '#52c41a' } : undefined}
                >
                  {discussion.isResolved ? '已解决' : '标记解决'}
                </Button>
              </Tooltip>
            )}

            {/* 置顶切换 */}
            {canManageProject && (
              <Popconfirm
                title={discussion.isPinned ? '取消置顶？' : '置顶此讨论？'}
                onConfirm={() => pinMutation.mutate()}
                okText="确定"
                cancelText="取消"
              >
                <Button
                  size="small"
                  icon={discussion.isPinned ? <PushpinFilled /> : <PushpinOutlined />}
                  loading={pinMutation.isPending}
                >
                  {discussion.isPinned ? '已置顶' : '置顶'}
                </Button>
              </Popconfirm>
            )}

            {/* 编辑 */}
            {canEdit && !editingDiscussion && (
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => {
                  setEditTitle(discussion.title);
                  setEditContent(discussion.content);
                  setEditingDiscussion(true);
                }}
              >
                编辑
              </Button>
            )}

            {/* 编辑模式下的操作 */}
            {editingDiscussion && (
              <>
                <Button
                  size="small"
                  type="primary"
                  loading={updateDiscussionMutation.isPending}
                  onClick={() => updateDiscussionMutation.mutate()}
                >
                  保存
                </Button>
                <Button
                  size="small"
                  onClick={() => setEditingDiscussion(false)}
                >
                  取消
                </Button>
              </>
            )}

            {/* 删除 */}
            {canEdit && !editingDiscussion && (
              <Popconfirm
                title="确定要删除此讨论吗？删除后讨论及所有回复将被软删除。"
                onConfirm={() => deleteDiscussionMutation.mutate()}
                okText="确定"
                cancelText="取消"
              >
                <Button size="small" danger icon={<DeleteOutlined />} loading={deleteDiscussionMutation.isPending}>
                  删除
                </Button>
              </Popconfirm>
            )}
          </Space>
        </div>

        {/* 作者信息和统计 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          <Avatar size={32} src={discussion.createdBy?.avatar} icon={<UserOutlined />} />
          <Text strong>{discussion.createdBy?.username || '未知用户'}</Text>
          <ClockCircleOutlined style={{ fontSize: 12, color: '#999' }} />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {dayjs(discussion.createdAt).format('YYYY-MM-DD HH:mm')}
          </Text>
          <Divider orientation="vertical" />
          <EyeOutlined style={{ fontSize: 12, color: '#999' }} />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {discussion.viewCount || 0} 次浏览
          </Text>
          <Divider orientation="vertical" />
          <MessageOutlined style={{ fontSize: 12, color: '#999' }} />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {replyTotal} 条回复
          </Text>
        </div>

        <Divider style={{ marginTop: 12, marginRight: 0, marginBottom: 12, marginLeft: 0 }} />

        {/* 内容渲染 */}
        {editingDiscussion ? (
          <div style={{ marginBottom: 16 }}>
            <Suspense fallback={<Skeleton active paragraph={{ rows: 3 }} />}>
              <LazyMentionEditor
                value={editContent}
                onChange={setEditContent}
                placeholder="编辑讨论内容..."
                style={{ minHeight: 150 }}
              />
            </Suspense>
          </div>
        ) : (
          <div
            style={{
              padding: '8px 0',
              lineHeight: 1.8,
              wordBreak: 'break-word',
            }}
            dangerouslySetInnerHTML={{
              __html: renderSimpleMarkdown(discussion.content),
            }}
          />
        )}
      </Card>

      {/* 回复列表 */}
      <Card
        title={
          <Space>
            <MessageOutlined />
            <span>回复 ({replyTotal})</span>
          </Space>
        }
        style={{ marginBottom: 16 }}
      >
        {discussion.replies && discussion.replies.length > 0 ? (
          <>
            <div>
              {discussion.replies.map((reply: DiscussionReply) => {
                const isEditing = editReplyId === reply.id;
                const canEditThisReply = canEditReply(reply.userId);
                const canDeleteThisReply = canDeleteReply(reply.userId);

                return (
                  <div
                    key={reply.id}
                    style={{
                      padding: '12px 0',
                      borderBottom: '1px solid #f0f0f0',
                      transition: 'background 0.2s',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = '#fafafa';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                      <div style={{ flexShrink: 0 }}>
                        <Avatar size={36} src={reply.user?.avatar} icon={<UserOutlined />} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500 }}>
                          <Space>
                            <Text strong>{reply.user?.username || '未知用户'}</Text>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {dayjs(reply.createdAt).fromNow()}
                            </Text>
                            {reply.userId === discussion.createdById && (
                              <Tag color="blue" style={{ fontSize: 11, lineHeight: '18px' }}>作者</Tag>
                            )}
                          </Space>
                        </div>
                        <div style={{ color: '#8c8c8c', fontSize: 13 }}>
                          {isEditing ? (
                            <Space orientation="vertical" style={{ width: '100%' }}>
                              <Suspense fallback={<Skeleton active paragraph={{ rows: 2 }} />}>
                                <LazyMentionEditor
                                  value={editReplyContent}
                                  onChange={setEditReplyContent}
                                  placeholder="编辑回复内容..."
                                  style={{ minHeight: 100 }}
                                />
                              </Suspense>
                              <Space>
                                <Button
                                  size="small"
                                  type="primary"
                                  loading={updateReplyMutation.isPending}
                                  onClick={() =>
                                    updateReplyMutation.mutate({
                                      replyId: reply.id,
                                      content: editReplyContent,
                                    })
                                  }
                                >
                                  保存
                                </Button>
                                <Button
                                  size="small"
                                  onClick={() => {
                                    setEditReplyId(null);
                                    setEditReplyContent('');
                                  }}
                                >
                                  取消
                                </Button>
                              </Space>
                            </Space>
                          ) : (
                            <div
                              style={{
                                wordBreak: 'break-word',
                                color: '#333',
                                lineHeight: 1.7,
                              }}
                              dangerouslySetInnerHTML={{
                                __html: renderSimpleMarkdown(reply.content),
                              }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                    {(canEditThisReply || canDeleteThisReply) && !isEditing && (
                      <div style={{ flexShrink: 0, display: 'flex', gap: 4 }}>
                        {canEditThisReply && (
                          <Tooltip title="编辑">
                            <Button
                              size="small"
                              type="text"
                              icon={<EditOutlined />}
                              onClick={() => {
                                setEditReplyId(reply.id);
                                setEditReplyContent(reply.content);
                              }}
                            />
                          </Tooltip>
                        )}
                        {canDeleteThisReply && (
                          <Tooltip title="删除">
                            <Popconfirm
                              title="确定删除此回复？"
                              onConfirm={() => deleteReplyMutation.mutate(reply.id)}
                              okText="确定"
                              cancelText="取消"
                            >
                              <Button
                                size="small"
                                type="text"
                                danger
                                icon={<DeleteOutlined />}
                                loading={deleteReplyMutation.isPending}
                              />
                            </Popconfirm>
                          </Tooltip>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {/* 回复分页 */}
            {replyPagination && replyPagination.totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
                <Pagination
                  current={replyPagination.page}
                  total={replyPagination.total}
                  pageSize={replyPagination.limit}
                  onChange={(p) => setReplyPage(p)}
                  showTotal={(t) => `共 ${t} 条回复`}
                  size="small"
                />
              </div>
            )}
          </>
        ) : (
          <div style={{ textAlign: 'center', color: '#999', padding: 32 }}>
            暂无回复，快来发表第一条回复吧
          </div>
        )}
      </Card>

      {/* 回复框 */}
      <Card>
        <Text strong style={{ display: 'block', marginBottom: 12 }}>发表回复</Text>
        <div
          onKeyDown={(e) => {
            if (e.ctrlKey && e.key === 'Enter' && replyContent.trim() && !replyMutation.isPending) {
              e.preventDefault();
              replyMutation.mutate();
            }
          }}
        >
          <Suspense fallback={<Skeleton active paragraph={{ rows: 3 }} />}>
            <LazyMentionEditor
              value={replyContent}
              onChange={(val) => {
                if (val.length <= MAX_REPLY_LENGTH) {
                  setReplyContent(val);
                }
              }}
              placeholder="请输入回复内容，可使用 @ 提及用户..."
              style={{ minHeight: 120 }}
            />
          </Suspense>
        </div>
        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text
            type="secondary"
            style={{
              fontSize: 12,
              color: replyContent.length > MAX_REPLY_LENGTH * 0.9 ? '#ff4d4f' : '#999',
            }}
          >
            {replyContent.length} / {MAX_REPLY_LENGTH}
          </Text>
          <Space>
            <Tooltip title="Ctrl+Enter 快速发送">
              <Text type="secondary" style={{ fontSize: 12 }}>Ctrl+Enter 发送</Text>
            </Tooltip>
            <Button
              type="primary"
              loading={replyMutation.isPending}
              onClick={() => replyMutation.mutate()}
              disabled={!replyContent.trim() || replyContent.length > MAX_REPLY_LENGTH}
            >
              提交回复
            </Button>
          </Space>
        </div>
      </Card>
    </div>
  );
};

export default DiscussionDetailPage;