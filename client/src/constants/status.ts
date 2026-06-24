/** ========================================
 *  Status Constants - 全局状态常量
 *  统一项目中所有状态相关的映射配置
 * ======================================== */

/** 任务/项目状态颜色映射 */
export const STATUS_COLORS: Record<string, string> = {
  // 任务状态
  todo: '#8c8c8c',
  in_progress: '#0891b2',
  done: '#52c41a',
  blocked: '#ff4d4f',
  // 项目状态
  active: '#52c41a',
  completed: '#52c41a',
  archived: '#8c8c8c',
  // 需求状态
  pending_review: 'orange',
  reviewing: 'blue',
  approved: 'green',
  rejected: 'red',
  // 里程碑状态
  pending: '#8c8c8c',
} as const;

/** 任务/项目状态标签映射 */
export const STATUS_LABELS: Record<string, string> = {
  // 任务状态
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
  blocked: '已阻塞',
  // 项目状态
  active: '进行中',
  completed: '已完成',
  archived: '已归档',
  // 需求状态
  pending_review: '待审核',
  reviewing: '审核中',
  approved: '已通过',
  rejected: '已驳回',
  // 里程碑状态
  pending: '待开始',
} as const;

/** 优先级配置 */
export const PRIORITY_CONFIG: Record<string, { label: string; color: string; desc: string }> = {
  low: { label: '低', color: '#8c8c8c', desc: '不紧急，可延后处理' },
  medium: { label: '中', color: '#0891b2', desc: '正常优先级' },
  high: { label: '高', color: '#fa8c16', desc: '需要优先处理' },
  critical: { label: '紧急', color: '#ff4d4f', desc: '需要立即处理' },
} as const;

/** 任务状态配置（系统默认，fallback 使用） */
export const DEFAULT_STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  todo: { color: '#8c8c8c', label: '待办' },
  in_progress: { color: '#0891b2', label: '进行中' },
  done: { color: '#52c41a', label: '已完成' },
  blocked: { color: '#ff4d4f', label: '已阻塞' },
} as const;

/** 任务状态配置（类型严格版本） */
export const TASK_STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  todo: { color: '#8c8c8c', label: '待办' },
  in_progress: { color: '#0891b2', label: '进行中' },
  done: { color: '#52c41a', label: '已完成' },
  blocked: { color: '#ff4d4f', label: '已阻塞' },
} as const;

/** 操作类型标签映射 */
export const ACTION_LABELS: Record<string, string> = {
  CREATE: '创建',
  UPDATE: '更新',
  DELETE: '删除',
  RESTORE: '恢复',
  APPROVE: '审批通过',
  REJECT: '驳回',
  COMPLETE: '完成',
  ASSIGN: '分配',
  REMOVE: '移除',
  STATUS_CHANGE: '状态变更',
  ASSIGNEE_CHANGE: '指派人变更',
  DEPENDENCY_ADD: '添加依赖',
  DEPENDENCY_REMOVE: '移除依赖',
  FILE_UPLOAD: '上传文件',
  FILE_DELETE: '删除文件',
  TIME_ENTRY: '记录工时',
  TAG_UPDATE: '更新标签',
  PIN: '置顶',
  UNPIN: '取消置顶',
  PUBLISH: '发布',
  ARCHIVE: '归档',
} as const;

/** 操作类型颜色映射 */
export const ACTION_COLORS: Record<string, string> = {
  CREATE: 'green',
  UPDATE: 'blue',
  DELETE: 'red',
  RESTORE: 'cyan',
  APPROVE: 'green',
  REJECT: 'orange',
  COMPLETE: 'green',
  ASSIGN: 'purple',
  REMOVE: 'red',
  STATUS_CHANGE: 'blue',
  ASSIGNEE_CHANGE: 'purple',
  DEPENDENCY_ADD: 'green',
  DEPENDENCY_REMOVE: 'orange',
  FILE_UPLOAD: 'blue',
  FILE_DELETE: 'red',
  TIME_ENTRY: 'cyan',
  TAG_UPDATE: 'blue',
  PIN: 'gold',
  UNPIN: 'default',
  PUBLISH: 'green',
  ARCHIVE: 'orange',
} as const;

/** 实体类型标签映射 */
export const ENTITY_LABELS: Record<string, string> = {
  project: '项目',
  task: '任务',
  requirement: '需求',
  milestone: '里程碑',
  budget: '预算',
  member: '成员',
  cost_entry: '成本记录',
  time_entry: '工时',
  timeentry: '工时',
  sprint: '迭代',
  wiki: 'Wiki',
  defect: '缺陷',
  risk: '风险',
  release: '发布',
  epic: '史诗',
  discussion: '讨论',
  daily_report: '日报',
  compiled_report: '编译报告',
  notification: '通知',
  file: '文件',
  objective: '目标',
  key_result: '关键结果',
  scheme: '方案',
  scheme_flowchart: '方案流程图',
  user: '用户',
  team: '团队',
  department: '部门',
  custom_role: '自定义角色',
  automation_rule: '自动化规则',
  backup_schedule: '备份计划',
  saved_view: '保存视图',
  task_template: '任务模板',
  custom_field: '自定义字段',
  workflow: '工作流',
  kanban: '看板',
  gantt: '甘特图',
  calendar: '日历',
  dashboard: '仪表盘',
  report: '报告',
  template: '模板',
  setting: '设置',
  preference: '偏好',
  tag: '标签',
  comment: '评论',
  attachment: '附件',
  dependency: '依赖',
  resource: '资源',
  baseline: '基准线',
  approval: '审批',
  audit_log: '审计日志',
} as const;

/** 方案状态配置 */
export const SCHEME_STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  draft: { color: '#8c8c8c', label: '草稿' },
  submitted: { color: '#fa8c16', label: '已提交' },
  reviewing: { color: '#0891b2', label: '审查中' },
  approved: { color: '#52c41a', label: '已通过' },
  revision_needed: { color: '#ff4d4f', label: '需修改' },
} as const;

/** 方案优先级配置 */
export const SCHEME_PRIORITY_CONFIG: Record<string, { color: string; label: string }> = {
  low: { color: '#8c8c8c', label: '低' },
  medium: { color: '#0891b2', label: '中' },
  high: { color: '#fa8c16', label: '高' },
  critical: { color: '#ff4d4f', label: '紧急' },
} as const;

/** 健康度状态配置 */
export const HEALTH_CONFIG: Record<string, { label: string; color: string }> = {
  on_track: { label: '正常', color: '#52c41a' },
  at_risk: { label: '有风险', color: '#faad14' },
  delayed: { label: '已延期', color: '#ff4d4f' },
} as const;

/**
 * 获取状态显示配置
 * @param status 状态值
 * @returns { color: string, label: string }
 */
export function getStatusConfig(status: string | undefined): { color: string; label: string } {
  if (!status) return { color: '#8c8c8c', label: '未知' };
  return {
    color: STATUS_COLORS[status] || '#8c8c8c',
    label: STATUS_LABELS[status] || status,
  };
}

/**
 * 获取优先级显示配置
 * @param priority 优先级值
 * @returns { color: string, label: string, desc: string }
 */
export function getPriorityConfig(priority: string | undefined): { color: string; label: string; desc: string } {
  if (!priority) return PRIORITY_CONFIG.medium;
  return PRIORITY_CONFIG[priority] || PRIORITY_CONFIG.medium;
}
