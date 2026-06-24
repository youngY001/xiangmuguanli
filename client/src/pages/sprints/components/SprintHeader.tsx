import { type FC } from 'react';
import { Button, Tag, Typography, Space, Descriptions, Tooltip, Badge } from 'antd';
import {
  ArrowLeftOutlined,
  RocketOutlined,
  CheckCircleOutlined,
  EditOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type { SprintDetail, SprintStatus } from '../types';
import { STATUS_CONFIG } from '../types';
import SprintStats from './SprintStats';

const { Title, Text } = Typography;

interface SprintHeaderProps {
  sprint: SprintDetail;
  onBack: () => void;
  onStatusChange: (status: SprintStatus) => void;
  onEdit: () => void;
  isUpdating: boolean;
}

/** 判断Sprint是否即将到期（3天内） */
function isDeadlineNear(endDate: string | null): boolean {
  if (!endDate) return false;
  const end = dayjs(endDate);
  const now = dayjs();
  return end.isAfter(now) && end.diff(now, 'day') <= 3;
}

/** 判断Sprint是否已过期 */
function isOverdue(endDate: string | null): boolean {
  if (!endDate) return false;
  return dayjs(endDate).isBefore(dayjs(), 'day');
}

const SprintHeader: FC<SprintHeaderProps> = ({ sprint, onBack, onStatusChange, onEdit, isUpdating }) => {
  const overdue = sprint.status === 'active' && isOverdue(sprint.endDate);
  const nearDeadline = sprint.status === 'active' && !overdue && isDeadlineNear(sprint.endDate);

  // 计算剩余天数
  const remainingDays = sprint.endDate
    ? Math.max(0, dayjs(sprint.endDate).diff(dayjs(), 'day'))
    : null;

  return (
    <div style={{ marginBottom: 24 }}>
      <Button
        type="link"
        icon={<ArrowLeftOutlined />}
        onClick={onBack}
        style={{ padding: 0, marginBottom: 12 }}
      >
        返回 Sprint 列表
      </Button>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <Space style={{ flexDirection: 'column', flex: 1, minWidth: 0 }} size={8}>
          <Space align="center" wrap>
            <Title level={3} style={{ margin: 0 }}>
              {sprint.name}
            </Title>
            <Tag
              color={overdue ? '#ff4d4f' : (STATUS_CONFIG[sprint.status]?.color || '#8c8c8c')}
              icon={overdue ? <ClockCircleOutlined /> : undefined}
            >
              {overdue ? '已逾期' : (STATUS_CONFIG[sprint.status]?.label || sprint.status)}
            </Tag>
            {nearDeadline && (
              <Tooltip title={`距离截止日期仅剩 ${remainingDays} 天`}>
                <Badge status="warning" text={
                  <Text type="warning" style={{ fontSize: 12 }}>
                    {remainingDays}天后截止
                  </Text>
                } />
              </Tooltip>
            )}
            {overdue && (
              <Tooltip title="Sprint 已超过截止日期">
                <Badge status="error" text={
                  <Text type="danger" style={{ fontSize: 12 }}>
                    已逾期 {Math.abs(remainingDays || 0)} 天
                  </Text>
                } />
              </Tooltip>
            )}
          </Space>

          {sprint.goal && (
            <Text type="secondary" style={{ fontSize: 14 }}>
              <Text strong>目标：</Text>
              {sprint.goal}
            </Text>
          )}
        </Space>

        <Space>
          {sprint.status !== 'completed' && (
            <Button icon={<EditOutlined />} onClick={onEdit} loading={isUpdating}>
              编辑 Sprint
            </Button>
          )}
          {sprint.status === 'planning' && (
            <Button
              type="primary"
              icon={<RocketOutlined />}
              onClick={() => onStatusChange('active')}
              loading={isUpdating}
            >
              开始 Sprint
            </Button>
          )}
          {sprint.status === 'active' && (
            <Button
              icon={<CheckCircleOutlined />}
              onClick={() => onStatusChange('completed')}
              loading={isUpdating}
            >
              完成 Sprint
            </Button>
          )}
        </Space>
      </div>

      <Descriptions
        style={{ marginTop: 16 }}
        column={{ xs: 1, sm: 2, md: 3 }}
        size="small"
        bordered
        items={[
          { key: '1', label: '所属项目', children: sprint.project.name },
          {
            key: '2',
            label: <Space size={4}><CalendarOutlined />开始日期</Space>,
            children: sprint.startDate ? dayjs(sprint.startDate).format('YYYY-MM-DD') : '未设置',
          },
          {
            key: '3',
            label: <Space size={4}><CalendarOutlined />结束日期</Space>,
            children: (
              <span style={overdue ? { color: '#ff4d4f', fontWeight: 500 } : undefined}>
                {sprint.endDate
                  ? `${dayjs(sprint.endDate).format('YYYY-MM-DD')}${remainingDays !== null ? ` (${remainingDays}天后)` : ''}`
                  : '未设置'}
              </span>
            ),
          },
        ]}
      />

      <SprintStats sprint={sprint} />
    </div>
  );
};

export default SprintHeader;