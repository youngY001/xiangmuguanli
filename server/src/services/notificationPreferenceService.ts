import prisma from '../config/database';

// 通知偏好 key 与通知类型的映射
const PREFERENCE_KEY_MAP: Record<string, string> = {
  task_assigned: 'taskAssigned',
  task_updated: 'taskUpdated',
  comment_added: 'commentAdded',
  requirement_approved: 'requirementReviewed',
  requirement_rejected: 'requirementReviewed',
  mention: 'mention',
  report_generated: 'reportGenerated',
};

/**
 * 检查指定用户是否开启了某类通知
 */
export async function shouldPushNotification(
  userId: string,
  notificationType: string,
): Promise<boolean> {
  const prefKey = PREFERENCE_KEY_MAP[notificationType];
  if (!prefKey) {return true;}

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { notificationPreferences: true },
    });

    const preferences = user?.notificationPreferences as Record<string, boolean> | null;
    if (!preferences) {return true;}

    return preferences[prefKey] !== false;
  } catch {
    return true;
  }
}

/**
 * 批量检查多个用户是否开启了某类通知（消除 N+1 查询）
 */
export async function shouldPushNotificationBatch(
  userIds: string[],
  notificationType: string,
): Promise<Record<string, boolean>> {
  const prefKey = PREFERENCE_KEY_MAP[notificationType];
  if (!prefKey) {
    return Object.fromEntries(userIds.map((id) => [id, true]));
  }

  if (userIds.length === 0) {return {};}

  try {
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, notificationPreferences: true },
    });

    const result: Record<string, boolean> = {};
    for (const u of users) {
      const prefs = u.notificationPreferences as Record<string, boolean> | null;
      result[u.id] = !prefs || prefs[prefKey] !== false;
    }
    for (const id of userIds) {
      if (!(id in result)) {result[id] = true;}
    }

    return result;
  } catch {
    return Object.fromEntries(userIds.map((id) => [id, true]));
  }
}