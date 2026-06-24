import { useState, useMemo, type FC } from 'react';
import {
  Card, Select, Typography, Row, Col, Statistic, Progress, Tag,
  Avatar, Space, Empty, Spin,
} from 'antd';
import {
  UserOutlined, WarningOutlined, ThunderboltOutlined,
  ClockCircleOutlined, CheckCircleOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import LazyChart from '@/components/ui/LazyChart';

const { Title, Text } = Typography;

// ============ 类型 ============

interface MemberLoad {
  id: string;
  username: string;
  avatar: string | null;
  tasks: Array<{ id: string; title: string; status: string; estimatedHours: number | null }>;
  totalHours: number;
  taskCount: number;
}

interface ResourceData {
  members: MemberLoad[];
  threshold: number;
}

interface ProjectOption {
  id: string;
  name: string;
}

// ============ 主组件 ============

const ResourceLoadPage: FC = () => {
  const [selectedProject, setSelectedProject] = useState<string | undefined>();

  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectOption[]>>('/api/projects', { params: { pageSize: 100 } });
      return extractDataWithDefault(res, [] as ProjectOption[]);
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ['resource-load', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return null;
      const res = await api.get<ApiResponse<ResourceData>>(`/api/projects/${selectedProject}/resource-load`);
      return extractDataWithDefault(res, null as ResourceData | null);
    },
    enabled: !!selectedProject,
  });

  const threshold = data?.threshold || 40;
  const members = data?.members || [];

  // 工时柱状图配置
  const barOption = useMemo(() => ({
    tooltip: { trigger: 'axis' as const },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'category' as const,
      data: members.map((m) => m.username),
      axisLabel: { rotate: 30 },
    },
    yAxis: {
      type: 'value' as const,
      name: '预估工时 (h)',
    },
    series: [
      {
        name: '预估工时',
        type: 'bar',
        data: members.map((m) => ({
          value: m.totalHours,
          itemStyle: {
            color: m.totalHours > threshold ? '#ff4d4f' : m.totalHours > threshold * 0.8 ? '#fa8c16' : '#0891b2',
          },
        })),
        markLine: {
          silent: true,
          data: [{ yAxis: threshold, label: { formatter: '阈值: {c}h' }, lineStyle: { color: '#ff4d4f', type: 'dashed' } }],
        },
      },
    ],
  }), [members, threshold]);

  // 状态分布饼图
  const pieOption = useMemo(() => {
    const statusCount: Record<string, number> = {};
    members.forEach((m) => {
      m.tasks.forEach((t) => {
        statusCount[t.status] = (statusCount[t.status] || 0) + 1;
      });
    });
    return {
      tooltip: { trigger: 'item' as const },
      legend: { bottom: '0%' },
      series: [{
        name: '任务状态',
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        label: { show: false },
        data: Object.entries(statusCount).map(([name, value]) => ({ name, value })),
      }],
    };
  }, [members]);

  const stats = {
    totalMembers: members.length,
    overloaded: members.filter((m) => m.totalHours > threshold).length,
    totalTasks: members.reduce((sum, m) => sum + m.taskCount, 0),
    totalHours: Math.round(members.reduce((sum, m) => sum + m.totalHours, 0) * 10) / 10,
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}>
          <ThunderboltOutlined style={{ marginRight: 8, color: '#0891b2' }} />
          资源负载
        </Title>
        <Select
          showSearch
          placeholder="选择项目"
          style={{ width: 220 }}
          value={selectedProject}
          onChange={setSelectedProject}
          optionFilterProp="label"
          allowClear
          options={(projects || []).map((p: ProjectOption) => ({ value: p.id, label: p.name }))}
        />
      </div>

      {!selectedProject ? (
        <Card><Empty description="请先选择一个项目以查看资源负载" /></Card>
      ) : isLoading ? (
        <Card><Spin size="large" style={{ display: 'block', margin: '60px auto' }} /></Card>
      ) : (
        <>
          {/* 统计卡片 */}
          <Row gutter={16} style={{ marginBottom: 20 }}>
            <Col xs={12} sm={6}>
              <Card size="small"><Statistic title="团队成员" value={stats.totalMembers} prefix={<UserOutlined />} /></Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic
                  title="超载人员"
                  value={stats.overloaded}
                  styles={{ content: { color: stats.overloaded > 0 ? '#ff4d4f' : '#52c41a' } }}
                  suffix={stats.overloaded > 0 ? <WarningOutlined /> : undefined}
                />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small"><Statistic title="总任务数" value={stats.totalTasks} prefix={<CheckCircleOutlined />} /></Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small"><Statistic title="总预估工时" value={stats.totalHours} suffix="h" prefix={<ClockCircleOutlined />} /></Card>
            </Col>
          </Row>

          {/* 图表 */}
          <Row gutter={16} style={{ marginBottom: 20 }}>
            <Col xs={24} lg={16}>
              <Card title="人员工时分布">
                <LazyChart option={barOption} height={350} />
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="任务状态分布">
                <LazyChart option={pieOption} height={350} />
              </Card>
            </Col>
          </Row>

          {/* 人员详情列表 */}
          <Card title="人员负载详情">
            <div>
              {members.map((member) => {
                const loadPercent = Math.min(100, Math.round((member.totalHours / threshold) * 100));
                const isOverloaded = member.totalHours > threshold;
                const isWarning = member.totalHours > threshold * 0.8 && !isOverloaded;

                return (
                  <div key={member.id} style={{ padding: '12px 0', borderBottom: '1px solid #f0f0f0' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                      <div style={{ flexShrink: 0 }}>
                        <Avatar size={40} style={{ backgroundColor: '#0891b2' }}>
                          {member.username.charAt(0).toUpperCase()}
                        </Avatar>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500 }}>
                          <Space>
                            <Text strong>{member.username}</Text>
                            <Tag color={isOverloaded ? 'red' : isWarning ? 'orange' : 'blue'}>
                              {isOverloaded ? '超载' : isWarning ? '接近满载' : '正常'}
                            </Tag>
                          </Space>
                        </div>
                        <div style={{ color: '#8c8c8c', fontSize: 13 }}>
                          <div>
                            <div style={{ marginBottom: 4 }}>
                              <Text type="secondary">{member.taskCount} 个任务 · {member.totalHours}h 预估</Text>
                            </div>
                            <Progress
                              percent={loadPercent}
                              size="small"
                              status={isOverloaded ? 'exception' : isWarning ? 'active' : 'normal'}
                              format={() => `${member.totalHours}h / ${threshold}h`}
                              style={{ maxWidth: 300 }}
                            />
                            {member.tasks.length > 0 && (
                              <div style={{ marginTop: 8 }}>
                                {member.tasks.slice(0, 3).map((task) => (
                                  <Tag key={task.id} style={{ marginBottom: 4 }}>
                                    {task.title}
                                    {task.estimatedHours && <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>({task.estimatedHours}h)</Text>}
                                  </Tag>
                                ))}
                                {member.tasks.length > 3 && (
                                  <Text type="secondary" style={{ fontSize: 12 }}>
                                    ...还有 {member.tasks.length - 3} 个任务
                                  </Text>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {members.length === 0 && <Empty description="暂无任务分配给团队成员" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
            </div>
          </Card>
        </>
      )}
    </div>
  );
};

export default ResourceLoadPage;