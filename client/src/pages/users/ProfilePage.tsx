import { type FC, useState } from 'react';
import {
  Card, Form, Input, Button, Avatar, Tabs, Typography, Tag, Space, Spin, Empty,
Row, Col, Statistic,
} from 'antd';
import {
  UserOutlined, LockOutlined, ClockCircleOutlined,
  CheckCircleOutlined, ProjectOutlined, MailOutlined, IdcardOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import useAuthStore from '@/stores/authStore';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage, extractDataWithDefault } from '@/utils/apiHelpers';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

const roleLabels: Record<string, string> = {
  admin: '系统管理员',
  project_manager: '项目经理',
  developer: '开发人员',
};

// ============ 统计卡片 ============

interface ProfileStats {
  assignedTasks: number;
  completedTasks: number;
  totalHours: number;
  activeProjects: number;
}

const StatsCards: FC<{ stats: ProfileStats; loading: boolean }> = ({ stats, loading }) => (
  <Row gutter={16} style={{ marginBottom: 24 }}>
    <Col xs={12} sm={6}>
      <Card size="small" loading={loading}>
        <Statistic
          title="分配任务"
          value={stats.assignedTasks}
          prefix={<ProjectOutlined />}
          styles={{ content: { color: '#0891b2' } }}
        />
      </Card>
    </Col>
    <Col xs={12} sm={6}>
      <Card size="small" loading={loading}>
        <Statistic
          title="已完成"
          value={stats.completedTasks}
          suffix={`/ ${stats.assignedTasks}`}
          prefix={<CheckCircleOutlined />}
          styles={{ content: { color: '#52c41a' } }}
        />
      </Card>
    </Col>
    <Col xs={12} sm={6}>
      <Card size="small" loading={loading}>
        <Statistic
          title="总工时"
          value={stats.totalHours}
          suffix="h"
          prefix={<ClockCircleOutlined />}
          styles={{ content: { color: '#fa8c16' } }}
        />
      </Card>
    </Col>
    <Col xs={12} sm={6}>
      <Card size="small" loading={loading}>
        <Statistic
          title="参与项目"
          value={stats.activeProjects}
          prefix={<ProjectOutlined />}
          styles={{ content: { color: '#9333ea' } }}
        />
      </Card>
    </Col>
  </Row>
);

// ============ 活动日志 ============

interface ActivityItem {
  id: string;
  action: string;
  entityType: string;
  entityName: string | null;
  createdAt: string;
}

const RecentActivities: FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['my-activities'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ActivityItem[]>>('/api/users/me/activities');
      return extractDataWithDefault(res, [] as ActivityItem[]);
    },
  });

  const actionLabels: Record<string, { color: string; label: string }> = {
    CREATE: { color: 'green', label: '创建' },
    UPDATE: { color: 'blue', label: '更新' },
    DELETE: { color: 'red', label: '删除' },
    APPROVE: { color: 'gold', label: '审批' },
    REJECT: { color: 'red', label: '驳回' },
    RESTORE: { color: 'cyan', label: '恢复' },
  };

  const entityLabels: Record<string, string> = {
    task: '任务',
    requirement: '需求',
    project: '项目',
    milestone: '里程碑',
    sprint: 'Sprint',
  };

  return (
    <Card title="最近活动" style={{ marginTop: 16 }}>
      <Spin spinning={isLoading}>
        {(data || []).length === 0 ? (
          <Empty description="暂无活动记录" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <div>
            {(data || []).map((item: ActivityItem) => {
              const actionCfg = actionLabels[item.action] || { color: 'default', label: item.action };
              return (
                <div
                  key={item.id}
                  style={{ padding: '12px 0', borderBottom: '1px solid #f0f0f0' }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flexShrink: 0 }}>
                      <Tag color={actionCfg.color} style={{ margin: 0 }}>
                        {actionCfg.label}
                      </Tag>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 500 }}>
                        <Text>
                          {actionCfg.label}了{entityLabels[item.entityType] || item.entityType}
                          {item.entityName && <Text strong> &quot;{item.entityName}&quot;</Text>}
                        </Text>
                      </div>
                      <div style={{ color: '#8c8c8c', fontSize: 12 }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}
                        </Text>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Spin>
    </Card>
  );
};

// ============ 主页面 ============

const ProfilePage: FC = () => {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [saving, setSaving] = useState(false);

  // 获取统计数据
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['my-stats'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProfileStats>>('/api/users/me/stats');
      return extractDataWithDefault(res, { assignedTasks: 0, completedTasks: 0, totalHours: 0, activeProjects: 0 });
    },
  });

  const handleUpdateProfile = async () => {
    try {
      const values = await profileForm.validateFields();
      setSaving(true);
      await api.put('/api/users/me/profile', values);
      toast.success('个人资料更新成功');
      queryClient.invalidateQueries({ queryKey: ['current-user'] });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || '更新失败');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    try {
      const values = await passwordForm.validateFields();
      if (values.newPassword !== values.confirmPassword) {
        toast.error('两次输入的新密码不一致');
        return;
      }
      setSaving(true);
      await api.put('/api/users/me/password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      toast.success('密码修改成功');
      passwordForm.resetFields();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || '密码修改失败');
    } finally {
      setSaving(false);
    }
  };

  const tabItems = [
    {
      key: 'profile',
      label: <span><UserOutlined /> 个人资料</span>,
      children: (
        <div style={{ maxWidth: 500 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 32 }}>
            <Avatar size={80} icon={<UserOutlined />} style={{ backgroundColor: '#0891b2', fontSize: 32 }} />
            <div>
              <Title level={3} style={{ margin: 0 }}>{user?.username || '用户'}</Title>
              <Space style={{ marginTop: 4 }}>
                <Tag color="blue">{roleLabels[user?.role || 'developer'] || user?.role}</Tag>
                {user?.email && (
                  <Tag icon={<MailOutlined />}>{user.email}</Tag>
                )}
                {user?.employeeId && (
                  <Tag icon={<IdcardOutlined />}>{user.employeeId}</Tag>
                )}
              </Space>
            </div>
          </div>

          <Form form={profileForm} layout="vertical" initialValues={{
            username: user?.username || '',
            email: user?.email || '',
            employeeId: user?.employeeId || '',
          }}>
            <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
              <Input placeholder="用户名" />
            </Form.Item>
            <Form.Item name="email" label="邮箱" rules={[{ type: 'email', message: '请输入有效邮箱' }]}>
              <Input placeholder="邮箱（选填）" />
            </Form.Item>
            <Form.Item name="employeeId" label="工号">
              <Input placeholder="工号（选填）" />
            </Form.Item>
            <Form.Item>
              <Button type="primary" onClick={handleUpdateProfile} loading={saving}>
                保存修改
              </Button>
            </Form.Item>
          </Form>
        </div>
      ),
    },
    {
      key: 'password',
      label: <span><LockOutlined /> 修改密码</span>,
      children: (
        <div style={{ maxWidth: 400 }}>
          <Form form={passwordForm} layout="vertical">
            <Form.Item name="currentPassword" label="当前密码" rules={[{ required: true, message: '请输入当前密码' }]}>
              <Input.Password placeholder="请输入当前密码" />
            </Form.Item>
            <Form.Item name="newPassword" label="新密码" rules={[{ required: true, min: 6, message: '密码至少 6 位' }]}>
              <Input.Password placeholder="请输入新密码" />
            </Form.Item>
            <Form.Item name="confirmPassword" label="确认新密码" rules={[{ required: true, message: '请再次输入新密码' }]}>
              <Input.Password placeholder="请再次输入新密码" />
            </Form.Item>
            <Form.Item>
              <Button type="primary" onClick={handleChangePassword} loading={saving}>
                修改密码
              </Button>
            </Form.Item>
          </Form>
        </div>
      ),
    },
  ];

  return (
    <div>
      <Title level={3} style={{ marginBottom: 24 }}>个人中心</Title>

      <StatsCards stats={stats || { assignedTasks: 0, completedTasks: 0, totalHours: 0, activeProjects: 0 }} loading={statsLoading} />

      <Card>
        <Tabs tabPlacement="start" items={tabItems} style={{ minHeight: 350 }} />
      </Card>

      <RecentActivities />
    </div>
  );
};

export default ProfilePage;