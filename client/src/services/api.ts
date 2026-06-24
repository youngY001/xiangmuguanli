import axios from 'axios';
import { toast } from 'sonner';
import type { AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T;
  message?: string;
  error?: { code?: string; message?: string };
  pagination?: { total: number; page: number; pageSize: number };
}

// ============ 错误码映射 ============

const STATUS_MESSAGES: Record<number, string> = {
  400: '请求参数有误',
  401: '登录已过期，请重新登录',
  403: '没有操作权限',
  404: '请求的资源不存在',
  408: '请求超时',
  409: '数据冲突，请刷新后重试',
  422: '提交数据验证失败',
  429: '操作过于频繁，请稍后再试',
  500: '服务器内部错误',
  502: '网关错误',
  503: '服务暂不可用',
};

// ============ 辅助函数 ============

function extractErrorMessage(error: AxiosError): string {
  const data = error.response?.data as Record<string, unknown> | undefined;
  if (data?.error && typeof data.error === 'object' && (data.error as Record<string, unknown>).message) {
    return (data.error as Record<string, unknown>).message as string;
  }
  if (typeof data?.message === 'string') return data.message;
  if (data?.error && typeof data.error === 'string') return data.error;
  if (error.code === 'ERR_NETWORK') return '网络连接失败，请检查网络';
  if (error.code === 'ECONNABORTED') return '请求超时，请重试';
  return STATUS_MESSAGES[error.response?.status ?? 0] || '请求失败';
}

// 避免重复显示某些 toast
let lastErrorToast = { message: '', time: 0 };

function showGlobalError(message: string) {
  const now = Date.now();
  if (message === lastErrorToast.message && now - lastErrorToast.time < 2000) return;
  lastErrorToast = { message, time: now };
  toast.error(message, { duration: 4000 });
}

// ============ Axios 实例 ============

const api = axios.create({
  baseURL: '',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// ============ 请求拦截器 ============

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error),
);

// ============ 响应拦截器 ============

api.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: AxiosError) => {
    const status = error.response?.status ?? 0;
    const message = extractErrorMessage(error);

    // 401: 清除 token 并跳转登录
    if (status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
        window.location.href = '/login';
      }
      return Promise.reject(error);
    }

    // 403: 权限不足
    if (status === 403) {
      showGlobalError(message);
      return Promise.reject(error);
    }

    // 跳过下层已自行处理的场景（如 GET 查询失败不弹 toast，由各 hook 处理）
    const method = error.config?.method?.toLowerCase();
    // 对非 GET 请求和非 40x 错误弹全局提示
    if (method !== 'get' || status >= 500) {
      showGlobalError(message);
    }

    return Promise.reject(error);
  },
);

export default api;