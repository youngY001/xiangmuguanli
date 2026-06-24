import { type FC, useMemo } from 'react';
import { Card, Row, Col, Statistic, Alert, Space } from 'antd';
import {
  RiseOutlined,
  FallOutlined,
  LineChartOutlined,
} from '@ant-design/icons';
import LazyChart from '@/components/ui/LazyChart';
import type { VelocityData } from '../types';
import { useChartTheme } from '@/hooks/useChartTheme';

interface VelocityChartProps {
  velocityData: VelocityData;
}

const VelocityChart: FC<VelocityChartProps> = ({ velocityData }) => {
  const { chartTheme } = useChartTheme();
  const option = useMemo(() => {
    if (!velocityData || velocityData.sprints.length === 0) return null;

    const unitLabel = velocityData.unit === 'storyPoints' ? '故事点' : '任务数';
    const sprints = velocityData.sprints;

    // 单个 Sprint 也用柱状图展示
    if (sprints.length === 1) {
      const s = sprints[0];
      return {
        ...(chartTheme || {}),
        tooltip: { trigger: 'axis' as const },
        grid: { left: 60, right: 20, top: 20, bottom: 40 },
        xAxis: {
          type: 'category' as const,
          data: [s.name.length > 12 ? s.name.substring(0, 12) + '...' : s.name],
        },
        yAxis: { type: 'value' as const, name: unitLabel, minInterval: 1 },
        series: [
          {
            name: '计划' + unitLabel,
            type: 'bar',
            data: [velocityData.unit === 'storyPoints' ? s.totalStoryPoints : s.totalTasks],
            itemStyle: { color: '#0891b2', borderRadius: [4, 4, 0, 0] },
            barWidth: '40%',
          },
          {
            name: '已完成' + unitLabel,
            type: 'bar',
            data: [s.velocityUnit],
            itemStyle: { color: '#52c41a', borderRadius: [4, 4, 0, 0] },
            barWidth: '40%',
          },
        ],
      };
    }

    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' as const },
      legend: {
        data: ['计划' + unitLabel, '已完成' + unitLabel],
        bottom: 0,
      },
      grid: { left: 60, right: 20, top: 20, bottom: 45 },
      xAxis: {
        type: 'category' as const,
        data: sprints.map((s) =>
          s.name.length > 12 ? s.name.substring(0, 12) + '...' : s.name,
        ),
        axisLabel: { fontSize: 11, rotate: sprints.length > 4 ? 30 : 0 },
      },
      yAxis: {
        type: 'value' as const,
        name: unitLabel,
        minInterval: 1,
        splitLine: { lineStyle: { type: 'dashed', color: '#f0f0f0' } },
      },
      series: [
        {
          name: '计划' + unitLabel,
          type: 'line',
          data: sprints.map((s) =>
            velocityData.unit === 'storyPoints' ? s.totalStoryPoints : s.totalTasks,
          ),
          smooth: true,
          symbol: 'diamond',
          symbolSize: 8,
          lineStyle: { color: '#0891b2', width: 2 },
          itemStyle: { color: '#0891b2' },
        },
        {
          name: '已完成' + unitLabel,
          type: 'line',
          data: sprints.map((s) => s.velocityUnit),
          smooth: true,
          symbol: 'circle',
          symbolSize: 8,
          lineStyle: { color: '#52c41a', width: 2.5 },
          itemStyle: { color: '#52c41a' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(82, 196, 26, 0.25)' },
                { offset: 1, color: 'rgba(82, 196, 26, 0.02)' },
              ],
            },
          },
        },
      ],
    };
  }, [velocityData, chartTheme]);

  if (!velocityData || velocityData.sprints.length === 0) {
    return (
      <Card title="速度趋势" style={{ marginBottom: 24 }}>
        <Alert
          title="暂无速度数据"
          description="项目需要有已完成的 Sprint 才能生成速度趋势图。完成至少一个 Sprint 后即可查看。"
          type="info"
          showIcon
        />
      </Card>
    );
  }

  const trendIcon =
    velocityData.trend === 'up' ? <RiseOutlined /> :
    velocityData.trend === 'down' ? <FallOutlined /> :
    <LineChartOutlined />;

  const trendColor =
    velocityData.trend === 'up' ? '#52c41a' :
    velocityData.trend === 'down' ? '#ff4d4f' : '#0891b2';

  const trendLabel =
    velocityData.trend === 'up' ? '上升趋势' :
    velocityData.trend === 'down' ? '下降趋势' : '保持稳定';

  return (
    <Card
      title={
        <Space>
          速度趋势
          <span style={{ fontSize: 12, fontWeight: 'normal', color: trendColor }}>
            {trendLabel}
          </span>
        </Space>
      }
      style={{ marginBottom: 24 }}
    >
      <Row gutter={[24, 12]} style={{ marginBottom: 16 }}>
        <Col>
          <Statistic
            title="平均速度"
            value={velocityData.averageVelocity}
            suffix={velocityData.unit === 'storyPoints' ? ' 故事点/Sprint' : ' 任务/Sprint'}
            prefix={trendIcon}
            styles={{ content: { color: '#9333ea', fontSize: 24 } }}
          />
        </Col>
        <Col>
          <Statistic
            title="已完成 Sprint"
            value={velocityData.sprints.length}
            suffix="个"
            styles={{ content: { fontSize: 24 } }}
          />
        </Col>
      </Row>

      {option && <LazyChart option={option} style={{ height: 300 }} notMerge lazyUpdate />}
    </Card>
  );
};

export default VelocityChart;