import React, { useState, useCallback, useEffect, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Tag, Button, Space, Typography, Badge, Spin, Pagination,
  Tabs, Input, Popconfirm, Tooltip, Segmented, Dropdown, Switch, Divider,
} from 'antd';
import {
  BellOutlined, CheckOutlined, InfoCircleOutlined,
  WarningOutlined, CheckCircleOutlined, CloseCircleOutlined,
  DeleteOutlined, SearchOutlined,
  EyeOutlined, EyeInvisibleOutlined, ClearOutlined,
  SettingOutlined, MailOutlined, NotificationOutlined,
  StopOutlined, ClockCircleOutlined, DownOutlined, UpOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import { notificationService, type NotificationGroup, type NotificationSummaryItem } from '@/services/notifications';
import { extractDataWithDefault, extractPagination } from '@/utils/apiHelpers';
import { toast } from 'sonner';
import api from '@/services/api';
import EmptyState from '@/components/feedback/EmptyState';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Title, Text } = Typography;

interface NotificationItem {
  id: string;
  title: string;
  content: string;
  type: string;
  isRead: boolean;
  link: string | null;
  groupId: string | null;
  entityType: string | null;
  entityId: string | null;
  isMuted: boolean;
  mutedUntil: string | null;
  createdAt: string;
}

const TYPE_CONFIG: Record<string, { icon: React.ReactNode; label: string; color: string; bg: string }> = {
  info: { icon: <InfoCircleOutlined />, label: '信息', color: '#0891b2', bg: 'rgba(8, 145, 178, 0.08)' },
  warning: { icon: <WarningOutlined />, label: '警告', color: '#d97706', bg: 'rgba(217, 119, 6, 0.08)' },
  success: { icon: <CheckCircleOutlined />, label: '成功', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.08)' },
  error: { icon: <CloseCircleOutlined />, label: '错误', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.08)' },
};

const TYPE_TABS = [
  { key: 'all', label: '全部' },
  { key: 'info', label: '信息' },
  { key: 'warning', label: '警告' },
  { key: 'success', label: '成功' },
  { key: 'error', label: '错误' },
];

const MUTE_OPTIONS = [
  { key: '1h', label: '1 小时' },
  { key: '8h', label: '8 小时' },
  { key: '24h', label: '24 小时' },
  { key: 'forever', label: '永久' },
];

const NotificationCenterPage: FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [activeType, setActiveType] = useState('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [searchText, setSearchText] = useState('');
  const [activeTab, setActiveTab] = useState('notifications');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<'list' | 'grouped'>('grouped');
  const [groupedPage, setGroupedPage] = useState(1);
  const [allGroupedItems, setAllGroupedItems] = useState<NotificationGroup[]>([]);
  const GROUPED_PAGE_SIZE = 10;

  const { data, isLoading } = useQuery({
    queryKey: ['notifications-page', page, activeType, readFilter],
    queryFn: async () => {
      const params: Record<string, unknown> = { page, pageSize: 20 };
      if (activeType !== 'all') params.type = activeType;
      if (readFilter === 'unread') params.unreadOnly = true;
      const res = await notificationService.list(params);
      return res;
    },
    enabled: activeTab === 'notifications' && viewMode === 'list',
  });

  const { data: groupedData, isLoading: groupedLoading } = useQuery({
    queryKey: ['notifications-grouped-page', activeType, readFilter],
    queryFn: async () => {
      const res = await notificationService.grouped({
        ...(readFilter === 'unread' ? { unreadOnly: true } : {}),
      });
      return res;
    },
    enabled: activeTab === 'notifications' && viewMode === 'grouped',
  });

  // 分组视图累加数据
  useEffect(() => {
    if (groupedData && viewMode === 'grouped') {
      const newGroups = extractDataWithDefault(groupedData, []) as NotificationGroup[];
      if (groupedPage === 1) {
        setAllGroupedItems(newGroups);
      } else {
        setAllGroupedItems((prev) => {
          const existingIds = new Set(prev.map((g) => g.groupId));
          const uniqueNew = newGroups.filter((g) => !existingIds.has(g.groupId));
          return [...prev, ...uniqueNew];
        });
      }
    }
  }, [groupedData, viewMode, groupedPage]);

  const { data: summaryRes } = useQuery({
    queryKey: ['notification-summary'],
    queryFn: () => notificationService.summary(),
  });
  const summaryItems: NotificationSummaryItem[] = extractDataWithDefault(summaryRes, []);

  const { data: preferences, isLoading: prefLoading } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: async () => {
      const res = await api.get('/api/users/me/preferences');
      return res.data.data;
    },
    enabled: activeTab === 'preferences',
  });

  const updatePrefMutation = useMutation({
    mutationFn: async (newPrefs: Record<string, boolean>) => {
      const res = await api.put('/api/users/me/preferences', newPrefs);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
      toast.success('偏好设置已更新');
    },
    onError: () => toast.error('更新偏好设置失败'),
  });

  const handleTogglePref = useCallback((key: string, value: boolean) => {
    const current = preferences || {};
    updatePrefMutation.mutate({ ...current, [key]: value });
  }, [preferences, updatePrefMutation]);

  const notifications: NotificationItem[] = extractDataWithDefault(data, [] as NotificationItem[]);
  const _groups: NotificationGroup[] = extractDataWithDefault(groupedData, []);
  const pagination = data ? extractPagination(data) : { total: 0, page: 1, pageSize: 20 };
  const metaUnread = (data as any)?.data?.meta?.unreadCount ?? 0;

  const filteredNotifications = searchText.trim()
    ? notifications.filter((n) =>
        n.title.toLowerCase().includes(searchText.toLowerCase()) ||
        n.content.toLowerCase().includes(searchText.toLowerCase()),
      )
    : notifications;

  const filteredGroups = searchText.trim()
    ? allGroupedItems.filter((g) =>
        g.latest.title.toLowerCase().includes(searchText.toLowerCase()) ||
        g.items.some((item: any) => item.title.toLowerCase().includes(searchText.toLowerCase()) || item.content.toLowerCase().includes(searchText.toLowerCase())),
      )
    : allGroupedItems.slice(0, groupedPage * GROUPED_PAGE_SIZE);

  const hasMoreGroups = allGroupedItems.length > groupedPage * GROUPED_PAGE_SIZE;

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationService.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped-page'] });
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationService.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped-page'] });
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('已全部标记为已读');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => notificationService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped-page'] });
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('通知已删除');
    },
  });

  const deleteReadMutation = useMutation({
    mutationFn: () => notificationService.deleteRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped-page'] });
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('已清除所有已读通知');
    },
  });

  const deleteAllMutation = useMutation({
    mutationFn: () => notificationService.deleteAll(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped-page'] });
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('已清除所有通知');
    },
  });

  const muteMutation = useMutation({
    mutationFn: (params: { type?: string; groupId?: string; duration: '1h' | '8h' | '24h' | 'forever' }) =>
      notificationService.mute(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped-page'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('已静默该类通知');
    },
  });

  const unmuteMutation = useMutation({
    mutationFn: (params: { type?: string; groupId?: string }) =>
      notificationService.unmute(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped-page'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('已取消静默');
    },
  });

  const handleClick = useCallback((item: NotificationItem) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    if (item.link) {
      navigate(item.link);
    }
  }, [markReadMutation, navigate]);

  const handleTypeChange = useCallback((key: string) => {
    setActiveType(key);
    setPage(1);
    setGroupedPage(1);
  }, []);

  const handleReadFilterChange = useCallback((val: string | number) => {
    setReadFilter(val as 'all' | 'unread');
    setPage(1);
    setGroupedPage(1);
  }, []);

  const getTypeIcon = (type: string) => {
    const cfg = TYPE_CONFIG[type] || TYPE_CONFIG.info;
    return React.cloneElement(cfg.icon as React.ReactElement, {
      style: { color: cfg.color ?? '#0891b2', fontSize: 18 },
    });
  };

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const renderMuteMenu = (group: NotificationGroup) => ({
    items: MUTE_OPTIONS.map((opt) => ({
      key: opt.key,
      label: opt.label,
      onClick: () => muteMutation.mutate({ type: group.type, groupId: group.groupId, duration: opt.key as any }),
    })),
  });

  const renderSummary = () => {
    if (summaryItems.length === 0) return null;

    return (
      <Card
        style={{
          marginBottom: 16,
          borderRadius: 12,
          background: 'linear-gradient(135deg, #f0f5ff 0%, #e6f7ff 100%)',
          border: '1px solid #d6e4ff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <ClockCircleOutlined style={{ color: '#0891b2', fontSize: 16 }} />
          <Text strong style={{ fontSize: 15, color: '#0891b2' }}>今日摘要</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>最近 24 小时</Text>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {summaryItems.map((item) => {
            const cfg = TYPE_CONFIG[item.type] || TYPE_CONFIG.info;
            return (
              <div
                key={item.type}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 14px',
                  background: '#fff',
                  borderRadius: 8,
                  border: `1px solid ${cfg.color}20`,
                }}
              >
                <div style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: cfg.color,
                  flexShrink: 0,
                }} />
                <div>
                  <Text style={{ fontSize: 13, fontWeight: 500, display: 'block' }}>{cfg.label}</Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {item.count} 条{item.unread > 0 ? ` · ${item.unread} 未读` : ''}
                  </Text>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    );
  };

  const renderGroupedView = () => (
    <Spin spinning={groupedLoading}>
      {filteredGroups.length === 0 ? (
        <EmptyState preset="notification" title={searchText ? '没有匹配的通知' : '暂无通知'} description={searchText ? '没有找到匹配的通知' : '当前没有通知'} />
      ) : (
        <div>
          {filteredGroups.map((group) => {
            const cfg = TYPE_CONFIG[group.type] || TYPE_CONFIG.info;
            const isExpanded = expandedGroups.has(group.groupId);
            const isMuted = group.latest.isMuted;

            return (
              <div key={group.groupId} style={{ marginBottom: 8 }}>
                <div
                  style={{
                    cursor: 'pointer',
                    padding: '14px 16px',
                    background: isMuted ? '#fafafa' : cfg.bg,
                    borderLeft: isMuted ? '3px solid #d9d9d9' : `3px solid ${cfg.color ?? '#0891b2'}`,
                    borderRadius: 8,
                    transition: 'background 0.2s',
                  }}
                  onClick={() => toggleGroup(group.groupId)}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background = isMuted ? '#f5f5f5' : `${cfg.color}12`;
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background = isMuted ? '#fafafa' : cfg.bg;
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ flexShrink: 0, marginTop: 2 }}>
                      {getTypeIcon(group.type)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Text strong={group.unread > 0} style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {group.latest.title}
                        </Text>
                        {group.count > 1 && (
                          <Tag style={{ fontSize: 11, lineHeight: '18px', margin: 0, borderRadius: 10, background: `${cfg.color}15`, color: cfg.color, border: 'none' }}>
                            +{group.count - 1}
                          </Tag>
                        )}
                        {group.unread > 0 && (
                          <Tag color="blue" style={{ fontSize: 11, lineHeight: '16px', margin: 0 }}>新</Tag>
                        )}
                        <Tag style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0, border: `1px solid ${cfg.color}33`, color: cfg.color, background: `${cfg.color}0D` }}>
                          {cfg.label}
                        </Tag>
                        {isMuted && (
                          <Tooltip title="已静默 - 点击取消">
                            <StopOutlined
                              style={{ fontSize: 13, color: '#bfbfbf', cursor: 'pointer' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                unmuteMutation.mutate({ type: group.type, groupId: group.groupId });
                              }}
                            />
                          </Tooltip>
                        )}
                        {!isMuted && (
                          <Dropdown menu={renderMuteMenu(group)} trigger={['click']}>
                            <Tooltip title="静默">
                              <StopOutlined
                                style={{ fontSize: 13, color: '#bfbfbf', cursor: 'pointer' }}
                                onClick={(e) => e.stopPropagation()}
                              />
                            </Tooltip>
                          </Dropdown>
                        )}
                        <Tooltip title="删除">
                          <Button
                            type="text"
                            size="small"
                            icon={<DeleteOutlined style={{ fontSize: 12, color: '#bfbfbf' }} />}
                            onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(group.latest.id); }}
                            style={{ flexShrink: 0 }}
                          />
                        </Tooltip>
                        {isExpanded ? <UpOutlined style={{ fontSize: 10, color: '#bfbfbf' }} /> : <DownOutlined style={{ fontSize: 10, color: '#bfbfbf' }} />}
                      </div>
                      <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                        {group.latest.content}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {dayjs(group.latest.createdAt).fromNow()}
                      </Text>
                    </div>
                  </div>
                </div>

                {isExpanded && group.items.length > 1 && (
                  <div style={{ paddingLeft: 36, paddingTop: 4 }}>
                    {group.items.slice(1).map((item: any) => (
                      <div
                        key={item.id}
                        onClick={() => handleClick(item)}
                        style={{
                          cursor: 'pointer',
                          padding: '10px 14px',
                          background: item.isRead ? 'transparent' : `${cfg.color}05`,
                          borderLeft: item.isRead ? '2px solid transparent' : `2px solid ${cfg.color ?? '#0891b2'}66`,
                          borderRadius: 6,
                          marginBottom: 2,
                          transition: 'background 0.2s',
                        }}
                        onMouseEnter={(e) => {
                          (e.currentTarget as HTMLElement).style.background = item.isRead ? '#fafafa' : `${cfg.color}0A`;
                        }}
                        onMouseLeave={(e) => {
                          (e.currentTarget as HTMLElement).style.background = item.isRead ? 'transparent' : `${cfg.color}05`;
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Text style={{ fontWeight: item.isRead ? 400 : 500, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.title}
                          </Text>
                          {!item.isRead && (
                            <Tag color="blue" style={{ fontSize: 10, lineHeight: '14px', margin: 0, padding: '0 4px' }}>新</Tag>
                          )}
                          <Tooltip title="删除">
                            <DeleteOutlined
                              style={{ fontSize: 11, color: '#bfbfbf', cursor: 'pointer' }}
                              onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(item.id); }}
                            />
                          </Tooltip>
                        </div>
                        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
                          {item.content} · {dayjs(item.createdAt).fromNow()}
                        </Text>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {hasMoreGroups && (
            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <Button
                onClick={() => setGroupedPage((p) => p + 1)}
                loading={groupedLoading}
              >
                加载更多
              </Button>
            </div>
          )}
        </div>
      )}
    </Spin>
  );

  const NOTIFICATION_PREFS = [
    { key: 'taskAssigned', label: '任务指派', desc: '当有任务指派给你时通知' },
    { key: 'taskUpdated', label: '任务更新', desc: '当指派给你的任务状态变更时通知' },
    { key: 'commentAdded', label: '评论添加', desc: '当你参与的任务/需求有新评论时通知' },
    { key: 'requirementReviewed', label: '需求评审', desc: '当需求状态变更时通知' },
    { key: 'mention', label: '@提及', desc: '当有人在评论中@你时通知' },
    { key: 'reportGenerated', label: '报告生成', desc: '当项目报告生成完成时通知' },
  ];

  const EMAIL_PREFS = [
    { key: 'emailTaskAssigned', label: '任务指派邮件', desc: '任务指派时发送邮件通知' },
    { key: 'emailCommentAdded', label: '评论邮件', desc: '有新评论时发送邮件通知' },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Space>
          <Title level={3} style={{ margin: 0 }}>
            <BellOutlined /> 通知中心
          </Title>
          {metaUnread > 0 && (
            <Badge count={metaUnread} style={{ marginLeft: 4 }} />
          )}
        </Space>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'notifications',
            label: <Space><NotificationOutlined />通知列表</Space>,
            children: (
              <>
                {renderSummary()}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
                  <Space>
                    <Popconfirm
                      title="确认清除所有已读通知？"
                      onConfirm={() => deleteReadMutation.mutate()}
                      okText="确认"
                      cancelText="取消"
                    >
                      <Button icon={<ClearOutlined />} disabled={notifications.every((n) => n.isRead)}>
                        清除已读
                      </Button>
                    </Popconfirm>
                    <Button
                      icon={<CheckOutlined />}
                      onClick={() => markAllReadMutation.mutate()}
                      loading={markAllReadMutation.isPending}
                      disabled={notifications.every((n) => n.isRead)}
                    >
                      全部标为已读
                    </Button>
                    <Popconfirm
                      title="确认清除所有通知？此操作不可恢复"
                      onConfirm={() => deleteAllMutation.mutate()}
                      okText="确认"
                      cancelText="取消"
                    >
                      <Button icon={<DeleteOutlined />} danger disabled={notifications.length === 0}>
                        清除全部
                      </Button>
                    </Popconfirm>
                  </Space>
                  <Segmented
                    size="small"
                    value={viewMode}
                    onChange={(val) => setViewMode(val as 'list' | 'grouped')}
                    options={[
                      { value: 'grouped', label: <Space size={4}><NotificationOutlined style={{ fontSize: 12 }} />分组</Space> },
                      { value: 'list', label: <Space size={4}><EyeOutlined style={{ fontSize: 12 }} />列表</Space> },
                    ]}
                  />
                </div>

                <Card>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
                    <Tabs
                      activeKey={activeType}
                      onChange={handleTypeChange}
                      items={TYPE_TABS.map((tab) => ({
                        key: tab.key,
                        label: tab.key === 'all'
                          ? tab.label
                          : <Space size={4}>
                              {React.cloneElement(TYPE_CONFIG[tab.key]?.icon as React.ReactElement, {
                                style: { color: TYPE_CONFIG[tab.key]?.color ?? '#0891b2', fontSize: 14 },
                              })}
                              {tab.label}
                            </Space>,
                      }))}
                      size="small"
                      style={{ marginBottom: 0 }}
                    />
                    <Space>
                      <Segmented
                        size="small"
                        value={readFilter}
                        onChange={handleReadFilterChange}
                        options={[
                          { value: 'all', label: <Space size={4}><EyeOutlined />全部</Space> },
                          { value: 'unread', label: <Space size={4}><EyeInvisibleOutlined />未读</Space> },
                        ]}
                      />
                      <Input
                        prefix={<SearchOutlined style={{ color: '#8c8c8c' }} />}
                        placeholder="搜索通知..."
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        allowClear
                        style={{ width: 200 }}
                        size="small"
                      />
                    </Space>
                  </div>

                  {viewMode === 'grouped' ? (
                    renderGroupedView()
                  ) : (
                    <Spin spinning={isLoading}>
                      {filteredNotifications.length === 0 ? (
                        <EmptyState preset="notification" title={searchText ? '没有匹配的通知' : '暂无通知'} description={searchText ? '没有找到匹配的通知' : '当前没有通知'} />
                      ) : (
                        <div>
                          {filteredNotifications.map((item) => {
                            const cfg = TYPE_CONFIG[item.type] || TYPE_CONFIG.info;
                            return (
                              <div
                                key={item.id}
                                style={{
                                  cursor: 'pointer',
                                  padding: '12px 16px',
                                  background: item.isRead ? 'transparent' : cfg.bg,
                                  borderLeft: item.isRead ? '3px solid transparent' : `3px solid ${cfg.color ?? '#0891b2'}`,
                                  borderRadius: 8,
                                  marginBottom: 4,
                                  transition: 'background 0.2s',
                                }}
                                onClick={() => handleClick(item)}
                                onMouseEnter={(e) => {
                                  (e.currentTarget as HTMLElement).style.background = item.isRead ? '#fafafa' : `${cfg.color}12`;
                                }}
                                onMouseLeave={(e) => {
                                  (e.currentTarget as HTMLElement).style.background = item.isRead ? 'transparent' : cfg.bg;
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                                  <div style={{ flexShrink: 0, marginTop: 2 }}>
                                    {getTypeIcon(item.type)}
                                  </div>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                      <Text strong={!item.isRead} style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {item.title}
                                      </Text>
                                      {!item.isRead && (
                                        <Tag color="blue" style={{ fontSize: 11, lineHeight: '16px', margin: 0, flexShrink: 0 }}>新</Tag>
                                      )}
                                      <Tag style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0, border: `1px solid ${cfg.color}33`, color: cfg.color, background: `${cfg.color}0D`, flexShrink: 0 }}>
                                        {cfg.label}
                                      </Tag>
                                      {item.isMuted && (
                                        <Tooltip title="已静默">
                                          <StopOutlined style={{ fontSize: 12, color: '#bfbfbf', flexShrink: 0 }} />
                                        </Tooltip>
                                      )}
                                      {!item.isMuted && item.groupId && (
                                        <Dropdown menu={{
                                          items: MUTE_OPTIONS.map((opt) => ({
                                            key: opt.key,
                                            label: opt.label,
                                            onClick: () => muteMutation.mutate({ type: item.type, groupId: item.groupId!, duration: opt.key as any }),
                                          })),
                                        }} trigger={['click']}>
                                          <Tooltip title="静默">
                                            <StopOutlined
                                              style={{ fontSize: 12, color: '#bfbfbf', cursor: 'pointer', flexShrink: 0 }}
                                              onClick={(e) => e.stopPropagation()}
                                            />
                                          </Tooltip>
                                        </Dropdown>
                                      )}
                                      <Tooltip title="删除">
                                        <Button
                                          type="text"
                                          size="small"
                                          icon={<DeleteOutlined style={{ fontSize: 12, color: '#bfbfbf' }} />}
                                          onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(item.id); }}
                                          style={{ flexShrink: 0 }}
                                        />
                                      </Tooltip>
                                    </div>
                                    <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                                      {item.content}
                                    </Text>
                                    <Text type="secondary" style={{ fontSize: 12 }}>
                                      {dayjs(item.createdAt).fromNow()}
                                    </Text>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          <Pagination
                            current={pagination.page}
                            pageSize={pagination.pageSize}
                            total={pagination.total}
                            showSizeChanger={false}
                            showTotal={(total) => `共 ${total} 条通知`}
                            onChange={(p) => setPage(p)}
                            style={{ textAlign: 'center', marginTop: 16 }}
                          />
                        </div>
                      )}
                    </Spin>
                  )}
                </Card>
              </>
            ),
          },
          {
            key: 'preferences',
            label: <Space><SettingOutlined />偏好设置</Space>,
            children: (
              <Spin spinning={prefLoading}>
                <Card>
                  <div style={{ maxWidth: 640 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <NotificationOutlined style={{ color: '#0891b2', fontSize: 16 }} />
                      <Text strong style={{ fontSize: 15 }}>站内通知</Text>
                    </div>
                    <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 16 }}>
                      选择你希望接收的站内通知类型
                    </Text>
                    {NOTIFICATION_PREFS.map((pref) => (
                      <div
                        key={pref.key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px 0',
                          borderBottom: '1px solid #f5f5f5',
                        }}
                      >
                        <div>
                          <Text style={{ fontSize: 14, display: 'block' }}>{pref.label}</Text>
                          <Text type="secondary" style={{ fontSize: 12 }}>{pref.desc}</Text>
                        </div>
                        <Switch
                          checked={preferences?.[pref.key] !== false}
                          onChange={(val) => handleTogglePref(pref.key, val)}
                          loading={updatePrefMutation.isPending}
                        />
                      </div>
                    ))}

                    <Divider />

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <MailOutlined style={{ color: '#fa8c16', fontSize: 16 }} />
                      <Text strong style={{ fontSize: 15 }}>邮件通知</Text>
                    </div>
                    <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 16 }}>
                      选择你希望接收邮件通知的事件
                    </Text>
                    {EMAIL_PREFS.map((pref) => (
                      <div
                        key={pref.key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px 0',
                          borderBottom: '1px solid #f5f5f5',
                        }}
                      >
                        <div>
                          <Text style={{ fontSize: 14, display: 'block' }}>{pref.label}</Text>
                          <Text type="secondary" style={{ fontSize: 12 }}>{pref.desc}</Text>
                        </div>
                        <Switch
                          checked={preferences?.[pref.key] === true}
                          onChange={(val) => handleTogglePref(pref.key, val)}
                          loading={updatePrefMutation.isPending}
                        />
                        <Tag color="orange" style={{ marginLeft: 8, fontSize: 10, lineHeight: '16px', margin: 0 }}>
                          邮件
                        </Tag>
                      </div>
                    ))}
                  </div>
                </Card>
              </Spin>
            ),
          },
        ]}
      />
    </div>
  );
};

export default NotificationCenterPage;
