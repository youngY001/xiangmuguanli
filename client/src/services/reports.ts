import api from './api';

export interface ReportListParams {
  page?: number;
  pageSize?: number;
  status?: string;
  type?: string;
}

export interface ReportCreateData {
  title: string;
  type: string;
  content?: string;
  description?: string;
}

export interface ReportUpdateData {
  title?: string;
  type?: string;
  content?: string;
  description?: string;
  status?: string;
}

export interface CustomReportConfig {
  dataSource: 'task' | 'requirement' | 'defect' | 'timeEntry';
  dimensions: string[];
  metrics: string[];
  filters: Array<{ field: string; operator: string; value: string }>;
  chartType: 'bar' | 'line' | 'pie' | 'table';
}

export interface CustomReportCreateData {
  title: string;
  config: CustomReportConfig;
}

export const reportService = {
  list: (projectId: string, params?: ReportListParams) => {
    if (!projectId || projectId === 'all') {
      return api.get('/api/reports', { params });
    }
    return api.get(`/api/projects/${projectId}/reports`, { params });
  },
  listAll: (params?: ReportListParams) => api.get('/api/reports', { params }),
  create: (projectId: string, data: ReportCreateData) => api.post(`/api/projects/${projectId}/reports`, data),
  get: (id: string) => api.get(`/api/reports/${id}`),
  update: (id: string, data: ReportUpdateData) => api.put(`/api/reports/${id}`, data),
  delete: (id: string) => api.delete(`/api/reports/${id}`),
  generate: (id: string) => api.post(`/api/reports/${id}/generate`),
  exportPdf: (id: string) => api.get(`/api/reports/${id}/export/pdf`),
  exportExcel: (id: string) => api.get(`/api/reports/${id}/export/excel`),
  // 自定义报表
  createCustomReport: (projectId: string, data: CustomReportCreateData) =>
    api.post(`/api/projects/${projectId}/custom-reports`, data),
  listCustomReports: (projectId: string, params?: { page?: number; pageSize?: number }) =>
    api.get(`/api/projects/${projectId}/custom-reports`, { params }),
  getCustomReport: (id: string) =>
    api.get(`/api/custom-reports/${id}`),
  executeCustomReport: (id: string) =>
    api.post(`/api/custom-reports/${id}/execute`),
  deleteCustomReport: (id: string) =>
    api.delete(`/api/custom-reports/${id}`),
};
