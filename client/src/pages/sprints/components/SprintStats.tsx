import { type FC } from 'react';
import { Card, Row, Col, Statistic } from 'antd';
import {
  UnorderedListOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  PercentageOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import type { SprintDetail } from '../types';

interface SprintStatsProps {
  sprint: SprintDetail;
}

const SprintStats: FC<SprintStatsProps> = ({ sprint }) => {
  const completionColor = sprint.completionRate >= 80 ? '#52c41a' : sprint.completionRate >= 50 ? '#fa8c16' : '#ff4d4f';

  return (
    <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
      <Col xs={12} sm={8} md={4}>
        <Card size="small" hoverable>
          <Statistic
            title="总任务数"
            value={sprint.totalTasks}
            prefix={<UnorderedListOutlined />}
          />
        </Card>
      </Col>
      <Col xs={12} sm={8} md={4}>
        <Card size="small" hoverable>
          <Statistic
            title="已完成"
            value={sprint.doneTasks}
            prefix={<CheckCircleOutlined />}
            styles={{ content: { color: '#52c41a' } }}
          />
        </Card>
      </Col>
      <Col xs={12} sm={8} md={4}>
        <Card size="small" hoverable>
          <Statistic
            title="进行中"
            value={sprint.inProgressTasks}
            prefix={<SyncOutlined spin={sprint.inProgressTasks > 0} />}
            styles={{ content: { color: '#0891b2' } }}
          />
        </Card>
      </Col>
      <Col xs={12} sm={8} md={4}>
        <Card size="small" hoverable>
          <Statistic
            title="待办"
            value={sprint.todoTasks}
            styles={{ content: { color: '#8c8c8c' } }}
          />
        </Card>
      </Col>
      <Col xs={12} sm={8} md={4}>
        <Card size="small" hoverable>
          <Statistic
            title="完成率"
            value={sprint.completionRate}
            suffix="%"
            prefix={<PercentageOutlined />}
            styles={{ content: { color: completionColor } }}
          />
        </Card>
      </Col>
      {sprint.hasStoryPoints && (
        <Col xs={12} sm={8} md={4}>
          <Card size="small" hoverable>
            <Statistic
              title="故事点"
              value={`${sprint.completedStoryPoints}/${sprint.totalStoryPoints}`}
              prefix={<ThunderboltOutlined />}
              styles={{ content: { fontSize: 18, color: '#9333ea' } }}
            />
          </Card>
        </Col>
      )}
    </Row>
  );
};

export default SprintStats;