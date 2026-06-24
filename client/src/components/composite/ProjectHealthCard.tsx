/** ========================================
 *  ProjectHealthCard - 项目健康度卡片
 *  综合展示项目完成率、延期率、里程碑进度
 * ======================================== */

import { useMemo, type FC } from 'react';
import { Card, Progress, Row, Col, Tag, Typography, Space, Tooltip } from 'antd';
import {
  ThunderboltOutlined,
} from '@ant-design/icons';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import { HEALTH_CONFIG } from '@/constants/status';

const { Text } = Typography;

// ============ 类型 ============

interface ProjectHealthProps {
  taskTotal: number;
  taskDone: number;
  delayedCount: number;
  overdueTasks: Array<{ id: string; title: string; endDate: string }>;
  milestones: Array<{ id: string; name: string; dueDate: string | null; status: string }>;
  taskStatusDistribution: Array<{ status: string; count: number }>;
}

interface HealthResult {
  score: number;
  status: 'on_track' | 'at_risk' | 'delayed';
  label: string;
  color: string;
  factors: Array<{ label: string; ok: boolean; detail: string }>;
}

// ============ 状态配置 ============

const STATUS_LABELS: Record<string, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
  blocked: '已阻塞',
};

const STATUS_COLORS: Record<string, string> = {
  todo: '#8c8c8c',
  in_progress: '#0891b2',
  done: '#52c41a',
  blocked: '#ff4d4f',
};

// ============ 健康度计算 ============

function computeHealth(prop: ProjectHealthProps): HealthResult {
  const { taskTotal, taskDone, delayedCount, milestones } = prop;
  const completionRate = taskTotal > 0 ? taskDone / taskTotal : 0;
  const delayRate = taskTotal > 0 ? delayedCount / taskTotal : 0;

  const milestoneCompleted = milestones.filter((m) => m.status === 'completed').length;
  const milestoneTotal = milestones.length;
  const milestoneRate = milestoneTotal > 0 ? milestoneCompleted / milestoneTotal : 1;

  const factors: HealthResult['factors'] = [
    {
      label: '完成率',
      ok: completionRate >= 0.7,
      detail: `${Math.round(completionRate * 100)}% (${taskDone}/${taskTotal})`,
    },
    {
      label: '延期率',
      ok: delayRate <= 0.2,
      detail: `${delayedCount} 个延期任务`,
    },
    {
      label: '里程碑',
      ok: milestoneRate >= 0.5,
      detail: `${milestoneCompleted}/${milestoneTotal} 已完成`,
    },
  ];

  // 加权评分: 完成率 40%, 延期率 35%, 里程碑 25%
  const score = Math.round(
    (Math.min(completionRate, 1) * 40) +
    (Math.max(1 - delayRate, 0) * 35) +
    (milestoneRate * 25)
  );

  let status: HealthResult['status'];
  if (score >= 80) status = 'on_track';
  else if (score >= 50) status = 'at_risk';
  else status = 'delayed';

  const config = HEALTH_CONFIG[status];

  return { score, status, label: config.label, color: config.color, factors };
}

// ============ 组件 ============

const ProjectHealthCard: FC<ProjectHealthProps> = (props) => {
  const health = useMemo(() => computeHealth(props), [props]);

  const gaugeOption: EChartsOption = useMemo(() => ({
    series: [{
      type: 'gauge',
      startAngle: 210,
      endAngle: -30,
      center: ['50%', '60%'],
      radius: '90%',
      min: 0,
      max: 100,
      splitNumber: 10,
      axisLine: {
        show: true,
        lineStyle: {
          width: 18,
          color: [
            [0.5, '#ff4d4f'],
            [0.8, '#faad14'],
            [1, '#52c41a'],
          ],
        },
      },
      pointer: {
        icon: 'path://M12.8,0.7l12,40.1H0.7L12.8,0.7z',
        length: '70%',
        width: 6,
        offsetCenter: [0, '-10%'],
        itemStyle: { color: health.color },
      },
      axisTick: { distance: -18, length: 6, lineStyle: { width: 1 } },
      splitLine: { distance: -22, length: 14, lineStyle: { width: 2 } },
      axisLabel: {
        distance: 30,
        fontSize: 10,
        formatter: (v: number) => v.toString(),
      },
      anchor: { show: true, showAbove: true, size: 16, itemStyle: { borderWidth: 2 } },
      title: { show: false },
      detail: {
        valueAnimation: true,
        fontSize: 18,
        offsetCenter: [0, '40%'],
        formatter: '{value}分',
        color: health.color,
      },
      data: [{ value: health.score }],
    }],
  }), [health.score, health.color]);

  // 无任务时显示空状态
  if (props.taskTotal === 0) {
    return (
      <Card
        title={
          <Space>
            <ThunderboltOutlined style={{ color: '#0891b2' }} />
            <span>项目健康度</span>
            <Tag color="blue">新项目</Tag>
          </Space>
        }
        size="small"
      >
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <div style={{ fontSize: 14, color: '#8c8c8c', marginBottom: 8 }}>暂无任务数据</div>
          <div style={{ fontSize: 12, color: '#bfbfbf' }}>创建任务后将自动生成健康度评分</div>
        </div>
        {props.taskStatusDistribution.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>
              任务状态分布
            </Text>
            <Space wrap size={[8, 4]}>
              {props.taskStatusDistribution.map((item) => (
                <Tag key={item.status} color={STATUS_COLORS[item.status] || '#0891b2'}>
                  {STATUS_LABELS[item.status] || item.status}: {item.count}
                </Tag>
              ))}
            </Space>
          </div>
        )}
      </Card>
    );
  }

  return (
    <Card
      title={
        <Space>
          <ThunderboltOutlined style={{ color: health.color }} />
          <span>项目健康度</span>
          <Tag color={health.color === '#52c41a' ? 'green' : health.color === '#faad14' ? 'gold' : 'red'}>
            {health.label}
          </Tag>
        </Space>
      }
      size="small"
    >
      <Row gutter={16} align="middle">
        <Col span={12}>
          <LazyChart option={gaugeOption} style={{ height: 180 }} notMerge lazyUpdate />
        </Col>
        <Col span={12}>
          <div>
            {health.factors.map((f) => (
              <div key={f.label} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ fontSize: 13 }}>{f.label}</Text>
                  <Text type={f.ok ? 'success' : 'danger'} style={{ fontSize: 12 }}>
                    {f.ok ? '✓' : '✗'} {f.detail}
                  </Text>
                </div>
                <Tooltip title={f.detail}>
                  <Progress
                    percent={f.ok ? 100 : 50}
                    size="small"
                    showInfo={false}
                    strokeColor={f.ok ? '#52c41a' : '#ff4d4f'}
                  />
                </Tooltip>
              </div>
            ))}
          </div>
        </Col>
      </Row>

      {/* 任务状态分布 */}
      {props.taskStatusDistribution.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>
            任务状态分布
          </Text>
          <Space wrap size={[8, 4]}>
            {props.taskStatusDistribution.map((item) => (
              <Tag key={item.status} color={STATUS_COLORS[item.status] || '#0891b2'}>
                {STATUS_LABELS[item.status] || item.status}: {item.count}
              </Tag>
            ))}
          </Space>
        </div>
      )}
    </Card>
  );
};

export { computeHealth };
export type { ProjectHealthProps, HealthResult };
export default ProjectHealthCard;
