import api from './api';

export interface SavedViewData {
  id: string;
  name: string;
  entityType: string;
  viewConfig: string;
  isDefault: boolean;
  isShared: boolean;
  projectId: string | null;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSavedViewParams {
  name: string;
  entityType: string;
  viewConfig: Record<string, unknown>;
  isDefault?: boolean;
  isShared?: boolean;
  projectId?: string;
}

export const savedViewService = {
  getViews: async (entityType: string, projectId?: string) => {
    const params: Record<string, string> = { entityType };
    if (projectId) params.projectId = projectId;
    const res = await api.get('/api/saved-views', { params });
    return res.data?.data as SavedViewData[];
  },
  createView: async (params: CreateSavedViewParams) => {
    const res = await api.post('/api/saved-views', params);
    return res.data?.data as SavedViewData;
  },
  updateView: async (id: string, data: Partial<CreateSavedViewParams>) => {
    const res = await api.put(`/api/saved-views/${id}`, data);
    return res.data?.data as SavedViewData;
  },
  deleteView: async (id: string) => {
    await api.delete(`/api/saved-views/${id}`);
  },
};
