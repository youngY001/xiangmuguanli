import { useEffect, useCallback, useRef } from 'react';

interface KeyboardShortcutHandlers {
  onOpenSearch?: () => void;
  onOpenCreateTask?: () => void;
  onOpenCreateRequirement?: () => void;
  onOpenShortcutHelp?: () => void;
  onCloseModal?: () => void;
  onDashboardViewSwitch?: (viewIndex: number) => void;
  onRefresh?: () => void;
  onFocusSearch?: () => void;
  onNavigate?: (path: string) => void;
  onToggleSidebar?: () => void;
  onToggleCommandPalette?: () => void;
  onGoBack?: () => void;
}

const G_NAVIGATION_MAP: Record<string, string> = {
  d: '/',
  t: '/tasks',
  p: '/projects',
  r: '/requirements',
  s: '/sprints',
  c: '/calendar',
  n: '/notifications',
  a: '/analytics',
  w: '/wiki',
  b: '/defects',
  e: '/epics',
  m: '/milestones',
  f: '/files',
  l: '/daily-reports',
  o: '/approvals',
  k: '/schemes',
  z: '/zentao-import',
};

export default function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const gBufferRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; key: string | null }>({
    timer: null,
    key: null,
  });

  const clearGBuffer = useCallback(() => {
    if (gBufferRef.current.timer) {
      clearTimeout(gBufferRef.current.timer);
      gBufferRef.current.timer = null;
    }
    gBufferRef.current.key = null;
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const currentHandlers = handlersRef.current;
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const modKey = isMac ? e.metaKey : e.ctrlKey;

      const tagName = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isInput = tagName === 'input' || tagName === 'textarea' || tagName === 'select' || (e.target as HTMLElement)?.isContentEditable;

      if (modKey && e.key === 'k') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        currentHandlers.onOpenSearch?.();
        return;
      }

      if (modKey && e.key === 'n') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        if (e.shiftKey) {
          currentHandlers.onOpenCreateRequirement?.();
        } else {
          currentHandlers.onOpenCreateTask?.();
        }
        return;
      }

      if (modKey && e.key === '/') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        currentHandlers.onOpenShortcutHelp?.();
        return;
      }

      if (modKey && ['1', '2', '3'].includes(e.key) && !isInput) {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        currentHandlers.onDashboardViewSwitch?.(parseInt(e.key, 10));
        return;
      }

      if (modKey && e.key === 'r' && !isInput) {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        currentHandlers.onRefresh?.();
        return;
      }

      if (modKey && e.shiftKey && e.key === 'F') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        currentHandlers.onFocusSearch?.();
        return;
      }

      if (modKey && e.key === 'b') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        currentHandlers.onGoBack?.();
        return;
      }

      if (modKey && e.key === '\\') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        currentHandlers.onToggleSidebar?.();
        return;
      }

      if (modKey && e.key === '.') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        currentHandlers.onToggleCommandPalette?.();
        return;
      }

      if (modKey && e.key === 's') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        const modalBtn = document.querySelector<HTMLButtonElement>('.ant-modal-open .ant-btn-primary');
        const drawerBtn = document.querySelector<HTMLButtonElement>('.ant-drawer-open .ant-btn-primary');
        if (modalBtn) {
          modalBtn.click();
        } else if (drawerBtn) {
          drawerBtn.click();
        }
        return;
      }

      if (modKey && e.key === 'z') {
        e.preventDefault();
        e.stopPropagation();
        clearGBuffer();
        window.dispatchEvent(new CustomEvent('app:undo'));
        return;
      }

      if (e.key === 'Escape') {
        clearGBuffer();
        if (isInput) {
          const inputEl = e.target as HTMLInputElement | HTMLTextAreaElement;
          if (inputEl.value && inputEl.value.length > 0) return;
        }
        const modalClose = document.querySelector<HTMLButtonElement>('.ant-modal-open .ant-modal-close');
        const drawerClose = document.querySelector<HTMLButtonElement>('.ant-drawer-open .ant-drawer-close');
        if (modalClose) {
          modalClose.click();
          return;
        }
        if (drawerClose) {
          drawerClose.click();
          return;
        }
        currentHandlers.onCloseModal?.();
        return;
      }

      if (!isInput && !modKey && !e.altKey) {
        if (e.key === 'g') {
          if (gBufferRef.current.key === 'g') {
            clearGBuffer();
            return;
          }
          clearGBuffer();
          gBufferRef.current.key = 'g';
          gBufferRef.current.timer = setTimeout(() => {
            gBufferRef.current.key = null;
          }, 1500);
          return;
        }

        if (gBufferRef.current.key === 'g' && e.key.length === 1) {
          const navPath = G_NAVIGATION_MAP[e.key.toLowerCase()];
          if (navPath) {
            e.preventDefault();
            e.stopPropagation();
            clearGBuffer();
            currentHandlers.onNavigate?.(navPath);
            return;
          }
          clearGBuffer();
        }
      }
    },
    [clearGBuffer],
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      clearGBuffer();
    };
  }, [handleKeyDown, clearGBuffer]);
}
