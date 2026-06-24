import api from './api';
import type { ApiResponse } from './api';

export interface PortfolioProject {
  id: string;
  name: string;
  status: string;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  delayedTasks: number;
  totalRequirements: number;
  requirementsProgress: number;
  milestones: Array<{ id: string; name: string; dueDate: string | null; status: string }>;
  upcomingMilestone: { name: string; dueDate: string } | null;
  activeSprints: Array<{ id: string; name: string; status: string; progress: number }>;
  totalHours: number;
  members: Array<{ id: string; username: string; avatar: string | null; role: string }>;
  memberCount: number;
  health: 'on_track' | 'at_risk' | 'delayed';
}

export const dashboardService = {
  overview: () => api.get('/api/dashboard/overview'),

  projectDashboard: (projectId: string) =>
    api.get(`/api/projects/${projectId}/dashboard`),

  getPortfolio: async () => {
    const res = await api.get<ApiResponse<PortfolioProject[]>>('/api/dashboard/portfolio');
    return res.data.data;
  },
};