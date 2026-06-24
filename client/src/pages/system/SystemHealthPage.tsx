import { type FC, useRef } from 'react';
import {
  Card, Typography, Row, Col, Statistic, Tag, Descriptions, Space, Empty,
} from 'antd';
import {
  DatabaseOutlined, CloudServerOutlined, ClockCircleOutlined,
  CheckCircleOutlined, WarningOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import SystemPageLayout from '@/components/ui/SystemPageLayout';
import LazyChart from '@/components/ui/LazyChart';

const { Text } = Typography;

interface HealthData {
  status: string;
  timestamp: string;
  uptime: number;
  uptimeFormatted: string;
  version: string;
  nodeVersion: string;
  platform: string;
  memory: { heapUsed: number; heapTotal: number; rss: number; unit: string };
  cpu: { loadAvg: number[]; cores: number };
  database: { status: string; latency: string };
  redis: { available: boolean; latency: string };
}

const SystemHealthPage: FC = () => {
  const memoryHistory = useRef<Array<{ time: string; heapUsed: number; rss: number }>>([]);

  const { data: health, isLoading: _isLoading, refetch: _refetch } = useQuery({
    queryKey: ['system-health'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<HealthData>>('/api/health');
      const d = extractDataWithDefault(res, null as HealthData | null);
      if (d) {
        memoryHistory.current.push({
          time: new Date().toLocaleTimeString(),
          heapUsed: d.memory.heapUsed,
          rss: d.memory.rss,
        });
        if (memoryHistory.current.length > 60) memoryHistory.current.shift();
      }
      return d;
    },
    refetchInterval: 10000,
  });

  // 内存趋势图
  const memOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['堆内存', '常驻内存'] },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category' as const, data: memoryHistory.current.map((m) => m.time), axisLabel: { show: false } },
    yAxis: { type: 'value' as const, name: 'MB' },
    series: [
      { name: '堆内存', type: 'line', data: memoryHistory.current.map((m) => m.heapUsed), smooth: true, itemStyle: { color: '#0891b2' }, areaStyle: { opacity: 0.1 } },
      { name: '常驻内存', type: 'line', data: memoryHistory.current.map((m) => m.rss), smooth: true, itemStyle: { color: '#52c41a' }, areaStyle: { opacity: 0.1 } },
    ],
  };

  const statusIcon = health?.status === 'ok' ? <CheckCircleOutlined style={{ color: '#52c41a' }} /> : <WarningOutlined style={{ color: '#fa8c16' }} />;

  return (
    <SystemPageLayout
      title="系统监控"
      subtitle={health?.version ? `v${health.version}` : undefined}
      extra={
        <Space>
          {statusIcon}
          <Tag color={health?.status === 'ok' ? 'green' : 'orange'}>
            {health?.status === 'ok' ? '运行正常' : '性能下降'}
          </Tag>
          <Text type="secondary" style={{ fontSize: 13 }}>每 10 秒自动刷新</Text>
        </Space>
      }
    >
      {!health ? (
        <Card><Empty description="无法获取系统状态" /></Card>
      ) : (
        <>
          <Row gutter={16} style={{ marginBottom: 20 }}>
            <Col xs={12} sm={6}><Card size="small"><Statistic title="运行时长" value={health.uptimeFormatted} prefix={<ClockCircleOutlined />} /></Card></Col>
            <Col xs={12} sm={6}><Card size="small"><Statistic title="数据库延迟" value={health.database.latency} prefix={<DatabaseOutlined />} styles={{ content: { color: health.database.status === 'healthy' ? '#52c41a' : '#ff4d4f' } }} /></Card></Col>
            <Col xs={12} sm={6}><Card size="small"><Statistic title="Redis 状态" value={health.redis.available ? '正常' : '不可用'} prefix={<CloudServerOutlined />} styles={{ content: { color: health.redis.available ? '#52c41a' : '#ff4d4f' } }} /></Card></Col>
            <Col xs={12} sm={6}><Card size="small"><Statistic title="CPU 核心数" value={health.cpu.cores} /></Card></Col>
          </Row>

          <Row gutter={16} style={{ marginBottom: 20 }}>
            <Col xs={24} lg={24}>
              <Card title="内存使用趋势">
                <LazyChart option={memOption} height={250} />
              </Card>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Card title="系统信息">
                <Descriptions column={1} size="small" items={[
                  { key: '1', label: '版本号', children: health.version },
                  { key: '2', label: 'Node 版本', children: health.nodeVersion },
                  { key: '3', label: '运行平台', children: health.platform },
                  { key: '4', label: 'CPU 负载', children: health.cpu.loadAvg.map((l: number) => l.toFixed(2)).join(' / ') },
                ]} />
              </Card>
            </Col>
            <Col xs={24} md={12}>
              <Card title="内存详情">
                <Descriptions column={1} size="small" items={[
                  { key: '1', label: '堆内存使用', children: `${health.memory.heapUsed} MB` },
                  { key: '2', label: '堆内存上限', children: `${health.memory.heapTotal} MB` },
                  { key: '3', label: '常驻内存(RSS)', children: `${health.memory.rss} MB` },
                  { key: '4', label: '堆使用率', children: `${health.memory.heapTotal > 0 ? Math.round((health.memory.heapUsed / health.memory.heapTotal) * 100) : 0}%` },
                ]} />
              </Card>
            </Col>
          </Row>
        </>
      )}
    </SystemPageLayout>
  );
};

export default SystemHealthPage;