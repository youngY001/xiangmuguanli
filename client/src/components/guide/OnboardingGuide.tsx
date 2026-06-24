import React, { useState, useEffect } from 'react';
import { Tour, Button, Modal, Typography, Space, Card, Avatar } from 'antd';
import {
  ProjectOutlined,
  RocketOutlined, TeamOutlined,
  CheckOutlined, ArrowRightOutlined, SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';

const { Title, Paragraph, Text } = Typography;

const ONBOARDING_KEY = 'pm_onboarding_completed';
const ROLE_KEY = 'pm_user_role';

type UserRole = 'developer' | 'project_manager' | 'tester' | 'admin';

interface RoleOption {
  key: UserRole;
  label: string;
  description: string;
  icon: React.ReactNode;
  color: string;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    key: 'developer',
    label: '开发工程师',
    description: '关注任务分配、代码关联、进度更新',
    icon: <ThunderboltOutlined />,
    color: '#0891b2',
  },
  {
    key: 'project_manager',
    label: '项目经理',
    description: '关注项目进度、资源调配、风险预警',
    icon: <ProjectOutlined />,
    color: '#9333ea',
  },
  {
    key: 'tester',
    label: '测试工程师',
    description: '关注缺陷跟踪、测试用例、质量报告',
    icon: <SearchOutlined />,
    color: '#22c55e',
  },
  {
    key: 'admin',
    label: '系统管理员',
    description: '关注用户管理、权限配置、系统监控',
    icon: <TeamOutlined />,
    color: '#d97706',
  },
];

export default function OnboardingGuide() {
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [tourOpen, setTourOpen] = useState(false);

  useEffect(() => {
    const completed = localStorage.getItem(ONBOARDING_KEY);
    if (!completed) {
      const timer = setTimeout(() => setShowRoleModal(true), 800);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleRoleSelect = (role: UserRole) => {
    setSelectedRole(role);
    localStorage.setItem(ROLE_KEY, role);
  };

  const handleStartTour = () => {
    setShowRoleModal(false);
    localStorage.setItem(ONBOARDING_KEY, 'true');
    setTourOpen(true);
  };

  const handleSkip = () => {
    setShowRoleModal(false);
    localStorage.setItem(ONBOARDING_KEY, 'true');
  };

  const tourSteps = [
    {
      title: '欢迎使用项目管理器！',
      description: '欢迎来到项目管理器！让我们快速了解核心功能。',
      target: null,
    },
    {
      title: '智能搜索与命令面板',
      description: '按 Ctrl+K 即可快速搜索任务、需求、项目，或执行各种操作命令，大幅提升工作效率！',
      target: () => document.querySelector('.search-trigger') as HTMLElement,
    },
    {
      title: '仪表盘',
      description: '这里展示项目概览、统计数据和关键指标，一目了然掌握项目状态。',
      target: () => document.querySelector('[data-menu-id="/"]') as HTMLElement,
    },
    {
      title: '任务看板',
      description: '支持看板、列表、甘特图多种视图，拖拽操作，直观高效。',
      target: () => document.querySelector('[data-menu-id="/tasks"]') as HTMLElement,
    },
    {
      title: '通知中心',
      description: '实时接收任务变更、审批通知，支持浏览器推送和企业微信/飞书集成。',
      target: () => document.querySelector('.notification-trigger') as HTMLElement,
    },
    {
      title: '深色模式',
      description: '支持亮色/深色/跟随系统三种主题模式，保护眼睛。',
      target: () => document.querySelector('.theme-trigger') as HTMLElement,
    },
  ];

  return (
    <>
      <Modal
        open={showRoleModal}
        closable={false}
        footer={null}
        width={520}
        centered
        styles={{ body: { padding: '32px 32px 24px' } }}
      >
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16,
            background: 'linear-gradient(135deg, #0891b2, #9333ea)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px', boxShadow: '0 8px 24px rgba(8, 145, 178, 0.3)',
          }}>
            <RocketOutlined style={{ fontSize: 28, color: '#fff' }} />
          </div>
          <Title level={3} style={{ marginBottom: 4 }}>欢迎使用项目管理器</Title>
          <Paragraph type="secondary" style={{ marginBottom: 0 }}>
            选择你的角色，我们将为你定制最佳体验
          </Paragraph>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 24 }}>
          {ROLE_OPTIONS.map((role) => (
            <Card
              key={role.key}
              hoverable
              size="small"
              onClick={() => handleRoleSelect(role.key)}
              style={{
                borderColor: selectedRole === role.key ? role.color : undefined,
                background: selectedRole === role.key ? `${role.color}08` : undefined,
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              styles={{ body: { padding: '12px 14px' } }}
            >
              <Space orientation="vertical" size={4} style={{ width: '100%' }}>
                <Space>
                  <Avatar
                    size={28}
                    style={{ backgroundColor: role.color, flexShrink: 0 }}
                    icon={role.icon}
                  />
                  <Text strong style={{ fontSize: 13 }}>{role.label}</Text>
                  {selectedRole === role.key && (
                    <CheckOutlined style={{ color: role.color, fontSize: 14 }} />
                  )}
                </Space>
                <Text type="secondary" style={{ fontSize: 12, lineHeight: 1.4 }}>
                  {role.description}
                </Text>
              </Space>
            </Card>
          ))}
        </div>

        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Button type="text" onClick={handleSkip} style={{ color: '#a8a29e' }}>
            跳过引导
          </Button>
          <Button
            type="primary"
            onClick={handleStartTour}
            disabled={!selectedRole}
            icon={<ArrowRightOutlined />}
            style={{ borderRadius: 8 }}
          >
            开始体验
          </Button>
        </Space>
      </Modal>

      <Tour
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        steps={tourSteps}
        indicatorsRender={(current, total) => (
          <span style={{ fontSize: 12, color: '#a8a29e' }}>
            {current + 1} / {total}
          </span>
        )}
      />
    </>
  );
}
