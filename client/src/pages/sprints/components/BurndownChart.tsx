import { type FC, useMemo } from 'react';
import { Card, Typography, Progress, Alert, Space } from 'antd';
import LazyChart from '@/components/ui/LazyChart';
import dayjs from 'dayjs';
import type { SprintDetail } from '../types';
import { useChartTheme } from '@/hooks/useChartTheme';

const { Text } = Typography;

interface BurndownChartProps {
  sprint: SprintDetail;
}

const BurndownChart: FC<BurndownChartProps> = ({ sprint }) => {
  const { chartTheme } = useChartTheme();
  const option = useMemo(() => {
    if (!sprint.burndownData || sprint.burndownData.length === 0) return null;

    const dates = sprint.burndownData.map((d) => d.date);
    const idealRemaining = sprint.burndownData.map((d) => d.ideal);
    const actualRemaining = sprint.burndownData.map((d) => d.remaining);
    const unitLabel = sprint.hasStoryPoints ? '故事点' : '任务数';

    // 今天的位置标记
    const todayStr = dayjs().format('YYYY-MM-DD');
    const todayIdx = dates.findIndex((d) => d === todayStr);

    return {
      ...(chartTheme || {}),
      tooltip: {
        trigger: 'axis' as const,
        backgroundColor: 'rgba(255,255,255,0.95)',
        borderColor: '#e8e8e8',
        textStyle: { color: '#333' },
      },
      legend: {
        data: ['理想剩余线', '实际剩余线'],
        bottom: 0,
        itemWidth: 20,
        itemHeight: 3,
      },
      grid: { left: '3%', right: '4%', bottom: '45px', top: '20px', containLabel: true },
      xAxis: {
        type: 'category' as const,
        data: dates,
        axisLabel: { formatter: (value: string) => dayjs(value).format('MM-DD'), rotate: dates.length > 10 ? 30 : 0 },
        axisLine: { lineStyle: { color: '#d9d9d9' } },
      },
      yAxis: {
        type: 'value' as const,
        min: 0,
        name: unitLabel,
        nameTextStyle: { fontSize: 12, color: '#8c8c8c' },
        splitLine: { lineStyle: { type: 'dashed', color: '#f0f0f0' } },
      },
      series: [
        {
          name: '理想剩余线',
          type: 'line',
          data: idealRemaining,
          smooth: true,
          lineStyle: { color: '#8c8c8c', type: 'dashed', width: 2 },
          itemStyle: { color: '#8c8c8c' },
          symbol: 'none',
          z: 1,
        },
        {
          name: '实际剩余线',
          type: 'line',
          data: actualRemaining,
          step: 'end',
          areaStyle: {
            color: {
              type: 'linear',
              x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(255, 77, 79, 0.3)' },
                { offset: 1, color: 'rgba(255, 77, 79, 0.03)' },
              ],
            },
          },
          lineStyle: { color: '#ff4d4f', width: 2.5 },
          itemStyle: { color: '#ff4d4f' },
          markLine: todayIdx >= 0 ? {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#0891b2', type: 'solid', width: 1.5 },
            label: { formatter: '今天', color: '#0891b2', fontSize: 11 },
            data: [{ xAxis: todayIdx }],
          } : undefined,
          z: 2,
        },
      ],
    };
  }, [sprint.burndownData, sprint.hasStoryPoints, chartTheme]);

  const progressStatus = sprint.completionRate === 100 ? 'success' : sprint.status === 'active' ? 'active' : 'normal';

  return (
    <>
      <Card style={{ marginBottom: 24 }}>
        <Space style={{ flexDirection: 'column', width: '100%' }} size={8}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text strong>整体进度</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {sprint.doneTasks}/{sprint.totalTasks} 任务
              {sprint.hasStoryPoints && ` · ${sprint.completedStoryPoints}/${sprint.totalStoryPoints} 故事点`}
            </Text>
          </div>
          <Progress
            percent={sprint.completionRate}
            status={progressStatus}
            strokeColor={{
              '0%': '#0891b2',
              '50%': '#52c41a',
              '100%': '#52c41a',
            }}
          />
        </Space>
      </Card>

      {option ? (
        <Card
          title={
            <Space>
              燃尽图
              <Text type="secondary" style={{ fontSize: 12, fontWeight: 'normal' }}>
                （基于当前进度估算）
              </Text>
            </Space>
          }
          style={{ marginBottom: 24 }}
        >
          <LazyChart option={option} style={{ height: 350 }} />
        </Card>
      ) : (
        <Card title="燃尽图" style={{ marginBottom: 24 }}>
          <Alert
            title="暂无燃尽图数据"
            description="设置 Sprint 的开始和结束日期，并添加任务后即可生成燃尽图。"
            type="info"
            showIcon
          />
        </Card>
      )}
    </>
  );
};

export default BurndownChart;