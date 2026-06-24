import api from './api';

export interface CustomField {
  id: string;
  name: string;
  key: string;
  fieldType: string;
  options?: string | null;
  required: boolean;
  sortOrder: number;
  projectId: string;
  entityType: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomFieldValue {
  id: string;
  fieldId: string;
  entityId: string;
  value?: string | null;
}

export const customFieldService = {
  list: (projectId: string) =>
    api.get<{ success: boolean; data: CustomField[] }>(`/api/projects/${projectId}/custom-fields`),

  create: (projectId: string, data: Partial<CustomField>) =>
    api.post<{ success: boolean; data: CustomField }>(`/api/projects/${projectId}/custom-fields`, data),

  update: (id: string, data: Partial<CustomField>) =>
    api.put<{ success: boolean; data: CustomField }>(`/api/custom-fields/${id}`, data),

  delete: (id: string) =>
    api.delete<{ success: boolean }>(`/api/custom-fields/${id}`),

  saveValues: (entityId: string, values: Record<string, string | null>) =>
    api.put<{ success: boolean }>(`/api/entities/${entityId}/custom-values`, { values }),
};
