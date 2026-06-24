import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import type { TaskRaw } from '../types';

// ============ 任务 CRUD 操作 Hook ============

interface UseTaskOperationsOptions {
  projectId: string | undefined;
  onSuccess?: () => void;
}

export function useTaskOperations({ projectId, onSuccess }: UseTaskOperationsOptions) {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['gantt-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['resource-load'] });
  };

  const createMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.post<ApiResponse<TaskRaw>>(
        `/api/projects/${projectId}/tasks`,
        values,
      );
      return res.data.data;
    },
    onSuccess: (_data: any) => {
      // 标签需要单独处理（在调用侧传入 tagIds）
      toast.success('任务创建成功');
      invalidateAll();
      onSuccess?.();
    },
    onError: () => {
      toast.error('任务创建失败');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const res = await api.put<TaskRaw>(`/api/tasks/${id}`, data);
      return res.data;
    },
    onSuccess: () => {
      toast.success('任务更新成功');
      invalidateAll();
      onSuccess?.();
    },
    onError: () => {
      toast.error('任务更新失败');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/tasks/${id}`);
    },
    onSuccess: () => {
      toast.success('任务已删除');
      invalidateAll();
      onSuccess?.();
    },
    onError: () => {
      toast.error('任务删除失败');
    },
  });

  return { createMutation, updateMutation, deleteMutation };
}

// ============ 批量操作 Hook ============

interface UseBatchOperationsOptions {
  onSuccess?: () => void;
}

export function useBatchOperations({ onSuccess }: UseBatchOperationsOptions) {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['gantt-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['resource-load'] });
  };

  const batchUpdateMutation = useMutation({
    mutationFn: async ({
      taskIds,
      data,
    }: {
      taskIds: string[];
      data: Record<string, unknown>;
    }) => {
      const res = await api.patch<ApiResponse<{ updatedCount: number }>>(
        '/api/tasks/batch-update',
        { taskIds, data },
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('批量更新成功');
      invalidateAll();
      onSuccess?.();
    },
    onError: () => {
      toast.error('批量更新失败');
    },
  });

  const batchDeleteMutation = useMutation({
    mutationFn: async (taskIds: string[]) => {
      const res = await api.delete<ApiResponse<{ deletedCount: number }>>(
        '/api/tasks/batch-delete',
        { data: { taskIds } },
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('批量删除成功');
      invalidateAll();
      onSuccess?.();
    },
    onError: () => {
      toast.error('批量删除失败');
    },
  });

  return { batchUpdateMutation, batchDeleteMutation };
}

// 更新任务标签
export function useUpdateTaskTags() {
  return {
    updateTags: async (taskId: string | undefined, tagIds: string[]) => {
      if (taskId && tagIds && Array.isArray(tagIds)) {
        await api.put(`/api/tasks/${taskId}/tags`, { tagIds }).catch((err) => console.error('[useTaskOperations]', err));
      }
    },
  };
}