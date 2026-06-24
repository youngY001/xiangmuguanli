import { toast } from 'sonner';

/**
 * 统一的 Toast 通知工具
 * 所有组件使用此工具替代直接调用 sonner toast，
 * 确保一致的用户反馈体验
 */

/** 成功通知 - 简短 */
export function notifySuccess(message: string) {
  toast.success(message, { duration: 2500 });
}

/** 成功通知 - 带操作 */
export function notifySuccessWithAction(
  message: string,
  actionLabel: string,
  onAction: () => void,
) {
  toast.success(message, {
    duration: 4000,
    action: { label: actionLabel, onClick: onAction },
  });
}

/** 错误通知 */
export function notifyError(message: string) {
  toast.error(message, { duration: 4000 });
}

/** 错误通知 - 带重试 */
export function notifyErrorWithRetry(
  message: string,
  onRetry: () => void,
) {
  toast.error(message, {
    duration: 5000,
    action: { label: '重试', onClick: onRetry },
  });
}

/** 警告通知 */
export function notifyWarning(message: string) {
  toast.warning(message, { duration: 3500 });
}

/** 信息通知 */
export function notifyInfo(message: string) {
  toast(message, { duration: 3000 });
}

/** 信息通知 - 带操作 */
export function notifyInfoWithAction(
  message: string,
  actionLabel: string,
  onAction: () => void,
) {
  toast(message, {
    duration: 5000,
    action: { label: actionLabel, onClick: onAction },
  });
}

/** 加载中通知 - 返回 dismiss 函数 */
export function notifyLoading(message: string): () => void {
  const toastId = toast.loading(message, { duration: Infinity });
  return () => toast.dismiss(toastId);
}

/** Promise 通知 - 自动跟踪异步操作状态 */
export function notifyPromise<T>(
  promise: Promise<T>,
  messages: { loading: string; success: string; error: string },
) {
  return toast.promise(promise, {
    loading: messages.loading,
    success: messages.success,
    error: messages.error,
  });
}

/** 操作反馈：删除成功 */
export function notifyDeleted(itemName?: string) {
  toast.success(
    itemName ? `「${itemName}」已删除` : '已删除',
    {
      duration: 2500,
      action: { label: '撤销', onClick: () => toast('暂不支持撤销') },
    },
  );
}

/** 操作反馈：保存成功 */
export function notifySaved(itemName?: string) {
  toast.success(itemName ? `「${itemName}」保存成功` : '保存成功', {
    duration: 2000,
    icon: '✅',
  });
}

/** 操作反馈：创建成功 */
export function notifyCreated(itemName?: string) {
  toast.success(itemName ? `「${itemName}」创建成功` : '创建成功', {
    duration: 2000,
    icon: '🎉',
  });
}