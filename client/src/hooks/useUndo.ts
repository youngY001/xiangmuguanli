import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';

interface UndoConfig {
  restoreFn: () => Promise<unknown>;
  description: string;
  undoLabel?: string;
  duration?: number;
}

interface PendingUndo {
  restoreFn: () => Promise<unknown>;
  timer: ReturnType<typeof setTimeout> | null;
}

export function useUndo() {
  const pendingRef = useRef<PendingUndo | null>(null);

  const executeUndo = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    if (pending.timer) clearTimeout(pending.timer);
    try {
      await pending.restoreFn();
      toast.success('已撤销', { duration: 2000 });
    } catch {
      toast.error('撤销失败', { duration: 2000 });
    }
    pendingRef.current = null;
  }, []);

  useEffect(() => {
    const handler = () => executeUndo();
    window.addEventListener('app:undo', handler);
    return () => window.removeEventListener('app:undo', handler);
  }, [executeUndo]);

  // 组件卸载时清理 pending 定时器，防止内存泄漏
  useEffect(() => {
    return () => {
      if (pendingRef.current?.timer) {
        clearTimeout(pendingRef.current.timer);
        pendingRef.current = null;
      }
    };
  }, []);

  const withUndo = useCallback((config: UndoConfig) => {
    const { restoreFn, description, undoLabel = '撤销', duration = 5000 } = config;

    if (pendingRef.current?.timer) {
      clearTimeout(pendingRef.current.timer);
    }

    const toastId = toast(description, {
      duration,
      action: {
        label: undoLabel,
        onClick: async () => {
          await executeUndo();
        },
      },
    });

    const timer = setTimeout(() => {
      toast.dismiss(toastId);
      pendingRef.current = null;
    }, duration);

    pendingRef.current = { restoreFn, timer };
  }, [executeUndo]);

  return { withUndo };
}