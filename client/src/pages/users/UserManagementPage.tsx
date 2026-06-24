import { useState, useMemo, type FC, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Table, Button, Form, Input, Select, Tag, Space, Typography,
  Popconfirm, Avatar, Empty, Tooltip, Switch, App,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, UserOutlined,
  SafetyOutlined, KeyOutlined, InfoCircleOutlined, DownloadOutlined,
  SearchOutlined, FileExcelOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';
import AnimatedModal from '@/components/common/AnimatedModal';
import AuthGuard from '@/components/auth/AuthGuard';
import { useFormModal } from '@/hooks/useFormModal';
import SystemPageLayout from '@/components/ui/SystemPageLayout';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';
import { generateMonthlyGoalExcel } from './MonthlyGoalExport';

const { Text } = Typography;

// ---- 系统角色 Tag 颜色映射 ----
const ROLE_TAG_COLORS: Record<string, string> = {
  '超级管理员': 'red',
  '项目经理': 'blue',
  '开发工程师': 'green',
  '测试工程师': 'orange',
  '产品经理': 'purple',
  '运维工程师': 'cyan',
};

interface SystemRoleItem {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
}

interface UserRecord {
  id: string;
  username: string;
  email: string;
  employeeId: string | null;
  role: string;
  avatar: string | null;
  createdAt: string;
  updatedAt: string;
  isActive: boolean;
  departmentId: string | null;
  teamId: string | null;
  department: { id: string; name: string } | null;
  team: { id: string; name: string } | null;
  systemRoles?: Array<{
    id: string;
    systemRole: SystemRoleItem;
  }>;
}

const UserManagementPage: FC = () => {
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleUser, setRoleUser] = useState<UserRecord | null>(null);
  const [roleForm] = Form.useForm();
  const [form] = Form.useForm();
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [exportingUser, setExportingUser] = useState<string | null>(null);

  const { data: users, isLoading } = useQuery({
    queryKey: ['users-management', searchText],
    queryFn: async () => {
      const res = await api.get<ApiResponse<UserRecord[]>>('/api/users', {
        params: searchText ? { search: searchText } : undefined,
      });
      return res.data.data || [];
    },
  });

  const { data: systemRoles } = useQuery({
    queryKey: ['system-roles'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<SystemRoleItem[]>>('/api/system-roles');
      return res.data.data || [];
    },
  });

  // ---- 头像背景色：根据用户名首字符 hash ----
  const getAvatarColor = useCallback((name: string) => {
    const colors = ['#0891b2', '#52c41a', '#faad14', '#eb2f96', '#9333ea', '#13c2c2', '#fa541c', '#2f54eb'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }, []);

  // ---- 系统角色 Tag 颜色 ----
  const getRoleTagColor = useCallback((name: string, isSystem: boolean) => {
    return ROLE_TAG_COLORS[name] || (isSystem ? 'blue' : 'geekblue');
  }, []);

  // ---- 客户端筛选：状态 + 角色 ----
  const filteredUsers = useMemo(() => {
    let result = users || [];
    if (statusFilter !== 'all') {
      result = result.filter(u => statusFilter === 'active' ? u.isActive : !u.isActive);
    }
    if (roleFilter !== 'all') {
      result = result.filter(u => u.systemRoles?.some(sr => sr.systemRole.id === roleFilter));
    }
    return result;
  }, [users, statusFilter, roleFilter]);

  const createMutation = useMutation({
    mutationFn: async (values: { username: string; email: string; employeeId?: string; password: string }) => {
      const res = await api.post<ApiResponse<UserRecord>>('/api/users', values);
      return res.data.data;
    },
    onSuccess: (_, variables) => {
      toast.success('用户创建成功，请为其分配系统角色');
      setModalOpen(false);
      form.resetFields();

      if (variables.username) {
        setTimeout(() => {
          const newUser = users?.find(u => u.username === variables.username);
          if (newUser) handleAssignRole(newUser);
        }, 300);
      }

      queryClient.invalidateQueries({ queryKey: ['users-management'] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || '创建用户失败');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...values }: { id: string; username?: string; email?: string; employeeId?: string; password?: string; isActive?: boolean }) => {
      const res = await api.put<ApiResponse<UserRecord>>(`/api/users/${id}`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('用户更新成功');
      setModalOpen(false);
      setEditingUser(null);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['users-management'] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || '更新用户失败');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/users/${id}`);
    },
    onSuccess: () => {
      toast.success('用户已删除');
      queryClient.invalidateQueries({ queryKey: ['users-management'] });
    },
    onError: () => {
      toast.error('删除用户失败');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await api.put(`/api/users/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-management'] });
      toast.success('用户状态已更新');
    },
  });

  const handleToggleActive = useCallback((id: string, isActive: boolean) => {
    toggleActiveMutation.mutate({ id, isActive });
  }, [toggleActiveMutation]);

  const assignRoleMutation = useMutation({
    mutationFn: async ({ userId, systemRoleIds }: { userId: string; systemRoleIds: string[] }) => {
      const res = await api.put(`/api/system-roles/${userId}/system-roles`, { systemRoleIds });
      return res.data;
    },
    onSuccess: () => {
      toast.success('系统角色分配成功');
      setRoleModalOpen(false);
      setRoleUser(null);
      roleForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['users-management'] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || '分配系统角色失败');
    },
  });

  const handleCreate = () => {
    setEditingUser(null);
    form.resetFields();
    setModalOpen(true);
  };

  const handleEdit = (user: UserRecord) => {
    setEditingUser(user);
    form.setFieldsValue({
      username: user.username,
      email: user.email,
      employeeId: user.employeeId,
    });
    setModalOpen(true);
  };

  const handleAssignRole = (user: UserRecord) => {
    setRoleUser(user);
    const currentRoleIds = user.systemRoles?.map(ur => ur.systemRole.id) || [];
    roleForm.setFieldsValue({ systemRoleIds: currentRoleIds });
    setRoleModalOpen(true);
  };

  const handleExportMonthlyGoal = async (user: UserRecord) => {
    try {
      setExportingUser(user.id);
      const now = dayjs();
      const res = await api.get<ApiResponse<any>>('/api/users/monthly-goals', {
        params: {
          userId: user.id,
          year: now.year(),
          month: now.month() + 1,
        },
      });
      
      if (res.data.success && res.data.data) {
        await generateMonthlyGoalExcel({
          data: res.data.data,
          department: user.department?.name || 'IT中心',
        });
        toast.success('月度目标导出成功');
      } else {
        toast.error('获取月度目标数据失败');
      }
    } catch (error) {
      if (!import.meta.env.PROD) console.error('导出月度目标失败:', error);
      toast.error('导出月度目标失败');
    } finally {
      setExportingUser(null);
    }
  };

  const handleRoleSubmit = async () => {
    try {
      const values = await roleForm.validateFields();
      if (roleUser) {
        assignRoleMutation.mutate({ userId: roleUser.id, systemRoleIds: values.systemRoleIds || [] });
      }
    } catch (_err) {
      // 表单校验失败由 Ant Design Form 自动展示提示，无需额外处理
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const cleanEmail = values.email?.trim() || '';
      const cleanEmployeeId = values.employeeId?.trim() || '';

      if (editingUser) {
        const payload: Record<string, string | boolean> = {};
        if (values.username !== editingUser.username) payload.username = values.username;
        if (cleanEmail !== (editingUser.email || '')) payload.email = cleanEmail;
        if (cleanEmployeeId !== (editingUser.employeeId || '')) payload.employeeId = cleanEmployeeId;
        if (values.password) payload.password = values.password;
        updateMutation.mutate({ id: editingUser.id, ...payload });
      } else {
        createMutation.mutate({
          username: values.username,
          email: cleanEmail,
          employeeId: cleanEmployeeId || undefined,
          password: values.password,
        });
      }
    } catch (_err) {
      // 表单校验失败由 Ant Design Form 自动展示提示，无需额外处理
    }
  };

  const handleClose = () => {
    setModalOpen(false);
    setEditingUser(null);
    form.resetFields();
  };

  const handleRoleClose = () => {
    setRoleModalOpen(false);
    setRoleUser(null);
    roleForm.resetFields();
  };

  const { handleValuesChange, handleCancel, shortcutHint } = useFormModal({
    modal,
    form,
    open: modalOpen,
    isEdit: !!editingUser,
    onSubmit: handleSubmit,
    onClose: handleClose,
  });

  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '用户导出',
    columns: [
      { key: 'username', title: '用户名', transform: (val) => String(val || '') },
      { key: 'email', title: '邮箱', transform: (val) => String(val || '') },
      { key: 'employeeId', title: '工号', transform: (val) => String(val || '-') },
      { key: 'department', title: '部门', transform: (val) => (val as { name: string } | null)?.name || '-' },
      { key: 'team', title: '团队', transform: (val) => (val as { name: string } | null)?.name || '-' },
      { key: 'systemRoles', title: '系统角色', transform: (val) => {
        const roles = val as Array<{ systemRole: { name: string } }>;
        return roles?.map(r => r.systemRole?.name).join(';') || '未分配';
      }},
      { key: 'isActive', title: '状态', transform: (val) => val ? '启用' : '已禁用' },
      { key: 'avatar', title: '头像', transform: (val) => val ? '已设置' : '未设置' },
      { key: 'createdAt', title: '创建时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '' },
      { key: 'id', title: '用户ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'username', title: '用户名', checked: true, group: '基本信息' },
      { key: 'email', title: '邮箱', checked: true, group: '基本信息' },
      { key: 'employeeId', title: '工号', checked: true, group: '基本信息' },
      { key: 'department', title: '部门', checked: true, group: '组织' },
      { key: 'team', title: '团队', checked: true, group: '组织' },
      { key: 'systemRoles', title: '系统角色', checked: true, group: '权限' },
      { key: 'isActive', title: '状态', checked: true, group: '基本信息' },
      { key: 'avatar', title: '头像', checked: false, group: '详细信息' },
      { key: 'createdAt', title: '创建时间', checked: true, group: '时间' },
      { key: 'id', title: '用户ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总用户数': data.length,
      '启用': data.filter(d => d.isActive).length,
      '已禁用': data.filter(d => !d.isActive).length,
    }),
  });

  const columns: ColumnsType<UserRecord> = [
    {
      title: '用户',
      key: 'user',
      width: 200,
      render: (_: unknown, record: UserRecord) => (
        <Space>
          <Avatar
            icon={<UserOutlined />}
            src={record.avatar}
            style={record.avatar ? undefined : { backgroundColor: getAvatarColor(record.username) }}
          >
            {record.username?.charAt(0)?.toUpperCase()}
          </Avatar>
          <div>
            <Text strong>{record.username}</Text>
            {!record.isActive && (
              <Tag color="default" style={{ fontSize: 10, marginLeft: 4 }}>已禁用</Tag>
            )}
            <br />
            <Text type="secondary" style={{ fontSize: 12 }}>{record.email}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: '工号',
      dataIndex: 'employeeId',
      key: 'employeeId',
      width: 100,
      render: (val: string | null) => val || '-',
    },
    {
      title: '部门',
      key: 'department',
      width: 120,
      render: (_: unknown, record: UserRecord) => record.department?.name || '-',
    },
    {
      title: '团队',
      key: 'team',
      width: 120,
      render: (_: unknown, record: UserRecord) => record.team?.name || '-',
    },
    {
      title: '系统角色',
      key: 'systemRoles',
      width: 220,
      render: (_: unknown, record: UserRecord) => {
        const roles = record.systemRoles || [];
        if (roles.length === 0) {
          return (
            <Space>
              <Text type="warning" style={{ fontSize: 12 }}>未分配</Text>
              <Tooltip title="该用户没有任何系统角色，无法访问任何功能模块">
                <InfoCircleOutlined style={{ color: '#faad14' }} />
              </Tooltip>
            </Space>
          );
        }
        return (
          <Space size={4} wrap>
            {roles.map(ur => (
              <Tag key={ur.systemRole.id} color={getRoleTagColor(ur.systemRole.name, ur.systemRole.isSystem)} style={{ fontSize: 11 }}>
                {ur.systemRole.name}
              </Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'isActive',
      key: 'isActive',
      width: 80,
      render: (val: boolean, record: UserRecord) => (
        <Switch
          checked={val !== false}
          size="small"
          onChange={(checked) => handleToggleActive(record.id, checked)}
        />
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 280,
      render: (_: unknown, record: UserRecord) => (
        <AuthGuard module="USER_MANAGEMENT" action="update">
          <Space>
            <Tooltip title="导出月度目标">
              <Button
                type="link"
                size="small"
                icon={<FileExcelOutlined />}
                loading={exportingUser === record.id}
                onClick={() => handleExportMonthlyGoal(record)}
              >
                月度目标
              </Button>
            </Tooltip>
            <Tooltip title="分配系统角色">
              <Button
                type="link"
                size="small"
                icon={<KeyOutlined />}
                onClick={() => handleAssignRole(record)}
              >
                权限
              </Button>
            </Tooltip>
            <Tooltip title="编辑用户">
              <Button
                type="link"
                size="small"
                icon={<EditOutlined />}
                onClick={() => handleEdit(record)}
              >
                编辑
              </Button>
            </Tooltip>
            <Popconfirm
              title="确认删除此用户？"
              description="删除后该用户的所有数据将被清除"
              onConfirm={() => deleteMutation.mutate(record.id)}
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
            >
              <Tooltip title="删除用户">
                <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                  删除
                </Button>
              </Tooltip>
            </Popconfirm>
          </Space>
        </AuthGuard>
      ),
    },
  ];

  return (
    <SystemPageLayout
      title="用户管理"
      subtitle="管理系统用户，通过系统角色控制权限访问"
      extra={
        <Space>
          <Button icon={<DownloadOutlined />} onClick={triggerExport}>导出</Button>
          <AuthGuard module="USER_MANAGEMENT" action="create">
            <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
              创建用户
            </Button>
          </AuthGuard>
        </Space>
      }
    >
      <Card>
        <Space style={{ marginBottom: 16 }} wrap>
          <Input.Search
            placeholder="搜索用户名/邮箱/工号"
            allowClear
            prefix={<SearchOutlined />}
            style={{ width: 280 }}
            onSearch={(value) => setSearchText(value)}
            onChange={(e) => { if (!e.target.value) setSearchText(''); }}
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 120 }}
            options={[
              { value: 'all', label: '全部状态' },
              { value: 'active', label: '启用' },
              { value: 'disabled', label: '已禁用' },
            ]}
          />
          <Select
            value={roleFilter}
            onChange={setRoleFilter}
            style={{ width: 160 }}
            placeholder="按角色筛选"
            allowClear
            options={[
              { value: 'all', label: '全部角色' },
              ...(systemRoles || []).map(r => ({ value: r.id, label: r.name })),
            ]}
          />
        </Space>
        <Table<UserRecord>
          columns={columns}
          dataSource={filteredUsers}
          rowKey="id"
          loading={isLoading}
          pagination={{
            pageSize: 20,
            showSizeChanger: true,
            showQuickJumper: true,
            pageSizeOptions: ['10', '20', '50', '100'],
            showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条，共 ${total} 位用户`,
          }}
          locale={{ emptyText: <Empty description="暂无用户" /> }}
        />
      </Card>

      <AnimatedModal
        title={editingUser ? '编辑用户' : '创建用户'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={handleCancel}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        okText={editingUser ? '保存' : '创建'}
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ margin: '-8px 0', textAlign: 'right' }}>
          {shortcutHint && (
            <Text type="secondary" style={{ fontSize: 12 }}>{shortcutHint}</Text>
          )}
        </div>
        <Form form={form} layout="vertical" style={{ marginTop: 16 }} onValuesChange={handleValuesChange}>
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input placeholder="用户名" />
          </Form.Item>
          <Form.Item
            name="email"
            label="邮箱"
            rules={[
              { type: 'email', message: '请输入有效的邮箱地址' },
              { required: false },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value && !getFieldValue('employeeId')) {
                    return Promise.reject(new Error('邮箱和工号至少填写一项'));
                  }
                  return Promise.resolve();
                },
              }),
            ]}
          >
            <Input placeholder="邮箱地址（选填）" />
          </Form.Item>
          <Form.Item
            name="employeeId"
            label="工号"
            rules={[
              { required: false },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value && !getFieldValue('email')) {
                    return Promise.reject(new Error('邮箱和工号至少填写一项'));
                  }
                  return Promise.resolve();
                },
              }),
            ]}
          >
            <Input placeholder="工号（选填）" />
          </Form.Item>
          <Form.Item
            name="password"
            label={editingUser ? '新密码（留空则不修改）' : '密码'}
            rules={editingUser ? [] : [{ required: true, min: 6, message: '密码至少6位' }]}
          >
            <Input.Password placeholder="密码" />
          </Form.Item>
          {!editingUser && (
            <div style={{ padding: '8px 12px', background: 'var(--color-bg-orange)', borderRadius: 6, border: '1px solid #ffd591' }}>
              <Text type="warning" style={{ fontSize: 12 }}>
                创建后请为用户分配系统角色，否则用户将无法访问任何功能。
              </Text>
            </div>
          )}
        </Form>
      </AnimatedModal>

      <AnimatedModal
        title={
          <Space>
            <SafetyOutlined />
            <span>分配系统角色 - {roleUser?.username}</span>
          </Space>
        }
        open={roleModalOpen}
        onOk={handleRoleSubmit}
        onCancel={handleRoleClose}
        confirmLoading={assignRoleMutation.isPending}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
        width={480}
      >
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary">
            系统角色是用户权限的唯一来源。选择角色后，用户将自动获得该角色包含的所有功能模块访问权限。
          </Text>
        </div>
        <Form form={roleForm} layout="vertical">
          <Form.Item
            name="systemRoleIds"
            label="选择系统角色"
          >
            <Select
              mode="multiple"
              placeholder="请选择系统角色"
              options={(systemRoles || []).map(role => ({
                value: role.id,
                label: (
                  <Space>
                    <span>{role.name}</span>
                    {role.isSystem && <Tag color="orange" style={{ fontSize: 10, lineHeight: '16px' }}>预设</Tag>}
                  </Space>
                ),
              }))}
              optionFilterProp="label"
            />
          </Form.Item>
        </Form>
        {roleUser?.systemRoles && roleUser.systemRoles.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              当前角色：{roleUser.systemRoles.map(ur => ur.systemRole.name).join('、')}
            </Text>
          </div>
        )}
      </AnimatedModal>

      <Form form={form} style={{ display: 'none' }} />

      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)((users || []) as unknown as Record<string, unknown>[], [])}
        totalCount={(users || []).length}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </SystemPageLayout>
  );
};

export default UserManagementPage;
