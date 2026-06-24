import { useState, useMemo, useDeferredValue, memo, useCallback, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Row,
  Col,
  Card,
  Statistic,
  Progress,
  Tag,
  Avatar,
  Input,
  Select,
  Space,
  Typography,
  Tooltip,
  Empty,
  Spin,
  Dropdown,
  Button,
} from 'antd';
import type { MenuProps } from 'antd';
import {
  ExclamationCircleOutlined,
  ThunderboltOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  FieldTimeOutlined,
  UserOutlined,
  SearchOutlined,
  MoreOutlined,
  BarChartOutlined,
  TeamOutlined,
  UnorderedListOutlined,
  FilterOutlined,
  SortAscendingOutlined,
  ProjectOutlined,
  FileProtectOutlined,
} from '@ant-design/icons';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import dayjs from 'dayjs';
import SpotlightCard from '@/components/ui/SpotlightCard';
import type { PortfolioProject } from '@/services/dashboard';

const { Text } = Typography;

// ============ 常量 ============

const HEALTH_CONFIG: Record<
  PortfolioProject['health'],
  { label: string; color: string; bgColor: string }
> = {
  on_track: { label: '正常', color: '#52c41a', bgColor: 'var(--color-bg-green)' },
  at_risk: { label: '有风险', color: '#faad14', bgColor: '#fffbe6' },
  delayed: { label: '已延期', color: '#ff4d4f', bgColor: '#fff2f0' },
};

const HEALTH_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'on_track', label: '正常' },
  { value: 'at_risk', label: '有风险' },
  { value: 'delayed', label: '已延期' },
];

const SORT_OPTIONS = [
  { value: 'name', label: '按名称' },
  { value: 'progress_desc', label: '进度高→低' },
  { value: 'progress_asc', label: '进度低→高' },
  { value: 'tasks_desc', label: '任务多→少' },
  { value: 'health', label: '按健康度' },
];

const HEALTH_SORT_ORDER: Record<string, number> = {
  delayed: 0,
  at_risk: 1,
  on_track: 2,
};

// ============ Props ============

interface PortfolioViewProps {
  data?: PortfolioProject[];
  isLoading?: boolean;
}

// ============ 组件 ============

const PortfolioView: FC<PortfolioViewProps> = ({ data, isLoading }) => {
  const navigate = useNavigate();
  const [rawSearchText, setSearchText] = useState('');
  const searchText = useDeferredValue(rawSearchText);
  const [healthFilter, setHealthFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('health');

  // 筛选 + 排序后的项目列表
  const filteredProjects = useMemo(() => {
    if (!data) return [];
    const filtered = data.filter((p) => {
      const matchSearch =
        !searchText || p.name.toLowerCase().includes(searchText.toLowerCase());
      const matchHealth = !healthFilter || p.health === healthFilter;
      return matchSearch && matchHealth;
    });

    // 排序
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name, 'zh');
        case 'progress_desc': {
          const pa = a.totalTasks > 0 ? a.completedTasks / a.totalTasks : 0;
          const pb = b.totalTasks > 0 ? b.completedTasks / b.totalTasks : 0;
          return pb - pa;
        }
        case 'progress_asc': {
          const pa = a.totalTasks > 0 ? a.completedTasks / a.totalTasks : 0;
          const pb = b.totalTasks > 0 ? b.completedTasks / b.totalTasks : 0;
          return pa - pb;
        }
        case 'tasks_desc':
          return b.totalTasks - a.totalTasks;
        case 'health':
          return (HEALTH_SORT_ORDER[b.health] ?? 0) - (HEALTH_SORT_ORDER[a.health] ?? 0);
        default:
          return 0;
      }
    });
  }, [data, searchText, healthFilter, sortBy]);

  // 统计概览数据
  const overview = useMemo(() => {
    if (!data) return { projectCount: 0, totalTasks: 0, completedTasks: 0, delayedTasks: 0, activeSprints: 0 };
    return {
      projectCount: data.length,
      totalTasks: data.reduce((sum, p) => sum + p.totalTasks, 0),
      completedTasks: data.reduce((sum, p) => sum + p.completedTasks, 0),
      delayedTasks: data.reduce((sum, p) => sum + p.delayedTasks, 0),
      activeSprints: data.reduce((sum, p) => sum + p.activeSprints.length, 0),
    };
  }, [data]);

  // 柱状图：项目任务完成率对比
  const barOption: EChartsOption = useMemo(() => {
    if (!filteredProjects.length) return {};
    const names = filteredProjects.map((p) => p.name.length > 8 ? p.name.substring(0, 8) + '...' : p.name);
    return {
      animation: true,
animationDuration: 1000,
animationEasing: 'cubicOut',
tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          backgroundColor: '#fff',
          borderColor: '#e8e8e8',
          textStyle: { color: '#333' },
          extraCssText: 'box-shadow: 0 2px 8px rgba(0,0,0,0.12); border-radius: 8px;',
          formatter: (params: unknown) => {
          const p = params as Array<{
            name: string;
            seriesName: string;
            value: number;
            color: string;
          }>;
          let result = '';
          for (const item of p) {
            result += `${item.seriesName}: ${item.value}${item.seriesName === '完成率' ? '%' : ' 个'}<br/>`;
          }
          return result;
        },
      },
      legend: { bottom: 0 },
      grid: { left: 50, right: 20, top: 10, bottom: 55 },
      xAxis: {
        type: 'category',
        data: names,
        axisLabel: { fontSize: 11, rotate: names.length > 5 ? 30 : 0 },
      },
      yAxis: [
        {
          type: 'value',
          name: '任务数',
          minInterval: 1,
        },
        {
          type: 'value',
          name: '完成率 (%)',
          max: 100,
          min: 0,
        },
      ],
      series: [
        {
          name: '总任务',
          type: 'bar',
          data: filteredProjects.map((p) => p.totalTasks),
          itemStyle: { color: '#91caff', borderRadius: [4, 4, 0, 0] },
          barGap: '20%',
        },
        {
          name: '已完成',
          type: 'bar',
          data: filteredProjects.map((p) => p.completedTasks),
          itemStyle: { color: '#52c41a', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: '完成率',
          type: 'line',
          yAxisIndex: 1,
          data: filteredProjects.map((p) =>
            p.totalTasks > 0 ? Math.round((p.completedTasks / p.totalTasks) * 100) : 0,
          ),
          lineStyle: { color: '#ff7a45', width: 2 },
          itemStyle: { color: '#ff7a45' },
          symbol: 'circle',
          symbolSize: 6,
        },
      ],
    };
  }, [filteredProjects]);

  // 加载状态
  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 100 }}>
        <Spin size="large" />
      </div>
    );
  }

  // 空数据状态
  if (!data) {
    return <Empty description="无法加载组合视图数据" />;
  }

  return (
    <div>
      {/* 统计概览行 */}
      <Row gutter={[14, 14]} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={6}>
          <Card className="portfolio-stat-card">
            <Statistic
              title="活跃项目"
              value={overview.projectCount}
              prefix={<ProjectOutlined />}
              styles={{ content: { color: '#0891b2', fontWeight: 700 } }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="portfolio-stat-card">
            <Statistic
              title="总任务"
              value={overview.totalTasks}
              prefix={<FileTextOutlined />}
              suffix={
                overview.totalTasks > 0
                  ? (
                    <Text type="secondary" style={{ fontSize: 13 }}>
                      / 完成 {overview.completedTasks}
                    </Text>
                  )
                  : undefined
              }
              styles={{ content: { color: '#0891b2', fontWeight: 700 } }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="portfolio-stat-card">
            <Statistic
              title="延期任务"
              value={overview.delayedTasks}
              prefix={<ExclamationCircleOutlined />}
              styles={{
                content: {
                  color: overview.delayedTasks > 0 ? '#cf1322' : '#3f8600',
                  fontWeight: 700,
                },
              }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card className="portfolio-stat-card">
            <Statistic
              title="进行中 Sprint"
              value={overview.activeSprints}
              prefix={<ThunderboltOutlined />}
              styles={{ content: { color: '#9333ea', fontWeight: 700 } }}
            />
          </Card>
        </Col>
      </Row>

      {/* 筛选器 */}
      <div className="portfolio-toolbar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Space>
          <FileProtectOutlined style={{ color: '#0891b2' }} />
          <Text strong style={{ fontSize: 15 }}>
            项目组合
          </Text>
          <Tag color="blue">{filteredProjects.length} 个项目</Tag>
          {healthFilter && (
            <Tag closable onClose={() => setHealthFilter('')} color="processing">
              {HEALTH_OPTIONS.find(o => o.value === healthFilter)?.label}
            </Tag>
          )}
        </Space>
        <Space>
          <Input
            placeholder="搜索项目名称"
            prefix={<SearchOutlined />}
            allowClear
            value={rawSearchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 200 }}
            suffix={rawSearchText !== searchText ? <Spin size="small" /> : undefined}
          />
          <Select
            value={healthFilter}
            onChange={setHealthFilter}
            options={HEALTH_OPTIONS}
            style={{ width: 110 }}
            placeholder="健康度"
            prefix={<FilterOutlined />}
          />
          <Select
            value={sortBy}
            onChange={setSortBy}
            options={SORT_OPTIONS}
            style={{ width: 120 }}
            placeholder="排序方式"
            prefix={<SortAscendingOutlined />}
          />
        </Space>
      </div>

      {/* 项目卡片网格 */}
      {filteredProjects.length === 0 ? (
        <Empty description="没有匹配的项目" />
      ) : (
        <>
          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            {filteredProjects.map((project, index) => (
              <Col key={project.id} xs={24} sm={12} lg={8}>
                <div style={{ animation: `portfolioCardIn 0.35s ${index * 0.05}s ease-out both` }}>
                <PortfolioCard
                  project={project}
                  onClick={() => navigate(`/projects/${project.id}`)}
                />
                </div>
              </Col>
            ))}
          </Row>

          {/* 汇总柱状图 */}
          {filteredProjects.length > 1 && (
            <Card title={<div className="dashboard-section-title"><BarChartOutlined /> 项目任务完成率对比</div>} className="portfolio-chart-card" style={{ marginBottom: 24 }}>
              <LazyChart
                option={barOption}
                style={{ height: 350 }}
                notMerge
                lazyUpdate
              />
            </Card>
          )}
        </>
      )}
    </div>
  );
};

// ============ 项目卡片子组件 ============

interface PortfolioCardProps {
  project: PortfolioProject;
  onClick: () => void;
}

const PortfolioCard: FC<PortfolioCardProps> = memo(({ project, onClick }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const healthCfg = HEALTH_CONFIG[project.health];
  const taskProgress =
    project.totalTasks > 0
      ? Math.round((project.completedTasks / project.totalTasks) * 100)
      : 0;

  // 悬停时预取项目数据
  const handleMouseEnter = useCallback(() => {
    queryClient.prefetchQuery({
      queryKey: ['project-detail', project.id],
      queryFn: async () => {
        const res = await fetch(`/api/projects/${project.id}`);
        return res.json();
      },
      staleTime: 60000,
    });
  }, [queryClient, project.id]);

  const actionMenuItems: MenuProps['items'] = [
    {
      key: 'tasks',
      icon: <UnorderedListOutlined />,
      label: '查看任务',
      onClick: (e) => {
        e.domEvent.stopPropagation();
        navigate(`/projects/${project.id}?tab=tasks`);
      },
    },
    {
      key: 'gantt',
      icon: <BarChartOutlined />,
      label: '查看甘特图',
      onClick: (e) => {
        e.domEvent.stopPropagation();
        navigate(`/projects/${project.id}?tab=gantt`);
      },
    },
    {
      key: 'members',
      icon: <TeamOutlined />,
      label: '查看成员',
      onClick: (e) => {
        e.domEvent.stopPropagation();
        navigate(`/projects/${project.id}?tab=members`);
      },
    },
    { type: 'divider' },
    {
      key: 'detail',
      icon: <BarChartOutlined />,
      label: '项目详情',
      onClick: (e) => {
        e.domEvent.stopPropagation();
        onClick();
      },
    },
  ];

  return (
    <SpotlightCard
      onClick={onClick}
      className="portfolio-card"
      spotlightColor="rgba(22, 119, 255, 0.12)"
      spotlightRadius={350}
      borderGlow
      style={{ height: '100%', borderRadius: 'var(--radius-xl)' }}
    >
    <div
      onMouseEnter={handleMouseEnter}
      style={{ height: '100%', padding: '18px 20px', background: 'var(--color-bg-container)', borderRadius: 'var(--radius-xl)' }}
    >
      {/* 头部：项目名称 + 健康度 + 操作菜单 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 12,
        }}
      >
        <Text strong style={{ fontSize: 16, flex: 1, marginRight: 8 }}>
          {project.name}
        </Text>
        <Space size={4}>
          <Tag
            className="portfolio-health-tag"
            style={{
              color: healthCfg.color,
              background: healthCfg.bgColor,
              border: `1px solid ${healthCfg.color}`,
              flexShrink: 0,
            }}
          >
            {healthCfg.label}
          </Tag>
          <Dropdown menu={{ items: actionMenuItems }} trigger={['click']} placement="bottomRight">
            <Button
              type="text"
              size="small"
              icon={<MoreOutlined />}
              onClick={(e) => e.stopPropagation()}
              style={{ flexShrink: 0 }}
            />
          </Dropdown>
        </Space>
      </div>

      {/* 任务进度条 */}
      <div className="portfolio-progress" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text type="secondary" style={{ fontSize: 13 }}>
            任务进度
          </Text>
          <Text style={{ fontSize: 13 }}>
            {project.completedTasks}/{project.totalTasks} ({taskProgress}%)
          </Text>
        </div>
        <Progress
          percent={taskProgress}
          size="small"
          strokeColor={
            taskProgress === 100
              ? { '0%': '#52c41a', '100%': '#95de64' }
              : taskProgress >= 50
                ? { '0%': '#0891b2', '100%': '#69b1ff' }
                : { '0%': '#faad14', '100%': '#ffd666' }
          }
          showInfo={false}
        />
      </div>

      {/* 指标行 */}
      <Row gutter={[12, 8]} style={{ marginBottom: 12 }}>
        <Col span={12}>
          <Space size={4}>
            <FileTextOutlined style={{ color: '#0891b2', fontSize: 13 }} />
            <Text type="secondary" style={{ fontSize: 13 }}>
              需求: {project.totalRequirements > 0 ? `${project.requirementsProgress}%` : '-'}
            </Text>
          </Space>
        </Col>
        <Col span={12}>
          <Space size={4}>
            <ExclamationCircleOutlined
              style={{
                color: project.delayedTasks > 0 ? '#ff4d4f' : '#8c8c8c',
                fontSize: 13,
              }}
            />
            <Text
              style={{
                fontSize: 13,
                color: project.delayedTasks > 0 ? '#ff4d4f' : undefined,
                fontWeight: project.delayedTasks > 0 ? 500 : undefined,
              }}
            >
              延期: {project.delayedTasks}
            </Text>
          </Space>
        </Col>
        <Col span={12}>
          <Space size={4}>
            <FieldTimeOutlined style={{ color: '#9333ea', fontSize: 13 }} />
            <Text type="secondary" style={{ fontSize: 13 }}>
              工时: {project.totalHours.toFixed(1)}h
            </Text>
          </Space>
        </Col>
        <Col span={12}>
          <Space size={4}>
            <UserOutlined style={{ color: '#8c8c8c', fontSize: 13 }} />
            <Text type="secondary" style={{ fontSize: 13 }}>
              {project.memberCount} 人
            </Text>
          </Space>
        </Col>
      </Row>

      {/* 活跃 Sprint */}
      {project.activeSprints.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          {project.activeSprints.map((sprint) => (
            <div
              key={sprint.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 4,
              }}
            >
              <ThunderboltOutlined style={{ color: '#9333ea', fontSize: 12 }} />
              <Text style={{ fontSize: 13, flex: 1 }} ellipsis>
                {sprint.name}
              </Text>
              <Text style={{ fontSize: 12, color: '#9333ea', flexShrink: 0 }}>
                {sprint.progress}%
              </Text>
            </div>
          ))}
        </div>
      )}

      {/* 即将到来的里程碑 */}
      {project.upcomingMilestone && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <ClockCircleOutlined style={{ color: '#0891b2', fontSize: 12 }} />
          <Text style={{ fontSize: 13 }} ellipsis>
            {project.upcomingMilestone.name}
          </Text>
          <Text type="secondary" style={{ fontSize: 12, flexShrink: 0 }}>
            {dayjs(project.upcomingMilestone.dueDate).format('MM-DD')}
          </Text>
        </div>
      )}

      {/* 分隔线 */}
      <div className="portfolio-divider" />

      {/* 成员头像组 */}
      <div className="portfolio-members" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Avatar.Group
          max={{
            count: 5,
            style: { color: '#f56a00', backgroundColor: '#fde3cf' }
          }}
          size="small"
        >
          {project.members.map((m) => (
            <Tooltip key={m.id} title={`${m.username} (${m.role})`}>
              <Avatar
                src={m.avatar}
                style={{ backgroundColor: '#0891b2' }}
                icon={!m.avatar ? <UserOutlined /> : undefined}
              >
                {!m.avatar ? m.username.charAt(0).toUpperCase() : undefined}
              </Avatar>
            </Tooltip>
          ))}
        </Avatar.Group>
        <Tag color="blue" style={{ margin: 0 }}>
          {project.status === 'active' ? '活跃' : project.status}
        </Tag>
      </div>
    </div>
    </SpotlightCard>
  );
});

PortfolioCard.displayName = 'PortfolioCard';

export default PortfolioView;