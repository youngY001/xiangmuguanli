import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Button, Avatar, Dropdown, Typography, Space, Tooltip, Breadcrumb } from 'antd';
import type { MenuProps } from 'antd';
import {
  DashboardOutlined,
  ProjectOutlined,
  FileTextOutlined,
  CalendarOutlined,
  BarChartOutlined,
  SettingOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  BellOutlined,
  LogoutOutlined,
  UserOutlined,
  RocketOutlined,
  DeleteOutlined,
  ClockCircleOutlined,
  BranchesOutlined,
  SunOutlined,
  MoonOutlined,
  DesktopOutlined,
  CheckOutlined,
  FileOutlined,
  HighlightOutlined,
  ReadOutlined,
  CopyOutlined,
  SafetyOutlined,
  QuestionCircleOutlined,
  DollarOutlined,
  AuditOutlined,
  ApiOutlined,
  MessageOutlined,
  TeamOutlined,
  FlagOutlined,
  TagsOutlined,
  CloudUploadOutlined,
  FundOutlined,
  MailOutlined,
  ThunderboltOutlined,
  CloudSyncOutlined,
  LinkOutlined,
  WarningOutlined,
  BugOutlined,
  ApartmentOutlined,
  TrophyOutlined,
  HeartOutlined,
  ExperimentOutlined,
  FileDoneOutlined,
  PartitionOutlined,
  GlobalOutlined,
  SearchOutlined,
  HomeOutlined,
  AppstoreOutlined,
} from '@ant-design/icons';
import useAuthStore from '@/stores/authStore';
import useThemeStore from '@/stores/themeStore';
import useTabStore from '@/stores/tabStore';
import { useOnlineUsers } from '@/hooks/useOnlineUsers';
import { useBreadcrumb } from '@/hooks/useBreadcrumb';
import { useRecentVisits } from '@/hooks/useRecentVisits';
import CommandPalette from '@/components/composite/CommandPalette';
import QuickCreateModal from '@/components/composite/QuickCreateModal';
import ShortcutHelp from '@/components/ui/ShortcutHelp';
import BackToTop from '@/components/ui/BackToTop';
import OnboardingGuide from '@/components/guide/OnboardingGuide';
import MobileBottomNav from './MobileBottomNav';
import './MainLayout.css';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';
import NotificationPanel from './NotificationPanel';
import TabBar from './TabBar';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Header, Sider, Content, Footer } = Layout;
const { Text } = Typography;

interface MenuItem {
  key: string;
  icon: React.ReactNode;
  label: string;
  path: string;
  roles?: Array<'admin' | 'developer' | 'project_manager'>;
  module?: string;
}

interface MenuGroup {
  key: string;
  icon: React.ReactNode;
  label: string;
  children: MenuItem[];
}

const menuGroups: MenuGroup[] = [
  {
    key: 'group-workspace',
    icon: <DashboardOutlined />,
    label: '工作台',
    children: [
      { key: '/', icon: <DashboardOutlined />, label: '仪表盘', path: '/', roles: ['admin', 'developer'], module: 'DASHBOARD' },
      { key: '/tasks', icon: <ProjectOutlined />, label: '任务看板', path: '/tasks', roles: ['admin', 'developer'], module: 'TASK_MANAGEMENT' },
      { key: '/calendar', icon: <CalendarOutlined />, label: '日程', path: '/calendar', roles: ['admin', 'developer'], module: 'CALENDAR' },
      { key: '/notifications', icon: <BellOutlined />, label: '通知', path: '/notifications', roles: ['admin', 'developer', 'project_manager'] },
      { key: '/standup', icon: <TeamOutlined />, label: '站会', path: '/standup', roles: ['admin', 'developer'] },
    ],
  },
  {
    key: 'group-projects',
    icon: <ProjectOutlined />,
    label: '项目管理',
    children: [
      { key: '/projects', icon: <ProjectOutlined />, label: '项目列表', path: '/projects', roles: ['admin', 'developer'], module: 'PROJECT_MANAGEMENT' },
      { key: '/requirements', icon: <FileTextOutlined />, label: '需求管理', path: '/requirements', roles: ['admin', 'developer'], module: 'REQUIREMENT_MANAGEMENT' },
      { key: '/scheduling', icon: <CalendarOutlined />, label: '排期管理', path: '/scheduling', roles: ['admin'], module: 'TASK_MANAGEMENT' },
      { key: '/sprints', icon: <RocketOutlined />, label: 'Sprint', path: '/sprints', roles: ['admin', 'developer'], module: 'SPRINT_MANAGEMENT' },
      { key: '/epics', icon: <HighlightOutlined />, label: 'Epic', path: '/epics', roles: ['admin', 'developer'], module: 'TASK_MANAGEMENT' },
      { key: '/milestones', icon: <FlagOutlined />, label: '里程碑', path: '/milestones', roles: ['admin', 'developer', 'project_manager'], module: 'MILESTONE_MANAGEMENT' },
      { key: '/roadmap', icon: <RocketOutlined />, label: '路线图', path: '/roadmap', roles: ['admin', 'developer', 'project_manager'], module: 'PROJECT_MANAGEMENT' },
      { key: '/releases', icon: <RocketOutlined />, label: '发布管理', path: '/releases', roles: ['admin', 'project_manager'], module: 'RELEASE_MANAGEMENT' },
      { key: '/cross-project', icon: <ApartmentOutlined />, label: '跨项目视图', path: '/cross-project', roles: ['admin', 'developer', 'project_manager'], module: 'PROJECT_MANAGEMENT' },
    ],
  },
  {
    key: 'group-quality',
    icon: <SafetyOutlined />,
    label: '质量管理',
    children: [
      { key: '/wiki', icon: <ReadOutlined />, label: 'Wiki 文档', path: '/wiki', roles: ['admin', 'developer', 'project_manager'], module: 'WIKI_MANAGEMENT' },
      { key: '/schemes', icon: <ApartmentOutlined />, label: '方案管理', path: '/schemes', roles: ['admin', 'developer', 'project_manager'], module: 'SCHEME_MANAGEMENT' },
      { key: '/discussions', icon: <MessageOutlined />, label: '项目讨论', path: '/discussions', roles: ['admin', 'developer', 'project_manager'], module: 'DISCUSSIONS' },
      { key: '/risks', icon: <WarningOutlined />, label: '风险管理', path: '/risks', roles: ['admin', 'project_manager'], module: 'RISK_MANAGEMENT' },
      { key: '/defects', icon: <BugOutlined />, label: '缺陷管理', path: '/defects', roles: ['admin', 'developer', 'project_manager'], module: 'DEFECT_MANAGEMENT' },
      { key: '/tests', icon: <ExperimentOutlined />, label: '测试管理', path: '/tests', roles: ['admin', 'developer', 'project_manager'], module: 'TEST_MANAGEMENT' },
      { key: '/files', icon: <FileOutlined />, label: '文件管理', path: '/files', roles: ['admin', 'developer'], module: 'FILE_MANAGEMENT' },
    ],
  },
  {
    key: 'group-reports',
    icon: <FileTextOutlined />,
    label: '报告管理',
    children: [
      { key: '/daily-reports', icon: <FileDoneOutlined />, label: '日报汇报', path: '/daily-reports', roles: ['admin', 'developer', 'project_manager'], module: 'DAILY_REPORT' },
      { key: '/compiled-reports', icon: <FileTextOutlined />, label: '编译报告', path: '/compiled-reports', roles: ['admin', 'developer', 'project_manager'], module: 'DAILY_REPORT' },
      { key: '/reports', icon: <BarChartOutlined />, label: '项目汇报', path: '/reports', roles: ['admin', 'developer'], module: 'REPORT_MANAGEMENT' },
      { key: '/time-report', icon: <ClockCircleOutlined />, label: '工时统计', path: '/time-report', roles: ['admin', 'developer'], module: 'REPORT_MANAGEMENT' },
      { key: '/analytics', icon: <FundOutlined />, label: '数据分析', path: '/analytics', roles: ['admin', 'project_manager'], module: 'ANALYTICS' },
      { key: '/custom-reports', icon: <AppstoreOutlined />, label: '自定义报表', path: '/custom-reports', roles: ['admin', 'project_manager'], module: 'REPORT_MANAGEMENT' },
      { key: '/database-graph', icon: <PartitionOutlined />, label: '数据库关系图', path: '/database-graph', roles: ['admin', 'project_manager'], module: 'ANALYTICS' },
      { key: '/business-graph', icon: <GlobalOutlined />, label: '业务全景图', path: '/business-graph', roles: ['admin', 'project_manager'], module: 'ANALYTICS' },
    ],
  },
  {
    key: 'group-efficiency',
    icon: <ThunderboltOutlined />,
    label: '效率工具',
    children: [
      { key: '/approvals', icon: <AuditOutlined />, label: '审批中心', path: '/approvals', roles: ['admin', 'developer', 'project_manager'], module: 'APPROVAL_CENTER' },
      { key: '/budgets', icon: <DollarOutlined />, label: '成本管理', path: '/budgets', roles: ['admin', 'project_manager'], module: 'BUDGET_MANAGEMENT' },
      { key: '/tags', icon: <TagsOutlined />, label: '标签管理', path: '/tags', roles: ['admin', 'project_manager'], module: 'TAG_MANAGEMENT' },
      { key: '/resource-load', icon: <ThunderboltOutlined />, label: '资源负载', path: '/resource-load', roles: ['admin', 'project_manager'], module: 'PROJECT_MANAGEMENT' },
      { key: '/import', icon: <CloudUploadOutlined />, label: '批量导入', path: '/import', roles: ['admin', 'project_manager'], module: 'PROJECT_MANAGEMENT' },
      { key: '/zentao-import', icon: <CloudSyncOutlined />, label: '禅道迁移', path: '/zentao-import', roles: ['admin', 'project_manager'], module: 'PROJECT_MANAGEMENT' },
      { key: '/okr', icon: <TrophyOutlined />, label: 'OKR 目标', path: '/okr', roles: ['admin', 'project_manager'], module: 'OKR_MANAGEMENT' },
    ],
  },
  {
    key: 'group-admin',
    icon: <SettingOutlined />,
    label: '系统管理',
    children: [
      { key: '/users', icon: <TeamOutlined />, label: '用户管理', path: '/users', roles: ['admin'], module: 'USER_MANAGEMENT' },
      { key: '/departments', icon: <ApartmentOutlined />, label: '组织架构', path: '/departments', roles: ['admin'], module: 'USER_MANAGEMENT' },
      { key: '/teams', icon: <TeamOutlined />, label: '团队管理', path: '/teams', roles: ['admin'], module: 'USER_MANAGEMENT' },
      { key: '/roles', icon: <SafetyOutlined />, label: '角色权限', path: '/roles', roles: ['admin'], module: 'ROLE_MANAGEMENT' },
      { key: '/workflows', icon: <BranchesOutlined />, label: '工作流', path: '/workflows', roles: ['admin', 'project_manager'], module: 'WORKFLOW_MANAGEMENT' },
      { key: '/automation-rules', icon: <ThunderboltOutlined />, label: '自动化', path: '/automation-rules', roles: ['admin', 'project_manager'], module: 'SETTINGS' },
      { key: '/project-templates', icon: <CopyOutlined />, label: '项目模板', path: '/project-templates', roles: ['admin'], module: 'PROJECT_MANAGEMENT' },
      { key: '/settings', icon: <SettingOutlined />, label: '系统设置', path: '/settings', roles: ['admin'], module: 'SETTINGS' },
      { key: '/integration-settings', icon: <ApiOutlined />, label: '集成配置', path: '/integration-settings', roles: ['admin'], module: 'INTEGRATION_MANAGEMENT' },
      { key: '/smtp-config', icon: <MailOutlined />, label: '邮件配置', path: '/smtp-config', roles: ['admin'], module: 'SETTINGS' },
      { key: '/oauth-config', icon: <LinkOutlined />, label: 'OAuth 配置', path: '/oauth-config', roles: ['admin'], module: 'SETTINGS' },
      { key: '/backup', icon: <CloudSyncOutlined />, label: '自动备份', path: '/backup', roles: ['admin'], module: 'SETTINGS' },
      { key: '/audit-logs', icon: <AuditOutlined />, label: '审计日志', path: '/audit-logs', roles: ['admin'], module: 'AUDIT_LOG' },
      { key: '/system-health', icon: <HeartOutlined />, label: '系统监控', path: '/system-health', roles: ['admin'], module: 'SETTINGS' },
      { key: '/trash', icon: <DeleteOutlined />, label: '回收站', path: '/trash', roles: ['admin'], module: 'TRASH' },
    ],
  },
];

const FULL_BLEED_PATHS = ['/database-graph', '/business-graph'];

/** 菜单 key → 页面组件动态 import 预加载映射 */
const routePreloadMap: Record<string, () => Promise<any>> = {
  '/': () => import('@/pages/dashboard/DashboardPage'),
  '/tasks': () => import('@/pages/tasks/TaskBoardPage'),
  '/calendar': () => import('@/pages/calendar/CalendarPage'),
  '/notifications': () => import('@/pages/notifications/NotificationCenterPage'),
  '/standup': () => import('@/pages/standup/StandupPage'),
  '/projects': () => import('@/pages/projects/ProjectListPage'),
  '/requirements': () => import('@/pages/requirements/RequirementListPage'),
  '/scheduling': () => import('@/pages/scheduling/SchedulingPage'),
  '/sprints': () => import('@/pages/sprints/SprintListPage'),
  '/epics': () => import('@/pages/epics/EpicListPage'),
  '/milestones': () => import('@/pages/milestones/MilestoneManagementPage'),
  '/roadmap': () => import('@/pages/roadmap/RoadmapView'),
  '/releases': () => import('@/pages/releases/ReleasePage'),
  '/cross-project': () => import('@/pages/cross-project/CrossProjectPage'),
  '/wiki': () => import('@/pages/wiki/WikiPage'),
  '/schemes': () => import('@/pages/schemes/SchemeListPage'),
  '/discussions': () => import('@/pages/discussions/DiscussionListPage'),
  '/risks': () => import('@/pages/risks/RiskPage'),
  '/defects': () => import('@/pages/risks/DefectPage'),
  '/tests': () => import('@/pages/tests/TestPage'),
  '/files': () => import('@/pages/files/FileListPage'),
  '/daily-reports': () => import('@/pages/daily-report/DailyReportPage'),
  '/compiled-reports': () => import('@/pages/daily-report/CompiledReportPage'),
  '/reports': () => import('@/pages/reports/ReportListPage'),
  '/time-report': () => import('@/pages/time/TimeReportPage'),
  '/analytics': () => import('@/pages/analytics/AnalyticsPage'),
  '/custom-reports': () => import('@/pages/reports/CustomReportBuilder'),
  '/database-graph': () => import('@/pages/graphs/DatabaseGraphPage'),
  '/business-graph': () => import('@/pages/graphs/BusinessGraphPage'),
  '/approvals': () => import('@/pages/approvals/ApprovalCenterPage'),
  '/budgets': () => import('@/pages/budgets/BudgetPage'),
  '/tags': () => import('@/pages/tags/TagManagementPage'),
  '/resource-load': () => import('@/pages/projects/ResourceLoadPage'),
  '/import': () => import('@/pages/import/ImportPage'),
  '/zentao-import': () => import('@/pages/import/ZenTaoImportPage'),
  '/okr': () => import('@/pages/okr/OKRPage'),
  '/users': () => import('@/pages/users/UserManagementPage'),
  '/departments': () => import('@/pages/organization/DepartmentPage'),
  '/teams': () => import('@/pages/organization/TeamPage'),
  '/roles': () => import('@/pages/roles/RolesPage'),
  '/workflows': () => import('@/pages/workflows/WorkflowPage'),
  '/automation-rules': () => import('@/pages/settings/AutomationRulesPage'),
  '/project-templates': () => import('@/pages/templates/ProjectTemplatePage'),
  '/settings': () => import('@/pages/settings/SettingsPage'),
  '/integration-settings': () => import('@/pages/settings/IntegrationSettingsPage'),
  '/smtp-config': () => import('@/pages/settings/SmtpConfigPage'),
  '/oauth-config': () => import('@/pages/settings/OAuthConfigPage'),
  '/backup': () => import('@/pages/settings/BackupSchedulePage'),
  '/audit-logs': () => import('@/pages/audit/AuditLogPage'),
  '/system-health': () => import('@/pages/system/SystemHealthPage'),
  '/trash': () => import('@/pages/trash/TrashPage'),
};

const OnlineCount = React.memo(function OnlineCount() {
  const { onlineUserIds } = useOnlineUsers();
  return (
    <Tooltip title={`${onlineUserIds.length} 人在线`}>
      <Button
        type="text"
        className="main-layout__online-btn"
      >
        <TeamOutlined className="main-layout__online-icon" />
        <span className={`main-layout__online-count ${onlineUserIds.length > 0 ? 'main-layout__online-count--active' : ''}`}>
          {onlineUserIds.length}
        </span>
      </Button>
    </Tooltip>
  );
});

export default function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 992);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickCreateType, setQuickCreateType] = useState<'task' | 'requirement'>('task');

  useEffect(() => {
    const handler = (e: CustomEvent) => {
      setQuickCreateType(e.detail?.type || 'task');
      setQuickCreateOpen(true);
    };
    window.addEventListener('open-quick-create' as string, handler as EventListener);
    return () => window.removeEventListener('open-quick-create' as string, handler as EventListener);
  }, []);
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const currentTheme = useThemeStore((s) => s.theme);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  // 监听窗口大小变化，检测移动端
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 992;
      setIsMobile(mobile);
      if (mobile) setCollapsed(true);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 移动端点击菜单后自动收起侧边栏
  const handleMenuClick = useCallback((key: string) => {
    navigate(key);
    if (isMobile) setCollapsed(true);
  }, [navigate, isMobile]);

  // 菜单项 hover 时预加载对应页面组件
  const handleMenuHover = useCallback((key: string) => {
    const preload = routePreloadMap[key];
    if (preload) {
      preload().catch(() => {}); // 静默处理预加载失败
    }
  }, []);

  // 注册键盘快捷键
  const keyboardShortcutsConfig = useMemo(() => ({
    onOpenSearch: () => setCommandPaletteOpen(true),
    onOpenCreateTask: () => { setQuickCreateType('task'); setQuickCreateOpen(true); },
    onOpenCreateRequirement: () => { setQuickCreateType('requirement'); setQuickCreateOpen(true); },
    onOpenShortcutHelp: () => setShortcutHelpOpen(true),
    onNavigate: (path: string) => navigate(path),
    onToggleSidebar: () => setCollapsed((prev) => !prev),
    onGoBack: () => navigate(-1),
  }), [navigate]);

  useKeyboardShortcuts(keyboardShortcutsConfig);

  const fullBleedPaths = FULL_BLEED_PATHS;
  const isFullBleed = fullBleedPaths.includes(location.pathname);

  const breadcrumbItems = useBreadcrumb(location.pathname);
  const { addTab } = useTabStore();
  useRecentVisits();

  useEffect(() => {
    const title = breadcrumbItems[breadcrumbItems.length - 1]?.title || '页面';
    addTab(location.pathname, title);
  }, [location.pathname, breadcrumbItems, addTab]);

  const handleLogout = useCallback(() => {
    logout();
    navigate('/login');
  }, [logout, navigate]);

  const userDropdownItems: MenuProps['items'] = useMemo(() => [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: '个人中心',
      onClick: () => navigate('/profile'),
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: handleLogout,
    },
  ], [navigate, handleLogout]);

  // 根据用户角色过滤菜单项，并构建 Ant Design SubMenu 格式
  const hasModuleAccess = useAuthStore((s) => s.hasModuleAccess);
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const menuItems = useMemo(() => {
    return menuGroups
      .map((group) => {
        const filteredChildren = group.children
          .filter((item) => {
            if (!item.module) return true;
            if (!hasModuleAccess(item.module)) return false;
            if (group.key === 'group-admin') {
              return hasPermission(item.module, 'read');
            }
            return true;
          })
          .map((item) => ({
            key: item.key,
            icon: item.icon,
            label: (
              <span onMouseEnter={() => handleMenuHover(item.key)}>
                {item.label}
              </span>
            ),
          }));

        if (filteredChildren.length === 0) return null;

        return {
          key: group.key,
          icon: group.icon,
          label: group.label,
          children: filteredChildren,
        };
      })
      .filter(Boolean);
  }, [hasModuleAccess, hasPermission]);

  // 根据当前路径确定选中的菜单项
  const selectedKey = location.pathname === '/' ? '/' : '/' + location.pathname.split('/')[1];

  // 根据当前路径自动展开对应的分组
  useEffect(() => {
    for (const group of menuGroups) {
      if (group.children.some((item) => item.key === selectedKey)) {
        setOpenKeys((prev) => {
          if (!prev.includes(group.key)) return [...prev, group.key];
          return prev;
        });
        break;
      }
    }
  }, [selectedKey]);

  const themeMenuItems = useMemo(() =>
    [
      {
        key: 'light',
        icon: <SunOutlined />,
        label: '亮色模式',
        onClick: () => setTheme('light'),
      },
      {
        key: 'dark',
        icon: <MoonOutlined />,
        label: '暗色模式',
        onClick: () => setTheme('dark'),
      },
      {
        key: 'system',
        icon: <DesktopOutlined />,
        label: '跟随系统',
        onClick: () => setTheme('system'),
      },
    ].map((item) => ({
      ...item,
      icon: (
        <span className="main-layout__theme-icon-wrap">
          {item.icon}
          {currentTheme === item.key && <CheckOutlined className="main-layout__theme-check-icon" />}
        </span>
      ),
    })),
  [currentTheme, setTheme]);

  const handleCloseShortcutHelp = useCallback(() => setShortcutHelpOpen(false), []);
  const handleCloseCommandPalette = useCallback(() => setCommandPaletteOpen(false), []);
  const handleOpenShortcutHelpFromPalette = useCallback(() => { setCommandPaletteOpen(false); setShortcutHelpOpen(true); }, []);
  const handleOpenQuickCreateFromPalette = useCallback((type: 'task' | 'requirement') => { setCommandPaletteOpen(false); setQuickCreateType(type); setQuickCreateOpen(true); }, []);
  const handleCloseQuickCreate = useCallback(() => setQuickCreateOpen(false), []);

  return (
    <Layout className={`main-layout${collapsed ? ' main-layout--collapsed' : ''}${isMobile ? ' main-layout--mobile' : ''}${isFullBleed ? ' main-layout--full-bleed' : ''}`}>
      {/* 移动端遮罩层 */}
      {isMobile && !collapsed && (
        <div
          className="main-layout__mobile-overlay"
          onClick={() => setCollapsed(true)}
        />
      )}

      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        breakpoint="lg"
        onBreakpoint={(broken) => {
          setIsMobile(broken);
          if (broken) setCollapsed(true);
        }}
        className={`main-layout__sider${isMobile && !collapsed ? ' main-layout__sider--open' : ''}`}
      >
        {/* Logo 区域 */}
        <div className="main-layout__logo">
          <div className="main-layout__logo-inner">
            <div className="main-layout__logo-icon">
              <span className="main-layout__logo-icon-text">
                P
              </span>
            </div>
            {!collapsed && (
              <Text
                strong
                className="main-layout__logo-title"
              >
                项目管理器
              </Text>
            )}
          </div>
        </div>

        {/* 菜单 */}
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          openKeys={collapsed ? [] : openKeys}
          onOpenChange={setOpenKeys}
          items={menuItems as any}
          onClick={({ key }) => handleMenuClick(key)}
          className="main-layout__sider-menu"
        />
      </Sider>

      <Layout className="main-layout__content-layout">
        {/* 顶部 Header */}
        <Header className="main-layout__header">
          <Button
            type="text"
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed(!collapsed)}
            className="main-layout__collapse-btn"
          />

          <div
            className="main-layout__search-trigger"
            onClick={() => setCommandPaletteOpen(true)}
          >
            <SearchOutlined className="main-layout__search-icon" />
            <span className="main-layout__search-text">
              {isMobile ? '搜索...' : '搜索任务、项目、需求...'}
            </span>
            <kbd className="main-layout__kbd">
              ⌘K
            </kbd>
          </div>



          <Space size={isMobile ? 4 : 8} className="main-layout__header-actions">
            {/* 快捷键帮助 */}
            <Button
              type="text"
              icon={<QuestionCircleOutlined />}
              onClick={() => setShortcutHelpOpen(true)}
              title="快捷键帮助 (Ctrl+/)"
              className="main-layout__tool-btn"
            />

            {/* 在线人数 */}
            <OnlineCount />

            {/* 主题切换 */}
            <Dropdown
              menu={{
                items: themeMenuItems,
                selectedKeys: [currentTheme],
              }}
              placement="bottomRight"
            >
              <Button
                type="text"
                className="main-layout__tool-btn theme-trigger"
                icon={resolvedTheme === 'dark' ? <SunOutlined /> : <MoonOutlined />}
                onClick={toggleTheme}
                title={currentTheme === 'light' ? '亮色模式' : currentTheme === 'dark' ? '暗色模式' : '跟随系统'}
              />
            </Dropdown>

            {/* 通知中心 */}
            <NotificationPanel>
              <Button
                type="text"
                className="main-layout__tool-btn notification-trigger"
              >
                <BellOutlined className="main-layout__notification-icon" />
              </Button>
            </NotificationPanel>

            {/* 用户下拉菜单 */}
            <Dropdown menu={{ items: userDropdownItems }} placement="bottomRight">
              <div className="main-layout__user-area">
                <div className="main-layout__avatar-wrapper">
                  <Avatar
                    size={36}
                    icon={<UserOutlined />}
                    src={user?.avatar}
                    className="main-layout__user-avatar"
                  />
                  <span className="main-layout__user-status-dot" />
                </div>
                {!isMobile && (
                  <div className="main-layout__user-info">
                    <Text className="main-layout__user-name">
                      {user?.username || '用户'}
                    </Text>
                    <Text type="secondary" className="main-layout__user-role">
                      {user?.role === 'admin' ? '管理员' : user?.role === 'project_manager' ? '项目经理' : '开发人员'}
                    </Text>
                  </div>
                )}
              </div>
            </Dropdown>
          </Space>
        </Header>

        {!isFullBleed && (
          <div className="main-layout__breadcrumb-bar">
            <Breadcrumb items={[
              { title: <><HomeOutlined /><span>首页</span></>, href: '/' },
              ...breadcrumbItems.map((item, idx) => ({
                title: idx === breadcrumbItems.length - 1 ? item.title : <a href={item.path}>{item.title}</a>,
              })),
            ]} />
          </div>
        )}

        {!isFullBleed && <TabBar />}

        {/* 内容区域 */}
        <Content className="main-layout__content">
          <div className="main-layout__page-wrapper page-fade-in">
            <Outlet />
          </div>
        </Content>

        {!isFullBleed && (
          <Footer className="main-layout__footer">
            项目管理器 &copy; {new Date().getFullYear()} - 版权所有
          </Footer>
        )}
      </Layout>

      {/* 快捷键帮助面板 */}
      <ShortcutHelp open={shortcutHelpOpen} onClose={handleCloseShortcutHelp} />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={handleCloseCommandPalette}
        onOpenShortcutHelp={handleOpenShortcutHelpFromPalette}
        onOpenQuickCreate={handleOpenQuickCreateFromPalette}
      />

      <QuickCreateModal
        open={quickCreateOpen}
        onClose={handleCloseQuickCreate}
        defaultType={quickCreateType}
      />

      {isMobile && <MobileBottomNav />}

      <BackToTop />
      <OnboardingGuide />
    </Layout>
  );
}