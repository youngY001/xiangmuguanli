import api from './api';

export interface NotificationListParams {
  page?: number;
  pageSize?: number;
  unreadOnly?: boolean;
  type?: string;
  grouped?: boolean;
}

export interface MuteParams {
  type?: string;
  entityType?: string;
  entityId?: string;
  groupId?: string;
  duration: '1h' | '8h' | '24h' | 'forever';
}

export interface UnmuteParams {
  type?: string;
  entityType?: string;
  entityId?: string;
  groupId?: string;
}

export interface NotificationSummaryItem {
  type: string;
  count: number;
  unread: number;
  latest: {
    id: string;
    title: string;
    content: string;
    type: string;
    isRead: boolean;
    link: string | null;
    createdAt: string;
  };
}

export interface NotificationItem {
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

export interface NotificationGroup {
  groupId: string;
  type: string;
  count: number;
  unread: number;
  latest: NotificationItem;
  items: NotificationItem[];
}

export const notificationService = {
  list: (params?: NotificationListParams) =>
    api.get('/api/notifications', { params }),

  markRead: (id: string) => api.put(`/api/notifications/${id}/read`),

  markAllRead: () => api.put('/api/notifications/read-all'),

  unreadCount: () => api.get('/api/notifications/unread-count'),

  delete: (id: string) => api.delete(`/api/notifications/${id}`),

  deleteRead: () => api.delete('/api/notifications', { params: { readOnly: 'true' } }),

  deleteAll: () => api.delete('/api/notifications'),

  summary: () => api.get('/api/notifications/summary'),

  mute: (params: MuteParams) => api.put('/api/notifications/mute', params),

  unmute: (params: UnmuteParams) => api.put('/api/notifications/unmute', params),

  grouped: (params?: { unreadOnly?: boolean }) =>
    api.get('/api/notifications', { params: { grouped: 'true', ...params } }),
};
