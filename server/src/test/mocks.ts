/**
 * 共享测试 mock 工厂
 * 为 jest.mock 提供包含所有常用 prisma 方法的 mock 对象
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createMockFn(): any {
  const fn = jest.fn();
  return fn;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createPrismaMock(): Record<string, any> {
  const mock: Record<string, any> = {};

  // 通用 CRUD
  const models = [
    'user', 'task', 'project', 'requirement', 'notification',
    'auditLog', 'taskAssignee', 'taskDependency', 'taskComment',
    'workflow', 'milestone', 'sprint', 'tag', 'fileRecord',
    'apiKey', 'comment',
    'risk', 'defect', 'release', 'objective', 'keyResult',
    'wikiPage', 'wikiVersion',
    'userSystemRole', 'systemRole', 'systemPermission',
    'memberRole', 'customRole',
  ];

  for (const model of models) {
    mock[model] = {
      findFirst: createMockFn(),
      findUnique: createMockFn(),
      findMany: createMockFn(),
      create: createMockFn(),
      createMany: createMockFn(),
      update: createMockFn(),
      updateMany: createMockFn(),
      delete: createMockFn(),
      deleteMany: createMockFn(),
      count: createMockFn(),
      upsert: createMockFn(),
    };
  }

  // $transaction
  mock.$transaction = createMockFn();

  return mock;
}