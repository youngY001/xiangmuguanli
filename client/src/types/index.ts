// ============ 全局共享类型定义 ============
// 各模块通用类型，避免在多个文件中重复定义

/** 项目基础类型（用于下拉选择等简单场景） */
export interface Project {
  id: string;
  name: string;
  key?: string;
  description?: string;
  status?: string;
  priority?: string;
  startDate?: string;
  endDate?: string;
  progress?: number;
  owner?: User;
  members?: ProjectMember[];
  memberCount?: number;
  requirementCount?: number;
  taskCount?: number;
  completedTaskCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

/** 用户基础类型 */
export interface User {
  id: string;
  username: string;
  email?: string;
  role?: string;
  avatar?: string;
  employeeId?: string;
  isActive?: boolean;
  permissions?: string[];
  accessModules?: string[];
}

/** 任务基础类型 */
export interface Task {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  projectId?: string;
  sprintId?: string;
  dueDate?: string;
  assignees?: User[];
  createdAt?: string;
  updatedAt?: string;
}

/** 需求基础类型 */
export interface Requirement {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  projectId: string;
  type?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** 项目成员类型 */
export interface ProjectMember {
  id: string;
  userId: string;
  projectId: string;
  role: string;
  user?: User;
}
