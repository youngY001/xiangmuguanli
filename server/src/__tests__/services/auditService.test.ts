/**
 * 审计服务单元测试
 */

// Mock prisma
jest.mock('../../config/database', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createPrismaMock } = require('../../test/mocks');
  return { __esModule: true, default: createPrismaMock() };
});

import { logAudit, diffChanges } from '../../services/auditService';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const prisma = require('../../config/database').default;

describe('AuditService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============================================================
  // diffChanges
  // ============================================================
  describe('diffChanges', () => {
    it('应该正确计算两个对象的变更差异', () => {
      const oldData = { title: '旧标题', status: 'todo', priority: 'P2' };
      const newData = { title: '新标题', status: 'in_progress', priority: 'P2' };

      const changes = diffChanges(oldData, newData);

      expect(changes).toHaveProperty('title');
      expect(changes.title).toEqual({ from: '旧标题', to: '新标题' });
      expect(changes).toHaveProperty('status');
      expect(changes.status).toEqual({ from: 'todo', to: 'in_progress' });
      expect(changes).not.toHaveProperty('priority');
    });

    it('应该排除 updatedAt/createdAt 字段', () => {
      const oldData = { title: 'A', updatedAt: '2024-01-01', createdAt: '2024-01-01' };
      const newData = { title: 'A', updatedAt: '2024-02-02', createdAt: '2024-01-01' };

      const changes = diffChanges(oldData, newData);

      expect(changes).not.toHaveProperty('updatedAt');
      expect(changes).not.toHaveProperty('createdAt');
    });

    it('无变更时应返回空对象', () => {
      const oldData = { title: 'A', status: 'todo' };
      const newData = { title: 'A', status: 'todo' };

      const changes = diffChanges(oldData, newData);

      expect(Object.keys(changes)).toHaveLength(0);
    });

    it('支持自定义排除字段', () => {
      const oldData = { title: 'A', customField: 'old' };
      const newData = { title: 'A', customField: 'new' };

      const changes = diffChanges(oldData, newData, ['customField']);

      expect(changes).not.toHaveProperty('customField');
    });

    it('应正确处理嵌套对象的差异', () => {
      const oldData = { config: { a: 1, b: 2 } };
      const newData = { config: { a: 1, b: 3 } };

      const changes = diffChanges(oldData, newData);

      expect(changes).toHaveProperty('config');
      expect(changes.config.from).toEqual({ a: 1, b: 2 });
      expect(changes.config.to).toEqual({ a: 1, b: 3 });
    });
  });

  // ============================================================
  // logAudit
  // ============================================================
  describe('logAudit', () => {
    it('应该创建审计日志记录', async () => {
      prisma.auditLog.create.mockResolvedValue({ id: 'audit-001' });

      await logAudit({
        userId: 'user-001',
        action: 'CREATE',
        entityType: 'task',
        entityId: 'task-001',
        entityName: '测试任务',
        projectId: 'proj-001',
      });

      expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-001',
            action: 'CREATE',
            entityType: 'task',
            entityId: 'task-001',
            entityName: '测试任务',
            projectId: 'proj-001',
          }),
        }),
      );
    });

    it('logAudit 写入失败时不应抛出异常', async () => {
      prisma.auditLog.create.mockRejectedValue(new Error('DB write failed'));

      // logAudit 内部捕获异常，不应向外抛出
      await expect(
        logAudit({
          userId: 'user-001',
          action: 'DELETE',
          entityType: 'project',
          entityId: 'proj-001',
        }),
      ).resolves.toBeUndefined();
    });

    it('应正确提取 req 中的 IP 和 User-Agent', async () => {
      prisma.auditLog.create.mockResolvedValue({ id: 'audit-002' });

      const mockReq = {
        ip: '192.168.1.1',
        socket: { remoteAddress: '10.0.0.1' },
        headers: { 'user-agent': 'JestTestAgent/1.0' },
      } as any;

      await logAudit({
        userId: 'user-001',
        action: 'UPDATE',
        entityType: 'task',
        entityId: 'task-001',
        req: mockReq,
      });

      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            ipAddress: '192.168.1.1',
            userAgent: 'JestTestAgent/1.0',
          }),
        }),
      );
    });

    it('应正确存储 changes 字段', async () => {
      prisma.auditLog.create.mockResolvedValue({ id: 'audit-003' });

      await logAudit({
        userId: 'user-001',
        action: 'UPDATE',
        entityType: 'task',
        entityId: 'task-001',
        changes: { title: { from: '旧', to: '新' } },
      });

      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            changes: { title: { from: '旧', to: '新' } },
          }),
        }),
      );
    });
  });
});