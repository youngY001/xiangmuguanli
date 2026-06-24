/**
 * MES 制造执行系统 - 完整种子数据脚本 (JavaScript)
 * 清空所有数据并创建完整的 MES 项目及所有关联数据
 *
 * 运行方式: node scripts/seed-mes-full.js
 *
 * 包含模块:
 *   用户/部门/团队/项目/Epic/需求(待审批)/任务/里程碑
 *   Sprint/工时(待审批)/风险/缺陷/预算/测试计划/测试用例
 *   Wiki/讨论/发布/OKR/工作流/审批记录(待审批)/通知/系统设置
 */

const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

// ======== 工具函数 ========
function uid() { return crypto.randomUUID(); }
function daysFromNow(d) { const dd = new Date(); dd.setDate(dd.getDate() + d); return dd; }
function daysAgo(d) { const dd = new Date(); dd.setDate(dd.getDate() - d); return dd; }

async function safe(fn, label) {
  try { return await fn(); }
  catch (e) { console.log(`  ⚠ ${label}: ${e.message?.substring(0, 100)}`); return null; }
}

async function safeDelete(modelName, fn) {
  try {
    const result = await fn();
    console.log(`  ✓ ${modelName}: 已删除 ${result.count || 0} 条`);
    return result;
  } catch (e) {
    console.log(`  ⚠ ${modelName} 删除失败: ${e.message?.substring(0, 80)}`);
    return { count: 0 };
  }
}

// ======== 主函数 ========
async function seed() {
  console.log('========================================');
  console.log('  MES 完整种子数据生成');
  console.log('========================================\n');

  // ================================================================
  // 0. 清空所有数据
  // ================================================================
  console.log('[0] 清空所有数据库表数据...');

  // Phase 0: 先删除审批记录（按要求最先删除）
  await safeDelete('approval_records', () => prisma.approvalRecord.deleteMany());

  // Phase 1: 叶子表 - 无其他表引用它们
  await safeDelete('milestone_dependencies', () => prisma.milestoneDependency.deleteMany());
  await safeDelete('task_assignees', () => prisma.taskAssignee.deleteMany());
  await safeDelete('task_tags', () => prisma.taskTag.deleteMany());
  await safeDelete('task_dependencies', () => prisma.taskDependency.deleteMany());
  await safeDelete('task_comments', () => prisma.taskComment.deleteMany());
  await safeDelete('test_executions', () => prisma.testExecution.deleteMany());
  await safeDelete('discussion_replies', () => prisma.discussionReply.deleteMany());
  await safeDelete('file_records', () => prisma.fileRecord.deleteMany());
  await safeDelete('dashboard_widgets', () => prisma.dashboardWidget.deleteMany());
  await safeDelete('activity_logs', () => prisma.activityLog.deleteMany());
  await safeDelete('notifications', () => prisma.notification.deleteMany());
  await safeDelete('api_keys', () => prisma.apiKey.deleteMany());
  await safeDelete('audit_logs', () => prisma.auditLog.deleteMany());
  await safeDelete('wiki_versions', () => prisma.wikiVersion.deleteMany());
  await safeDelete('member_roles', () => prisma.memberRole.deleteMany());

  // Phase 2: 引用叶子表或可独立删除
  await safeDelete('cost_entries', () => prisma.costEntry.deleteMany());
  await safeDelete('key_results', () => prisma.keyResult.deleteMany());
  await safeDelete('time_entries', () => prisma.timeEntry.deleteMany());
  await safeDelete('budget_categories', () => prisma.budgetCategory.deleteMany());
  await safeDelete('workflow_transitions', () => prisma.workflowTransition.deleteMany());
  await safeDelete('workflow_states', () => prisma.workflowState.deleteMany());

  // Phase 3: 引用用户、项目等的核心业务表
  await safeDelete('test_cases', () => prisma.testCase.deleteMany());
  await safeDelete('test_plans', () => prisma.testPlan.deleteMany());
  await safeDelete('objective', () => prisma.objective.deleteMany());
  await safeDelete('budgets', () => prisma.budget.deleteMany());
  await safeDelete('tasks', () => prisma.task.deleteMany());
  await safeDelete('requirements', () => prisma.requirement.deleteMany());
  await safeDelete('defects', () => prisma.defect.deleteMany());
  await safeDelete('risks', () => prisma.risk.deleteMany());
  await safeDelete('releases', () => prisma.release.deleteMany());
  await safeDelete('discussions', () => prisma.discussion.deleteMany());
  await safeDelete('automation_rules', () => prisma.automationRule.deleteMany());
  await safeDelete('wiki_pages', () => prisma.wikiPage.deleteMany());
  await safeDelete('epics', () => prisma.epic.deleteMany());
  await safeDelete('tags', () => prisma.tag.deleteMany());
  await safeDelete('workflows', () => prisma.workflow.deleteMany());
  await safeDelete('milestones', () => prisma.milestone.deleteMany());
  await safeDelete('sprints', () => prisma.sprint.deleteMany());
  await safeDelete('custom_roles', () => prisma.customRole.deleteMany());
  await safeDelete('project_members', () => prisma.projectMember.deleteMany());
  await safeDelete('reports', () => prisma.report.deleteMany());
  await safeDelete('report_templates', () => prisma.reportTemplate.deleteMany());

  // Phase 4: 根表 - 清楚用户关联后删除
  // 先清除用户的 department/team 引用
  await safe('清除用户部门关联', () =>
    prisma.user.updateMany({ data: { departmentId: null, teamId: null } })
  );
  await safeDelete('projects', () => prisma.project.deleteMany());
  await safeDelete('project_templates', () => prisma.projectTemplate.deleteMany());
  await safeDelete('departments', () => prisma.department.deleteMany());
  await safeDelete('teams', () => prisma.team.deleteMany());
  await safeDelete('users', () => prisma.user.deleteMany());
  await safeDelete('system_settings', () => prisma.systemSettings.deleteMany());

  console.log('  ✓ 所有数据已清空\n');

  // ================================================================
  // 1. 创建用户
  // ================================================================
  console.log('[1] 创建用户...');
  const hashedPassword = await bcrypt.hash('admin123', 10);

  // 管理员
  const admin = await prisma.user.create({
    data: {
      email: 'admin@mes.com',
      username: 'mes_admin',
      password: hashedPassword,
      role: 'admin',
      employeeId: 'MES-001',
    }
  });

  // 6 个团队成员
  const memberData = [
    { email: 'zhanggong@mes.com',  username: '张工',   role: 'developer',       employeeId: 'MES-D01' },
    { email: 'ligong@mes.com',     username: '李工',   role: 'developer',       employeeId: 'MES-D02' },
    { email: 'wanggong@mes.com',   username: '王工',   role: 'developer',       employeeId: 'MES-D03' },
    { email: 'zhaogong@mes.com',   username: '赵工',   role: 'developer',       employeeId: 'MES-Q01' },
    { email: 'chenjl@mes.com',     username: '陈经理', role: 'project_manager',  employeeId: 'MES-P01' },
    { email: 'liugong@mes.com',    username: '刘工',   role: 'developer',       employeeId: 'MES-U01' },
  ];
  const members = [];
  for (const md of memberData) {
    const u = await prisma.user.create({
      data: {
        email: md.email,
        username: md.username,
        password: hashedPassword,
        role: md.role,
        employeeId: md.employeeId,
      }
    });
    members.push(u);
  }
  const allUsers = [admin, ...members];
  console.log(`  ✓ ${allUsers.length} 个用户 (1管理员 + 6成员)`);

  // ================================================================
  // 2. 创建部门
  // ================================================================
  console.log('[2] 创建部门与团队...');
  const deptData = [
    { name: '研发部', desc: '负责MES系统开发与维护', managerId: members[4].id },
    { name: '质量部', desc: '负责质量检测与过程控制', managerId: members[3].id },
    { name: '运维部', desc: '负责系统部署与运维支持', managerId: members[5].id },
  ];
  const departments = [];
  for (const dd of deptData) {
    const d = await prisma.department.create({
      data: { name: dd.name, description: dd.desc, managerId: dd.managerId, sortOrder: departments.length + 1 }
    });
    departments.push(d);
  }

  const teamData = [
    { name: '后端开发组', desc: '负责MES后端微服务开发', deptIdx: 0, leaderId: members[1].id },
    { name: '前端开发组', desc: '负责MES前端与看板开发', deptIdx: 0, leaderId: members[2].id },
    { name: '质量控制组', desc: '负责IQC/IPQC流程管理',  deptIdx: 1, leaderId: members[3].id },
  ];
  const teams = [];
  for (const td of teamData) {
    const t = await prisma.team.create({
      data: { name: td.name, description: td.desc, departmentId: departments[td.deptIdx].id, leaderId: td.leaderId }
    });
    teams.push(t);
  }

  // 将用户分配到部门和团队
  await prisma.user.update({ where: { id: members[0].id }, data: { departmentId: departments[0].id, teamId: teams[0].id } });
  await prisma.user.update({ where: { id: members[1].id }, data: { departmentId: departments[0].id, teamId: teams[0].id } });
  await prisma.user.update({ where: { id: members[2].id }, data: { departmentId: departments[0].id, teamId: teams[1].id } });
  await prisma.user.update({ where: { id: members[3].id }, data: { departmentId: departments[1].id, teamId: teams[2].id } });
  await prisma.user.update({ where: { id: members[4].id }, data: { departmentId: departments[0].id, teamId: teams[0].id } });
  await prisma.user.update({ where: { id: members[5].id }, data: { departmentId: departments[2].id, teamId: null } });
  console.log(`  ✓ ${departments.length} 部门, ${teams.length} 团队`);

  // ================================================================
  // 3. 创建项目
  // ================================================================
  console.log('[3] 创建项目...');
  const project = await prisma.project.create({
    data: {
      name: 'MES制造执行系统 v2.0',
      description: '面向离散制造业的新一代MES系统，涵盖生产订单、物料管理、质量管理、设备管理、数据采集与看板',
      status: 'active',
      startDate: daysAgo(120),
      endDate: daysFromNow(60),
    }
  });
  console.log(`  ✓ ${project.name}`);

  // 项目成员
  console.log('[4] 项目成员...');
  for (const u of allUsers) {
    const memberRole = u.role === 'admin' || u.role === 'project_manager' ? 'manager' : 'member';
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: u.id, role: memberRole }
    });
  }
  console.log(`  ✓ ${allUsers.length} 名成员`);

  // ================================================================
  // 5. 创建 Epics
  // ================================================================
  console.log('[5] 创建 Epics...');
  const epicData = [
    { title: '生产订单管理', description: '生产订单创建、排程、下发、执行跟踪、完工报工', color: '#1677ff' },
    { title: '质量管理',     description: '来料检验IQC、过程检验IPQC、SPC统计过程控制、不合格品处理', color: '#fa8c16' },
    { title: '数据与集成',   description: 'PLC数据采集、电子看板、ERP接口集成、生产报表', color: '#13c2c2' },
  ];
  const epics = [];
  for (let i = 0; i < epicData.length; i++) {
    const ed = epicData[i];
    const e = await prisma.epic.create({
      data: {
        projectId: project.id,
        title: ed.title,
        description: ed.description,
        color: ed.color,
        status: 'active',
        startDate: daysAgo(90),
        endDate: daysFromNow(30),
        sortOrder: i + 1,
      }
    });
    epics.push(e);
  }
  console.log(`  ✓ ${epics.length} 个`);

  // ================================================================
  // 6. 创建工作流
  // ================================================================
  console.log('[6] 创建工作流...');
  const workflow = await prisma.workflow.create({
    data: { projectId: project.id, name: 'MES默认工作流', isDefault: true }
  });
  const stateData = [
    { name: 'todo',       color: '#8c8c8c' },
    { name: 'in_progress', color: '#1677ff' },
    { name: 'review',     color: '#722ed1' },
    { name: 'testing',    color: '#fa8c16' },
    { name: 'done',       color: '#52c41a' },
  ];
  const wfStates = [];
  for (let i = 0; i < stateData.length; i++) {
    const s = stateData[i];
    wfStates.push(await prisma.workflowState.create({
      data: { workflowId: workflow.id, name: s.name, color: s.color, sortOrder: i }
    }));
  }
  // 状态转换规则
  const transitions = [
    [0, 1], [1, 2], [2, 3], [3, 4], // 正向: todo → in_progress → review → testing → done
    [1, 0], [2, 0], [3, 1], [4, 1], // 回退
  ];
  for (const [f, t] of transitions) {
    await prisma.workflowTransition.create({
      data: { workflowId: workflow.id, fromStateId: wfStates[f].id, toStateId: wfStates[t].id }
    });
  }
  console.log(`  ✓ ${wfStates.length} 状态, ${transitions.length} 转换`);

  // ================================================================
  // 7. 创建标签
  // ================================================================
  console.log('[7] 创建标签...');
  const tagNames = ['MES核心', '前端', '后端', '数据库', 'PLC通信', '接口', '报表', '性能优化', '安全', '紧急'];
  const tagColors = ['#1677ff', '#52c41a', '#fa8c16', '#722ed1', '#13c2c2', '#eb2f96', '#f5222d', '#faad14', '#a0d911', '#ff4d4f'];
  const tags = [];
  for (let i = 0; i < tagNames.length; i++) {
    const t = await prisma.tag.create({
      data: { projectId: project.id, name: tagNames[i], color: tagColors[i] }
    });
    tags.push(t);
  }
  console.log(`  ✓ ${tags.length} 个`);

  // ================================================================
  // 8. 创建需求（全部 pending_review 状态）
  // ================================================================
  console.log('[8] 创建需求...');
  const requirementData = [
    { e: 0, title: '生产订单创建与导入',          desc: '支持手动创建、Excel批量导入和ERP同步生产订单', priority: 'P0' },
    { e: 0, title: '高级排程算法 APS',           desc: '基于优先级、交期、资源约束的多目标排程算法',   priority: 'P0' },
    { e: 0, title: '工单下发与终端确认',          desc: '工单下发至车间终端，支持扫码确认开工/完工',      priority: 'P1' },
    { e: 1, title: '来料检验 IQC',              desc: '抽样方案配置、检验记录录入与判定',                priority: 'P0' },
    { e: 1, title: 'SPC 统计过程控制',           desc: 'X-R/X-S控制图、CPK/PPK计算、判异规则',          priority: 'P1' },
    { e: 1, title: '不合格品处理流程',            desc: '评审→处置→验证闭环流程',                       priority: 'P1' },
    { e: 2, title: 'PLC 数据采集网关',            desc: '支持OPC UA、Modbus、MQTT多协议采集',            priority: 'P0' },
    { e: 2, title: 'ERP 接口集成',               desc: '与SAP/用友ERP双向同步订单与入库数据',            priority: 'P0' },
  ];
  const requirements = [];
  const reviewers = [admin, members[4], members[3]]; // 管理员、陈经理、赵工 作为审批人
  for (let i = 0; i < requirementData.length; i++) {
    const rd = requirementData[i];
    const req = await prisma.requirement.create({
      data: {
        projectId: project.id,
        epicId: epics[rd.e].id,
        title: rd.title,
        description: rd.desc,
        priority: rd.priority,
        status: 'pending_review',
        creatorId: members[i % members.length].id,
        reviewerId: reviewers[i % reviewers.length].id,
        storyPoints: (i % 2 === 0) ? 8 : 13,
        sortOrder: i + 1,
        tags: [tagNames[i % tagNames.length]],
      }
    });
    requirements.push(req);
  }
  console.log(`  ✓ ${requirements.length} 条需求 (全部 pending_review)`);

  // ================================================================
  // 9. 创建里程碑
  // ================================================================
  console.log('[9] 创建里程碑...');
  const milestoneData = [
    { name: 'M1-架构搭建与核心框架',    desc: '微服务架构设计、CI/CD、数据库Schema', dueDate: daysAgo(80),  status: 'completed' },
    { name: 'M2-订单模块MVP',          desc: '生产订单创建、排程、工单下发核心功能',  dueDate: daysAgo(45),  status: 'completed' },
    { name: 'M3-质量与集成模块',        desc: 'IQC/IPQC + ERP接口联调',             dueDate: daysFromNow(15), status: 'in_progress' },
  ];
  const milestones = [];
  for (let i = 0; i < milestoneData.length; i++) {
    const md = milestoneData[i];
    const m = await prisma.milestone.create({
      data: {
        projectId: project.id,
        name: md.name,
        description: md.desc,
        dueDate: md.dueDate,
        status: md.status,
        sortOrder: i + 1,
        priority: i === 0 ? 'high' : (i === 1 ? 'high' : 'medium'),
        progress: md.status === 'completed' ? 100 : (md.status === 'in_progress' ? 55 : 0),
        tags: [tagNames[i % tagNames.length]],
      }
    });
    milestones.push(m);
  }
  console.log(`  ✓ ${milestones.length} 个`);

  // ================================================================
  // 10. 创建 Sprint
  // ================================================================
  console.log('[10] 创建 Sprint...');
  const sprint = await prisma.sprint.create({
    data: {
      projectId: project.id,
      name: 'Sprint 7 - 质量与集成冲刺',
      goal: '完成IQC/IPQC模块开发和ERP接口集成联调',
      startDate: daysAgo(14),
      endDate: daysFromNow(14),
      status: 'active',
      sortOrder: 7,
    }
  });
  console.log(`  ✓ 1 个 Sprint`);

  // ================================================================
  // 11. 创建任务（覆盖 todo/in_progress/review/done）
  // ================================================================
  console.log('[11] 创建任务...');
  const taskData = [
    { title: '搭建项目脚手架',        desc: '初始化前后端工程、CI/CD流水线',           status: 'done',        priority: 'high',   hours: 16, reqIdx: 0, msIdx: 0 },
    { title: '数据库 Schema 设计',    desc: 'MES核心业务表结构设计与索引优化',          status: 'done',        priority: 'high',   hours: 24, reqIdx: 0, msIdx: 0 },
    { title: '生产订单 CRUD API',     desc: 'RESTful API 实现订单的增删改查',          status: 'done',        priority: 'high',   hours: 32, reqIdx: 0, msIdx: 1 },
    { title: '订单排程引擎开发',       desc: '基于优先级和交期的排程算法实现',           status: 'review',      priority: 'high',   hours: 40, reqIdx: 1, msIdx: 1 },
    { title: '工单下发与终端通知',     desc: 'WebSocket推送工单到车间终端',              status: 'review',      priority: 'medium', hours: 24, reqIdx: 2, msIdx: 1 },
    { title: 'IQC 抽样方案配置',       desc: '支持MIL-STD-1916抽样方案配置',            status: 'in_progress', priority: 'high',   hours: 28, reqIdx: 3, msIdx: 2 },
    { title: 'IQC 检验记录录入页面',   desc: '前端检验记录表单与校验逻辑',               status: 'in_progress', priority: 'high',   hours: 24, reqIdx: 3, msIdx: 2 },
    { title: 'SPC 控制图组件',         desc: '基于 ECharts 的 X-R 控制图实现',          status: 'in_progress', priority: 'medium', hours: 32, reqIdx: 4, msIdx: 2 },
    { title: '不合格品处理工作流',     desc: '评审→处置→验证的审批工作流',               status: 'todo',        priority: 'medium', hours: 20, reqIdx: 5, msIdx: 2 },
    { title: 'OPC UA 客户端开发',      desc: 'Node.js OPC UA客户端，支持订阅与读写',    status: 'todo',        priority: 'high',   hours: 40, reqIdx: 6, msIdx: 2 },
    { title: 'ERP 订单同步接口',       desc: 'SAP RFC/BAPI 生产订单双向同步',           status: 'todo',        priority: 'high',   hours: 36, reqIdx: 7, msIdx: 2 },
    { title: 'ERP 入库同步接口',       desc: '完工入库数据推送到ERP系统',                 status: 'todo',        priority: 'high',   hours: 28, reqIdx: 7, msIdx: 2 },
  ];
  const statusCount = { todo: 0, in_progress: 0, review: 0, done: 0 };
  const tasks = [];
  for (let i = 0; i < taskData.length; i++) {
    const td = taskData[i];
    const t = await prisma.task.create({
      data: {
        projectId: project.id,
        requirementId: requirements[td.reqIdx].id,
        sprintId: sprint.id,
        milestoneId: milestones[td.msIdx].id,
        title: td.title,
        description: td.desc,
        status: td.status,
        priority: td.priority,
        estimatedHours: td.hours,
        startDate: td.status === 'todo' ? daysFromNow(1) : daysAgo(10 + i),
        endDate: td.status === 'done' ? daysAgo(2) : (td.status === 'review' ? daysAgo(1) : null),
        progress: td.status === 'done' ? 100 : (td.status === 'review' ? 90 : (td.status === 'in_progress' ? (30 + Math.floor(Math.random() * 40)) : 0)),
        storyPoints: td.status === 'done' ? td.hours : null,
      }
    });
    // 分配执行人
    const assigneeIds = [
      members[i % members.length].id,
      members[(i + 1) % members.length].id,
    ];
    for (const uid of [...new Set(assigneeIds)]) {
      await safe(() => prisma.taskAssignee.create({ data: { taskId: t.id, userId: uid } }), 'assign');
    }
    // 分配标签
    const taskTagList = [tags[i % tags.length], tags[(i + 3) % tags.length]];
    for (const tag of taskTagList) {
      await safe(() => prisma.taskTag.create({ data: { taskId: t.id, tagId: tag.id } }), 'tag');
    }
    statusCount[td.status]++;
    tasks.push(t);
  }
  console.log(`  ✓ ${tasks.length} 个任务 (todo:${statusCount.todo}, in_progress:${statusCount.in_progress}, review:${statusCount.review}, done:${statusCount.done})`);

  // ================================================================
  // 12. 创建需求审批记录（全部 pending）
  // ================================================================
  console.log('[12] 创建需求审批记录...');
  const reqApprovalRecords = [];
  for (const req of requirements) {
    const record = await prisma.approvalRecord.create({
      data: {
        entityType: 'requirement',
        entityId: req.id,
        entityName: `待审批 - ${req.title}`,
        projectId: project.id,
        result: 'pending',
        reviewNote: `待审批 - MES系统需求: ${req.title}`,
        approverId: req.reviewerId || admin.id,
      }
    });
    reqApprovalRecords.push(record);
  }
  console.log(`  ✓ ${reqApprovalRecords.length} 条需求审批记录 (全部 pending)`);

  // ================================================================
  // 13. 创建工时记录（全部 pending_approval 状态）
  // ================================================================
  console.log('[13] 创建工时记录...');
  const timeEntryData = [
    { taskIdx: 0, userIdx: 0, desc: '脚手架搭建 - 前端工程初始化',     hours: 8,  daysAgo: 3 },
    { taskIdx: 0, userIdx: 1, desc: '脚手架搭建 - 后端工程初始化',     hours: 8,  daysAgo: 3 },
    { taskIdx: 1, userIdx: 1, desc: '数据库Schema设计 - 核心表结构',   hours: 12, daysAgo: 7 },
    { taskIdx: 2, userIdx: 0, desc: '订单CRUD - 列表查询接口',         hours: 8,  daysAgo: 5 },
    { taskIdx: 2, userIdx: 2, desc: '订单CRUD - 创建更新接口',         hours: 8,  daysAgo: 4 },
    { taskIdx: 3, userIdx: 1, desc: '排程引擎 - 优先级排序算法',       hours: 10, daysAgo: 3 },
    { taskIdx: 4, userIdx: 2, desc: '工单下发 - WebSocket推送模块',    hours: 8,  daysAgo: 2 },
    { taskIdx: 5, userIdx: 3, desc: 'IQC配置 - 抽样方案数据模型',      hours: 6,  daysAgo: 1 },
    { taskIdx: 6, userIdx: 2, desc: 'IQC页面 - 检验表单组件开发',      hours: 8,  daysAgo: 1 },
    { taskIdx: 7, userIdx: 0, desc: 'SPC图表 - X-R控制图实现',         hours: 6,  daysAgo: 1 },
  ];
  const timeEntries = [];
  for (let i = 0; i < timeEntryData.length; i++) {
    const td = timeEntryData[i];
    const te = await prisma.timeEntry.create({
      data: {
        taskId: tasks[td.taskIdx].id,
        userId: members[td.userIdx].id,
        date: daysAgo(td.daysAgo),
        hours: td.hours,
        description: td.desc,
        status: 'pending_approval',
      }
    });
    timeEntries.push(te);
  }
  console.log(`  ✓ ${timeEntries.length} 条工时记录 (全部 pending_approval)`);

  // ================================================================
  // 14. 创建工时审批记录（全部 pending）
  // ================================================================
  console.log('[14] 创建工时审批记录...');
  const timeApprovalRecords = [];
  for (const te of timeEntries) {
    const record = await prisma.approvalRecord.create({
      data: {
        entityType: 'time_entry',
        entityId: te.id,
        entityName: `待审批 - ${te.description || '工时记录'}`,
        projectId: project.id,
        result: 'pending',
        reviewNote: `待审批 - MES工时: ${te.description || '工时记录'}`,
        approverId: admin.id,
      }
    });
    timeApprovalRecords.push(record);
  }
  console.log(`  ✓ ${timeApprovalRecords.length} 条工时审批记录 (全部 pending)`);

  // ================================================================
  // 15. 创建风险
  // ================================================================
  console.log('[15] 创建风险...');
  const riskData = [
    { title: 'PLC协议兼容性风险', desc: '不同品牌PLC的OPC UA实现存在差异，可能导致数据采集异常', probability: 'medium', impact: 'high', riskLevel: 'high', status: 'analyzing', mitigation: '提前对接各品牌PLC进行兼容性测试，建立抽象适配层', ownerIdx: 0 },
    { title: 'ERP接口开发延迟',   desc: 'SAP ABAP团队为外部资源，排期不可控',               probability: 'high',   impact: 'high', riskLevel: 'critical', status: 'mitigated', mitigation: '采用Mock环境独立开发接口，后期联调时间预留2周缓冲', ownerIdx: 4 },
    { title: '数据库性能瓶颈',     desc: '高频PLC采集数据写入可能导致数据库性能下降',          probability: 'medium', impact: 'medium', riskLevel: 'medium', status: 'identified', mitigation: '采用时序数据库存储采集数据，读写分离架构', ownerIdx: 1 },
  ];
  const risks = [];
  for (const rd of riskData) {
    const r = await prisma.risk.create({
      data: {
        projectId: project.id,
        title: rd.title,
        description: rd.desc,
        probability: rd.probability,
        impact: rd.impact,
        riskLevel: rd.riskLevel,
        status: rd.status,
        mitigation: rd.mitigation,
        ownerId: members[rd.ownerIdx].id,
      }
    });
    risks.push(r);
  }
  console.log(`  ✓ ${risks.length} 个`);

  // ================================================================
  // 16. 创建缺陷
  // ================================================================
  console.log('[16] 创建缺陷...');
  const defectData = [
    { title: '订单导入日期解析错误',  desc: 'Excel导入后日期格式 yyyy/MM/dd 解析为Invalid Date', severity: 'high', status: 'fixing', stepsToRepro: '1.打开订单导入\n2.上传含日期的Excel\n3.查看导入结果', environment: 'Windows 10 + Chrome', reqIdx: 0, taskIdx: 2 },
    { title: 'SPC控制图X轴标签重叠',  desc: '当数据点超过30条时X轴刻度标签发生重叠',            severity: 'medium', status: 'new', stepsToRepro: '1.导入31+条检验数据\n2.打开X-R控制图\n3.观察X轴标签', environment: 'Chrome 120', reqIdx: 4, taskIdx: 7 },
    { title: '排程结果中工单时间冲突', desc: '同一设备上两个工单的排程时间窗口存在10分钟重叠',      severity: 'high', status: 'confirmed', stepsToRepro: '1.创建3个工单\n2.运行排程\n3.查看甘特图', environment: 'All', reqIdx: 1, taskIdx: 3 },
    { title: '移动端扫码后页面白屏',   desc: 'Android 10设备扫描二维码后页面白屏，需要刷新恢复',    severity: 'critical', status: 'new', stepsToRepro: '1.打开移动端工单页面\n2.点击扫码\n3.扫描二维码', environment: 'Android 10 + 华为P30', reqIdx: 2, taskIdx: null },
  ];
  const defects = [];
  for (const dd of defectData) {
    const d = await prisma.defect.create({
      data: {
        projectId: project.id,
        requirementId: requirements[dd.reqIdx].id,
        taskId: dd.taskIdx !== null ? tasks[dd.taskIdx].id : null,
        title: dd.title,
        description: dd.desc,
        severity: dd.severity,
        status: dd.status,
        stepsToRepro: dd.stepsToRepro,
        environment: dd.environment,
        assignedToId: members[dd.reqIdx % members.length].id,
        reportedById: members[(dd.reqIdx + 1) % members.length].id,
      }
    });
    defects.push(d);
  }
  console.log(`  ✓ ${defects.length} 个`);

  // ================================================================
  // 17. 创建预算
  // ================================================================
  console.log('[17] 创建预算...');
  const budget = await prisma.budget.create({
    data: {
      projectId: project.id,
      name: 'MES v2.0 项目预算',
      totalBudget: 2800000,
      laborRate: 800,
    }
  });
  const catData = [
    { name: '人力成本',   color: '#1677ff' },
    { name: '服务器',     color: '#52c41a' },
    { name: '软件许可',   color: '#fa8c16' },
    { name: '第三方服务', color: '#722ed1' },
    { name: '差旅培训',   color: '#13c2c2' },
  ];
  const categories = [];
  for (let i = 0; i < catData.length; i++) {
    const c = await prisma.budgetCategory.create({
      data: { budgetId: budget.id, name: catData[i].name, color: catData[i].color, sortOrder: i + 1 }
    });
    categories.push(c);
  }
  const costData = [
    { catIdx: 0, desc: '后端开发 - 第1月人力成本', amount: 32000,  date: daysAgo(100) },
    { catIdx: 0, desc: '前端开发 - 第1月人力成本', amount: 28000,  date: daysAgo(100) },
    { catIdx: 1, desc: '阿里云 ECS 服务器 ×4台',  amount: 48000,  date: daysAgo(110) },
    { catIdx: 2, desc: 'OPC UA SDK 商业授权',      amount: 45000,  date: daysAgo(80) },
    { catIdx: 3, desc: 'SAP接口开发外包服务',       amount: 120000, date: daysAgo(60) },
    { catIdx: 4, desc: '工厂出差调研差旅费',         amount: 15000,  date: daysAgo(40) },
  ];
  for (const cd of costData) {
    await prisma.costEntry.create({
      data: {
        budgetId: budget.id,
        categoryId: categories[cd.catIdx].id,
        category: 'custom',
        description: cd.desc,
        amount: cd.amount,
        date: cd.date,
        createdById: admin.id,
      }
    });
  }
  console.log(`  ✓ 1 预算, ${categories.length} 分类, ${costData.length} 条费用`);

  // ================================================================
  // 18. 创建测试计划与测试用例
  // ================================================================
  console.log('[18] 创建测试管理...');
  const testPlan = await prisma.testPlan.create({
    data: {
      projectId: project.id,
      name: 'MES v2.0 Sprint 7 测试计划',
      description: '功能测试、接口测试与集成测试',
      status: 'active',
      sprintId: sprint.id,
      startDate: daysAgo(5),
      endDate: daysFromNow(10),
      createdById: members[3].id,
    }
  });
  const testCaseData = [
    { title: '订单创建 - 正常流程',         type: 'functional', priority: 'P0', steps: '1. 登录系统\n2. 进入订单管理\n3. 点击新建订单\n4. 填写必填信息\n5. 保存', expectedResult: '订单创建成功，列表刷新显示新订单' },
    { title: 'IQC检验 - 抽样判定',           type: 'functional', priority: 'P0', steps: '1. 配置抽样方案\n2. 录入检验数据\n3. 提交判定',    expectedResult: '根据AQL标准正确判定接收/拒收' },
    { title: 'SPC控制图 - 判异规则',         type: 'functional', priority: 'P1', steps: '1. 导入含异常数据\n2. 查看控制图\n3. 查看判异结果', expectedResult: '触发Western Electric规则判异报警' },
    { title: 'API并发 - 200用户',            type: 'api',         priority: 'P0', steps: '1. JMeter配置200并发\n2. 执行订单查询接口\n3. 记录响应时间', expectedResult: 'P99响应时间 < 2秒，无错误' },
    { title: '跨浏览器兼容性测试',            type: 'ui',          priority: 'P2', steps: '1. Chrome打开\n2. Firefox打开\n3. Edge打开\n4. 执行相同操作', expectedResult: '三款浏览器UI渲染一致' },
  ];
  const testCases = [];
  for (const tcd of testCaseData) {
    const tc = await prisma.testCase.create({
      data: {
        projectId: project.id,
        testPlanId: testPlan.id,
        title: tcd.title,
        type: tcd.type,
        priority: tcd.priority,
        status: 'ready',
        steps: tcd.steps,
        expectedResult: tcd.expectedResult,
        createdById: members[3].id,
      }
    });
    testCases.push(tc);
  }
  console.log(`  ✓ 1 测试计划, ${testCases.length} 个测试用例`);

  // ================================================================
  // 19. 创建 Wiki 页面
  // ================================================================
  console.log('[19] 创建 Wiki...');
  const wikiData = [
    {
      title: 'MES 系统架构文档',
      content: '# MES 制造执行系统架构\n\n## 技术栈\n- **前端**: React 18 + TypeScript + Ant Design 5 + ECharts\n- **后端**: Express 5 + Prisma ORM + PostgreSQL 15\n- **中间件**: Redis 7 + BullMQ + MinIO + Socket.IO\n- **部署**: Docker Compose + Nginx\n\n## 微服务模块\n1. 生产订单服务 (Order Service)\n2. 物料管理服务 (Material Service)\n3. 质量管理服务 (Quality Service)\n4. 设备管理服务 (Equipment Service)\n5. 数据采集服务 (DataCollect Service)\n6. 报表看板服务 (Report Service)\n\n## 架构原则\n- 前后端分离，RESTful API\n- JWT 身份认证 + RBAC 权限控制\n- 事件驱动 + 消息队列异步处理\n- 数据库读写分离，热数据缓存',
    },
    {
      title: 'API 接口规范 v2',
      content: '# API 接口规范\n\n## 基础URL\n`https://mes-api.example.com/api/v2`\n\n## 认证方式\n所有接口需在 Header 中携带 JWT Token:\n```\nAuthorization: Bearer <token>\n```\n\n## 响应格式\n```json\n{\n  "success": true,\n  "data": { ... },\n  "pagination": {\n    "page": 1,\n    "pageSize": 20,\n    "total": 150\n  },\n  "error": null\n}\n```\n\n## 主要端点\n| 方法 | 路径 | 说明 |\n|------|------|------|\n| GET | /orders | 生产订单列表 |\n| POST | /orders | 创建生产订单 |\n| GET | /materials/check | 物料齐套检查 |\n| GET | /quality/iqc | IQC检验列表 |\n| GET | /equipment/oee | OEE实时数据 |',
    },
  ];
  const wikis = [];
  for (const wd of wikiData) {
    const w = await prisma.wikiPage.create({
      data: {
        projectId: project.id,
        title: wd.title,
        content: wd.content,
        createdById: admin.id,
        updatedById: admin.id,
      }
    });
    wikis.push(w);
  }
  console.log(`  ✓ ${wikis.length} 个页面`);

  // ================================================================
  // 20. 创建讨论与回复
  // ================================================================
  console.log('[20] 创建讨论与回复...');
  const discData = [
    {
      title: 'PLC数据采集方案讨论',
      content: '工厂现有设备品牌多样（西门子、三菱、ABB），OPC UA 是否是最佳方案？是否考虑 MQTT Sparkplug B？',
      category: 'technical',
      createdByIdx: 0,
      replies: [
        { content: 'OPC UA 是工业4.0标准，西门子PLC从S7-1500开始原生支持。MQTT作为补充方案，用于轻量级设备。建议主用OPC UA + 适配层。', userIdx: 1 },
        { content: '同意张工。可以设计一个协议适配层，底层支持OPC UA/Modbus/MQTT三种协议，上层API统一。', userIdx: 4 },
      ]
    },
    {
      title: '前端图表库选型讨论',
      content: 'SPC控制图和OEE仪表盘需要专业的图表支持，ECharts和AntV G2各有优劣，大家怎么看？',
      category: 'technical',
      createdByIdx: 2,
      replies: [
        { content: 'ECharts生态更成熟，社区资源丰富，控制图有现成的Statistical Chart扩展。', userIdx: 0 },
        { content: 'AntV G2的语法更灵活，适合自定义图表，但学习成本稍高。建议SPC用ECharts，OEE仪表盘用G2。', userIdx: 2 },
      ]
    },
    {
      title: 'Sprint 6 回顾总结',
      content: 'Sprint 6主要完成了订单排程引擎和工单下发模块。整体进度正常，但排程算法调试耗时超出预期。下个Sprint需要注意算法类任务的时间预估。',
      category: 'retrospective',
      createdByIdx: 4,
      replies: [
        { content: '排程算法确实比预期复杂，多约束条件组合测试case很多。建议后续类似任务增加30%缓冲。', userIdx: 1 },
      ]
    },
  ];
  for (const dd of discData) {
    const disc = await prisma.discussion.create({
      data: {
        projectId: project.id,
        title: dd.title,
        content: dd.content,
        category: dd.category,
        createdById: members[dd.createdByIdx].id,
      }
    });
    for (const reply of dd.replies) {
      await prisma.discussionReply.create({
        data: {
          discussionId: disc.id,
          userId: members[reply.userIdx].id,
          content: reply.content,
        }
      });
    }
  }
  console.log(`  ✓ ${discData.length} 个讨论 (含回复)`);

  // ================================================================
  // 21. 创建发布版本
  // ================================================================
  console.log('[21] 创建发布版本...');
  const release = await prisma.release.create({
    data: {
      projectId: project.id,
      version: 'v0.6.0-beta',
      name: 'Sprint 6 测试版',
      description: '包含订单排程引擎、工单下发、报工功能模块的测试版本',
      status: 'released',
      releaseDate: daysAgo(30),
      sprintId: sprint.id,
      createdById: admin.id,
      notes: '## 新功能\n- 生产订单排程引擎\n- 工单下发与终端通知\n- 工序报工\n\n## 修复\n- 日期格式解析问题\n- 大数据量列表性能优化',
    }
  });
  console.log(`  ✓ ${release.version}`);

  // ================================================================
  // 22. 创建 OKR 目标与关键结果
  // ================================================================
  console.log('[22] 创建 OKR...');
  const okrData = [
    {
      title: 'Q1 完成MES核心模块上线',
      desc: '生产订单管理、质量管理、数据与集成三大核心模块通过UAT验收并上线',
      period: 'Q1',
      progress: 65,
      ownerIdx: 4,
      krs: [
        { title: '订单模块功能完成度 ≥ 90%', type: 'percentage', unit: '%', target: 90, current: 95, status: 'completed' },
        { title: '质量模块功能完成度 ≥ 80%', type: 'percentage', unit: '%', target: 80, current: 50, status: 'on_track' },
        { title: 'ERP接口双向同步通过测试', type: 'percentage', unit: '%', target: 100, current: 30, status: 'on_track' },
      ]
    },
    {
      title: 'Q1 系统性能与稳定性达标',
      desc: '确保MES系统在高并发场景下稳定运行，满足车间7×24小时生产需求',
      period: 'Q1',
      progress: 55,
      ownerIdx: 1,
      krs: [
        { title: 'API P99响应 < 2秒',          type: 'percentage', unit: '%', target: 100, current: 80, status: 'on_track' },
        { title: '系统可用性 ≥ 99.9%',          type: 'percentage', unit: '%', target: 99.9, current: 99.9, status: 'completed' },
        { title: 'PLC采集延迟 < 500ms',         type: 'number',    unit: 'ms', target: 500, current: 350, status: 'completed' },
      ]
    },
  ];
  for (const od of okrData) {
    const obj = await prisma.objective.create({
      data: {
        projectId: project.id,
        title: od.title,
        description: od.desc,
        status: 'active',
        progress: od.progress,
        period: od.period,
        periodStart: daysAgo(90),
        periodEnd: daysFromNow(30),
        ownerId: members[od.ownerIdx].id,
      }
    });
    for (let i = 0; i < od.krs.length; i++) {
      const kr = od.krs[i];
      await prisma.keyResult.create({
        data: {
          objectiveId: obj.id,
          title: kr.title,
          type: kr.type,
          unit: kr.unit,
          target: kr.target,
          current: kr.current,
          status: kr.status,
          sortOrder: i + 1,
        }
      });
    }
  }
  console.log(`  ✓ ${okrData.length} 个目标 + ${okrData.reduce((s, o) => s + o.krs.length, 0)} 个关键结果`);

  // ================================================================
  // 23. 创建通知
  // ================================================================
  console.log('[23] 创建通知...');
  const notificationData = [
    { userIdx: 0, title: '新需求待审批',    content: '有 8 条MES系统需求等待审批，请前往审批页面处理',           type: 'warning' },
    { userIdx: 1, title: '任务分配提醒',    content: '你被分配了排程引擎开发任务，优先级为高',                     type: 'info' },
    { userIdx: 4, title: '里程碑即将到期',  content: 'M3-质量与集成模块里程碑将在15天后到期，当前进度55%',          type: 'warning' },
    { userIdx: 3, title: '缺陷待修复提醒',  content: '你有一个"SPC控制图X轴标签重叠"缺陷待修复',                    type: 'error' },
    { userIdx: 0, title: '工时审批提醒',    content: '有 10 条工时记录等待审批',                                  type: 'info' },
    { userIdx: 2, title: 'Sprint进展更新',  content: '当前Sprint已完成30%，请关注IQC模块开发进度',                 type: 'info' },
    { userIdx: 4, title: '风险预警通知',    content: 'ERP接口开发延迟风险评估为"严重"，需关注外部团队排期',          type: 'warning' },
  ];
  for (const nd of notificationData) {
    await prisma.notification.create({
      data: {
        userId: allUsers[nd.userIdx].id,
        title: nd.title,
        content: nd.content,
        type: nd.type,
        isRead: nd.type === 'info',
      }
    });
  }
  console.log(`  ✓ ${notificationData.length} 条`);

  // ================================================================
  // 24. 创建活动日志
  // ================================================================
  console.log('[24] 创建活动日志...');
  const activityData = [
    { action: '创建项目',     target: 'project',     targetDetail: 'MES制造执行系统 v2.0', userIdx: 4 },
    { action: '创建Epic',     target: 'epic',        targetDetail: '质量管理',              userIdx: 4 },
    { action: '创建需求',     target: 'requirement', targetDetail: '生产订单创建与导入',      userIdx: 0 },
    { action: '创建任务',     target: 'task',        targetDetail: '订单排程引擎开发',        userIdx: 1 },
    { action: '提交审批',     target: 'approval',    targetDetail: '8条需求提交审批',          userIdx: 4 },
    { action: '创建测试用例', target: 'testcase',    targetDetail: '订单创建-正常流程',        userIdx: 3 },
  ];
  for (let i = 0; i < activityData.length; i++) {
    const ad = activityData[i];
    await prisma.activityLog.create({
      data: {
        userId: allUsers[ad.userIdx].id,
        action: ad.action,
        target: ad.target,
        targetId: uid().substring(0, 8),
        detail: ad.targetDetail,
      }
    });
  }
  console.log(`  ✓ ${activityData.length} 条`);

  // ================================================================
  // 25. 创建系统设置
  // ================================================================
  console.log('[25] 创建系统设置...');
  const settingsData = [
    { key: 'site_name',        value: 'MES项目管理平台',       category: 'general' },
    { key: 'site_description', value: '面向离散制造业的制造执行系统项目管理平台', category: 'general' },
    { key: 'default_language', value: 'zh-CN',                category: 'general' },
    { key: 'timezone',         value: 'Asia/Shanghai',        category: 'general' },
    { key: 'date_format',      value: 'YYYY-MM-DD',           category: 'display' },
    { key: 'enable_approval',  value: 'true',                 category: 'feature' },
    { key: 'max_file_size_mb', value: '50',                   category: 'upload' },
  ];
  for (const sd of settingsData) {
    await prisma.systemSettings.create({
      data: {
        key: sd.key,
        value: sd.value,
        category: sd.category,
      }
    });
  }
  console.log(`  ✓ ${settingsData.length} 项`);

  // ================================================================
  // 26. 创建自动化规则
  // ================================================================
  console.log('[26] 创建自动化规则...');
  await prisma.automationRule.create({
    data: {
      projectId: project.id,
      name: '任务逾期提醒',
      triggerEvent: 'task_overdue',
      actionType: 'send_notification',
      enabled: true,
    }
  });
  await prisma.automationRule.create({
    data: {
      projectId: project.id,
      name: 'Bug自动分配通知',
      triggerEvent: 'defect_created',
      actionType: 'send_notification',
      enabled: true,
    }
  });
  console.log(`  ✓ 2 条`);

  // ================================================================
  // 汇总统计
  // ================================================================
  console.log('\n========================================');
  console.log('  MES 完整种子数据生成完毕!');
  console.log('========================================');
  console.log(`\n📊 数据统计:`);
  console.log(`  ─────────────────────────────────`);
  console.log(`  用户: ${allUsers.length} (1管理员 + 6成员)`);
  console.log(`  部门: ${departments.length} | 团队: ${teams.length}`);
  console.log(`  项目: 1 (MES制造执行系统 v2.0)`);
  console.log(`  Epics: ${epics.length} | 里程碑: ${milestones.length}`);
  console.log(`  Sprint: 1 | 需求: ${requirements.length} (全部 pending_review)`);
  console.log(`  任务: ${tasks.length} (todo:${statusCount.todo}, in_progress:${statusCount.in_progress}, review:${statusCount.review}, done:${statusCount.done})`);
  console.log(`  需求审批: ${reqApprovalRecords.length} (全部 pending)`);
  console.log(`  工时: ${timeEntries.length} (全部 pending_approval)`);
  console.log(`  工时审批: ${timeApprovalRecords.length} (全部 pending)`);
  console.log(`  风险: ${risks.length} | 缺陷: ${defects.length}`);
  console.log(`  预算: 1 (${categories.length}分类, ${costData.length}条费用)`);
  console.log(`  测试计划: 1 | 测试用例: ${testCases.length}`);
  console.log(`  Wiki: ${wikis.length} | 讨论: ${discData.length}`);
  console.log(`  发布: 1 | OKR: ${okrData.length}目标`);
  console.log(`  通知: ${notificationData.length} | 活动日志: ${activityData.length}`);
  console.log(`  系统设置: ${settingsData.length} | 自动化: 2`);
  console.log(`  工作流: 1 (${wfStates.length}状态, ${transitions.length}转换)`);
  console.log(`  ─────────────────────────────────`);
  console.log(`\n项目ID: ${project.id}`);
  console.log(`管理员账号: admin@mes.com / admin123`);
}

seed()
  .catch(e => {
    console.error('❌ 执行失败:', e.message);
    console.error(e.stack);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());