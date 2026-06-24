import React, { useState, lazy, Suspense, useCallback, useEffect, useMemo, useRef, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Typography,
  Space,
  Segmented,
  Select,
  Button,
  Tooltip,
  Tag,
  Row,
  Col,
  Card,
  Alert,
  Flex,
  Breadcrumb,
  Empty,
} from 'antd';
import {
  AppstoreOutlined,
  UserOutlined,
  LayoutOutlined,
  ReloadOutlined,
  FileTextOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  RocketOutlined,
  ThunderboltOutlined,
  HomeOutlined,
  DashboardOutlined,
  ClockCircleOutlined,
  RiseOutlined,
  FallOutlined,
  PlusCircleOutlined,
  BarChartOutlined,
  FileAddOutlined,
  HistoryOutlined,
  RightOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import { toast } from 'sonner';
import api from '@/services/api';
import { dashboardService } from '@/services/dashboard';
import type { PortfolioProject } from '@/services/dashboard';
import type { ApiResponse } from '@/services/api';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';
import ShortcutHelp from '@/components/ui/ShortcutHelp';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import Confetti from '@/components/ui/Confetti';
import type { ConfettiRef } from '@/components/ui/Confetti';
import PersonalView from './PersonalView';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import ErrorBoundary from '@/components/layout/ErrorBoundary';
import type { DashboardOverview, SprintBurndownData, ProjectItem } from './PersonalView';
import { getRecentVisits, type RecentVisit } from '@/hooks/useRecentVisits';
import './dashboard.css';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const PortfolioView = lazy(() => import('@/pages/dashboard/PortfolioView'));
const CustomDashboard = lazy(() => import('@/pages/dashboard/CustomDashboard'));

const { Title, Text } = Typography;

type ViewMode = 'personal' | 'portfolio' | 'custom';

const VIEW_MODES: ViewMode[] = ['personal', 'portfolio', 'custom'];

// ============ Dashboard 首页 ============

const DashboardPage: FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLDivElement>(null);
  const confettiRef = useRef<ConfettiRef>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('dashboard-view-mode');
    return (saved as ViewMode) || 'personal';
  });
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>();
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);

  // 保存视图模式
  const handleViewChange = useCallback((mode: string | number) => {
    const m = mode as ViewMode;
    setViewMode(m);
    localStorage.setItem('dashboard-view-mode', m);
  }, []);

  // 自动刷新
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });
      queryClient.invalidateQueries({ queryKey: ['personal-sprint-burndown'] });
      setLastRefreshed(new Date());
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, queryClient]);

  // 键盘快捷键：Ctrl+1/2/3 切换视图
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      if (e.key === '1') { e.preventDefault(); handleViewChange('personal'); }
      if (e.key === '2') { e.preventDefault(); handleViewChange('portfolio'); }
      if (e.key === '3') { e.preventDefault(); handleViewChange('custom'); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleViewChange]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['personal-sprint-burndown'] }),
        queryClient.invalidateQueries({ queryKey: ['portfolio-data'] }),
      ]);
      setLastRefreshed(new Date());
      toast.success('数据已刷新');
    } catch {
      toast.error('刷新失败，请重试');
    } finally {
      setTimeout(() => setIsRefreshing(false), 600);
    }
  }, [queryClient]);

  // 聚焦搜索框
  const focusSearch = useCallback(() => {
    if (searchInputRef.current) {
      const input = searchInputRef.current.querySelector('input');
      input?.focus();
    }
  }, []);

  // 注册全局快捷键
  const keyboardShortcutsConfig = useMemo(() => ({
    onDashboardViewSwitch: (index: number) => {
      if (VIEW_MODES[index - 1]) handleViewChange(VIEW_MODES[index - 1]);
    },
    onRefresh: handleRefresh,
    onFocusSearch: focusSearch,
    onOpenShortcutHelp: () => setShortcutHelpOpen(true),
  }), [handleViewChange, handleRefresh, focusSearch]);

  useKeyboardShortcuts(keyboardShortcutsConfig);

  // 项目列表
  const { data: projectList = [] } = useQuery({
    queryKey: ['project-list-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectItem[]>>('/api/projects', { params: { pageSize: '100' } });
      return (res.data.data || []).filter((p: ProjectItem) => p.status === 'active');
    },
    staleTime: 300000,
    gcTime: 600000,
  });

  // 个人概览数据
  const {
    data: personalData,
    isLoading: personalLoading,
    error: personalError,
  } = useQuery({
    queryKey: ['dashboard-overview'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<DashboardOverview>>('/api/dashboard/overview');
      return (res.data.data || {
        myTaskCount: 0, completedCount: 0, inProgressCount: 0, delayedCount: 0,
        statusDistribution: [], dailyCompletionTrend: [], delayedTasks: [], milestones: [],
      }) as DashboardOverview;
    },
    enabled: viewMode === 'personal',
    staleTime: 60000,
  });

  // Sprint 燃尽图
  const { data: sprintBurndown } = useQuery({
    queryKey: ['personal-sprint-burndown', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return null;
      const sprintsRes = await api.get<ApiResponse<Array<{ id: string; name: string; status: string }>>>(`/api/projects/${selectedProjectId}/sprints`);
      const sprints = sprintsRes.data.data || [];
      const activeSprint = sprints.find((s) => s.status === 'active');
      if (!activeSprint) return null;
      const detailRes = await api.get<ApiResponse<SprintBurndownData>>(`/api/sprints/${activeSprint.id}`);
      return detailRes.data.data || null;
    },
    enabled: viewMode === 'personal' && !!selectedProjectId,
    staleTime: 120000,
    gcTime: 300000,
  });

  // 项目组合视图
  const { data: portfolioData, isLoading: portfolioLoading } = useQuery({
    queryKey: ['portfolio-data'],
    queryFn: async () => {
      const res = await dashboardService.getPortfolio();
      return (res as PortfolioProject[]) || [];
    },
    enabled: viewMode === 'portfolio',
    staleTime: 120000,
  });

  // Confetti 庆祝：个人视图加载后，完成率 ≥ 80% 时触发
  useEffect(() => {
    if (!personalData || personalData.myTaskCount === 0) return;
    const rate = personalData.completedCount / personalData.myTaskCount;
    if (rate >= 0.8 && personalData.delayedCount === 0) {
      const timer = setTimeout(() => confettiRef.current?.fire(), 600);
      return () => clearTimeout(timer);
    }
  }, [personalData]);

  // 快捷操作
  const quickActions = useMemo(() => [
    { key: 'task', icon: <PlusCircleOutlined />, label: '新建任务', shortcut: 'N', onClick: () => window.dispatchEvent(new CustomEvent('open-quick-create', { detail: { type: 'task' } })) },
    { key: 'requirement', icon: <FileAddOutlined />, label: '提交需求', shortcut: 'R', onClick: () => window.dispatchEvent(new CustomEvent('open-quick-create', { detail: { type: 'requirement' } })) },
    { key: 'sprint', icon: <RocketOutlined />, label: '新建 Sprint', shortcut: 'S', onClick: () => navigate('/sprints?action=create') },
    { key: 'report', icon: <BarChartOutlined />, label: '生成报告', shortcut: 'P', onClick: () => navigate('/reports/templates') },
  ], []);

  const recentVisits = useMemo<RecentVisit[]>(() => getRecentVisits().slice(0, 8), [viewMode, personalData]);

  // 快速统计卡片（全新设计）
  const handleNavigateScheduling = useCallback(() => navigate('/scheduling'), [navigate]);
  const handleNavigateDelayed = useCallback(() => navigate('/scheduling?filter=delayed'), [navigate]);

  const statsCards = useMemo(() => {
    if (!personalData || viewMode !== 'personal') return null;
    const totalTasks = personalData.myTaskCount || 0;
    const completed = personalData.completedCount || 0;
    const inProgress = personalData.inProgressCount || 0;
    const delayed = personalData.delayedCount || 0;
    const completionRate = totalTasks > 0 ? Math.round((completed / totalTasks) * 100) : 0;

    const cards = [
      {
        key: 'total', icon: <FileTextOutlined />, title: '全部任务', value: totalTasks,
        color: '#0891b2', iconClass: 'stat-card-icon--blue', suffix: undefined,
        onClick: handleNavigateScheduling,
        badge: undefined, trend: undefined, easing: 'easeOutExpo' as const,
      },
      {
        key: 'completed', icon: <CheckCircleOutlined />, title: '已完成', value: completed,
        color: '#52c41a', iconClass: 'stat-card-icon--green', suffix: `${completionRate}%`,
        onClick: undefined, badge: completionRate > 0 ? { type: 'success' as const, text: `${completionRate}%` } : undefined,
        trend: undefined, easing: 'easeOutElastic' as const,
      },
      {
        key: 'progress', icon: <SyncOutlined spin />, title: '进行中', value: inProgress,
        color: '#0891b2', iconClass: 'stat-card-icon--blue', suffix: undefined,
        onClick: undefined, badge: undefined, trend: inProgress > 0 ? { type: 'up' as const, text: '活跃' } : undefined,
        easing: 'easeOutExpo' as const,
      },
      {
        key: 'delayed', icon: <ExclamationCircleOutlined />, title: '已延期', value: delayed,
        color: delayed > 0 ? '#ff4d4f' : '#52c41a', iconClass: delayed > 0 ? 'stat-card-icon--red' : 'stat-card-icon--green',
        suffix: undefined, onClick: delayed > 0 ? handleNavigateDelayed : undefined,
        badge: delayed > 0 ? { type: 'danger' as const, text: '需处理' } : undefined,
        trend: undefined, easing: 'easeOutBack' as const,
      },
    ];

    return (
      <Row gutter={[14, 14]} style={{ marginBottom: 22 }}>
        {cards.map((card) => (
          <Col key={card.key} xs={12} sm={6}>
            <Card
              size="small"
              hoverable={!!card.onClick}
              onClick={card.onClick}
              className="dashboard-stat-card"
              style={{ '--stat-card-color': card.color, cursor: card.onClick ? 'pointer' : 'default' } as React.CSSProperties}
            >
              <div className="stat-card-wrapper">
                <div className="stat-card-header">
                  <div className={`stat-card-icon ${card.iconClass}`}>
                    {card.icon}
                  </div>
                  {card.badge && (
                    <span className={`stat-card-badge stat-card-badge--${card.badge.type}`}>
                      {card.badge.text}
                    </span>
                  )}
                  {card.trend && (
                    <span className={`stat-card-trend stat-card-trend--${card.trend.type}`}>
                      {card.trend.type === 'up' ? <RiseOutlined /> : <FallOutlined />}
                      {card.trend.text}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <AnimatedCounter
                    value={card.value}
                    className="stat-card-value"
                    style={{ color: card.color }}
                    duration={1.2}
                    easing={card.easing}
                  />
                  {card.suffix && <span className="stat-card-suffix">{card.suffix}</span>}
                </div>
                <div className="stat-card-title">{card.title}</div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>
    );
  }, [personalData, viewMode]);

  // ===== 性能优化：memoized 值，避免每次渲染重新创建 =====

  // Segmented 视图切换选项
  const segmentedViewOptions = useMemo(() => [
    { label: <><UserOutlined /> 个人视图</>, value: 'personal' },
    { label: <><LayoutOutlined /> 组合视图</>, value: 'portfolio' },
    { label: <><AppstoreOutlined /> 自定义</>, value: 'custom' },
  ], []);

  // 项目选择下拉选项
  const projectOptions = useMemo(
    () => projectList.map((p) => ({ label: p.name, value: p.id })),
    [projectList],
  );

  // 面包屑导航
  const breadcrumbItems = useMemo(() => [
    { title: <><HomeOutlined /> 首页</>, href: '/', onClick: (e: React.MouseEvent) => { e.preventDefault(); navigate('/'); } },
    { title: <><DashboardOutlined /> 仪表盘</> },
    { title: viewMode === 'personal' ? '个人视图' : viewMode === 'portfolio' ? '组合视图' : '自定义仪表盘' },
  ], [viewMode]);

  // 数据时效颜色
  const dataAgeColor = useMemo(
    () => dayjs().diff(dayjs(lastRefreshed), 'minute') > 5 ? 'warning' as const : 'success' as const,
    [lastRefreshed],
  );

  // PersonalView onViewTask 回调
  const onViewTask = useCallback(
    (id: string) => navigate(`/scheduling?taskId=${id}`),
    [navigate],
  );

  // 加载状态
  if (viewMode === 'personal' && personalLoading) {
    return <PageSkeleton statCards={4} chart table />;
  }

  if (viewMode === 'portfolio' && portfolioLoading) {
    return <PageSkeleton statCards={4} chart table />;
  }

  // 错误状态
  if (personalError) {
    return (
      <div style={{ padding: '60px 24px', textAlign: 'center' }}>
        <ExclamationCircleOutlined style={{ fontSize: 48, color: '#ff4d4f' }} />
        <Title level={4} style={{ marginTop: 16 }}>数据加载失败</Title>
        <Text type="secondary">请检查网络连接后重试</Text>
        <br />
        <Button type="primary" icon={<ReloadOutlined />} onClick={() => queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] })} style={{ marginTop: 16 }}>
          重新加载
        </Button>
      </div>
    );
  }

  return (
    <ErrorBoundary>
    <div className="dashboard-page">
      {/* Confetti 庆祝效果层 */}
      <Confetti ref={confettiRef} />

      {/* ========== 面包屑导航 ========== */}
      <Breadcrumb
        style={{ marginBottom: 12 }}
        items={breadcrumbItems}
      />

      {/* ========== 顶部：标题 + 操作区 ========== */}
      <div className="dashboard-header" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: 20, flexWrap: 'wrap', gap: 12,
      }}>
        <Space size="middle" wrap>
          <Segmented
            value={viewMode}
            onChange={handleViewChange}
            options={segmentedViewOptions}
            aria-label="切换仪表盘视图模式"
          />
          {viewMode === 'personal' && (
            <Select
              style={{ width: 180 }}
              placeholder="筛选项目"
              value={selectedProjectId}
              onChange={setSelectedProjectId}
              allowClear
              size="small"
              options={projectOptions}
            />
          )}
        </Space>

        <Space size="small">
          {/* 数据时效指示器 */}
          <Tooltip title={`数据更新时间: ${dayjs(lastRefreshed).format('HH:mm:ss')}`}>
            <Tag
              color={dataAgeColor}
              style={{ cursor: 'default', userSelect: 'none', fontSize: 11 }}
            >
              <ClockCircleOutlined /> {dayjs(lastRefreshed).fromNow()}
            </Tag>
          </Tooltip>
          <Tooltip title={autoRefresh ? '自动刷新中（30秒）' : '开启自动刷新'}>
            <Tag
              style={{ cursor: 'pointer', userSelect: 'none' }}
              color={autoRefresh ? 'processing' : 'default'}
              onClick={() => setAutoRefresh(!autoRefresh)}
            >
              <SyncOutlined spin={autoRefresh} /> {autoRefresh ? '自动' : '手动'}
            </Tag>
          </Tooltip>
          <Tooltip title={`上次刷新: ${dayjs(lastRefreshed).fromNow()} (Ctrl+R)`}>
            <Button
              size="small"
              icon={<ReloadOutlined spin={isRefreshing} />}
              onClick={handleRefresh}
              loading={isRefreshing}
            >
              刷新
            </Button>
          </Tooltip>
          <Tooltip title="快捷键帮助 (Ctrl+/)">
            <Button
              size="small"
              type="text"
              icon={<ThunderboltOutlined />}
              onClick={() => setShortcutHelpOpen(true)}
            />
          </Tooltip>
        </Space>
      </div>

      {/* ========== 通知横幅 ========== */}
      {viewMode === 'personal' && personalData && (
        <>
          {personalData.delayedCount > 0 && (
            <Alert
              className="dashboard-alert"
              type="warning"
              showIcon
              icon={<ExclamationCircleOutlined />}
              title={
                <Flex justify="space-between" align="center" wrap="wrap" gap={8}>
                  <span>您有 <Text strong style={{ color: '#ff4d4f' }}>{personalData.delayedCount}</Text> 个延期任务需要处理</span>
                  <Button size="small" type="primary" ghost onClick={() => navigate('/scheduling?filter=delayed')}>
                    立即查看
                  </Button>
                </Flex>
              }
              style={{ marginBottom: 16 }}
              closable
            />
          )}
          {personalData.myTaskCount === 0 && (
            <Alert
              className="dashboard-alert"
              type="info"
              showIcon
              title={
                <Flex justify="space-between" align="center" wrap="wrap" gap={8}>
                  <span>欢迎使用项目管理器！创建您的第一个任务开始工作</span>
                  <Button size="small" type="primary" onClick={() => navigate('/scheduling?action=create')}>
                    新建任务
                  </Button>
                </Flex>
              }
              style={{ marginBottom: 16 }}
            />
          )}
        </>
      )}

      {/* ========== 快速统计卡片 ========== */}
      {statsCards}

      {/* ========== 快速操作栏 ========== */}
      {viewMode === 'personal' && personalData && (
        <div className="dashboard-quick-actions" role="group" aria-label="快捷操作">
          {quickActions.map((action) => (
            <Card
              key={action.key}
              size="small"
              hoverable
              className="quick-action-card"
              onClick={action.onClick}
            >
              <span className="quick-action-icon">{action.icon}</span>
              <Text strong className="quick-action-label">{action.label}</Text>
              <Tag className="quick-action-shortcut">{action.shortcut}</Tag>
            </Card>
          ))}
        </div>
      )}

      {viewMode === 'personal' && recentVisits.length > 0 && (
        <Card
          size="small"
          title={
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <HistoryOutlined style={{ color: '#0891b2' }} />
              <span>最近访问</span>
            </span>
          }
          style={{ marginBottom: 22 }}
          styles={{ body: { padding: '8px 0' } }}
        >
          {recentVisits.map((visit) => (
            <div
              key={visit.path}
              onClick={() => navigate(visit.path)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 16px',
                cursor: 'pointer',
                transition: 'background 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-fill-quaternary, #f8fafc)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
                <ClockCircleOutlined style={{ color: '#8c8c8c', fontSize: 12, flexShrink: 0 }} />
                <Text style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {visit.title}
                </Text>
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {dayjs(visit.timestamp).fromNow()}
                </Text>
                <RightOutlined style={{ fontSize: 10, color: '#bfbfbf' }} />
              </span>
            </div>
          ))}
        </Card>
      )}

      {/* ========== 内容区 ========== */}
      <div key={viewMode} className="dashboard-view-enter">
        {viewMode === 'personal' && personalData && (
          <PersonalView data={personalData} sprintBurndown={sprintBurndown ?? undefined} onViewTask={onViewTask} />
        )}
        {viewMode === 'portfolio' && (
          <Suspense fallback={<PageSkeleton statCards={4} chart table />}>
            {portfolioData && portfolioData.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  <span>
                    暂无活跃项目数据<br />
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      创建一个项目开始追踪您的进度
                    </Text>
                  </span>
                }
              >
                <Button type="primary" icon={<RocketOutlined />} onClick={() => navigate('/projects?action=create')}>
                  创建项目
                </Button>
              </Empty>
            ) : (
              <PortfolioView data={portfolioData || []} />
            )}
          </Suspense>
        )}
        {viewMode === 'custom' && (
          <Suspense fallback={<PageSkeleton statCards={4} chart table />}>
            <CustomDashboard />
          </Suspense>
        )}
      </div>

      {/* ========== 快捷键帮助弹窗 ========== */}
      <ShortcutHelp open={shortcutHelpOpen} onClose={() => setShortcutHelpOpen(false)} />
    </div>
    </ErrorBoundary>
  );
};

export default DashboardPage;