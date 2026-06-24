import { useState, useEffect, useCallback, useMemo, type FC, memo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Table, Button, Modal, Select, Space, Typography, Tag, Avatar, Popconfirm, Empty, Badge,
  Card, Form, Input, Checkbox, Divider, Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, DeleteOutlined, UserOutlined, TeamOutlined,
  SafetyOutlined, EditOutlined,
  FolderOpenOutlined, FileTextOutlined, ClockCircleOutlined, BugOutlined,
  WarningOutlined, DollarOutlined, ThunderboltOutlined, CalendarOutlined,
  ExportOutlined, SettingOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';

const { Text } = Typography;

const roleLabels: Record<string, string> = {
  admin: '管理员',
  project_manager: '项目经理',
  developer: '开发者',
};

const roleColors: Record<string, string> = {
  admin: 'red',
  project_manager: 'blue',
  developer: 'green',
};

const PERMISSION_GROUPS: Array<{
  key: string;
  label: string;
  icon: React.ReactNode;
  color: string;
  permissions: string[];
}> = [
  {
    key: 'project', label: '项目管理', icon: <FolderOpenOutlined />, color: '#0891b2',
    permissions: ['create_project', 'update_project', 'delete_project', 'manage_members', 'manage_roles'],
  },
  {
    key: 'task', label: '任务管理', icon: <FileTextOutlined />, color: '#9333ea',
    permissions: ['create_task', 'update_task', 'delete_task', 'assign_task', 'manage_task_tags'],
  },
  {
    key: 'requirement', label: '需求管理', icon: <FileTextOutlined />, color: '#13c2c2',
    permissions: ['create_requirement', 'update_requirement', 'delete_requirement', 'review_requirement'],
  },
  {
    key: 'milestone_sprint', label: '里程碑 & Sprint', icon: <ThunderboltOutlined />, color: '#faad14',
    permissions: ['manage_milestone', 'manage_sprint'],
  },
  {
    key: 'wiki_file', label: 'Wiki & 文件', icon: <FileTextOutlined />, color: '#52c41a',
    permissions: ['view_wiki', 'create_wiki', 'edit_wiki', 'delete_wiki', 'upload_file', 'download_file', 'view_file'],
  },
  {
    key: 'time_approval', label: '工时 & 审批', icon: <ClockCircleOutlined />, color: '#eb2f96',
    permissions: ['log_time', 'approve_time', 'approve_requirement'],
  },
  {
    key: 'quality', label: '质量 (缺陷/测试)', icon: <BugOutlined />, color: '#fa541c',
    permissions: ['create_defect', 'update_defect', 'delete_defect', 'manage_test_plan', 'execute_test'],
  },
  {
    key: 'risk_release', label: '风险 & 发布', icon: <WarningOutlined />, color: '#ff4d4f',
    permissions: ['manage_risk', 'manage_release'],
  },
  {
    key: 'budget', label: '预算成本', icon: <DollarOutlined />, color: '#1890ff',
    permissions: ['view_budget', 'manage_budget'],
  },
  {
    key: 'discussion', label: '讨论 & 日历', icon: <CalendarOutlined />, color: '#9254de',
    permissions: ['create_discussion', 'manage_discussion', 'view_calendar'],
  },
  {
    key: 'report_okr', label: '报告 & OKR', icon: <ExportOutlined />, color: '#36cfc9',
    permissions: ['create_report', 'manage_report_template', 'manage_okr'],
  },
  {
    key: 'member_invite', label: '成员 & 邀请', icon: <TeamOutlined />, color: '#597ef7',
    permissions: ['invite_member', 'remove_member'],
  },
  {
    key: 'system', label: '系统 & 工作流', icon: <SettingOutlined />, color: '#8c8c8c',
    permissions: ['manage_workflow', 'manage_notification', 'view_audit_log'],
  },
];

const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions);

const PERMISSION_LABELS: Record<string, string> = {
  'create_project': '创建项目', 'update_project': '编辑项目', 'delete_project': '删除项目',
  'manage_members': '管理成员', 'manage_roles': '管理角色',
  'create_task': '创建任务', 'update_task': '编辑任务', 'delete_task': '删除任务',
  'assign_task': '分配任务', 'manage_task_tags': '管理标签',
  'create_requirement': '创建需求', 'update_requirement': '编辑需求',
  'delete_requirement': '删除需求', 'review_requirement': '审核需求',
  'manage_milestone': '管理里程碑', 'manage_sprint': '管理Sprint',
  'view_wiki': '查看Wiki', 'create_wiki': '创建Wiki', 'edit_wiki': '编辑Wiki', 'delete_wiki': '删除Wiki',
  'upload_file': '上传文件', 'download_file': '下载文件', 'view_file': '查看文件',
  'log_time': '记录工时', 'approve_time': '审批工时', 'approve_requirement': '审批需求',
  'create_defect': '创建缺陷', 'update_defect': '编辑缺陷', 'delete_defect': '删除缺陷',
  'manage_test_plan': '管理测试计划', 'execute_test': '执行测试',
  'manage_risk': '管理风险', 'manage_release': '管理发布',
  'view_budget': '查看预算', 'manage_budget': '管理预算',
  'create_discussion': '创建讨论', 'manage_discussion': '管理讨论', 'view_calendar': '查看日历',
  'create_report': '创建报告', 'manage_report_template': '管理模板', 'manage_okr': '管理OKR',
  'invite_member': '邀请成员', 'remove_member': '移除成员',
  'manage_workflow': '管理工作流', 'manage_notification': '管理通知', 'view_audit_log': '查看审计日志',
};

interface MemberRecord {
  id: string; userId: string; role: string;
  user: { id: string; username: string; avatar: string | null; email: string; role: string; };
  customRole: { id: string; name: string; permissions: string[]; } | null;
}

interface UserOption {
  id: string; username: string; email: string; avatar: string | null; role: string;
}

interface CustomRoleDetail {
  id: string; name: string; permissions: string[]; memberCount: number;
}

interface Props { projectId: string; }

function RolePermissionModal({
  open, editingRole, onClose, onSave, saving,
}: {
  open: boolean;
  editingRole: CustomRoleDetail | null;
  onClose: () => void;
  onSave: (values: { name: string; permissions: string[] }) => void;
  saving: boolean;
}) {
  const [form] = Form.useForm();
  const [selectedPerms, setSelectedPerms] = useState<string[]>(editingRole?.permissions || []);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open) {
      setSelectedPerms(editingRole?.permissions || []);
      form.setFieldsValue({ name: editingRole?.name || '', permissions: editingRole?.permissions || [] });
      setCollapsedGroups(new Set());
    }
  }, [open, editingRole]);

  const handleTogglePerm = useCallback((perm: string, checked: boolean) => {
    setSelectedPerms((prev) => checked ? [...prev, perm] : prev.filter((p) => p !== perm));
  }, []);

  const handleToggleGroup = useCallback((groupKey: string, checked: boolean) => {
    const group = PERMISSION_GROUPS.find((g) => g.key === groupKey);
    if (!group) return;
    const groupPerms = group.permissions;
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      groupPerms.forEach((p) => { if (checked) next.add(p); else next.delete(p); });
      return [...next];
    });
  }, []);

  const handleToggleAll = useCallback((checked: boolean) => {
    setSelectedPerms(checked ? [...ALL_PERMISSIONS] : []);
  }, []);

  const isGroupAllSelected = useCallback((groupKey: string) => {
    const group = PERMISSION_GROUPS.find((g) => g.key === groupKey);
    if (!group) return false;
    return group.permissions.every((p) => selectedPerms.includes(p));
  }, [selectedPerms]);

  const isGroupPartiallySelected = useCallback((groupKey: string) => {
    const group = PERMISSION_GROUPS.find((g) => g.key === groupKey);
    if (!group) return false;
    const selectedCount = group.permissions.filter((p) => selectedPerms.includes(p)).length;
    return selectedCount > 0 && selectedCount < group.permissions.length;
  }, [selectedPerms]);

  const isAllSelected = ALL_PERMISSIONS.length > 0 && ALL_PERMISSIONS.every((p) => selectedPerms.includes(p));

  const toggleCollapse = useCallback((key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, []);

  const totalSelected = selectedPerms.length;
  const totalCount = ALL_PERMISSIONS.length;

  const handleSubmit = useCallback(() => {
    form.validateFields().then(({ name }) => {
      onSave({ name, permissions: selectedPerms });
    });
  }, [form, onSave, selectedPerms]);

  return (
    <Modal
      title={editingRole ? '编辑角色' : '新建角色'}
      open={open}
      onOk={handleSubmit}
      onCancel={onClose}
      confirmLoading={saving}
      okText="保存"
      cancelText="取消"
      width={640}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
        <Form.Item name="name" label="角色名称" rules={[{ required: true, message: '请输入角色名称' }]}>
          <Input placeholder="例如：前端开发工程师、质量负责人" />
        </Form.Item>
      </Form>

      <div style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text strong style={{ fontSize: 14 }}>权限配置</Text>
          <Space size={16}>
            <Text type="secondary" style={{ fontSize: 13 }}>
              已选 <Text strong style={{ color: '#0891b2' }}>{totalSelected}</Text> / {totalCount} 项
            </Text>
            <Checkbox
              checked={isAllSelected}
              indeterminate={totalSelected > 0 && !isAllSelected}
              onChange={(e) => handleToggleAll(e.target.checked)}
            >
              全选
            </Checkbox>
          </Space>
        </div>
        <Divider style={{ marginTop: 0, marginRight: 0, marginBottom: 12, marginLeft: 0 }} />
      </div>

      <div style={{ maxHeight: 420, overflowY: 'auto', paddingRight: 4 }} className="custom-scrollbar">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {PERMISSION_GROUPS.map((group) => {
            const allSel = isGroupAllSelected(group.key);
            const partial = isGroupPartiallySelected(group.key);
            const collapsed = collapsedGroups.has(group.key);
            const selCount = group.permissions.filter((p) => selectedPerms.includes(p)).length;

            return (
              <Card
                key={group.key}
                size="small"
                styles={{ header: { padding: '6px 12px', minHeight: 'auto' }, body: { padding: collapsed ? '0 12px' : '8px 12px 12px' } }}
                title={
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Space size={6}>
                      <span style={{ color: group.color }}>{group.icon}</span>
                      <Text strong style={{ fontSize: 13 }}>{group.label}</Text>
                      <Tag style={{ marginLeft: 2, fontSize: 11, padding: '0 4px', lineHeight: '18px' }} color={selCount === group.permissions.length ? 'processing' : 'default'}>
                        {selCount}/{group.permissions.length}
                      </Tag>
                    </Space>
                    <Space size={4}>
                      <Checkbox
                        checked={allSel}
                        indeterminate={partial && !allSel}
                        onChange={(e) => handleToggleGroup(group.key, e.target.checked)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <Button
                        type="text"
                        size="small"
                        icon={collapsed ? undefined : undefined}
                        onClick={(e) => { e.stopPropagation(); toggleCollapse(group.key); }}
                        style={{ padding: '0 2px', height: 20, width: 20 }}
                      >
                        {collapsed ? '▶' : '▼'}
                      </Button>
                    </Space>
                  </div>
                }
                style={{
                  borderRadius: 8,
                  borderLeft: `3px solid ${group.color}`,
                  transition: 'box-shadow 0.2s',
                }}
                hoverable
              >
                {!collapsed && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {group.permissions.map((perm) => (
                      <Checkbox
                        key={perm}
                        checked={selectedPerms.includes(perm)}
                        onChange={(e) => handleTogglePerm(perm, e.target.checked)}
                        style={{ margin: 0, fontSize: 13 }}
                      >
                        {PERMISSION_LABELS[perm] || perm}
                      </Checkbox>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

const MemberTab: FC<Props> = ({ projectId }) => {
  const queryClient = useQueryClient();
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [assigningUserId, setAssigningUserId] = useState<string | null>(null);
  const [rolePanelOpen, setRolePanelOpen] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<CustomRoleDetail | null>(null);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickRoleName, setQuickRoleName] = useState('');

  const { data: members, isLoading } = useQuery({
    queryKey: ['project-members-roles', projectId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<MemberRecord[]>>(`/api/projects/${projectId}/members`);
      return res.data.data || [];
    },
    enabled: !!projectId,
    staleTime: 60000,
    gcTime: 300000,
  });

  const { data: allUsers } = useQuery({
    queryKey: ['all-users'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<UserOption[]>>('/api/users', { params: { pageSize: 200 } });
      return res.data.data || [];
    },
    enabled: addModalOpen,
    staleTime: 120000,
    gcTime: 300000,
  });

  const { data: customRoles, isLoading: rolesLoading } = useQuery({
    queryKey: ['custom-roles-options', projectId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<CustomRoleDetail[]>>(`/api/projects/${projectId}/roles`);
      return res.data.data || [];
    },
    enabled: !!projectId,
    staleTime: 120000,
    gcTime: 300000,
  });

  const addMemberMutation = useMutation({ mutationFn: async (userId: string) => api.post(`/api/projects/${projectId}/members`, { userId, role: 'developer' }) });
  const removeMemberMutation = useMutation({ mutationFn: async (userId: string) => api.delete(`/api/projects/${projectId}/members/${userId}`) });
  const assignRoleMutation = useMutation({
    mutationFn: async ({ userId, customRoleId }: { userId: string; customRoleId: string }) => { setAssigningUserId(userId); await api.put(`/api/projects/${projectId}/members/${userId}/role`, { customRoleId }); },
  });
  const saveRoleMutation = useMutation({
    mutationFn: async (values: { name: string; permissions: string[] }) => editingRole ? api.put(`/api/roles/${editingRole.id}`, values) : api.post(`/api/projects/${projectId}/roles`, values),
  });
  const deleteRoleMutation = useMutation({ mutationFn: async (roleId: string) => api.delete(`/api/roles/${roleId}`) });
  const quickCreateRoleMutation = useMutation({ mutationFn: async (name: string) => api.post(`/api/projects/${projectId}/roles`, { name, permissions: [] }) });

  const memberUserIds = new Set((members || []).map((m) => m.userId));
  const availableUsers = (allUsers || []).filter((u) => !memberUserIds.has(u.id));

  const roleSelectOptions = useMemo(() =>
    (customRoles || []).map((r) => ({ value: r.id, label: r.name })),
    [customRoles]
  );

  const handleAddMember = useCallback(() => {
    if (!selectedUserId) return;
    addMemberMutation.mutate(selectedUserId, {
      onSuccess: () => { toast.success('成员添加成功'); setAddModalOpen(false); setSelectedUserId(null); queryClient.invalidateQueries({ queryKey: ['project-members-roles', projectId] }); },
      onError: (err: unknown) => toast.error(getErrorMessage(err) || '添加成员失败'),
    });
  }, [selectedUserId, addMemberMutation, queryClient, projectId]);

  const handleRemoveMember = useCallback((userId: string) => {
    removeMemberMutation.mutate(userId, {
      onSuccess: () => { toast.success('成员已移除'); queryClient.invalidateQueries({ queryKey: ['project-members-roles', projectId] }); },
      onError: () => toast.error('移除成员失败'),
    });
  }, [removeMemberMutation, queryClient, projectId]);

  const handleAssignRole = useCallback(({ userId, customRoleId }: { userId: string; customRoleId: string }) => {
    assignRoleMutation.mutate({ userId, customRoleId }, {
      onSuccess: () => { toast.success('角色分配成功'); setAssigningUserId(null); queryClient.invalidateQueries({ queryKey: ['project-members-roles', projectId] }); },
      onError: () => { toast.error('角色分配失败'); setAssigningUserId(null); },
    });
  }, [assignRoleMutation, queryClient, projectId]);

  const handleSaveRole = useCallback((values: { name: string; permissions: string[] }) => {
    saveRoleMutation.mutate(values, {
      onSuccess: () => { toast.success(editingRole ? '角色已更新' : '角色已创建'); setRoleModalOpen(false); setEditingRole(null); queryClient.invalidateQueries({ queryKey: ['custom-roles-options', projectId] }); },
      onError: (err: unknown) => toast.error(getErrorMessage(err) || '保存角色失败'),
    });
  }, [editingRole, saveRoleMutation, queryClient, projectId]);

  const handleDeleteRole = useCallback((roleId: string) => {
    deleteRoleMutation.mutate(roleId, {
      onSuccess: () => { toast.success('角色已删除'); queryClient.invalidateQueries({ queryKey: ['custom-roles-options', projectId] }); queryClient.invalidateQueries({ queryKey: ['project-members-roles', projectId] }); },
      onError: () => toast.error('删除角色失败'),
    });
  }, [deleteRoleMutation, queryClient, projectId]);

  const handleQuickCreateRole = useCallback(() => {
    if (!quickRoleName.trim()) { toast.warning('请输入角色名称'); return; }
    quickCreateRoleMutation.mutate(quickRoleName.trim(), {
      onSuccess: (res) => { toast.success('角色已创建'); setQuickCreateOpen(false); setQuickRoleName(''); queryClient.invalidateQueries({ queryKey: ['custom-roles-options', projectId] }); const nr = res.data?.data; if (nr) queryClient.setQueryData(['custom-roles-options', projectId], (old: CustomRoleDetail[] | undefined) => old ? [...old, nr] : [nr]); },
      onError: (err: unknown) => toast.error(getErrorMessage(err) || '创建角色失败'),
    });
  }, [quickRoleName, quickCreateRoleMutation, queryClient, projectId]);

  const columns = useMemo<ColumnsType<MemberRecord>>(() => [
    {
      title: '成员', key: 'user',
      render: (_: unknown, record: MemberRecord) => (
        <Space><Avatar icon={<UserOutlined />} src={record.user?.avatar} /><div><Text strong>{record.user?.username}</Text><br /><Text type="secondary" style={{ fontSize: 12 }}>{record.user?.email}</Text></div></Space>
      ),
    },
    { title: '系统角色', key: 'systemRole', width: 110, render: (_: unknown, record: MemberRecord) => <Tag color={roleColors[record.user?.role] || '#8c8c8c'}>{roleLabels[record.user?.role] || record.user?.role}</Tag> },
    {
      title: '项目角色', key: 'projectRole', width: 220,
      render: (_: unknown, record: MemberRecord) => (
        <Space.Compact style={{ width: '100%' }}>
          <Select
            size="small" style={{ flex: 1, minWidth: 130 }} placeholder="选择项目角色"
            value={record.customRole?.id || undefined} loading={assigningUserId === record.userId} disabled={assigningUserId === record.userId}
            onChange={(v) => handleAssignRole({ userId: record.userId, customRoleId: v })}
            options={roleSelectOptions} allowClear onClear={() => handleAssignRole({ userId: record.userId, customRoleId: '' })}
            popupRender={(menu) => (<>{menu}<Divider style={{ marginTop: 4, marginRight: 0, marginBottom: 4, marginLeft: 0 }} /><div style={{ padding: '4px 8px', cursor: 'pointer' }} onClick={() => { setQuickCreateOpen(true); setQuickRoleName(''); }}><PlusOutlined style={{ marginRight: 4 }} /> 新建角色</div></>)}
          />
        </Space.Compact>
      ),
    },
    { title: '操作', key: 'actions', width: 80, render: (_: unknown, record: MemberRecord) => (<Popconfirm title="确认移除此成员？" description={`将把 ${record.user?.username} 从项目中移除`} onConfirm={() => handleRemoveMember(record.userId)} okText="移除" cancelText="取消" okButtonProps={{ danger: true }}><Button type="link" size="small" danger icon={<DeleteOutlined />}>移除</Button></Popconfirm>) },
  ], [customRoles, assigningUserId, handleAssignRole, handleRemoveMember, roleSelectOptions]);

  useKeyboardShortcuts({
    onCloseModal: useCallback(() => { if (addModalOpen) { setAddModalOpen(false); setSelectedUserId(null); } if (roleModalOpen) { setRoleModalOpen(false); setEditingRole(null); } }, [addModalOpen, roleModalOpen]),
    onRefresh: useCallback(() => queryClient.invalidateQueries({ queryKey: ['project-members-roles', projectId] }), [queryClient, projectId]),
  });

  return (
    <div role="region" aria-label="项目成员管理">
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} role="toolbar">
        <Space><TeamOutlined style={{ color: '#0891b2' }} /><Text strong>项目成员</Text><Badge count={(members || []).length} style={{ backgroundColor: '#0891b2' }} overflowCount={999} /></Space>
        <Space>
          <Button size="small" icon={<SafetyOutlined />} onClick={() => setRolePanelOpen(!rolePanelOpen)}>{rolePanelOpen ? '收起角色' : '角色管理'}</Button>
          <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => setAddModalOpen(true)}>添加成员</Button>
        </Space>
      </div>

      {rolePanelOpen && (
        <Card size="small" title={<Space><SafetyOutlined /> 项目角色</Space>} extra={<Button type="link" size="small" icon={<PlusOutlined />} onClick={() => { setEditingRole(null); setRoleModalOpen(true); }}>新建角色</Button>} style={{ marginBottom: 16 }}>
          {rolesLoading ? <div style={{ textAlign: 'center', padding: 12 }}>加载中...</div> :
          (customRoles || []).length === 0 ? (<Empty description="暂无项目角色" image={Empty.PRESENTED_IMAGE_SIMPLE}><Button type="primary" size="small" onClick={() => { setEditingRole(null); setRoleModalOpen(true); }}>创建角色</Button></Empty>) :
          (<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(customRoles || []).map((role) => (
              <Tag key={role.id} style={{ padding: '4px 8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }} color="processing">
                <SafetyOutlined style={{ fontSize: 12 }} /><span>{role.name}</span>
                <Text type="secondary" style={{ fontSize: 11 }}>({role.memberCount || 0}人)</Text>
                <Tooltip title="编辑角色"><EditOutlined style={{ fontSize: 11, marginLeft: 2 }} onClick={(e) => { e.stopPropagation(); setEditingRole(role); setRoleModalOpen(true); }} /></Tooltip>
                <Popconfirm title="确认删除此角色？" onConfirm={() => handleDeleteRole(role.id)} okText="删除" cancelText="取消" okButtonProps={{ danger: true }}>
                  <Tooltip title="删除角色"><DeleteOutlined style={{ fontSize: 11, marginLeft: 2, color: '#ff4d4f' }} onClick={(e) => e.stopPropagation()} /></Tooltip>
                </Popconfirm>
              </Tag>
            ))}
          </div>)}
        </Card>
      )}

      <Table<MemberRecord> columns={columns} dataSource={members || []} rowKey="id" loading={isLoading} pagination={false} size="small" locale={{ emptyText: <Empty description="暂无成员，点击上方按钮添加" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }} />

      <Modal title="添加项目成员" open={addModalOpen} onOk={handleAddMember} onCancel={() => { setAddModalOpen(false); setSelectedUserId(null); }} confirmLoading={addMemberMutation.isPending} okText="添加" cancelText="取消" okButtonProps={{ disabled: !selectedUserId }} destroyOnHidden>
        <div style={{ marginTop: 16 }}>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>选择要添加到项目的用户：</Text>
          <Select showSearch placeholder="搜索用户..." style={{ width: '100%' }} value={selectedUserId} onChange={setSelectedUserId} filterOption={(input, option) => (option?.label as string)?.toLowerCase().includes(input.toLowerCase())} options={availableUsers.map((u) => ({ value: u.id, label: `${u.username} (${u.email})` }))} notFoundContent={<Empty description="没有可添加的用户" image={Empty.PRESENTED_IMAGE_SIMPLE} />} optionRender={(option) => { const user = availableUsers.find((u) => u.id === option.value); return (<Space><Avatar icon={<UserOutlined />} src={user?.avatar} size="small" /><div><div>{user?.username}</div><Text type="secondary" style={{ fontSize: 11 }}>{user?.email}</Text></div></Space>); }} />
        </div>
      </Modal>

      <RolePermissionModal
        open={roleModalOpen}
        editingRole={editingRole}
        onClose={() => { setRoleModalOpen(false); setEditingRole(null); }}
        onSave={handleSaveRole}
        saving={saveRoleMutation.isPending}
      />

      <Modal title="快捷创建角色" open={quickCreateOpen} onOk={handleQuickCreateRole} onCancel={() => { setQuickCreateOpen(false); setQuickRoleName(''); }} confirmLoading={quickCreateRoleMutation.isPending} okText="创建" cancelText="取消" okButtonProps={{ disabled: !quickRoleName.trim() }} destroyOnHidden width={360}>
        <div style={{ marginTop: 16 }}>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>输入角色名称，快速创建（权限可在角色管理中编辑）：</Text>
          <Input placeholder="角色名称" value={quickRoleName} onChange={(e) => setQuickRoleName(e.target.value)} onPressEnter={handleQuickCreateRole} autoFocus />
        </div>
      </Modal>
    </div>
  );
};

export default memo(MemberTab);