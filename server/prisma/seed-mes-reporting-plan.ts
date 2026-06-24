
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedMESReportingPlan(existingAdmin?: any) {
  console.log('🚀 开始创建MES报工专项管制计划项目模板...');

  // 如果传入了现有用户,使用传入的用户
  let admin = existingAdmin;
  
  // 否则查找或创建所需的用户
  if (!admin) {
    admin = await prisma.user.findFirst({
      where: { email: 'admin@pm.com' }
    });
    if (!admin) {
      admin = await prisma.user.findFirst();
    }
  }

  if (!admin) {
    console.log('❌ 未找到用户,请先运行基础seed');
    return;
  }

  // 创建MES报工专项管制计划项目模板
  const mesReportingPlanTemplate = await prisma.projectTemplate.create({
    data: {
      name: 'MES报工专项管制计划表',
      description: 'MES报工专项管制计划标准模板,包含全车间入库限制、稽核机制、工序梳理等8大专项任务',
      config: {
        type: 'mes_reporting_plan',
        companyName: '嘉喆科技（嘉兴）股份有限公司',
        documentNumber: 'JZ-R-12.11-06B',
        controlledDocument: true,
        controlledDate: '2026-06-03',
        fields: {
          taskGoal: { label: '目标', required: true },
          ownerId: { label: '责任人', required: true },
          helpers: { label: '协助人', required: false },
          implementationPlan: { label: '是否需要实施方案', required: false },
          acceptanceStandard: { label: '验收标准', required: true },
          acceptanceDate: { label: '验收日期', required: false },
          acceptanceLeaderId: { label: '验收负责人', required: false },
          acceptanceParticipantIds: { label: '验收参与人', required: false },
          taskRemark: { label: '备注', required: false },
        },
        defaultTags: ['MES', '报工', '管制计划', '生产管理'],
        defaultStatus: 'active',
      },
      createdById: admin.id,
    },
  });

  console.log('✅ 项目模板创建完成:', mesReportingPlanTemplate.name);

  // 创建示例项目
  const mesProject = await prisma.project.create({
    data: {
      name: 'MES报工专项管制计划',
      description: 'MES报工专项管制计划 - 2026年6月至8月执行计划',
      status: 'active',
      startDate: new Date('2026-06-01'),
      endDate: new Date('2026-08-31'),
      members: {
        create: [
          { userId: admin.id, role: 'admin' },
        ],
      },
    },
  });

  console.log('✅ 示例项目创建完成:', mesProject.name);

  // 创建默认工作流
  const workflow = await prisma.workflow.create({
    data: {
      projectId: mesProject.id,
      name: 'MES专项任务工作流',
      entityType: 'task',
      isDefault: true,
      states: {
        create: [
          { name: '待开始', color: '#8c8c8c', sortOrder: 0 },
          { name: '进行中', color: '#1677ff', sortOrder: 1 },
          { name: '已完成', color: '#52c41a', sortOrder: 2 },
          { name: '已验收', color: '#13c2c2', sortOrder: 3 },
        ],
      },
    },
    include: { states: true },
  });

  // 创建状态转换
  const stateMap = new Map(workflow.states.map(function(s) { return [s.name, s.id]; }));
  const todoState = stateMap.get('待开始');
  const inProgressState = stateMap.get('进行中');
  const doneState = stateMap.get('已完成');
  const acceptedState = stateMap.get('已验收');
  
  if (todoState && inProgressState && doneState && acceptedState) {
    await prisma.workflowTransition.createMany({
      data: [
        { workflowId: workflow.id, fromStateId: todoState, toStateId: inProgressState },
        { workflowId: workflow.id, fromStateId: inProgressState, toStateId: doneState },
        { workflowId: workflow.id, fromStateId: doneState, toStateId: acceptedState },
      ],
    });
  }

  // 创建里程碑
  const milestone1 = await prisma.milestone.create({
    data: {
      projectId: mesProject.id,
      name: '第一阶段：基础建设',
      description: '全车间入库限制统一上线 + 主次工序清单梳理',
      dueDate: new Date('2026-06-15'),
      status: 'pending',
      priority: 'high',
    },
  });

  const milestone2 = await prisma.milestone.create({
    data: {
      projectId: mesProject.id,
      name: '第二阶段：专项推进',
      description: '首序末序报工专项提升 + 一、三车间中间工序重点专项管控',
      dueDate: new Date('2026-07-07'),
      status: 'pending',
      priority: 'high',
    },
  });

  const milestone3 = await prisma.milestone.create({
    data: {
      projectId: mesProject.id,
      name: '第三阶段：全面推广',
      description: '全车间中间工序报表配置 + MES系统优化 + 周转箱方案分车间试运行',
      dueDate: new Date('2026-07-31'),
      status: 'pending',
      priority: 'high',
    },
  });

  const milestone4 = await prisma.milestone.create({
    data: {
      projectId: mesProject.id,
      name: '第四阶段：长效机制',
      description: '搭建总经办、绩效常态化沟通稽核机制 + 全车间中间工序整体提效',
      dueDate: new Date('2026-08-31'),
      status: 'pending',
      priority: 'high',
    },
  });

  console.log('✅ 里程碑创建完成');

  // 创建8个专项任务
  const tasks = [
    {
      title: '全车间入库限制统一上线',
      description: '统一配置系统入库拦截规则，分阶段在所有车间落地未报工禁止入库管控，从源头约束漏报工行为。',
      taskGoal: '通过系统入库刚性管控，规范车间日常报工行为，夯实全工序报工基础数据。',
      priority: 'critical',
      startDate: new Date('2026-06-01'),
      endDate: new Date('2026-06-10'),
      milestoneId: milestone1.id,
      helpers: ['各车间主任'],
      implementationPlan: '否',
      acceptanceStandard: '全车间正式环境可正常拦截未报工入库单据，上线运行稳定，各类异常问题全部闭环处理。',
      acceptanceDate: new Date('2026-06-11'),
      isKeyTask: true,
    },
    {
      title: '搭建总经办、绩效常态化沟通稽核机制',
      description: '联动总经办及绩效模块建立常态化沟通与稽核机制，每日汇总、同步、分析各车间报工数据，重点单独监控中间主要、次要工序报工情况，针对异常问题跟进整改落地。',
      taskGoal: '通过管理督导与绩效约束相结合的方式，形成常态化管控机制，持续稳步提升各车间全工序报工质量与达成率。',
      priority: 'high',
      startDate: new Date('2026-06-15'),
      endDate: new Date('2026-07-31'),
      milestoneId: milestone4.id,
      helpers: ['绩效专员', '总经办'],
      implementationPlan: '是',
      acceptanceStandard: '每日按时输出报工数据分析报表，可独立拆分中间主次工序数据，异常问题可跟踪、可闭环，定期完成阶段复盘。',
      acceptanceDate: new Date('2026-08-01'),
      isKeyTask: true,
    },
    {
      title: '首序末序报工专项提升',
      description: '针对各车间首工序、末工序报工情况开展日常巡检督导，结合每日稽核数据，对薄弱环节针对性整改优化。',
      taskGoal: '稳定提升全车间首、末工序报工完整性与及时性，保障首尾工序报工达标。',
      priority: 'high',
      startDate: new Date('2026-06-07'),
      endDate: new Date('2026-06-30'),
      milestoneId: milestone1.id,
      helpers: ['各车间主任'],
      implementationPlan: '否',
      acceptanceStandard: '全车间首、末工序连续3个工作日报工达成率≥85%。',
      acceptanceDate: new Date('2026-07-01'),
      isKeyTask: true,
    },
    {
      title: '主次工序清单梳理及确认',
      description: '梳理各车间中间工序内容，完成主要工序、次要工序分类清单，明确阶梯式管理与重点管控工序范围，同步上级领导审核确认，锁定最终管控标准。',
      taskGoal: '统一全车间主次工序界定标准，明确阶梯管控范围，为后续数据统计、指标管控、系统配置提供唯一依据。',
      priority: 'high',
      startDate: new Date('2026-06-08'),
      endDate: new Date('2026-06-15'),
      milestoneId: milestone1.id,
      helpers: ['崔总'],
      implementationPlan: '否',
      acceptanceStandard: '输出完整的各车间主次工序分类清单及阶梯管控清单，经领导审核确认定稿，可作为后续系统配置及稽核标准。',
      acceptanceDate: new Date('2026-06-16'),
      isKeyTask: true,
    },
    {
      title: '一、三车间中间工序重点专项管控',
      description: '保留车间原有中间工序正常报工权限，通过系统报表优化，单独拆分主要工序、次要工序报工数据，对两个车间中间工序开展重点监控与专项改善。',
      taskGoal: '重点提升试点车间中间工序报工规范性，实现主次工序报工指标稳步达标。',
      priority: 'high',
      startDate: new Date('2026-06-18'),
      endDate: new Date('2026-07-07'),
      milestoneId: milestone2.id,
      helpers: ['一车间主任', '三车间主任'],
      implementationPlan: '是',
      acceptanceStandard: '系统可独立统计、展示中间主次工序报工数据，试点车间连续3天达成对应指标，问题全部闭环。',
      acceptanceDate: new Date('2026-07-08'),
      isKeyTask: true,
    },
    {
      title: '全车间中间工序报表配置+MES系统优化',
      description: '保持各车间中间工序正常报工权限，完善系统主次工序分类统计功能；优化委外、返工、加单等特殊场景报工流程；结合现场操作痛点迭代优化MES系统操作体验，降低报错、漏报概率。',
      taskGoal: '实现全车间中间主次工序数据精细化统计管理，优化系统操作门槛，提升整体报工准确率与便捷性。',
      priority: 'high',
      startDate: new Date('2026-07-08'),
      endDate: new Date('2026-07-18'),
      milestoneId: milestone3.id,
      helpers: ['各车间主任'],
      implementationPlan: '是',
      acceptanceStandard: '各车间中间工序可正常报工，系统支持主次工序数据独立统计，各类特殊业务流程配置完整，现场优化需求落地生效。',
      acceptanceDate: new Date('2026-07-19'),
      isKeyTask: true,
    },
    {
      title: '全车间中间工序整体提效',
      description: '依托每日数据稽核及绩效管控机制，针对各车间中间主要、次要工序薄弱项开展专项整改、重点督导，全面提升中间工序报工达成率。',
      taskGoal: '实现全车间中间主次工序报工标准化、常态化，整体报工指标稳定达标。',
      priority: 'high',
      startDate: new Date('2026-07-19'),
      endDate: new Date('2026-07-31'),
      milestoneId: milestone4.id,
      helpers: ['各车间管理', '数据统计'],
      implementationPlan: '否',
      acceptanceStandard: '全车间中间主要工序连续3个工作日分别达成对应指标：主要工序≥80%',
      acceptanceDate: new Date('2026-08-01'),
      isKeyTask: true,
    },
    {
      title: '周转箱方案分车间试运行',
      description: '分阶段在二车间、四车间落地周转箱与报工联动试点运行，通过实物绑定管控辅助规范现场报工行为。',
      taskGoal: '借助实物周转管控，提升现场报工及时性、真实性，辅助保障整体报工数据质量。',
      priority: 'medium',
      startDate: new Date('2026-07-16'),
      endDate: new Date('2026-07-31'),
      milestoneId: milestone3.id,
      helpers: ['二车间主任', '四车间主任'],
      implementationPlan: '是',
      acceptanceStandard: '试点产线周转箱与报工联动流程运行正常、功能稳定，满足现场使用要求。',
      acceptanceDate: new Date('2026-08-01'),
      isKeyTask: true,
    },
  ];

  const createdTasks = [];
  for (const taskData of tasks) {
    const task = await prisma.task.create({
      data: {
        projectId: mesProject.id,
        title: taskData.title,
        description: taskData.description,
        taskGoal: taskData.taskGoal,
        priority: taskData.priority,
        status: 'todo',
        progress: 0,
        startDate: taskData.startDate,
        endDate: taskData.endDate,
        milestoneId: taskData.milestoneId,
        helpers: taskData.helpers,
        implementationPlan: taskData.implementationPlan,
        acceptanceStandard: taskData.acceptanceStandard,
        acceptanceDate: taskData.acceptanceDate,
        isKeyTask: taskData.isKeyTask,
        taskRemark: taskData.helpers ? taskData.helpers.join(', ') : null,
      },
    });
    createdTasks.push(task);

    // 指派责任人
    await prisma.taskAssignee.create({
      data: {
      taskId: task.id,
      userId: admin.id,
    },
    });
  }

  console.log('✅ 8个专项任务创建完成');

  // 创建Wiki页面记录项目概述
  await prisma.wikiPage.create({
    data: {
      projectId: mesProject.id,
      title: 'MES报工专项管制计划 - 项目概述',
      isPinned: true,
      sortOrder: 0,
      content: `# MES报工专项管制计划

## 项目背景

为规范车间日常报工行为，夯实全工序报工基础数据，特制定本专项管制计划。

## 项目目标

1. 通过系统入库刚性管控，规范车间日常报工行为
2. 建立常态化沟通与稽核机制，持续稳步提升各车间全工序报工质量与达成率
3. 实现全车间中间主次工序报工标准化、常态化

## 项目周期

2026年6月1日 - 2026年8月31日

## 核心任务

| 序号 | 项目 | 具体内容 |
|------|------|----------|
| 1 | 全车间入库限制统一上线 | 统一配置系统入库拦截规则 |
| 2 | 搭建总经办、绩效常态化沟通稽核机制 | 建立常态化沟通与稽核机制 |
| 3 | 首序末序报工专项提升 | 开展日常巡检督导 |
| 4 | 主次工序清单梳理及确认 | 完成主要工序、次要工序分类清单 |
| 5 | 一、三车间中间工序重点专项管控 | 对两个车间中间工序开展重点监控 |
| 6 | 全车间中间工序报表配置+MES系统优化 | 完善系统功能，优化操作体验 |
| 7 | 全车间中间工序整体提效 | 全面提升中间工序报工达成率 |
| 8 | 周转箱方案分车间试运行 | 周转箱与报工联动试点运行 |
`,
      createdById: admin.id,
      updatedById: admin.id,
    },
  });

  console.log('========================================');
  console.log('✅ MES报工专项管制计划种子数据创建完成!');
  console.log('  项目ID:', mesProject.id);
  console.log('  项目名称:', mesProject.name);
  console.log('  模板ID:', mesReportingPlanTemplate.id);
  console.log('  任务数量:', createdTasks.length);
  console.log('  里程碑数量: 4');
  console.log('========================================');

  return {
    project: mesProject,
    template: mesReportingPlanTemplate,
    tasks: createdTasks,
  };
}

if (require.main === module) {
  seedMESReportingPlan()
    .catch(function(e) {
      console.error('❌ 种子数据创建失败:', e);
      process.exit(1);
    })
    .finally(async function() {
      await prisma.$disconnect();
    });
}

export default seedMESReportingPlan;
