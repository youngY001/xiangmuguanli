import api from './api';

export interface TrashItem {
  id: string;
  entityType: string;
  title: string;
  deletedAt: string;
  status?: string;
  dueDate?: string;
}

export interface TrashListParams {
  type?: string;
  page?: number;
  pageSize?: number;
}

export const trashService = {
  /** 获取回收站列表 */
  list(params?: TrashListParams) {
    return api.get('/api/trash', { params });
  },

  /** 恢复记录 */
  restore(entityType: string, id: string) {
    return api.post(`/api/trash/${entityType}/${id}/restore`);
  },

  /** 永久删除 */
  permanentDelete(entityType: string, id: string) {
    return api.delete(`/api/trash/${entityType}/${id}/permanent`);
  },
};