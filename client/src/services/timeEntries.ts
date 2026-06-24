import api from './api';

export interface TimeEntryData {
  date: string;
  hours: number;
  description?: string;
}

export interface TimeEntryUpdateData {
  date?: string;
  hours?: number;
  description?: string;
}

export interface TimeEntryListParams {
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export const timeEntryService = {
  list: (taskId: string) =>
    api.get(`/api/tasks/${taskId}/time-entries`),

  create: (taskId: string, data: TimeEntryData) =>
    api.post(`/api/tasks/${taskId}/time-entries`, data),

  update: (id: string, data: TimeEntryUpdateData) =>
    api.put(`/api/time-entries/${id}`, data),

  delete: (id: string) =>
    api.delete(`/api/time-entries/${id}`),

  getMyEntries: (params?: TimeEntryListParams) =>
    api.get('/api/my/time-entries', { params }),

  getProjectEntries: (projectId: string, params?: TimeEntryListParams) =>
    api.get(`/api/projects/${projectId}/time-entries`, { params }),

  approve: (id: string) =>
    api.put(`/api/time-entries/${id}/approve`),

  reject: (id: string) =>
    api.put(`/api/time-entries/${id}/reject`),
};
