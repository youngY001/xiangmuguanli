import { useState, useMemo, useCallback, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  Row,
  Col,
  Button,
  Form,
  Input,
  Checkbox,
  Select,
  Tag,
  Typography,
  Space,
  Divider,
  Spin,
  Empty,
  Avatar,
  Popconfirm,
  Tabs,
  Tooltip,
  Badge,
  App,
} from 'antd';
import {
  PlusOutlined,
  UserOutlined,
  TeamOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  SafetyOutlined,
  LockOutlined,
  CheckCircleOutlined,
  GlobalOutlined,
  ProjectOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';
import AnimatedModal from '@/components/common/AnimatedModal';
import { useFormModal } from '@/hooks/useFormModal';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Text } = Typography;

// ============ 项目角色权限常量 ============

const PERMISSION_CATEGORIES: Record<string, string[]> = {
  '项目管理': ['create_project', 'update_project', 'delete_project', 'manage_members'],
  '任务管理': ['create_task', 'update_task', 'delete_task', 'assign_task', 'manage_task_tags'],
  '需求管理': ['create_requirement', 'update_requirement', 'delete_requirement', 'review_requirement'],
  '里程碑': ['manage_milestone'],
  'Sprint': ['manage_sprint'],
  'Wiki': ['view_wiki', 'create_wiki', 'edit_wiki', 'delete_wiki'],
  '文件': ['upload_file', 'delete_file', 'view_file'],
  '报告': ['create_report', 'manage_report_template'],
  '成员': ['invite_member', 'remove_member', 'manage_roles'],
  '工作流': ['manage_workflow'],
};

const PERMISSION_LABELS: Record<string, string> = {
  'create_project': '创建项目',
  'update_project': '编辑项目',
  'delete_project': '删除项目',
  'manage_members': '管理成员',
  'create_task': '创建任务',
  'update_task': '编辑任务',
  'delete_task': '删除任务',
  'assign_task': '分配任务',
  'manage_task_tags': '管理任务标签',
  'create_requirement': '创建需求',
  'update_requirement': '编辑需求',
  'delete_requirement': '删除需求',
  'review_requirement': '审核需求',
  'manage_milestone': '管理里程碑',
  'manage_sprint': '管理Sprint',
  'view_wiki': '查看Wiki',
  'create_wiki': '创建Wiki',
  'edit_wiki': '编辑Wiki',
  'delete_wiki': '删除Wiki',
  'upload_file': '上传文件',
  'delete_file': '删除文件',
  'view_file': '查看文件',
  'create_report': '创建报告',
  'manage_report_template': '管理报告模板',
  'invite_member': '邀请成员',
  'remove_member': '移除成员',
  'manage_roles': '管理角色',
  'manage_workflow': '管理工作流',
};

// ============ 系统角色权限常量 ============

const MODULE_LABELS: Record<string, string> = {
  PROJECT_MANAGEMENT: '项目管理',
  REQUIREMENT_MANAGEMENT: '需求管理',
  TASK_MANAGEMENT: '任务管理',
  MILESTONE_MANAGEMENT: '里程碑管理',
  SPRINT_MANAGEMENT: 'Sprint管理',
  WIKI_MANAGEMENT: 'Wiki管理',
  REPORT_MANAGEMENT: '报告管理',
  USER_MANAGEMENT: '用户管理',
  ROLE_MANAGEMENT: '角色管理',
  TAG_MANAGEMENT: '标签管理',
  WORKFLOW_MANAGEMENT: '工作流管理',
  FILE_MANAGEMENT: '文件管理',
  CALENDAR: '日历',
  DASHBOARD: '仪表盘',
  ANALYTICS: '数据分析',
  DISCUSSIONS: '讨论',
  BUDGET_MANAGEMENT: '预算管理',
  RISK_MANAGEMENT: '风险管理',
  DEFECT_MANAGEMENT: '缺陷管理',
  RELEASE_MANAGEMENT: '发布管理',
  OKR_MANAGEMENT: 'OKR管理',
  TEST_MANAGEMENT: '测试管理',
  INTEGRATION_MANAGEMENT: '集成管理',
  SETTINGS: '系统设置',
  AUDIT_LOG: '审计日志',
  APPROVAL_CENTER: '审批中心',
  DAILY_REPORT: '日报',
  TRASH: '回收站',
};

const ACTION_LABELS: Record<string, string> = {
  read: '查看',
  create: '创建',
  update: '编辑',
  delete: '删除',
  manage: '管理',
};

const MODULE_ORDER = [
  'PROJECT_MANAGEMENT',
  'REQUIREMENT_MANAGEMENT',
  'TASK_MANAGEMENT',
  'MILESTONE_MANAGEMENT',
  'SPRINT_MANAGEMENT',
  'WIKI_MANAGEMENT',
  'REPORT_MANAGEMENT',
  'USER_MANAGEMENT',
  'ROLE_MANAGEMENT',
  'TAG_MANAGEMENT',
  'WORKFLOW_MANAGEMENT',
  'FILE_MANAGEMENT',
  'CALENDAR',
  'DASHBOARD',
  'ANALYTICS',
  'DISCUSSIONS',
  'BUDGET_MANAGEMENT',
  'RISK_MANAGEMENT',
  'DEFECT_MANAGEMENT',
  'RELEASE_MANAGEMENT',
  'OKR_MANAGEMENT',
  'TEST_MANAGEMENT',
  'INTEGRATION_MANAGEMENT',
  'SETTINGS',
  'AUDIT_LOG',
  'APPROVAL_CENTER',
  'DAILY_REPORT',
  'TRASH',
];

// ============ 类型定义 ============

interface CustomRole {
  id: string;
  projectId: string;
  name: string;
  permissions: string[];
  memberCount: number;
  createdAt: string;
}

interface Member {
  id: string;
  userId: string;
  role: string;
  user: {
    id: string;
    username: string;
    avatar: string | null;
    email: string;
    role: string;
  };
  customRole: {
    id: string;
    name: string;
    permissions: string[];
  } | null;
}

interface ProjectSimple {
  id: string;
  name: string;
}

interface SystemPermission {
  id: string;
  module: string;
  action: string;
  name: string;
  description: string;
}

interface SystemRolePermission {
  id: string;
  systemRoleId: string;
  systemPermissionId: string;
  systemPermission: SystemPermission;
}

interface SystemRole {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: SystemRolePermission[];
  _count: { users: number };
}

interface PermissionsData {
  grouped: Record<string, SystemPermission[]>;
  all: SystemPermission[];
}

// ============ 主组件 ============

const RolesPage: FC = () => {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { modal } = App.useApp();

  const [activeTab, setActiveTab] = useState<string>('system');

  // ---- 项目角色状态 ----
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    searchParams.get('projectId') || '',
  );
  const [projectRoleModalOpen, setProjectRoleModalOpen] = useState(false);
  const [editingProjectRole, setEditingProjectRole] = useState<CustomRole | null>(null);
  const [projectRoleForm] = Form.useForm();
  const [memberRoleModalOpen, setMemberRoleModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedCustomRoleId, setSelectedCustomRoleId] = useState<string | null>(null);

  // ---- 系统角色状态 ----
  const [selectedSystemRoleId, setSelectedSystemRoleId] = useState<string | null>(null);
  const [systemRoleModalOpen, setSystemRoleModalOpen] = useState(false);
  const [editingSystemRole, setEditingSystemRole] = useState<SystemRole | null>(null);
  const [systemRoleForm] = Form.useForm();

  // ============ 项目角色查询 ============

  const { data: projects } = useQuery({
    queryKey: ['projects-for-roles'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectSimple[]>>('/api/projects', {
        params: { pageSize: 100 },
      });
      return res.data.data || [];
    },
  });

  const { data: customRoles, isLoading: customRolesLoading } = useQuery({
    queryKey: ['custom-roles', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<CustomRole[]>>(
        `/api/projects/${selectedProjectId}/roles`,
      );
      return res.data.data || [];
    },
    enabled: !!selectedProjectId,
  });

  const { data: members, isLoading: membersLoading } = useQuery({
    queryKey: ['project-members', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<Member[]>>(
        `/api/projects/${selectedProjectId}/members`,
      );
      return res.data.data || [];
    },
    enabled: !!selectedProjectId,
  });

  // ============ 系统角色查询 ============

  const { data: systemRoles, isLoading: systemRolesLoading } = useQuery({
    queryKey: ['system-roles'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<SystemRole[]>>('/api/system-roles');
      return res.data.data || [];
    },
  });

  const { data: permissionsData, isLoading: permissionsLoading } = useQuery({
    queryKey: ['system-roles-permissions'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<PermissionsData>>('/api/system-roles/permissions');
      return res.data.data;
    },
  });

  const selectedSystemRole = useMemo(
    () => (systemRoles || []).find((r) => r.id === selectedSystemRoleId) || null,
    [systemRoles, selectedSystemRoleId],
  );

  const selectedSystemRolePermissionIds = useMemo(() => {
    if (!selectedSystemRole) return [];
    return selectedSystemRole.permissions.map((p) => p.systemPermissionId);
  }, [selectedSystemRole]);

  const sortedGroupedPermissions = useMemo(() => {
    if (!permissionsData?.grouped) return [];
    return MODULE_ORDER.filter((m) => permissionsData.grouped[m]).map((m) => ({
      module: m,
      label: MODULE_LABELS[m] || m,
      permissions: permissionsData.grouped[m],
    }));
  }, [permissionsData]);

  // ============ 项目角色 Mutations ============

  const createProjectRoleMutation = useMutation({
    mutationFn: async (values: { name: string; permissions: string[] }) => {
      const res = await api.post<ApiResponse<CustomRole>>(
        `/api/projects/${selectedProjectId}/roles`,
        values,
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success(editingProjectRole ? '角色更新成功' : '角色创建成功');
      setProjectRoleModalOpen(false);
      setEditingProjectRole(null);
      projectRoleForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['custom-roles', selectedProjectId] });
    },
    onError: () => {
      toast.error(editingProjectRole ? '角色更新失败' : '角色创建失败');
    },
  });

  const updateProjectRoleMutation = useMutation({
    mutationFn: async ({ id, ...values }: { id: string; name: string; permissions: string[] }) => {
      const res = await api.put<ApiResponse<CustomRole>>(`/api/roles/${id}`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('角色更新成功');
      setProjectRoleModalOpen(false);
      setEditingProjectRole(null);
      projectRoleForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['custom-roles', selectedProjectId] });
    },
    onError: () => {
      toast.error('角色更新失败');
    },
  });

  const deleteProjectRoleMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/roles/${id}`);
    },
    onSuccess: () => {
      toast.success('角色已删除');
      queryClient.invalidateQueries({ queryKey: ['custom-roles', selectedProjectId] });
      queryClient.invalidateQueries({ queryKey: ['project-members', selectedProjectId] });
    },
    onError: () => {
      toast.error('角色删除失败');
    },
  });

  const setMemberRoleMutation = useMutation({
    mutationFn: async (data: { userId: string; customRoleId: string | null }) => {
      const res = await api.put(
        `/api/projects/${selectedProjectId}/members/${data.userId}/role`,
        { customRoleId: data.customRoleId },
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('成员角色设置成功');
      setMemberRoleModalOpen(false);
      setSelectedUserId('');
      setSelectedCustomRoleId(null);
      queryClient.invalidateQueries({ queryKey: ['project-members', selectedProjectId] });
    },
    onError: () => {
      toast.error('成员角色设置失败');
    },
  });

  // ============ 系统角色 Mutations ============

  const createSystemRoleMutation = useMutation({
    mutationFn: async (values: { name: string; description: string; permissionIds: string[] }) => {
      const res = await api.post<ApiResponse<SystemRole>>('/api/system-roles', values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('角色创建成功');
      setSystemRoleModalOpen(false);
      setEditingSystemRole(null);
      systemRoleForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['system-roles'] });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const updateSystemRoleMutation = useMutation({
    mutationFn: async ({ id, ...values }: { id: string; name: string; description: string; permissionIds: string[] }) => {
      const res = await api.put<ApiResponse<SystemRole>>(`/api/system-roles/${id}`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('角色更新成功');
      setSystemRoleModalOpen(false);
      setEditingSystemRole(null);
      systemRoleForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['system-roles'] });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const deleteSystemRoleMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/system-roles/${id}`);
    },
    onSuccess: () => {
      toast.success('角色已删除');
      if (selectedSystemRoleId) {
        const remaining = (systemRoles || []).filter((r) => r.id !== selectedSystemRoleId);
        setSelectedSystemRoleId(remaining.length > 0 ? remaining[0].id : null);
      }
      queryClient.invalidateQueries({ queryKey: ['system-roles'] });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const updateSystemPermissionsMutation = useMutation({
    mutationFn: async ({ id, permissionIds }: { id: string; permissionIds: string[] }) => {
      const role = (systemRoles || []).find((r) => r.id === id);
      const res = await api.put<ApiResponse<SystemRole>>(`/api/system-roles/${id}`, {
        name: role?.name,
        description: role?.description,
        permissionIds,
      });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('权限更新成功');
      queryClient.invalidateQueries({ queryKey: ['system-roles'] });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  // ============ 项目角色处理函数 ============

  const handleProjectRoleSubmit = async () => {
    try {
      const values = await projectRoleForm.validateFields();
      if (editingProjectRole) {
        updateProjectRoleMutation.mutate({ id: editingProjectRole.id, ...values });
      } else {
        createProjectRoleMutation.mutate(values);
      }
    } catch {
      // 表单校验失败
    }
  };

  const handleProjectRoleClose = () => {
    setProjectRoleModalOpen(false);
    setEditingProjectRole(null);
    projectRoleForm.resetFields();
  };

  const { handleValuesChange: handleProjectRoleValuesChange, handleCancel: handleProjectRoleCancel, shortcutHint: projectRoleShortcutHint } = useFormModal({
    form: projectRoleForm,
    open: projectRoleModalOpen,
    isEdit: !!editingProjectRole,
    onSubmit: handleProjectRoleSubmit,
    onClose: handleProjectRoleClose,
  });

  const handleEditProjectRole = (role: CustomRole) => {
    setEditingProjectRole(role);
    projectRoleForm.setFieldsValue({
      name: role.name,
      permissions: role.permissions || [],
    });
    setProjectRoleModalOpen(true);
  };

  const handleCreateProjectRole = () => {
    setEditingProjectRole(null);
    projectRoleForm.resetFields();
    projectRoleForm.setFieldsValue({ permissions: [] });
    setProjectRoleModalOpen(true);
  };

  const handleSetMemberRole = (userId: string, currentCustomRoleId: string | null) => {
    setSelectedUserId(userId);
    setSelectedCustomRoleId(currentCustomRoleId);
    setMemberRoleModalOpen(true);
  };

  const roleOptions = useMemo(() => {
    return [
      { value: '__none__', label: '无角色' },
      ...(customRoles || []).map((r) => ({ value: r.id, label: r.name })),
    ];
  }, [customRoles]);

  // ============ 系统角色处理函数 ============

  const handleSystemRoleSubmit = async () => {
    try {
      const values = await systemRoleForm.validateFields();
      if (editingSystemRole) {
        updateSystemRoleMutation.mutate({ id: editingSystemRole.id, ...values });
      } else {
        createSystemRoleMutation.mutate(values);
      }
    } catch {
      // 表单校验失败
    }
  };

  const handleSystemRoleClose = () => {
    setSystemRoleModalOpen(false);
    setEditingSystemRole(null);
    systemRoleForm.resetFields();
  };

  const { handleValuesChange: handleSystemRoleValuesChange, handleCancel: handleSystemRoleCancel, shortcutHint: systemRoleShortcutHint } = useFormModal({
    modal,
    form: systemRoleForm,
    open: systemRoleModalOpen,
    isEdit: !!editingSystemRole,
    onSubmit: handleSystemRoleSubmit,
    onClose: handleSystemRoleClose,
  });

  const handleCreateSystemRole = () => {
    setEditingSystemRole(null);
    systemRoleForm.resetFields();
    systemRoleForm.setFieldsValue({ permissionIds: [] });
    setSystemRoleModalOpen(true);
  };

  const handleEditSystemRole = (role: SystemRole) => {
    setEditingSystemRole(role);
    systemRoleForm.setFieldsValue({
      name: role.name,
      description: role.description,
      permissionIds: role.permissions.map((p) => p.systemPermissionId),
    });
    setSystemRoleModalOpen(true);
  };

  const handleSystemPermissionChange = useCallback(
    (checkedValues: string[]) => {
      if (!selectedSystemRoleId) return;
      updateSystemPermissionsMutation.mutate({ id: selectedSystemRoleId, permissionIds: checkedValues });
    },
    [selectedSystemRoleId, updateSystemPermissionsMutation],
  );

  const handleModuleCheckAll = useCallback(
    (allIds: string[], checked: boolean) => {
      if (!selectedSystemRoleId) return;
      const currentIds = [...selectedSystemRolePermissionIds];
      if (checked) {
        const merged = Array.from(new Set([...currentIds, ...allIds]));
        updateSystemPermissionsMutation.mutate({ id: selectedSystemRoleId, permissionIds: merged });
      } else {
        const filtered = currentIds.filter((id) => !allIds.includes(id));
        updateSystemPermissionsMutation.mutate({ id: selectedSystemRoleId, permissionIds: filtered });
      }
    },
    [selectedSystemRoleId, selectedSystemRolePermissionIds, updateSystemPermissionsMutation],
  );

  // ============ 渲染：系统角色 Tab ============

  const renderSystemRolesTab = () => (
    <Row gutter={[24, 24]}>
      <Col xs={24} lg={12}>
        <Card
          title={
            <span>
              <GlobalOutlined style={{ marginRight: 6 }} />
              系统角色
            </span>
          }
          extra={
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={handleCreateSystemRole}>
              创建角色
            </Button>
          }
        >
          <Spin spinning={systemRolesLoading}>
            {(systemRoles || []).length === 0 ? (
              <Empty description="暂无系统角色" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <div>
                {(systemRoles || []).map((role) => (
                  <div
                    key={role.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      padding: '12px 0',
                      borderBottom: '1px solid #f0f0f0',
                      background: selectedSystemRoleId === role.id ? 'var(--color-bg-blue-light)' : 'transparent',
                      cursor: 'pointer',
                      borderRadius: 4,
                      paddingLeft: 8,
                      marginLeft: -8,
                      marginRight: -8,
                    }}
                    onClick={() => setSelectedSystemRoleId(role.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500 }}>
                          <Space>
                            <Text strong>{role.name}</Text>
                            {role.isSystem && (
                              <Tooltip title="系统预设角色不可删除">
                                <Tag icon={<LockOutlined />} color="orange" style={{ fontSize: 11 }}>
                                  预设
                                </Tag>
                              </Tooltip>
                            )}
                          </Space>
                        </div>
                        {role.description && (
                          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
                            {role.description}
                          </Text>
                        )}
                        <div style={{ marginTop: 4 }}>
                          <Space size={[4, 4]} wrap>
                            <Tag color="blue" style={{ fontSize: 11 }}>
                              <SafetyOutlined /> {role.permissions.length} 项权限
                            </Tag>
                            <Tag color="green" style={{ fontSize: 11 }}>
                              <UserOutlined /> {role._count.users} 位用户
                            </Tag>
                          </Space>
                        </div>
                      </div>
                    </div>
                    <div style={{ flexShrink: 0, display: 'flex', gap: 4 }} onClick={(e) => e.stopPropagation()}>
                      <Button
                        type="link"
                        size="small"
                        icon={role.isSystem ? <EyeOutlined /> : <EditOutlined />}
                        onClick={() => handleEditSystemRole(role)}
                      >
                        {role.isSystem ? '查看' : '编辑'}
                      </Button>
                      {!role.isSystem && (
                        <Popconfirm
                          title="确认删除此角色？"
                          description="删除后，拥有此角色的用户将被取消关联"
                          onConfirm={() => deleteSystemRoleMutation.mutate(role.id)}
                          okText="删除"
                          cancelText="取消"
                        >
                          <Button type="link" danger size="small" icon={<DeleteOutlined />}>
                            删除
                          </Button>
                        </Popconfirm>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Spin>
        </Card>
      </Col>

      <Col xs={24} lg={12}>
        <Card
          title={
            <span>
              <CheckCircleOutlined style={{ marginRight: 6 }} />
              权限分配
              {selectedSystemRole && (
                <Text type="secondary" style={{ fontSize: 13, marginLeft: 8, fontWeight: 400 }}>
                  — {selectedSystemRole.name}
                </Text>
              )}
            </span>
          }
        >
          {selectedSystemRole ? (
            <Spin spinning={permissionsLoading || updateSystemPermissionsMutation.isPending}>
              <Checkbox.Group
                value={selectedSystemRolePermissionIds}
                onChange={handleSystemPermissionChange as (checkedValue: (string | number | boolean)[]) => void}
                style={{ width: '100%' }}
              >
                <div style={{ maxHeight: 'calc(100vh - 380px)', overflowY: 'auto', paddingRight: 4 }}>
                  {sortedGroupedPermissions.map(({ module, label, permissions: perms }) => {
                    const allIds = perms.map((p) => p.id);
                    const checkedCount = allIds.filter((id) => selectedSystemRolePermissionIds.includes(id)).length;
                    const allChecked = checkedCount === allIds.length;
                    const indeterminate = checkedCount > 0 && checkedCount < allIds.length;

                    return (
                      <div
                        key={module}
                        style={{
                          marginBottom: 12,
                          border: '1px solid #f0f0f0',
                          borderRadius: 6,
                          padding: '10px 14px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
                          <Checkbox
                            indeterminate={indeterminate}
                            checked={allChecked}
                            onChange={(e) => handleModuleCheckAll(allIds, e.target.checked)}
                            style={{ fontWeight: 600 }}
                          >
                            <Text strong style={{ color: '#0891b2', fontSize: 13 }}>
                              {label}
                            </Text>
                          </Checkbox>
                          <Badge
                            count={`${checkedCount}/${allIds.length}`}
                            style={{
                              backgroundColor: allChecked ? '#52c41a' : indeterminate ? '#faad14' : '#d9d9d9',
                              marginLeft: 8,
                              fontSize: 11,
                            }}
                          />
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingLeft: 24 }}>
                          {perms.map((perm) => (
                            <Checkbox key={perm.id} value={perm.id}>
                              <Tooltip title={perm.description || perm.name}>
                                <span style={{ fontSize: 13 }}>
                                  {ACTION_LABELS[perm.action] || perm.action}
                                </span>
                              </Tooltip>
                            </Checkbox>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Checkbox.Group>
            </Spin>
          ) : (
            <Empty
              description="请从左侧选择一个角色查看权限配置"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          )}
        </Card>
      </Col>
    </Row>
  );

  // ============ 渲染：项目角色 Tab ============

  const renderProjectRolesTab = () => {
    if (!selectedProjectId) {
      return (
        <Card>
          <Empty description="请先选择一个项目">
            <Select
              showSearch
              placeholder="选择项目"
              style={{ width: 300, marginTop: 16 }}
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={(projects || []).map((p) => ({
                value: p.id,
                label: p.name,
              }))}
              onChange={(value) => setSelectedProjectId(value)}
            />
          </Empty>
        </Card>
      );
    }

    return (
      <Row gutter={[24, 24]}>
        <Col xs={24} lg={12}>
          <Card
            title={
              <span>
                <SafetyOutlined style={{ marginRight: 6 }} />
                项目角色
              </span>
            }
            extra={
              <Button type="primary" size="small" icon={<PlusOutlined />} onClick={handleCreateProjectRole}>
                创建角色
              </Button>
            }
          >
            <Spin spinning={customRolesLoading}>
              {(customRoles || []).length === 0 ? (
                <Empty description="暂无自定义角色" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <div>
                  {(customRoles || []).map((role) => (
                    <div
                      key={role.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        padding: '12px 0',
                        borderBottom: '1px solid #f0f0f0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 500 }}>
                            <Space>
                              <Text strong>{role.name}</Text>
                              <Tag color="blue">{role.memberCount} 位成员</Tag>
                            </Space>
                          </div>
                          <div style={{ marginTop: 4 }}>
                            {role.permissions && (role.permissions as string[]).length > 0 ? (
                              <Space size={[4, 4]} wrap>
                                {(role.permissions as string[]).map((perm) => (
                                  <Tag key={perm} color="green" style={{ fontSize: 11 }}>
                                    {PERMISSION_LABELS[perm] || perm}
                                  </Tag>
                                ))}
                              </Space>
                            ) : (
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                无权限
                              </Text>
                            )}
                          </div>
                        </div>
                      </div>
                      <div style={{ flexShrink: 0, display: 'flex', gap: 4 }}>
                        <Button
                          type="link"
                          icon={<EditOutlined />}
                          onClick={() => handleEditProjectRole(role)}
                        >
                          编辑
                        </Button>
                        <Popconfirm
                          title="确认删除此角色？"
                          description="删除后，拥有此角色的成员将被取消关联"
                          onConfirm={() => deleteProjectRoleMutation.mutate(role.id)}
                          okText="删除"
                          cancelText="取消"
                        >
                          <Button type="link" danger icon={<DeleteOutlined />}>
                            删除
                          </Button>
                        </Popconfirm>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Spin>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            title={
              <span>
                <TeamOutlined style={{ marginRight: 6 }} />
                成员角色分配
              </span>
            }
          >
            <Spin spinning={membersLoading}>
              {(members || []).length === 0 ? (
                <Empty description="暂无项目成员" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <div>
                  {(members || []).map((member) => (
                    <div
                      key={member.userId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '12px 0',
                        borderBottom: '1px solid #f0f0f0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                        <div style={{ flexShrink: 0 }}>
                          <Avatar
                            src={member.user?.avatar}
                            icon={<UserOutlined />}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 500 }}>
                            {member.user?.username || '未知用户'}
                          </div>
                          <div style={{ color: '#8c8c8c', fontSize: 13 }}>
                            <Space size={4}>
                              <Tag>{member.role}</Tag>
                              {member.customRole && (
                                <Tag color="purple">{member.customRole.name}</Tag>
                              )}
                            </Space>
                          </div>
                        </div>
                      </div>
                      <div style={{ flexShrink: 0 }}>
                        <Select
                          size="small"
                          style={{ width: 130 }}
                          value={member.customRole?.id || '__none__'}
                          onChange={(value) => {
                            handleSetMemberRole(
                              member.userId,
                              value === '__none__' ? null : value,
                            );
                          }}
                          options={roleOptions}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Spin>
          </Card>
        </Col>
      </Row>
    );
  };

  // ============ 主渲染 ============

  return (
    <SystemPageLayout
      title="角色权限管理"
      subtitle="管理系统级角色和项目级角色权限"
      extra={
        activeTab === 'project' ? (
          <Space>
            <Select
              value={selectedProjectId}
              showSearch
              style={{ width: 200 }}
              placeholder="选择项目"
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={(projects || []).map((p) => ({
                value: p.id,
                label: p.name,
              }))}
              onChange={(value) => setSelectedProjectId(value)}
            />
          </Space>
        ) : null
      }
    >
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        style={{ marginBottom: 0 }}
        items={[
          {
            key: 'system',
            label: (
              <span>
                <GlobalOutlined style={{ marginRight: 4 }} />
                系统角色
              </span>
            ),
            children: renderSystemRolesTab(),
          },
          {
            key: 'project',
            label: (
              <span>
                <ProjectOutlined style={{ marginRight: 4 }} />
                项目角色
              </span>
            ),
            children: renderProjectRolesTab(),
          },
        ]}
      />

      {/* 项目角色 Modal */}
      <AnimatedModal
        title={editingProjectRole ? '编辑项目角色' : '创建项目角色'}
        open={projectRoleModalOpen}
        onOk={handleProjectRoleSubmit}
        onCancel={handleProjectRoleCancel}
        confirmLoading={createProjectRoleMutation.isPending || updateProjectRoleMutation.isPending}
        okText={editingProjectRole ? '保存' : '创建'}
        cancelText="取消"
        width={640}
        destroyOnHidden
      >
        <div style={{ margin: '-8px 0', textAlign: 'right' }}>
          {projectRoleShortcutHint && (
            <Text type="secondary" style={{ fontSize: 12 }}>{projectRoleShortcutHint}</Text>
          )}
        </div>
        <Form form={projectRoleForm} layout="vertical" style={{ marginTop: 16 }} onValuesChange={handleProjectRoleValuesChange}>
          <Form.Item
            name="name"
            label="角色名称"
            rules={[{ required: true, message: '请输入角色名称' }]}
          >
            <Input placeholder="例如：前端开发、测试工程师" />
          </Form.Item>

          <Form.Item name="permissions" label="权限设置">
            <Checkbox.Group style={{ width: '100%' }}>
              <div
                style={{
                  maxHeight: 360,
                  overflowY: 'auto',
                  border: '1px solid #f0f0f0',
                  borderRadius: 6,
                  padding: 12,
                }}
              >
                {Object.entries(PERMISSION_CATEGORIES).map(([category, perms]) => (
                  <div key={category} style={{ marginBottom: 12 }}>
                    <Text strong style={{ fontSize: 13, color: '#0891b2' }}>
                      {category}
                    </Text>
                    <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {perms.map((perm) => (
                        <Checkbox key={perm} value={perm}>
                          {PERMISSION_LABELS[perm] || perm}
                        </Checkbox>
                      ))}
                    </div>
                    <Divider style={{ marginTop: 8, marginRight: 0, marginBottom: 8, marginLeft: 0 }} />
                  </div>
                ))}
              </div>
            </Checkbox.Group>
          </Form.Item>
        </Form>
      </AnimatedModal>

      {/* 系统角色 Modal */}
      <AnimatedModal
        title={editingSystemRole?.isSystem ? '查看角色' : (editingSystemRole ? '编辑系统角色' : '创建系统角色')}
        open={systemRoleModalOpen}
        onOk={editingSystemRole?.isSystem ? undefined : handleSystemRoleSubmit}
        onCancel={handleSystemRoleCancel}
        confirmLoading={createSystemRoleMutation.isPending || updateSystemRoleMutation.isPending}
        okText={editingSystemRole ? '保存' : '创建'}
        cancelText="取消"
        width={720}
        destroyOnHidden
        footer={editingSystemRole?.isSystem ? (
          <Button onClick={handleSystemRoleCancel}>关闭</Button>
        ) : undefined}
      >
        <div style={{ margin: '-8px 0', textAlign: 'right' }}>
          {systemRoleShortcutHint && (
            <Text type="secondary" style={{ fontSize: 12 }}>{systemRoleShortcutHint}</Text>
          )}
        </div>
        <Form form={systemRoleForm} layout="vertical" style={{ marginTop: 16 }} onValuesChange={handleSystemRoleValuesChange}>
          <Form.Item
            name="name"
            label="角色名称"
            rules={[{ required: true, message: '请输入角色名称' }]}
          >
            <Input placeholder="例如：项目经理、开发工程师" disabled={editingSystemRole?.isSystem} />
          </Form.Item>

          <Form.Item name="description" label="角色描述">
            <Input.TextArea rows={2} placeholder="描述该角色的职责和权限范围" disabled={editingSystemRole?.isSystem} />
          </Form.Item>

          <Form.Item name="permissionIds" label="权限设置">
            <Checkbox.Group style={{ width: '100%' }} disabled={editingSystemRole?.isSystem}>
              <div
                style={{
                  maxHeight: 400,
                  overflowY: 'auto',
                  border: '1px solid #f0f0f0',
                  borderRadius: 6,
                  padding: 12,
                }}
              >
                {sortedGroupedPermissions.map(({ module, label, permissions: perms }) => (
                  <div key={module} style={{ marginBottom: 12 }}>
                    <Text strong style={{ fontSize: 13, color: '#0891b2' }}>
                      {label}
                    </Text>
                    <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {perms.map((perm) => (
                        <Checkbox key={perm.id} value={perm.id}>
                          {ACTION_LABELS[perm.action] || perm.action}
                        </Checkbox>
                      ))}
                    </div>
                    <Divider style={{ marginTop: 8, marginRight: 0, marginBottom: 8, marginLeft: 0 }} />
                  </div>
                ))}
              </div>
            </Checkbox.Group>
          </Form.Item>
        </Form>
      </AnimatedModal>

      {/* 设置成员角色 Modal */}
      <AnimatedModal
        title="设置成员角色"
        open={memberRoleModalOpen}
        onOk={() => {
          setMemberRoleMutation.mutate({
            userId: selectedUserId,
            customRoleId: selectedCustomRoleId === '__none__' ? null : selectedCustomRoleId,
          });
        }}
        onCancel={() => {
          setMemberRoleModalOpen(false);
          setSelectedUserId('');
          setSelectedCustomRoleId(null);
        }}
        confirmLoading={setMemberRoleMutation.isPending}
        okText="保存"
        cancelText="取消"
      >
        <div style={{ marginTop: 16 }}>
          <Select
            style={{ width: '100%' }}
            value={selectedCustomRoleId || '__none__'}
            onChange={(value) => setSelectedCustomRoleId(value)}
            options={roleOptions}
            placeholder="选择角色"
          />
        </div>
      </AnimatedModal>

      <Form form={projectRoleForm} style={{ display: 'none' }} />
      <Form form={systemRoleForm} style={{ display: 'none' }} />
    </SystemPageLayout>
  );
};

export default RolesPage;
