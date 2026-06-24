import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import type {
  TaskRaw,
  Project,
  User,
  Requirement,
  Sprint,
  TagItem,
  WorkflowStatesData,
} from '../types';
import { flattenTask } from '../types';

// ============ 任务数据 Hook ============

export function useTaskData(projectId: string | undefined, searchText: string) {
  const queryClient = useQueryClient();

  // 获取任务列表
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks', projectId, searchText],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await api.get<ApiResponse<TaskRaw[]>>(
        `/api/projects/${projectId}/tasks`,
        { params: { search: searchText || undefined } },
      );
      return (res.data.data || []).map(flattenTask);
    },
    enabled: !!projectId,
  });

  const invalidateTaskQueries = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['gantt-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['resource-load'] });
  }, [queryClient]);

  return { tasks, isLoading, invalidateTaskQueries };
}

// 获取项目列表
export function useProjects(enabled: boolean) {
  return useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data.data;
    },
    enabled,
  });
}

// 获取需求列表
export function useRequirements(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-requirements', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await api.get<ApiResponse<Requirement[]>>(
        `/api/projects/${projectId}/requirements`,
      );
      return res.data.data || [];
    },
    enabled: !!projectId,
  });
}

// 获取 Sprint 列表
export function useSprints(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-sprints', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await api.get<ApiResponse<Sprint[]>>(
        `/api/projects/${projectId}/sprints`,
      );
      return res.data.data || [];
    },
    enabled: !!projectId,
  });
}

// 获取标签列表
export function useTags(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-tags', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await api.get<ApiResponse<TagItem[]>>(
        `/api/projects/${projectId}/tags`,
      );
      return res.data.data || [];
    },
    enabled: !!projectId,
  });
}

// 获取工作流状态
export function useWorkflowStates(projectId: string | undefined) {
  return useQuery({
    queryKey: ['workflow-states', projectId],
    queryFn: async () => {
      if (!projectId) return null;
      const res = await api.get<ApiResponse<WorkflowStatesData>>(
        `/api/projects/${projectId}/workflows/states`,
      );
      return res.data.data;
    },
    enabled: !!projectId,
  });
}

// 获取用户列表
export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<User[]>>('/api/users');
      return res.data.data;
    },
  });
}

// 获取任务文件
export function useTaskFiles(taskId: string | undefined, projectId: string | undefined) {
  return useQuery({
    queryKey: ['task-files', taskId],
    queryFn: async () => {
      if (!taskId || !projectId) return [];
      const res = await api.get<ApiResponse<import('../types').TaskFile[]>>(
        `/api/projects/${projectId}/files`,
        { params: { taskId } },
      );
      return (res.data as any).data || [];
    },
    enabled: !!taskId && !!projectId,
  });
}