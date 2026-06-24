import api from './api';

export interface TemplateCreateData {
  name: string;
  type: string;
  content?: string;
  description?: string;
}

export interface TemplateUpdateData {
  name?: string;
  type?: string;
  content?: string;
  description?: string;
}

export const templateService = {
  list: () => api.get('/api/templates'),
  create: (data: TemplateCreateData) => api.post('/api/templates', data),
  get: (id: string) => api.get(`/api/templates/${id}`),
  update: (id: string, data: TemplateUpdateData) => api.put(`/api/templates/${id}`, data),
  delete: (id: string) => api.delete(`/api/templates/${id}`),
};
