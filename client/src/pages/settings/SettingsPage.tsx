import { type FC, useState } from 'react';
import { Card, Form, Input, Button, Avatar, Tabs, Typography, Descriptions, Tag, Switch, Space, Spin, Divider, Table, Modal, Popconfirm, Select, Upload } from 'antd';
import { UserOutlined, LockOutlined, BellOutlined, SettingOutlined, MailOutlined, KeyOutlined, CloudDownloadOutlined, CloudUploadOutlined, DatabaseOutlined } from '@ant-design/icons';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import useAuthStore from '@/stores/authStore';
import AuthGuard from '@/components/auth/AuthGuard';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Title, Text } = Typography;

const roleLabels: Record<string, string> = {
  admin: '系统管理员',
  project_manager: '项目经理',
  developer: '开发人员',
};

const SettingsPage: FC = () => {
  const user = useAuthStore((s) => s.user);
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();

  // 获取通知偏好
  const { data: preferences, isLoading: prefLoading } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Record<string, boolean>>>('/api/users/me/preferences');
      return res.data.data;
    },
  });

  // 更新通知偏好
  const prefMutation = useMutation({
    mutationFn: async (newPrefs: Record<string, boolean>) => {
      const res = await api.put<ApiResponse<Record<string, boolean>>>('/api/users/me/preferences', newPrefs);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
    },
    onError: () => {
      toast.error('通知偏好更新失败');
    },
  });

  const handleTogglePreference = (key: string, checked: boolean) => {
    if (preferences) {
      const newPrefs = { ...preferences, [key]: checked };
      prefMutation.mutate(newPrefs, {
        onSuccess: () => {
          toast.success('通知偏好已更新');
        },
      });
    }
  };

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
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
            <Avatar size={64} icon={<UserOutlined />} style={{ backgroundColor: '#0891b2' }} />
            <div>
              <Title level={4} style={{ margin: 0 }}>{user?.username || '用户'}</Title>
              <Tag color="blue">{roleLabels[user?.role || 'developer'] || user?.role}</Tag>
            </div>
          </div>

          <Form form={profileForm} layout="vertical" initialValues={{ username: user?.username || '', email: user?.email || '' }}>
            <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
              <Input placeholder="用户名" />
            </Form.Item>
            <Form.Item name="email" label="邮箱" rules={[{ required: true, type: 'email' }]}>
              <Input placeholder="邮箱" />
            </Form.Item>
            <Form.Item>
              <AuthGuard module="SETTINGS" action="update">
                <Button type="primary" onClick={handleUpdateProfile} loading={saving}>保存修改</Button>
              </AuthGuard>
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
              <Button type="primary" onClick={handleChangePassword} loading={saving}>修改密码</Button>
            </Form.Item>
          </Form>
        </div>
      ),
    },
    {
      key: 'notifications',
      label: <span><BellOutlined /> 通知设置</span>,
      children: (
        <div style={{ maxWidth: 500 }}>
          <Title level={5}>站内通知偏好</Title>
          <Text type="secondary" style={{ marginBottom: 16, display: 'block' }}>
            以下设置控制您通过系统通知中心收到的通知类型。通知数据仍会写入数据库，仅控制是否推送到您的客户端。
          </Text>
          {prefLoading ? (
            <Spin />
          ) : (
            <Space orientation="vertical" size={16} style={{ width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>任务分配通知</Text>
                  <br />
                  <Text type="secondary">当有任务分配给您时发送通知</Text>
                </div>
                <Switch
                  checked={preferences?.taskAssigned ?? true}
                  onChange={(checked) => handleTogglePreference('taskAssigned', checked)}
                  loading={prefMutation.isPending}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>任务更新通知</Text>
                  <br />
                  <Text type="secondary">当您参与的任务有更新时发送通知</Text>
                </div>
                <Switch
                  checked={preferences?.taskUpdated ?? true}
                  onChange={(checked) => handleTogglePreference('taskUpdated', checked)}
                  loading={prefMutation.isPending}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>评论通知</Text>
                  <br />
                  <Text type="secondary">当有用户评论您参与的任务时发送通知</Text>
                </div>
                <Switch
                  checked={preferences?.commentAdded ?? true}
                  onChange={(checked) => handleTogglePreference('commentAdded', checked)}
                  loading={prefMutation.isPending}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>需求审核通知</Text>
                  <br />
                  <Text type="secondary">当您的需求通过或驳回时发送通知</Text>
                </div>
                <Switch
                  checked={preferences?.requirementReviewed ?? true}
                  onChange={(checked) => handleTogglePreference('requirementReviewed', checked)}
                  loading={prefMutation.isPending}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>提及通知</Text>
                  <br />
                  <Text type="secondary">当其他用户在任务/评论中 @您 时发送通知</Text>
                </div>
                <Switch
                  checked={preferences?.mention ?? true}
                  onChange={(checked) => handleTogglePreference('mention', checked)}
                  loading={prefMutation.isPending}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>报告生成通知</Text>
                  <br />
                  <Text type="secondary">当自动报告生成完成时发送通知</Text>
                </div>
                <Switch
                  checked={preferences?.reportGenerated ?? true}
                  onChange={(checked) => handleTogglePreference('reportGenerated', checked)}
                  loading={prefMutation.isPending}
                />
              </div>

              <Divider />
              <Title level={5}><MailOutlined /> 邮件通知偏好</Title>
              <Text type="secondary" style={{ marginBottom: 8, display: 'block' }}>
                邮件通知需要管理员在服务端配置 SMTP 后生效。若未配置，邮件发送将自动跳过。
              </Text>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>任务分配邮件</Text>
                  <br />
                  <Text type="secondary">被分配任务时发送邮件通知</Text>
                </div>
                <Switch
                  checked={preferences?.emailTaskAssigned ?? false}
                  onChange={(checked) => handleTogglePreference('emailTaskAssigned', checked)}
                  loading={prefMutation.isPending}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>评论邮件</Text>
                  <br />
                  <Text type="secondary">收到评论时发送邮件通知</Text>
                </div>
                <Switch
                  checked={preferences?.emailCommentAdded ?? false}
                  onChange={(checked) => handleTogglePreference('emailCommentAdded', checked)}
                  loading={prefMutation.isPending}
                />
              </div>
            </Space>
          )}
        </div>
      ),
    },
    {
      key: 'system',
      label: <span><SettingOutlined /> 系统信息</span>,
      children: (
        <div style={{ maxWidth: 600 }}>
          <Descriptions bordered column={1} size="small" items={[
            { key: '1', label: '系统名称', children: '项目管理系统 v1.0' },
            { key: '2', label: '技术栈', children: 'React 19 + TypeScript + Ant Design 5' },
            { key: '3', label: '后端框架', children: 'Express.js + Prisma + PostgreSQL' },
            { key: '4', label: '数据库', children: <><Tag>PostgreSQL</Tag><Tag>Prisma ORM</Tag></> },
            { key: '5', label: '文件存储', children: 'MinIO 对象存储' },
            { key: '6', label: '实时通信', children: 'Socket.IO' },
          ]} />
        </div>
      ),
    },
    {
      key: 'apiKeys',
      label: <span><KeyOutlined /> API Key</span>,
      children: <ApiKeySection />,
    },
    {
      key: 'dataManagement',
      label: <span><DatabaseOutlined /> 数据管理</span>,
      children: <DataManagementSection />,
    },
  ];

  return (
    <SystemPageLayout title="系统设置">
      <Card>
        <Tabs tabPlacement="start" items={tabItems} />
      </Card>
    </SystemPageLayout>
  );
};

// ========== API Key 管理区域组件 ==========

interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const ApiKeySection: FC = () => {
  const { message: _message } = App.useApp();
  const queryClient = useQueryClient();
  const [newKeyModalOpen, setNewKeyModalOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyResult, setNewKeyResult] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const { data: apiKeys, isLoading } = useQuery({
    queryKey: ['api-keys'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ApiKeyRecord[]>>('/api/users/me/api-keys');
      return res.data.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await api.post<ApiResponse<ApiKeyRecord & { key: string }>>('/api/users/me/api-keys', { name });
      return res.data.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      setNewKeyResult(data.key);
      setCreating(false);
    },
    onError: () => {
      toast.error('创建API Key失败');
      setCreating(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await api.put(`/api/api-keys/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      toast.success('API Key状态已更新');
    },
    onError: () => {
      toast.error('更新API Key状态失败');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/api-keys/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      toast.success('API Key已删除');
    },
    onError: () => {
      toast.error('删除API Key失败');
    },
  });

  const handleCreate = async () => {
    if (!newKeyName.trim()) {
      toast.warning('请输入Key名称');
      return;
    }
    setCreating(true);
    createMutation.mutate(newKeyName.trim());
  };

  const handleCloseModal = () => {
    setNewKeyModalOpen(false);
    setNewKeyName('');
    setNewKeyResult(null);
  };

  const handleCopyKey = () => {
    if (newKeyResult) {
      navigator.clipboard.writeText(newKeyResult);
      toast.success('API Key已复制到剪贴板');
    }
  };

  const columns: ColumnsType<ApiKeyRecord> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: 'Key前缀',
      dataIndex: 'keyPrefix',
      key: 'keyPrefix',
      render: (prefix: string) => (
        <Text code>{prefix}****</Text>
      ),
    },
    {
      title: '状态',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (active: boolean) => (
        <Tag color={active ? 'success' : 'default'}>
          {active ? '启用' : '停用'}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '最后使用',
      dataIndex: 'lastUsedAt',
      key: 'lastUsedAt',
      render: (val: string | null) =>
        val ? dayjs(val).format('YYYY-MM-DD HH:mm') : <Text type="secondary">从未使用</Text>,
    },
    {
      title: '过期时间',
      dataIndex: 'expiresAt',
      key: 'expiresAt',
      render: (val: string | null) =>
        val ? dayjs(val).format('YYYY-MM-DD HH:mm') : <Tag>永不过期</Tag>,
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: ApiKeyRecord) => (
        <Space>
          <Button
            type="link"
            size="small"
            onClick={() =>
              toggleMutation.mutate({ id: record.id, isActive: !record.isActive })
            }
            loading={toggleMutation.isPending}
          >
            {record.isActive ? '停用' : '启用'}
          </Button>
          <Popconfirm
            title="确定删除此API Key？"
            description="删除后不可恢复，使用该Key的应用将无法访问API。"
            onConfirm={() => deleteMutation.mutate(record.id)}
            okText="确定删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button
              type="link"
              size="small"
              danger
              loading={deleteMutation.isPending}
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <Title level={5} style={{ margin: 0 }}>API Key 管理</Title>
          <Text type="secondary">
            API Key 可用于第三方应用或脚本来访问项目管理器API，每个Key仅创建时显示完整内容一次。
          </Text>
        </div>
        <Button type="primary" icon={<KeyOutlined />} onClick={() => setNewKeyModalOpen(true)}>
          生成新 Key
        </Button>
      </div>

      <Table<ApiKeyRecord>
        columns={columns}
        dataSource={apiKeys || []}
        rowKey="id"
        loading={isLoading}
        pagination={false}
        size="middle"
        locale={{ emptyText: '暂无API Key' }}
      />

      {/* 创建 Key Modal */}
      <Modal
        title="生成新 API Key"
        open={newKeyModalOpen}
        onCancel={handleCloseModal}
        footer={
          newKeyResult
            ? [
                <Button key="copy" type="primary" onClick={handleCopyKey}>
                  复制 Key
                </Button>,
                <Button key="close" onClick={handleCloseModal}>
                  关闭
                </Button>,
              ]
            : [
                <Button key="cancel" onClick={handleCloseModal}>
                  取消
                </Button>,
                <Button key="create" type="primary" loading={creating} onClick={handleCreate}>
                  生成
                </Button>,
              ]
        }
        destroyOnHidden
      >
        {newKeyResult ? (
          <div>
            <Text strong style={{ color: '#cf1322' }}>
              请立即复制并安全保存此 Key，关闭后无法再次查看！
            </Text>
            <div
              style={{
                marginTop: 12,
                padding: 12,
                background: '#f5f5f5',
                borderRadius: 6,
                wordBreak: 'break-all',
                fontFamily: 'monospace',
                fontSize: 13,
              }}
            >
              {newKeyResult}
            </div>
          </div>
        ) : (
          <div>
            <Text>输入Key名称（便于识别用途）：</Text>
            <Input
              style={{ marginTop: 12 }}
              placeholder="例如：CI/CD Pipeline、自动化脚本"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              onPressEnter={handleCreate}
            />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SettingsPage;

// ========== 数据管理区域组件 ==========

interface ProjectOption {
  id: string;
  name: string;
}

const DataManagementSection: FC = () => {
  const { message: _message } = App.useApp();
  const user = useAuthStore((s) => s.user);
  const [exportProjectId, setExportProjectId] = useState<string | undefined>();
  const [importProjectId, setImportProjectId] = useState<string | undefined>();
  const [importFile, setImportFile] = useState<File | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [systemBackingUp, setSystemBackingUp] = useState(false);

  // 获取项目列表
  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectOption[]>>('/api/projects', { params: { pageSize: 100 } });
      return (res.data.data || []) as ProjectOption[];
    },
  });

  // 导出项目数据
  const handleExportProject = async () => {
    if (!exportProjectId) {
      toast.warning('请选择要导出的项目');
      return;
    }
    setExporting(true);
    try {
      const res = await api.get(`/api/projects/${exportProjectId}/backup`, {
        responseType: 'blob',
      });
      // 从 Content-Disposition 解析文件名
      const disposition = res.headers['content-disposition'];
      let filename = 'project-backup.json';
      if (disposition) {
        const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/);
        if (match) {
          filename = decodeURIComponent(match[1]);
        }
      }

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;  
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('项目数据导出成功');
    } catch {
      toast.error('导出项目数据失败');
    } finally {
      setExporting(false);
    }
  };

  // 导入项目数据
  const handleImportProject = async () => {
    if (!importProjectId) {
      toast.warning('请选择目标项目');
      return;
    }
    if (!importFile) {
      toast.warning('请选择导入的 JSON 文件');
      return;
    }

    setImporting(true);
    try {
      const text = await importFile.text();
      const json = JSON.parse(text);

      const res = await api.post(`/api/projects/${importProjectId}/restore`, json);
      if (res.data.success) {
        toast.success(`数据恢复成功！已导入: ${JSON.stringify(res.data.data?.imported)}`);
      }
      setImportFile(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || '导入项目数据失败');
    } finally {
      setImporting(false);
    }
  };

  // 全系统备份
  const handleSystemBackup = async () => {
    setSystemBackingUp(true);
    try {
      const res = await api.get('/api/system/backup', {
        responseType: 'blob',
      });
      const disposition = res.headers['content-disposition'];
      let filename = 'system-backup.json';
      if (disposition) {
        const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/);
        if (match) {
          filename = decodeURIComponent(match[1]);
        }
      }

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('全系统备份导出成功');
    } catch {
      toast.error('全系统备份失败');
    } finally {
      setSystemBackingUp(false);
    }
  };

  return (
    <div style={{ maxWidth: 700 }}>
      <Title level={5}>数据管理</Title>
      <Text type="secondary" style={{ display: 'block', marginBottom: 24 }}>
        导出项目数据用于备份，或从备份文件恢复项目数据。导入将清空目标项目的现有数据。
      </Text>

      <Divider orientation="left" plain>导出项目数据</Divider>
      <Space orientation="vertical" style={{ width: '100%' }} size={12}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Text strong>选择项目：</Text>
          <Select
            showSearch
            placeholder="选择要导出的项目"
            style={{ width: 280 }}
            value={exportProjectId}
            onChange={setExportProjectId}
            optionFilterProp="label"
            options={(projects || []).map((p) => ({
              value: p.id,
              label: p.name,
            }))}
          />
          <Button
            type="primary"
            icon={<CloudDownloadOutlined />}
            loading={exporting}
            onClick={handleExportProject}
          >
            下载
          </Button>
        </div>
      </Space>

      <Divider orientation="left" plain style={{ marginTop: 32 }}>导入项目数据</Divider>
      <Space orientation="vertical" style={{ width: '100%' }} size={12}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Text strong>目标项目：</Text>
          <Select
            showSearch
            placeholder="选择目标项目"
            style={{ width: 280 }}
            value={importProjectId}
            onChange={setImportProjectId}
            optionFilterProp="label"
            options={(projects || []).map((p) => ({
              value: p.id,
              label: p.name,
            }))}
          />
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Upload
            accept=".json"
            maxCount={1}
            beforeUpload={(file) => {
              setImportFile(file);
              return false;
            }}
            onRemove={() => setImportFile(null)}
            fileList={importFile ? [{ uid: '-1', name: importFile.name, status: 'done' } as any] : []}
          >
            <Button icon={<CloudUploadOutlined />}>选择 JSON 文件</Button>
          </Upload>
        </div>
        <Popconfirm
          title="警告"
          description="导入将清空目标项目的所有现有数据（软删除），确定要继续吗？"
          onConfirm={handleImportProject}
          okText="确认导入"
          cancelText="取消"
          okButtonProps={{ danger: true }}
        >
          <Button
            type="primary"
            danger
            icon={<CloudUploadOutlined />}
            loading={importing}
            disabled={!importFile || !importProjectId}
          >
            确认导入
          </Button>
        </Popconfirm>
      </Space>

      {/* 系统备份（仅 admin） */}
      {user?.role === 'admin' && (
        <>
          <Divider orientation="left" plain style={{ marginTop: 32 }}>系统备份</Divider>
          <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
            下载所有项目和用户列表数据（不含密码哈希）。
          </Text>
          <Button
            type="default"
            icon={<DatabaseOutlined />}
            loading={systemBackingUp}
            onClick={handleSystemBackup}
          >
            下载全系统数据
          </Button>
        </>
      )}
    </div>
  );
};