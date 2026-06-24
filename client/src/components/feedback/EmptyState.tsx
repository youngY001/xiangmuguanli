import { type FC, type ReactNode } from 'react';
import { Button, Typography, Space } from 'antd';
import {
  InboxOutlined, FileTextOutlined, SearchOutlined,
  TeamOutlined, WarningOutlined, BugOutlined,
  CalendarOutlined, CheckCircleOutlined,
} from '@ant-design/icons';

const { Text } = Typography;

type EmptyPreset = 'default' | 'search' | 'task' | 'requirement' | 'defect' | 'member' | 'milestone' | 'notification';

interface EmptyStateProps {
  /** 描述文案 */
  description?: string;
  /** 标题 */
  title?: string;
  /** 预设类型 */
  preset?: EmptyPreset;
  /** 自定义图标 */
  icon?: ReactNode;
  /** 操作按钮文字 */
  actionText?: string;
  /** 操作按钮图标 */
  actionIcon?: ReactNode;
  /** 操作回调 */
  onAction?: () => void;
  /** 次要操作 */
  secondaryAction?: {
    text: string;
    onClick: () => void;
  };
  /** 容器最小高度 */
  minHeight?: number;
}

const PRESET_CONFIG: Record<EmptyPreset, { icon: ReactNode; title: string; gradient: string }> = {
  default: { icon: <InboxOutlined />, title: '暂无数据', gradient: 'linear-gradient(135deg, #0891b2, #6366f1)' },
  search: { icon: <SearchOutlined />, title: '未找到结果', gradient: 'linear-gradient(135deg, #9333ea, #a855f7)' },
  task: { icon: <CheckCircleOutlined />, title: '暂无任务', gradient: 'linear-gradient(135deg, #0891b2, #06b6d4)' },
  requirement: { icon: <FileTextOutlined />, title: '暂无需求', gradient: 'linear-gradient(135deg, #6366f1, #9333ea)' },
  defect: { icon: <BugOutlined />, title: '暂无缺陷', gradient: 'linear-gradient(135deg, #ef4444, #f97316)' },
  member: { icon: <TeamOutlined />, title: '暂无成员', gradient: 'linear-gradient(135deg, #22c55e, #10b981)' },
  milestone: { icon: <CalendarOutlined />, title: '暂无里程碑', gradient: 'linear-gradient(135deg, #d97706, #eab308)' },
  notification: { icon: <WarningOutlined />, title: '暂无通知', gradient: 'linear-gradient(135deg, #0891b2, #9333ea)' },
};

const EmptyState: FC<EmptyStateProps> = ({
  description,
  title,
  preset = 'default',
  icon,
  actionText,
  actionIcon,
  onAction,
  secondaryAction,
  minHeight = 200,
}) => {
  const config = PRESET_CONFIG[preset];
  const displayIcon = icon || config.icon;
  const displayTitle = title || config.title;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight,
        padding: 32,
      }}
    >
      <div style={{
        textAlign: 'center',
        maxWidth: 320,
        animation: 'emptyFadeIn 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
      }}>
        <div style={{
          width: 64,
          height: 64,
          borderRadius: 16,
          background: config.gradient,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px',
          fontSize: 28,
          color: '#fff',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
          opacity: 0.9,
        }}>
          {displayIcon}
        </div>
        <Text strong style={{ display: 'block', fontSize: 15, marginBottom: 4, color: 'var(--color-text, #1c1917)' }}>
          {displayTitle}
        </Text>
        <Text type="secondary" style={{ display: 'block', fontSize: 13, marginBottom: actionText ? 20 : 0, lineHeight: 1.6 }}>
          {description || '当有数据时，这里会显示相关内容'}
        </Text>
        <Space>
          {actionText && onAction && (
            <Button type="primary" icon={actionIcon} onClick={onAction} style={{ borderRadius: 8 }}>
              {actionText}
            </Button>
          )}
          {secondaryAction && (
            <Button onClick={secondaryAction.onClick} style={{ borderRadius: 8 }}>
              {secondaryAction.text}
            </Button>
          )}
        </Space>
      </div>
    </div>
  );
};

export default EmptyState;
