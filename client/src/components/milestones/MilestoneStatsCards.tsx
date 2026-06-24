import React from 'react';
import { Card, Col, Row, Statistic, Progress, Typography, Tooltip, Skeleton } from 'antd';
import {
  FlagOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  WarningOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import { motion } from 'framer-motion';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import './MilestoneStatsCards.css';

const { Text } = Typography;

// ===== 类型 =====

export interface MilestoneStats {
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
  overallProgress: number;
  highPriority?: number;
  mediumPriority?: number;
  lowPriority?: number;
}

interface Props {
  stats: MilestoneStats;
  compact?: boolean;
  loading?: boolean;
  onFilterClick?: (filter: 'all' | 'pending' | 'in_progress' | 'completed' | 'overdue') => void;
}

// ===== 骨架屏卡片 =====

const SkeletonCard: React.FC<{ compact?: boolean }> = React.memo(({ compact = false }) => (
  <Card size={compact ? 'small' : 'middle'} style={{ borderRadius: 8 }}>
    <Skeleton active paragraph={false} title={{ width: '60%' }} />
    <Skeleton.Input active size="small" style={{ marginTop: 8, width: compact ? 40 : 60 }} />
  </Card>
));
SkeletonCard.displayName = 'SkeletonCard';

// ===== 数字动画包装 =====

const AnimatedValue: React.FC<{ value: number }> = React.memo(({ value }) => {
  return <AnimatedCounter value={value} duration={600} />;
});
AnimatedValue.displayName = 'AnimatedValue';

// ===== 主组件 =====

const MilestoneStatsCards: React.FC<Props> = React.memo(
  ({ stats, compact = false, loading = false, onFilterClick }) => {

    if (loading) {
      return (
        <Row gutter={compact ? 8 : 16} style={{ marginBottom: compact ? 12 : 16 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Col xs={12} sm={compact ? 6 : i < 4 ? 6 : 6} key={`skeleton-${i}`}>
              <SkeletonCard compact={compact} />
            </Col>
          ))}
        </Row>
      );
    }

    const cards = [
      {
        key: 'total',
        title: '里程碑总数',
        value: stats.total,
        icon: <FlagOutlined />,
        color: '#0891b2',
        filterValue: 'all' as const,
        clickable: true,
      },
      {
        key: 'completed',
        title: '已完成',
        value: stats.completed,
        icon: <CheckCircleOutlined />,
        color: '#52c41a',
        filterValue: 'completed' as const,
        clickable: stats.completed > 0,
      },
      {
        key: 'inProgress',
        title: '进行中',
        value: stats.inProgress,
        icon: <SyncOutlined spin={stats.inProgress > 0} />,
        color: '#0891b2',
        filterValue: 'in_progress' as const,
        clickable: stats.inProgress > 0,
      },
      {
        key: 'overdue',
        title: '已过期',
        value: stats.overdue,
        icon: <WarningOutlined />,
        color: stats.overdue > 0 ? '#ff4d4f' : '#8c8c8c',
        filterValue: 'overdue' as const,
        clickable: stats.overdue > 0,
      },
    ];

    const handleCardClick = (filter: 'all' | 'pending' | 'in_progress' | 'completed' | 'overdue') => {
      onFilterClick?.(filter);
    };

    return (
      <Row
        gutter={compact ? 8 : 16}
        style={{ marginBottom: compact ? 12 : 16 }}
        role="group"
        aria-label="里程碑统计概览"
      >
        {cards.map((card, _index) => (
          <Col xs={12} sm={compact ? 6 : 6} key={card.key}>
            <div
              className={card.clickable ? 'milestone-stats-card-hover' : undefined}
              style={{ height: '100%' }}
            >
            <Card
              className="milestone-stats-card"
              size={compact ? 'small' : 'middle'}
              style={{
                borderRadius: 8,
                cursor: card.clickable ? 'pointer' : 'default',
                transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.2s ease',
                borderColor: card.key === 'overdue' && stats.overdue > 0 ? '#ff4d4f40' : undefined,
              }}
              hoverable={card.clickable}
              onClick={() => card.clickable && handleCardClick(card.filterValue)}
              onKeyDown={(e) => {
                if (card.clickable && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handleCardClick(card.filterValue);
                }
              }}
              tabIndex={card.clickable ? 0 : -1}
              role={card.clickable ? 'button' : undefined}
              aria-label={`${card.title}: ${card.value}${card.clickable ? '，点击筛选' : ''}`}
            >
              <Statistic
                title={
                  <span>
                    {card.icon}
                    <span style={{ marginLeft: 6 }}>{card.title}</span>
                  </span>
                }
                value={card.value}
                formatter={() => <AnimatedValue value={card.value} />}
                styles={{ content: { color: card.color, fontSize: compact ? 20 : 24 } }}
              />
            </Card>
            </div>
          </Col>
        ))}
        {/* 进度卡片 */}
        <Col xs={24} sm={compact ? 12 : 6}>
          <div
            className={stats.total > 0 ? 'milestone-stats-card-hover' : undefined}
            style={{ height: '100%' }}
          >
          <Card
            size={compact ? 'small' : 'middle'}
            style={{ borderRadius: 8 }}
            hoverable={stats.total > 0}
            onClick={() => stats.total > 0 && handleCardClick('all')}
            tabIndex={stats.total > 0 ? 0 : -1}
            role={stats.total > 0 ? 'button' : undefined}
            aria-label={`完成进度: ${stats.overallProgress}%`}
          >
            <div style={{ marginBottom: 4 }}>
              <Text type="secondary" style={{ fontSize: compact ? 12 : 14 }}>
                <ClockCircleOutlined style={{ marginRight: 4 }} />
                完成进度
              </Text>
            </div>
            <Tooltip
              title={`${stats.completed} / ${stats.total} 已完成${stats.pending > 0 ? `，${stats.pending} 个待开始` : ''}`}
            >
              <Progress
                percent={stats.overallProgress}
                size={compact ? 'small' : 'middle'}
                status={stats.overdue > 0 && stats.overallProgress < 100 ? 'exception' : undefined}
                strokeColor={{
                  '0%': '#0891b2',
                  '100%': '#52c41a',
                }}
                format={(p) => `${p}%`}
              />
            </Tooltip>
            {/* 优先级分布微型条形图 */}
            {(stats.highPriority ?? 0) + (stats.mediumPriority ?? 0) + (stats.lowPriority ?? 0) > 0 && stats.total > 0 && (
              <div style={{ marginTop: 10, display: 'flex', gap: 2, height: 6 }}>
                {stats.highPriority ? (
                  <Tooltip title={`高优先级: ${stats.highPriority}`}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${(stats.highPriority / stats.total) * 100}%` }}
                      transition={{ delay: 4 * 0.08 + 0.1, duration: 0.6 }}
                      style={{
                        height: '100%',
                        background: '#ff4d4f',
                        borderRadius: '3px 0 0 3px',
                        minWidth: 4,
                      }}
                    />
                  </Tooltip>
                ) : null}
                {stats.mediumPriority ? (
                  <Tooltip title={`中优先级: ${stats.mediumPriority}`}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${(stats.mediumPriority / stats.total) * 100}%` }}
                      transition={{ delay: 4 * 0.08 + 0.15, duration: 0.6 }}
                      style={{
                        height: '100%',
                        background: '#faad14',
                        minWidth: 4,
                      }}
                    />
                  </Tooltip>
                ) : null}
                {stats.lowPriority ? (
                  <Tooltip title={`低优先级: ${stats.lowPriority}`}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${(stats.lowPriority / stats.total) * 100}%` }}
                      transition={{ delay: 4 * 0.08 + 0.2, duration: 0.6 }}
                      style={{
                        height: '100%',
                        background: '#52c41a',
                        borderRadius: stats.highPriority ? '0 3px 3px 0' : '3px 3px 3px 3px',
                        minWidth: 4,
                      }}
                    />
                  </Tooltip>
                ) : null}
              </div>
            )}
          </Card>
          </div>
        </Col>
      </Row>
    );
  },
);

MilestoneStatsCards.displayName = 'MilestoneStatsCards';

export default MilestoneStatsCards;
export type { MilestoneStats };