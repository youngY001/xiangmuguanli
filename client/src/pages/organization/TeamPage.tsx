import { useState, useMemo, useCallback, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Card, Table, Button, Tag, Space, Typography, Form, Input, Select,
  Popconfirm, Empty, Avatar, Badge, Row, Col, Segmented, Tooltip, Spin, App,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, TeamOutlined, EditOutlined, DeleteOutlined, UserOutlined,
  SearchOutlined, AppstoreOutlined, UnorderedListOutlined, UserAddOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault, getErrorMessage } from '@/utils/apiHelpers';
import SystemPageLayout from '@/components/ui/SystemPageLayout';
import AnimatedModal from '@/components/common/AnimatedModal';
import { useFormModal } from '@/hooks/useFormModal';

const { Text } = Typography;
const { TextArea } = Input;

// ============ 类型定义 ============

interface DepartmentRef {
  id: string;
  name: string;
}

interface LeaderRef {
  id: string;
  username: string;
  avatar: string | null;
}

interface TeamData {
  id: string;
  name: string;
  description: string | null;
  departmentId: string | null;
  leaderId: string | null;
  department?: DepartmentRef | null;
  leader?: LeaderRef | null;
  _count?: { members: number };
}

interface DepartmentOption {
  id: string;
  name: string;
}

interface UserItem {
  id: string;
  username: string;
  avatar: string | null;
}

interface TeamFormValues {
  name: string;
  description?: string;
  departmentId?: string | null;
  leaderId?: string | null;
}

interface MemberUpdatePayload {
  userIds: string[];
}

type ViewMode = 'table' | 'card';

// ============ 颜色池 ============

const AVATAR_COLORS = [
  '#0891b2', '#52c41a', '#fa8c16', '#9333ea',
  '#eb2f96', '#13c2c2', '#faad14', '#2f54eb',
];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

// ============ 主组件 ============

const TeamPage: FC = () => {
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  // 从 URL 读取筛选状态
  const keyword = searchParams.get('keyword') || '';
  const departmentFilter = searchParams.get('departmentId') || undefined;
  const [viewMode, setViewMode] = useState<ViewMode>('table');

  // 团队编辑 Modal
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamData | null>(null);
  const [teamForm] = Form.useForm<TeamFormValues>();

  // 成员管理 Modal
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberTeam, setMemberTeam] = useState<TeamData | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  // ============ 数据查询 ============

  const { data: teams, isLoading: teamsLoading } = useQuery({
    queryKey: ['teams'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<TeamData[]>>('/api/teams');
      return extractDataWithDefault(res, [] as TeamData[]);
    },
  });

  const { data: departments } = useQuery({
    queryKey: ['departments-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<DepartmentOption[]>>('/api/departments');
      return extractDataWithDefault(res, [] as DepartmentOption[]);
    },
  });

  const { data: users } = useQuery({
    queryKey: ['users-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<UserItem[]>>('/api/users', {
        params: { pageSize: 50 },
      });
      return extractDataWithDefault(res, [] as UserItem[]);
    },
  });

  // 查询团队成员（仅在成员 Modal 打开时）
  const { data: teamMembers, isLoading: teamMembersLoading } = useQuery({
    queryKey: ['team-members', memberTeam?.id],
    queryFn: async () => {
      if (!memberTeam) return [] as UserItem[];
      const res = await api.get<ApiResponse<UserItem[]>>('/api/users', {
        params: { teamId: memberTeam.id, pageSize: 200 },
      });
      return extractDataWithDefault(res, [] as UserItem[]);
    },
    enabled: memberModalOpen && !!memberTeam,
  });

  // ============ 筛选逻辑 ============

  const filteredTeams = useMemo(() => {
    let result = teams || [];

    // 按关键词搜索
    if (keyword.trim()) {
      const kw = keyword.trim().toLowerCase();
      result = result.filter(
        (t) =>
          t.name.toLowerCase().includes(kw) ||
          (t.description && t.description.toLowerCase().includes(kw)),
      );
    }

    // 按部门筛选
    if (departmentFilter) {
      result = result.filter((t) => t.departmentId === departmentFilter);
    }

    return result;
  }, [teams, keyword, departmentFilter]);

  // ============ URL 参数同步 ============

  const updateSearchParams = useCallback(
    (updates: Record<string, string | undefined>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(updates).forEach(([key, value]) => {
          if (value === undefined || value === '') {
            next.delete(key);
          } else {
            next.set(key, value);
          }
        });
        return next;
      });
    },
    [setSearchParams],
  );

  // ============ Mutations ============

  const saveMutation = useMutation({
    mutationFn: async (values: TeamFormValues) => {
      if (editingTeam) {
        return api.put(`/api/teams/${editingTeam.id}`, values);
      }
      return api.post('/api/teams', values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] });
      setTeamModalOpen(false);
      setEditingTeam(null);
      teamForm.resetFields();
      toast.success(editingTeam ? '团队已更新' : '团队已创建');
    },
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/teams/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] });
      toast.success('团队已删除');
    },
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error));
    },
  });

  const updateMembersMutation = useMutation({
    mutationFn: async ({ teamId, userIds }: { teamId: string; userIds: string[] } & MemberUpdatePayload) => {
      return api.put(`/api/teams/${teamId}/members`, { userIds });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] });
      queryClient.invalidateQueries({ queryKey: ['team-members', memberTeam?.id] });
      toast.success('成员已更新');
      setMemberModalOpen(false);
      setMemberTeam(null);
      setSelectedMemberIds([]);
    },
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error));
    },
  });

  // ============ 团队编辑 Modal 逻辑 ============

  const handleTeamSubmit = async () => {
    try {
      const values = await teamForm.validateFields();
      saveMutation.mutate(values);
    } catch {
      // 表单校验失败
    }
  };

  const handleTeamClose = () => {
    setTeamModalOpen(false);
    setEditingTeam(null);
    teamForm.resetFields();
  };

  const { handleValuesChange, handleCancel: handleTeamCancel, shortcutHint } = useFormModal({
    modal,
    form: teamForm,
    open: teamModalOpen,
    isEdit: !!editingTeam,
    onSubmit: handleTeamSubmit,
    onClose: handleTeamClose,
  });

  const handleEditTeam = (team: TeamData) => {
    setEditingTeam(team);
    teamForm.setFieldsValue({
      name: team.name,
      description: team.description || undefined,
      departmentId: team.departmentId || undefined,
      leaderId: team.leaderId || undefined,
    });
    setTeamModalOpen(true);
  };

  const handleCreateTeam = () => {
    setEditingTeam(null);
    teamForm.resetFields();
    setTeamModalOpen(true);
  };

  // ============ 成员管理 Modal 逻辑 ============

  const handleOpenMemberModal = (team: TeamData) => {
    setMemberTeam(team);
    // 先用 _count 中的成员信息，后续 teamMembers 查询会覆盖
    setSelectedMemberIds([]);
    setMemberModalOpen(true);
  };

  // 当 teamMembers 数据加载完成后，初始化已选成员
  const handleMembersLoaded = useCallback(
    (members: UserItem[]) => {
      setSelectedMemberIds(members.map((m) => m.id));
    },
    [],
  );

  // 在 teamMembers 变化时自动同步
  useMemo(() => {
    if (teamMembers && teamMembers.length >= 0 && memberModalOpen) {
      handleMembersLoaded(teamMembers);
    }
  }, [teamMembers, memberModalOpen, handleMembersLoaded]);

  const handleSaveMembers = () => {
    if (!memberTeam) return;
    updateMembersMutation.mutate({
      teamId: memberTeam.id,
      userIds: selectedMemberIds,
    });
  };

  const handleMemberModalClose = () => {
    setMemberModalOpen(false);
    setMemberTeam(null);
    setSelectedMemberIds([]);
  };

  // ============ Table 列定义 ============

  const columns: ColumnsType<TeamData> = [
    {
      title: '团队名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
      render: (name: string, record: TeamData) => (
        <Space>
          <Avatar
            size={32}
            style={{ backgroundColor: getAvatarColor(name), fontSize: 14, flexShrink: 0 }}
          >
            {name.charAt(0)}
          </Avatar>
          <div>
            <Text strong>{name}</Text>
            {record.description && (
              <div>
                <Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                  {record.description}
                </Text>
              </div>
            )}
          </div>
        </Space>
      ),
    },
    {
      title: '所属部门',
      dataIndex: 'department',
      key: 'department',
      width: 130,
      render: (dept: DepartmentRef | null | undefined) =>
        dept ? <Tag color="purple">{dept.name}</Tag> : <Text type="secondary">未归属</Text>,
    },
    {
      title: '负责人',
      dataIndex: 'leader',
      key: 'leader',
      width: 140,
      render: (leader: LeaderRef | null | undefined) =>
        leader ? (
          <Space>
            <Avatar
              size={24}
              src={leader.avatar}
              style={leader.avatar ? undefined : { backgroundColor: getAvatarColor(leader.username), fontSize: 12 }}
            >
              {!leader.avatar && leader.username.charAt(0)}
            </Avatar>
            <Text>{leader.username}</Text>
          </Space>
        ) : (
          <Text type="secondary">未指定</Text>
        ),
    },
    {
      title: '成员数',
      key: 'memberCount',
      width: 90,
      align: 'center',
      render: (_: unknown, record: TeamData) => (
        <Badge
          count={record._count?.members || 0}
          showZero
          style={{ backgroundColor: record._count?.members ? '#0891b2' : '#d9d9d9' }}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 220,
      render: (_: unknown, record: TeamData) => (
        <Space size="small">
          <Button
            type="link"
            size="small"
            icon={<UserAddOutlined />}
            onClick={() => handleOpenMemberModal(record)}
          >
            成员
          </Button>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEditTeam(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定删除此团队？"
            description="删除后无法恢复，请确认团队中无成员"
            onConfirm={() => deleteMutation.mutate(record.id)}
            okText="删除"
            cancelText="取消"
          >
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // ============ 卡片视图渲染 ============

  const renderCardView = () => {
    if (filteredTeams.length === 0) {
      return <Empty description="暂无团队" />;
    }

    return (
      <Row gutter={[16, 16]}>
        {filteredTeams.map((team) => (
          <Col xs={24} sm={12} lg={8} xl={6} key={team.id}>
            <Card
              hoverable
              size="small"
              style={{ height: '100%' }}
              actions={[
                <Tooltip title="成员管理" key="members">
                  <UserAddOutlined onClick={() => handleOpenMemberModal(team)} />
                </Tooltip>,
                <Tooltip title="编辑" key="edit">
                  <EditOutlined onClick={() => handleEditTeam(team)} />
                </Tooltip>,
                <Popconfirm
                  title="确定删除此团队？"
                  description="删除后无法恢复"
                  onConfirm={() => deleteMutation.mutate(team.id)}
                  okText="删除"
                  cancelText="取消"
                  key="delete"
                >
                  <Tooltip title="删除">
                    <DeleteOutlined style={{ color: '#ff4d4f' }} />
                  </Tooltip>
                </Popconfirm>,
              ]}
            >
              <Card.Meta
                avatar={
                  <Avatar
                    size={40}
                    style={{ backgroundColor: getAvatarColor(team.name), fontSize: 18 }}
                  >
                    {team.name.charAt(0)}
                  </Avatar>
                }
                title={
                  <Space size={8}>
                    <Text strong>{team.name}</Text>
                    <Badge
                      count={team._count?.members || 0}
                      showZero
                      style={{ backgroundColor: team._count?.members ? '#0891b2' : '#d9d9d9' }}
                    />
                  </Space>
                }
                description={
                  <div style={{ marginTop: 4 }}>
                    {team.description && (
                      <Text type="secondary" style={{ fontSize: 12, display: 'block' }} ellipsis>
                        {team.description}
                      </Text>
                    )}
                    <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {team.department ? (
                        <Tag color="purple" style={{ margin: 0 }}>{team.department.name}</Tag>
                      ) : (
                        <Tag style={{ margin: 0 }}>未归属部门</Tag>
                      )}
                      {team.leader && (
                        <Tag color="blue" style={{ margin: 0 }}>
                          <UserOutlined /> {team.leader.username}
                        </Tag>
                      )}
                    </div>
                  </div>
                }
              />
            </Card>
          </Col>
        ))}
      </Row>
    );
  };

  // ============ 成员管理 Modal 渲染 ============

  const renderMemberModal = () => {
    const allUsers = users || [];
    const currentTeamMembers = teamMembers || [];

    return (
      <AnimatedModal
        title={
          <Space>
            <TeamOutlined />
            <span>成员管理 - {memberTeam?.name}</span>
          </Space>
        }
        open={memberModalOpen}
        onCancel={handleMemberModalClose}
        onOk={handleSaveMembers}
        confirmLoading={updateMembersMutation.isPending}
        okText="保存"
        cancelText="取消"
        width={640}
        destroyOnHidden
      >
        <Spin spinning={teamMembersLoading}>
          {/* 当前团队成员展示 */}
          <div style={{ marginBottom: 16 }}>
            <Text type="secondary" style={{ fontSize: 13, marginBottom: 8, display: 'block' }}>
              当前团队成员 ({currentTeamMembers.length} 人)
            </Text>
            {currentTeamMembers.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {currentTeamMembers.map((member) => (
                  <Tag
                    key={member.id}
                    closable
                    onClose={() => {
                      setSelectedMemberIds((prev) => prev.filter((id) => id !== member.id));
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px' }}
                  >
                    <Avatar
                      size={18}
                      src={member.avatar}
                      style={
                        member.avatar
                          ? undefined
                          : { backgroundColor: getAvatarColor(member.username), fontSize: 10 }
                      }
                    >
                      {!member.avatar && member.username.charAt(0)}
                    </Avatar>
                    {member.username}
                  </Tag>
                ))}
              </div>
            ) : (
              <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
                暂无成员
              </Text>
            )}

            <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 16 }}>
              <Text type="secondary" style={{ fontSize: 13, marginBottom: 8, display: 'block' }}>
                添加/移除成员 (已选 {selectedMemberIds.length} 人)
              </Text>
              <Select
                mode="multiple"
                style={{ width: '100%' }}
                placeholder="搜索并选择团队成员"
                value={selectedMemberIds}
                onChange={setSelectedMemberIds}
                showSearch
                optionFilterProp="label"
                maxTagCount={10}
                maxTagTextLength={12}
                options={allUsers.map((u) => ({
                  value: u.id,
                  label: u.username,
                }))}
                optionRender={(option) => {
                  const user = allUsers.find((u) => u.id === option.value);
                  return (
                    <Space>
                      <Avatar
                        size={20}
                        src={user?.avatar}
                        style={
                          user?.avatar
                            ? undefined
                            : { backgroundColor: getAvatarColor(user?.username || ''), fontSize: 10 }
                        }
                      >
                        {!user?.avatar && (user?.username || '').charAt(0)}
                      </Avatar>
                      <span>{option.label}</span>
                    </Space>
                  );
                }}
              />
            </div>
          </div>
        </Spin>
      </AnimatedModal>
    );
  };

  // ============ 主渲染 ============

  return (
    <SystemPageLayout
      title="团队管理"
      subtitle={`共 ${(teams || []).length} 个团队`}
      extra={
        <Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreateTeam}>
            新建团队
          </Button>
        </Space>
      }
    >
      {/* 搜索/筛选栏 */}
      <Card size="small" style={{ marginBottom: 16 }}>
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap>
            <Input
              placeholder="搜索团队名称"
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              allowClear
              style={{ width: 240 }}
              value={keyword}
              onChange={(e) => updateSearchParams({ keyword: e.target.value || undefined })}
            />
            <Select
              placeholder="按部门筛选"
              allowClear
              style={{ width: 180 }}
              value={departmentFilter || undefined}
              onChange={(value) => updateSearchParams({ departmentId: value || undefined })}
              options={(departments || []).map((d) => ({
                value: d.id,
                label: d.name,
              }))}
            />
          </Space>
          <Segmented
            value={viewMode}
            onChange={(val) => setViewMode(val as ViewMode)}
            options={[
              {
                value: 'table',
                icon: <UnorderedListOutlined />,
                label: '列表',
              },
              {
                value: 'card',
                icon: <AppstoreOutlined />,
                label: '卡片',
              },
            ]}
          />
        </Space>
      </Card>

      {/* 内容区域 */}
      {viewMode === 'table' ? (
        <Card>
          <Table<TeamData>
            columns={columns}
            dataSource={filteredTeams}
            rowKey="id"
            loading={teamsLoading}
            pagination={{
              defaultPageSize: 10,
              pageSizeOptions: [10, 20, 50],
              showSizeChanger: true,
              showQuickJumper: true,
              showTotal: (total) => `共 ${total} 个团队`,
            }}
            locale={{ emptyText: <Empty description="暂无团队" /> }}
            size="middle"
          />
        </Card>
      ) : (
        <Spin spinning={teamsLoading}>
          {renderCardView()}
        </Spin>
      )}

      {/* 团队编辑/新建 Modal */}
      <AnimatedModal
        title={editingTeam ? '编辑团队' : '新建团队'}
        open={teamModalOpen}
        onOk={handleTeamSubmit}
        onCancel={handleTeamCancel}
        confirmLoading={saveMutation.isPending}
        okText={editingTeam ? '保存' : '创建'}
        cancelText="取消"
        width={520}
        destroyOnHidden
      >
        <div style={{ margin: '-8px 0', textAlign: 'right' }}>
          {shortcutHint && (
            <Text type="secondary" style={{ fontSize: 12 }}>{shortcutHint}</Text>
          )}
        </div>
        <Form
          form={teamForm}
          layout="vertical"
          style={{ marginTop: 16 }}
          onValuesChange={handleValuesChange}
        >
          <Form.Item
            name="name"
            label="团队名称"
            rules={[{ required: true, message: '请输入团队名称' }]}
          >
            <Input placeholder="例如: 前端开发组" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <TextArea rows={2} placeholder="团队职责和目标" />
          </Form.Item>
          <Form.Item name="departmentId" label="所属部门">
            <Select
              allowClear
              placeholder="选择部门（可选）"
              showSearch
              optionFilterProp="label"
              options={(departments || []).map((d: DepartmentOption) => ({
                value: d.id,
                label: d.name,
              }))}
            />
          </Form.Item>
          <Form.Item name="leaderId" label="团队负责人">
            <Select
              allowClear
              placeholder="选择负责人（可选）"
              showSearch
              optionFilterProp="label"
              options={(users || []).map((u: UserItem) => ({
                value: u.id,
                label: u.username,
              }))}
            />
          </Form.Item>
        </Form>
      </AnimatedModal>

      {/* 成员管理 Modal */}
      {renderMemberModal()}
    </SystemPageLayout>
  );
};

export default TeamPage;
