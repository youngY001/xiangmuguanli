import prisma from '../config/database';

/**
 * 系统默认状态定义（向后兼容）
 * 当项目没有自定义工作流时，始终使用这些默认状态
 */
export const DEFAULT_STATUSES = {
  todo: { name: 'todo', label: '待办', color: '#8c8c8c' },
  in_progress: { name: 'in_progress', label: '进行中', color: '#1677ff' },
  done: { name: 'done', label: '已完成', color: '#52c41a' },
  blocked: { name: 'blocked', label: '已阻塞', color: '#ff4d4f' },
} as const;

/**
 * 默认状态转换规则：
 * todo → in_progress → done（正向流转）
 * in_progress → blocked → todo（阻塞路径）
 */
const DEFAULT_TRANSITIONS = [
  { from: 'todo', to: 'in_progress' },
  { from: 'in_progress', to: 'done' },
  { from: 'in_progress', to: 'blocked' },
  { from: 'blocked', to: 'in_progress' },
  { from: 'blocked', to: 'todo' },
];

/**
 * 确保项目存在默认任务工作流
 * 在 server 启动时或新建项目时调用
 */
export async function ensureDefaultWorkflow(projectId: string): Promise<void> {
  // 检查是否已有默认工作流
  const existing = await prisma.workflow.findFirst({
    where: {
      projectId,
      entityType: 'task',
      isDefault: true,
    },
  });

  if (existing) {return;}

  // 创建默认工作流（含状态和转换）
  const stateEntries = Object.entries(DEFAULT_STATUSES);

  await prisma.workflow.create({
    data: {
      projectId,
      name: '默认任务工作流',
      entityType: 'task',
      isDefault: true,
      states: {
        create: stateEntries.map(([key, config], index) => ({
          name: key,
          color: config.color,
          sortOrder: index,
        })),
      },
    },
  });

  // 查询刚创建的工作流以获取 state IDs
  const workflow = await prisma.workflow.findFirst({
    where: {
      projectId,
      entityType: 'task',
      isDefault: true,
    },
    include: { states: true },
  });

  if (!workflow) {return;}

  const stateMap = new Map(workflow.states.map((s) => [s.name, s.id]));

  // 创建默认转换
  const transitionData = DEFAULT_TRANSITIONS
    .filter((t) => stateMap.has(t.from) && stateMap.has(t.to))
    .map((t) => ({
      workflowId: workflow.id,
      fromStateId: stateMap.get(t.from)!,
      toStateId: stateMap.get(t.to)!,
    }));

  if (transitionData.length > 0) {
    await prisma.workflowTransition.createMany({ data: transitionData });
  }
}