import { useState, useEffect, useCallback } from 'react';
import { socket } from '@/services/socket';

interface OnlineUsersPayload {
  onlineUserIds: string[];
  onlineCount: number;
}

/**
 * 监听 WebSocket 在线用户列表
 * 返回到当前在线的用户 ID 数组和辅助判断函数
 */
export function useOnlineUsers() {
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);

  useEffect(() => {
    const handler = (payload: OnlineUsersPayload | string[]) => {
      // 兼容旧格式（纯 string[]）和新格式（{ onlineUserIds, onlineCount }）
      if (Array.isArray(payload)) {
        setOnlineUserIds(payload);
      } else {
        setOnlineUserIds(payload.onlineUserIds || []);
      }
    };

    socket.on('online:users', handler);

    return () => {
      socket.off('online:users', handler);
    };
  }, []);

  const isUserOnline = useCallback(
    (userId: string): boolean => {
      return onlineUserIds.includes(userId);
    },
    [onlineUserIds],
  );

  return { onlineUserIds, isUserOnline };
}