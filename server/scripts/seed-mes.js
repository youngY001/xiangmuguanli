/**
 * MES 制造执行系统 - 种子数据脚本 (JavaScript)
 * 创建完整的 MES 项目及所有关联数据
 *
 * 运行方式: node scripts/seed-mes.js
 */

const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

// ======== 工具函数 ========
function uid() { return crypto.randomUUID(); }
function daysFromNow(d) { const dd = new Date(); dd.setDate(dd.getDate() + d); return dd; }
function daysAgo(d) { const dd = new Date(); dd.setDate(dd.getDate() - d); return dd; }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function pickN(arr, n) { const s = [...arr].sort(() => Math.random() - 0.5); return s.slice(0, n); }

async function safe(fn, label) {
  try { return await fn(); }
  catch (e) { console.log(`  ⚠ ${label}: ${e.message?.substring(0, 80)}`); return null; }
}

// ======== 主函数 ========
async function seed() {
  console.log('========================================');
  console.log('  MES 种子数据生成');
  console.log('========================================\n');

  // 0. 清理旧数据
  console.log('[0] 清理旧MES数据...');
  const oldProject = await prisma.project.findFirst({ where: { name: 'MES制造执行系统 v2.0' } });
  if (oldProject) {
    await prisma.project.delete({ where: { id: oldProject.id } });
    console.log('  ✓ 已清理旧MES项目');
  } else {
    console.log('  ✓ 无旧数据');
  }

  // 1. 用户
  console.log('[1] 创建用户...');
  const hashedPassword = await bcrypt.hash('admin123', 10);
  let admin = await prisma.user.findFirst({ where: { email: 'admin@mes.com' } });
  if (!admin) {
    admin = await prisma.user.create({ data: { email: 'admin@mes.com', username: 'mes_admin', password: hashedPassword, role: 'admin', employeeId: 'MES-001' } });
  } else {
    admin = await prisma.user.update({ where: { id: admin.id }, data: { password: hashedPassword, role: 'admin' } });
  }

  const memberEmails = [
    { email: 'dev1@mes.com', username: '张工', role: 'developer', employeeId: 'MES-D01', password: hashedPassword },
    { email: 'dev2@mes.com', username: '李工', role: 'developer', employeeId: 'MES-D02', password: hashedPassword },
    { email: 'dev3@mes.com', username: '王工', role: 'developer', employeeId: 'MES-D03', password: hashedPassword },
    { email: 'qa1@mes.com', username: '赵工', role: 'developer', employeeId: 'MES-Q01', password: hashedPassword },
    { email: 'pm1@mes.com', username: '陈经理', role: 'project_manager', employeeId: 'MES-P01', password: hashedPassword },
    { email: 'ui1@mes.com', username: '刘工', role: 'developer', employeeId: 'MES-U01', password: hashedPassword },
    { email: 'ops1@mes.com', username: '周工', role: 'developer', employeeId: 'MES-O01', password: hashedPassword },
  ];
  const members = [];
  for (const md of memberEmails) {
    let u = await prisma.user.findFirst({ where: { email: md.email } });
    if (!u) u = await prisma.user.create({ data: md });
    else u = await prisma.user.update({ where: { id: u.id }, data: { password: hashedPassword } });
    members.push(u);
  }
  const allUsers = [admin, ...members];
  console.log(`  ✓ ${allUsers.length} 个用户`);

  // 2. 项目
  console.log('[2] 创建项目...');
  let project = await prisma.project.findFirst({ where: { name: 'MES制造执行系统 v2.0' } });
  if (!project) {
    project = await prisma.project.create({ data: { name: 'MES制造执行系统 v2.0', description: '面向离散制造业的新一代MES系统', status: 'active', startDate: daysAgo(120), endDate: daysFromNow(60) } });
  }
  console.log(`  ✓ ${project.name}`);

  // 3. 项目成员
  console.log('[3] 项目成员...');
  for (const u of allUsers) {
    const exists = await prisma.projectMember.findFirst({ where: { projectId: project.id, userId: u.id } });
    if (!exists) {
      await prisma.projectMember.create({ data: { projectId: project.id, userId: u.id, role: u.role === 'admin' || u.role === 'project_manager' ? 'manager' : 'member' } });
    }
  }
  console.log(`  ✓ 完成`);

  // 4. Epics
  console.log('[4] Epics...');
  const epicData = [
    { title: '生产订单管理', description: '生产订单创建、排程、下发、执行跟踪、完工报工', color: '#1677ff' },
    { title: '物料管理', description: '物料齐套检查、线边仓管理、物料追溯', color: '#52c41a' },
    { title: '质量管理', description: '来料检验IQC、过程检验IPQC、SPC统计、不合格品处理', color: '#fa8c16' },
    { title: '设备管理', description: '设备台账、OEE监控、点检保养', color: '#722ed1' },
    { title: '数据采集与看板', description: 'PLC数据采集、电子看板、生产报表', color: '#13c2c2' },
    { title: '基础数据与集成', description: '物料主数据、BOM、ERP接口集成', color: '#eb2f96' },
  ];
  const epics = [];
  for (const ed of epicData) {
    const e = await prisma.epic.create({ data: { projectId: project.id, title: ed.title, description: ed.description, color: ed.color, status: 'active', startDate: daysAgo(90), endDate: daysFromNow(30) } });
    epics.push(e);
  }
  console.log(`  ✓ ${epics.length} 个`);

  // 5. 里程碑
  console.log('[5] 里程碑...');
  const msData = [
    { name: 'M1-架构搭建', desc: '微服务架构设计、CI/CD', dueDate: daysAgo(80), status: 'completed' },
    { name: 'M2-订单模块MVP', desc: '生产订单核心功能', dueDate: daysAgo(45), status: 'completed' },
    { name: 'M3-物料质量模块', desc: '物料+质量联调', dueDate: daysAgo(10), status: 'in_progress' },
    { name: 'M4-设备管理模块', desc: 'OEE+PLC采集', dueDate: daysFromNow(30), status: 'pending' },
    { name: 'M5-集成测试UAT', desc: '全系统测试', dueDate: daysFromNow(50), status: 'pending' },
    { name: 'M6-上线', desc: '正式切换', dueDate: daysFromNow(60), status: 'pending' },
  ];
  const milestones = [];
  for (const md of msData) {
    const m = await prisma.milestone.create({ data: { projectId: project.id, name: md.name, description: md.desc, dueDate: md.dueDate, status: md.status } });
    milestones.push(m);
  }
  console.log(`  ✓ ${milestones.length} 个`);

  // 6. 工作流
  console.log('[6] 工作流...');
  const workflow = await prisma.workflow.create({ data: { projectId: project.id, name: 'MES默认工作流', isDefault: true } });
  const stateNames = [
    { name: 'todo', color: '#8c8c8c' }, { name: 'in_progress', color: '#1677ff' },
    { name: 'review', color: '#722ed1' }, { name: 'testing', color: '#fa8c16' },
    { name: 'done', color: '#52c41a' }, { name: 'blocked', color: '#ff4d4f' },
  ];
  const wfStates = [];
  for (const s of stateNames) {
    wfStates.push(await prisma.workflowState.create({ data: { workflowId: workflow.id, name: s.name, color: s.color } }));
  }
  const transitions = [[0,1],[1,2],[2,3],[3,4],[1,0],[2,0],[3,1],[4,1],[0,5],[1,5],[2,5],[3,5],[5,0],[5,1]];
  for (const [f,t] of transitions) {
    await prisma.workflowTransition.create({ data: { workflowId: workflow.id, fromStateId: wfStates[f].id, toStateId: wfStates[t].id } });
  }
  console.log(`  ✓ ${wfStates.length} 状态, ${transitions.length} 转换`);

  // 7. 需求
  console.log('[7] 需求...');
  const reqTemplates = [
    { e:0, title: '生产订单创建与导入', desc: '手动创建+Excel批量导入+ERP同步', priority: 'P0' },
    { e:0, title: '高级排程算法APS', desc: '多约束排程算法', priority: 'P0' },
    { e:0, title: '工单下发与确认', desc: '终端扫码确认', priority: 'P0' },
    { e:0, title: '报工与工时统计', desc: '按工序报工', priority: 'P1' },
    { e:0, title: '生产进度看板', desc: '实时进度展示', priority: 'P1' },
    { e:1, title: '物料齐套检查', desc: 'BOM展开+缺料预警', priority: 'P0' },
    { e:1, title: '线边仓管理', desc: '扫码出入库', priority: 'P0' },
    { e:1, title: '物料追溯链', desc: '正向/反向追溯', priority: 'P1' },
    { e:1, title: '呆滞料预警', desc: '超期预警', priority: 'P2' },
    { e:2, title: '来料检验IQC', desc: '抽样方案+检验记录', priority: 'P0' },
    { e:2, title: '过程检验IPQC', desc: 'X-R控制图', priority: 'P0' },
    { e:2, title: 'SPC统计过程控制', desc: 'CPK/PPK计算', priority: 'P1' },
    { e:2, title: '不合格品处理', desc: '评审→处置→验证', priority: 'P1' },
    { e:3, title: '设备台账管理', desc: '设备基础信息维护', priority: 'P0' },
    { e:3, title: 'OEE实时监控', desc: 'PLC采集+OEE计算', priority: 'P0' },
    { e:3, title: '设备点检与保养', desc: '周期计划+移动端', priority: 'P1' },
    { e:4, title: 'PLC数据采集网关', desc: 'OPC UA/Modbus/MQTT', priority: 'P0' },
    { e:4, title: '车间电子看板', desc: 'LED+Andon', priority: 'P1' },
    { e:4, title: '生产报表平台', desc: '日报/周报/月报', priority: 'P1' },
    { e:5, title: '物料主数据管理', desc: '编码/BOM/版本', priority: 'P0' },
    { e:5, title: 'ERP接口集成', desc: 'SAP/用友双向同步', priority: 'P0' },
  ];
  const requirements = [];
  for (const rt of reqTemplates) {
    const reviewerId = pick(members).id;
    const req = await prisma.requirement.create({ data: { projectId: project.id, epicId: epics[rt.e].id, title: rt.title, description: rt.desc, priority: rt.priority, status: 'approved', creatorId: pick(members).id, reviewerId, storyPoints: Math.floor(Math.random() * 21) + 3 } });
    requirements.push(req);
  }
  console.log(`  ✓ ${requirements.length} 个`);

  // 8. Sprints
  console.log('[8] Sprints...');
  const sprints = [];
  for (let i = 0; i < 8; i++) {
    const sd = daysAgo(120 - i * 14);
    const ed = daysAgo(120 - i * 14 - 13);
    const sp = await prisma.sprint.create({ data: { projectId: project.id, name: `Sprint ${i+1}`, goal: i<4?'核心框架':i<6?'业务开发':'集成测试', startDate: sd, endDate: ed, status: i<5?'completed':i<7?'active':'planning' } });
    sprints.push(sp);
  }
  console.log(`  ✓ ${sprints.length} 个`);

  // 9. 标签
  console.log('[9] 标签...');
  const tagNames = ['MES核心','前端','后端','数据库','PLC通信','接口','报表','性能优化','安全','紧急'];
  const tags = [];
  for (const n of tagNames) {
    let tag = await prisma.tag.findFirst({ where: { projectId: project.id, name: n } });
    if (!tag) {
      tag = await prisma.tag.create({ data: { projectId: project.id, name: n, color: '#'+Math.floor(Math.random()*16777215).toString(16).padStart(6,'0') } });
    }
    tags.push(tag);
  }
  console.log(`  ✓ ${tags.length} 个`);

  // 10. 任务
  console.log('[10] 任务...');
  const taskTemplates = [
    { title: '搭建项目脚手架', desc: '初始化前后端、CI/CD', status: 'done', priority: 'high', hours: 16 },
    { title: '架构设计文档', desc: '微服务+API+ER图', status: 'done', priority: 'high', hours: 24 },
    { title: '数据库Schema设计', desc: 'MES核心表结构', status: 'done', priority: 'high', hours: 32 },
    { title: '用户权限体系', desc: 'RBAC+JWT', status: 'done', priority: 'high', hours: 20 },
    { title: '生产订单CRUD', desc: 'RESTful API', status: 'done', priority: 'high', hours: 40 },
    { title: 'Excel批量导入', desc: '解析+校验', status: 'done', priority: 'medium', hours: 24 },
    { title: '订单排程引擎', desc: '优先级+交期排程', status: 'done', priority: 'high', hours: 40 },
    { title: '工单看板前端', desc: 'React组件', status: 'done', priority: 'high', hours: 32 },
    { title: '报工功能', desc: '工序完工报工', status: 'done', priority: 'medium', hours: 24 },
    { title: '物料齐套检查算法', desc: 'BOM展开+缺料预警', status: 'in_progress', priority: 'high', hours: 36 },
    { title: '线边仓移动端', desc: 'UniApp', status: 'in_progress', priority: 'high', hours: 48 },
    { title: 'IQC来料检验', desc: '抽样+检验记录', status: 'in_progress', priority: 'high', hours: 32 },
    { title: 'SPC控制图', desc: 'ECharts实现', status: 'in_progress', priority: 'medium', hours: 24 },
    { title: '不合格品处理流程', desc: '评审→处置→验证', status: 'todo', priority: 'medium', hours: 20 },
    { title: '设备台账CRUD', desc: '设备信息维护', status: 'todo', priority: 'high', hours: 24 },
    { title: 'OPC UA数据采集', desc: 'Node.js客户端', status: 'todo', priority: 'high', hours: 48 },
    { title: 'OEE实时计算', desc: '可用率×性能率×质量率', status: 'todo', priority: 'high', hours: 32 },
    { title: '车间电子看板', desc: 'WebSocket推送', status: 'todo', priority: 'medium', hours: 40 },
    { title: '日报自动生成', desc: 'Word/PDF+邮件', status: 'todo', priority: 'medium', hours: 24 },
    { title: 'ERP接口-订单同步', desc: 'SAP RFC/BAPI', status: 'todo', priority: 'high', hours: 40 },
    { title: 'ERP接口-入库同步', desc: '完工入库推送', status: 'todo', priority: 'high', hours: 32 },
    { title: '端到端集成测试', desc: '全链路', status: 'todo', priority: 'high', hours: 40 },
    { title: '性能压测与优化', desc: 'JMeter+Redis', status: 'todo', priority: 'medium', hours: 24 },
    { title: '用户培训文档', desc: '操作手册+FAQ', status: 'todo', priority: 'low', hours: 16 },
  ];
  const tasks = [];
  for (let i = 0; i < taskTemplates.length; i++) {
    const tt = taskTemplates[i];
    const si = Math.min(Math.floor(i/4), sprints.length-1);
    const ri = i % requirements.length;
    const assigneeIds = pickN(allUsers, Math.floor(Math.random()*3)+1).map(u => u.id);
    // 使用 createMany 简化 assignee和tag创建
    const t = await prisma.task.create({
      data: {
        projectId: project.id,
        requirementId: requirements[ri].id,
        sprintId: sprints[si].id,
        title: tt.title,
        description: tt.desc,
        status: tt.status,
        priority: tt.priority,
        estimatedHours: tt.hours,
        startDate: sprints[si].startDate,
        endDate: tt.status === 'done' ? sprints[si].endDate : null,
        progress: tt.status === 'done' ? 100 : tt.status === 'in_progress' ? Math.floor(Math.random()*70)+10 : 0,
      },
    });
    // 添加assignees和tags（独立操作）
    for (const uid of assigneeIds) {
      await safe(() => prisma.taskAssignee.create({ data: { taskId: t.id, userId: uid } }), 'assign');
    }
    for (const tag of pickN(tags, Math.floor(Math.random()*2)+1)) {
      await safe(() => prisma.taskTag.create({ data: { taskId: t.id, tagId: tag.id } }), 'tag');
    }
    tasks.push(t);
  }
  console.log(`  ✓ ${tasks.length} 个`);

  // 11. 风险
  console.log('[11] 风险...');
  const riskData = [
    { t: 'PLC协议兼容性风险', d: '不同品牌OPC UA差异', p: 'medium', i: 'high', m: '提前兼容性测试' },
    { t: 'ERP接口开发延迟', d: 'SAP ABAP外部团队', p: 'high', i: 'high', m: 'Mock环境独立开发' },
    { t: '数据库性能瓶颈', d: '高频写入', p: 'medium', i: 'medium', m: '时序数据库存储' },
    { t: '移动端兼容性', d: '设备品牌繁杂', p: 'low', i: 'low', m: 'UniApp跨平台' },
    { t: '核心人员离职', d: '关键岗位流失', p: 'low', i: 'high', m: '知识文档+交叉培训' },
  ];
  const risks = [];
  for (const rd of riskData) {
    risks.push(await prisma.risk.create({
      data: {
        projectId: project.id, title: rd.t, description: rd.d, probability: rd.p, impact: rd.i,
        riskLevel: (rd.p==='high'&&rd.i==='high')?'critical':(rd.p==='high'||rd.i==='high')?'high':'medium',
        status: Math.random()>0.5?'active':'mitigated', mitigation: rd.m, ownerId: pick(members).id,
      }
    }));
  }
  console.log(`  ✓ ${risks.length} 个`);

  // 12. 缺陷
  console.log('[12] 缺陷...');
  const defectData = [
    { t: '订单导入日期格式错误', d: 'yyyy/MM/dd解析错误', s: 'high', step: '导入Excel→查看日期', env: 'Win10+Chrome' },
    { t: 'SPC控制图X轴重叠', d: '50+数据点标签重叠', s: 'medium', step: '导入51条数据→查看控制图', env: 'Chrome/Firefox' },
    { t: '物料齐套计算偏差', d: '替代料未考虑', s: 'medium', step: '配置替代料→齐套检查', env: 'All' },
    { t: '移动端扫码白屏', d: 'Android10扫码空白', s: 'high', step: '扫码→白屏', env: 'Android10+华为P30' },
    { t: 'OEE报表PDF排版错乱', d: '表格列宽不固定', s: 'low', step: '导出PDF→打开', env: 'All' },
    { t: '报工负数工时校验缺失', d: '允许输入负数', s: 'critical', step: '输入-8小时→提交', env: 'All' },
  ];
  const defects = [];
  for (const dd of defectData) {
    defects.push(await prisma.defect.create({
      data: {
        projectId: project.id, title: dd.t, description: dd.d, severity: dd.s,
        status: pick(['open','in_progress','fixed','closed']),
        stepsToRepro: dd.step, environment: dd.env,
        assignedToId: pick(members).id, reportedById: pick(members).id,
      }
    }));
  }
  console.log(`  ✓ ${defects.length} 个`);

  // 13. 测试计划
  console.log('[13] 测试管理...');
  const testPlan = await prisma.testPlan.create({
    data: {
      projectId: project.id, name: 'MES v2.0集成测试计划',
      description: '功能测试+接口测试+性能测试', status: 'active',
      sprintId: sprints[6].id, startDate: daysAgo(5), endDate: daysFromNow(20), createdById: pick(members).id,
    }
  });
  const testCaseData = [
    { t: '订单创建-正常流程', type: 'functional', p: 'P0', steps: '1.登录\n2.创建订单\n3.保存', exp: '创建成功' },
    { t: '订单创建-必填校验', type: 'functional', p: 'P1', steps: '1.留空必填\n2.保存', exp: '提示必填' },
    { t: 'Excel导入-100条', type: 'performance', p: 'P1', steps: '1.准备Excel\n2.导入\n3.计时', exp: '<30秒' },
    { t: '排程-多约束', type: 'functional', p: 'P0', steps: '1.创建20个订单\n2.运行排程', exp: '可行结果' },
    { t: '齐套检查-缺料', type: 'functional', p: 'P0', steps: '1.减少库存\n2.齐套检查', exp: '提示缺料' },
    { t: 'OPC UA-1000设备', type: 'performance', p: 'P0', steps: '1.模拟1000设备\n2.启动网关', exp: '全部正常' },
    { t: 'SPC判异规则', type: 'functional', p: 'P0', steps: '1.导入异常数据\n2.查看控制图', exp: '触发报警' },
    { t: 'API并发-500用户', type: 'api', p: 'P0', steps: '1.JMeter 500并发\n2.请求接口', exp: 'P99<2秒' },
    { t: '跨浏览器兼容', type: 'ui', p: 'P2', steps: '1.Chrome/Firefox/Edge\n2.操作', exp: 'UI一致' },
    { t: 'RFID/NFC扫码', type: 'functional', p: 'P1', steps: '1.打开移动端\n2.扫描', exp: '读取正确' },
  ];
  const testCases = [];
  for (const tc of testCaseData) {
    testCases.push(await prisma.testCase.create({
      data: {
        projectId: project.id, testPlanId: testPlan.id, title: tc.t, type: tc.type, priority: tc.p,
        status: pick(['passed','pending','failed','blocked']), steps: tc.steps, expectedResult: tc.exp, createdById: pick(members).id,
      }
    }));
  }
  // 执行记录
  for (const tc of pickN(testCases, Math.floor(testCases.length*0.7))) {
    await prisma.testExecution.create({
      data: { testCaseId: tc.id, testPlanId: testPlan.id, executedById: pick(members).id, status: pick(['passed','failed']), actualResult: '与预期一致', executedAt: daysAgo(Math.floor(Math.random()*5)) }
    });
  }
  console.log(`  ✓ 计划:${testCases.length}个用例`);

  // 14. 工时
  console.log('[14] 工时...');
  let teCount = 0;
  for (const task of tasks.filter(t => t.status !== 'todo')) {
    for (let d = 0; d < Math.floor(Math.random()*8)+1; d++) {
      await prisma.timeEntry.create({
        data: { taskId: task.id, userId: pick(allUsers).id, date: daysAgo(d+1), hours: Math.floor(Math.random()*8)+1, description: `${task.title}工作`, status: 'approved' }
      });
      teCount++;
    }
  }
  console.log(`  ✓ ${teCount} 条`);

  // 15. 预算
  console.log('[15] 预算...');
  const budget = await prisma.budget.create({ data: { projectId: project.id, name: 'MES v2.0预算', totalBudget: 2800000, laborRate: 800 } });
  const catNames = [{ n: '人力成本', c: '#1677ff' }, { n: '服务器', c: '#52c41a' }, { n: '软件许可', c: '#fa8c16' }, { n: '第三方服务', c: '#722ed1' }, { n: '差旅培训', c: '#13c2c2' }];
  const cats = [];
  for (let i = 0; i < catNames.length; i++) {
    cats.push(await prisma.budgetCategory.create({ data: { budgetId: budget.id, name: catNames[i].n, color: catNames[i].c, sortOrder: i+1 } }));
  }
  const costData = [
    { c:0, d: '后端开发-1月', a: 32000, dt: daysAgo(100) },
    { c:0, d: '前端开发-1月', a: 28000, dt: daysAgo(100) },
    { c:1, d: '阿里云ECS-4台', a: 48000, dt: daysAgo(110) },
    { c:2, d: 'OPC UA SDK', a: 45000, dt: daysAgo(80) },
    { c:3, d: 'SAP接口外包', a: 120000, dt: daysAgo(60) },
    { c:4, d: '工厂出差调研', a: 15000, dt: daysAgo(40) },
  ];
  for (const cd of costData) {
    await prisma.costEntry.create({ data: { budgetId: budget.id, categoryId: cats[cd.c].id, category: 'custom', description: cd.d, amount: cd.a, date: cd.dt, createdById: admin.id } });
  }
  console.log(`  ✓ ${cats.length}分类,${costData.length}条费用`);

  // 16. Wiki
  console.log('[16] Wiki...');
  const wikis = [
    { t: 'MES系统架构', c: '# MES架构\n- 前端: React+TS+AntD+ECharts\n- 后端: Express5+Prisma+PG\n- 中间件: Redis+BullMQ+MinIO+Socket.IO' },
    { t: 'API接口规范', c: '# API规范\n- RESTful: /api/{resource}\n- 认证: JWT\n- 格式: {success,data,pagination,error}' },
    { t: '数据库设计', c: '# DB设计\n- projects: 主表\n- tasks: 任务\n- sprints: 迭代' },
    { t: '部署运维手册', c: '# 部署\n- Node18+/PG15+/Redis7+/MinIO\n- docker-compose up -d' },
  ];
  const createdWikis = [];
  for (const w of wikis) {
    createdWikis.push(await prisma.wikiPage.create({ data: { projectId: project.id, title: w.t, content: w.c, createdById: admin.id } }));
  }
  console.log(`  ✓ ${createdWikis.length} 个`);

  // 17. 讨论
  console.log('[17] 讨论...');
  const discData = [
    { t: 'PLC采集方案讨论', c: 'OPC UA还是MQTT？', cat: 'technical' },
    { t: '前端图表库选型', c: 'ECharts vs AntV G2', cat: 'technical' },
    { t: 'Sprint 3回顾', c: '回顾改进点', cat: 'retrospective' },
  ];
  for (const d of discData) {
    await prisma.discussion.create({ data: { projectId: project.id, title: d.t, content: d.c, category: d.cat, createdById: pick(allUsers).id } });
  }
  console.log(`  ✓ ${discData.length} 个`);

  // 18. 发布
  console.log('[18] 发布...');
  const rls = [
    { v: 'v0.1.0-alpha', n: 'MVP-Alpha', d: '框架搭建', s: 'completed', dt: daysAgo(90) },
    { v: 'v0.5.0-beta', n: '内测版', d: '订单+物料核心', s: 'completed', dt: daysAgo(30) },
    { v: 'v0.9.0-rc1', n: '候选发布版', d: '全模块完成', s: 'pending', dt: daysFromNow(15) },
    { v: 'v1.0.0', n: '正式版', d: '生产上线', s: 'planned', dt: daysFromNow(60) },
  ];
  for (const r of rls) {
    await prisma.release.create({ data: { projectId: project.id, version: r.v, name: r.n, description: r.d, status: r.s, releaseDate: r.dt, createdById: admin.id } });
  }
  console.log(`  ✓ ${rls.length} 个`);

  // 19. OKR
  console.log('[19] OKR...');
  const obj = await prisma.objective.create({ data: { projectId: project.id, title: 'Q1完成MES核心上线', description: '订单+物料+质量三大模块', status: 'active', progress: 65, period: 'Q1', ownerId: pick(members).id } });
  const krs = [
    { t: '订单模块≥90%', target: 90, curr: 95, unit: 'percent' },
    { t: '物料模块≥85%', target: 85, curr: 70, unit: 'percent' },
    { t: '质量模块≥80%', target: 80, curr: 45, unit: 'percent' },
    { t: '测试覆盖率≥80%', target: 80, curr: 62, unit: 'percent' },
  ];
  for (const kr of krs) {
    await prisma.keyResult.create({ data: { objectiveId: obj.id, title: kr.t, target: kr.target, current: kr.curr, unit: kr.unit, status: kr.curr>=kr.target?'completed':'in_progress', sortOrder: 0 } });
  }
  console.log(`  ✓ 1目标,${krs.length}KR`);

  // 20. 自动化规则
  console.log('[20] 自动化规则...');
  await prisma.automationRule.create({ data: { projectId: project.id, name: '任务过期提醒', triggerEvent: 'task_overdue', actionType: 'send_notification', enabled: true } });
  await prisma.automationRule.create({ data: { projectId: project.id, name: 'Bug自动分配', triggerEvent: 'defect_created', actionType: 'assign_user', enabled: true } });
  console.log(`  ✓ 2条`);

  // 21. 活动日志
  console.log('[21] 活动日志...');
  const actions = ['创建项目','创建需求','创建任务','完成任务','提交审批','更新状态'];
  for (let i = 0; i < 30; i++) {
    await prisma.activityLog.create({ data: { userId: pick(allUsers).id, action: pick(actions), target: pick(['project','task','requirement']), targetId: uid().substring(0,8) } });
  }
  console.log(`  ✓ 30条`);

  // 22. 通知
  console.log('[22] 通知...');
  for (const u of allUsers) {
    await prisma.notification.create({ data: { userId: u.id, title: '项目进度更新', content: `MES项目完成度${Math.floor(Math.random()*30)+50}%`, type: 'info' } });
  }
  console.log(`  ✓ ${allUsers.length}条`);

  console.log('\n========================================');
  console.log('  MES种子数据生成完毕!');
  console.log('========================================');
  console.log(`\n数据统计:`);
  console.log(`  项目: 1 (MES制造执行系统 v2.0)`);
  console.log(`  用户: ${allUsers.length} | Epics: ${epics.length} | 里程碑: ${milestones.length}`);
  console.log(`  Sprints: ${sprints.length} | 需求: ${requirements.length} | 任务: ${tasks.length}`);
  console.log(`  风险: ${risks.length} | 缺陷: ${defects.length} | 测试用例: ${testCases.length}`);
  console.log(`  工时: ${teCount} | 预算条目: ${costData.length} | Wiki: ${createdWikis.length}`);
  console.log(`  讨论: ${discData.length} | 发布: ${rls.length} | OKR: ${krs.length}KR`);
  console.log('\n项目ID: ' + project.id);
}

seed().catch(e => { console.error('失败:', e.message); process.exit(1); }).finally(() => prisma.$disconnect());