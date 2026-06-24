import { useState, useMemo, useCallback, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Row, Col, Select, Button, Space, Tag, Table, Typography, Empty,
  Input, Popconfirm, message, Divider, Tooltip, Spin,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, DeleteOutlined, SaveOutlined, PlayCircleOutlined,
  BarChartOutlined, LineChartOutlined, PieChartOutlined,
  TableOutlined, AppstoreOutlined, FilterOutlined,
} from '@ant-design/icons';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { useChartTheme } from '@/hooks/useChartTheme';
import type { CustomReportConfig } from '@/services/reports';
import { reportService } from '@/services/reports';

const { Title, Text } = Typography;

// ============ 数据源字段定义 ============

interface FieldDef {
  key: string;
  label: string;
  type: 'dimension' | 'metric';
}

const DATA_SOURCE_FIELDS: Record<string, { label: string; fields: FieldDef[] }> = {
  task: {
    label: '任务数据',
    fields: [
      { key: 'status', label: '状态', type: 'dimension' },
      { key: 'priority', label: '优先级', type: 'dimension' },
      { key: 'assignee', label: '处理人', type: 'dimension' },
      { key: 'createdAt', label: '创建日期', type: 'dimension' },
      { key: 'count', label: '计数', type: 'metric' },
      { key: 'sum_estimatedHours', label: '预估工时合计', type: 'metric' },
      { key: 'sum_actualHours', label: '实际工时合计', type: 'metric' },
      { key: 'sum_storyPoints', label: '故事点合计', type: 'metric' },
      { key: 'avg_estimatedHours', label: '平均预估工时', type: 'metric' },
      { key: 'avg_actualHours', label: '平均实际工时', type: 'metric' },
    ],
  },
  requirement: {
    label: '需求数据',
    fields: [
      { key: 'status', label: '状态', type: 'dimension' },
      { key: 'priority', label: '优先级', type: 'dimension' },
      { key: 'count', label: '计数', type: 'metric' },
      { key: 'sum_storyPoints', label: '故事点合计', type: 'metric' },
      { key: 'avg_storyPoints', label: '平均故事点', type: 'metric' },
    ],
  },
  defect: {
    label: '缺陷数据',
    fields: [
      { key: 'severity', label: '严重级别', type: 'dimension' },
      { key: 'status', label: '状态', type: 'dimension' },
      { key: 'assignee', label: '处理人', type: 'dimension' },
      { key: 'count', label: '计数', type: 'metric' },
    ],
  },
  timeEntry: {
    label: '工时数据',
    fields: [
      { key: 'user', label: '人员', type: 'dimension' },
      { key: 'date', label: '日期', type: 'dimension' },
      { key: 'status', label: '状态', type: 'dimension' },
      { key: 'count', label: '计数', type: 'metric' },
      { key: 'sum_hours', label: '工时合计', type: 'metric' },
    ],
  },
};

const FILTER_OPERATORS = [
  { value: 'eq', label: '等于' },
  { value: 'neq', label: '不等于' },
  { value: 'contains', label: '包含' },
];

const CHART_TYPE_OPTIONS = [
  { value: 'bar', label: '柱状图', icon: <BarChartOutlined /> },
  { value: 'line', label: '折线图', icon: <LineChartOutlined /> },
  { value: 'pie', label: '饼图', icon: <PieChartOutlined /> },
  { value: 'table', label: '表格', icon: <TableOutlined /> },
];

interface CustomReportBuilderProps {
  projectId?: string;
}

interface SavedReport {
  id: string;
  title: string;
  config: CustomReportConfig;
  createdAt: string;
}

const CustomReportBuilder: FC<CustomReportBuilderProps> = ({ projectId: projectIdProp }) => {
  const { chartTheme } = useChartTheme();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const projectId = projectIdProp || searchParams.get('projectId') || '';

  // 项目列表
  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Array<{ id: string; name: string }>>>('/api/projects', { params: { pageSize: 100 } });
      return (res.data.data || []) as Array<{ id: string; name: string }>;
    },
  });

  const [selectedProjectId, setSelectedProjectId] = useState(projectId);
  const effectiveProjectId = selectedProjectId || projectId;

  // 报表配置状态
  const [reportTitle, setReportTitle] = useState('');
  const [config, setConfig] = useState<CustomReportConfig>({
    dataSource: 'task',
    dimensions: [],
    metrics: [],
    filters: [],
    chartType: 'bar',
  });

  // 执行结果
  const [resultData, setResultData] = useState<{ rows: Record<string, unknown>[]; total: number } | null>(null);

  // 已保存的自定义报表列表
  const { data: savedReportsData, isLoading: savedLoading } = useQuery({
    queryKey: ['custom-reports', effectiveProjectId],
    queryFn: async () => {
      if (!effectiveProjectId) return [];
      const res = await reportService.listCustomReports(effectiveProjectId);
      return (res.data.data || []) as SavedReport[];
    },
    enabled: !!effectiveProjectId,
  });

  const savedReports = savedReportsData || [];

  // 保存报表
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!reportTitle.trim()) {
        throw new Error('请输入报表标题');
      }
      return reportService.createCustomReport(effectiveProjectId, {
        title: reportTitle.trim(),
        config,
      });
    },
    onSuccess: () => {
      message.success('报表保存成功');
      queryClient.invalidateQueries({ queryKey: ['custom-reports', effectiveProjectId] });
    },
    onError: (err: Error) => {
      message.error(err.message || '保存失败');
    },
  });

  // 删除报表
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return reportService.deleteCustomReport(id);
    },
    onSuccess: () => {
      message.success('删除成功');
      queryClient.invalidateQueries({ queryKey: ['custom-reports', effectiveProjectId] });
    },
  });

  // 执行报表查询
  const executeMutation = useMutation({
    mutationFn: async (reportId?: string) => {
      if (reportId) {
        return reportService.executeCustomReport(reportId);
      }
      // 临时执行：先保存再执行
      if (!reportTitle.trim()) {
        throw new Error('请输入报表标题后再执行');
      }
      const saveRes = await reportService.createCustomReport(projectId, {
        title: reportTitle.trim(),
        config,
      });
      const id = (saveRes.data.data as any)?.id;
      if (!id) throw new Error('保存报表失败');
      queryClient.invalidateQueries({ queryKey: ['custom-reports', effectiveProjectId] });
      return reportService.executeCustomReport(id);
    },
    onSuccess: (res) => {
      const data = res.data.data;
      setResultData(data);
      message.success('查询执行成功');
    },
    onError: (err: Error) => {
      message.error(err.message || '执行失败');
    },
  });

  // 加载已保存报表配置
  const loadReport = useCallback(async (id: string) => {
    try {
      const res = await reportService.getCustomReport(id);
      const report = res.data.data as any;
      if (report) {
        setReportTitle(report.title);
        setConfig(report.config || {
          dataSource: 'task',
          dimensions: [],
          metrics: [],
          filters: [],
          chartType: 'bar',
        });
        // 同时执行查询
        executeMutation.mutate(id);
      }
    } catch {
      message.error('加载报表失败');
    }
  }, [executeMutation]);

  // 当前数据源的字段
  const currentFields = DATA_SOURCE_FIELDS[config.dataSource]?.fields || [];
  const dimensionFields = currentFields.filter((f) => f.type === 'dimension');
  const metricFields = currentFields.filter((f) => f.type === 'metric');

  // 维度/指标切换
  const toggleDimension = (key: string) => {
    setConfig((prev) => ({
      ...prev,
      dimensions: prev.dimensions.includes(key)
        ? prev.dimensions.filter((d) => d !== key)
        : [...prev.dimensions, key],
    }));
  };

  const toggleMetric = (key: string) => {
    setConfig((prev) => ({
      ...prev,
      metrics: prev.metrics.includes(key)
        ? prev.metrics.filter((m) => m !== key)
        : [...prev.metrics, key],
    }));
  };

  // 筛选条件管理
  const addFilter = () => {
    setConfig((prev) => ({
      ...prev,
      filters: [...prev.filters, { field: '', operator: 'eq', value: '' }],
    }));
  };

  const updateFilter = (index: number, key: string, value: string) => {
    setConfig((prev) => {
      const filters = [...prev.filters];
      filters[index] = { ...filters[index], [key]: value };
      return { ...prev, filters };
    });
  };

  const removeFilter = (index: number) => {
    setConfig((prev) => ({
      ...prev,
      filters: prev.filters.filter((_, i) => i !== index),
    }));
  };

  // 图表配置
  const chartOption: EChartsOption = useMemo(() => {
    if (!resultData?.rows?.length || config.chartType === 'table') return {};

    const rows = resultData.rows;
    const _dimLabels = config.dimensions.map((d) =>
      currentFields.find((f) => f.key === d)?.label || d
    );
    const metricLabels = config.metrics.map((m) =>
      currentFields.find((f) => f.key === m)?.label || m
    );

    const categories = rows.map((r) =>
      config.dimensions.map((d) => String(r[d] ?? '未指定')).join(' | ')
    );

    if (config.chartType === 'pie') {
      const metricKey = config.metrics[0] || 'count';
      return {
        ...(chartTheme || {}),
        tooltip: { trigger: 'item' },
        series: [{
          type: 'pie',
          radius: ['35%', '65%'],
          center: ['50%', '55%'],
          data: rows.map((r) => ({
            name: config.dimensions.map((d) => String(r[d] ?? '未指定')).join(' | '),
            value: Number(r[metricKey]) || 0,
          })),
          itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
          label: { show: true, formatter: '{b}\n{d}%' },
        }],
      };
    }

    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' },
      legend: { data: metricLabels },
      grid: { left: 60, right: 20, top: 40, bottom: 30 },
      xAxis: {
        type: 'category',
        data: categories,
        axisLabel: { fontSize: 11, rotate: categories.length > 8 ? 30 : 0 },
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: config.metrics.map((m) => ({
        name: currentFields.find((f) => f.key === m)?.label || m,
        type: config.chartType === 'line' ? 'line' : 'bar',
        data: rows.map((r) => Number(r[m]) || 0),
        itemStyle: { borderRadius: config.chartType === 'bar' ? [4, 4, 0, 0] : undefined },
        smooth: config.chartType === 'line',
      })),
    };
  }, [resultData, config, chartTheme, currentFields]);

  // 表格列
  const tableColumns: ColumnsType<Record<string, unknown>> = useMemo(() => {
    if (!resultData?.rows?.length) return [];
    const sample = resultData.rows[0];
    return Object.keys(sample).map((key) => ({
      title: currentFields.find((f) => f.key === key)?.label || key,
      dataIndex: key,
      key,
      ellipsis: true,
      width: 120,
    }));
  }, [resultData, currentFields]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <Space>
          <AppstoreOutlined style={{ fontSize: 24, color: '#9333ea' }} />
          <Title level={3} style={{ margin: 0 }}>自定义报表构建器</Title>
        </Space>
        <Select
          value={effectiveProjectId || undefined}
          style={{ width: 240 }}
          placeholder="选择项目"
          showSearch
          filterOption={(input, option) =>
            (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
          }
          options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
          onChange={(v) => setSelectedProjectId(v)}
        />
      </div>

      {!effectiveProjectId ? (
        <Card>
          <Empty description="请先选择一个项目" />
        </Card>
      ) : (

      <Row gutter={16}>
        {/* 左侧：字段面板 */}
        <Col xs={24} lg={6}>
          <Card title="数据源 & 字段" size="small" style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 12 }}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>数据源</Text>
              <Select
                value={config.dataSource}
                style={{ width: '100%' }}
                onChange={(v) => setConfig((prev) => ({
                  ...prev,
                  dataSource: v,
                  dimensions: [],
                  metrics: [],
                  filters: [],
                }))}
                options={Object.entries(DATA_SOURCE_FIELDS).map(([key, val]) => ({
                  value: key,
                  label: val.label,
                }))}
              />
            </div>

            <Divider style={{ margin: '12px 0' }} />

            <div style={{ marginBottom: 12 }}>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>
                维度字段
                <Tooltip title="点击添加/移除维度（用于分组）"><Tag color="blue" style={{ marginLeft: 8, cursor: 'pointer' }}>?</Tag></Tooltip>
              </Text>
              <Space wrap>
                {dimensionFields.map((f) => (
                  <Tag
                    key={f.key}
                    color={config.dimensions.includes(f.key) ? 'blue' : 'default'}
                    style={{ cursor: 'pointer' }}
                    onClick={() => toggleDimension(f.key)}
                  >
                    {f.label}
                  </Tag>
                ))}
              </Space>
            </div>

            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>
                指标字段
                <Tooltip title="点击添加/移除指标（用于聚合计算）"><Tag color="green" style={{ marginLeft: 8, cursor: 'pointer' }}>?</Tag></Tooltip>
              </Text>
              <Space wrap>
                {metricFields.map((f) => (
                  <Tag
                    key={f.key}
                    color={config.metrics.includes(f.key) ? 'green' : 'default'}
                    style={{ cursor: 'pointer' }}
                    onClick={() => toggleMetric(f.key)}
                  >
                    {f.label}
                  </Tag>
                ))}
              </Space>
            </div>
          </Card>

          {/* 已保存报表列表 */}
          <Card title="已保存报表" size="small">
            <Spin spinning={savedLoading}>
              {savedReports.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {savedReports.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '6px 8px',
                        borderRadius: 6,
                        border: '1px solid var(--ant-color-border, #e2e8f0)',
                        cursor: 'pointer',
                        transition: 'background 0.2s',
                      }}
                      onClick={() => loadReport(r.id)}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--ant-color-bg-text-hover, rgba(8,145,178,0.04))'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <Text ellipsis style={{ flex: 1, maxWidth: 150 }}>{r.title}</Text>
                      <Popconfirm title="确认删除？" onConfirm={(e) => { e?.stopPropagation(); deleteMutation.mutate(r.id); }}>
                        <DeleteOutlined style={{ color: '#ff4d4f', fontSize: 12 }} onClick={(e) => e.stopPropagation()} />
                      </Popconfirm>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无已保存报表" />
              )}
            </Spin>
          </Card>
        </Col>

        {/* 中间：报表预览 */}
        <Col xs={24} lg={12}>
          <Card
            title="报表预览"
            size="small"
            style={{ minHeight: 400 }}
            extra={
              <Space>
                <Button
                  icon={<PlayCircleOutlined />}
                  type="primary"
                  size="small"
                  loading={executeMutation.isPending}
                  onClick={() => executeMutation.mutate()}
                  disabled={config.metrics.length === 0}
                >
                  执行查询
                </Button>
              </Space>
            }
          >
            {resultData?.rows?.length ? (
              config.chartType === 'table' ? (
                <Table
                  columns={tableColumns}
                  dataSource={resultData.rows}
                  rowKey="_key"
                  pagination={{ pageSize: 10, size: 'small' }}
                  size="small"
                  scroll={{ x: 'max-content' }}
                />
              ) : (
                <LazyChart option={chartOption} style={{ height: 400 }} />
              )
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description='配置维度和指标后，点击"执行查询"预览报表'
                style={{ marginTop: 80 }}
              />
            )}
          </Card>
        </Col>

        {/* 右侧：属性面板 */}
        <Col xs={24} lg={6}>
          <Card title="报表属性" size="small" style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 12 }}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>报表标题</Text>
              <Input
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder="输入报表标题"
              />
            </div>

            <div style={{ marginBottom: 12 }}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>图表类型</Text>
              <Space wrap>
                {CHART_TYPE_OPTIONS.map((opt) => (
                  <Button
                    key={opt.value}
                    size="small"
                    type={config.chartType === opt.value ? 'primary' : 'default'}
                    icon={opt.icon}
                    onClick={() => setConfig((prev) => ({ ...prev, chartType: opt.value as CustomReportConfig['chartType'] }))}
                  >
                    {opt.label}
                  </Button>
                ))}
              </Space>
            </div>

            <Divider style={{ margin: '12px 0' }} />

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text strong><FilterOutlined /> 筛选条件</Text>
                <Button size="small" icon={<PlusOutlined />} onClick={addFilter}>添加</Button>
              </div>
              {config.filters.length === 0 && (
                <Text type="secondary" style={{ fontSize: 12 }}>暂无筛选条件</Text>
              )}
              {config.filters.map((filter, index) => (
                <div key={index} style={{ display: 'flex', gap: 4, marginBottom: 8, alignItems: 'center' }}>
                  <Select
                    value={filter.field}
                    style={{ flex: 1 }}
                    placeholder="字段"
                    size="small"
                    onChange={(v) => updateFilter(index, 'field', v)}
                    options={currentFields.map((f) => ({ value: f.key, label: f.label }))}
                  />
                  <Select
                    value={filter.operator}
                    style={{ width: 80 }}
                    size="small"
                    onChange={(v) => updateFilter(index, 'operator', v)}
                    options={FILTER_OPERATORS}
                  />
                  <Input
                    value={filter.value}
                    style={{ flex: 1 }}
                    placeholder="值"
                    size="small"
                    onChange={(e) => updateFilter(index, 'value', e.target.value)}
                  />
                  <DeleteOutlined
                    style={{ color: '#ff4d4f', cursor: 'pointer' }}
                    onClick={() => removeFilter(index)}
                  />
                </div>
              ))}
            </div>

            <Divider style={{ margin: '12px 0' }} />

            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>当前配置</Text>
              <div style={{ fontSize: 12 }}>
                <div><Text type="secondary">数据源：</Text>{DATA_SOURCE_FIELDS[config.dataSource]?.label}</div>
                <div><Text type="secondary">维度：</Text>{config.dimensions.length > 0 ? config.dimensions.map((d) => currentFields.find((f) => f.key === d)?.label || d).join(', ') : '未选择'}</div>
                <div><Text type="secondary">指标：</Text>{config.metrics.length > 0 ? config.metrics.map((m) => currentFields.find((f) => f.key === m)?.label || m).join(', ') : '未选择'}</div>
                <div><Text type="secondary">图表：</Text>{CHART_TYPE_OPTIONS.find((o) => o.value === config.chartType)?.label}</div>
              </div>
            </div>

            <Divider style={{ margin: '12px 0' }} />

            <Button
              icon={<SaveOutlined />}
              type="primary"
              block
              loading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              disabled={!reportTitle.trim() || config.metrics.length === 0}
            >
              保存报表
            </Button>
          </Card>
        </Col>
      </Row>
      )}
    </div>
  );
};

export default CustomReportBuilder;
