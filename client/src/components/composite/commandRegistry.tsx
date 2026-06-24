import {
  DashboardOutlined,
  ProjectOutlined,
  FileTextOutlined,
  CalendarOutlined,
  RocketOutlined,
  FlagOutlined,
  HighlightOutlined,
  BellOutlined,
  TeamOutlined,
  ReadOutlined,
  MessageOutlined,
  WarningOutlined,
  BugOutlined,
  ExperimentOutlined,
  FileOutlined,
  FileDoneOutlined,
  BarChartOutlined,
  ClockCircleOutlined,
  FundOutlined,
  AuditOutlined,
  DollarOutlined,
  TagsOutlined,
  ThunderboltOutlined,
  CloudUploadOutlined,
  TrophyOutlined,
  SettingOutlined,
  SafetyOutlined,
  BranchesOutlined,
  CopyOutlined,
  ApiOutlined,
  MailOutlined,
  LinkOutlined,
  CloudSyncOutlined,
  HeartOutlined,
  DeleteOutlined,
  ApartmentOutlined,
  PlusOutlined,
  SearchOutlined,
  BulbOutlined,
  SunOutlined,
  MoonOutlined,
  QuestionCircleOutlined,
  UserOutlined,
  LogoutOutlined,
  PartitionOutlined,
  GlobalOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import React from 'react';

export interface CommandItem {
  id: string;
  label: string;
  section: CommandSection;
  icon?: React.ReactNode;
  shortcut?: string;
  keywords?: string[];
  action: () => void;
  priority?: number;
}

export type CommandSection = 'search' | 'navigation' | 'action' | 'setting';

export interface CommandSectionConfig {
  key: CommandSection;
  label: string;
  labelIcon: React.ReactNode;
  order: number;
}

export const COMMAND_SECTIONS: CommandSectionConfig[] = [
  { key: 'search', label: '搜索', labelIcon: <SearchOutlined />, order: 0 },
  { key: 'action', label: '操作', labelIcon: <ThunderboltOutlined />, order: 1 },
  { key: 'navigation', label: '导航', labelIcon: <BulbOutlined />, order: 2 },
  { key: 'setting', label: '设置', labelIcon: <SettingOutlined />, order: 3 },
];

const PINYIN_MAP: Record<string, string> = {
  '仪表盘': 'ybp', '任务看板': 'rwkb', '日程': 'rc', '通知': 'tz', '站会': 'zh',
  '项目列表': 'xmlb', '需求管理': 'xqgl', '排期管理': 'pqgl', '里程碑': 'lcb',
  '路线图': 'lxt', '发布管理': 'fbgl', 'Wiki': 'wiki', '方案管理': 'fagl',
  '项目讨论': 'xmtl', '风险管理': 'fxgl', '缺陷管理': 'qxgl', '测试管理': 'csgl',
  '文件管理': 'wjgl', '日报汇报': 'rbhb', '编译报告': 'bybg', '项目汇报': 'xmhb',
  '工时统计': 'gstj', '数据分析': 'sjfx', '审批中心': 'spzx', '成本管理': 'cbgl',
  '标签管理': 'bqgl', '资源负载': 'zyfz', '批量导入': 'pldr', '禅道迁移': 'ztdqy', 'OKR': 'okr',
  '用户管理': 'yhgl', '组织架构': 'zzjg', '团队管理': 'tdgl', '角色权限': 'jsqx',
  '工作流': 'gzl', '自动化': 'zdh', '项目模板': 'xmmb', '系统设置': 'xtsz',
  '集成配置': 'jcpz', '邮件配置': 'yjpz', '自动备份': 'zdbf', '审计日志': 'sjrz',
  '系统监控': 'xtjk', '回收站': 'hsz', '个人中心': 'grzx', 'Sprint': 'sprint',
  'Epic': 'epic', '数据库关系图': 'sjkgxt', '业务全景图': 'ywqjt',
  '创建任务': 'cjrw', '创建需求': 'cjxq', '创建项目': 'cjxm', '填写日报': 'tzrb',
  '切换主题': 'qhzt', '快捷键帮助': 'kjjbz', '刷新页面': 'sxym', '退出登录': 'tcdl',
  '搜索': 'ss', '全局搜索': 'qjss',
};

export function getPinyin(label: string): string {
  if (PINYIN_MAP[label]) return PINYIN_MAP[label];
  let result = '';
  for (const char of label) {
    if (PINYIN_MAP[char]) {
      result += PINYIN_MAP[char];
    } else if (/[a-zA-Z0-9]/.test(char)) {
      result += char.toLowerCase();
    }
  }
  return result;
}

export function buildNavigationCommands(navigate: (path: string) => void): CommandItem[] {
  return [
    { id: 'nav-dashboard', label: '仪表盘', section: 'navigation', icon: <DashboardOutlined />, keywords: ['首页', '主页', 'dashboard'], action: () => navigate('/') },
    { id: 'nav-tasks', label: '任务看板', section: 'navigation', icon: <ProjectOutlined />, keywords: ['任务', '看板', 'task', 'board'], action: () => navigate('/tasks') },
    { id: 'nav-calendar', label: '日程', section: 'navigation', icon: <CalendarOutlined />, keywords: ['日历', '日程', 'calendar'], action: () => navigate('/calendar') },
    { id: 'nav-notifications', label: '通知', section: 'navigation', icon: <BellOutlined />, keywords: ['消息', '通知', 'notification'], action: () => navigate('/notifications') },
    { id: 'nav-standup', label: '站会', section: 'navigation', icon: <TeamOutlined />, keywords: ['站会', '每日', 'standup'], action: () => navigate('/standup') },
    { id: 'nav-projects', label: '项目列表', section: 'navigation', icon: <ProjectOutlined />, keywords: ['项目', 'project'], action: () => navigate('/projects') },
    { id: 'nav-requirements', label: '需求管理', section: 'navigation', icon: <FileTextOutlined />, keywords: ['需求', 'requirement'], action: () => navigate('/requirements') },
    { id: 'nav-scheduling', label: '排期管理', section: 'navigation', icon: <CalendarOutlined />, keywords: ['排期', '甘特图', 'scheduling'], action: () => navigate('/scheduling') },
    { id: 'nav-sprints', label: 'Sprint', section: 'navigation', icon: <RocketOutlined />, keywords: ['迭代', '冲刺', 'sprint'], action: () => navigate('/sprints') },
    { id: 'nav-epics', label: 'Epic', section: 'navigation', icon: <HighlightOutlined />, keywords: ['史诗', 'epic'], action: () => navigate('/epics') },
    { id: 'nav-milestones', label: '里程碑', section: 'navigation', icon: <FlagOutlined />, keywords: ['里程碑', 'milestone'], action: () => navigate('/milestones') },
    { id: 'nav-roadmap', label: '路线图', section: 'navigation', icon: <RocketOutlined />, keywords: ['路线图', 'roadmap'], action: () => navigate('/roadmap') },
    { id: 'nav-releases', label: '发布管理', section: 'navigation', icon: <RocketOutlined />, keywords: ['发布', '版本', 'release'], action: () => navigate('/releases') },
    { id: 'nav-wiki', label: 'Wiki 文档', section: 'navigation', icon: <ReadOutlined />, keywords: ['文档', 'wiki', '知识库'], action: () => navigate('/wiki') },
    { id: 'nav-schemes', label: '方案管理', section: 'navigation', icon: <ApartmentOutlined />, keywords: ['方案', '流程图', 'scheme'], action: () => navigate('/schemes') },
    { id: 'nav-discussions', label: '项目讨论', section: 'navigation', icon: <MessageOutlined />, keywords: ['讨论', 'discussions'], action: () => navigate('/discussions') },
    { id: 'nav-risks', label: '风险管理', section: 'navigation', icon: <WarningOutlined />, keywords: ['风险', 'risk'], action: () => navigate('/risks') },
    { id: 'nav-defects', label: '缺陷管理', section: 'navigation', icon: <BugOutlined />, keywords: ['缺陷', 'bug', 'defect'], action: () => navigate('/defects') },
    { id: 'nav-tests', label: '测试管理', section: 'navigation', icon: <ExperimentOutlined />, keywords: ['测试', 'test'], action: () => navigate('/tests') },
    { id: 'nav-files', label: '文件管理', section: 'navigation', icon: <FileOutlined />, keywords: ['文件', 'file'], action: () => navigate('/files') },
    { id: 'nav-daily-reports', label: '日报汇报', section: 'navigation', icon: <FileDoneOutlined />, keywords: ['日报', 'daily', 'report'], action: () => navigate('/daily-reports') },
    { id: 'nav-compiled-reports', label: '编译报告', section: 'navigation', icon: <FileTextOutlined />, keywords: ['编译', '周报', '月报'], action: () => navigate('/compiled-reports') },
    { id: 'nav-reports', label: '项目汇报', section: 'navigation', icon: <BarChartOutlined />, keywords: ['汇报', 'report'], action: () => navigate('/reports') },
    { id: 'nav-time-report', label: '工时统计', section: 'navigation', icon: <ClockCircleOutlined />, keywords: ['工时', 'time'], action: () => navigate('/time-report') },
    { id: 'nav-analytics', label: '数据分析', section: 'navigation', icon: <FundOutlined />, keywords: ['分析', 'analytics'], action: () => navigate('/analytics') },
    { id: 'nav-database-graph', label: '数据库关系图', section: 'navigation', icon: <PartitionOutlined />, keywords: ['数据库', '关系图'], action: () => navigate('/database-graph') },
    { id: 'nav-business-graph', label: '业务全景图', section: 'navigation', icon: <GlobalOutlined />, keywords: ['业务', '全景图'], action: () => navigate('/business-graph') },
    { id: 'nav-approvals', label: '审批中心', section: 'navigation', icon: <AuditOutlined />, keywords: ['审批', 'approval'], action: () => navigate('/approvals') },
    { id: 'nav-budgets', label: '成本管理', section: 'navigation', icon: <DollarOutlined />, keywords: ['成本', '预算', 'budget'], action: () => navigate('/budgets') },
    { id: 'nav-tags', label: '标签管理', section: 'navigation', icon: <TagsOutlined />, keywords: ['标签', 'tag'], action: () => navigate('/tags') },
    { id: 'nav-resource-load', label: '资源负载', section: 'navigation', icon: <ThunderboltOutlined />, keywords: ['资源', '负载'], action: () => navigate('/resource-load') },
    { id: 'nav-import', label: '批量导入', section: 'navigation', icon: <CloudUploadOutlined />, keywords: ['导入', 'import'], action: () => navigate('/import') },
    { id: 'nav-zentao-import', label: '禅道迁移', section: 'navigation', icon: <CloudSyncOutlined />, keywords: ['禅道', '迁移', 'zentao', '导入'], action: () => navigate('/zentao-import') },
    { id: 'nav-okr', label: 'OKR 目标', section: 'navigation', icon: <TrophyOutlined />, keywords: ['okr', '目标', '关键结果'], action: () => navigate('/okr') },
    { id: 'nav-users', label: '用户管理', section: 'navigation', icon: <TeamOutlined />, keywords: ['用户', 'user'], action: () => navigate('/users') },
    { id: 'nav-departments', label: '组织架构', section: 'navigation', icon: <ApartmentOutlined />, keywords: ['部门', '组织', 'department'], action: () => navigate('/departments') },
    { id: 'nav-teams', label: '团队管理', section: 'navigation', icon: <TeamOutlined />, keywords: ['团队', 'team'], action: () => navigate('/teams') },
    { id: 'nav-roles', label: '角色权限', section: 'navigation', icon: <SafetyOutlined />, keywords: ['角色', '权限', 'role'], action: () => navigate('/roles') },
    { id: 'nav-workflows', label: '工作流', section: 'navigation', icon: <BranchesOutlined />, keywords: ['工作流', 'workflow'], action: () => navigate('/workflows') },
    { id: 'nav-automation', label: '自动化', section: 'navigation', icon: <ThunderboltOutlined />, keywords: ['自动化', 'automation', '规则'], action: () => navigate('/automation-rules') },
    { id: 'nav-project-templates', label: '项目模板', section: 'navigation', icon: <CopyOutlined />, keywords: ['模板', 'template'], action: () => navigate('/project-templates') },
    { id: 'nav-settings', label: '系统设置', section: 'navigation', icon: <SettingOutlined />, keywords: ['设置', 'setting'], action: () => navigate('/settings') },
    { id: 'nav-integrations', label: '集成配置', section: 'navigation', icon: <ApiOutlined />, keywords: ['集成', 'integration'], action: () => navigate('/integration-settings') },
    { id: 'nav-smtp', label: '邮件配置', section: 'navigation', icon: <MailOutlined />, keywords: ['邮件', 'smtp', 'email'], action: () => navigate('/smtp-config') },
    { id: 'nav-oauth', label: 'OAuth 配置', section: 'navigation', icon: <LinkOutlined />, keywords: ['oauth', '第三方登录'], action: () => navigate('/oauth-config') },
    { id: 'nav-backup', label: '自动备份', section: 'navigation', icon: <CloudSyncOutlined />, keywords: ['备份', 'backup'], action: () => navigate('/backup') },
    { id: 'nav-audit-logs', label: '审计日志', section: 'navigation', icon: <AuditOutlined />, keywords: ['审计', '日志', 'audit'], action: () => navigate('/audit-logs') },
    { id: 'nav-system-health', label: '系统监控', section: 'navigation', icon: <HeartOutlined />, keywords: ['监控', '健康', 'health'], action: () => navigate('/system-health') },
    { id: 'nav-trash', label: '回收站', section: 'navigation', icon: <DeleteOutlined />, keywords: ['回收站', 'trash', '删除'], action: () => navigate('/trash') },
  ];
}

export function buildActionCommands(
  navigate: (path: string) => void,
  toggleTheme: () => void,
  currentTheme: string,
  setShortcutHelpOpen: (open: boolean) => void,
  logout: () => void,
  onOpenQuickCreate?: (type: 'task' | 'requirement') => void,
): CommandItem[] {
  return [
    { id: 'action-create-task', label: '创建任务', section: 'action', icon: <PlusOutlined />, shortcut: 'Ctrl+N', keywords: ['新建', '任务', 'create', 'task'], action: onOpenQuickCreate ? () => onOpenQuickCreate('task') : () => navigate('/scheduling?createTask=true'), priority: 10 },
    { id: 'action-create-requirement', label: '创建需求', section: 'action', icon: <PlusOutlined />, shortcut: 'Ctrl+Shift+N', keywords: ['新建', '需求', 'create', 'requirement'], action: onOpenQuickCreate ? () => onOpenQuickCreate('requirement') : () => navigate('/requirements?createReq=true'), priority: 9 },
    { id: 'action-create-project', label: '创建项目', section: 'action', icon: <PlusOutlined />, keywords: ['新建', '项目', 'create', 'project'], action: () => navigate('/projects?createProject=true'), priority: 8 },
    { id: 'action-daily-report', label: '填写日报', section: 'action', icon: <FileDoneOutlined />, keywords: ['日报', '填写', 'daily'], action: () => navigate('/daily-reports'), priority: 7 },
    { id: 'action-toggle-theme', label: `切换为${currentTheme === 'dark' ? '亮色' : '深色'}模式`, section: 'action', icon: currentTheme === 'dark' ? <SunOutlined /> : <MoonOutlined />, keywords: ['主题', '暗色', '亮色', 'theme', 'dark', 'light'], action: toggleTheme, priority: 6 },
    { id: 'action-shortcut-help', label: '快捷键帮助', section: 'action', icon: <QuestionCircleOutlined />, shortcut: 'Ctrl+/', keywords: ['快捷键', '帮助', 'shortcut'], action: () => setShortcutHelpOpen(true), priority: 5 },
    { id: 'action-refresh', label: '刷新页面', section: 'action', icon: <ReloadOutlined />, shortcut: 'Ctrl+R', keywords: ['刷新', 'reload', 'refresh'], action: () => window.location.reload(), priority: 4 },
    { id: 'action-profile', label: '个人中心', section: 'action', icon: <UserOutlined />, keywords: ['个人', '设置', 'profile'], action: () => navigate('/profile'), priority: 3 },
    { id: 'action-logout', label: '退出登录', section: 'action', icon: <LogoutOutlined />, keywords: ['退出', '登出', 'logout'], action: logout, priority: 1 },
  ];
}

export function matchCommand(command: CommandItem, query: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return true;

  if (command.label.toLowerCase().includes(q)) return true;
  if (command.id.toLowerCase().includes(q)) return true;
  if (command.keywords?.some((k) => k.toLowerCase().includes(q))) return true;

  const pinyin = getPinyin(command.label);
  if (pinyin.includes(q)) return true;

  if (q.length >= 2) {
    const chars = command.label.split('');
    const initials = chars.map((c) => getPinyin(c).charAt(0)).join('');
    if (initials.includes(q)) return true;
  }

  return false;
}

export function scoreCommand(command: CommandItem, query: string): number {
  const q = query.toLowerCase().trim();
  if (!q) return (command.priority || 0);

  let score = 0;

  if (command.label.toLowerCase() === q) score += 100;
  else if (command.label.toLowerCase().startsWith(q)) score += 80;
  else if (command.label.toLowerCase().includes(q)) score += 60;

  if (command.keywords?.some((k) => k.toLowerCase() === q)) score += 50;
  else if (command.keywords?.some((k) => k.toLowerCase().startsWith(q))) score += 40;

  const pinyin = getPinyin(command.label);
  if (pinyin === q) score += 70;
  else if (pinyin.startsWith(q)) score += 50;
  else if (pinyin.includes(q)) score += 30;

  score += (command.priority || 0);

  return score;
}

const RECENT_COMMANDS_KEY = 'command_palette_recent';
const MAX_RECENT = 8;

export function getRecentCommandIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_COMMANDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addRecentCommandId(id: string) {
  const recent = getRecentCommandIds().filter((r) => r !== id);
  recent.unshift(id);
  if (recent.length > MAX_RECENT) recent.length = MAX_RECENT;
  try {
    localStorage.setItem(RECENT_COMMANDS_KEY, JSON.stringify(recent));
  } catch {
    // localStorage 写入可能因存储空间不足或隐私模式而失败，属于非关键操作
    console.warn('写入最近命令记录到 localStorage 失败');
  }
}
