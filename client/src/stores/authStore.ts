import { create } from 'zustand';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { disconnectSocket, updateSocketToken } from '@/services/socket';
import type { User } from '@/types';

export type { User };

export interface RegisterData {
  email?: string;
  employeeId?: string;
  username: string;
  password: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (account: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
  fetchCurrentUser: () => Promise<void>;
  hasModuleAccess: (module: string) => boolean;
  hasPermission: (module: string, action: string) => boolean;
  getSystemRoleNames: () => string[];
}

const useAuthStore = create<AuthState>((set, get) => ({
  user: (() => { try { return JSON.parse(localStorage.getItem('user') || 'null') as User | null; } catch { return null; } })(),
  token: localStorage.getItem('token'),
  loading: false,

  login: async (account: string, password: string) => {
    set({ loading: true });
    try {
      const isEmail = account.includes('@');
      const payload = isEmail
        ? { email: account, password }
        : { employeeId: account, password };
      const response = await api.post<ApiResponse<{ token: string; user: User }>>('/api/auth/login', payload);
      const { token, user } = response.data.data;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      set({ token, user, loading: false });
      updateSocketToken(token);
      get().fetchCurrentUser();
    } catch {
      set({ loading: false });
      throw new Error('登录失败');
    }
  },

  register: async (data: RegisterData) => {
    set({ loading: true });
    try {
      const response = await api.post<ApiResponse<{ token: string; user: User }>>('/api/auth/register', data);
      const { token, user } = response.data.data;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      set({ token, user, loading: false });
    } catch {
      set({ loading: false });
      throw new Error('注册失败');
    }
  },

  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    set({ token: null, user: null });
    disconnectSocket();
  },

  fetchCurrentUser: async () => {
    try {
      const response = await api.get<ApiResponse<User>>('/api/users/me');
      const user = response.data.data;
      localStorage.setItem('user', JSON.stringify(user));
      set({ user });
    } catch {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      set({ token: null, user: null });
    }
  },

  hasModuleAccess: (module: string) => {
    const { user } = get();
    if (!user) return false;
    return user.accessModules?.includes(module) ?? false;
  },

  hasPermission: (module: string, action: string) => {
    const { user } = get();
    if (!user) return false;
    return user.permissions?.includes(`${module}:${action}`) ?? false;
  },

  getSystemRoleNames: () => {
    const { user } = get();
    if (!user || !Array.isArray((user as any).systemRoles)) return [];
    return ((user as any).systemRoles as Array<{ systemRole: { name: string } }>)
      .map(sr => sr.systemRole.name);
  },
}));

export default useAuthStore;
