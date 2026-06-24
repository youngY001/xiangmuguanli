import React, { lazy, Suspense, useMemo, type FC } from 'react';
import { ConfigProvider, theme, App as AntApp } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { jwtDecode } from 'jwt-decode';
import useAuthStore from '@/stores/authStore';
import useThemeStore from '@/stores/themeStore';
import ErrorBoundary from '@/components/layout/ErrorBoundary';
import { PageLoading } from '@/components/feedback/SkeletonLoader';
import NetworkStatusBar from '@/components/feedback/NetworkStatusBar';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retryOnReconnect: true,
      staleTime: 2 * 60 * 1000,
      gcTime: 5 * 60 * 1000,
    },
    mutations: {
      // 全局 mutation 异常时显示 toast
      onError: (error: unknown) => {
        const message = error instanceof Error ? error.message : '操作失败';
        if (!import.meta.env.PROD) console.error('[Mutation Error]', message);
      },
    },
  },
});

// React.lazy 异步加载所有页面组件
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/auth/RegisterPage'));
const OAuthCallbackPage = lazy(() => import('@/pages/auth/OAuthCallbackPage'));
const MainLayout = lazy(() => import('@/components/layout/MainLayout'));
const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage'));
const ProjectListPage = lazy(() => import('@/pages/projects/ProjectListPage'));
const ProjectDetailPage = lazy(() => import('@/pages/projects/ProjectDetailPage'));
const RequirementListPage = lazy(() => import('@/pages/requirements/RequirementListPage'));
const RequirementDetailPage = lazy(() => import('@/pages/requirements/RequirementDetailPage'));
const ReviewWorkbenchPage = lazy(() => import('@/pages/requirements/ReviewWorkbenchPage'));
const SchedulingPage = lazy(() => import('@/pages/scheduling/SchedulingPage'));
const ReportListPage = lazy(() => import('@/pages/reports/ReportListPage'));
const ReportPreviewPage = lazy(() => import('@/pages/reports/ReportPreviewPage'));
const TemplateEditorPage = lazy(() => import('@/pages/reports/TemplateEditorPage'));
const CustomReportBuilder = lazy(() => import('@/pages/reports/CustomReportBuilder'));
const SettingsPage = lazy(() => import('@/pages/settings/SettingsPage'));
const TrashPage = lazy(() => import('@/pages/trash/TrashPage'));
const TimeReportPage = lazy(() => import('@/pages/time/TimeReportPage'));
const SprintListPage = lazy(() => import('@/pages/sprints/SprintListPage'));
const SprintDetailPage = lazy(() => import('@/pages/sprints/SprintDetailPage'));
const WorkflowPage = lazy(() => import('@/pages/workflows/WorkflowPage'));
const CalendarPage = lazy(() => import('@/pages/calendar/CalendarPage'));
const FileListPage = lazy(() => import('@/pages/files/FileListPage'));
const WikiPage = lazy(() => import('@/pages/wiki/WikiPage'));
const ProjectTemplatePage = lazy(() => import('@/pages/templates/ProjectTemplatePage'));
const RolesPage = lazy(() => import('@/pages/roles/RolesPage'));
const EpicListPage = lazy(() => import('@/pages/epics/EpicListPage'));
const EpicDetailPage = lazy(() => import('@/pages/epics/EpicDetailPage'));
const BudgetPage = lazy(() => import('@/pages/budgets/BudgetPage'));
const AuditLogPage = lazy(() => import('@/pages/audit/AuditLogPage'));
const IntegrationPage = lazy(() => import('@/pages/integrations/IntegrationPage'));
const DiscussionListPage = lazy(() => import('@/pages/discussions/DiscussionListPage'));
const DiscussionDetailPage = lazy(() => import('@/pages/discussions/DiscussionDetailPage'));
const NotificationCenterPage = lazy(() => import('@/pages/notifications/NotificationCenterPage'));
const UserManagementPage = lazy(() => import('@/pages/users/UserManagementPage'));
const MilestoneManagementPage = lazy(() => import('@/pages/milestones/MilestoneManagementPage'));
const TagManagementPage = lazy(() => import('@/pages/tags/TagManagementPage'));
const StandupPage = lazy(() => import('@/pages/standup/StandupPage'));
const RoadmapView = lazy(() => import('@/pages/roadmap/RoadmapView'));
const ImportPage = lazy(() => import('@/pages/import/ImportPage'));
const ZenTaoImportPage = lazy(() => import('@/pages/import/ZenTaoImportPage'));
const AnalyticsPage = lazy(() => import('@/pages/analytics/AnalyticsPage'));
const SmtpConfigPage = lazy(() => import('@/pages/settings/SmtpConfigPage'));
const ApprovalCenterPage = lazy(() => import('@/pages/approvals/ApprovalCenterPage'));
const AutomationRulesPage = lazy(() => import('@/pages/settings/AutomationRulesPage'));
const BackupSchedulePage = lazy(() => import('@/pages/settings/BackupSchedulePage'));
const OAuthConfigPage = lazy(() => import('@/pages/settings/OAuthConfigPage'));
const IntegrationSettingsPage = lazy(() => import('@/pages/settings/IntegrationSettingsPage'));
const TaskBoardPage = lazy(() => import('@/pages/tasks/TaskBoardPage'));
const ProfilePage = lazy(() => import('@/pages/users/ProfilePage'));
const RiskPage = lazy(() => import('@/pages/risks/RiskPage'));
const DefectPage = lazy(() => import('@/pages/risks/DefectPage'));
const ResourceLoadPage = lazy(() => import('@/pages/projects/ResourceLoadPage'));
const SearchResultPage = lazy(() => import('@/pages/search/SearchResultPage'));
const ReleasePage = lazy(() => import('@/pages/releases/ReleasePage'));
const OKRPage = lazy(() => import('@/pages/okr/OKRPage'));
const DepartmentPage = lazy(() => import('@/pages/organization/DepartmentPage'));
const TeamPage = lazy(() => import('@/pages/organization/TeamPage'));
const SystemHealthPage = lazy(() => import('@/pages/system/SystemHealthPage'));
const TestPage = lazy(() => import('@/pages/tests/TestPage'));
const DailyReportPage = lazy(() => import('@/pages/daily-report/DailyReportPage'));
const CompiledReportPage = lazy(() => import('@/pages/daily-report/CompiledReportPage'));
const DatabaseGraphPage = lazy(() => import('@/pages/graphs/DatabaseGraphPage'));
const BusinessGraphPage = lazy(() => import('@/pages/graphs/BusinessGraphPage'));
const SchemeListPage = lazy(() => import('@/pages/schemes/SchemeListPage'));
const SchemeDetailPage = lazy(() => import('@/pages/schemes/SchemeDetailPage'));
const FlowchartFullPage = lazy(() => import('@/pages/schemes/FlowchartFullPage'));
const MindMapFullPage = lazy(() => import('@/pages/schemes/MindMapFullPage'));
const CrossProjectPage = lazy(() => import('@/pages/cross-project/CrossProjectPage'));
const NotFoundPage = lazy(() => import('@/pages/error/NotFoundPage'));
const ForbiddenPage = lazy(() => import('@/pages/error/ForbiddenPage'));

/** 路由守卫：未登录或 token 过期时重定向到 /login；支持角色权限控制 */
const ProtectedRoute: FC<{ children: React.ReactNode; requiredRole?: string }> = ({ children, requiredRole }) => {
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  try {
    const decoded = jwtDecode<{ exp?: number }>(token);
    if (decoded.exp && decoded.exp * 1000 < Date.now()) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      useAuthStore.setState({ token: null, user: null });
      return <Navigate to="/login" replace />;
    }
  } catch {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    useAuthStore.setState({ token: null, user: null });
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user?.role !== requiredRole && user?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

function App() {
  const currentTheme = useThemeStore((s) => s.theme);

  const themeConfig = useMemo(() => {
    const sharedToken = {
      colorPrimary: '#0891b2',
      colorInfo: '#0891b2',
      colorSuccess: '#22c55e',
      colorWarning: '#d97706',
      colorError: '#ef4444',
      borderRadius: 8,
      borderRadiusLG: 12,
      borderRadiusSM: 6,
      fontFamily: `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif`,
      fontSize: 14,
      wireframe: false,
      token: {
        colorPrimary: '#0891b2',
        borderRadius: 8,
      },
    };

    if (currentTheme === 'dark') {
      return {
        ...sharedToken,
        algorithm: theme.darkAlgorithm,
        token: {
          ...sharedToken.token,
          colorBgLayout: '#0c0a09',
          colorBgContainer: '#1c1917',
          colorBgElevated: '#262626',
          colorBorder: '#334155',
          colorBorderSecondary: '#1c1917',
          colorText: 'rgba(255, 255, 255, 0.88)',
          colorTextSecondary: 'rgba(255, 255, 255, 0.65)',
        },
        components: {
          Menu: {
            darkItemBg: '#0c0a09',
            darkSubMenuItemBg: '#1c1917',
            darkItemSelectedBg: 'rgba(8, 145, 178, 0.15)',
            darkItemHoverBg: 'rgba(255, 255, 255, 0.06)',
          },
          Layout: {
            siderBg: '#0c0a09',
            headerBg: '#1c1917',
          },
          Card: {
            colorBgContainer: '#1c1917',
          },
          Table: {
            colorBgContainer: '#1c1917',
            headerBg: '#262626',
          },
          Input: {
            colorBgContainer: '#1c1917',
          },
          Select: {
            colorBgContainer: '#1c1917',
          },
        },
      };
    }

    return {
      ...sharedToken,
      algorithm: theme.defaultAlgorithm,
      token: {
        ...sharedToken.token,
        colorBgLayout: '#f1f5f9',
        colorBgContainer: '#ffffff',
        colorBgElevated: '#ffffff',
        colorBorder: '#e2e8f0',
        colorBorderSecondary: '#f1f5f9',
      },
      components: {
        Menu: {
          itemBg: 'transparent',
          subMenuItemBg: 'transparent',
          itemSelectedBg: 'rgba(8, 145, 178, 0.08)',
          itemHoverBg: 'rgba(8, 145, 178, 0.04)',
          itemSelectedColor: '#0891b2',
          itemHoverColor: '#0891b2',
        },
        Layout: {
          siderBg: '#0c0a09',
          headerBg: '#ffffff',
        },
        Card: {
          colorBgContainer: '#ffffff',
          borderRadiusLG: 12,
        },
        Table: {
          headerBg: '#f8fafc',
          headerColor: '#57534e',
          rowHoverBg: 'rgba(8, 145, 178, 0.04)',
        },
        Button: {
          borderRadius: 8,
          controlHeight: 36,
        },
        Input: {
          borderRadius: 8,
          colorBgContainer: '#ffffff',
          colorBorder: '#e2e8f0',
        },
        Select: {
          borderRadius: 8,
          colorBgContainer: '#ffffff',
        },
      },
    };
  }, [currentTheme]);

  return (
    <ErrorBoundary>
    <ConfigProvider locale={zhCN} theme={themeConfig}>
      <AntApp>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <NetworkStatusBar />
          <Toaster richColors position="top-center" />
          <Suspense fallback={<PageLoading />}>
            <Routes>
              {/* 公开路由：登录 / 注册 / OAuth 回调 */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/oauth-callback" element={<OAuthCallbackPage />} />

              {/* 受保护路由：MainLayout 包裹 */}
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <MainLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<DashboardPage />} />
                <Route path="projects" element={<ProjectListPage />} />
                <Route path="projects/:id" element={<ProjectDetailPage />} />
                <Route path="requirements" element={<RequirementListPage />} />
                <Route path="requirements/:id" element={<RequirementDetailPage />} />
                <Route path="requirements/review" element={<ReviewWorkbenchPage />} />
                <Route path="scheduling" element={<SchedulingPage />} />
                <Route path="reports" element={<ReportListPage />} />
                <Route path="reports/templates" element={<TemplateEditorPage />} />
                <Route path="reports/:id" element={<ReportPreviewPage />} />
                <Route path="custom-reports" element={<CustomReportBuilder />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="trash" element={<TrashPage />} />
                <Route path="time-report" element={<TimeReportPage />} />
                <Route path="sprints" element={<SprintListPage />} />
                <Route path="sprints/:id" element={<SprintDetailPage />} />
                <Route path="workflows" element={<WorkflowPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="files" element={<FileListPage />} />
                <Route path="wiki" element={<WikiPage />} />
                <Route path="project-templates" element={<ProjectTemplatePage />} />
                <Route path="roles" element={<RolesPage />} />
                <Route path="epics" element={<EpicListPage />} />
                <Route path="epics/:id" element={<EpicDetailPage />} />
                <Route path="budgets" element={<BudgetPage />} />
                <Route path="audit-logs" element={<AuditLogPage />} />
                <Route path="integrations" element={<IntegrationPage />} />
                <Route path="integration-settings" element={<IntegrationSettingsPage />} />
                <Route path="discussions" element={<DiscussionListPage />} />
                <Route path="discussions/:id" element={<DiscussionDetailPage />} />
                <Route path="notifications" element={<NotificationCenterPage />} />
                <Route path="users" element={<ProtectedRoute requiredRole="admin"><UserManagementPage /></ProtectedRoute>} />
                <Route path="milestones" element={<MilestoneManagementPage />} />
                <Route path="tags" element={<TagManagementPage />} />
                <Route path="standup" element={<StandupPage />} />
                <Route path="roadmap" element={<RoadmapView />} />
                <Route path="import" element={<ImportPage />} />
                <Route path="zentao-import" element={<ZenTaoImportPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="smtp-config" element={<ProtectedRoute requiredRole="admin"><SmtpConfigPage /></ProtectedRoute>} />
                <Route path="approvals" element={<ApprovalCenterPage />} />
                <Route path="automation-rules" element={<ProtectedRoute requiredRole="admin"><AutomationRulesPage /></ProtectedRoute>} />
                <Route path="backup" element={<ProtectedRoute requiredRole="admin"><BackupSchedulePage /></ProtectedRoute>} />
                <Route path="oauth-config" element={<ProtectedRoute requiredRole="admin"><OAuthConfigPage /></ProtectedRoute>} />
                <Route path="tasks" element={<TaskBoardPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="risks" element={<RiskPage />} />
                <Route path="defects" element={<DefectPage />} />
                <Route path="resource-load" element={<ResourceLoadPage />} />
                <Route path="search" element={<SearchResultPage />} />
                <Route path="releases" element={<ReleasePage />} />
                <Route path="okr" element={<OKRPage />} />
                <Route path="departments" element={<DepartmentPage />} />
                <Route path="teams" element={<TeamPage />} />
                <Route path="system-health" element={<ProtectedRoute requiredRole="admin"><SystemHealthPage /></ProtectedRoute>} />
                <Route path="tests" element={<TestPage />} />
                <Route path="daily-reports" element={<DailyReportPage />} />
                <Route path="compiled-reports" element={<CompiledReportPage />} />
                <Route path="database-graph" element={<DatabaseGraphPage />} />
                <Route path="business-graph" element={<BusinessGraphPage />} />
                <Route path="schemes" element={<SchemeListPage />} />
                <Route path="schemes/:id" element={<SchemeDetailPage />} />
                <Route path="cross-project" element={<CrossProjectPage />} />
              </Route>

              {/* 全屏路由：流程图编辑器（不显示侧边栏和顶部导航） */}
              <Route path="schemes/:schemeId/flowcharts/:flowchartId" element={<ProtectedRoute><FlowchartFullPage /></ProtectedRoute>} />

              {/* 全屏路由：思维导图编辑器（不显示侧边栏和顶部导航） */}
              <Route path="schemes/:schemeId/mindmaps/:mindmapId" element={<ProtectedRoute><MindMapFullPage /></ProtectedRoute>} />

              {/* 403 禁止访问 */}
              <Route path="/forbidden" element={<ForbiddenPage />} />

              {/* 404 兜底 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
    </ErrorBoundary>
  );
}

export default App;