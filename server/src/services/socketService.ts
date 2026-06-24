import http from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import logger from '../config/logger';

let io: Server | null = null;

// 在线用户状态 Map
interface OnlineUserInfo {
  lastActive: Date;
  socketIds: Set<string>;
}

const onlineUsers = new Map<string, OnlineUserInfo>();

// 在线状态广播定时器
let onlineBroadcastInterval: NodeJS.Timeout | null = null;

/**
 * 获取当前在线用户 ID 数组
 */
export function getOnlineUsers(): string[] {
  try {
    return Array.from(onlineUsers.keys());
  } catch (error) {
    logger.error({ err: error }, '[Socket.IO] 获取在线用户列表失败');
    return [];
  }
}

/**
 * 检查指定用户是否在线
 */
export function isUserOnline(userId: string): boolean {
  try {
    return onlineUsers.has(userId);
  } catch (error) {
    logger.error({ err: error }, '[Socket.IO] 检查用户在线状态失败');
    return false;
  }
}

/**
 * 广播在线用户列表给所有客户端
 */
function broadcastOnlineUsers(): void {
  try {
    if (!io) {return;}
    const userIds = getOnlineUsers();
    io.emit('online:users', { onlineUserIds: userIds, onlineCount: userIds.length });
  } catch (error) {
    logger.error({ err: error }, '[Socket.IO] 广播在线用户列表失败');
  }
}

/**
 * 初始化 Socket.IO 服务
 * @param httpServer - Node.js HTTP Server 实例
 * @returns Socket.IO Server 实例
 */
export function initSocketIO(httpServer: http.Server): Server {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:3000',
      credentials: true,
    },
  });

  // 连接认证中间件
  io.use((socket: Socket, next) => {
    try {
      const token = socket.handshake.auth.token as string | undefined;

      if (!token) {
        return next(new Error('未提供认证令牌'));
      }

      const decoded = jwt.verify(token, env.jwtSecret) as { userId: string };
      (socket as any).userId = decoded.userId;
      next();
    } catch (error) {
      logger.warn({ err: error }, '[Socket.IO] 认证失败');
      next(new Error('认证令牌无效或已过期'));
    }
  });

  // 连接事件处理
  io.on('connection', (socket: Socket) => {
    try {
      const userId = (socket as any).userId as string;

      if (userId) {
        // 用户上线时按 userId 加入房间
        socket.join(userId);

        // 更新在线用户
        if (onlineUsers.has(userId)) {
          const userInfo = onlineUsers.get(userId)!;
          userInfo.socketIds.add(socket.id);
          userInfo.lastActive = new Date();
        } else {
          onlineUsers.set(userId, {
            lastActive: new Date(),
            socketIds: new Set([socket.id]),
          });
          // 首次上线广播
          broadcastOnlineUsers();
        }

        logger.info({ userId, socketId: socket.id }, '[Socket.IO] 用户已连接');
      }

      socket.on('disconnect', () => {
        try {
          const uid = (socket as any).userId as string;

          if (uid && onlineUsers.has(uid)) {
            const userInfo = onlineUsers.get(uid)!;
            userInfo.socketIds.delete(socket.id);

            // 如果该用户的所有 socket 都断开了，标记为离线
            if (userInfo.socketIds.size === 0) {
              onlineUsers.delete(uid);
              broadcastOnlineUsers();
            }
          }

          logger.info({ userId: uid, socketId: socket.id }, '[Socket.IO] 用户已断开连接');
        } catch (error) {
          logger.error({ err: error }, '[Socket.IO] disconnect 处理错误');
        }
      });
    } catch (error) {
      logger.error({ err: error }, '[Socket.IO] connection 处理错误');
    }
  });

  // 每 30 秒广播一次在线用户列表
  if (onlineBroadcastInterval) {
    clearInterval(onlineBroadcastInterval);
  }
  onlineBroadcastInterval = setInterval(() => {
    try {
      broadcastOnlineUsers();
    } catch (error) {
      logger.error({ err: error }, '[Socket.IO] 定时广播在线用户失败');
    }
  }, 30000);

  logger.info('[Socket.IO] 初始化完成');
  return io;
}

/**
 * 获取 Socket.IO Server 实例
 * 调用前必须确保已调用 initSocketIO
 */
export function getIO(): Server {
  if (!io) {
    throw new Error('Socket.IO 尚未初始化，请先调用 initSocketIO()');
  }
  return io;
}

/**
 * 向特定用户发送事件
 * @param userId - 目标用户 ID
 * @param event - 事件名称
 * @param data - 推送数据
 */
export function pushToUser(userId: string, event: string, data: unknown): void {
  try {
    const instance = getIO();
    instance.to(userId).emit(event, data);
  } catch (error) {
    logger.debug({ err: error, userId, event }, `[Socket.IO] 推送 ${event} 失败`);
  }
}

/**
 * 向多个用户发送事件
 * @param userIds - 目标用户 ID 数组
 * @param event - 事件名称
 * @param data - 推送数据
 */
export function pushToUsers(userIds: string[], event: string, data: unknown): void {
  try {
    const instance = getIO();
    userIds.forEach((userId) => {
      instance.to(userId).emit(event, data);
    });
  } catch (error) {
    logger.debug({ err: error, userIds, event }, `[Socket.IO] 向多个用户推送 ${event} 失败`);
  }
}

/**
 * 快捷推送通知到指定用户
 * @param userId - 目标用户 ID
 * @param notification - 通知数据对象
 */
export function pushNotification(
  userId: string,
  notification: {
    id: string;
    title: string;
    content: string;
    type?: string;
    link?: string;
  }
): void {
  pushToUser(userId, 'notification', notification);
}

/**
 * 优雅关闭 Socket.IO 服务
 * 清理定时广播器并关闭 Socket.IO 实例
 */
export function shutdownSocketIO(): void {
  if (onlineBroadcastInterval) {
    clearInterval(onlineBroadcastInterval);
    onlineBroadcastInterval = null;
  }
  if (io) {
    io.close();
    io = null;
  }
}