import React, { type FC, lazy, Suspense, useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Tabs,
  Spin,
  Card,
  Row,
  Col,
  Statistic,
  Typography,
  Tag,
  Empty,
  Table,
  Space,
  Button,
  Result,
  Timeline,
  Tooltip,
  Modal,
  Form,
  Input,
  DatePicker,
  Select,
  Progress,
  Skeleton,
  Avatar,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  FileTextOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  WarningOutlined,
  TeamOutlined,
  ReadOutlined,
  MessageOutlined,
  FlagOutlined,
  DollarOutlined,
  AuditOutlined,
  BarChartOutlined,
  ReloadOutlined,
  EditOutlined,
  ArrowLeftOutlined,
  HistoryOutlined,
  PlusOutlined,
  UploadOutlined,
  ThunderboltOutlined,
  PieChartOutlined,
  LineChartOutlined,
  UserOutlined,
  ProjectOutlined,
  RocketOutlined,
  DeleteOutlined,
  SwapOutlined,
  ApiOutlined,
} from '@ant-design/icons';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { toast } from 'sonner';
import { getErrorMessage, extractDataWithDefault } from '@/utils/apiHelpers';
import ChartErrorBoundary from '@/components/feedback/ChartErrorBoundary';
const RequirementListPage = lazy(() => import('@/pages/requirements/RequirementListPage'));
const SchedulingPage = lazy(() => import('@/pages/scheduling/SchedulingPage'));
const GanttView = lazy(() => import('@/pages/scheduling/GanttView'));
const WikiPage = lazy(() => import('@/pages/wiki/WikiPage'));
const DiscussionListPage = lazy(() => import('@/pages/discussions/DiscussionListPage'));
import ProjectHealthCard from '@/components/composite/ProjectHealthCard';
import ConfirmDeleteModal from '@/components/feedback/ConfirmDeleteModal';
import { useOnlineUsers } from '@/hooks/useOnlineUsers';
const BudgetTab = lazy(() => import('./BudgetTab'));
const ApprovalTab = lazy(() => import('./ApprovalTab'));
const MilestoneTab = lazy(() => import('./MilestoneTab'));
const MemberTab = lazy(() => import('./MemberTab'));
const ActivityLog = lazy(() => import('@/components/composite/ActivityLog'));
const CiCdActivity = lazy(() => import('@/components/integrations/CiCdActivity'));
const ReportListPage = lazy(() => import('@/pages/reports/ReportListPage'));
import './project-detail.css';

const { Title, Text } = Typography;
const { TextArea } = Input;

interface ProjectDashboard {
  requirementCount: number;
  taskCount: number;
  completedTaskCount: number;
  delayedTaskCount: number;
  progress: number;
  status: string;
  name: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  members: Array<{
    id: string; userId: string; username: string; role: string; avatar?: string;
  }>;
  overdueTasks: Array<{ id: string; title: string; endDate: string }>;
  milestones: Array<{ id: string; name: string; dueDate: string | null; status: string }>;
  taskStatusDistribution: Array<{ status: string; count: number }>;
  burnDownData?: Array<{ date: string; total: number; done: number; cumulativeDone: number; remaining: number }>;
}

interface ProjectActivity {
  id: string;
  action: string;
  entityType: string;
  entityName: string;
  username: string;
  userAvatar: string | null;
  createdAt: string;
  details: Record<string, unknown> | null;
}

const statusTagConfig: Record<string, { color: string; label: string }> = {
  active: { color: 'blue', label: '进行中' },
  completed: { color: 'green', label: '已完成' },
  on_hold: { color: 'orange', label: '已暂停' },
  cancelled: { color: 'red', label: '已取消' },
};

const STATUS_LABELS: Record<string, string> = {
  todo: '待办', in_progress: '进行中', done: '已完成', blocked: '已阻塞', pending_review: '待审核',
};

const STATUS_COLORS: Record<string, string> = {
  todo: '#8c8c8c', in_progress: '#0891b2', done: '#52c41a', blocked: '#ff4d4f', pending_review: '#fa8c16',
};

const ACTION_CONFIG: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
  CREATE: { icon: <PlusOutlined />, color: '#52c41a', label: '创建了' },
  UPDATE: { icon: <EditOutlined />, color: '#0891b2', label: '更新了' },
  DELETE: { icon: <DeleteOutlined />, color: '#ff4d4f', label: '删除了' },
  ASSIGN: { icon: <UserOutlined />, color: '#9333ea', label: '分配了' },
  STATUS_CHANGE: { icon: <SwapOutlined />, color: '#fa8c16', label: '变更了' },
  COMPLETE: { icon: <CheckCircleOutlined />, color: '#52c41a', label: '完成了' },
};

const ENTITY_ICONS: Record<string, React.ReactNode> = {
  task: <ProjectOutlined />,
  project: <RocketOutlined />,
  requirement: <FileTextOutlined />,
  milestone: <FlagOutlined />,
  scheme: <ApiOutlined />,
  scheme_flowchart: <ApiOutlined />,
  user: <UserOutlined />,
  team: <TeamOutlined />,
  member: <TeamOutlined />,
  budget: <DollarOutlined />,
  sprint: <ClockCircleOutlined />,
  wiki: <ReadOutlined />,
  defect: <ExclamationCircleOutlined />,
  risk: <WarningOutlined />,
  epic: <FileTextOutlined />,
  discussion: <MessageOutlined />,
  file: <UploadOutlined />,
  release: <RocketOutlined />,
};

const tabKeys = [
  'overview', 'members', 'requirements', 'tasks', 'gantt',
  'wiki', 'discussions', 'milestones', 'budget', 'approvals', 'cicd', 'reports', 'activity',
] as const;

const StatsSkeleton: FC = memo(() => (
  <Row gutter={[16, 16]} style={{ marginBottom: 24 }} role="progressbar" aria-label="加载统计信息">
    {Array.from({ length: 5 }).map((_, i) => (
      <Col xs={12} sm={6} key={`skeleton-${i}`}>
        <Card className="project-stat-card">
          <Skeleton active paragraph={{ rows: 0 }} title={{ width: '40%' }} />
          <Skeleton active paragraph={false} title={{ width: '60%' }} />
        </Card>
      </Col>
    ))}
  </Row>
));
StatsSkeleton.displayName = 'StatsSkeleton';

// ============ 概览 Tab 独立组件 ============
// 提取为 memo 组件，避免 tabItems 因 overview 数据变化而整体重计算
interface OverviewTabProps {
  project: ProjectDashboard;
  id: string;
  completionRate: number;
  upcomingMilestones: ProjectDashboard['milestones'];
  projectActivities: ProjectActivity[];
  projectTimelinePercent: number | null;
  pieOption: EChartsOption;
  burndownOption: EChartsOption;
  onNavigate: (path: string) => void;
  onTabChange: (key: string) => void;
  isUserOnline: (userId: string) => boolean;
}

const OverviewTab: FC<OverviewTabProps> = memo(({
  project, id, completionRate, upcomingMilestones, projectActivities,
  projectTimelinePercent, pieOption, burndownOption, onNavigate, onTabChange, isUserOnline,
}) => (
  <div>
    {/* 快速操作栏 */}
    <Card size="small" style={{ marginBottom: 20, background: 'linear-gradient(135deg, var(--color-bg-blue-light) 0%, var(--color-bg-blue) 100%)', border: '1px solid #bae0ff' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <Space size={8} wrap>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => onNavigate(`/projects/${id}?tab=tasks`)}>新建任务</Button>
          <Button icon={<FileTextOutlined />} onClick={() => onNavigate(`/projects/${id}?tab=requirements`)}>新建需求</Button>
          <Button icon={<UploadOutlined />} onClick={() => onNavigate(`/projects/${id}?tab=wiki`)}>上传文件</Button>
          <Button icon={<MessageOutlined />} onClick={() => onNavigate(`/projects/${id}?tab=discussions`)}>发起讨论</Button>
        </Space>
        <Space size={16}>
          {project?.startDate && project?.endDate && (
            <Space size={4}>
              <ClockCircleOutlined style={{ color: '#0891b2' }} />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {dayjs(project.startDate).format('YYYY-MM-DD')} ~ {dayjs(project.endDate).format('YYYY-MM-DD')}
              </Text>
            </Space>
          )}
        </Space>
      </div>
    </Card>

    {/* 项目时间轴 */}
    {projectTimelinePercent !== null && (
      <Card size="small" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text strong style={{ fontSize: 13 }}>项目时间线</Text>
          <Space size={16}>
            <Text type="secondary" style={{ fontSize: 12 }}>开始: {dayjs(project.startDate).format('MM/DD')}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>结束: {dayjs(project.endDate).format('MM/DD')}</Text>
            <Tag color={projectTimelinePercent >= 100 ? 'green' : 'blue'} style={{ fontSize: 11 }}>
              {projectTimelinePercent >= 100 ? '已到期' : `已过 ${projectTimelinePercent}%`}
            </Tag>
          </Space>
        </div>
        <Progress
          percent={projectTimelinePercent}
          strokeColor={{
            '0%': '#0891b2',
            '100%': projectTimelinePercent >= 100 ? '#ff4d4f' : '#52c41a',
          }}
          railColor="#f0f0f0"
          size="small"
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>
            已持续 {dayjs().diff(dayjs(project.startDate), 'day')} 天
          </Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {projectTimelinePercent < 100
              ? `剩余 ${dayjs(project.endDate).diff(dayjs(), 'day')} 天`
              : '已超过截止日期'}
          </Text>
        </div>
      </Card>
    )}

    {/* 项目描述 */}
    {project.description && (
      <Card size="small" style={{ marginBottom: 20, backgroundColor: '#fafafa' }} aria-label="项目描述">
        <Text type="secondary" style={{ fontSize: 13 }}>{project.description}</Text>
      </Card>
    )}

    {/* 整体进度 */}
    <Card size="small" style={{ marginBottom: 24 }} aria-label="整体进度">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text strong>整体进度</Text>
        <Text style={{ color: completionRate === 100 ? '#52c41a' : '#0891b2', fontWeight: 600 }} aria-label={`${completionRate}%`}>
          {completionRate}%
        </Text>
      </div>
      <Progress percent={completionRate} status={completionRate === 100 ? 'success' : 'active'} strokeColor={completionRate === 100 ? '#52c41a' : '#0891b2'} />
    </Card>

    {/* 统计卡片 */}
    <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
      <Col xs={12} sm={6}>
        <Card className="project-stat-card" style={{ borderLeft: '3px solid #0891b2' }}>
          <Statistic title="需求数" value={project.requirementCount} prefix={<FileTextOutlined />} styles={{ content: { color: '#0891b2' } }} />
        </Card>
      </Col>
      <Col xs={12} sm={6}>
        <Card className="project-stat-card" style={{ borderLeft: '3px solid #52c41a' }}>
          <Statistic title="任务数" value={project.taskCount} prefix={<CheckCircleOutlined />} styles={{ content: { color: '#52c41a' } }} />
        </Card>
      </Col>
      <Col xs={12} sm={6}>
        <Card className="project-stat-card" style={{ borderLeft: '3px solid #9333ea' }}>
          <Statistic title="完成度" value={completionRate} suffix="%" prefix={<ClockCircleOutlined />} styles={{ content: { color: completionRate === 100 ? '#3f8600' : '#9333ea' } }} />
        </Card>
      </Col>
      <Col xs={12} sm={6}>
        <Card className="project-stat-card" style={{ borderLeft: `3px solid ${project.delayedTaskCount > 0 ? '#ff4d4f' : '#52c41a'}` }}>
          <Statistic title="延期数" value={project.delayedTaskCount} prefix={<ExclamationCircleOutlined />} styles={{ content: { color: project.delayedTaskCount > 0 ? '#cf1322' : '#3f8600' } }} />
        </Card>
      </Col>
    </Row>

    {/* 成员头像行 */}
    {project.members && project.members.length > 0 && (
      <Card size="small" style={{ marginBottom: 24 }} title={<Space><TeamOutlined style={{ color: '#9333ea' }} /><span>项目成员</span><Tag color="purple">{project.members.length}</Tag></Space>}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {project.members.slice(0, 12).map((m) => {
            const roleCfg = ROLE_LABELS[m.role] || ROLE_LABELS.member;
            const online = isUserOnline(m.userId);
            return (
              <Tooltip key={m.id} title={`${m.username} · ${roleCfg.label}${online ? ' · 🟢 在线' : ''}`}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 56 }}>
                  <div style={{ position: 'relative' }}>
                    <Avatar
                      src={m.avatar}
                      icon={!m.avatar && <UserOutlined />}
                      size={40}
                      style={{ backgroundColor: roleCfg.color, border: `2px solid ${roleCfg.color}22` }}
                    />
                    {online && (
                      <span
                        style={{
                          position: 'absolute', bottom: 0, right: 0,
                          width: 10, height: 10, borderRadius: '50%',
                          backgroundColor: '#52c41a', border: '2px solid #fff',
                          boxShadow: '0 0 4px rgba(82, 196, 26, 0.4)',
                        }}
                      />
                    )}
                  </div>
                  <Text style={{ fontSize: 11, maxWidth: 56 }} ellipsis>{m.username}</Text>
                  <Tag color={roleCfg.color} style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>{roleCfg.label}</Tag>
                </div>
              </Tooltip>
            );
          })}
          {project.members.length > 12 && (
            <Tooltip title={`还有 ${project.members.length - 12} 位成员`}>
              <Avatar size={40} style={{ backgroundColor: '#f0f0f0', color: '#8c8c8c', cursor: 'pointer' }}
                onClick={() => onTabChange('members')}>
                +{project.members.length - 12}
              </Avatar>
            </Tooltip>
          )}
        </div>
      </Card>
    )}

    {/* 任务状态饼图 + 项目健康度 */}
    <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
      <Col xs={24} lg={12}>
        <Card title={<Space><PieChartOutlined style={{ color: '#0891b2' }} />任务状态分布</Space>} size="small">
          {project.taskStatusDistribution && project.taskStatusDistribution.length > 0 ? (
            <ChartErrorBoundary>
              <LazyChart option={pieOption} style={{ height: 280 }} notMerge lazyUpdate />
            </ChartErrorBoundary>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无任务数据" />
          )}
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <ProjectHealthCard
          taskTotal={project.taskCount}
          taskDone={project.completedTaskCount}
          delayedCount={project.delayedTaskCount}
          overdueTasks={project.overdueTasks || []}
          milestones={project.milestones || []}
          taskStatusDistribution={project.taskStatusDistribution || []}
        />
      </Col>
    </Row>

    {/* 燃尽图 */}
    {project.burnDownData && project.burnDownData.length > 0 && (
      <Card
        title={<Space><LineChartOutlined style={{ color: '#ff4d4f' }} />项目燃尽图<span style={{ fontSize: 12, color: '#8c8c8c', fontWeight: 400 }}>（近14天）</span></Space>}
        size="small"
        style={{ marginBottom: 24 }}
      >
        <ChartErrorBoundary>
          <LazyChart option={burndownOption} style={{ height: 260 }} notMerge lazyUpdate />
        </ChartErrorBoundary>
      </Card>
    )}

    {/* 里程碑 + 最近活动 */}
    <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
      <Col xs={24} lg={14}>
        <Card title={<Space><FlagOutlined style={{ color: '#0891b2' }} /><span>近期里程碑</span></Space>} size="small">
          {upcomingMilestones.length === 0 ? (
            <Empty description="暂无近期里程碑" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <Timeline
              items={upcomingMilestones.slice(0, 5).map((m) => {
                const daysUntil = dayjs(m.dueDate).diff(dayjs(), 'day');
                const isUrgent = daysUntil <= 3;
                return {
                  color: isUrgent ? 'red' : daysUntil <= 7 ? 'orange' : 'blue',
                  icon: isUrgent ? <ExclamationCircleOutlined /> : <ClockCircleOutlined />,
                  content: (
                    <div>
                      <div style={{ fontWeight: 500, fontSize: 13 }}>{m.name}</div>
                      <Space size={4} style={{ marginTop: 2 }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(m.dueDate).format('MM-DD')}</Text>
                        <Tag color={isUrgent ? 'red' : daysUntil <= 7 ? 'orange' : 'blue'} style={{ fontSize: 11, lineHeight: '18px' }}>
                          {daysUntil < 0 ? `逾期${Math.abs(daysUntil)}天` : daysUntil === 0 ? '今天' : `${daysUntil}天后`}
                        </Tag>
                      </Space>
                    </div>
                  ),
                };
              })}
            />
          )}
        </Card>
      </Col>
      <Col xs={24} lg={10}>
        <Card title={<Space><ThunderboltOutlined style={{ color: '#fa8c16' }} />最近活动</Space>} size="small">
          {projectActivities.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无活动记录" />
          ) : (
            <div style={{ maxHeight: 300, overflow: 'auto', paddingRight: 4 }}>
              <Timeline
                items={projectActivities.slice(0, 10).map((a) => {
                  const cfg = ACTION_CONFIG[a.action] || ACTION_CONFIG.UPDATE;
                  const entityIcon = ENTITY_ICONS[a.entityType] || <ProjectOutlined />;
                  return {
                    color: a.action === 'DELETE' ? 'red' : a.action === 'CREATE' ? 'green' : 'blue',
                    content: (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Avatar size={18} src={a.userAvatar} icon={!a.userAvatar && <UserOutlined />} style={{ flexShrink: 0 }} />
                          <Text style={{ fontSize: 12, fontWeight: 500 }}>{a.username}</Text>
                          <Text style={{ fontSize: 12 }}>{cfg.label}</Text>
                          <Space size={4}>
                            {React.cloneElement(entityIcon as React.ReactElement, { style: { fontSize: 11, color: '#8c8c8c' } })}
                            <Text style={{ fontSize: 12 }} ellipsis>{a.entityName || a.entityType}</Text>
                          </Space>
                        </div>
                        <Text type="secondary" style={{ fontSize: 11, marginLeft: 24 }}>{dayjs(a.createdAt).fromNow()}</Text>
                      </div>
                    ),
                  };
                })}
              />
            </div>
          )}
        </Card>
      </Col>
    </Row>

    {/* 延期任务 */}
    {project.overdueTasks && project.overdueTasks.length > 0 && (
      <Card title={<Space><ExclamationCircleOutlined style={{ color: '#ff4d4f' }} /><span>延期任务</span><Tag color="red">{project.overdueTasks.length}</Tag></Space>} size="small">
        <Table rowKey="id" dataSource={project.overdueTasks} columns={overdueColumns} pagination={false} size="small" rowClassName={() => 'overdue-task-row'} />
      </Card>
    )}
  </div>
));
OverviewTab.displayName = 'OverviewTab';

const overdueColumns: ColumnsType<ProjectDashboard['overdueTasks'][number]> = [
  { title: '任务名称', dataIndex: 'title', key: 'title', ellipsis: true },
  { title: '截止日期', dataIndex: 'endDate', key: 'endDate', width: 110, render: (d: string) => dayjs(d).format('YYYY-MM-DD') },
];

const getCompletionRate = (project: ProjectDashboard) =>
  project.taskCount > 0 ? Math.round((project.completedTaskCount / project.taskCount) * 100) : 0;

const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  manager: { label: '项目经理', color: '#0891b2' },
  developer: { label: '开发', color: '#52c41a' },
  tester: { label: '测试', color: '#fa8c16' },
  designer: { label: '设计', color: '#9333ea' },
  product_owner: { label: '产品', color: '#eb2f96' },
  member: { label: '成员', color: '#8c8c8c' },
};

const ProjectDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [editForm] = Form.useForm();
  const [_statsReady, setStatsReady] = useState(false);
  const [showKeyboardHints, setShowKeyboardHints] = useState(false);
  const statsTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const { isUserOnline } = useOnlineUsers();

  const activeTab = searchParams.get('tab') || 'overview';

  const handleTabChange = useCallback((key: string) => {
    setSearchParams({ tab: key }, { replace: true });
  }, [setSearchParams]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && editModalOpen) setEditModalOpen(false);
      if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft') {
        e.preventDefault();
        navigate('/projects');
      }
      const idx = Number(e.key);
      if ((e.ctrlKey || e.metaKey) && idx >= 1 && idx <= Math.min(tabKeys.length, 9)) {
        e.preventDefault();
        handleTabChange(tabKeys[idx - 1]);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [editModalOpen, navigate, handleTabChange]);

  const { data: project, isLoading, error, refetch } = useQuery({
    queryKey: ['project-dashboard', id],
    queryFn: async () => {
      const response = await api.get<ApiResponse<ProjectDashboard>>(`/api/projects/${id}/dashboard`);
      return response.data.data;
    },
    enabled: !!id,
    staleTime: 60_000,
  });

  const { data: projectActivities = [] } = useQuery({
    queryKey: ['project-activity', id],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectActivity[]>>(`/api/projects/${id}/activity`, { params: { limit: 15 } });
      return extractDataWithDefault(res, [] as ProjectActivity[]);
    },
    enabled: !!id && activeTab === 'overview',
    staleTime: 30000,
  });

  useEffect(() => {
    if (project && !isLoading) {
      statsTimerRef.current = setTimeout(() => setStatsReady(true), 100);
      return () => clearTimeout(statsTimerRef.current);
    }
    setStatsReady(false);
  }, [project, isLoading]);

  const deleteMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/api/projects/${id}`);
    },
    onSuccess: () => {
      toast.success('项目已删除');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate('/projects');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || '删除失败，请重试');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      await api.put(`/api/projects/${id}`, {
        name: values.name,
        description: values.description,
        status: values.status,
        startDate: values.startDate ? dayjs(values.startDate as string).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate as string).format('YYYY-MM-DD') : undefined,
      });
    },
    onMutate: async (values) => {
      await queryClient.cancelQueries({ queryKey: ['project-dashboard', id] });
      const previous = queryClient.getQueryData(['project-dashboard', id]);
      queryClient.setQueryData(['project-dashboard', id], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          name: values.name ?? old.name,
          description: values.description ?? old.description,
          status: values.status ?? old.status,
          startDate: values.startDate || old.startDate,
          endDate: values.endDate || old.endDate,
        };
      });
      return { previous };
    },
    onError: (err: unknown, _values, context) => {
      if (context?.previous) queryClient.setQueryData(['project-dashboard', id], context.previous);
      toast.error(getErrorMessage(err) || '更新失败，请重试');
    },
    onSettled: () => {
      setEditModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['project-dashboard', id] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  const handleOpenEdit = useCallback(() => {
    if (!project) return;
    editForm.setFieldsValue({
      name: project.name,
      description: project.description || '',
      status: project.status,
      startDate: project.startDate ? dayjs(project.startDate) : null,
      endDate: project.endDate ? dayjs(project.endDate) : null,
    });
    setEditModalOpen(true);
  }, [project, editForm]);

  const handleEditSave = useCallback(async () => {
    try {
      const values = await editForm.validateFields();
      updateMutation.mutate(values);
    } catch { /* 校验失败 */ }
  }, [editForm, updateMutation]);

  const completionRate = useMemo(() => project ? getCompletionRate(project) : 0, [project]);

  const upcomingMilestones = useMemo(() => {
    if (!project?.milestones) return [];
    return project.milestones
      .filter((m) => { if (!m.dueDate || m.status === 'completed') return false; const d = dayjs(m.dueDate).diff(dayjs(), 'day'); return d >= -7 && d <= 30; })
      .sort((a, b) => { if (!a.dueDate || !b.dueDate) return 0; return dayjs(a.dueDate).diff(dayjs(b.dueDate)); });
  }, [project]);

  const projectTimelinePercent = useMemo(() => {
    if (!project?.startDate || !project?.endDate) return null;
    const start = dayjs(project.startDate);
    const end = dayjs(project.endDate);
    const now = dayjs();
    if (now.isBefore(start)) return 0;
    if (now.isAfter(end)) return 100;
    const total = end.diff(start, 'day');
    if (total <= 0) return 100;
    return Math.round(now.diff(start, 'day') / total * 100);
  }, [project]);

  const pieOption: EChartsOption = useMemo(() => {
    if (!project?.taskStatusDistribution?.length) return {};
    return {
      animation: true, animationDuration: 800, animationEasing: 'cubicOut',
      tooltip: { trigger: 'item', formatter: '{b}: {c} 个任务 ({d}%)' },
      legend: { bottom: 0, textStyle: { fontSize: 12 } },
      series: [{
        type: 'pie', radius: ['45%', '75%'], center: ['50%', '45%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 3 },
        label: { show: true, formatter: '{b}\n{d}%', fontSize: 11 },
        emphasis: { scaleSize: 8, label: { fontSize: 14, fontWeight: 'bold' } },
        data: project.taskStatusDistribution.map((item) => ({
          name: STATUS_LABELS[item.status] || item.status,
          value: item.count,
          itemStyle: { color: STATUS_COLORS[item.status] || '#0891b2' },
        })),
      }],
    };
  }, [project]);

  const burndownOption: EChartsOption = useMemo(() => {
    if (!project?.burnDownData?.length) return {};
    const bd = project.burnDownData;
    return {
      animation: true, animationDuration: 1000,
      tooltip: {
        trigger: 'axis', backgroundColor: '#fff', borderColor: '#e8e8e8',
        textStyle: { color: '#333' },
        extraCssText: 'box-shadow: 0 2px 8px rgba(0,0,0,0.12); border-radius: 8px;',
      },
      legend: { data: ['剩余任务', '已完成'], bottom: 0 },
      grid: { left: 50, right: 20, top: 20, bottom: 40 },
      xAxis: {
        type: 'category',
        data: bd.map((d) => dayjs(d.date).format('MM-DD')),
        axisLine: { lineStyle: { color: '#e8e8e8' } },
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value', min: 0,
        axisLine: { show: false }, axisTick: { show: false },
        splitLine: { lineStyle: { color: '#f5f5f5' } },
      },
      series: [
        {
          name: '剩余任务', type: 'line', data: bd.map((d) => d.remaining),
          lineStyle: { color: '#ff4d4f', width: 2.5 },
          itemStyle: { color: '#ff4d4f' },
          symbol: 'circle', symbolSize: 5,
          areaStyle: {
            color: {
              type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(255, 77, 79, 0.2)' },
                { offset: 1, color: 'rgba(255, 77, 79, 0.01)' },
              ],
            },
          },
        },
        {
          name: '已完成', type: 'bar', data: bd.map((d) => d.done),
          itemStyle: { color: '#52c41a', borderRadius: [3, 3, 0, 0] },
          barMaxWidth: 16,
        },
      ],
    };
  }, [project]);

  // 稳定的导航回调，传递给 OverviewTab 避免内联箭头函数
  const handleNavigate = useCallback((path: string) => navigate(path), [navigate]);

  const tabItems = useMemo(() => {
    if (!id) return [];
    return [
      {
        key: 'overview',
        label: '概览',
        children: project ? (
          <OverviewTab
            project={project}
            id={id}
            completionRate={completionRate}
            upcomingMilestones={upcomingMilestones}
            projectActivities={projectActivities}
            projectTimelinePercent={projectTimelinePercent}
            pieOption={pieOption}
            burndownOption={burndownOption}
            onNavigate={handleNavigate}
            onTabChange={handleTabChange}
            isUserOnline={isUserOnline}
          />
        ) : null,
      },
      { key: 'members', label: <span><TeamOutlined /> 成员</span>, children: <Suspense fallback={<Spin />}><MemberTab projectId={id} /></Suspense> },
      { key: 'requirements', label: '需求', children: <Suspense fallback={<Spin />}><RequirementListPage projectId={id} embedded /></Suspense> },
      { key: 'tasks', label: '任务', children: <Suspense fallback={<Spin />}><SchedulingPage projectId={id} embedded /></Suspense> },
      { key: 'gantt', label: '甘特图', children: <Suspense fallback={<Spin />}><GanttView projectId={id} embedded /></Suspense> },
      { key: 'wiki', label: <span><ReadOutlined /> Wiki</span>, children: <Suspense fallback={<Spin />}><WikiPage projectId={id} embedded /></Suspense> },
      { key: 'discussions', label: <span><MessageOutlined /> 讨论</span>, children: <Suspense fallback={<Spin />}><DiscussionListPage projectId={id} embedded /></Suspense> },
      { key: 'milestones', label: <span><FlagOutlined /> 里程碑</span>, children: <Suspense fallback={<Spin />}><MilestoneTab projectId={id} /></Suspense> },
      { key: 'budget', label: <span><DollarOutlined /> 预算成本</span>, children: <Suspense fallback={<Spin />}><BudgetTab projectId={id} /></Suspense> },
      { key: 'approvals', label: <span><AuditOutlined /> 审批</span>, children: <Suspense fallback={<Spin />}><ApprovalTab projectId={id} /></Suspense> },
      { key: 'cicd', label: <span><ApiOutlined /> CI/CD</span>, children: <Suspense fallback={<Spin />}><CiCdActivity projectId={id} /></Suspense> },
      {
        key: 'reports',
        label: <span><BarChartOutlined /> 汇报</span>,
        children: (
          <div style={{ padding: '0' }}>
            <Suspense fallback={<div style={{ padding: 24, textAlign: 'center' }}><Spin /></div>}>
              <ReportListPage projectId={id} />
            </Suspense>
          </div>
        ),
      },
      {
        key: 'activity',
        label: <span><HistoryOutlined /> 操作记录</span>,
        children: <Suspense fallback={<Spin />}><ActivityLog projectId={id} limit={30} /></Suspense>,
      },
    ];
  }, [id, project, completionRate, upcomingMilestones, projectActivities, projectTimelinePercent, pieOption, burndownOption, handleNavigate, handleTabChange, isUserOnline]);

  if (isLoading) {
    return (
      <div role="progressbar" aria-label="加载项目详情">
        <div style={{ marginBottom: 16 }}><Skeleton active paragraph={false} title={{ width: 120 }} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <Skeleton.Input active size="large" style={{ width: 260 }} />
          <Skeleton.Button active size="small" />
        </div>
        <StatsSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert">
        <Result
          status="error"
          title="加载失败"
          subTitle="无法加载项目数据，请检查网络连接后重试"
          extra={[
            <Button key="retry" type="primary" icon={<ReloadOutlined />} onClick={() => refetch()} aria-label="重试加载">重试</Button>,
            <Button key="back" onClick={() => navigate('/projects')} aria-label="返回项目列表">返回项目列表</Button>,
          ]}
        />
      </div>
    );
  }

  if (!project) {
    return (
      <div role="alert">
        <Result
          status="404"
          title="项目不存在"
          subTitle="该项目可能已被删除或您没有访问权限"
          extra={<Button type="primary" onClick={() => navigate('/projects')} aria-label="返回项目列表">返回项目列表</Button>}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="project-header-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => navigate('/projects')} title="返回项目列表 (Ctrl+←)" aria-label="返回项目列表" />
          <Title level={3} style={{ margin: 0 }}>{project.name}</Title>
          <Tag color={statusTagConfig[project.status]?.color} style={{ fontSize: 13 }} aria-label={`项目状态: ${statusTagConfig[project.status]?.label}`}>
            {statusTagConfig[project.status]?.label || project.status}
          </Tag>
        </div>
        <Space>
          <Tooltip title="刷新数据"><Button icon={<ReloadOutlined />} onClick={() => refetch()} aria-label="刷新项目数据" /></Tooltip>
          <Button type="primary" icon={<EditOutlined />} onClick={handleOpenEdit} aria-label="编辑项目信息">编辑项目</Button>
          <Button danger icon={<DeleteOutlined />} onClick={() => setDeleteModalOpen(true)} loading={deleteMutation.isPending}>删除项目</Button>
        </Space>
      </div>

      <div style={{ marginBottom: 8 }}>
        <Button
          type="link"
          size="small"
          style={{ padding: 0, fontSize: 11, opacity: 0.5 }}
          onClick={() => setShowKeyboardHints(!showKeyboardHints)}
        >
          {showKeyboardHints ? '隐藏快捷键' : '快捷键提示'}
        </Button>
        {showKeyboardHints && (
          <div className="bg-subtle" style={{ marginTop: 4, padding: '6px 12px', borderRadius: 6, display: 'inline-block' }}>
            <Space size={12} wrap>
              <Text keyboard style={{ fontSize: 11 }}>Ctrl+1~9</Text><Text type="secondary" style={{ fontSize: 11 }}>切换标签页</Text>
              <Text keyboard style={{ fontSize: 11 }}>Ctrl+←</Text><Text type="secondary" style={{ fontSize: 11 }}>返回列表</Text>
              <Text keyboard style={{ fontSize: 11 }}>Ctrl+R</Text><Text type="secondary" style={{ fontSize: 11 }}>刷新数据</Text>
              <Text keyboard style={{ fontSize: 11 }}>Esc</Text><Text type="secondary" style={{ fontSize: 11 }}>关闭弹窗</Text>
            </Space>
          </div>
        )}
      </div>

      <div className="project-tabs-wrapper">
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={tabItems}
          style={{ overflow: 'visible' }}
          aria-label="项目详情标签页"
        />
      </div>

      <Modal
        title="编辑项目"
        open={editModalOpen}
        onOk={handleEditSave}
        onCancel={() => { setEditModalOpen(false); editForm.resetFields(); }}
        confirmLoading={updateMutation.isPending}
        destroyOnHidden
        okText="保存"
        cancelText="取消"
        aria-label="编辑项目对话框"
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
            <Input placeholder="请输入项目名称" autoFocus aria-label="项目名称" />
          </Form.Item>
          <Form.Item name="description" label="项目描述">
            <TextArea rows={3} placeholder="请输入项目描述" aria-label="项目描述" />
          </Form.Item>
          <Form.Item name="status" label="项目状态">
            <Select options={Object.entries(statusTagConfig).map(([value, { label }]) => ({ value, label }))} aria-label="项目状态" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="startDate" label="开始日期"><DatePicker style={{ width: '100%' }} aria-label="开始日期" /></Form.Item></Col>
            <Col span={12}><Form.Item name="endDate" label="结束日期"><DatePicker style={{ width: '100%' }} aria-label="结束日期" /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>

      <ConfirmDeleteModal
        open={deleteModalOpen}
        title="删除项目"
        description={`即将删除项目「${project?.name}」及其所有关联数据，此操作不可撤销。`}
        confirmText={project?.name || ''}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteModalOpen(false)}
        loading={deleteMutation.isPending}
      />

      <Form form={editForm} style={{ display: 'none' }} />
    </div>
  );
};

export default memo(ProjectDetailPage);
