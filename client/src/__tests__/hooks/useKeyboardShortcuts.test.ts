/**
 * useKeyboardShortcuts Hook 测试
 *
 * 测试键盘快捷键注册和回调触发。
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';

function fireKeyDown(key: string, options: Partial<KeyboardEventInit> = {}) {
  document.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      ...options,
    }),
  );
}

describe('useKeyboardShortcuts', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('Ctrl+K 应触发 onOpenSearch 回调', () => {
    const onOpenSearch = vi.fn();

    renderHook(() =>
      useKeyboardShortcuts({ onOpenSearch }),
    );

    fireKeyDown('k', { ctrlKey: true });

    expect(onOpenSearch).toHaveBeenCalledTimes(1);
  });

  it('Escape 应触发 onCloseModal 回调', () => {
    const onCloseModal = vi.fn();

    renderHook(() =>
      useKeyboardShortcuts({ onCloseModal }),
    );

    fireKeyDown('Escape');

    expect(onCloseModal).toHaveBeenCalledTimes(1);
  });

  it('不匹配的按键不应触发任何回调', () => {
    const onOpenSearch = vi.fn();
    const onCloseModal = vi.fn();

    renderHook(() =>
      useKeyboardShortcuts({ onOpenSearch, onCloseModal }),
    );

    fireKeyDown('a');

    expect(onOpenSearch).not.toHaveBeenCalled();
    expect(onCloseModal).not.toHaveBeenCalled();
  });

  it('未提供回调时不应崩溃', () => {
    // 不应抛出异常
    expect(() => {
      renderHook(() => useKeyboardShortcuts({}));
      fireKeyDown('k', { ctrlKey: true });
    }).not.toThrow();
  });

  it('Ctrl+N 应触发 onOpenCreateTask 回调', () => {
    const onOpenCreateTask = vi.fn();

    renderHook(() =>
      useKeyboardShortcuts({ onOpenCreateTask }),
    );

    fireKeyDown('n', { ctrlKey: true });

    expect(onOpenCreateTask).toHaveBeenCalledTimes(1);
  });

  it('组件卸载后应移除事件监听', () => {
    const onOpenSearch = vi.fn();

    const { unmount } = renderHook(() =>
      useKeyboardShortcuts({ onOpenSearch }),
    );

    unmount();

    fireKeyDown('k', { ctrlKey: true });

    // 卸载后不应触发
    expect(onOpenSearch).not.toHaveBeenCalled();
  });
});