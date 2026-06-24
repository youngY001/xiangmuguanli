import { Request, Response, NextFunction } from 'express';
import { PrismaClient, SystemModule } from '@prisma/client';
import prisma from '../config/database';
import logger from '../config/logger';

const prismaClient = prisma as PrismaClient;

const SUBJECT_TO_MODULE: Record<string, SystemModule> = {
  'Project': SystemModule.PROJECT_MANAGEMENT,
  'Requirement': SystemModule.REQUIREMENT_MANAGEMENT,
  'Task': SystemModule.TASK_MANAGEMENT,
  'Milestone': SystemModule.MILESTONE_MANAGEMENT,
  'Sprint': SystemModule.SPRINT_MANAGEMENT,
  'Wiki': SystemModule.WIKI_MANAGEMENT,
  'Report': SystemModule.REPORT_MANAGEMENT,
  'User': SystemModule.USER_MANAGEMENT,
  'Role': SystemModule.ROLE_MANAGEMENT,
  'Workflow': SystemModule.WORKFLOW_MANAGEMENT,
  'File': SystemModule.FILE_MANAGEMENT,
  'Budget': SystemModule.BUDGET_MANAGEMENT,
  'Risk': SystemModule.RISK_MANAGEMENT,
  'Defect': SystemModule.DEFECT_MANAGEMENT,
  'Release': SystemModule.RELEASE_MANAGEMENT,
  'Objective': SystemModule.OKR_MANAGEMENT,
  'TestPlan': SystemModule.TEST_MANAGEMENT,
  'Tag': SystemModule.TAG_MANAGEMENT,
  'Scheme': SystemModule.SCHEME_MANAGEMENT,
  'Discussion': SystemModule.DISCUSSIONS,
  'all': SystemModule.PROJECT_MANAGEMENT,
};

const PROJECT_PERMISSION_MAP: Record<string, string[]> = {
  'create,Project': ['create_project'],
  'update,Project': ['update_project'],
  'delete,Project': ['delete_project'],
  'manage,Project': ['create_project', 'update_project', 'delete_project', 'manage_members'],
  'create,Requirement': ['create_requirement'],
  'update,Requirement': ['update_requirement'],
  'delete,Requirement': ['delete_requirement'],
  'manage,Requirement': ['create_requirement', 'update_requirement', 'delete_requirement', 'review_requirement'],
  'create,Task': ['create_task'],
  'update,Task': ['update_task'],
  'delete,Task': ['delete_task'],
  'manage,Task': ['create_task', 'update_task', 'delete_task', 'assign_task', 'manage_task_tags'],
  'create,Milestone': ['create_milestone'],
  'update,Milestone': ['update_milestone'],
  'delete,Milestone': ['delete_milestone'],
  'manage,Milestone': ['create_milestone', 'update_milestone', 'delete_milestone'],
  'create,Sprint': ['create_sprint'],
  'update,Sprint': ['update_sprint'],
  'delete,Sprint': ['delete_sprint'],
  'manage,Sprint': ['create_sprint', 'update_sprint', 'delete_sprint'],
  'create,Risk': ['create_risk'],
  'update,Risk': ['update_risk'],
  'delete,Risk': ['delete_risk'],
  'manage,Risk': ['create_risk', 'update_risk', 'delete_risk'],
  'create,Defect': ['create_defect'],
  'update,Defect': ['update_defect'],
  'delete,Defect': ['delete_defect'],
  'manage,Defect': ['create_defect', 'update_defect', 'delete_defect'],
  'create,Release': ['create_release'],
  'update,Release': ['update_release'],
  'delete,Release': ['delete_release'],
  'manage,Release': ['create_release', 'update_release', 'delete_release'],
  'create,Objective': ['create_objective'],
  'update,Objective': ['update_objective'],
  'delete,Objective': ['delete_objective'],
  'manage,Objective': ['create_objective', 'update_objective', 'delete_objective'],
  'create,Wiki': ['create_wiki'],
  'update,Wiki': ['update_wiki'],
  'delete,Wiki': ['delete_wiki'],
  'manage,Wiki': ['create_wiki', 'update_wiki', 'delete_wiki'],
  'create,File': ['create_file'],
  'update,File': ['update_file'],
  'delete,File': ['delete_file'],
  'manage,File': ['create_file', 'update_file', 'delete_file'],
  'create,Budget': ['create_budget'],
  'update,Budget': ['update_budget'],
  'delete,Budget': ['delete_budget'],
  'manage,Budget': ['create_budget', 'update_budget', 'delete_budget'],
  'create,TestPlan': ['create_test_plan'],
  'update,TestPlan': ['update_test_plan'],
  'delete,TestPlan': ['delete_test_plan'],
  'manage,TestPlan': ['create_test_plan', 'update_test_plan', 'delete_test_plan'],
  'create,Scheme': ['create_scheme'],
  'update,Scheme': ['update_scheme'],
  'delete,Scheme': ['delete_scheme'],
  'manage,Scheme': ['create_scheme', 'update_scheme', 'delete_scheme'],
  'create,Discussion': ['create_discussion'],
  'update,Discussion': ['update_discussion'],
  'delete,Discussion': ['delete_discussion'],
  'manage,Discussion': ['create_discussion', 'update_discussion', 'delete_discussion'],
};

let permissionCache = new Map<string, Set<string>>();
let cacheExpiry = 0;
const CACHE_TTL_MS = 30000;

async function getCachedUserPermissions(userId: string): Promise<Set<string>> {
  const now = Date.now();
  if (now < cacheExpiry) {
    const cached = permissionCache.get(userId);
    if (cached) return cached;
  }

  const userRoles = await prismaClient.userSystemRole.findMany({
    where: { userId },
    include: {
      systemRole: {
        include: { permissions: { include: { systemPermission: true } } }
      }
    }
  });

  const perms = new Set<string>();
  for (const ur of userRoles) {
    for (const rp of ur.systemRole.permissions) {
      perms.add(`${rp.systemPermission.module}:${rp.systemPermission.action}`);
    }
  }

  permissionCache.set(userId, perms);
  cacheExpiry = now + CACHE_TTL_MS;

  if (permissionCache.size > 1000) {
    permissionCache.clear();
  }

  return perms;
}

async function checkSystemPermission(
  userId: string,
  module: SystemModule,
  action: string
): Promise<boolean> {
  const perms = await getCachedUserPermissions(userId);
  return perms.has(`${module}:${action}`) || perms.has(`${module}:manage`);
}

async function checkProjectPermission(
  userId: string,
  projectId: string,
  subject: string,
  action: string
): Promise<boolean> {
  const memberRole = await prismaClient.memberRole.findFirst({
    where: { userId, projectId },
    include: { customRole: true }
  });

  if (!memberRole?.customRole) return false;

  const customPerms = memberRole.customRole.permissions as string[];
  const required = PROJECT_PERMISSION_MAP[`${action},${subject}`] || [];

  return required.some(p => customPerms.includes(p));
}

export function authorize(
  action: string,
  subject: string,
  options: { requireProjectMember?: boolean; allowProjectOnly?: boolean } = {}
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { message: '请先登录' },
      });
      return;
    }

    const userId = req.user.id;
    const module = SUBJECT_TO_MODULE[subject] || SystemModule.PROJECT_MANAGEMENT;

    try {
      // 第一优先级：系统角色权限（全局）
      const hasSystemPerm = await checkSystemPermission(userId, module, action);
      if (hasSystemPerm) {
        next();
        return;
      }

      // 第二优先级：项目角色权限（仅项目内操作时检查）
      const projectId = req.params.projectId || req.body.projectId;
      if ((options.requireProjectMember || options.allowProjectOnly) && projectId) {
        const hasProjectPerm = await checkProjectPermission(userId, projectId, subject, action);
        if (hasProjectPerm) {
          next();
          return;
        }
      }

      res.status(403).json({
        success: false,
        error: { message: '您没有执行此操作的权限' },
      });
    } catch (error) {
      logger.error({ err: error }, '[Authorize] 权限检查异常');
      res.status(500).json({
        success: false,
        error: { message: '权限检查失败' },
      });
    }
  };
}

export async function getUserAccessModules(userId: string): Promise<SystemModule[]> {
  const perms = await getCachedUserPermissions(userId);
  const modules = new Set<SystemModule>();

  for (const p of perms) {
    const [mod] = p.split(':');
    modules.add(mod as SystemModule);
  }

  return Array.from(modules);
}

export async function getUserPermissions(userId: string) {
  const perms = await getCachedUserPermissions(userId);
  return Array.from(perms);
}
