import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as d3 from 'd3';

const CATS: Record<string, { label: string; c: string }> = {
  planning: { label: '规划层', c: '#7eb8ff' },
  execution: { label: '执行层', c: '#4ecca3' },
  quality: { label: '质量层', c: '#6bcb77' },
  support: { label: '支撑层', c: '#ff9f43' },
  management: { label: '管理层', c: '#ab82ff' },
  infra: { label: '基础设施', c: '#8b9dc3' },
};

interface ModItem {
  id: string;
  name: string;
  cat: string;
  route: string;
  desc: string;
  apis: string[];
  pages: string[];
}

interface LinkDef {
  source: string;
  target: string;
  label: string;
}

const MODS: ModItem[] = [
  { id: 'project', name: '项目管理', cat: 'planning', route: '/projects', desc: '项目全生命周期管理，支持模板化创建和成员协作', apis: ['GET /projects','POST /projects','PUT /projects/:id'], pages: ['ProjectListPage','ProjectDetailPage'] },
  { id: 'epic', name: '史诗管理', cat: 'planning', route: '/epics', desc: '大需求分组，统一规划和追踪', apis: ['GET /epics','POST /epics','PUT /epics/:id'], pages: ['EpicListPage','EpicDetailPage'] },
  { id: 'requirement', name: '需求管理', cat: 'planning', route: '/requirements', desc: '需求提出、多级审批、状态追踪', apis: ['GET /requirements','POST /requirements','PUT /requirements/:id'], pages: ['RequirementListPage','ReviewWorkbenchPage'] },
  { id: 'approval', name: '审批中心', cat: 'planning', route: '/approvals', desc: '需求审批和工时审批统一入口', apis: ['GET /approvals','PUT /approvals/:id'], pages: ['ApprovalCenterPage'] },
  { id: 'task', name: '任务调度', cat: 'execution', route: '/tasks', desc: '任务创建分配，甘特图/看板/列表多视图', apis: ['GET /tasks','POST /tasks','PUT /tasks/:id'], pages: ['SchedulingPage','GanttView','KanbanView'] },
  { id: 'sprint', name: 'Sprint迭代', cat: 'execution', route: '/sprints', desc: '敏捷迭代管理，燃尽图和速度图', apis: ['GET /sprints','POST /sprints','PUT /sprints/:id'], pages: ['SprintListPage','SprintDetailPage'] },
  { id: 'milestone', name: '里程碑', cat: 'execution', route: '/milestones', desc: '项目关键节点管理，支持依赖关系', apis: ['GET /milestones','POST /milestones','PUT /milestones/:id'], pages: ['MilestoneManagementPage'] },
  { id: 'workflow', name: '工作流引擎', cat: 'execution', route: '/workflows', desc: '自定义任务状态流转规则', apis: ['GET /workflows','POST /workflows','PUT /workflows/:id'], pages: ['WorkflowPage'] },
  { id: 'time', name: '工时管理', cat: 'execution', route: '/time-report', desc: '工时填报与审批，关联任务和项目', apis: ['GET /time-entries','POST /time-entries','PUT /time-entries/:id'], pages: ['TimeReportPage'] },
  { id: 'test', name: '测试管理', cat: 'quality', route: '/tests', desc: '测试计划、用例编写、执行记录', apis: ['GET /test-plans','POST /test-plans','GET /test-cases'], pages: ['TestPage'] },
  { id: 'defect', name: '缺陷管理', cat: 'quality', route: '/defects', desc: 'Bug全生命周期管理', apis: ['GET /defects','POST /defects','PUT /defects/:id'], pages: ['DefectPage'] },
  { id: 'risk', name: '风险管理', cat: 'quality', route: '/risks', desc: '风险识别、评估、缓解追踪', apis: ['GET /risks','POST /risks','PUT /risks/:id'], pages: ['RiskPage'] },
  { id: 'release', name: '发布管理', cat: 'quality', route: '/releases', desc: '版本发布计划与追踪', apis: ['GET /releases','POST /releases','PUT /releases/:id'], pages: ['ReleasePage'] },
  { id: 'okr', name: 'OKR目标', cat: 'quality', route: '/okr', desc: '目标与关键结果管理', apis: ['GET /objectives','POST /objectives','PUT /objectives/:id'], pages: ['OKRPage'] },
  { id: 'daily', name: '日报系统', cat: 'support', route: '/daily-reports', desc: '每日工作汇报，自动汇编周报月报', apis: ['GET /daily-reports','POST /daily-reports','PUT /daily-reports/:id'], pages: ['DailyReportPage','CompiledReportPage'] },
  { id: 'wiki', name: 'Wiki知识库', cat: 'support', route: '/wiki', desc: '项目文档管理，支持版本历史', apis: ['GET /wiki','POST /wiki','PUT /wiki/:id'], pages: ['WikiPage'] },
  { id: 'discussion', name: '讨论区', cat: 'support', route: '/discussions', desc: '项目讨论话题，支持分类和回复', apis: ['GET /discussions','POST /discussions'], pages: ['DiscussionListPage','DiscussionDetailPage'] },
  { id: 'file', name: '文件管理', cat: 'support', route: '/files', desc: '文件上传下载预览，MinIO存储', apis: ['GET /files','POST /files','PUT /files/:id'], pages: ['FileListPage'] },
  { id: 'calendar', name: '日历视图', cat: 'support', route: '/calendar', desc: '任务里程碑日历展示', apis: ['GET /calendar'], pages: ['CalendarPage'] },
  { id: 'report', name: '报表中心', cat: 'support', route: '/reports', desc: '周报月报管理，支持PDF导出', apis: ['GET /reports','POST /reports','GET /templates'], pages: ['ReportListPage','ReportPreviewPage'] },
  { id: 'dashboard', name: '仪表盘', cat: 'management', route: '/', desc: '项目概览，自定义Widget布局', apis: ['GET /dashboard','GET /dashboard-widgets'], pages: ['DashboardPage','CustomDashboard'] },
  { id: 'analytics', name: '数据分析', cat: 'management', route: '/analytics', desc: '项目数据分析图表和指标', apis: ['GET /analytics'], pages: ['AnalyticsPage'] },
  { id: 'resource', name: '资源负载', cat: 'management', route: '/resource-load', desc: '人员工作量可视化', apis: ['GET /resource-load'], pages: ['ResourceLoadPage'] },
  { id: 'org', name: '组织架构', cat: 'management', route: '/departments', desc: '部门团队树形管理', apis: ['GET /departments','POST /departments','GET /teams'], pages: ['DepartmentPage','TeamPage'] },
  { id: 'role', name: '角色权限', cat: 'management', route: '/roles', desc: '系统角色+自定义角色RBAC', apis: ['GET /system-roles','GET /custom-roles','PUT /custom-roles/:id'], pages: ['RolesPage'] },
  { id: 'notification', name: '通知中心', cat: 'infra', route: '/notifications', desc: '站内通知WebSocket实时推送', apis: ['GET /notifications','PUT /notifications/:id'], pages: ['NotificationCenterPage'] },
  { id: 'automation', name: '自动化规则', cat: 'infra', route: '/automation-rules', desc: '事件触发自动化操作', apis: ['GET /automation-rules','POST /automation-rules'], pages: ['AutomationRulesPage'] },
  { id: 'integration', name: '第三方集成', cat: 'infra', route: '/integrations', desc: '钉钉飞书企业微信集成', apis: ['GET /integrations','PUT /integrations/:id'], pages: ['IntegrationPage'] },
  { id: 'audit', name: '审计日志', cat: 'infra', route: '/audit-logs', desc: '全操作审计追踪', apis: ['GET /audit-logs','GET /audit-logs/stats'], pages: ['AuditLogPage'] },
  { id: 'trash', name: '回收站', cat: 'infra', route: '/trash', desc: '软删除数据恢复', apis: ['GET /trash','PUT /trash/:id/restore'], pages: ['TrashPage'] },
  { id: 'settings', name: '系统设置', cat: 'infra', route: '/settings', desc: 'SMTPOAuth配置用户偏好', apis: ['GET /preferences','PUT /preferences'], pages: ['SettingsPage','SmtpConfigPage'] },
];

const LINKS: LinkDef[] = [
  { source: 'project', target: 'epic', label: '包含' },
  { source: 'project', target: 'requirement', label: '包含' },
  { source: 'project', target: 'task', label: '包含' },
  { source: 'project', target: 'sprint', label: '包含' },
  { source: 'project', target: 'milestone', label: '包含' },
  { source: 'project', target: 'workflow', label: '配置' },
  { source: 'project', target: 'risk', label: '风险' },
  { source: 'project', target: 'release', label: '发布' },
  { source: 'project', target: 'test', label: '测试' },
  { source: 'epic', target: 'requirement', label: '拆分' },
  { source: 'requirement', target: 'task', label: '拆分' },
  { source: 'requirement', target: 'approval', label: '审批' },
  { source: 'requirement', target: 'defect', label: '产生' },
  { source: 'requirement', target: 'test', label: '验证' },
  { source: 'task', target: 'sprint', label: '归属' },
  { source: 'task', target: 'milestone', label: '关联' },
  { source: 'task', target: 'workflow', label: '流转' },
  { source: 'task', target: 'time', label: '工时' },
  { source: 'task', target: 'daily', label: '日报' },
  { source: 'sprint', target: 'release', label: '发布' },
  { source: 'sprint', target: 'test', label: '测试' },
  { source: 'test', target: 'defect', label: '发现' },
  { source: 'defect', target: 'task', label: '修复' },
  { source: 'time', target: 'approval', label: '审批' },
  { source: 'okr', target: 'task', label: '对齐' },
  { source: 'dashboard', target: 'analytics', label: '分析' },
  { source: 'dashboard', target: 'resource', label: '资源' },
  { source: 'org', target: 'role', label: '权限' },
  { source: 'role', target: 'project', label: '管控' },
  { source: 'automation', target: 'task', label: '触发' },
  { source: 'automation', target: 'notification', label: '通知' },
  { source: 'integration', target: 'notification', label: '推送' },
  { source: 'audit', target: 'project', label: '审计' },
  { source: 'wiki', target: 'project', label: '文档' },
  { source: 'discussion', target: 'project', label: '讨论' },
  { source: 'file', target: 'task', label: '附件' },
  { source: 'calendar', target: 'task', label: '日程' },
  { source: 'calendar', target: 'milestone', label: '日程' },
  { source: 'report', target: 'project', label: '报表' },
];

interface FlowStep { n: string; s: string; }
interface FlowBranch { f: number; t: number | string; l: string; }
interface FlowDef {
  id: string; name: string; c: string;
  steps: FlowStep[];
  branches: FlowBranch[];
  reject?: FlowStep;
  rollback?: FlowStep;
  extra?: FlowStep[];
}

const FLOWS: FlowDef[] = [
  { id: 'req', name: '需求审批流程', c: '#7eb8ff', steps: [
    { n: '需求创建', s: 'draft' }, { n: '待审核', s: 'pending_review' }, { n: '初审中', s: 'reviewing' }, { n: '终审中', s: 'final_review' }, { n: '已通过', s: 'approved' }
  ], branches: [{ f: 2, t: 4, l: '单级直接通过' }], reject: { n: '已驳回', s: 'rejected' } },
  { id: 'task', name: '任务状态流转', c: '#4ecca3', steps: [
    { n: '待办', s: 'todo' }, { n: '进行中', s: 'in_progress' }, { n: '已完成', s: 'done' }
  ], branches: [{ f: 1, t: 3, l: '直接完成' }], extra: [{ n: '已阻塞', s: 'blocked' }] },
  { id: 'sprint', name: 'Sprint迭代流程', c: '#ff9f43', steps: [
    { n: '规划中', s: 'planning' }, { n: '进行中', s: 'active' }, { n: '已完成', s: 'completed' }
  ], branches: [] },
  { id: 'defect', name: '缺陷生命周期', c: '#ff6b6b', steps: [
    { n: '新建', s: 'new' }, { n: '已确认', s: 'confirmed' }, { n: '修复中', s: 'fixing' }, { n: '已修复', s: 'fixed' }, { n: '已验证', s: 'verified' }, { n: '已关闭', s: 'closed' }
  ], branches: [{ f: 4, t: 1, l: '重新打开' }] },
  { id: 'release', name: '发布管理流程', c: '#6bcb77', steps: [
    { n: '计划中', s: 'planned' }, { n: '进行中', s: 'in_progress' }, { n: '测试中', s: 'testing' }, { n: '已发布', s: 'released' }
  ], branches: [{ f: 3, t: 'rb', l: '回滚' }], rollback: { n: '已回滚', s: 'rolled_back' } },
  { id: 'risk', name: '风险管理流程', c: '#ffd93d', steps: [
    { n: '已识别', s: 'identified' }, { n: '分析中', s: 'analyzing' }, { n: '已缓解', s: 'mitigated' }, { n: '已关闭', s: 'closed' }
  ], branches: [] },
  { id: 'time', name: '工时审批流程', c: '#ab82ff', steps: [
    { n: '填报工时', s: 'pending' }, { n: '待审批', s: 'pending_approval' }, { n: '已批准', s: 'approved' }
  ], branches: [{ f: 1, t: 'rj', l: '驳回' }], reject: { n: '已驳回', s: 'rejected' } },
];

interface RoleDef {
  id: string; name: string; c: string; desc: string;
  p: Record<string, string>;
}

const ROLES: RoleDef[] = [
  { id: 'admin', name: '超级管理员', c: '#ff6b6b', desc: '拥有所有模块的管理权限，可配置系统参数',
    p: { project:'M',requirement:'M',task:'M',milestone:'M',sprint:'M',wiki:'M',report:'M',user:'M',role:'M',workflow:'M',file:'M',calendar:'M',dashboard:'M',analytics:'M',discussion:'M',risk:'M',defect:'M',release:'M',okr:'M',test:'M',settings:'M',audit:'M',approval:'M',daily:'M',trash:'M' } },
  { id: 'pm', name: '项目经理', c: '#7eb8ff', desc: '管理项目内所有业务，审批需求和工时',
    p: { project:'M',requirement:'M',task:'M',milestone:'M',sprint:'M',wiki:'M',report:'M',user:'R',role:'R',workflow:'M',file:'M',calendar:'R',dashboard:'R',analytics:'R',discussion:'M',risk:'M',defect:'M',release:'M',okr:'M',test:'M',settings:'R',audit:'R',approval:'M',daily:'M',trash:'M' } },
  { id: 'dev', name: '开发工程师', c: '#4ecca3', desc: '执行任务、填报工时、参与讨论',
    p: { project:'R',requirement:'R',task:'M',milestone:'R',sprint:'R',wiki:'M',report:'-',user:'R',role:'R',workflow:'R',file:'M',calendar:'R',dashboard:'R',analytics:'-',discussion:'M',risk:'R',defect:'R',release:'R',okr:'R',test:'R',settings:'R',audit:'-',approval:'-',daily:'M',trash:'R' } },
  { id: 'tester', name: '测试工程师', c: '#ffd93d', desc: '管理测试用例、执行测试、提交缺陷',
    p: { project:'R',requirement:'R',task:'R',milestone:'R',sprint:'R',wiki:'R',report:'-',user:'R',role:'R',workflow:'R',file:'M',calendar:'R',dashboard:'R',analytics:'-',discussion:'M',risk:'R',defect:'M',release:'R',okr:'R',test:'M',settings:'R',audit:'-',approval:'-',daily:'M',trash:'-' } },
  { id: 'observer', name: '观察者', c: '#8b9dc3', desc: '只读权限，查看所有模块数据',
    p: { project:'R',requirement:'R',task:'R',milestone:'R',sprint:'R',wiki:'R',report:'R',user:'R',role:'R',workflow:'R',file:'R',calendar:'R',dashboard:'R',analytics:'R',discussion:'R',risk:'R',defect:'R',release:'R',okr:'R',test:'R',settings:'R',audit:'R',approval:'R',daily:'R',trash:'R' } },
];

const PLABELS: Record<string, string> = {
  project:'项目',requirement:'需求',task:'任务',milestone:'里程碑',sprint:'Sprint',
  wiki:'Wiki',report:'报表',user:'用户',role:'角色',workflow:'工作流',
  file:'文件',calendar:'日历',dashboard:'仪表盘',analytics:'分析',discussion:'讨论',
  risk:'风险',defect:'缺陷',release:'发布',okr:'OKR',test:'测试',
  settings:'设置',audit:'审计',approval:'审批',daily:'日报',trash:'回收站'
};

type ViewType = 'modules' | 'flows' | 'roles';

export default function BusinessGraphPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [currentView, setCurrentView] = useState<ViewType>('modules');
  const [detailData, setDetailData] = useState<any>(null);
  const [searchText, setSearchText] = useState('');

  const closePanel = useCallback(() => setDetailData(null), []);

  const renderModules = useCallback(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const W = container.clientWidth;
    const H = container.clientHeight;

    d3.select(container).selectAll('*').remove();
    const svgEl = d3.select(container).append('svg').attr('width', W).attr('height', H);
    const gEl = svgEl.append('g');
    svgEl.call(d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.15, 4]).on('zoom', (e) => {
      gEl.attr('transform', e.transform);
    }));

    const defs = svgEl.append('defs');
    const markerData = [['#7eb8ff','arr0'],['#4ecca3','arr1'],['#ff9f43','arr2'],['#8b9dc3','arr3'],['#ab82ff','arr4'],['#ffffff','farr']];
    markerData.forEach(([c, id]) => {
      defs.append('marker').attr('id', id).attr('viewBox', '0 0 12 8').attr('refX', 12).attr('refY', 4)
        .attr('markerWidth', 10).attr('markerHeight', 7).attr('orient', 'auto')
        .append('path').attr('d', 'M0,0 L12,4 L0,8 Z').attr('fill', c + '66');
    });

    const nodes = MODS.map(m => ({ ...m }));
    const edges = LINKS.map(l => ({ source: l.source, target: l.target, label: l.label }));

    const cc: Record<string, number> = {};
    nodes.forEach(n => { cc[n.id] = 0; });
    edges.forEach(e => { cc[e.source] = (cc[e.source] || 0) + 1; cc[e.target] = (cc[e.target] || 0) + 1; });
    let mx = 1;
    Object.values(cc).forEach(v => { if (v > mx) mx = v; });

    const sim = d3.forceSimulation(nodes as d3.SimulationNodeDatum[])
      .force('link', d3.forceLink(edges as d3.SimulationLinkDatum<d3.SimulationNodeDatum>[])
        .id((d: any) => d.id).distance(160).strength(0.4))
      .force('charge', d3.forceManyBody().strength((d: any) => -(300 + (cc[(d as any).id] || 0) * 25)))
      .force('center', d3.forceCenter(W / 2, H / 2))
      .force('collision', d3.forceCollide().radius((d: any) => 70 + ((cc[(d as any).id] || 0) / mx) * 30))
      .force('x', d3.forceX(W / 2).strength(0.03))
      .force('y', d3.forceY(H / 2).strength(0.03));

    const linkG = gEl.append('g');
    const linkLines = linkG.selectAll('line').data(edges).enter().append('line')
      .style('stroke', '#8b9dc3').style('stroke-width', 1.5).style('opacity', 0.2);

    const linkLabels = linkG.selectAll('text').data(edges).enter().append('text')
      .style('font-size', '9px').style('fill', 'rgba(255,255,255,0.2)').style('text-anchor', 'middle')
      .text((d: any) => d.label);

    const nodeG = gEl.append('g');
    const nodeGroups = nodeG.selectAll('g').data(nodes).enter().append('g').style('cursor', 'grab')
      .call(d3.drag<SVGGElement, any>()
        .on('start', (e: any, d: any) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on('drag', (e: any, d: any) => { d.fx = e.x; d.fy = e.y; })
        .on('end', (e: any, d: any) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; })
      );

    nodeGroups.each(function(d: any) {
      const cat = CATS[d.cat];
      const cn = cc[d.id] || 1;
      const w = 130 + (cn / mx) * 40;
      const h = 70 + (cn / mx) * 18;
      (d as any)._w = w;
      (d as any)._h = h;

      const g = d3.select(this);
      g.append('rect').attr('width', w).attr('height', h).attr('rx', 14).attr('ry', 14)
        .attr('fill', cat.c + '18').attr('stroke', cat.c + '80').style('stroke-width', 2.5)
        .style('transition', 'filter 0.2s');
      g.append('text').attr('x', w / 2).attr('y', h * 0.28).style('font-size', '22px').style('fill', cat.c)
        .style('pointer-events', 'none').style('text-anchor', 'middle').style('dominant-baseline', 'central').text(cat.label.charAt(0));
      g.append('text').attr('x', w / 2).attr('y', h * 0.52).style('font-size', '13px').style('font-weight', 700)
        .style('fill', '#e0e6f0').style('pointer-events', 'none').style('text-anchor', 'middle').text(d.name);
      g.append('text').attr('x', w / 2).attr('y', h * 0.72).style('font-size', '9px')
        .style('fill', 'rgba(255,255,255,0.3)').style('pointer-events', 'none').style('text-anchor', 'middle').text(d.route);
      g.append('text').attr('x', w / 2).attr('y', h * 0.90).style('font-size', '9px').style('font-weight', 600)
        .style('fill', cat.c).style('pointer-events', 'none').style('text-anchor', 'middle').text(cat.label);
    });

    nodeGroups.on('click', (e: any, d: any) => { e.stopPropagation(); setDetailData({ type: 'module', data: d }); })
      .on('mouseenter', (e: any, d: any) => {
        const conn: Record<string, boolean> = { [d.id]: true };
        LINKS.forEach(l => { if (l.source === d.id) conn[l.target] = true; if (l.target === d.id) conn[l.source] = true; });
        d3.selectAll('.node-g').style('opacity', (n: any) => conn[(n as any).id] ? 1 : 0.1);
        linkLines.style('opacity', (l: any) => (l.source.id === d.id || l.target.id === d.id) ? 0.85 : 0.05).style('stroke-width', (l: any) => (l.source.id === d.id || l.target.id === d.id) ? 3 : 1.5);
      })
      .on('mouseleave', () => {
        d3.selectAll('.node-g').style('opacity', 1);
        linkLines.style('opacity', 0.2).style('stroke-width', 1.5);
      });

    sim.on('tick', () => {
      linkLines.attr('x1', (d: any) => d.source.x).attr('y1', (d: any) => d.source.y).attr('x2', (d: any) => d.target.x).attr('y2', (d: any) => d.target.y);
      linkLabels.attr('x', (d: any) => (d.source.x + d.target.x) / 2).attr('y', (d: any) => (d.source.y + d.target.y) / 2);
      nodeGroups.attr('transform', (d: any) => `translate(${d.x - d._w / 2},${d.y - d._h / 2})`);
    });

    return () => { sim.stop(); };
  }, []);

  const renderFlows = useCallback(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const W = container.clientWidth;
    const H = container.clientHeight;

    d3.select(container).selectAll('*').remove();
    const svgEl = d3.select(container).append('svg').attr('width', W).attr('height', H);
    const gEl = svgEl.append('g');
    svgEl.call(d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.15, 4]).on('zoom', (e) => {
      gEl.attr('transform', e.transform);
    }));

    const defs = svgEl.append('defs');
    defs.append('marker').attr('id', 'farr').attr('viewBox', '0 0 12 8').attr('refX', 12).attr('refY', 4)
      .attr('markerWidth', 10).attr('markerHeight', 7).attr('orient', 'auto')
      .append('path').attr('d', 'M0,0 L12,4 L0,8 Z').attr('fill', '#ffffff66');

    const rowH = Math.min(H * 0.22, 200);

    FLOWS.forEach((flow, fi) => {
      const cx = (fi % 2 === 0) ? W * 0.28 : W * 0.72;
      const cy = Math.floor(fi / 2) * (rowH + 50) + 130;
      const boxW = 380, boxH = rowH + 30;

      gEl.append('rect').attr('x', cx - boxW / 2).attr('y', cy - 50).attr('width', boxW).attr('height', boxH)
        .attr('rx', 14).attr('ry', 14).attr('fill', flow.c + '06').attr('stroke', flow.c + '15');
      gEl.append('text').attr('x', cx - boxW / 2 + 16).attr('y', cy - 28)
        .style('font-size', '16px').style('font-weight', 800).style('fill', flow.c).text(flow.name);

      const sw = 100, sh = 42, gap = 24;
      const totalW = flow.steps.length * (sw + gap) - gap;
      const startX = cx - totalW / 2;

      flow.steps.forEach((step, si) => {
        const sx = startX + si * (sw + gap);
        const sg = gEl.append('g').attr('transform', `translate(${sx},${cy})`)
          .style('cursor', 'pointer')
          .on('click', () => setDetailData({ type: 'flow', flow, stepIndex: si }));

        sg.append('rect').attr('width', sw).attr('height', sh).attr('rx', 10).attr('ry', 10)
          .attr('fill', flow.c + '20').attr('stroke', flow.c + '90').style('stroke-width', 2);
        sg.append('text').attr('x', sw / 2).attr('y', sh * 0.4)
          .style('font-size', '13px').style('font-weight', 600).style('fill', '#e0e6f0').style('text-anchor', 'middle').style('pointer-events', 'none').text(step.n);
        sg.append('text').attr('x', sw / 2).attr('y', sh * 0.75)
          .style('font-size', '10px').style('fill', flow.c).style('text-anchor', 'middle').style('pointer-events', 'none').text(step.s);

        if (si < flow.steps.length - 1) {
          gEl.append('line')
            .attr('x1', sx + sw + 2).attr('y1', cy + sh / 2)
            .attr('x2', sx + sw + gap - 2).attr('y2', cy + sh / 2)
            .style('stroke', flow.c).style('stroke-width', 2).style('opacity', 0.35)
            .attr('marker-end', 'url(#farr)');
        }
      });

      if (flow.branches && flow.branches.length > 0) {
        flow.branches.forEach(b => {
          const fx = startX + b.f * (sw + gap) + sw / 2;
          gEl.append('text').attr('x', fx).attr('y', cy - 12)
            .style('font-size', '10px').style('fill', flow.c + 'bb').text(b.l);
        });
      }

      let extraX = startX + flow.steps.length * (sw + gap) + 20;
      if (flow.extra) {
        flow.extra.forEach(ex => {
          gEl.append('rect').attr('x', extraX).attr('y', cy).attr('width', sw).attr('height', sh).attr('rx', 10)
            .attr('fill', '#ff6b6b18').attr('stroke', '#ff6b6b70');
          gEl.append('text').attr('x', extraX + sw / 2).attr('y', cy + sh * 0.4)
            .style('font-size', '13px').style('font-weight', 600).style('fill', '#e0e6f0').style('text-anchor', 'middle').text(ex.n);
          gEl.append('text').attr('x', extraX + sw / 2).attr('y', cy + sh * 0.75)
            .style('font-size', '10px').style('fill', '#ff6b6b').style('text-anchor', 'middle').text(ex.s);
          extraX += sw + gap;
        });
      }
      if (flow.reject) {
        gEl.append('rect').attr('x', extraX).attr('y', cy).attr('width', sw).attr('height', sh).attr('rx', 10)
          .attr('fill', '#ff6b6b18').attr('stroke', '#ff6b6b70');
        gEl.append('text').attr('x', extraX + sw / 2).attr('y', cy + sh * 0.4)
          .style('font-size', '13px').style('font-weight', 600).style('fill', '#e0e6f0').style('text-anchor', 'middle').text(flow.reject.n);
        gEl.append('text').attr('x', extraX + sw / 2).attr('y', cy + sh * 0.75)
          .style('font-size', '10px').style('fill', '#ff6b6b').style('text-anchor', 'middle').text(flow.reject.s);
      }
      if (flow.rollback) {
        gEl.append('rect').attr('x', extraX).attr('y', cy).attr('width', sw).attr('height', sh).attr('rx', 10)
          .attr('fill', '#ffd93d18').attr('stroke', '#ffd93d70');
        gEl.append('text').attr('x', extraX + sw / 2).attr('y', cy + sh * 0.4)
          .style('font-size', '13px').style('font-weight', 600).style('fill', '#e0e6f0').style('text-anchor', 'middle').text(flow.rollback.n);
        gEl.append('text').attr('x', extraX + sw / 2).attr('y', cy + sh * 0.75)
          .style('font-size', '10px').style('fill', '#ffd93d').style('text-anchor', 'middle').text(flow.rollback.s);
      }
    });
  }, []);

  const renderRoles = useCallback(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const W = container.clientWidth;

    d3.select(container).selectAll('*').remove();
    const svgEl = d3.select(container).append('svg').attr('width', W).attr('height', 800);
    const gEl = svgEl.append('g');
    svgEl.call(d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.15, 4]).on('zoom', (e) => {
      gEl.attr('transform', e.transform);
    }));

    const pkeys = Object.keys(PLABELS);
    const ch = 32, lw = 90, hh = 36, rw = 90;
    const sx = Math.max(60, (W - (lw + ROLES.length * rw)) / 2);
    const sy = 110;

    gEl.append('text').attr('x', W / 2).attr('y', 60)
      .style('font-size', '18px').style('font-weight', 800).style('fill', '#7eb8ff').style('text-anchor', 'middle')
      .text('角色权限矩阵 - RBAC 权限体系');
    gEl.append('text').attr('x', W / 2).attr('y', 84)
      .style('font-size', '12px').style('fill', '#5a7a9a').style('text-anchor', 'middle')
      .text('M = 管理权限 | R = 只读权限 | - = 无权限');

    const gg = gEl.append('g').attr('transform', `translate(${sx},${sy})`);
    gg.append('text').attr('x', lw / 2).attr('y', hh / 2 + 4)
      .style('font-size', '10px').style('fill', '#5a7a9a').style('text-anchor', 'middle').style('font-weight', 600).text('模块');
    ROLES.forEach((r, i) => {
      gg.append('text').attr('x', lw + i * rw + rw / 2).attr('y', hh / 2 + 4)
        .style('font-size', '11px').style('fill', r.c).style('text-anchor', 'middle').style('font-weight', 700).text(r.name);
    });

    pkeys.forEach((pk, pi) => {
      const py = hh + pi * (ch + 3);
      gg.append('rect').attr('x', 0).attr('y', py).attr('width', lw).attr('height', ch).attr('rx', 5)
        .attr('fill', 'rgba(255,255,255,.03)');
      gg.append('text').attr('x', lw / 2).attr('y', py + ch / 2 + 3)
        .style('font-size', '10px').style('fill', '#8aa').style('text-anchor', 'middle').text(PLABELS[pk]);

      ROLES.forEach((r, ri) => {
        const rx = lw + ri * rw;
        const perm = r.p[pk] || '-';
        const bg = perm === 'M' ? 'rgba(78,204,163,.12)' : perm === 'R' ? 'rgba(255,183,77,.08)' : 'rgba(255,255,255,.02)';
        const fc = perm === 'M' ? '#4ecca3' : perm === 'R' ? '#ffb74d' : '#444';
        const txt = perm === 'M' ? '管理' : perm === 'R' ? '只读' : '-';
        gg.append('rect').attr('x', rx).attr('y', py).attr('width', rw).attr('height', ch).attr('rx', 5)
          .attr('fill', bg).attr('stroke', fc + '30').style('stroke-width', 1);
        gg.append('text').attr('x', rx + rw / 2).attr('y', py + ch / 2 + 3)
          .style('font-size', '10px').style('fill', fc).style('text-anchor', 'middle').style('font-weight', 700).text(txt);
      });
    });

    const mb = sy + hh + pkeys.length * (ch + 3) + 40;
    const cardW = 180, cardH = 100;
    const totalCardW = ROLES.length * cardW;
    const cardGap = (W - totalCardW) / (ROLES.length + 1);

    ROLES.forEach((r, ri) => {
      const rx = cardGap + ri * (cardW + cardGap);
      const cg = gEl.append('g').attr('transform', `translate(${rx},${mb})`).style('cursor', 'pointer')
        .on('click', () => setDetailData({ type: 'role', role: r }));
      cg.append('rect').attr('width', cardW).attr('height', cardH).attr('rx', 14)
        .attr('fill', r.c + '12').attr('stroke', r.c + '40').style('stroke-width', 2);
      cg.append('text').attr('x', cardW / 2).attr('y', 30)
        .style('font-size', '14px').style('font-weight', 700).style('fill', r.c).style('text-anchor', 'middle').text(r.name);
      const mc = Object.values(r.p).filter(x => x === 'M').length;
      const rc = Object.values(r.p).filter(x => x === 'R').length;
      cg.append('text').attr('x', cardW / 2).attr('y', 55)
        .style('font-size', '11px').style('fill', 'rgba(255,255,255,.4)').style('text-anchor', 'middle')
        .text(`管理 ${mc} 模块 | 只读 ${rc} 模块`);
      cg.append('text').attr('x', cardW / 2).attr('y', 78)
        .style('font-size', '11px').style('fill', '#7a8a9a').style('text-anchor', 'middle')
        .text(r.desc.substring(0, 18) + (r.desc.length > 18 ? '...' : ''));
    });
  }, []);

  useEffect(() => {
    if (currentView === 'modules') renderModules();
    else if (currentView === 'flows') renderFlows();
    else renderRoles();
  }, [currentView, renderModules, renderFlows, renderRoles]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value.toLowerCase();
    setSearchText(e.target.value);
    if (!containerRef.current || currentView !== 'modules') return;
    if (!q) {
      d3.select(containerRef.current).selectAll('.node-g').style('opacity', 1);
      return;
    }
    const matched: Record<string, boolean> = {};
    MODS.forEach(m => {
      if (m.name.toLowerCase().includes(q) || m.route.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q)) {
        matched[m.id] = true;
      }
    });
    d3.select(containerRef.current).selectAll('.node-g').style('opacity', (d: any) => matched[(d as any).id] ? 1 : 0.08);
  };

  const renderDetailPanel = () => {
    if (!detailData) return null;

    if (detailData.type === 'module') {
      const m: ModItem = detailData.data;
      const cat = CATS[m.cat];
      const rels = LINKS.filter(l => l.source === m.id || l.target === m.id).map(l => {
        const oid = l.source === m.id ? l.target : l.source;
        const om = MODS.find(x => x.id === oid);
        return om ? { mod: om, dir: l.source === m.id ? '→' : '←', label: l.label } : null;
      }).filter(Boolean) as { mod: ModItem; dir: string; label: string }[];

      return (
        <>
          <div style={{ fontSize: 22, fontWeight: 800, color: cat.c }}>{m.name}</div>
          <div style={{ display: 'inline-block', fontSize: 12, padding: '4px 12px', borderRadius: 6, marginBottom: 12, fontWeight: 600, background: cat.c + '18', color: cat.c }}>{cat.label}</div>
          <p style={{ fontSize: 13, color: '#8aa', lineHeight: 1.7, marginBottom: 14 }}>{m.desc}</p>

          <div style={{ fontSize: 11, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1.5, margin: '20px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 5, fontWeight: 700 }}>API 接口 ({m.apis.length})</div>
          {m.apis.map((a) => {
            const mt = a.split(' ')[0];
            const cl = mt === 'GET' ? 'mget' : mt === 'POST' ? 'mpost' : mt === 'PUT' ? 'mput' : 'mdel';
            return (
              <div key={a} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', margin: '3px 0', background: 'rgba(255,255,255,0.03)', borderRadius: 6, fontSize: 12, fontFamily: 'Consolas, monospace' }}>
                <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 3, fontWeight: 700, background: cl === 'mget' ? 'rgba(78,204,163,.15)' : cl === 'mpost' ? 'rgba(126,184,255,.15)' : cl === 'mput' ? 'rgba(255,183,77,.15)' : 'rgba(255,107,107,.15)', color: cl === 'mget' ? '#4ecca3' : cl === 'mpost' ? '#7eb8ff' : cl === 'mput' ? '#ffb74d' : '#ff6b6b' }}>{mt}</span>
                {a.substring(mt.length)}
              </div>
            );
          })}

          <div style={{ fontSize: 11, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1.5, margin: '20px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 5, fontWeight: 700 }}>前端页面 ({m.pages.length})</div>
          {m.pages.map((p) => (
            <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', margin: '3px 0', background: 'rgba(255,255,255,0.03)', borderRadius: 6, fontSize: 12, color: '#8aa', fontFamily: 'Consolas, monospace' }}>{p}</div>
          ))}

          <div style={{ fontSize: 11, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1.5, margin: '20px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 5, fontWeight: 700 }}>关联模块 ({rels.length})</div>
          {rels.map((r, i) => {
            const rc = CATS[r.mod.cat];
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', margin: '3px 0', background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: 13 }}>
                <span style={{ color: rc.c, fontWeight: 600 }}>{r.mod.name}</span>
                <span style={{ color: '#4a6a8a', marginLeft: 'auto' }}>{r.dir}</span>
                <span style={{ fontSize: 11, color: '#6a8' }}>{r.label}</span>
              </div>
            );
          })}
        </>
      );
    }

    if (detailData.type === 'flow') {
      const flow: FlowDef = detailData.flow;
      const si: number = detailData.stepIndex;
      const step = flow.steps[si];
      return (
        <>
          <div style={{ fontSize: 22, fontWeight: 800, color: flow.c }}>{flow.name}</div>
          <div style={{ display: 'inline-block', fontSize: 12, padding: '4px 12px', borderRadius: 6, marginBottom: 12, fontWeight: 600, background: flow.c + '18', color: flow.c }}>当前步骤：{step.n}（{step.s}）</div>
          <div style={{ fontSize: 11, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1.5, margin: '20px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 5, fontWeight: 700 }}>完整流程步骤</div>
          {flow.steps.map((st, i) => (
            <React.Fragment key={`step-${st.n}`}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', margin: '4px 0', background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: 13 }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, flexShrink: 0, background: i === si ? flow.c : flow.c + '25', color: i === si ? '#fff' : flow.c }}>{i + 1}</div>
                <span style={{ flex: 1, fontWeight: i === si ? 700 : 400, color: i === si ? '#fff' : '#aaa' }}>{st.n}</span>
                <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 4, fontWeight: 600, background: flow.c + '15', color: flow.c }}>{st.s}</span>
              </div>
              {i < flow.steps.length - 1 && <div style={{ textAlign: 'center', color: '#4a6a8a', margin: '4px 0' }}>|</div>}
            </React.Fragment>
          ))}
          {flow.branches && flow.branches.length > 0 && (
            <>
              <div style={{ fontSize: 11, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1.5, margin: '20px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 5, fontWeight: 700 }}>分支路径</div>
              {flow.branches.map((b) => (
                <div key={`branch-${b.f}-${b.l}`} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', margin: '4px 0', background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: 13 }}>
                  <span style={{ color: '#ff9f43' }}>*</span>
                  <span>从「{flow.steps[b.f].n}」{b.l}</span>
                </div>
              ))}
            </>
          )}
          {flow.reject && (
            <>
              <div style={{ fontSize: 11, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1.5, margin: '20px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 5, fontWeight: 700 }}>异常路径</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', margin: '4px 0', background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: 13 }}>
                <span style={{ color: '#ff6b6b' }}>X</span>
                <span>{flow.reject.n}（{flow.reject.s}）</span>
              </div>
            </>
          )}
        </>
      );
    }

    if (detailData.type === 'role') {
      const role: RoleDef = detailData.role;
      const pkeys = Object.keys(PLABELS);
      return (
        <>
          <div style={{ fontSize: 22, fontWeight: 800, color: role.c }}>{role.name}</div>
          <div style={{ display: 'inline-block', fontSize: 12, padding: '4px 12px', borderRadius: 6, marginBottom: 12, fontWeight: 600, background: role.c + '18', color: role.c }}>角色权限</div>
          <p style={{ fontSize: 13, color: '#8aa', lineHeight: 1.7, marginBottom: 14 }}>{role.desc}</p>
          <div style={{ fontSize: 11, color: '#4a6a8a', textTransform: 'uppercase', letterSpacing: 1.5, margin: '20px 0 8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 5, fontWeight: 700 }}>权限详情（{pkeys.length} 个模块）</div>
          <div style={{ fontSize: 11, color: '#8aa', marginBottom: 8 }}>M = 管理权限 | R = 只读权限 | - = 无权限</div>
          {pkeys.map(pk => {
            const perm = role.p[pk] || '-';
            const fc = perm === 'M' ? '#4ecca3' : perm === 'R' ? '#ffb74d' : '#555';
            const txt = perm === 'M' ? '管理' : perm === 'R' ? '只读' : '-';
            return (
              <div key={pk} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', fontSize: 12 }}>
                <span style={{ width: 70, color: '#8aa' }}>{PLABELS[pk]}</span>
                <span style={{ color: fc, fontWeight: 700 }}>{txt}</span>
              </div>
            );
          })}
        </>
      );
    }

    return null;
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#0a0e1a', color: '#e0e6f0', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 100, background: 'rgba(10,14,26,0.95)', backdropFilter: 'blur(16px)', borderBottom: '1px solid rgba(255,255,255,0.08)', padding: '12px 24px', display: 'flex', alignItems: 'center', gap: 16 }}>
        <h1 style={{ fontSize: 17, fontWeight: 700, color: '#7eb8ff', whiteSpace: 'nowrap', margin: 0 }}>业务全景图</h1>
        <div style={{ display: 'flex', gap: 4 }}>
          {(['modules', 'flows', 'roles'] as ViewType[]).map(v => (
            <button
              key={v}
              onClick={() => { setCurrentView(v); setDetailData(null); }}
              style={{
                padding: '7px 18px', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer',
                border: `1px solid ${currentView === v ? 'rgba(126,184,255,0.35)' : 'rgba(255,255,255,0.1)'}`,
                background: currentView === v ? 'rgba(126,184,255,0.15)' : 'rgba(255,255,255,0.04)',
                color: currentView === v ? '#7eb8ff' : '#8aa',
                transition: 'all 0.2s'
              }}
            >
              {v === 'modules' ? '模块全景' : v === 'flows' ? '流程流转' : '角色权限'}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={searchText}
          onChange={handleSearch}
          placeholder="搜索模块..."
          style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, padding: '8px 14px', color: '#e0e6f0', fontSize: 13, width: 200, outline: 'none' }}
        />
        <div style={{ marginLeft: 'auto', fontSize: 12, color: '#5a7a9a' }}>
          {currentView === 'modules' && `${MODS.length} 个模块 | ${LINKS.length} 条关联`}
          {currentView === 'flows' && `${FLOWS.length} 个业务流程 | ${FLOWS.reduce((s, f) => s + f.steps.length, 0)} 个状态节点`}
          {currentView === 'roles' && `${ROLES.length} 个角色 | ${Object.keys(PLABELS).length} 个权限模块`}
        </div>
      </div>

      <div ref={containerRef} style={{ width: '100%', height: '100%', paddingTop: 56 }} />

      <div style={{ position: 'absolute', bottom: 16, left: 16, zIndex: 100, background: 'rgba(10,14,26,0.92)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '14px 18px' }}>
        <div style={{ fontSize: 11, color: '#4a6a8a', marginBottom: 10, letterSpacing: 1.5, fontWeight: 700 }}>
          {currentView === 'modules' ? '架构分层' : currentView === 'flows' ? '业务流程' : '角色列表'}
        </div>
        {currentView === 'modules' && Object.entries(CATS).map(([k, v]) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 12 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: v.c, display: 'inline-block' }} />
            {v.label}
          </div>
        ))}
        {currentView === 'flows' && FLOWS.map(f => (
          <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 12 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: f.c, display: 'inline-block' }} />
            {f.name}
          </div>
        ))}
        {currentView === 'roles' && ROLES.map(r => (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 12 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: r.c, display: 'inline-block' }} />
            {r.name}
          </div>
        ))}
      </div>

      {detailData && (
        <div style={{ position: 'absolute', right: 0, top: 56, bottom: 0, width: 460, zIndex: 99, background: 'rgba(10,14,26,0.97)', backdropFilter: 'blur(20px)', borderLeft: '1px solid rgba(255,255,255,0.06)', overflowY: 'auto', padding: 24 }}>
          <button onClick={closePanel} style={{ position: 'absolute', top: 14, right: 14, background: 'none', border: 'none', color: '#5a7a9a', fontSize: 20, cursor: 'pointer' }}>✕</button>
          {renderDetailPanel()}
        </div>
      )}
    </div>
  );
}
