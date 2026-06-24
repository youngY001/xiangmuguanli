import type { AxiosResponse } from 'axios';
import type { ApiResponse } from '@/services/api';
import dayjs from 'dayjs';

export function extractData<T>(response: AxiosResponse<ApiResponse<T>>): T {
  return response.data.data;
}

export function extractDataWithDefault<T>(response: AxiosResponse<ApiResponse<T>> | undefined | null, defaultValue: T): T {
  if (!response) return defaultValue;
  return response.data?.data ?? defaultValue;
}

export function extractPagination<T>(response: AxiosResponse<ApiResponse<T>>) {
  return response.data.pagination ?? { total: 0, page: 1, pageSize: 20 };
}

export function getErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'response' in error) {
    const axiosError = error as { response?: { data?: { error?: { message?: string }; message?: string } } };
    return axiosError.response?.data?.error?.message || axiosError.response?.data?.message || '操作失败';
  }
  return '操作失败';
}

export function formatDateTime(date: string | Date | null | undefined, format: string = 'YYYY-MM-DD'): string {
  if (!date) return '-';
  const d = dayjs(date);
  if (!d.isValid()) return '-';
  return d.format(format);
}

export function formatDate(date: string | Date | null | undefined): string {
  return formatDateTime(date, 'YYYY-MM-DD');
}

export function formatTime(date: string | Date | null | undefined): string {
  return formatDateTime(date, 'HH:mm:ss');
}

export function formatDateTimeFull(date: string | Date | null | undefined): string {
  return formatDateTime(date, 'YYYY-MM-DD HH:mm:ss');
}
