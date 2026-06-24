// ============ 调度模块共享类型 ============

export type TaskStatus = string;
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

// 从全局常量导入，避免重复定义
export { DEFAULT_STATUS_CONFIG, PRIORITY_CONFIG } from '@/constants/status';

// 后端实际返回的 assignee 结构
export interface TaskAssigneeRaw {
  user: { id: string; username: string; avatar: string | null };
}

export interface TaskRaw {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignees: TaskAssigneeRaw[];
  startDate: string;
  endDate: string;
  progress: number;
  parentId: string | null;
  requirementId?: string;
  estimatedHours?: number;
  storyPoints?: number | null;
  tags?: Array<{ tag: { id: string; name: string; color: string } }>;
  children?: TaskRaw[];
}

// 前端使用的扁平化结构
export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignees: Array<{ id: string; username: string }>;
  startDate: string;
  endDate: string;
  progress: number;
  parentId: string | null;
  requirementId?: string;
  estimatedHours?: number;
  storyPoints?: number | null;
  tags?: Array<{ id: string; name: string; color: string }>;
  children?: Task[];
  sprintId?: string;
  isKeyTask?: boolean;
  schemeId?: string;
  taskGoal?: string;
  helpers?: string;
  acceptanceStandard?: string;
  acceptanceDate?: string;
  taskRemark?: string;
  dependencies?: Array<{ id: string; type: string; targetTask: { id: string; title: string; status: string; priority: string } }>;
  dependents?: Array<{ id: string; type: string; targetTask: { id: string; title: string; status: string; priority: string } }>;
}

export interface Project {
  id: string;
  name: string;
}

export interface User {
  id: string;
  username: string;
  avatar?: string;
}

export interface Requirement {
  id: string;
  title: string;
  status: string;
}

export interface Sprint {
  id: string;
  name: string;
  status: string;
}

export interface TagItem {
  id: string;
  name: string;
  color: string;
}

export interface TaskFile {
  id: string;
  originalName: string;
  fileName: string;
  mimeType: string;
  size: number;
  sizeFormatted: string;
  objectKey: string;
  createdAt: string;
  taskId: string | null;
  category: string;
  description: string | null;
  accessLevel: string;
  version: number;
  parentFileId: string | null;
  tags: string[];
  user: { id: string; username: string; avatar: string | null };
}

export interface WorkflowStatesData {
  workflowId?: string;
  states: Array<{ name: string; label: string; color: string }>;
  transitions: Array<{ fromStateName: string; toStateName: string }>;
}

// 扁平化 assignees
export const flattenTask = (raw: TaskRaw): Task => ({
  ...raw,
  assignees: (raw.assignees || []).map((a) => ({ id: a.user.id, username: a.user.username })),
  tags: raw.tags?.map((t) => ({ id: t.tag.id, name: t.tag.name, color: t.tag.color })),
  children: raw.children?.map(flattenTask),
});