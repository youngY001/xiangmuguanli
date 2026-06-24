import prisma from '../config/database';

export function generateGroupId(type: string, entityType?: string, entityId?: string): string {
  if (entityType && entityId) {
    return `${type}:${entityType}:${entityId}`;
  }
  return `${type}:${Date.now()}`;
}

export function parseDuration(duration: string): number {
  const map: Record<string, number> = {
    '1h': 60 * 60 * 1000,
    '8h': 8 * 60 * 60 * 1000,
    '24h': 24 * 60 * 60 * 1000,
    'forever': 0,
  };
  return map[duration] ?? 0;
}

export async function createNotification(params: {
  userId: string;
  title: string;
  content: string;
  type?: string;
  link?: string;
  entityType?: string;
  entityId?: string;
}) {
  const { userId, title, content, type = 'info', link, entityType, entityId } = params;

  const groupId = generateGroupId(type, entityType, entityId);

  const mutedNotification = await prisma.notification.findFirst({
    where: {
      userId,
      groupId,
      isMuted: true,
      mutedUntil: { gt: new Date() },
    },
    orderBy: { mutedUntil: 'desc' },
  });

  if (mutedNotification) {
    return null;
  }

  const notification = await prisma.notification.create({
    data: {
      userId,
      title,
      content,
      type,
      link,
      groupId,
      entityType,
      entityId,
    },
  });

  return notification;
}

export async function getNotificationSummary(userId: string) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const notifications = await prisma.notification.findMany({
    where: { userId, createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
  });

  const summary = notifications.reduce((acc, n) => {
    const key = n.type || 'other';
    if (!acc[key]) {
      acc[key] = { type: key, count: 0, unread: 0, latest: n };
    }
    acc[key].count++;
    if (!n.isRead) acc[key].unread++;
    return acc;
  }, {} as Record<string, { type: string; count: number; unread: number; latest: typeof notifications[0] }>);

  return Object.values(summary);
}

export async function muteNotifications(params: {
  userId: string;
  type?: string;
  entityType?: string;
  entityId?: string;
  groupId?: string;
  duration: string;
}) {
  const { userId, type, entityType, entityId, groupId, duration } = params;

  const mutedUntil = duration === 'forever'
    ? new Date('2099-12-31')
    : new Date(Date.now() + parseDuration(duration));

  const where: Record<string, unknown> = { userId, isMuted: false };
  if (type) where.type = type;
  if (entityType) where.entityType = entityType;
  if (entityId) where.entityId = entityId;
  if (groupId) where.groupId = groupId;

  await prisma.notification.updateMany({
    where,
    data: { isMuted: true, mutedUntil },
  });

  return { success: true, mutedUntil };
}

export async function unmuteNotifications(params: {
  userId: string;
  type?: string;
  entityType?: string;
  entityId?: string;
  groupId?: string;
}) {
  const { userId, type, entityType, entityId, groupId } = params;

  const where: Record<string, unknown> = { userId, isMuted: true };
  if (type) where.type = type;
  if (entityType) where.entityType = entityType;
  if (entityId) where.entityId = entityId;
  if (groupId) where.groupId = groupId;

  await prisma.notification.updateMany({
    where,
    data: { isMuted: false, mutedUntil: null },
  });

  return { success: true };
}

export async function getGroupedNotifications(userId: string, options?: { unreadOnly?: boolean }) {
  const where: Record<string, unknown> = { userId };
  if (options?.unreadOnly) where.isRead = false;

  const notifications = await prisma.notification.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }],
    take: 100,
  });

  const groups: Record<string, { groupId: string; type: string; count: number; unread: number; latest: typeof notifications[0]; items: typeof notifications }> = {};

  for (const n of notifications) {
    const key = n.groupId || `ungrouped:${n.id}`;
    if (!groups[key]) {
      groups[key] = {
        groupId: key,
        type: n.type,
        count: 0,
        unread: 0,
        latest: n,
        items: [],
      };
    }
    groups[key].count++;
    if (!n.isRead) groups[key].unread++;
    groups[key].items.push(n);
  }

  return Object.values(groups).sort((a, b) => {
    return new Date(b.latest.createdAt).getTime() - new Date(a.latest.createdAt).getTime();
  });
}
