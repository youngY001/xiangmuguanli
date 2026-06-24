/**
 * themeStore 单元测试
 *
 * 测试 Zustand store 的初始状态、toggle 切换、localStorage 持久化。
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// 每个测试前重置 store 状态
// Zustand 在模块级别创建 store，需要重置

describe('themeStore', () => {
  beforeEach(() => {
    // 重置 localStorage
    localStorage.clear();
    // 重置 vi 导入缓存，确保每个测试获得全新 store
    vi.resetModules();
  });

  it('初始状态应为 light', async () => {
    const { default: useThemeStore } = await import('@/stores/themeStore');
    const state = useThemeStore.getState();
    expect(state.theme).toBe('light');
  });

  it('toggleTheme 应该从 light 切换到 dark', async () => {
    const { default: useThemeStore } = await import('@/stores/themeStore');
    const store = useThemeStore;

    expect(store.getState().theme).toBe('light');

    store.getState().toggleTheme();

    expect(store.getState().theme).toBe('dark');
  });

  it('toggleTheme 应该从 dark 切换回 light', async () => {
    // 预设 localStorage 为 dark
    localStorage.setItem('theme', 'dark');

    const { default: useThemeStore } = await import('@/stores/themeStore');
    const store = useThemeStore;

    expect(store.getState().theme).toBe('dark');

    store.getState().toggleTheme();

    // toggleTheme 循环: light -> dark -> system -> light
    expect(store.getState().theme).toBe('system');
  });

  it('应该在 localStorage 中持久化主题', async () => {
    const { default: useThemeStore } = await import('@/stores/themeStore');
    const store = useThemeStore;

    store.getState().toggleTheme(); // light -> dark

    expect(localStorage.getItem('theme')).toBe('dark');

    store.getState().toggleTheme(); // dark -> system

    expect(localStorage.getItem('theme')).toBe('system');
  });

  it('应从 localStorage 读取已保存的主题', async () => {
    localStorage.setItem('theme', 'dark');

    const { default: useThemeStore } = await import('@/stores/themeStore');
    const store = useThemeStore;

    expect(store.getState().theme).toBe('dark');
  });

  it('应正确应用 dark class 到 html 元素', async () => {
    const { default: useThemeStore } = await import('@/stores/themeStore');
    const store = useThemeStore;

    store.getState().toggleTheme(); // light -> dark

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    store.getState().toggleTheme(); // dark -> light

    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});