import { PrismaClient, SystemModule } from '@prisma/client';

const prisma = new PrismaClient();

// 权限模块映射 - 用于关联现有功能
const MODULE_MAPPING: Record<string, SystemModule> = {
  'Project': SystemModule.PROJECT_MANAGEMENT,
  'Requirement': SystemModule.REQUIREMENT_MANAGEMENT,
  'Task': SystemModule.TASK_MANAGEMENT,
  'Milestone': SystemModule.MILESTONE_MANAGEMENT,
  'Sprint': SystemModule.SPRINT_MANAGEMENT,
  'Wiki': SystemModule.WIKI_MANAGEMENT,
  'Report': SystemModule.REPORT_MANAGEMENT,
  'User': SystemModule.USER_MANAGEMENT,
  'Workflow': SystemModule.WORKFLOW_MANAGEMENT,
  'File': SystemModule.FILE_MANAGEMENT,
  'Budget': SystemModule.BUDGET_MANAGEMENT,
  'Risk': SystemModule.RISK_MANAGEMENT,
  'Defect': SystemModule.DEFECT_MANAGEMENT,
  'Release': SystemModule.RELEASE_MANAGEMENT,
  'Objective': SystemModule.OKR_MANAGEMENT,
  'TestPlan': SystemModule.TEST_MANAGEMENT,
  'Scheme': SystemModule.SCHEME_MANAGEMENT,
};

async function main() {
  console.log('🚀 开始初始化系统权限...');

  // 1. 创建所有系统权限
  const allModules = Object.values(SystemModule);
  const allActions = ['read', 'create', 'update', 'delete', 'manage'];

  const permissionData: Array<{ module: SystemModule; action: string; name: string; description?: string }> = [];

  for (const module of allModules) {
    const moduleName = module.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    
    for (const action of allActions) {
      const actionName = {
        'read': '查看',
        'create': '创建',
        'update': '编辑',
        'delete': '删除',
        'manage': '管理'
      }[action] || action;

      permissionData.push({
        module,
        action,
        name: `${actionName}${moduleName}`,
        description: `可以${actionName}${moduleName}相关功能`
      });
    }
  }

  // 批量创建权限
  const createdPermissions: any[] = [];
  for (const perm of permissionData) {
    const existing = await prisma.systemPermission.findUnique({
      where: { module_action: { module: perm.module, action: perm.action } }
    });
    
    if (!existing) {
      const p = await prisma.systemPermission.create({ data: perm });
      createdPermissions.push(p);
      console.log(`✅ 创建权限: ${perm.name}`);
    }
  }

  console.log(`\n📊 共创建 ${createdPermissions.length} 个新权限`);

  // 2. 创建系统预设角色
  const systemRoles = [
    {
      name: '超级管理员',
      description: '拥有系统所有权限',
      isSystem: true,
      permissions: allModules.flatMap(module => allActions.map(action => ({ module, action })))
    },
    {
      name: '项目经理',
      description: '可以管理项目、任务、里程碑等',
      isSystem: true,
      permissions: [
        { module: SystemModule.PROJECT_MANAGEMENT, action: 'manage' },
        { module: SystemModule.REQUIREMENT_MANAGEMENT, action: 'manage' },
        { module: SystemModule.TASK_MANAGEMENT, action: 'manage' },
        { module: SystemModule.MILESTONE_MANAGEMENT, action: 'manage' },
        { module: SystemModule.SPRINT_MANAGEMENT, action: 'manage' },
        { module: SystemModule.WIKI_MANAGEMENT, action: 'manage' },
        { module: SystemModule.REPORT_MANAGEMENT, action: 'manage' },
        { module: SystemModule.FILE_MANAGEMENT, action: 'manage' },
        { module: SystemModule.CALENDAR, action: 'read' },
        { module: SystemModule.DASHBOARD, action: 'read' },
        { module: SystemModule.ANALYTICS, action: 'read' },
        { module: SystemModule.DISCUSSIONS, action: 'manage' },
        { module: SystemModule.BUDGET_MANAGEMENT, action: 'manage' },
        { module: SystemModule.RISK_MANAGEMENT, action: 'manage' },
        { module: SystemModule.DEFECT_MANAGEMENT, action: 'manage' },
        { module: SystemModule.RELEASE_MANAGEMENT, action: 'manage' },
        { module: SystemModule.OKR_MANAGEMENT, action: 'manage' },
        { module: SystemModule.TEST_MANAGEMENT, action: 'manage' },
        { module: SystemModule.SCHEME_MANAGEMENT, action: 'manage' },
        { module: SystemModule.WORKFLOW_MANAGEMENT, action: 'manage' },
        { module: SystemModule.TAG_MANAGEMENT, action: 'manage' },
        { module: SystemModule.APPROVAL_CENTER, action: 'manage' },
        { module: SystemModule.DAILY_REPORT, action: 'manage' },
        { module: SystemModule.TRASH, action: 'manage' },
      ]
    },
    {
      name: '开发工程师',
      description: '可以查看和编辑任务、需求等',
      isSystem: true,
      permissions: [
        { module: SystemModule.PROJECT_MANAGEMENT, action: 'read' },
        { module: SystemModule.REQUIREMENT_MANAGEMENT, action: 'read' },
        { module: SystemModule.TASK_MANAGEMENT, action: 'manage' },
        { module: SystemModule.MILESTONE_MANAGEMENT, action: 'read' },
        { module: SystemModule.SPRINT_MANAGEMENT, action: 'read' },
        { module: SystemModule.WIKI_MANAGEMENT, action: 'manage' },
        { module: SystemModule.FILE_MANAGEMENT, action: 'manage' },
        { module: SystemModule.CALENDAR, action: 'read' },
        { module: SystemModule.DASHBOARD, action: 'read' },
        { module: SystemModule.DISCUSSIONS, action: 'manage' },
        { module: SystemModule.SCHEME_MANAGEMENT, action: 'manage' },
        { module: SystemModule.DAILY_REPORT, action: 'manage' },
        { module: SystemModule.TRASH, action: 'read' },
      ]
    },
    {
      name: '测试工程师',
      description: '可以管理测试用例、缺陷等',
      isSystem: true,
      permissions: [
        { module: SystemModule.PROJECT_MANAGEMENT, action: 'read' },
        { module: SystemModule.REQUIREMENT_MANAGEMENT, action: 'read' },
        { module: SystemModule.TASK_MANAGEMENT, action: 'read' },
        { module: SystemModule.MILESTONE_MANAGEMENT, action: 'read' },
        { module: SystemModule.TEST_MANAGEMENT, action: 'manage' },
        { module: SystemModule.DEFECT_MANAGEMENT, action: 'manage' },
        { module: SystemModule.WIKI_MANAGEMENT, action: 'read' },
        { module: SystemModule.FILE_MANAGEMENT, action: 'manage' },
        { module: SystemModule.CALENDAR, action: 'read' },
        { module: SystemModule.DASHBOARD, action: 'read' },
        { module: SystemModule.DISCUSSIONS, action: 'manage' },
        { module: SystemModule.SCHEME_MANAGEMENT, action: 'read' },
        { module: SystemModule.DAILY_REPORT, action: 'manage' },
      ]
    },
    {
      name: '观察者',
      description: '只能查看相关内容',
      isSystem: true,
      permissions: allModules.map(module => ({ module, action: 'read' }))
    }
  ];

  for (const roleData of systemRoles) {
    let role = await prisma.systemRole.findUnique({
      where: { name: roleData.name }
    });

    if (!role) {
      role = await prisma.systemRole.create({
        data: {
          name: roleData.name,
          description: roleData.description,
          isSystem: roleData.isSystem
        }
      });
      console.log(`\n✅ 创建角色: ${roleData.name}`);
    } else {
      console.log(`\nℹ️  角色已存在: ${roleData.name}`);
    }

    // 获取或创建权限并关联到角色
    for (const permDef of roleData.permissions) {
      const permission = await prisma.systemPermission.findUnique({
        where: { module_action: { module: permDef.module, action: permDef.action } }
      });

      if (permission) {
        await prisma.systemRolePermission.upsert({
          where: {
            systemRoleId_systemPermissionId: {
              systemRoleId: role.id,
              systemPermissionId: permission.id
            }
          },
          create: {
            systemRoleId: role.id,
            systemPermissionId: permission.id
          },
          update: {}
        });
      }
    }

    console.log(`   已配置 ${roleData.permissions.length} 个权限`);
  }

  console.log('\n🎉 权限系统初始化完成！');
}

main()
  .catch((e) => {
    console.error('❌ 初始化失败:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
