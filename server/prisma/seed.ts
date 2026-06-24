/// <reference types="node" />
import { PrismaClient, SystemModule } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { seedMESReportingPlan } from './seed-mes-reporting-plan';

const prisma = new PrismaClient();

async function initPermissions() {
  console.log('🚀 开始初始化系统权限...');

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

  const createdPermissions: any[] = [];
  for (const perm of permissionData) {
    const existing = await prisma.systemPermission.findUnique({
      where: { module_action: { module: perm.module, action: perm.action } }
    });

    if (!existing) {
      const p = await prisma.systemPermission.create({ data: perm });
      createdPermissions.push(p);
    }
  }

  console.log(`  系统权限: ${createdPermissions.length} 个新权限创建`);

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

  const createdRoles: any[] = [];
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
      createdRoles.push(role);
    }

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
  }

  console.log(`  系统角色: ${createdRoles.length} 个新角色创建`);
  console.log('✅ 系统权限初始化完成\n');
}

async function main() {
  console.log('========================================');
  console.log('开始清理和初始化数据库...');
  console.log('========================================\n');

  console.log('Cleaning existing seed data...');

  // ========== 完整删除顺序 ==========
  // 从最外层开始
  await prisma.integration.deleteMany();
  await prisma.schemeReview.deleteMany();
  await prisma.schemeAssociation.deleteMany();
  await prisma.schemeFlowchart.deleteMany();
  await prisma.schemeVersion.deleteMany();
  await prisma.scheme.deleteMany();
  await prisma.approvalRecord.deleteMany();
  await prisma.risk.deleteMany();
  await prisma.defect.deleteMany();
  await prisma.release.deleteMany();
  await prisma.objective.deleteMany();
  await prisma.team.deleteMany();
  await prisma.department.deleteMany();
  
  await prisma.taskTemplate.deleteMany();
  await prisma.compiledReport.deleteMany();
  await prisma.dailyReport.deleteMany();
  await prisma.testExecution.deleteMany();
  await prisma.testCase.deleteMany();
  await prisma.testPlan.deleteMany();
  await prisma.savedView.deleteMany();

  await prisma.workflowTransition.deleteMany();
  await prisma.workflowState.deleteMany();
  await prisma.workflow.deleteMany();
  await prisma.taskTag.deleteMany();
  await prisma.taskDependency.deleteMany();
  await prisma.taskComment.deleteMany();
  await prisma.taskAssignee.deleteMany();
  await prisma.timeEntry.deleteMany();
  await prisma.fileRecord.deleteMany();
  await prisma.task.deleteMany();
  await prisma.requirement.deleteMany();
  await prisma.epic.deleteMany();
  await prisma.milestone.deleteMany();
  await prisma.sprint.deleteMany();
  await prisma.discussionReply.deleteMany();
  await prisma.discussion.deleteMany();
  await prisma.wikiVersion.deleteMany();
  await prisma.wikiPage.deleteMany();
  await prisma.costEntry.deleteMany();
  await prisma.budget.deleteMany();
  await prisma.report.deleteMany();
  await prisma.reportTemplate.deleteMany();
  await prisma.projectTemplate.deleteMany();
  await prisma.memberRole.deleteMany();
  await prisma.customRole.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.project.deleteMany();
  await prisma.tag.deleteMany();
  await prisma.apiKey.deleteMany();
  await prisma.dashboardWidget.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.userSystemRole.deleteMany();
  await prisma.systemRolePermission.deleteMany();
  await prisma.systemRole.deleteMany();
  await prisma.systemPermission.deleteMany();
  await prisma.user.deleteMany();

  await initPermissions();

  // ========== 用户 ==========
  const passwords = {
    admin: await bcrypt.hash('admin123', 10),
    manager: await bcrypt.hash('manager123', 10),
    dev: await bcrypt.hash('dev123', 10),
  };

  const admin = await prisma.user.create({
    data: { email: 'admin@pm.com', username: '超级管理员', password: passwords.admin, role: 'admin' },
  });
  const manager = await prisma.user.create({
    data: { email: 'manager@pm.com', username: '项目经理', password: passwords.manager, role: 'project_manager' },
  });
  const dev1 = await prisma.user.create({
    data: { email: 'dev@pm.com', username: '开发成员', password: passwords.dev, role: 'developer' },
  });
  // MES 项目额外团队
  const dev2 = await prisma.user.create({
    data: { email: 'wangwei@pm.com', username: '王伟(后端)', password: passwords.dev, role: 'developer' },
  });
  const dev3 = await prisma.user.create({
    data: { email: 'lina@pm.com', username: '李娜(前端)', password: passwords.dev, role: 'developer' },
  });
  const qa1 = await prisma.user.create({
    data: { email: 'zhangqiang@pm.com', username: '张强(测试)', password: passwords.dev, role: 'developer' },
  });

  const users = { admin, manager, dev1, dev2, dev3, qa1 };

  // ========== 分配系统角色 ==========
  console.log('\n分配系统角色...');
  const adminRole = await prisma.systemRole.findUnique({ where: { name: '超级管理员' } });
  const managerRole = await prisma.systemRole.findUnique({ where: { name: '项目经理' } });
  const devRole = await prisma.systemRole.findUnique({ where: { name: '开发工程师' } });
  const testRole = await prisma.systemRole.findUnique({ where: { name: '测试工程师' } });

  if (adminRole) await prisma.userSystemRole.create({ data: { userId: admin.id, systemRoleId: adminRole.id } });
  if (managerRole) await prisma.userSystemRole.create({ data: { userId: manager.id, systemRoleId: managerRole.id } });
  if (devRole) {
    await prisma.userSystemRole.create({ data: { userId: dev1.id, systemRoleId: devRole.id } });
    await prisma.userSystemRole.create({ data: { userId: dev2.id, systemRoleId: devRole.id } });
    await prisma.userSystemRole.create({ data: { userId: dev3.id, systemRoleId: devRole.id } });
  }
  if (testRole) await prisma.userSystemRole.create({ data: { userId: qa1.id, systemRoleId: testRole.id } });
  console.log('✅ 系统角色分配完成');

  // ========== MES 项目 ==========
  const mesProject = await prisma.project.create({
    data: {
      name: 'MES 制造执行系统 V2.0',
      description: '基于微服务架构的新一代制造执行系统，覆盖工单管理、车间调度、质量追溯、设备监控、物料管理五大核心模块，目标替换现有单体遗留系统。',
      status: 'active',
      startDate: new Date('2026-03-01'),
      endDate: new Date('2026-09-30'),
      members: {
        create: [
          { userId: admin.id, role: 'admin' },
          { userId: manager.id, role: 'project_manager' },
          { userId: dev1.id, role: 'developer' },
          { userId: dev2.id, role: 'developer' },
          { userId: dev3.id, role: 'developer' },
          { userId: qa1.id, role: 'developer' },
        ],
      },
    },
  });

  const demoProject = await prisma.project.create({
    data: {
      name: '企业内部工具集',
      description: '内部效率工具开发，包括自动化部署面板、日志分析平台、API 网关管理后台',
      status: 'active',
      startDate: new Date('2026-02-15'),
      endDate: new Date('2026-08-31'),
      members: {
        create: [
          { userId: manager.id, role: 'project_manager' },
          { userId: dev3.id, role: 'developer' },
          { userId: dev1.id, role: 'developer' },
        ],
      },
    },
  });

  // ========== 默认工作流 ==========
  async function createDefaultWorkflow(projectId: string) {
    const workflow = await prisma.workflow.create({
      data: {
        projectId,
        name: '默认任务工作流',
        entityType: 'task',
        isDefault: true,
        states: {
          create: [
            { name: 'todo', color: '#8c8c8c', sortOrder: 0 },
            { name: 'in_progress', color: '#1677ff', sortOrder: 1 },
            { name: 'done', color: '#52c41a', sortOrder: 2 },
            { name: 'blocked', color: '#ff4d4f', sortOrder: 3 },
          ],
        },
      },
      include: { states: true },
    });

    const stateMap = new Map(workflow.states.map((s) => [s.name, s.id]));

    await prisma.workflowTransition.createMany({
      data: [
        { workflowId: workflow.id, fromStateId: stateMap.get('todo')!, toStateId: stateMap.get('in_progress')! },
        { workflowId: workflow.id, fromStateId: stateMap.get('in_progress')!, toStateId: stateMap.get('done')! },
        { workflowId: workflow.id, fromStateId: stateMap.get('in_progress')!, toStateId: stateMap.get('blocked')! },
        { workflowId: workflow.id, fromStateId: stateMap.get('blocked')!, toStateId: stateMap.get('in_progress')! },
        { workflowId: workflow.id, fromStateId: stateMap.get('blocked')!, toStateId: stateMap.get('todo')! },
      ],
    });

    return workflow;
  }

  await createDefaultWorkflow(mesProject.id);
  await createDefaultWorkflow(demoProject.id);
  console.log('  工作流:  2 个（每个项目默认工作流含 4 状态 + 5 转换）');

  // ========== MES 里程碑 ==========
  const m1 = await prisma.milestone.create({
    data: { projectId: mesProject.id, name: 'Sprint 1: 基础架构搭建', dueDate: new Date('2026-04-01'), status: 'completed' },
  });
  const m2 = await prisma.milestone.create({
    data: { projectId: mesProject.id, name: 'Sprint 2: 工单管理模块', dueDate: new Date('2026-05-15'), status: 'pending' },
  });
  const m3 = await prisma.milestone.create({
    data: { projectId: mesProject.id, name: 'Sprint 3: 车间调度引擎', dueDate: new Date('2026-06-30'), status: 'pending' },
  });
  const m4 = await prisma.milestone.create({
    data: { projectId: mesProject.id, name: 'Sprint 4: 质量追溯系统', dueDate: new Date('2026-08-15'), status: 'pending' },
  });
  const m5 = await prisma.milestone.create({
    data: { projectId: mesProject.id, name: '最终集成测试与上线', dueDate: new Date('2026-09-30'), status: 'pending' },
  });

  // ========== MES Sprint 迭代 ==========
  const s1 = await prisma.sprint.create({
    data: {
      projectId: mesProject.id, name: 'Sprint 1: 基础架构', goal: '完成微服务架子与数据库设计',
      startDate: new Date('2026-03-01'), endDate: new Date('2026-04-01'),
      status: 'completed', sortOrder: 0,
    },
  });
  const s2 = await prisma.sprint.create({
    data: {
      projectId: mesProject.id, name: 'Sprint 2: 工单管理', goal: '工单全生命周期 CRUD + 状态机',
      startDate: new Date('2026-04-01'), endDate: new Date('2026-05-15'),
      status: 'active', sortOrder: 1,
    },
  });
  const s3 = await prisma.sprint.create({
    data: {
      projectId: mesProject.id, name: 'Sprint 3: 车间调度', goal: '智能排产引擎 + OEE 面板',
      startDate: new Date('2026-05-20'), endDate: new Date('2026-06-30'),
      status: 'active', sortOrder: 2,
    },
  });
  const s4 = await prisma.sprint.create({
    data: {
      projectId: mesProject.id, name: 'Sprint 4: 质量追溯', goal: '追溯链 + SPC 控制图',
      startDate: new Date('2026-07-01'), endDate: new Date('2026-08-15'),
      status: 'active', sortOrder: 3,
    },
  });
  // 已完成 Sprint（历史数据用于速度图表）
  const sHist = await prisma.sprint.create({
    data: {
      projectId: mesProject.id, name: 'Sprint 0: 项目启动', goal: '需求评审与技术选型',
      startDate: new Date('2026-01-15'), endDate: new Date('2026-02-28'),
      status: 'completed', sortOrder: -1,
    },
  });

  // ========== MES 需求 ==========
  const reqs = await Promise.all([
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【基础】微服务框架选型与脚手架搭建', description: '确定 Spring Cloud / Kubernetes 微服务体系，搭建多模块项目脚手架，包含服务注册中心、配置中心、API 网关基础环境。\n\n验收标准：10 个微服务模块可独立构建部署，服务间 Feign 调用正常。', priority: 'critical', status: 'approved', creatorId: manager.id, reviewerId: manager.id, reviewNote: '技术选型评审通过' },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【基础】统一数据模型与数据库设计', description: '设计 MES 核心领域模型：工单、工序、BOM、设备、物料、质检记录、报工记录。产出 ER 图和 DDL 脚本，通过 DBA 评审。', priority: 'critical', status: 'approved', creatorId: manager.id, reviewerId: manager.id, reviewNote: '数据模型评审通过，执行迁移' },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【工单】工单全生命周期管理', description: '实现工单创建→下发→开工→报工→完工→关闭全流程。\n\n功能要点：\n1. 支持手工创建 + ERP 接口自动导入工单\n2. 工单拆分/合并\n3. 工单状态机流转（10+ 状态）\n4. 工单进度甘特图展示', priority: 'critical', status: 'approved', creatorId: manager.id, reviewerId: manager.id, reviewNote: '需求评审通过，优先级最高' },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【工单】工单物料齐套检查', description: '工单开工前自动校验所需物料库存是否满足，不满足则预警提示。集成 WMS 库存接口。', priority: 'high', status: 'approved', creatorId: manager.id, reviewerId: manager.id },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【调度】车间智能排产引擎', description: '基于遗传算法实现多约束排产：设备产能、模具可用性、物料齐套、交期优先级、换模时间最小化。\n\n排产结果以甘特图可视化展示，支持人工拖拽调整。', priority: 'high', status: 'pending_review', creatorId: dev2.id },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【调度】设备 OEE 实时监控面板', description: '从 PLC/SCADA 采集设备状态数据，计算 OEE 三大指标（可用率、性能率、质量率），大屏展示产线实时状态。', priority: 'high', status: 'pending_review', creatorId: dev1.id },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【质量】全过程质量追溯链', description: '从原材料批次 → 工序加工 → 成品入库 → 出库发货，建立完整质量追溯链。扫码即可查询全链路数据，支持正向/反向追溯。', priority: 'critical', status: 'approved', creatorId: manager.id, reviewerId: manager.id, reviewNote: '合规性要求，必须实现' },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【质量】SPC 统计过程控制图表', description: '实现控制图（X-bar R/X-bar S/P/U/C 图）、过程能力分析（Cp/Cpk/Pp/Ppk），支持自定义告警规则。', priority: 'medium', status: 'pending_review', creatorId: qa1.id },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【质量】不合格品处理流程', description: '质检不合格时触发评审处置流程：让步接收→返工→报废，自动生成不合格品报告（NCR），关联纠正措施。', priority: 'high', status: 'rejected', creatorId: qa1.id, reviewerId: manager.id, reviewNote: '方案需调整：NCR 流程需与现有 QMS 系统联动，建议先调研接口可行性后再提交评审' },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【物料】线边仓库存管理', description: '管理产线边仓库：物料接收、上架、领用、退库、盘点。支持 PDA 扫码操作和 FIFO 批次管理。', priority: 'medium', status: 'reviewing', creatorId: dev2.id },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【集成】ERP/MES/WMS 三系统对接', description: '定义三系统集成接口规范：\n- MES↔ERP：工单同步、物料主数据、工时成本回传\n- MES↔WMS：物料齐套查询、线边补料、完工入库', priority: 'critical', status: 'pending_review', creatorId: manager.id },
    }),
    prisma.requirement.create({
      data: { projectId: mesProject.id, title: '【报表】MES 运营日报自动生成', description: '每日自动生成运营日报：产出统计、不良率、设备稼动率、人员工时汇总。支持邮件推送和 PDF 导出。', priority: 'medium', status: 'approved', creatorId: manager.id, reviewerId: manager.id },
    }),
  ]);

  const [
    reqBasic, reqDataModel, reqOrderLife, reqMatCheck,
    reqScheduling, reqOEE, reqQuality, reqSPC, reqNCR,
    reqInventory, reqIntegration, reqReport,
  ] = reqs;

  // ========== MES 任务（分模块） ==========
  const now = new Date('2026-05-19');

  // ---- Sprint 1 已完成任务 ----
  const t1 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqBasic.id, milestoneId: m1.id, sprintId: s1.id,
      title: 'Spring Cloud 微服务架子搭建', description: '搭建 Eureka 注册中心、Spring Cloud Config 配置中心、Gateway API 网关',
      priority: 'high', status: 'done', progress: 100,
      startDate: new Date('2026-03-01'), endDate: new Date('2026-03-15'),
      estimatedHours: 40,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t1.id, userId: dev2.id } });

  const t2 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqBasic.id, milestoneId: m1.id, sprintId: s1.id,
      title: 'CI/CD 流水线配置', description: 'Jenkins + Docker + K8s 部署流水线',
      priority: 'medium', status: 'done', progress: 100,
      startDate: new Date('2026-03-10'), endDate: new Date('2026-03-20'),
      estimatedHours: 24,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t2.id, userId: dev1.id } });

  const t3 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqDataModel.id, milestoneId: m1.id, sprintId: s1.id,
      title: 'MES 核心表结构设计', description: '工单、工序、设备、物料、质检核心表 DDL',
      priority: 'critical', status: 'done', progress: 100,
      startDate: new Date('2026-03-15'), endDate: new Date('2026-03-28'),
      estimatedHours: 32,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t3.id, userId: dev2.id } });

  // ---- Sprint 2 进行中任务 ----
  const t4 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOrderLife.id, milestoneId: m2.id, sprintId: s2.id,
      title: '工单创建 API 开发', description: 'REST API: 工单创建、查询、分页、条件筛选',
      priority: 'critical', status: 'done', progress: 100,
      startDate: new Date('2026-04-01'), endDate: new Date('2026-04-10'),
      estimatedHours: 24,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t4.id, userId: dev2.id } });

  const t5 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOrderLife.id, milestoneId: m2.id, sprintId: s2.id,
      title: '工单状态机流转逻辑', description: '实现 10+ 状态流转 + 状态变更历史记录',
      priority: 'critical', status: 'done', progress: 100,
      startDate: new Date('2026-04-08'), endDate: new Date('2026-04-25'),
      estimatedHours: 40,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t5.id, userId: dev2.id } });
  await prisma.taskAssignee.create({ data: { taskId: t5.id, userId: dev1.id } });

  const t6 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOrderLife.id, milestoneId: m2.id, sprintId: s2.id,
      title: '工单管理前端页面', description: '工单列表 + 详情 + 创建/编辑表单 + 批量操作',
      priority: 'high', status: 'in_progress', progress: 70,
      startDate: new Date('2026-04-15'), endDate: new Date('2026-05-20'),
      estimatedHours: 48,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t6.id, userId: dev3.id } });

  const t7 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqMatCheck.id, milestoneId: m2.id, sprintId: s2.id,
      title: 'WMS 库存接口对接', description: '调用 WMS 接口获取实时库存，实现齐套检查逻辑',
      priority: 'high', status: 'in_progress', progress: 45,
      startDate: new Date('2026-04-20'), endDate: new Date('2026-05-25'),
      estimatedHours: 32,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t7.id, userId: dev2.id } });

  const t8 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOrderLife.id, milestoneId: m2.id, sprintId: s2.id,
      title: 'ERP 工单接口对接', description: '对接 ERP 工单下发接口，自动创建 MES 工单',
      priority: 'high', status: 'blocked', progress: 30,
      startDate: new Date('2026-04-25'), endDate: new Date('2026-05-10'),
      estimatedHours: 24,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t8.id, userId: dev1.id } });

  // ---- Sprint 2 子任务 ----
  const t6_1 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOrderLife.id, parentId: t6.id, sprintId: s2.id,
      title: '工单列表 Table 组件', description: '分页、排序、筛选、批量选择',
      priority: 'medium', status: 'done', progress: 100,
      startDate: new Date('2026-04-15'), endDate: new Date('2026-04-22'),
      estimatedHours: 16,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t6_1.id, userId: dev3.id } });

  const t6_2 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOrderLife.id, parentId: t6.id, sprintId: s2.id,
      title: '工单详情页与表单', description: '工单编辑、状态变更、操作日志',
      priority: 'medium', status: 'in_progress', progress: 60,
      startDate: new Date('2026-04-22'), endDate: new Date('2026-05-15'),
      estimatedHours: 20,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t6_2.id, userId: dev3.id } });

  // ---- Sprint 3 排期任务（部分延期）----
  const t9 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqScheduling.id, milestoneId: m3.id, sprintId: s3.id,
      title: '遗传算法排产引擎核心逻辑', description: '实现多约束排产算法：设备产能、模具、物料、交期。输出优化后的排产计划。',
      priority: 'high', status: 'todo', progress: 0,
      startDate: new Date('2026-05-20'), endDate: new Date('2026-06-15'),
      estimatedHours: 60,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t9.id, userId: dev2.id } });

  const t10 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOEE.id, milestoneId: m3.id, sprintId: s3.id,
      title: 'PLC 数据采集模块', description: '通过 OPC-UA 协议采集设备运行状态、产量、报警信息',
      priority: 'high', status: 'todo', progress: 0,
      startDate: new Date('2026-06-01'), endDate: new Date('2026-06-30'),
      estimatedHours: 40,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t10.id, userId: dev1.id } });

  const t11 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqQuality.id, milestoneId: m4.id, sprintId: s4.id,
      title: '追溯链数据模型设计', description: '设计批次→工序→质检→出入库的追溯表结构',
      priority: 'critical', status: 'todo', progress: 0,
      startDate: new Date('2026-07-01'), endDate: new Date('2026-07-15'),
      estimatedHours: 24,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t11.id, userId: dev2.id } });

  // ---- 延期任务 ----
  const t12 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqIntegration.id,
      title: 'ERP 接口规范文档编写', description: '定义 MES↔ERP 数据接口字段映射、错误码、重试策略',
      priority: 'high', status: 'in_progress', progress: 20,
      startDate: new Date('2026-04-01'), endDate: new Date('2026-05-01'),
      estimatedHours: 16,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t12.id, userId: dev1.id } });

  const t13 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqMatCheck.id,
      title: '物料齐套检查 UI 组件', description: '可视化展示物料齐套状态：红色= 缺料、黄色= 低于安全库存',
      priority: 'medium', status: 'todo', progress: 0,
      startDate: new Date('2026-04-25'), endDate: new Date('2026-05-15'),
      estimatedHours: 20,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t13.id, userId: dev3.id } });

  // ---- 已完成的其他任务 ----
  const t14 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqReport.id,
      title: '日报数据聚合定时任务', description: 'CronJob 每日 6:00 执行，汇总昨日生产数据',
      priority: 'medium', status: 'done', progress: 100,
      startDate: new Date('2026-05-01'), endDate: new Date('2026-05-10'),
      estimatedHours: 16,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t14.id, userId: dev1.id } });

  // ---- 测试任务 ----
  const t15 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOrderLife.id,
      title: '工单管理集成测试', description: '端到端测试：创建工单→下发→报工→关闭全流程',
      priority: 'high', status: 'todo', progress: 0,
      startDate: new Date('2026-05-15'), endDate: new Date('2026-05-30'),
      estimatedHours: 24,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t15.id, userId: qa1.id } });

  const t16 = await prisma.task.create({
    data: {
      projectId: mesProject.id, requirementId: reqOrderLife.id,
      title: '工单状态机单元测试', description: '覆盖所有状态流转路径的 Junit 单元测试',
      priority: 'medium', status: 'in_progress', progress: 50,
      startDate: new Date('2026-05-10'), endDate: new Date('2026-05-22'),
      estimatedHours: 20,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: t16.id, userId: qa1.id } });

  // ========== 任务依赖 ==========
  await prisma.taskDependency.create({ data: { sourceTaskId: t4.id, targetTaskId: t5.id, type: 'FS' } });
  await prisma.taskDependency.create({ data: { sourceTaskId: t5.id, targetTaskId: t6.id, type: 'FS' } });
  await prisma.taskDependency.create({ data: { sourceTaskId: t2.id, targetTaskId: t4.id, type: 'FS' } });
  await prisma.taskDependency.create({ data: { sourceTaskId: t7.id, targetTaskId: t8.id, type: 'SS' } });

  // ========== 工时记录（已完成任务） ==========
  const timeEntryData = [
    // Sprint 1 已完成
    { taskId: t1.id, userId: dev2.id, hours: 8, date: new Date('2026-03-03'), description: '搭建 Eureka 注册中心' },
    { taskId: t1.id, userId: dev2.id, hours: 8, date: new Date('2026-03-04'), description: 'Config 配置中心集成' },
    { taskId: t1.id, userId: dev2.id, hours: 8, date: new Date('2026-03-05'), description: 'Gateway 网关配置' },
    { taskId: t1.id, userId: dev2.id, hours: 8, date: new Date('2026-03-10'), description: '服务发现与负载均衡' },
    { taskId: t1.id, userId: dev2.id, hours: 8, date: new Date('2026-03-12'), description: '集成测试与文档' },
    { taskId: t2.id, userId: dev1.id, hours: 8, date: new Date('2026-03-11'), description: 'Jenkins 流水线配置' },
    { taskId: t2.id, userId: dev1.id, hours: 8, date: new Date('2026-03-13'), description: 'Docker 镜像构建优化' },
    { taskId: t2.id, userId: dev1.id, hours: 8, date: new Date('2026-03-17'), description: 'K8s 部署脚本' },
    { taskId: t3.id, userId: dev2.id, hours: 8, date: new Date('2026-03-16'), description: '工单领域模型设计' },
    { taskId: t3.id, userId: dev2.id, hours: 8, date: new Date('2026-03-18'), description: '工序/BOM 表结构' },
    { taskId: t3.id, userId: dev2.id, hours: 8, date: new Date('2026-03-20'), description: '设备与质检表设计' },
    { taskId: t3.id, userId: dev2.id, hours: 8, date: new Date('2026-03-25'), description: 'ER 图与 DDL 脚本' },
    // Sprint 2 已完成
    { taskId: t4.id, userId: dev2.id, hours: 8, date: new Date('2026-04-02'), description: '工单 CRUD API' },
    { taskId: t4.id, userId: dev2.id, hours: 8, date: new Date('2026-04-03'), description: '分页与筛选功能' },
    { taskId: t4.id, userId: dev2.id, hours: 8, date: new Date('2026-04-08'), description: 'API 单元测试' },
    { taskId: t5.id, userId: dev2.id, hours: 8, date: new Date('2026-04-09'), description: '状态机核心逻辑' },
    { taskId: t5.id, userId: dev2.id, hours: 8, date: new Date('2026-04-10'), description: '状态流转实现' },
    { taskId: t5.id, userId: dev1.id, hours: 8, date: new Date('2026-04-11'), description: '状态变更历史记录' },
    { taskId: t5.id, userId: dev1.id, hours: 8, date: new Date('2026-04-12'), description: '工作流 API 封装' },
    { taskId: t5.id, userId: dev2.id, hours: 8, date: new Date('2026-04-22'), description: '状态机集成测试' },
    // 日报任务
    { taskId: t14.id, userId: dev1.id, hours: 8, date: new Date('2026-05-02'), description: '定时任务框架搭建' },
    { taskId: t14.id, userId: dev1.id, hours: 8, date: new Date('2026-05-06'), description: '数据聚合逻辑' },
    // 本周工时（进行中任务）
    { taskId: t6.id, userId: dev3.id, hours: 8, date: new Date('2026-05-19'), description: '工单详情页面开发' },
    { taskId: t6.id, userId: dev3.id, hours: 6, date: new Date('2026-05-20'), description: '表单验证逻辑' },
    { taskId: t7.id, userId: dev2.id, hours: 7, date: new Date('2026-05-19'), description: 'WMS 接口联调' },
    { taskId: t7.id, userId: dev2.id, hours: 6, date: new Date('2026-05-20'), description: '库存同步逻辑' },
    { taskId: t16.id, userId: qa1.id, hours: 5, date: new Date('2026-05-19'), description: '状态机用例补充' },
    { taskId: t16.id, userId: qa1.id, hours: 4, date: new Date('2026-05-20'), description: '状态流转路径测试' },
  ];

  for (const entry of timeEntryData) {
    await prisma.timeEntry.create({ data: entry });
  }

  // ========== 通知 ==========
  const notifs = [
    { userId: manager.id, title: '需求待审核', content: '【车间智能排产引擎】需求等待审核', type: 'warning' },
    { userId: manager.id, title: '需求待审核', content: '【设备 OEE 实时监控面板】需求等待审核', type: 'warning' },
    { userId: manager.id, title: '需求已驳回', content: '【不合格品处理流程】需求已被驳回，请查看驳回原因', type: 'error' },
    { userId: dev2.id, title: '任务指派', content: '您被指派任务【工单创建 API 开发】', type: 'info', isRead: true },
    { userId: dev3.id, title: '任务指派', content: '您被指派任务【工单管理前端页面】', type: 'info', isRead: true },
    { userId: manager.id, title: '延期预警', content: '【ERP 接口规范文档编写】已延期 18 天', type: 'error' },
    { userId: manager.id, title: '延期预警', content: '【物料齐套检查 UI 组件】已延期 4 天', type: 'warning' },
    { userId: dev3.id, title: '延期预警', content: '【物料齐套检查 UI 组件】已延期，请尽快完成', type: 'warning' },
    { userId: manager.id, title: '里程碑提醒', content: 'Sprint 2: 工单管理模块 截止日期临近 (2026-05-15)', type: 'info' },
  ];

  for (const n of notifs) {
    await prisma.notification.create({ data: { ...n, isRead: n.isRead ?? false } });
  }

  // ========== 报告模板 ==========
  await prisma.reportTemplate.create({
    data: {
      id: 'default-weekly',
      name: '默认周报模板',
      type: 'weekly',
      isDefault: true,
      content: JSON.stringify({
        sections: [
          { title: '本周工作进展', type: 'task_list', filter: 'completed_this_week' },
          { title: '下周工作计划', type: 'task_list', filter: 'planned_next_week' },
          { title: '风险与问题', type: 'risk_list', filter: 'overdue_and_blocked' },
          { title: '整体进度统计', type: 'statistics', filter: 'overall_progress' },
        ],
      }),
    },
  });

  await prisma.reportTemplate.create({
    data: {
      id: 'default-monthly',
      name: '默认月报模板',
      type: 'monthly',
      isDefault: true,
      content: JSON.stringify({
        sections: [
          { title: '本月关键指标', type: 'kpi', filter: 'monthly_kpi' },
          { title: '项目健康度评估', type: 'health', filter: 'project_health' },
          { title: '重点任务完成情况', type: 'task_detail', filter: 'completed_this_month' },
          { title: '下月规划与资源需求', type: 'plan', filter: 'next_month_plan' },
        ],
      }),
    },
  });

  // ========== 演示项目任务 ==========
  const dt1 = await prisma.task.create({
    data: {
      projectId: demoProject.id, title: '自动化部署面板 MVP', description: '一键部署、回滚、环境管理',
      priority: 'high', status: 'done', progress: 100,
      startDate: new Date('2026-03-01'), endDate: new Date('2026-04-15'),
      estimatedHours: 48,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: dt1.id, userId: dev3.id } });

  const dt2 = await prisma.task.create({
    data: {
      projectId: demoProject.id, title: '日志分析平台 Elasticsearch 集群搭建', description: 'ES 集群 + Logstash + Kibana',
      priority: 'high', status: 'in_progress', progress: 60,
      startDate: new Date('2026-04-01'), endDate: new Date('2026-06-01'),
      estimatedHours: 56,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: dt2.id, userId: dev1.id } });

  const dt3 = await prisma.task.create({
    data: {
      projectId: demoProject.id, title: 'API 网关管理后台 UI', description: '路由配置、限流规则、监控面板',
      priority: 'medium', status: 'todo', progress: 0,
      startDate: new Date('2026-05-01'), endDate: new Date('2026-06-30'),
      estimatedHours: 40,
    },
  });
  await prisma.taskAssignee.create({ data: { taskId: dt3.id, userId: dev3.id } });

  // ========== 激活日志 ==========
  const logs = [
    { userId: manager.id, action: 'CREATE', target: 'Project', targetId: mesProject.id, detail: '创建 MES 项目' },
    { userId: manager.id, action: 'CREATE', target: 'Requirement', targetId: reqBasic.id, detail: '创建需求「微服务框架选型」' },
    { userId: manager.id, action: 'APPROVE', target: 'Requirement', targetId: reqBasic.id, detail: '审批通过' },
    { userId: dev2.id, action: 'COMPLETE', target: 'Task', targetId: t1.id, detail: '完成「Spring Cloud 微服务架子搭建」' },
    { userId: dev1.id, action: 'COMPLETE', target: 'Task', targetId: t14.id, detail: '完成「日报数据聚合定时任务」' },
  ];
  for (const l of logs) {
    await prisma.activityLog.create({ data: l });
  }

  // ========== MES 项目 Wiki 页面 ==========
  const wikiProjectOverview = await prisma.wikiPage.create({
    data: {
      projectId: mesProject.id, title: 'MES 项目概述', isPinned: true, sortOrder: 0,
      content: '# MES 制造执行系统 V2.0\n\n## 项目背景\n\n本项目旨在基于微服务架构重构现有 MES 系统，替换单体遗留系统，提升系统的可扩展性和可维护性。\n\n## 核心目标\n\n- **工单管理**: 全生命周期工单管理，支持创建、下发、报工、关闭\n- **车间调度**: 智能排产引擎，多约束优化排程\n- **质量追溯**: 全链路质量追溯，从原材料到成品\n- **设备监控**: 实时 OEE 监控，设备状态可视化\n- **物料管理**: 线边仓库存管理，齐套检查\n\n## 技术栈\n\n- 后端: Spring Cloud + Kubernetes\n- 数据库: PostgreSQL + Redis\n- 前端: React + Ant Design\n- 部署: Docker + K8s\n\n## 团队\n\n- @[王伟(后端)](user-id-1): 后端架构\n- @[李娜(前端)](user-id-2): 前端开发\n- @[张强(测试)](user-id-3): 质量保障',
      contentHtml: null,
      createdById: manager.id, updatedById: manager.id,
    },
  });

  const wikiArchitecture = await prisma.wikiPage.create({
    data: {
      projectId: mesProject.id, title: '系统架构设计', sortOrder: 1,
      content: '## 系统架构\n\n### 整体架构\n\n```\nClient → Gateway → Services → DB/Cache\n```\n\n### 微服务模块\n\n1. 工单服务 (Order Service)\n2. 调度服务 (Scheduling Service)\n3. 质量服务 (Quality Service)\n4. 设备服务 (Equipment Service)\n5. 物料服务 (Material Service)\n6. 报表服务 (Report Service)\n\n### 数据流\n\n- 实时数据: PLC → OPC-UA → Kafka → Flink → 数据湖\n- 业务数据: 前端 → Gateway → 微服务 → PostgreSQL\n- 缓存: Redis 集群\n\n### API 规范\n\n所有服务间通信使用 REST API + Feign Client，异步消息使用 Kafka。\n\n**接口规范**: RESTful API, JSON 格式\n**认证方式**: JWT + OAuth2\n**限流策略**: Sentinel',
      contentHtml: null,
      createdById: manager.id, updatedById: dev2.id,
    },
  });

  const wikiSprintPlanning = await prisma.wikiPage.create({
    data: {
      projectId: mesProject.id, title: '迭代计划', isPinned: true, sortOrder: 2,
      content: '## Sprint 计划\n\n### Sprint 0: 项目启动 (已完成)\n- 需求评审\n- 技术选型\n- 开发环境搭建\n\n### Sprint 1: 基础架构 (已完成)\n- 微服务架子搭建\n- CI/CD 流水线\n- 核心表结构设计\n\n### Sprint 2: 工单管理 (进行中)\n- 工单 CRUD API\n- 状态机流转\n- 工单前端页面\n- WMS 接口对接\n\n### Sprint 3: 车间调度 (计划中)\n- 遗传算法排产引擎\n- PLC 数据采集\n- OEE 监控面板\n\n### Sprint 4: 质量追溯 (计划中)\n- 追溯链数据模型\n- SPC 控制图\n- 不合格品处理',
      contentHtml: null,
      createdById: manager.id, updatedById: manager.id,
    },
  });

  const wikiApiGuide = await prisma.wikiPage.create({
    data: {
      projectId: mesProject.id, title: 'API 开发指南', sortOrder: 3,
      content: '## API 开发指南\n\n### 通用规范\n\n1. 所有 API 返回统一格式: `{ success: boolean, data: T, error?: { message: string } }`\n2. 使用 HTTP 状态码表示结果\n3. 错误消息使用中文\n\n### 常用端点\n\n| 方法 | 路径 | 说明 |\n|------|------|------|\n| GET | /api/projects | 获取项目列表 |\n| POST | /api/projects/:id/tasks | 创建任务 |\n| PUT | /api/tasks/:id | 更新任务 |\n| DELETE | /api/tasks/:id | 删除任务 |\n\n### 认证\n\n所有 API 需要在 Header 中携带 JWT Token:\n```\nAuthorization: Bearer <token>\n```',
      contentHtml: null,
      createdById: dev2.id, updatedById: dev2.id,
    },
  });

  const wikiDeployment = await prisma.wikiPage.create({
    data: {
      projectId: mesProject.id, title: '部署运维指南', sortOrder: 4,
      content: '## 部署运维指南\n\n### 环境要求\n\n- Kubernetes 1.24+\n- Docker 20.10+\n- PostgreSQL 14+\n- Redis 7+\n\n### 部署步骤\n\n1. 构建 Docker 镜像\n2. 推送至镜像仓库\n3. 应用 K8s 配置\n4. 检查服务健康状态\n\n### 监控告警\n\n- Prometheus + Grafana 监控\n- ELK 日志收集\n- 企业微信告警通知',
      contentHtml: null,
      createdById: dev1.id, updatedById: dev1.id,
    },
  });

  // MES 子页面
  const wikiCodingStandards = await prisma.wikiPage.create({
    data: {
      projectId: mesProject.id, title: '编码规范', parentId: wikiApiGuide.id, sortOrder: 0,
      content: '## 编码规范\n\n### Java 规范\n\n- 遵循阿里巴巴 Java 开发手册\n- 使用 Lombok 简化代码\n- 所有 public 方法必须有注释\n\n### TypeScript 规范\n\n- 使用 ESLint + Prettier\n- 类型定义放在 types.ts\n- 组件使用函数式写法\n\n### Git 规范\n\n- 分支命名: feature/xxx, fix/xxx, hotfix/xxx\n- Commit 格式: type(scope): description\n- 提交前必须通过 lint',
      contentHtml: null,
      createdById: dev2.id, updatedById: dev2.id,
    },
  });

  // ========== 演示项目 Wiki 页面 ==========
  const wikiToolOverview = await prisma.wikiPage.create({
    data: {
      projectId: demoProject.id, title: '工具集项目概述', isPinned: true, sortOrder: 0,
      content: '## 企业内部工具集\n\n### 项目目标\n\n构建企业内部效率工具集，提升团队日常工作效率。\n\n### 子项目\n\n1. **自动化部署面板**: 一键部署、回滚、环境管理\n2. **日志分析平台**: ES 集群 + Logstash + Kibana\n3. **API 网关管理后台**: 路由配置、限流、监控\n\n### 当前进度\n\n- 自动化部署面板: 已完成 MVP\n- 日志分析平台: 60% 完成\n- API 网关管理后台: 待开发',
      contentHtml: null,
      createdById: manager.id, updatedById: manager.id,
    },
  });

  // 演示项目子页面
  const wikiDeployGuide = await prisma.wikiPage.create({
    data: {
      projectId: demoProject.id, title: '部署面板使用指南', parentId: wikiToolOverview.id, sortOrder: 0,
      content: '## 自动化部署面板\n\n### 功能\n\n1. 一键部署: 选择分支 → 点击部署 → 自动构建推送\n2. 回滚: 选择历史版本 → 一键回滚\n3. 环境管理: 开发/测试/生产环境切换\n\n### 使用步骤\n\n1. 登录面板\n2. 选择目标项目\n3. 选择部署分支\n4. 点击"部署"按钮\n5. 等待构建完成',
      contentHtml: null,
      createdById: dev3.id, updatedById: dev3.id,
    },
  });

  const wikiLogPlatform = await prisma.wikiPage.create({
    data: {
      projectId: demoProject.id, title: '日志平台架构', parentId: wikiToolOverview.id, sortOrder: 1,
      content: '## 日志分析平台架构\n\n### 技术栈\n\n- 采集: Filebeat\n- 存储: Elasticsearch 集群 (3 节点)\n- 处理: Logstash\n- 展示: Kibana\n\n### 数据流\n\n```\n应用日志 → Filebeat → Kafka → Logstash → Elasticsearch → Kibana\n```\n\n### 查询语法\n\n```json\n{\n  "query": {\n    "match": {\n      "level": "ERROR"\n    }\n  }\n}\n```',
      contentHtml: null,
      createdById: dev1.id, updatedById: dev1.id,
    },
  });

  const wikiGatewayConfig = await prisma.wikiPage.create({
    data: {
      projectId: demoProject.id, title: 'API 网关配置说明', parentId: wikiToolOverview.id, sortOrder: 2,
      content: '## API 网关配置说明\n\n### 路由配置\n\n```yaml\nroutes:\n  - path: /api/orders\n    service: order-service\n    timeout: 30s\n```\n\n### 限流规则\n\n- 默认: 100 req/s\n- 内部: 1000 req/s\n- 外部: 50 req/s\n\n### 监控指标\n\n- QPS\n- 延迟 P99\n- 错误率',
      contentHtml: null,
      createdById: dev1.id, updatedById: dev1.id,
    },
  });

  console.log(`  Wiki:    10 个页面 (MES: 6 页含子页面, 工具集: 4 页)`);

  // ========== 标准项目模板 ==========
  console.log('\n创建标准项目模板...');

  const standardPlanTemplate = await prisma.projectTemplate.create({
    data: {
      name: '项目推进管制计划表（标准模板）',
      description: '嘉喆科技标准项目推进管制计划表模板，包含项目目标、责任人、协助人、起止日期、实施方案、验收标准、验收人员等字段，适用于各类项目立项和管控。',
      config: {
        type: 'standard_plan',
        companyName: '嘉喆科技（嘉兴）股份有限公司',
        documentNumber: 'JZ-R-12.11-05A',
        controlledDocument: true,
        controlledDate: '2025-01-20',
        fields: {
          goal: { label: '项目目标', required: false },
          ownerId: { label: '责任人', required: true },
          helpers: { label: '协助人', required: false },
          implementationPlan: { label: '实施方案', required: false },
          acceptanceStandard: { label: '验收标准', required: false },
          acceptanceDate: { label: '验收日期', required: false },
          acceptanceLeaderId: { label: '验收负责人', required: false },
          acceptanceParticipantIds: { label: '验收参与人', required: false },
          remark: { label: '备注', required: false },
        },
        defaultTags: ['项目推进', '计划管理'],
        defaultStatus: 'active',
      },
      createdById: admin.id,
    },
    include: {
      createdBy: { select: { id: true, username: true, avatar: true } },
    },
  });

  console.log(`  ✅ 标准模板创建: ${standardPlanTemplate.name}`);

  // ========== MES报工专项管制计划种子数据 ==========
  console.log('\n创建MES报工专项管制计划...');
  await seedMESReportingPlan(admin);
  console.log('✅ MES报工专项管制计划创建完成!');

  console.log('========================================');
  console.log('\n登录账号:');
  console.log('  admin@pm.com     / admin123    (系统管理员)');
  console.log('  manager@pm.com   / manager123  (项目经理)');
  console.log('  dev@pm.com       / dev123      (开发成员)');
  console.log('  wangwei@pm.com   / dev123      (王伟-后端)');
  console.log('  lina@pm.com      / dev123      (李娜-前端)');
  console.log('  zhangqiang@pm.com / dev123     (张强-测试)');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });