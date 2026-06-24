import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@/services/socket', () => ({
  updateSocketToken: vi.fn(),
  disconnectSocket: vi.fn(),
  default: {
    on: vi.fn(),
    off: vi.fn(),
    connected: false,
  },
}));

vi.mock('@/services/api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe('authStore', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('初始状态应为未登录', async () => {
    const { default: useAuthStore } = await import('@/stores/authStore');
    const state = useAuthStore.getState();
    expect(state.token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.loading).toBe(false);
  });

  it('应从 localStorage 恢复 token', async () => {
    localStorage.setItem('token', 'saved-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', username: 'test', role: 'developer' }));

    const { default: useAuthStore } = await import('@/stores/authStore');
    const state = useAuthStore.getState();
    expect(state.token).toBe('saved-token');
    expect(state.user).not.toBeNull();
    expect(state.user?.username).toBe('test');
  });

  it('localStorage 中损坏的 user 数据不应导致崩溃', async () => {
    localStorage.setItem('token', 'some-token');
    localStorage.setItem('user', 'not-valid-json{{{');

    const { default: useAuthStore } = await import('@/stores/authStore');
    const state = useAuthStore.getState();
    expect(state.token).toBe('some-token');
    expect(state.user).toBeNull();
  });

  it('logout 应清除 token 和 user', async () => {
    localStorage.setItem('token', 'some-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', username: 'test', role: 'developer' }));

    const { default: useAuthStore } = await import('@/stores/authStore');
    const store = useAuthStore;

    store.getState().logout();

    expect(store.getState().token).toBeNull();
    expect(store.getState().user).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('logout 应调用 disconnectSocket', async () => {
    localStorage.setItem('token', 'some-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', username: 'test', role: 'developer' }));

    const { default: useAuthStore } = await import('@/stores/authStore');
    const { disconnectSocket } = await import('@/services/socket');

    useAuthStore.getState().logout();

    expect(disconnectSocket).toHaveBeenCalled();
  });

  it('token 存在时表示已登录', async () => {
    localStorage.setItem('token', 'valid-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', username: 'test', role: 'developer' }));

    const { default: useAuthStore } = await import('@/stores/authStore');
    const state = useAuthStore.getState();
    expect(state.token).toBe('valid-token');
    expect(state.user).not.toBeNull();
  });
});
