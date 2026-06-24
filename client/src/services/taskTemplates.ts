import api from './api';

export interface TaskTemplateData {
  id: string;
  name: string;
  description?: string;
  titlePattern?: string;
  priority?: string;
  estimatedHours?: number;
  projectId?: string;
  userId: string;
  isShared: boolean;
  checklist?: string;
}

export const taskTemplateService = {
  getTemplates: async (projectId?: string) => {
    const params = projectId ? { projectId } : {};
    const res = await api.get('/api/task-templates', { params });
    return res.data?.data as TaskTemplateData[];
  },
  createTemplate: async (data: Omit<TaskTemplateData, 'id' | 'userId'>) => {
    const res = await api.post('/api/task-templates', data);
    return res.data?.data as TaskTemplateData;
  },
  updateTemplate: async (id: string, data: Partial<TaskTemplateData>) => {
    const res = await api.put(`/api/task-templates/${id}`, data);
    return res.data?.data as TaskTemplateData;
  },
  deleteTemplate: async (id: string) => {
    await api.delete(`/api/task-templates/${id}`);
  },
};
