import { useMemo, memo, type FC, type ReactNode } from 'react';
import { Button, Tag, Avatar, Tooltip, Space, Popconfirm, Checkbox, Progress } from 'antd';
import {
  UserOutlined,
  DeleteOutlined,
  ClockCircleOutlined,
  StarOutlined,
  StarFilled,
  CopyOutlined,
} from '@ant-design/icons';
import { Typography } from 'antd';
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

interface ProjectListItemProps {
  project: Project;
  onClick: () => void;
  onDelete: (id: string) => void;
  onStatusChange: (id: string, status: string) => void;
  onClone: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  isFavorite: boolean;
  isSelected: boolean;
  onSelect: (id: string, checked: boolean) => void;
}

// 状态配置
const statusConfig: Record<string, { color: string; label: string; icon: ReactNode; gradient: string }> = {
  active: { color: '#0891b2', label: '进行中', icon: null, gradient: 'linear-gradient(135deg, rgba(8, 145, 178, 0.1), rgba(99, 102, 241, 0.06))' },
  completed: { color: '#22c55e', label: '已完成', icon: null, gradient: 'linear-gradient(135deg, rgba(34, 197, 94, 0.1), rgba(16, 185, 129, 0.06))' },
  on_hold: { color: '#d97706', label: '已暂停', icon: null, gradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1), rgba(234, 179, 8, 0.06))' },
  cancelled: { color: '#ef4444', label: '已取消', icon: null, gradient: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(249, 115, 22, 0.06))' },
};

const getProgressPercent = (project: Project): number => {
  if (project.taskCount === 0) return 0;
  return Math.round((project.completedTaskCount / project.taskCount) * 100);
};

const ProjectListItem: FC<ProjectListItemProps> = memo(({ project, onClick, onDelete, onStatusChange: _onStatusChange, onClone, onToggleFavorite, isFavorite, isSelected, onSelect }) => {
  const progress = useMemo(() => getProgressPercent(project), [project]);
  const sc = statusConfig[project.status] || { color: 'default', label: project.status, icon: null, gradient: 'transparent' };
  const isOverdue = project.endDate && dayjs(project.endDate).isBefore(dayjs()) && project.status !== 'completed';

  return (
    <div
      onClick={onClick}
      className={`project-list-item${isSelected ? ' project-list-item--selected' : ''}`}
      role="listitem"
    >
      <Checkbox
        checked={isSelected}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onSelect(project.id, e.target.checked)}
      />
      <Button
        type="text"
        size="small"
        icon={isFavorite ? <StarFilled className="project-list-item__favorite-icon" /> : <StarOutlined />}
        onClick={(e) => { e.stopPropagation(); onToggleFavorite(project.id); }}
        className="project-list-item__favorite-btn"
      />

      <div className="project-list-item__content">
        <div className="project-list-item__header">
          <Text strong ellipsis className="project-list-item__name">{project.name}</Text>
          <Tag color={sc.color} className="project-list-item__tag">{sc.label}</Tag>
          {isOverdue && <Tag color="error" className="project-list-item__tag">逾期</Tag>}
        </div>
        <Text type="secondary" ellipsis className="project-list-item__desc">
          {project.description || '暂无描述'}
        </Text>
      </div>

      <div className="project-list-item__progress">
        <div className="project-list-item__progress-header">
          <Text type="secondary" className="project-list-item__progress-label">任务 {project.taskCount || 0}</Text>
          <Text className={`project-list-item__progress-value${progress === 100 ? ' project-list-item__progress-value--complete' : ' project-list-item__progress-value--active'}`}>
            {progress}%
          </Text>
        </div>
        <Progress
          percent={progress}
          size="small"
          status={progress === 100 ? 'success' : 'active'}
          showInfo={false}
          strokeColor={progress === 100 ? '#22c55e' : { '0%': '#0891b2', '100%': '#9333ea' }}
        />
      </div>

      <div className="project-list-item__date">
        {project.endDate ? (
          <Text type={isOverdue ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
            <ClockCircleOutlined style={{ marginRight: 4 }} />
            {dayjs(project.endDate).format('YYYY/MM/DD')}
          </Text>
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>无截止日期</Text>
        )}
      </div>

      <div className="project-list-item__members">
        <Avatar.Group max={{ count: 2 }} size="small">
          {(project.members || []).slice(0, 3).map((member) => (
            <Tooltip title={member.user?.username || '未知'} key={member.id}>
              <Avatar size={22} icon={<UserOutlined />} className="project-list-item__member-avatar" />
            </Tooltip>
          ))}
        </Avatar.Group>
      </div>

      <Space size={2} className="project-list-item__actions">
        <Tooltip title="克隆">
          <Button type="text" size="small" icon={<CopyOutlined />}
            onClick={(e) => { e.stopPropagation(); onClone(project.id); }}
            className="project-list-item__action-btn"
          />
        </Tooltip>
        <Popconfirm
          title="确认删除此项目？"
          description="删除后数据将进入回收站"
          onConfirm={(e) => { e?.stopPropagation(); onDelete(project.id); }}
          onCancel={(e) => e?.stopPropagation()}
          okText="删除" cancelText="取消" okButtonProps={{ danger: true }}
        >
          <Button type="text" size="small" danger icon={<DeleteOutlined />}
            onClick={(e) => e.stopPropagation()} className="project-list-item__action-btn"
          />
        </Popconfirm>
      </Space>
    </div>
  );
});

ProjectListItem.displayName = 'ProjectListItem';

export default ProjectListItem;
