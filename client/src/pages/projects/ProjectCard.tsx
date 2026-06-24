import { useMemo, memo, type FC, type ReactNode } from 'react';
import { Card, Button, Tag, Avatar, Tooltip, Space, Popconfirm, Checkbox, Dropdown, Progress } from 'antd';
import {
  UserOutlined,
  DeleteOutlined,
  StarOutlined,
  StarFilled,
  CopyOutlined,
  DownOutlined,
} from '@ant-design/icons';
import { Typography } from 'antd';
import type { MenuProps } from 'antd';
import DateRangeDisplay from './DateRangeDisplay';

const { Title, Text, Paragraph } = Typography;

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

interface ProjectCardProps {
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

const STATUS_OPTIONS = ['active', 'on_hold', 'completed', 'cancelled'];

const getProgressPercent = (project: Project): number => {
  if (project.taskCount === 0) return 0;
  return Math.round((project.completedTaskCount / project.taskCount) * 100);
};

const ProjectCard: FC<ProjectCardProps> = memo(({ project, onClick, onDelete, onStatusChange, onClone, onToggleFavorite, isFavorite, isSelected, onSelect }) => {
  const progress = useMemo(() => getProgressPercent(project), [project]);
  const sc = statusConfig[project.status] || { color: 'default', label: project.status, icon: null, gradient: 'transparent' };

  // 状态切换菜单项
  const statusMenuItems: MenuProps['items'] = useMemo(() =>
    STATUS_OPTIONS.map((s) => ({
      key: s,
      icon: statusConfig[s]?.icon,
      label: statusConfig[s]?.label,
      disabled: s === project.status,
    })), [project.status]);

  return (
    <Card
      hoverable
      onClick={onClick}
      className={`project-card-wrapper${isSelected ? ' project-card-wrapper--selected' : ''}`}
      aria-label={`项目: ${project.name}, 状态: ${sc.label}`}
    >
      {/* 选择框 + 收藏星标（浮动） */}
      <div className="project-card__float-actions">
        <Checkbox
          checked={isSelected}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onSelect(project.id, e.target.checked)}
          aria-label={`选择 ${project.name}`}
        />
        <Button
          type="text"
          size="small"
          icon={isFavorite ? <StarFilled className="project-card__favorite-icon" /> : <StarOutlined />}
          onClick={(e) => { e.stopPropagation(); onToggleFavorite(project.id); }}
          aria-label={isFavorite ? `取消收藏 ${project.name}` : `收藏 ${project.name}`}
          className="project-card__favorite-btn"
        />
      </div>

      {/* 头部：名称 + 状态（Dropdown一键切换） */}
      <div className="project-card__header">
        <Title level={5} className="project-card__title" ellipsis={{ tooltip: project.name }}>
          {project.name}
        </Title>
        <Dropdown
          menu={{
            items: statusMenuItems,
            onClick: ({ key }) => { if (key !== project.status) onStatusChange(project.id, key); },
          }}
          trigger={['click']}
        >
          <Tag
            color={sc.color}
            className="project-card__status-tag"
            onClick={(e) => e.stopPropagation()}
            aria-label={`当前状态: ${sc.label}，点击切换`}
          >
            {sc.label} <DownOutlined className="project-card__status-arrow" />
          </Tag>
        </Dropdown>
      </div>

      {/* 描述 */}
      <Paragraph type="secondary" ellipsis={{ rows: 2 }} className="project-card__desc">
        {project.description || '暂无描述'}
      </Paragraph>

      {/* 进度条 */}
      <div className="project-card__progress">
        <div className="project-card__progress-header">
          <Text type="secondary" className="project-card__progress-label">
            需求 {project.requirementCount || 0} / 任务 {project.taskCount || 0}
          </Text>
          <Text
            strong
            className={`project-card__progress-value${
              progress === 100 ? ' project-card__progress-value--complete' :
              progress > 0 ? ' project-card__progress-value--active' :
              ' project-card__progress-value--zero'
            }`}
            aria-label={`完成进度 ${progress}%`}
          >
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

      {/* 日期 */}
      <div className="project-card__date">
        <DateRangeDisplay startDate={project.startDate} endDate={project.endDate} />
      </div>

      {/* 底部：成员 + 删除 */}
      <div className="project-card__footer">
        <Avatar.Group max={{ count: 4, style: { color: '#f56a00', backgroundColor: '#fde3cf' } }} size="small">
          {(project.members || []).map((member) => (
            <Tooltip title={member.user?.username || '未知'} key={member.id}>
              <Avatar
                src={member.user?.avatar}
                icon={<UserOutlined />}
                className="project-card__member-avatar"
                aria-label={member.user?.username || '成员'}
              />
            </Tooltip>
          ))}
        </Avatar.Group>
        <Space size={4}>
          <Text type="secondary" className="project-card__member-count">
            {project.memberCount || project.members?.length || 0} 人
          </Text>
          <Tooltip title="克隆项目">
            <Button
              type="text" size="small" icon={<CopyOutlined />}
              onClick={(e) => { e.stopPropagation(); onClone(project.id); }}
              className="project-card__action-btn"
              aria-label={`克隆 ${project.name}`}
            />
          </Tooltip>
          <Popconfirm
            title="确认删除此项目？"
            description="删除后数据将进入回收站，可在回收站中恢复。"
            onConfirm={(e) => { e?.stopPropagation(); onDelete(project.id); }}
            onCancel={(e) => e?.stopPropagation()}
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button
              type="text" size="small" danger icon={<DeleteOutlined />}
              onClick={(e) => e.stopPropagation()}
              className="project-card__action-btn"
              aria-label={`删除 ${project.name}`}
            />
          </Popconfirm>
        </Space>
      </div>
    </Card>
  );
});

ProjectCard.displayName = 'ProjectCard';

export default ProjectCard;
