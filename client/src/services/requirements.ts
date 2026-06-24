import api from './api';

export const requirementService = {
  list: (projectId: string, params?: Record<string, unknown>) =>
    api.get(`/api/projects/${projectId}/requirements`, { params }),

  create: (projectId: string, data: Record<string, unknown>) =>
    api.post(`/api/projects/${projectId}/requirements`, data),

  get: (id: string) => api.get(`/api/requirements/${id}`),

  update: (id: string, data: Record<string, unknown>) =>
    api.put(`/api/requirements/${id}`, data),

  delete: (id: string) => api.delete(`/api/requirements/${id}`),

  batchDelete: (requirementIds: string[]) =>
    api.delete('/api/requirements/batch-delete', { data: { requirementIds } }),

  batchUpdate: (requirementIds: string[], data: Record<string, unknown>) =>
    api.patch('/api/requirements/batch-update', { requirementIds, data }),

  review: (id: string, data: Record<string, unknown>) =>
    api.put(`/api/requirements/${id}/review`, data),

  updateSort: (id: string, sortOrder: number) =>
    api.put(`/api/requirements/${id}/sort`, { sortOrder }),

  // 子需求相关
  getChildren: (id: string) =>
    api.get(`/api/requirements/${id}/children`),

  split: (id: string, children: Array<{ title: string; description?: string; priority?: string; storyPoints?: number }>) =>
    api.post(`/api/requirements/${id}/split`, { children }),

  move: (id: string, newParentId: string | null) =>
    api.put(`/api/requirements/${id}/move`, { newParentId }),

  // 需求树
  getTree: (projectId: string) =>
    api.get(`/api/projects/${projectId}/requirements-tree`),
};