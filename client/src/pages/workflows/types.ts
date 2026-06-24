// ============ 类型 ============

export interface WorkflowState {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
}

export interface WorkflowTransition {
  id: string;
  fromStateId: string;
  toStateId: string;
  name: string | null;
  fromState: { id: string; name: string; color: string };
  toState: { id: string; name: string; color: string };
}

export interface Workflow {
  id: string;
  projectId: string;
  name: string;
  entityType: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  states: WorkflowState[];
  transitions: WorkflowTransition[];
}

export interface Project {
  id: string;
  name: string;
}

// ============ 常量 ============

const STATE_LABEL_MAP: Record<string, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
  blocked: '已阻塞',
};

export function getStateLabel(name: string): string {
  return STATE_LABEL_MAP[name] || name;
}