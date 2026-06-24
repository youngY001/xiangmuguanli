import { useMemo, memo, type FC, type ReactNode } from 'react';
import { Typography } from 'antd';
import { AppstoreOutlined, RocketOutlined, CheckCircleOutlined, PauseCircleOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

const { Text } = Typography;

interface Member {
  id: string;
  user: { id: string; username: string; avatar?: string };
}

interface Project {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'completed' | 'on_hold' | 'cancelled';
  members: Member[];
  memberCount: number;
  requirementCount: number;
  taskCount: number;
  completedTaskCount: number;
  createdAt: string;
  startDate?: string;
  endDate?: string;
}

interface StatsBarProps {
  projects: Project[];
}

const getProgressPercent = (project: Project): number => {
  if (project.taskCount === 0) return 0;
  return Math.round((project.completedTaskCount / project.taskCount) * 100);
};

const StatsBar: FC<StatsBarProps> = memo(({ projects }) => {
  const stats = useMemo(() => {
    const total = projects.length;
    const active = projects.filter((p) => p.status === 'active').length;
    const completed = projects.filter((p) => p.status === 'completed').length;
    const onHold = projects.filter((p) => p.status === 'on_hold').length;
    const overdue = projects.filter((p) => {
      if (!p.endDate || p.status === 'completed') return false;
      return dayjs(p.endDate).isBefore(dayjs());
    }).length;
    const avgProgress = total > 0
      ? Math.round(projects.reduce((sum, p) => sum + getProgressPercent(p), 0) / total)
      : 0;
    return { total, active, completed, onHold, overdue, avgProgress };
  }, [projects]);

  const items: { label: string; value: string | number; colorKey: string; icon: ReactNode }[] = [
    { label: '全部项目', value: stats.total, colorKey: 'primary', icon: <AppstoreOutlined /> },
    { label: '进行中', value: stats.active, colorKey: 'success', icon: <RocketOutlined /> },
    { label: '已完成', value: stats.completed, colorKey: 'tertiary', icon: <CheckCircleOutlined /> },
    { label: '已暂停', value: stats.onHold, colorKey: 'warning', icon: <PauseCircleOutlined /> },
    { label: '已逾期', value: stats.overdue, colorKey: 'danger', icon: <ExclamationCircleOutlined /> },
    { label: '平均进度', value: `${stats.avgProgress}%`, colorKey: 'primary', icon: null },
  ];

  return (
    <div className="stats-bar">
      {items.map((item) => (
        <div
          key={item.label}
          className="stats-bar-item"
          data-color={item.colorKey}
        >
          {item.icon && (
            <div className="stats-bar-icon" data-color={item.colorKey}>
              {item.icon}
            </div>
          )}
          <div>
            <Text className="stats-bar-label">{item.label}</Text>
            <Text strong className={`stats-bar-value`} data-color={item.colorKey}>
              {item.value}
            </Text>
          </div>
        </div>
      ))}
    </div>
  );
});

StatsBar.displayName = 'StatsBar';

export default StatsBar;
