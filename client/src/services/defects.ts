import api from './api';
import type { ApiResponse } from './api';

export interface DefectCommentData {
  content: string;
  parentId?: string;
}

export interface DefectCommentItem {
  id: string;
  defectId: string;
  userId: string;
  content: string;
  parentId: string | null;
  createdAt: string;
  user: {
    id: string;
    username: string;
    avatar: string | null;
  };
  replies?: DefectCommentItem[];
}

export const defectService = {
  addComment: (defectId: string, data: DefectCommentData) =>
    api.post<ApiResponse<DefectCommentItem>>(`/api/defects/${defectId}/comments`, data),

  getComments: async (defectId: string, params?: { page?: number; pageSize?: number }) => {
    const res = await api.get<ApiResponse<DefectCommentItem[]>>(`/api/defects/${defectId}/comments`, { params });
    return res.data?.data || [];
  },

  updateComment: (defectId: string, commentId: string, data: { content: string }) =>
    api.put(`/api/defects/${defectId}/comments/${commentId}`, data),

  deleteComment: (defectId: string, commentId: string) =>
    api.delete(`/api/defects/${defectId}/comments/${commentId}`),

  getActivityLog: async (defectId: string) => {
    const res = await api.get<ApiResponse<ActivityLogEntry[]>>(`/api/defects/${defectId}/activity`);
    return res.data?.data || [];
  },
};

export interface ActivityLogEntry {
  id: string;
  action: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  userId: string;
  username: string;
  createdAt: string;
}
