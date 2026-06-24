import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Badge, Popover, Typography, Space, Empty, Segmented, Tooltip, Dropdown, Tag } from 'antd';
import { toast } from 'sonner';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import {
  CheckOutlined, InfoCircleOutlined,
  WarningOutlined, CheckCircleOutlined, CloseCircleOutlined,
  DeleteOutlined, EyeOutlined, EyeInvisibleOutlined,
  StopOutlined, ClockCircleOutlined,
} from '@ant-design/icons';
import { notificationService, type NotificationGroup, type NotificationSummaryItem } from '@/services/notifications';
import { onNotification } from '@/services/socket';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Text } = Typography;

const UnreadBadge = React.memo(function UnreadBadge() {
  const { data: unreadRes } = useQuery({
    queryKey: ['unread-count'],
    queryFn: () => notificationService.unreadCount(),
    refetchInterval: 30000,
  });
  const count = extractDataWithDefault(unreadRes, 0);

  if (count === 0) return null;

  return (
    <Badge
      count={count}
      size="small"
      style={{
        position: 'absolute',
        top: 4,
        right: 4,
        boxShadow: '0 0 0 2px #fff',
      }}
    />
  );
});

const TYPE_CONFIG: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
  info: { icon: <InfoCircleOutlined />, color: '#0891b2', label: '信息' },
  warning: { icon: <WarningOutlined />, color: '#fa8c16', label: '警告' },
  success: { icon: <CheckCircleOutlined />, color: '#52c41a', label: '成功' },
  error: { icon: <CloseCircleOutlined />, color: '#ff4d4f', label: '错误' },
};

const MUTE_OPTIONS = [
  { key: '1h', label: '1 小时' },
  { key: '8h', label: '8 小时' },
  { key: '24h', label: '24 小时' },
  { key: 'forever', label: '永久' },
];

interface NotificationPanelProps {
  children: React.ReactNode;
}

export default function NotificationPanel({ children }: NotificationPanelProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const { data: unreadRes } = useQuery({
    queryKey: ['unread-count'],
    queryFn: () => notificationService.unreadCount(),
  });
  const unreadCount = extractDataWithDefault(unreadRes, 0);

  const { data: summaryRes } = useQuery({
    queryKey: ['notification-summary'],
    queryFn: () => notificationService.summary(),
    refetchInterval: 60000,
  });
  const summaryItems: NotificationSummaryItem[] = extractDataWithDefault(summaryRes, []);

  const { data: notifRes, refetch: refetchNotifs } = useQuery({
    queryKey: ['notifications-panel', readFilter],
    queryFn: () => notificationService.list({
      page: 1,
      pageSize: 15,
      ...(readFilter === 'unread' ? { unreadOnly: true } : {}),
    }),
    enabled: false,
  });

  const { data: groupedRes, refetch: refetchGrouped } = useQuery({
    queryKey: ['notifications-grouped', readFilter],
    queryFn: () => notificationService.grouped({
      ...(readFilter === 'unread' ? { unreadOnly: true } : {}),
    }),
    enabled: false,
  });

  const notifications = extractDataWithDefault(notifRes, [] as never[]);
  const groups: NotificationGroup[] = extractDataWithDefault(groupedRes, []);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationService.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-panel'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationService.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-panel'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('已全部标记为已读');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => notificationService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-panel'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
    },
  });

  const muteMutation = useMutation({
    mutationFn: (params: { type?: string; groupId?: string; duration: '1h' | '8h' | '24h' | 'forever' }) =>
      notificationService.mute(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('已静默该类通知');
    },
  });

  const unmuteMutation = useMutation({
    mutationFn: (params: { type?: string; groupId?: string }) =>
      notificationService.unmute(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-grouped'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
      toast.success('已取消静默');
    },
  });

  useEffect(() => {
    const unsubscribe = onNotification((notification) => {
      toast(notification.title, {
        description: notification.content,
        action: notification.link
          ? {
              label: '查看',
              onClick: () => navigate(notification.link!),
            }
          : undefined,
        duration: 5000,
      });

      queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notification-summary'] });
    });

    return () => {
      unsubscribe();
    };
  }, [navigate, queryClient]);

  const getTypeIcon = (type: string) => {
    const cfg = TYPE_CONFIG[type] || TYPE_CONFIG.info;
    return React.cloneElement(cfg.icon as React.ReactElement, {
      style: { color: cfg.color, fontSize: 14 },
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

  const renderSummary = () => {
    if (summaryItems.length === 0) return null;

    return (
      <div style={{
        padding: '8px 4px',
        marginBottom: 8,
        background: 'linear-gradient(135deg, #f0f5ff 0%, #e6f7ff 100%)',
        borderRadius: 8,
        border: '1px solid #d6e4ff',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
          <ClockCircleOutlined style={{ fontSize: 12, color: '#0891b2' }} />
          <Text style={{ fontSize: 12, fontWeight: 600, color: '#0891b2' }}>今日摘要</Text>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {summaryItems.map((item) => {
            const cfg = TYPE_CONFIG[item.type] || TYPE_CONFIG.info;
            return (
              <Tag
                key={item.type}
                style={{
                  fontSize: 11,
                  margin: 0,
                  border: `1px solid ${cfg.color}33`,
                  color: cfg.color,
                  background: `${cfg.color}0D`,
                  borderRadius: 4,
                }}
              >
                {cfg.label} {item.count}条{item.unread > 0 && ` (${item.unread}未读)`}
              </Tag>
            );
          })}
        </div>
      </div>
    );
  };

  const renderMuteMenu = (group: NotificationGroup) => ({
    items: MUTE_OPTIONS.map((opt) => ({
      key: opt.key,
      label: opt.label,
      onClick: () => muteMutation.mutate({ type: group.type, groupId: group.groupId, duration: opt.key as any }),
    })),
  });

  const notificationContent = (
    <div style={{ width: 380, maxHeight: 520, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexShrink: 0 }}>
        <Space>
          <Text strong>通知</Text>
          {unreadCount > 0 && <Badge count={unreadCount} size="small" />}
        </Space>
        <Space size={4}>
          <Button
            size="small"
            type="link"
            icon={<CheckOutlined />}
            onClick={() => markAllReadMutation.mutate()}
            disabled={unreadCount === 0}
            style={{ padding: '0 4px', fontSize: 12 }}
          >
            全部已读
          </Button>
          <Button
            size="small"
            type="link"
            onClick={() => navigate('/notifications')}
            style={{ padding: '0 4px', fontSize: 12 }}
          >
            查看全部
          </Button>
        </Space>
      </div>

      {renderSummary()}

      <div style={{ marginBottom: 8, flexShrink: 0 }}>
        <Segmented
          size="small"
          block
          value={readFilter}
          onChange={(val) => setReadFilter(val as 'all' | 'unread')}
          options={[
            { value: 'all', label: <Space size={2}><EyeOutlined style={{ fontSize: 11 }} />全部</Space> },
            { value: 'unread', label: <Space size={2}><EyeInvisibleOutlined style={{ fontSize: 11 }} />未读</Space> },
          ]}
        />
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {groups.length === 0 && notifications.length === 0 ? (
          <Empty description={readFilter === 'unread' ? '没有未读通知' : '暂无通知'} image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : groups.length > 0 ? (
          <div>
            {groups.map((group) => {
              const cfg = TYPE_CONFIG[group.type] || TYPE_CONFIG.info;
              const isExpanded = expandedGroups.has(group.groupId);
              const isMuted = group.latest.isMuted;

              return (
                <div key={group.groupId} style={{ marginBottom: 4 }}>
                  <div
                    style={{
                      cursor: 'pointer',
                      padding: '8px 4px',
                      background: isMuted ? '#f5f5f5' : `${cfg.color}08`,
                      borderRadius: 6,
                      borderLeft: isMuted ? '2px solid #d9d9d9' : `2px solid ${cfg.color}`,
                    }}
                    onClick={() => toggleGroup(group.groupId)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ flexShrink: 0, marginTop: 2 }}>
                        {getTypeIcon(group.type)}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Text style={{ fontWeight: group.unread > 0 ? 600 : 400, fontSize: 13, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {group.latest.title}
                          </Text>
                          {group.count > 1 && (
                            <Tag style={{ fontSize: 10, lineHeight: '16px', margin: 0, borderRadius: 8, background: `${cfg.color}15`, color: cfg.color, border: 'none' }}>
                              +{group.count - 1}
                            </Tag>
                          )}
                          {isMuted && (
                            <Tooltip title="已静默 - 点击取消">
                              <StopOutlined
                                style={{ fontSize: 11, color: '#bfbfbf', cursor: 'pointer' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  unmuteMutation.mutate({ type: group.type, groupId: group.groupId });
                                }}
                              />
                            </Tooltip>
                          )}
                          {!isMuted && (
                            <Dropdown menu={renderMuteMenu(group)} trigger={['click']}>
                              <StopOutlined
                                style={{ fontSize: 11, color: '#bfbfbf', cursor: 'pointer', flexShrink: 0 }}
                                onClick={(e) => e.stopPropagation()}
                              />
                            </Dropdown>
                          )}
                          <Tooltip title="删除">
                            <DeleteOutlined
                              style={{ fontSize: 11, color: '#bfbfbf', flexShrink: 0, cursor: 'pointer' }}
                              onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(group.latest.id); }}
                            />
                          </Tooltip>
                        </div>
                        <Text type="secondary" style={{ fontSize: 12, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {group.latest.content}
                        </Text>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {dayjs(group.latest.createdAt).fromNow()}
                        </Text>
                      </div>
                    </div>
                  </div>

                  {isExpanded && group.items.length > 1 && (
                    <div style={{ paddingLeft: 24, paddingTop: 2 }}>
                      {group.items.slice(1).map((item: any) => (
                        <div
                          key={item.id}
                          onClick={() => {
                            if (!item.isRead) markReadMutation.mutate(item.id);
                            if (item.link) navigate(item.link);
                          }}
                          style={{
                            cursor: 'pointer',
                            padding: '6px 4px',
                            background: item.isRead ? 'transparent' : `${cfg.color}05`,
                            borderRadius: 4,
                            marginBottom: 1,
                            borderLeft: item.isRead ? '2px solid transparent' : `2px solid ${cfg.color}66`,
                          }}
                        >
                          <Text style={{ fontWeight: item.isRead ? 400 : 500, fontSize: 12, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.title}
                          </Text>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            {dayjs(item.createdAt).fromNow()}
                          </Text>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            {(notifications as any[]).map((item: any) => {
              const cfg = TYPE_CONFIG[item.type] || TYPE_CONFIG.info;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!item.isRead) markReadMutation.mutate(item.id);
                    if (item.link) navigate(item.link);
                  }}
                  style={{
                    cursor: 'pointer',
                    padding: '8px 4px',
                    background: item.isRead ? 'transparent' : `${cfg.color}08`,
                    borderRadius: 6,
                    marginBottom: 2,
                    borderLeft: item.isRead ? '2px solid transparent' : `2px solid ${cfg.color}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ flexShrink: 0, marginTop: 2 }}>
                      {getTypeIcon(item.type)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Text style={{ fontWeight: item.isRead ? 400 : 600, fontSize: 13, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.title}
                        </Text>
                        <Tooltip title="删除">
                          <DeleteOutlined
                            style={{ fontSize: 11, color: '#bfbfbf', flexShrink: 0, cursor: 'pointer' }}
                            onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(item.id); }}
                          />
                        </Tooltip>
                      </div>
                      <Text type="secondary" style={{ fontSize: 12, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.content}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {dayjs(item.createdAt).fromNow()}
                      </Text>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <Popover
      content={notificationContent}
      trigger="click"
      placement="bottomRight"
      onOpenChange={(visible) => {
        if (visible) {
          refetchGrouped();
          refetchNotifs();
        }
      }}
    >
      <div style={{ position: 'relative', display: 'inline-flex' }}>
        {children}
        <UnreadBadge />
      </div>
    </Popover>
  );
}
