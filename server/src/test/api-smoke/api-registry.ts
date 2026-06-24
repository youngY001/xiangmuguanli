/**
 * API 端点注册表
 *
 * 定义所有需要测试的 API 端点元数据。
 * 新增 API 时只需在此文件中添加一条记录即可自动纳入测试范围。
 *
 * 使用方式：
 *   1. 在 ApiEndpoint 数组中添加新的端点定义
 *   2. 运行 npm run test:smoke 即可自动测试新端点
 *
 * 每条记录支持：
 *   - 基础的请求/响应验证
 *   - 可选的请求体数据
 *   - 可选的响应数据验证函数
 *   - 可选的路径参数替换
 */

// ============================================================
// 类型定义
// ============================================================

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiEndpoint {
  /** API 端点唯一标识（用于报告显示） */
  id: string;
  /** 所属模块 */
  module: string;
  /** 端点描述 */
  description: string;
  /** HTTP 方法 */
  method: HttpMethod;
  /** 路径（相对于 baseUrl，不含 /api 前缀） */
  path: string;
  /** 是否需要认证（JWT token） */
  requiresAuth: boolean;
  /** 跳过测试（用于临时禁用的端点） */
  skip?: boolean;
  /** 跳过原因说明 */
  skipReason?: string;

  /**
   * 期望的成功状态码（默认 200，POST 创建类操作默认 201）
   */
  expectedStatus?: number;

  /**
   * 请求体数据（POST/PUT/PATCH 请求）
   * 支持函数形式，用于动态生成请求体
   */
  body?: Record<string, unknown> | (() => Record<string, unknown>);

  /**
   * 路径参数（用于替换 :id 等占位符）
   * 支持函数形式，在测试运行时动态解析
   */
  pathParams?: Record<string, string | (() => string)>;

  /**
   * 查询参数
   */
  queryParams?: Record<string, string>;

  /**
   * 响应验证规则
   * - 返回 true 表示验证通过
   * - 返回 string 表示验证失败，字符串为失败原因
   */
  validate?: (responseBody: any) => true | string;

  /**
   * 是否为破坏性操作（DELETE 或导致数据变更的操作）
   * 在 skipDestructive 模式下这些端点会被跳过
   */
  destructive?: boolean;

  /**
   * 标签（用于分类筛选，如 'read', 'write', 'admin'）
   */
  tags?: string[];
}

// ============================================================
// 动态 ID 提供器
// ============================================================

/**
 * 在测试运行期间动态获取的 ID（通过登录后查询获得）
 * 这些值在测试套件初始化时填充
 */
export const DynamicIds = {
  /** 当前登录用户 ID */
  userId: 'me',
  /** 第一个可用的项目 ID */
  projectId: '__dynamic__',
  /** 第一个可用的任务 ID */
  taskId: '__dynamic__',
  /** 第一个可用的需求 ID */
  requirementId: '__dynamic__',
  /** 第一个可用的 Sprint ID */
  sprintId: '__dynamic__',
  /** 第一个可用的里程碑 ID */
  milestoneId: '__dynamic__',
  /** 第一个可用的用户 ID */
  targetUserId: '__dynamic__',
  /** 第一个可用的工作流 ID */
  workflowId: '__dynamic__',
  /** 第一个可用的团队 ID */
  teamId: '__dynamic__',
  /** 第一个可用的角色 ID */
  roleId: '__dynamic__',
  /** 第一个可用的标签 ID */
  tagId: '__dynamic__',
  /** 第一个可用的文件 ID */
  fileId: '__dynamic__',
  /** 第一个可用的 Epic ID */
  epicId: '__dynamic__',
  /** 第一个可用的讨论 ID */
  discussionId: '__dynamic__',
  /** 第一个可用的 Wiki 页面 ID */
  wikiPageId: '__dynamic__',
  /** 第一个可用的预算 ID */
  budgetId: '__dynamic__',
  /** 第一个可用的风险 ID */
  riskId: '__dynamic__',
  /** 第一个可用的缺陷 ID */
  defectId: '__dynamic__',
  /** 第一个可用的发布 ID */
  releaseId: '__dynamic__',
  /** 第一个可用的日报 ID */
  dailyReportId: '__dynamic__',
  /** 第一个可用的目标 ID */
  objectiveId: '__dynamic__',
  /** 第一个可用的审批 ID */
  approvalId: '__dynamic__',
  /** 第一个可用的模板 ID */
  templateId: '__dynamic__',
  /** 第一个可用的方案 ID */
  schemeId: '__dynamic__',
  /** 第一个可用的自定义字段 ID */
  customFieldId: '__dynamic__',
  /** 第一个可用的保存视图 ID */
  savedViewId: '__dynamic__',
  /** 第一个可用的部门 ID */
  departmentId: '__dynamic__',
  /** 第一个可用的系统角色 ID */
  systemRoleId: '__dynamic__',
  /** 第一个可用的测试计划 ID */
  testPlanId: '__dynamic__',
  /** 第一个可用的基线 ID */
  baselineId: '__dynamic__',
  /** 第一个可用的自动化规则 ID */
  automationRuleId: '__dynamic__',
  /** 第一个可用的 API Key ID */
  apiKeyId: '__dynamic__',
  /** 第一个可用的集成配置 ID */
  integrationId: '__dynamic__',
  /** 第一个可用的项目模板 ID */
  projectTemplateId: '__dynamic__',
  /** 第一个可用的自定义角色 ID */
  customRoleId: '__dynamic__',
  /** 第一个可用的工时记录 ID */
  timeEntryId: '__dynamic__',
  /** 第一个可用的备份 ID */
  backupId: '__dynamic__',
  /** 第一个可用的评论 ID */
  commentId: '__dynamic__',
  /** 第一个可用的依赖 ID */
  dependencyId: '__dynamic__',
  /** 第一个可用的 Webhook ID */
  incomingWebhookId: '__dynamic__',
  /** 第一个可用的任务模板 ID */
  taskTemplateId: '__dynamic__',
  /** 第一个可用的回收站项 ID */
  trashId: '__dynamic__',
};

/**
 * 判断字符串是否为动态 ID 占位符
 */
export function isDynamicId(value: string): boolean {
  return value === '__dynamic__';
}

// ============================================================
// API 端点定义
// ============================================================

export const apiEndpoints: ApiEndpoint[] = [
  // ====================================================================
  // 系统健康检查
  // ====================================================================
  {
    id: 'health-check',
    module: '系统',
    description: '健康检查',
    method: 'GET',
    path: '/health',
    requiresAuth: false,
    tags: ['system', 'read'],
  },
  {
    id: 'system-health',
    module: '系统',
    description: '系统详细健康状态',
    method: 'GET',
    path: '/system/health',
    requiresAuth: true,
    tags: ['system', 'read'],
  },

  // ====================================================================
  // 认证模块
  // ====================================================================
  {
    id: 'auth-login',
    module: '认证',
    description: '用户登录',
    method: 'POST',
    path: '/auth/login',
    requiresAuth: false,
    expectedStatus: 200,
    tags: ['auth', 'write'],
    body: () => {
      const { getConfig } = require('./config');
      const cfg = getConfig();
      return { email: cfg.auth.email, password: cfg.auth.password };
    },
    validate: (body) => {
      if (!body.success) return '缺少 success 字段';
      if (!body.data?.token) return '缺少 token';
      if (!body.data?.user?.id) return '缺少 user.id';
      return true;
    },
  },
  {
    id: 'auth-me',
    module: '认证',
    description: '获取当前用户信息',
    method: 'GET',
    path: '/auth/me',
    requiresAuth: true,
    tags: ['auth', 'read'],
    validate: (body) => {
      if (!body.success) return '缺少 success 字段';
      if (!body.data?.id) return '缺少 data.id';
      if (!body.data?.username) return '缺少 data.username';
      return true;
    },
  },

  // ====================================================================
  // 仪表盘模块
  // ====================================================================
  {
    id: 'dashboard-overview',
    module: '仪表盘',
    description: '全局概览',
    method: 'GET',
    path: '/dashboard/overview',
    requiresAuth: true,
    tags: ['dashboard', 'read'],
    validate: (body) => {
      if (!body.success) return '缺少 success 字段';
      if (body.data?.myTaskCount === undefined) return '缺少 myTaskCount';
      return true;
    },
  },
  {
    id: 'dashboard-portfolio',
    module: '仪表盘',
    description: '多项目组合视图',
    method: 'GET',
    path: '/dashboard/portfolio',
    requiresAuth: true,
    tags: ['dashboard', 'read'],
  },
  {
    id: 'dashboard-activity',
    module: '仪表盘',
    description: '最近活动流',
    method: 'GET',
    path: '/dashboard/activity',
    requiresAuth: true,
    queryParams: { limit: '10' },
    tags: ['dashboard', 'read'],
  },
  {
    id: 'dashboard-weekly-summary',
    module: '仪表盘',
    description: '本周工作摘要',
    method: 'GET',
    path: '/dashboard/weekly-summary',
    requiresAuth: true,
    tags: ['dashboard', 'read'],
  },

  // ====================================================================
  // 项目管理模块
  // ====================================================================
  {
    id: 'projects-list',
    module: '项目管理',
    description: '获取项目列表',
    method: 'GET',
    path: '/projects',
    requiresAuth: true,
    queryParams: { page: '1', pageSize: '10' },
    tags: ['projects', 'read'],
    validate: (body) => {
      if (!body.success) return '缺少 success 字段';
      if (!Array.isArray(body.data)) return 'data 应为数组';
      if (body.pagination === undefined) return '缺少 pagination';
      return true;
    },
  },
  {
    id: 'projects-detail',
    module: '项目管理',
    description: '获取项目详情',
    method: 'GET',
    path: '/projects/:projectId',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['projects', 'read'],
  },
  {
    id: 'projects-create',
    module: '项目管理',
    description: '创建项目',
    method: 'POST',
    path: '/projects',
    requiresAuth: true,
    expectedStatus: 201,
    body: { name: `API测试项目_${Date.now()}`, description: 'API冒烟测试自动创建' },
    tags: ['projects', 'write'],
    destructive: true,
    validate: (body) => {
      if (!body.success) return '缺少 success 字段';
      if (!body.data?.id) return '缺少 data.id';
      return true;
    },
  },
  {
    id: 'projects-dashboard',
    module: '项目管理',
    description: '项目仪表盘',
    method: 'GET',
    path: '/projects/:projectId/dashboard',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['projects', 'read'],
  },
  {
    id: 'projects-activity',
    module: '项目管理',
    description: '项目活动流',
    method: 'GET',
    path: '/projects/:projectId/activity',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    queryParams: { limit: '10' },
    tags: ['projects', 'read'],
  },

  // ====================================================================
  // 任务管理模块
  // ====================================================================
  {
    id: 'tasks-list',
    module: '任务管理',
    description: '获取项目任务列表',
    method: 'GET',
    path: '/projects/:projectId/tasks',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    queryParams: { page: '1', pageSize: '10' },
    tags: ['tasks', 'read'],
    validate: (body) => {
      if (!body.success) return '缺少 success 字段';
      if (!Array.isArray(body.data)) return 'data 应为数组';
      return true;
    },
  },
  {
    id: 'tasks-global',
    module: '任务管理',
    description: '全局任务列表',
    method: 'GET',
    path: '/tasks',
    requiresAuth: true,
    queryParams: { page: '1', pageSize: '10' },
    tags: ['tasks', 'read'],
  },
  {
    id: 'tasks-detail',
    module: '任务管理',
    description: '获取任务详情',
    method: 'GET',
    path: '/tasks/:taskId',
    requiresAuth: true,
    pathParams: { taskId: () => DynamicIds.taskId },
    tags: ['tasks', 'read'],
  },
  {
    id: 'tasks-create',
    module: '任务管理',
    description: '创建任务',
    method: 'POST',
    path: '/projects/:projectId/tasks',
    requiresAuth: true,
    expectedStatus: 201,
    pathParams: { projectId: () => DynamicIds.projectId },
    body: () => ({ title: `API测试任务_${Date.now()}`, priority: 'P2' }),
    tags: ['tasks', 'write'],
    destructive: true,
  },
  {
    id: 'tasks-activity',
    module: '任务管理',
    description: '获取任务活动日志',
    method: 'GET',
    path: '/tasks/:taskId/activity',
    requiresAuth: true,
    pathParams: { taskId: () => DynamicIds.taskId },
    tags: ['tasks', 'read'],
  },

  // ====================================================================
  // 需求管理模块
  // ====================================================================
  {
    id: 'requirements-list',
    module: '需求管理',
    description: '获取项目需求列表',
    method: 'GET',
    path: '/projects/:projectId/requirements',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['requirements', 'read'],
    validate: (body) => {
      if (!body.success) return '缺少 success 字段';
      if (!Array.isArray(body.data)) return 'data 应为数组';
      return true;
    },
  },
  {
    id: 'requirements-detail',
    module: '需求管理',
    description: '获取需求详情',
    method: 'GET',
    path: '/requirements/:requirementId',
    requiresAuth: true,
    pathParams: { requirementId: () => DynamicIds.requirementId },
    tags: ['requirements', 'read'],
  },
  {
    id: 'requirements-tree',
    module: '需求管理',
    description: '获取项目需求树',
    method: 'GET',
    path: '/projects/:projectId/requirements-tree',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['requirements', 'read'],
  },
  {
    id: 'requirements-pending',
    module: '需求管理',
    description: '获取待审核需求',
    method: 'GET',
    path: '/requirements/pending',
    requiresAuth: true,
    tags: ['requirements', 'read'],
  },

  // ====================================================================
  // Sprint 模块
  // ====================================================================
  {
    id: 'sprints-list',
    module: 'Sprint',
    description: '获取项目 Sprint 列表',
    method: 'GET',
    path: '/projects/:projectId/sprints',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['sprints', 'read'],
  },
  {
    id: 'sprints-detail',
    module: 'Sprint',
    description: '获取 Sprint 详情',
    method: 'GET',
    path: '/sprints/:sprintId',
    requiresAuth: true,
    pathParams: { sprintId: () => DynamicIds.sprintId },
    tags: ['sprints', 'read'],
  },
  {
    id: 'sprints-velocity',
    module: 'Sprint',
    description: '获取项目速度数据',
    method: 'GET',
    path: '/projects/:projectId/velocity',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['sprints', 'read'],
  },

  // ====================================================================
  // 里程碑模块
  // ====================================================================
  {
    id: 'milestones-list',
    module: '里程碑',
    description: '获取里程碑列表',
    method: 'GET',
    path: '/projects/:projectId/milestones',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['milestones', 'read'],
  },
  {
    id: 'milestones-detail',
    module: '里程碑',
    description: '获取里程碑详情',
    method: 'GET',
    path: '/milestones/:milestoneId',
    requiresAuth: true,
    pathParams: { milestoneId: () => DynamicIds.milestoneId },
    tags: ['milestones', 'read'],
  },
  {
    id: 'milestones-dependencies',
    module: '里程碑',
    description: '获取里程碑依赖关系',
    method: 'GET',
    path: '/milestones/:milestoneId/dependencies',
    requiresAuth: true,
    pathParams: { milestoneId: () => DynamicIds.milestoneId },
    tags: ['milestones', 'read'],
  },

  // ====================================================================
  // 用户管理模块
  // ====================================================================
  {
    id: 'users-list',
    module: '用户管理',
    description: '获取用户列表',
    method: 'GET',
    path: '/users',
    requiresAuth: true,
    queryParams: { page: '1', pageSize: '10' },
    tags: ['users', 'read', 'admin'],
    validate: (body) => {
      if (!body.success) return '缺少 success 字段';
      if (!Array.isArray(body.data)) return 'data 应为数组';
      return true;
    },
  },
  {
    id: 'users-profile',
    module: '用户管理',
    description: '获取当前用户完整信息',
    method: 'GET',
    path: '/users/me',
    requiresAuth: true,
    tags: ['users', 'read'],
  },
  {
    id: 'users-stats',
    module: '用户管理',
    description: '获取当前用户统计数据',
    method: 'GET',
    path: '/users/me/stats',
    requiresAuth: true,
    tags: ['users', 'read'],
  },
  {
    id: 'users-activity',
    module: '用户管理',
    description: '获取当前用户活动日志',
    method: 'GET',
    path: '/users/me/activities',
    requiresAuth: true,
    queryParams: { limit: '10' },
    tags: ['users', 'read'],
  },
  {
    id: 'users-monthly-goals',
    module: '用户管理',
    description: '获取用户月度目标',
    method: 'GET',
    path: '/users/monthly-goals',
    requiresAuth: true,
    tags: ['users', 'read'],
  },

  // ====================================================================
  // 通知模块
  // ====================================================================
  {
    id: 'notifications-list',
    module: '通知',
    description: '获取通知列表',
    method: 'GET',
    path: '/notifications',
    requiresAuth: true,
    queryParams: { page: '1', pageSize: '10' },
    tags: ['notifications', 'read'],
  },
  {
    id: 'notifications-unread-count',
    module: '通知',
    description: '获取未读通知数',
    method: 'GET',
    path: '/notifications/unread-count',
    requiresAuth: true,
    tags: ['notifications', 'read'],
  },

  // ====================================================================
  // 日历模块
  // ====================================================================
  {
    id: 'calendar-events',
    module: '日历',
    description: '获取日历事件',
    method: 'GET',
    path: '/calendar/events',
    requiresAuth: true,
    tags: ['calendar', 'read'],
  },

  // ====================================================================
  // 文件管理模块
  // ====================================================================
  {
    id: 'files-list',
    module: '文件管理',
    description: '获取项目文件列表',
    method: 'GET',
    path: '/projects/:projectId/files',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['files', 'read'],
  },

  // ====================================================================
  // Epic 模块
  // ====================================================================
  {
    id: 'epics-list',
    module: 'Epic',
    description: '获取项目 Epic 列表',
    method: 'GET',
    path: '/projects/:projectId/epics',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['epics', 'read'],
  },
  {
    id: 'epics-detail',
    module: 'Epic',
    description: '获取 Epic 详情',
    method: 'GET',
    path: '/epics/:epicId',
    requiresAuth: true,
    pathParams: { epicId: () => DynamicIds.epicId },
    tags: ['epics', 'read'],
  },

  // ====================================================================
  // 工作流模块
  // ====================================================================
  {
    id: 'workflows-list',
    module: '工作流',
    description: '获取项目工作流列表',
    method: 'GET',
    path: '/projects/:projectId/workflows',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['workflows', 'read'],
  },
  {
    id: 'workflows-detail',
    module: '工作流',
    description: '获取工作流详情',
    method: 'GET',
    path: '/workflows/:workflowId',
    requiresAuth: true,
    pathParams: { workflowId: () => DynamicIds.workflowId },
    tags: ['workflows', 'read'],
  },

  // ====================================================================
  // 团队管理模块
  // ====================================================================
  {
    id: 'teams-list',
    module: '团队管理',
    description: '获取团队列表',
    method: 'GET',
    path: '/teams',
    requiresAuth: true,
    tags: ['teams', 'read'],
  },
  {
    id: 'teams-detail',
    module: '团队管理',
    description: '更新团队信息',
    method: 'PUT',
    path: '/teams/:teamId',
    requiresAuth: true,
    pathParams: { teamId: () => DynamicIds.teamId },
    body: { name: 'API测试更新团队' },
    tags: ['teams', 'write'],
    skip: true,
    skipReason: '无GET详情端点，PUT需要有效teamId',
  },

  // ====================================================================
  // 部门管理模块
  // ====================================================================
  {
    id: 'departments-list',
    module: '部门管理',
    description: '获取部门列表',
    method: 'GET',
    path: '/departments',
    requiresAuth: true,
    tags: ['departments', 'read'],
  },
  {
    id: 'departments-detail',
    module: '部门管理',
    description: '更新部门信息',
    method: 'PUT',
    path: '/departments/:departmentId',
    requiresAuth: true,
    pathParams: { departmentId: () => DynamicIds.departmentId },
    body: { name: 'API测试更新部门' },
    tags: ['departments', 'write'],
    skip: true,
    skipReason: '无GET详情端点，PUT需要有效departmentId',
  },

  // ====================================================================
  // 角色权限模块
  // ====================================================================
  {
    id: 'roles-list',
    module: '角色权限',
    description: '获取项目角色列表',
    method: 'GET',
    path: '/projects/:projectId/roles',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['roles', 'read'],
  },
  {
    id: 'system-roles-list',
    module: '角色权限',
    description: '获取系统角色列表',
    method: 'GET',
    path: '/system-roles',
    requiresAuth: true,
    tags: ['roles', 'read'],
  },
  {
    id: 'custom-roles-list',
    module: '角色权限',
    description: '获取项目自定义角色列表',
    method: 'GET',
    path: '/projects/:projectId/roles',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['roles', 'read'],
    skip: true,
    skipReason: '与roles-list重复，同一端点',
  },

  // ====================================================================
  // 报告管理模块
  // ====================================================================
  {
    id: 'reports-list',
    module: '报告管理',
    description: '获取报告列表',
    method: 'GET',
    path: '/reports',
    requiresAuth: true,
    tags: ['reports', 'read'],
  },

  // ====================================================================
  // 工时管理模块
  // ====================================================================
  {
    id: 'time-entries-list',
    module: '工时管理',
    description: '获取我的工时记录',
    method: 'GET',
    path: '/my/time-entries',
    requiresAuth: true,
    tags: ['time', 'read'],
  },

  // ====================================================================
  // Wiki 模块
  // ====================================================================
  {
    id: 'wiki-list',
    module: 'Wiki',
    description: '获取 Wiki 页面列表',
    method: 'GET',
    path: '/projects/:projectId/wiki',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['wiki', 'read'],
  },

  // ====================================================================
  // 讨论模块
  // =====================================================================
  {
    id: 'discussions-list',
    module: '讨论',
    description: '获取项目讨论列表',
    method: 'GET',
    path: '/projects/:projectId/discussions',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['discussions', 'read'],
  },

  // ====================================================================
  // 标签管理模块
  // ====================================================================
  {
    id: 'tags-list',
    module: '标签管理',
    description: '获取项目标签列表',
    method: 'GET',
    path: '/projects/:projectId/tags',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['tags', 'read'],
  },

  // ====================================================================
  // 预算管理模块
  // ====================================================================
  {
    id: 'budgets-list',
    module: '预算管理',
    description: '获取项目预算',
    method: 'GET',
    path: '/projects/:projectId/budget',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['budgets', 'read'],
  },

  // ====================================================================
  // 风险管理模块
  // ====================================================================
  {
    id: 'risks-list',
    module: '风险管理',
    description: '获取风险列表',
    method: 'GET',
    path: '/projects/:projectId/risks',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['risks', 'read'],
  },

  // ====================================================================
  // 缺陷管理模块
  // ====================================================================
  {
    id: 'defects-list',
    module: '缺陷管理',
    description: '获取缺陷列表',
    method: 'GET',
    path: '/projects/:projectId/defects',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['defects', 'read'],
  },

  // ====================================================================
  // 发布管理模块
  // ====================================================================
  {
    id: 'releases-list',
    module: '发布管理',
    description: '获取发布列表',
    method: 'GET',
    path: '/projects/:projectId/releases',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['releases', 'read'],
  },

  // ====================================================================
  // 日报模块
  // ====================================================================
  {
    id: 'daily-reports-list',
    module: '日报',
    description: '获取日报列表',
    method: 'GET',
    path: '/daily-reports',
    requiresAuth: true,
    tags: ['daily-reports', 'read'],
  },

  // ====================================================================
  // OKR 目标模块
  // ====================================================================
  {
    id: 'objectives-list',
    module: 'OKR',
    description: '获取目标列表',
    method: 'GET',
    path: '/objectives',
    requiresAuth: true,
    tags: ['okr', 'read'],
  },

  // ====================================================================
  // 审计日志模块
  // ====================================================================
  {
    id: 'audit-logs-list',
    module: '审计日志',
    description: '获取审计日志列表',
    method: 'GET',
    path: '/audit-logs',
    requiresAuth: true,
    queryParams: { page: '1', pageSize: '10' },
    tags: ['audit', 'read', 'admin'],
  },

  // ====================================================================
  // 模板管理模块
  // ====================================================================
  {
    id: 'templates-list',
    module: '模板管理',
    description: '获取模板列表',
    method: 'GET',
    path: '/templates',
    requiresAuth: true,
    tags: ['templates', 'read'],
  },
  {
    id: 'project-templates-list',
    module: '模板管理',
    description: '获取项目模板列表',
    method: 'GET',
    path: '/project-templates',
    requiresAuth: true,
    tags: ['templates', 'read'],
  },
  {
    id: 'task-templates-list',
    module: '模板管理',
    description: '获取任务模板列表',
    method: 'GET',
    path: '/task-templates',
    requiresAuth: true,
    tags: ['templates', 'read'],
  },

  // ====================================================================
  // 用户偏好模块
  // ====================================================================
  {
    id: 'preferences-get',
    module: '用户偏好',
    description: '获取用户偏好设置',
    method: 'GET',
    path: '/users/me/preferences',
    requiresAuth: true,
    tags: ['preferences', 'read'],
  },

  // ====================================================================
  // 方案管理模块
  // =====================================================================
  {
    id: 'schemes-list',
    module: '方案管理',
    description: '获取项目方案列表',
    method: 'GET',
    path: '/projects/:projectId/schemes',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['schemes', 'read'],
  },

  // ====================================================================
  // 自定义字段模块
  // ====================================================================
  {
    id: 'custom-fields-list',
    module: '自定义字段',
    description: '获取项目自定义字段列表',
    method: 'GET',
    path: '/projects/:projectId/custom-fields',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['custom-fields', 'read'],
  },

  // ====================================================================
  // 保存视图模块
  // ====================================================================
  {
    id: 'saved-views-list',
    module: '保存视图',
    description: '获取保存视图列表',
    method: 'GET',
    path: '/saved-views',
    requiresAuth: true,
    tags: ['saved-views', 'read'],
  },

  // ====================================================================
  // 回收站模块
  // ====================================================================
  {
    id: 'trash-list',
    module: '回收站',
    description: '获取回收站列表',
    method: 'GET',
    path: '/trash',
    requiresAuth: true,
    tags: ['trash', 'read'],
  },

  // ====================================================================
  // 搜索模块
  // ====================================================================
  {
    id: 'search-global',
    module: '搜索',
    description: '全局搜索',
    method: 'GET',
    path: '/search',
    requiresAuth: true,
    queryParams: { q: 'test', page: '1', pageSize: '10' },
    tags: ['search', 'read'],
  },

  // ====================================================================
  // 数据分析模块
  // ====================================================================
  {
    id: 'analytics-overview',
    module: '数据分析',
    description: '分析摘要',
    method: 'GET',
    path: '/analytics/summary',
    requiresAuth: true,
    tags: ['analytics', 'read'],
  },

  // ====================================================================
  // 备份管理模块
  // ====================================================================
  {
    id: 'backup-list',
    module: '备份管理',
    description: '获取系统备份列表',
    method: 'GET',
    path: '/system/backup',
    requiresAuth: true,
    tags: ['backup', 'read', 'admin'],
  },
  {
    id: 'backup-schedule-get',
    module: '备份管理',
    description: '获取备份计划',
    method: 'GET',
    path: '/admin/backup-schedule',
    requiresAuth: true,
    tags: ['backup', 'read', 'admin'],
  },

  // ====================================================================
  // 审批模块
  // ====================================================================
  {
    id: 'approvals-list',
    module: '审批',
    description: '获取审批列表',
    method: 'GET',
    path: '/approvals',
    requiresAuth: true,
    tags: ['approvals', 'read'],
  },
  {
    id: 'approval-records-list',
    module: '审批',
    description: '获取审批记录列表',
    method: 'GET',
    path: '/approval-records',
    requiresAuth: true,
    tags: ['approvals', 'read'],
  },

  // ====================================================================
  // 自动化规则模块
  // ====================================================================
  {
    id: 'automation-rules-list',
    module: '自动化规则',
    description: '获取自动化规则列表',
    method: 'GET',
    path: '/automation-rules',
    requiresAuth: true,
    tags: ['automation', 'read'],
  },

  // ====================================================================
  // 资源负载模块
  // ====================================================================
  {
    id: 'resource-load',
    module: '资源负载',
    description: '获取项目资源负载数据',
    method: 'GET',
    path: '/projects/:projectId/resource-load',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['resource', 'read'],
  },

  // ====================================================================
  // API Key 模块
  // ====================================================================
  {
    id: 'api-keys-list',
    module: 'API Key',
    description: '获取 API Key 列表',
    method: 'GET',
    path: '/users/me/api-keys',
    requiresAuth: true,
    tags: ['api-keys', 'read'],
  },

  // ====================================================================
  // 集成配置模块
  // ====================================================================
  {
    id: 'integrations-list',
    module: '集成配置',
    description: '获取集成配置列表',
    method: 'GET',
    path: '/projects/:projectId/integrations',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['integrations', 'read'],
  },

  // ====================================================================
  // 邮件配置模块
  // ====================================================================
  {
    id: 'smtp-config-get',
    module: '邮件配置',
    description: '获取 SMTP 配置',
    method: 'GET',
    path: '/admin/smtp-config',
    requiresAuth: true,
    tags: ['smtp', 'read', 'admin'],
  },

  // ====================================================================
  // OAuth 配置模块
  // ====================================================================
  {
    id: 'oauth-config-get',
    module: 'OAuth',
    description: '获取 OAuth 配置',
    method: 'GET',
    path: '/admin/oauth-config',
    requiresAuth: true,
    tags: ['oauth', 'read', 'admin'],
  },

  // ====================================================================
  // 跨项目视图模块
  // ====================================================================
  {
    id: 'cross-project',
    module: '跨项目',
    description: '跨项目任务视图',
    method: 'GET',
    path: '/cross-project/tasks',
    requiresAuth: true,
    tags: ['cross-project', 'read'],
  },

  // ====================================================================
  // 基线管理模块
  // ====================================================================
  {
    id: 'baselines-list',
    module: '基线管理',
    description: '获取基线列表',
    method: 'GET',
    path: '/projects/:projectId/baselines',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['baselines', 'read'],
  },

  // ====================================================================
  // 测试管理模块
  // ====================================================================
  {
    id: 'tests-list',
    module: '测试管理',
    description: '获取项目测试计划列表',
    method: 'GET',
    path: '/projects/:projectId/test-plans',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['tests', 'read'],
  },

  // ====================================================================
  // Webhook 模块
  // ====================================================================
  {
    id: 'incoming-webhooks-list',
    module: 'Webhook',
    description: '获取项目 Webhook Token',
    method: 'POST',
    path: '/projects/:projectId/webhook-token',
    requiresAuth: true,
    pathParams: { projectId: () => DynamicIds.projectId },
    tags: ['webhooks', 'write'],
    skip: true,
    skipReason: '无GET列表端点，POST创建需要有效projectId',
  },

  // ====================================================================
  // 仪表盘小部件模块
  // ====================================================================
  {
    id: 'dashboard-widgets',
    module: '仪表盘',
    description: '获取仪表盘小部件配置',
    method: 'GET',
    path: '/users/me/dashboard-widgets',
    requiresAuth: true,
    tags: ['dashboard', 'read'],
  },
];

// ============================================================
// 端点查询辅助函数
// ============================================================

/**
 * 按模块筛选端点
 */
export function getEndpointsByModule(module: string): ApiEndpoint[] {
  return apiEndpoints.filter((ep) => ep.module === module);
}

/**
 * 按标签筛选端点
 */
export function getEndpointsByTag(tag: string): ApiEndpoint[] {
  return apiEndpoints.filter((ep) => ep.tags?.includes(tag));
}

/**
 * 获取所有需要认证的端点
 */
export function getAuthRequiredEndpoints(): ApiEndpoint[] {
  return apiEndpoints.filter((ep) => ep.requiresAuth);
}

/**
 * 获取所有公开端点（不需要认证）
 */
export function getPublicEndpoints(): ApiEndpoint[] {
  return apiEndpoints.filter((ep) => !ep.requiresAuth);
}

/**
 * 获取所有启用的端点（未被 skip 的）
 */
export function getActiveEndpoints(): ApiEndpoint[] {
  return apiEndpoints.filter((ep) => !ep.skip);
}

/**
 * 获取端点统计信息
 */
export function getEndpointStats() {
  const active = getActiveEndpoints();
  const modules = new Set(active.map((ep) => ep.module));
  const methods: Record<string, number> = {};
  for (const ep of active) {
    methods[ep.method] = (methods[ep.method] || 0) + 1;
  }
  return {
    total: apiEndpoints.length,
    active: active.length,
    skipped: apiEndpoints.length - active.length,
    modules: modules.size,
    methods,
  };
}