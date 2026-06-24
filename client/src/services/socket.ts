import { io, Socket } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

let socketInstance: Socket | null = null;
let connectPromise: Promise<Socket> | null = null;

function createSocket(): Socket {
  const s = io(SOCKET_URL, {
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    auth: {
      token: localStorage.getItem('token'),
    },
  });

  s.on('connect', () => {
    if (!import.meta.env.PROD) console.log('[Socket.IO] 已连接到服务器');
  });

  s.on('disconnect', (reason) => {
    if (!import.meta.env.PROD) console.log('[Socket.IO] 断开连接:', reason);
  });

  return s;
}

/**
 * 获取或创建 socket 实例（向后兼容）
 * @returns Socket 实例
 */
export function ensureSocketReady(): Socket {
  if (!socketInstance) {
    socketInstance = createSocket();
  }
  if (!socketInstance.connected) {
    socketInstance.connect();
  }
  return socketInstance;
}

/**
 * 向后兼容的 socket 导出（仅在访问属性/调用方法时才连接）
 */
export const socket = new Proxy({} as Socket, {
  get(target, prop: keyof Socket) {
    const s = ensureSocketReady();
    const value = s[prop];
    if (typeof value === 'function') {
      return (value as (...args: unknown[]) => unknown).bind(s);
    }
    return value;
  },
  set(_target, _prop: keyof Socket, _value) {
    // Socket 实例的大部分属性是只读的，我们不尝试直接设置它们
    if (!import.meta.env.PROD) console.warn('Setting properties on socket is not recommended');
    return true;
  },
});

export function connectSocket(): Promise<Socket> {
  if (socketInstance?.connected) return Promise.resolve(socketInstance);
  if (connectPromise) return connectPromise;

  if (!socketInstance) {
    socketInstance = createSocket();
  }

  connectPromise = new Promise<Socket>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socketInstance?.off('connect', onConnect);
      socketInstance?.off('connect_error', onError);
      reject(new Error('Socket.IO 连接超时'));
    }, 10000);

    const onConnect = () => {
      clearTimeout(timeout);
      connectPromise = null;
      resolve(socketInstance!);
    };

    const onError = (err: Error) => {
      clearTimeout(timeout);
      connectPromise = null;
      reject(err);
    };

    socketInstance!.once('connect', onConnect);
    socketInstance!.once('connect_error', onError);
    socketInstance!.connect();
  });

  return connectPromise;
}

export function getSocket(): Socket | null {
  return socketInstance;
}

export async function ensureSocket(): Promise<Socket | null> {
  try {
    return await connectSocket();
  } catch {
    return null;
  }
}

/**
 * 断开 Socket 连接并清理实例，避免内存泄漏
 * 应在用户登出或应用卸载时调用
 */
export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
    connectPromise = null;
  }
}

/**
 * 重新连接时更新 token（适用于 token 可能刷新或重新登录的场景）
 */
export async function updateSocketToken(token: string): Promise<void> {
  const s = socketInstance;
  if (!s) return;
  (s.auth as Record<string, unknown>).token = token;
  if (s.connected) {
    s.disconnect().connect();
  }
}

// ==================== 事件监听辅助方法 ====================

/**
 * 监听实时通知事件
 * @param callback - 收到通知时的回调函数
 * @returns 取消监听的函数
 */
export function onNotification(
  callback: (notification: {
    id: string;
    title: string;
    content: string;
    type?: string;
    link?: string;
  }) => void
): () => void {
  const s = ensureSocketReady();
  s.on('notification', callback);
  return () => {
    s.off('notification', callback);
  };
}

/**
 * 监听任务分配事件
 * @param callback - 收到任务分配时的回调函数
 * @returns 取消监听的函数
 */
export function onTaskAssigned(
  callback: (data: { taskId: string; title: string; projectId: string }) => void
): () => void {
  const s = ensureSocketReady();
  s.on('task:assigned', callback);
  return () => {
    s.off('task:assigned', callback);
  };
}

/**
 * 监听任务更新事件
 * @param callback - 收到任务更新时的回调函数
 * @returns 取消监听的函数
 */
export function onTaskUpdated(
  callback: (data: { taskId: string; title: string; changes: Record<string, unknown> }) => void
): () => void {
  const s = ensureSocketReady();
  s.on('task:updated', callback);
  return () => {
    s.off('task:updated', callback);
  };
}

/**
 * 监听需求审核完成事件
 * @param callback - 收到审核结果时的回调函数
 * @returns 取消监听的函数
 */
export function onRequirementReviewed(
  callback: (data: {
    requirementId: string;
    title: string;
    status: 'approved' | 'rejected';
    reviewNote?: string;
  }) => void
): () => void {
  const s = ensureSocketReady();
  s.on('requirement:reviewed', callback);
  return () => {
    s.off('requirement:reviewed', callback);
  };
}

/**
 * 监听评论新增事件
 * @param callback - 收到新评论时的回调函数
 * @returns 取消监听的函数
 */
export function onCommentAdded(
  callback: (data: { taskId: string; commentId: string; content: string; userName: string }) => void
): () => void {
  const s = ensureSocketReady();
  s.on('comment:added', callback);
  return () => {
    s.off('comment:added', callback);
  };
}