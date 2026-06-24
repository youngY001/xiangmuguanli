import { useState, type FC, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Select,
  DatePicker,
  Card,
  Row,
  Col,
  Statistic,
  Table,
  Tag,
  Spin,
  Space,
  Progress,
  Button,
  Input,
  InputNumber,
  Form,
  Modal,
  Tooltip,
} from 'antd';
import {
  ClockCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  UserOutlined,
  FilterOutlined,
  DashboardOutlined,
  TeamOutlined,
  BarChartOutlined,
  PieChartOutlined,
  PlusOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { useExport } from '@/hooks/useExport';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import type { ExportField } from '@/components/composite/ExportConfigModal';

const { RangePicker } = DatePicker;

interface Project {
  id: string;
  name: string;
}

interface TimeEntryRaw {
  id: string;
  taskId: string;
  userId: string;
  date: string;
  hours: number;
  description: string | null;
  status: 'pending' | 'pending_approval' | 'approved' | 'rejected';
  user: { id: string; username: string; avatar: string | null };
  task: { id: string; title: string };
  approver: { id: string; username: string; avatar: string | null } | null;
}

interface UserGroup {
  userId: string;
  username: string;
  avatar: string | null;
  totalHours: number;
  entries: TimeEntryRaw[];
}

interface ProjectTimeStats {
  totalHours: number;
  entries: UserGroup[];
}

// 图表颜色配置
const CHART_COLORS = ['#9333ea', '#0891b2', '#52c41a', '#fa8c16', '#13c2c2', '#eb2f96', '#2f54eb', '#faad14'];

const TimeReportPage: FC = () => {
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [form] = Form.useForm();

  // 导出功能
  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '工时报表导出',
    columns: [
      { key: 'username', title: '用户', transform: (val) => String(val || '') },
      { key: 'totalHours', title: '总工时(h)', transform: (val) => String(val ?? 0) },
      { key: 'entryCount', title: '工时条数', transform: (val) => String(val ?? 0) },
      { key: 'pendingCount', title: '待审批', transform: (val) => String(val ?? 0) },
      { key: 'approvedCount', title: '已审批', transform: (val) => String(val ?? 0) },
    ],
    defaultFields: [
      { key: 'username', title: '用户', checked: true },
      { key: 'totalHours', title: '总工时(h)', checked: true },
      { key: 'entryCount', title: '工时条数', checked: true },
      { key: 'pendingCount', title: '待审批', checked: true },
      { key: 'approvedCount', title: '已审批', checked: true },
    ] as ExportField[],
  });

  // 获取项目列表
  const { data: projects = [] } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data?.data || [];
    },
  });

  // 获取工时统计
  const { data: stats, isLoading } = useQuery({
    queryKey: ['project-time-stats', selectedProjectId, dateRange],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (selectedProjectId && selectedProjectId !== 'all') {
        params.projectId = selectedProjectId;
      }
      if (dateRange?.[0]) {
        params.startDate = dateRange[0].startOf('day').toISOString();
      }
      if (dateRange?.[1]) {
        params.endDate = dateRange[1].endOf('day').toISOString();
      }
      const res = await api.get<ApiResponse<ProjectTimeStats>>(
        '/api/time-entries/stats',
        { params },
      );
      return res.data.data;
    },
  });

  // 获取按项目分组的工时统计
  const { data: _projectTimeData } = useQuery({
    queryKey: ['project-time-distribution', dateRange],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (dateRange?.[0]) {
        params.startDate = dateRange[0].startOf('day').toISOString();
      }
      if (dateRange?.[1]) {
        params.endDate = dateRange[1].endOf('day').toISOString();
      }
      const res = await api.get<ApiResponse<Array<{ projectId: string; projectName: string; totalHours: number; userCount: number }>>>(
        '/api/time-entries/project-stats',
        { params },
      );
      return res.data.data || [];
    },
  });

  // 获取项目任务列表（用于工时录入）
  const [entryProjectId, setEntryProjectId] = useState<string>('');
  const { data: entryTasks = [] } = useQuery({
    queryKey: ['time-entry-tasks', entryProjectId],
    queryFn: async () => {
      if (!entryProjectId) return [];
      const res = await api.get<ApiResponse<Array<{ id: string; title: string }>>>(
        `/api/projects/${entryProjectId}/tasks`,
        { params: { pageSize: 200 } },
      );
      return res.data?.data || [];
    },
    enabled: !!entryProjectId,
    staleTime: 60000,
  });

  // 工时录入 mutation
  const createEntryMutation = useMutation({
    mutationFn: async (values: {
      projectId: string;
      taskId: string;
      date: string;
      hours: number;
      description: string;
    }) => {
      const res = await api.post<ApiResponse<TimeEntryRaw>>('/api/time-entries', values);
      return res.data?.data;
    },
    onSuccess: () => {
      toast.success('工时录入成功');
      setEntryModalOpen(false);
      form.resetFields();
      setEntryProjectId('');
      queryClient.invalidateQueries({ queryKey: ['project-time-stats'] });
    },
    onError: () => {
      toast.error('工时录入失败');
    },
  });

  const handleEntrySubmit = useCallback(() => {
    form.validateFields().then((values) => {
      createEntryMutation.mutate({
        projectId: values.projectId,
        taskId: values.taskId,
        date: values.date.format('YYYY-MM-DD'),
        hours: values.hours,
        description: values.description || '',
      });
    });
  }, [form, createEntryMutation]);

  // 统计各状态的工时条数
  const pendingCount = stats?.entries?.reduce((sum, g) => sum + g.entries.filter((e) => e.status === 'pending' || e.status === 'pending_approval').length, 0) || 0;
  const approvedCount = stats?.entries?.reduce((sum, g) => sum + g.entries.filter((e) => e.status === 'approved').length, 0) || 0;
  const rejectedCount = stats?.entries?.reduce((sum, g) => sum + g.entries.filter((e) => e.status === 'rejected').length, 0) || 0;
  const userCount = stats?.entries?.length || 0;
  const avgHours = userCount > 0 && stats ? Math.round((stats.totalHours / userCount) * 10) / 10 : 0;
  const approvalRate = (approvedCount + rejectedCount) > 0 ? Math.round((approvedCount / (approvedCount + rejectedCount)) * 100) : 0;

  // 按用户分组的汇总表格列定义
  const columns: ColumnsType<UserGroup> = [
    {
      title: '用户',
      key: 'user',
      render: (_, record) => (
        <Space>
          <UserOutlined style={{ color: '#9333ea' }} />
          <span style={{ fontWeight: 500 }}>{record.username}</span>
        </Space>
      ),
    },
    {
      title: '总工时',
      dataIndex: 'totalHours',
      key: 'totalHours',
      sorter: (a, b) => a.totalHours - b.totalHours,
      render: (h: number) => (
        <Space>
          <ClockCircleOutlined style={{ color: '#0891b2' }} />
          <span style={{ fontWeight: 500 }}>{h}h</span>
        </Space>
      ),
    },
    {
      title: '占比',
      key: 'percent',
      render: (_, record) => {
        const percent = stats?.totalHours ? Math.round((record.totalHours / stats.totalHours) * 100) : 0;
        return <Progress percent={percent} size="small" style={{ width: 100 }} />;
      },
    },
    {
      title: '工时条数',
      key: 'count',
      sorter: (a, b) => a.entries.length - b.entries.length,
      render: (_, record) => record.entries.length,
    },
    {
      title: '待审批',
      key: 'pending',
      render: (_, record) => {
        const count = record.entries.filter((e) => e.status === 'pending' || e.status === 'pending_approval').length;
        return count > 0 ? <Tag color="warning">{count}</Tag> : <span style={{ color: '#8c8c8c' }}>0</span>;
      },
    },
    {
      title: '已审批',
      key: 'approved',
      render: (_, record) => {
        const count = record.entries.filter((e) => e.status === 'approved').length;
        return count > 0 ? <Tag color="success">{count}</Tag> : <span style={{ color: '#8c8c8c' }}>0</span>;
      },
    },
    {
      title: '已驳回',
      key: 'rejected',
      render: (_, record) => {
        const count = record.entries.filter((e) => e.status === 'rejected').length;
        return count > 0 ? <Tag color="error">{count}</Tag> : <span style={{ color: '#8c8c8c' }}>0</span>;
      },
    },
  ];

  // 饼图：用户工时分布
  const pieOption: EChartsOption = {
    title: {
      text: '用户工时分布',
      left: 'center',
      textStyle: { fontSize: 14, fontWeight: 500 },
    },
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c}h ({d}%)',
    },
    legend: {
      bottom: 0,
      type: 'scroll',
    },
    color: CHART_COLORS,
    series: [
      {
        name: '工时',
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 6,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: {
          show: true,
          formatter: '{b}\n{h|{c}h}',
          rich: {
            h: { fontSize: 14, fontWeight: 'bold' },
          },
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 16,
            fontWeight: 'bold',
          },
        },
        data: (stats?.entries || []).map((g) => ({
          name: g.username,
          value: g.totalHours,
        })),
      },
    ],
  };

  // 柱状图：用户工时对比
  const barOption: EChartsOption = {
    title: {
      text: '用户工时对比',
      left: 'center',
      textStyle: { fontSize: 14, fontWeight: 500 },
    },
    tooltip: {
      trigger: 'axis',
      formatter: '{b}: {c}h',
    },
    color: ['#9333ea'],
    xAxis: {
      type: 'category',
      data: (stats?.entries || []).map((g) => g.username),
      axisLabel: { rotate: 30 },
    },
    yAxis: {
      type: 'value',
      name: '工时(h)',
    },
    series: [
      {
        name: '总工时',
        type: 'bar',
        data: (stats?.entries || []).map((g) => g.totalHours),
        itemStyle: {
          borderRadius: [6, 6, 0, 0],
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: '#9333ea' },
              { offset: 1, color: '#b37feb' },
            ],
          },
        },
        label: {
          show: true,
          position: 'top',
          formatter: '{c}h',
        },
      },
    ],
    grid: {
      bottom: 80,
      top: 50,
    },
  };

  return (
    <div style={{ padding: '0 4px' }}>
      {/* 页面标题和统计 */}
      <div style={{
        marginBottom: 24,
        padding: '20px 24px',
        background: 'linear-gradient(135deg, #9333ea 0%, #9254de 100%)',
        borderRadius: 12,
        color: '#fff',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <DashboardOutlined style={{ fontSize: 28 }} />
            <div>
              <h2 style={{ margin: 0, color: '#fff', fontSize: 22 }}>工时报表</h2>
              <p style={{ margin: 0, color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>查看和分析项目工时数据</p>
            </div>
          </div>
          <Space>
            <Button
              type="primary"
              ghost
              icon={<PlusOutlined />}
              onClick={() => setEntryModalOpen(true)}
              style={{ borderColor: 'rgba(255,255,255,0.5)', color: '#fff' }}
            >
              录入工时
            </Button>
            <Tooltip title="导出数据">
              <Button
                ghost
                icon={<DownloadOutlined />}
                onClick={triggerExport}
                style={{ borderColor: 'rgba(255,255,255,0.5)', color: '#fff' }}
              />
            </Tooltip>
          </Space>
        </div>
        {stats && (
          <Row gutter={24}>
            <Col span={6}>
              <Statistic
                title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>总工时</span>}
                value={stats.totalHours}
                suffix="h"
                styles={{ content: { color: '#fff', fontSize: 28 } }}
                prefix={<ClockCircleOutlined />}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>参与人数</span>}
                value={userCount}
                styles={{ content: { color: '#fff', fontSize: 28 } }}
                prefix={<TeamOutlined />}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>人均工时</span>}
                value={avgHours}
                suffix="h"
                styles={{ content: { color: '#fff', fontSize: 28 } }}
                prefix={<UserOutlined />}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>审批通过率</span>}
                value={approvalRate}
                suffix="%"
                styles={{ content: { color: '#b7eb8f', fontSize: 28 } }}
                prefix={<CheckCircleOutlined />}
              />
            </Col>
          </Row>
        )}
      </div>

      {/* 筛选区域 */}
      <Card style={{ marginBottom: 24, borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
        <Space size="middle" wrap>
          <Space>
            <FilterOutlined style={{ color: '#8c8c8c' }} />
            <span style={{ color: '#8c8c8c' }}>项目：</span>
            <Select
              placeholder="请选择项目"
              style={{ width: 260 }}
              value={selectedProjectId}
              onChange={(val) => setSelectedProjectId(val || 'all')}
              options={[
                { label: '全部项目', value: 'all' },
                ...projects.map((p) => ({ label: p.name, value: p.id })),
              ]}
            />
          </Space>
          <Space>
            <span style={{ color: '#8c8c8c' }}>日期范围：</span>
            <RangePicker
              value={dateRange}
              onChange={(dates) => {
                setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null);
              }}
              allowClear
            />
          </Space>
        </Space>
      </Card>

      {isLoading ? (
        <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
          <div style={{ textAlign: 'center', padding: 80 }}>
            <Spin size="large" />
          </div>
        </Card>
      ) : (
        <>
          {/* 统计卡片 */}
          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            <Col xs={24} sm={12} md={6}>
              <Card
                size="small"
                style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
              >
                <Statistic
                  title="总工时"
                  value={stats?.totalHours || 0}
                  suffix="h"
                  prefix={<ClockCircleOutlined style={{ color: '#9333ea' }} />}
                  styles={{ content: { color: '#9333ea' } }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card
                size="small"
                style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
              >
                <Statistic
                  title="人均工时"
                  value={avgHours}
                  suffix="h"
                  prefix={<UserOutlined style={{ color: '#0891b2' }} />}
                  styles={{ content: { color: '#0891b2' } }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card
                size="small"
                style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
              >
                <Statistic
                  title="已审批"
                  value={approvedCount}
                  suffix="条"
                  prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                  styles={{ content: { color: '#52c41a' } }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card
                size="small"
                style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
              >
                <Statistic
                  title="待审批"
                  value={pendingCount}
                  suffix="条"
                  prefix={<ExclamationCircleOutlined style={{ color: '#faad14' }} />}
                  styles={{ content: { color: '#faad14' } }}
                />
              </Card>
            </Col>
          </Row>

          {/* 图表区域 */}
          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            <Col xs={24} lg={12}>
              <Card
                size="small"
                style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
                title={
                  <Space>
                    <PieChartOutlined style={{ color: '#9333ea' }} />
                    <span>用户工时分布</span>
                  </Space>
                }
              >
                <LazyChart option={pieOption} style={{ height: 350 }} />
              </Card>
            </Col>
            <Col xs={24} lg={12}>
              <Card
                size="small"
                style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
                title={
                  <Space>
                    <BarChartOutlined style={{ color: '#9333ea' }} />
                    <span>用户工时对比</span>
                  </Space>
                }
              >
                <LazyChart option={barOption} style={{ height: 350 }} />
              </Card>
            </Col>
          </Row>

          {/* 按用户分组的工时汇总表格 */}
          <Card
            title={
              <Space>
                <TeamOutlined style={{ color: '#9333ea' }} />
                <span>工时明细</span>
              </Space>
            }
            size="small"
            style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
          >
            <Table
              rowKey="userId"
              dataSource={stats?.entries || []}
              columns={columns}
              size="small"
              pagination={false}
              locale={{ emptyText: '暂无工时数据' }}
            />
          </Card>
        </>
      )}

      {/* 工时录入弹窗 */}
      <Modal
        title={
          <Space>
            <ClockCircleOutlined style={{ color: '#9333ea' }} />
            <span>录入工时</span>
          </Space>
        }
        open={entryModalOpen}
        onCancel={() => { setEntryModalOpen(false); form.resetFields(); setEntryProjectId(''); }}
        onOk={handleEntrySubmit}
        okText="提交"
        cancelText="取消"
        confirmLoading={createEntryMutation.isPending}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          style={{ marginTop: 16 }}
        >
          <Form.Item name="projectId" label="项目" rules={[{ required: true, message: '请选择项目' }]}>
            <Select
              placeholder="选择项目"
              onChange={(val) => {
                setEntryProjectId(val);
                form.setFieldValue('taskId', undefined);
              }}
              options={projects.map((p) => ({ label: p.name, value: p.id }))}
              showSearch
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
            />
          </Form.Item>
          <Form.Item name="taskId" label="关联任务" rules={[{ required: true, message: '请选择任务' }]}>
            <Select
              placeholder="选择任务"
              options={entryTasks.map((t) => ({ label: t.title, value: t.id }))}
              disabled={!entryProjectId}
              showSearch
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
            />
          </Form.Item>
          <Form.Item name="date" label="日期" rules={[{ required: true, message: '请选择日期' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="hours" label="时长（小时）" rules={[{ required: true, message: '请输入时长' }]}>
            <InputNumber min={0.5} max={24} step={0.5} precision={1} style={{ width: '100%' }} placeholder="输入工时" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} placeholder="工时描述..." maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>

      {/* 导出弹窗 */}
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)(
          (stats?.entries || []).map((e) => ({
            id: e.userId,
            username: e.username,
            totalHours: e.totalHours,
            entryCount: e.entries.length,
            pendingCount: e.entries.filter((en) => en.status === 'pending' || en.status === 'pending_approval').length,
            approvedCount: e.entries.filter((en) => en.status === 'approved').length,
          })) as unknown as Record<string, unknown>[],
          [],
        )}
        totalCount={stats?.entries?.length || 0}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default TimeReportPage;
