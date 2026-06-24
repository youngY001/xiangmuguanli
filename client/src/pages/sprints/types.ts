// ============ 类型定义 ============

export type SprintStatus = 'planning' | 'active' | 'completed';
export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'blocked';
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface TaskAssignee {
  user: { id: string; username: string; avatar: string | null };
}

export interface TaskItem {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  progress: number;
  startDate: string | null;
  endDate: string | null;
  assignees: TaskAssignee[];
  requirement: { id: string; title: string } | null;
  sprintId: string | null;
}

export interface BurndownPoint {
  date: string;
  remaining: number;
  ideal: number;
}

export interface SprintDetail {
  id: string;
  projectId: string;
  project: { id: string; name: string };
  name: string;
  goal: string | null;
  startDate: string | null;
  endDate: string | null;
  status: SprintStatus;
  sortOrder: number;
  totalTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  todoTasks: number;
  completionRate: number;
  totalStoryPoints: number;
  completedStoryPoints: number;
  hasStoryPoints: boolean;
  burndownData: BurndownPoint[];
  tasks: TaskItem[];
}

export interface VelocityData {
  sprints: Array<{
    id: string;
    name: string;
    totalStoryPoints: number;
    completedStoryPoints: number;
    totalTasks: number;
    completedTasks: number;
    velocityUnit: number;
    startDate: string;
    endDate: string;
  }>;
  averageVelocity: number;
  trend: 'up' | 'down' | 'stable';
  unit: 'storyPoints' | 'tasks';
}

export interface ProjectTask {
  id: string;
  title: string;
  status: TaskStatus;
  sprintId: string | null;
}

// ============ 常量 ============

export const STATUS_CONFIG: Record<SprintStatus, { color: string; label: string }> = {
  planning: { color: '#0891b2', label: '规划中' },
  active: { color: '#52c41a', label: '进行中' },
  completed: { color: '#8c8c8c', label: '已完成' },
};

// 从全局常量导入，避免重复定义
export { TASK_STATUS_CONFIG, PRIORITY_CONFIG } from '@/constants/status';