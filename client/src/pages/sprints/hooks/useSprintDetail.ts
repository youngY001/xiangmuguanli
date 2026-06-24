import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import type { SprintDetail, SprintStatus, VelocityData, ProjectTask } from '../types';

export function useSprintDetail(sprintId: string | undefined) {
  const queryClient = useQueryClient();
  const [addTaskModalOpen, setAddTaskModalOpen] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  // 获取 Sprint 详情
  const { data: sprint, isLoading } = useQuery({
    queryKey: ['sprint-detail', sprintId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<SprintDetail>>(`/api/sprints/${sprintId}`);
      return res.data.data;
    },
    enabled: !!sprintId,
  });

  // 获取速度趋势数据
  const { data: velocityData } = useQuery({
    queryKey: ['sprint-velocity', sprint?.projectId],
    queryFn: async () => {
      if (!sprint?.projectId) return undefined;
      const res = await api.get<ApiResponse<VelocityData>>(`/api/projects/${sprint.projectId}/velocity`);
      return res.data.data;
    },
    enabled: !!sprint?.projectId,
  });

  // 获取项目下所有任务（用于添加任务弹窗）
  const { data: projectTasks = [] } = useQuery({
    queryKey: ['project-tasks-for-sprint', sprint?.projectId],
    queryFn: async () => {
      if (!sprint?.projectId) return [];
      const res = await api.get<ApiResponse<ProjectTask[]>>(
        `/api/projects/${sprint.projectId}/tasks`,
        { params: { pageSize: '1000' } },
      );
      return res.data.data || [];
    },
    enabled: !!sprint?.projectId && addTaskModalOpen,
  });

  // 更新 Sprint 状态
  const updateStatusMutation = useMutation({
    mutationFn: async (status: SprintStatus) => {
      const res = await api.put<ApiResponse<SprintDetail>>(`/api/sprints/${sprintId}`, { status });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('状态更新成功');
      setAddTaskModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['sprint-detail', sprintId] });
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || '状态更新失败';
      toast.error(msg);
    },
  });

  // 更新 Sprint 信息（编辑名称、目标、日期）
  const updateSprintMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await api.put<ApiResponse<SprintDetail>>(`/api/sprints/${sprintId}`, payload);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('Sprint 已更新');
      queryClient.invalidateQueries({ queryKey: ['sprint-detail', sprintId] });
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || '更新失败';
      toast.error(msg);
    },
  });

  // 批量添加任务到 Sprint
  const addTasksMutation = useMutation({
    mutationFn: async (taskIds: string[]) => {
      const res = await api.post<ApiResponse<unknown>>(`/api/sprints/${sprintId}/tasks`, { taskIds });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('任务添加成功');
      setAddTaskModalOpen(false);
      setSelectedTaskIds([]);
      queryClient.invalidateQueries({ queryKey: ['sprint-detail', sprintId] });
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
    },
    onError: () => {
      toast.error('任务添加失败');
    },
  });

  // 从 Sprint 移除任务
  const removeTaskMutation = useMutation({
    mutationFn: async (taskId: string) => {
      await api.delete(`/api/sprints/${sprintId}/tasks/${taskId}`);
    },
    onSuccess: () => {
      toast.success('任务已移除');
      queryClient.invalidateQueries({ queryKey: ['sprint-detail', sprintId] });
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
    },
    onError: () => {
      toast.error('移除任务失败');
    },
  });

  const openAddModal = useCallback(() => {
    setSelectedTaskIds([]);
    setAddTaskModalOpen(true);
  }, []);

  const closeAddModal = useCallback(() => {
    setAddTaskModalOpen(false);
    setSelectedTaskIds([]);
  }, []);

  return {
    sprint,
    isLoading,
    velocityData,
    projectTasks,
    addTaskModalOpen,
    selectedTaskIds,
    setSelectedTaskIds,
    updateStatusMutation,
    updateSprintMutation,
    addTasksMutation,
    removeTaskMutation,
    openAddModal,
    closeAddModal,
  };
}