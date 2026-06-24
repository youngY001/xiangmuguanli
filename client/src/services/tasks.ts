import api from './api';

export interface TaskListParams {
  page?: number;
  pageSize?: number;
  status?: string;
  priority?: string;
  sprintId?: string;
  assigneeId?: string;
  keyword?: string;
  projectId?: string;
  myTasks?: string;
  search?: string;
}

export interface TaskCreateData {
  title: string;
  description?: string;
  status?: string;
  priority?: string;
  dueDate?: string;
  sprintId?: string;
  assigneeIds?: string[];
  tags?: string[];
}

export interface TaskUpdateData {
  title?: string;
  description?: string;
  status?: string;
  priority?: string;
  dueDate?: string;
  sprintId?: string;
  assigneeIds?: string[];
  tags?: string[];
}

export interface TaskBatchUpdateData {
  status?: string;
  priority?: string;
  sprintId?: string;
  assigneeIds?: string[];
  startDate?: string;
  endDate?: string;
}

export interface TaskDependencyData {
  dependencyId: string;
  type?: string;
}

export interface TaskCommentData {
  content: string;
  parentId?: string;
}

export const taskService = {
  list: (projectId: string, params?: TaskListParams) =>
    api.get(`/api/projects/${projectId}/tasks`, { params }),

  listAll: (params?: TaskListParams) =>
    api.get('/api/tasks', { params }),

  create: (projectId: string, data: TaskCreateData) =>
    api.post(`/api/projects/${projectId}/tasks`, data),

  get: (id: string) => api.get(`/api/tasks/${id}`),

  update: (id: string, data: TaskUpdateData) =>
    api.put(`/api/tasks/${id}`, data),

  delete: (id: string) => api.delete(`/api/tasks/${id}`),

  batchUpdate: (taskIds: string[], data: TaskBatchUpdateData) =>
    api.patch('/api/tasks/batch-update', { taskIds, data }),

  batchDelete: (taskIds: string[]) =>
    api.delete('/api/tasks/batch-delete', { data: { taskIds } }),

  addDependency: (id: string, data: TaskDependencyData) =>
    api.post(`/api/tasks/${id}/dependencies`, data),

  addComment: (id: string, data: TaskCommentData) =>
    api.post(`/api/tasks/${id}/comments`, data),

  updateComment: (taskId: string, commentId: string, data: { content: string }) =>
    api.put(`/api/tasks/${taskId}/comments/${commentId}`, data),

  deleteComment: (taskId: string, commentId: string) =>
    api.delete(`/api/tasks/${taskId}/comments/${commentId}`),
};
