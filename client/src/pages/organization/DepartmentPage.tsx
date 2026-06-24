import { useState, useCallback, useMemo, type FC } from 'react';
import {
  Card, Table, Button, Tag, Space, Typography, Modal, Form, Input, Select,
  Popconfirm, Empty, Tree, Row, Col, TreeSelect, Descriptions, Avatar,
  Statistic, Badge, Divider, Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, TeamOutlined, EditOutlined, DeleteOutlined, ApartmentOutlined,
  UserOutlined, SearchOutlined, UserAddOutlined, CrownOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Text } = Typography;
const { TextArea } = Input;

// ============ 类型定义 ============

interface DepartmentItem {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  managerId: string | null;
  sortOrder: number;
  manager?: { id: string; username: string } | null;
  _count?: { members: number; children: number; teams: number };
}

interface TreeNode {
  id: string;
  name: string;
  key: string;
  title: React.ReactNode;
  children: TreeNode[];
}

interface TeamData {
  id: string;
  name: string;
  description: string | null;
  departmentId: string | null;
  leaderId: string | null;
  department?: { id: string; name: string } | null;
  leader?: { id: string; username: string; avatar: string | null } | null;
  _count?: { members: number };
}

interface UserItem {
  id: string;
  username: string;
  email?: string;
  role?: string;
  avatar?: string | null;
  departmentId?: string | null;
  teamId?: string | null;
  department?: { id: string; name: string } | null;
  team?: { id: string; name: string } | null;
  isActive?: boolean;
}

// ============ 主组件 ============

const DepartmentPage: FC = () => {
  const queryClient = useQueryClient();
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentItem | null>(null);
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [searchValue, setSearchValue] = useState('');
  const [deptForm] = Form.useForm();
  const [memberForm] = Form.useForm();

  // ============ 数据查询 ============

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<DepartmentItem[]>>('/api/departments');
      return extractDataWithDefault(res, [] as DepartmentItem[]);
    },
  });

  const { data: users } = useQuery({
    queryKey: ['users-department'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<UserItem[]>>('/api/users', { params: { pageSize: 200 } });
      return extractDataWithDefault(res, [] as UserItem[]);
    },
  });

  const { data: teams } = useQuery({
    queryKey: ['teams-department'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<TeamData[]>>('/api/teams');
      return extractDataWithDefault(res, [] as TeamData[]);
    },
  });

  // 当前选中的部门对象
  const selectedDept = useMemo(() => {
    if (!selectedDeptId || !departments) return null;
    return departments.find((d) => d.id === selectedDeptId) || null;
  }, [selectedDeptId, departments]);

  // 当前部门成员
  const currentMembers = useMemo(() => {
    if (!selectedDeptId || !users) return [];
    return users.filter((u) => u.departmentId === selectedDeptId);
  }, [selectedDeptId, users]);

  // 当前部门下属团队
  const currentTeams = useMemo(() => {
    if (!selectedDeptId || !teams) return [];
    return teams.filter((t) => t.departmentId === selectedDeptId);
  }, [selectedDeptId, teams]);

  // 子部门列表
  const childDepartments = useMemo(() => {
    if (!selectedDeptId || !departments) return [];
    return departments.filter((d) => d.parentId === selectedDeptId);
  }, [selectedDeptId, departments]);

  // ============ Mutations ============

  const saveMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      if (editingDept) return api.put(`/api/departments/${editingDept.id}`, values);
      return api.post('/api/departments', values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      setDeptModalOpen(false);
      setEditingDept(null);
      deptForm.resetFields();
      toast.success(editingDept ? '部门已更新' : '部门已创建');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/departments/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['users-department'] });
      if (selectedDeptId) setSelectedDeptId(null);
      toast.success('部门已删除');
    },
    onError: () => {
      toast.error('删除部门失败，请检查该部门下是否还有子部门、成员或团队');
    },
  });

  const updateMembersMutation = useMutation({
    mutationFn: async ({ deptId, userIds }: { deptId: string; userIds: string[] }) => {
      return api.put(`/api/departments/${deptId}/members`, { userIds });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['users-department'] });
      setMemberModalOpen(false);
      memberForm.resetFields();
      toast.success('成员已更新');
    },
  });

  // ============ 树形数据构建 ============

  const buildTreeData = useCallback(
    (depts: DepartmentItem[]): TreeNode[] => {
      const map = new Map<string, TreeNode>();
      const roots: TreeNode[] = [];

      depts.forEach((dept) => {
        map.set(dept.id, {
          id: dept.id,
          name: dept.name,
          key: dept.id,
          title: (
            <Space size={4}>
              <Text strong style={{ fontSize: 13 }}>
                {dept.name}
              </Text>
              {dept.manager && (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  - {dept.manager.username}
                </Text>
              )}
              <Text type="secondary" style={{ fontSize: 11 }}>
                ({dept._count?.members || 0}人)
              </Text>
            </Space>
          ),
          children: [],
        });
      });

      depts.forEach((dept) => {
        const node = map.get(dept.id)!;
        if (dept.parentId && map.has(dept.parentId)) {
          map.get(dept.parentId)!.children.push(node);
        } else {
          roots.push(node);
        }
      });

      return roots;
    },
    [],
  );

  // 用于 TreeSelect 的纯文本树（避免 JSX title 问题）
  const buildPlainTreeData = useCallback(
    (depts: DepartmentItem[], excludeId?: string): Array<{ title: string; value: string; key: string; children: Array<{ title: string; value: string; key: string; children: never[] }> }> => {
      const map = new Map<string, { title: string; value: string; key: string; children: Array<{ title: string; value: string; key: string; children: never[] }> }>();
      const roots: Array<{ title: string; value: string; key: string; children: Array<{ title: string; value: string; key: string; children: never[] }> }> = [];

      depts.forEach((dept) => {
        if (excludeId && dept.id === excludeId) return;
        map.set(dept.id, { title: dept.name, value: dept.id, key: dept.id, children: [] });
      });

      depts.forEach((dept) => {
        if (excludeId && dept.id === excludeId) return;
        const node = map.get(dept.id)!;
        if (dept.parentId && map.has(dept.parentId)) {
          map.get(dept.parentId)!.children.push(node);
        } else {
          roots.push(node);
        }
      });

      return roots;
    },
    [],
  );

  const treeData = useMemo(() => buildTreeData(departments || []), [departments, buildTreeData]);

  // ============ 搜索过滤部门树 ============

  const filteredTreeData = useMemo(() => {
    if (!searchValue.trim()) return treeData;

    const keyword = searchValue.trim().toLowerCase();

    const filterNodes = (nodes: TreeNode[]): TreeNode[] => {
      return nodes
        .map((node) => {
          const nameMatch = node.name.toLowerCase().includes(keyword);
          const filteredChildren = filterNodes(node.children);
          if (nameMatch || filteredChildren.length > 0) {
            return { ...node, children: filteredChildren };
          }
          return null;
        })
        .filter(Boolean) as TreeNode[];
    };

    return filterNodes(treeData);
  }, [treeData, searchValue]);

  // ============ 事件处理 ============

  const handleSelectDept = (keys: React.Key[]) => {
    if (keys.length > 0) {
      setSelectedDeptId(keys[0] as string);
    }
  };

  const handleOpenMemberModal = () => {
    if (!selectedDept) return;
    memberForm.setFieldsValue({
      userIds: currentMembers.map((m) => m.id),
    });
    setMemberModalOpen(true);
  };

  const handleUpdateMembers = (values: { userIds: string[] }) => {
    if (!selectedDeptId) return;
    updateMembersMutation.mutate({ deptId: selectedDeptId, userIds: values.userIds });
  };

  // ============ 团队列表列定义 ============

  const teamColumns: ColumnsType<TeamData> = [
    {
      title: '团队名称',
      dataIndex: 'name',
      key: 'name',
      width: 160,
      render: (name: string) => (
        <Space>
          <TeamOutlined style={{ color: '#0891b2' }} />
          <Text strong>{name}</Text>
        </Space>
      ),
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      render: (desc: string | null) => desc || <Text type="secondary">-</Text>,
    },
    {
      title: '负责人',
      dataIndex: 'leader',
      key: 'leader',
      width: 140,
      render: (leader: { id: string; username: string; avatar: string | null } | null) =>
        leader ? (
          <Space>
            <Avatar size={22} src={leader.avatar} style={{ backgroundColor: '#0891b2', fontSize: 11 }}>
              {leader.username.charAt(0)}
            </Avatar>
            {leader.username}
          </Space>
        ) : (
          <Text type="secondary">未指定</Text>
        ),
    },
    {
      title: '成员数',
      key: 'memberCount',
      width: 80,
      render: (_: unknown, record: TeamData) => <Tag>{record._count?.members || 0}</Tag>,
    },
  ];

  // ============ 渲染 ============

  return (
    <SystemPageLayout
      title="组织架构管理"
      subtitle="管理部门结构、成员分配与团队归属"
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditingDept(null);
            deptForm.resetFields();
            setDeptModalOpen(true);
          }}
        >
          新建部门
        </Button>
      }
    >
      <Row gutter={16}>
        {/* ===== 左侧：部门树 ===== */}
        <Col xs={24} md={8} lg={7}>
          <Card
            title={
              <Space>
                <ApartmentOutlined />
                <span>部门树</span>
              </Space>
            }
            style={{ height: '100%' }}
            styles={{ body: { padding: '12px 16px' } }}
          >
            <Input
              placeholder="搜索部门..."
              prefix={<SearchOutlined />}
              allowClear
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              style={{ marginBottom: 12 }}
              size="small"
            />
            {departments && departments.length > 0 ? (
              filteredTreeData.length > 0 ? (
                <Tree
                  showLine={{ showLeafIcon: false }}
                  defaultExpandAll
                  selectedKeys={selectedDeptId ? [selectedDeptId] : []}
                  treeData={filteredTreeData}
                  onSelect={handleSelectDept}
                  style={{ fontSize: 13 }}
                />
              ) : (
                <Empty description="未找到匹配的部门" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              )
            ) : (
              <Empty description="暂无部门" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>
        </Col>

        {/* ===== 右侧：部门详情 ===== */}
        <Col xs={24} md={16} lg={17}>
          {!selectedDept ? (
            <Card style={{ minHeight: 400 }}>
              <Empty
                description="请从左侧选择部门查看详情"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                style={{ marginTop: 120 }}
              />
            </Card>
          ) : (
            <Space orientation="vertical" size={16} style={{ width: '100%' }}>
              {/* ---- 统计卡片 ---- */}
              <Row gutter={[12, 12]}>
                <Col xs={8} sm={8}>
                  <Card size="small" styles={{ body: { padding: '16px 20px' } }}>
                    <Statistic
                      title="成员数"
                      value={selectedDept._count?.members || 0}
                      prefix={<UserOutlined style={{ color: '#0891b2' }} />}
                      valueStyle={{ color: '#0891b2', fontSize: 24 }}
                    />
                  </Card>
                </Col>
                <Col xs={8} sm={8}>
                  <Card size="small" styles={{ body: { padding: '16px 20px' } }}>
                    <Statistic
                      title="子部门数"
                      value={selectedDept._count?.children || 0}
                      prefix={<ApartmentOutlined style={{ color: '#9333ea' }} />}
                      valueStyle={{ color: '#9333ea', fontSize: 24 }}
                    />
                  </Card>
                </Col>
                <Col xs={8} sm={8}>
                  <Card size="small" styles={{ body: { padding: '16px 20px' } }}>
                    <Statistic
                      title="团队数"
                      value={selectedDept._count?.teams || 0}
                      prefix={<TeamOutlined style={{ color: '#13c2c2' }} />}
                      valueStyle={{ color: '#13c2c2', fontSize: 24 }}
                    />
                  </Card>
                </Col>
              </Row>

              {/* ---- 部门基本信息 ---- */}
              <Card
                title={
                  <Space>
                    <ApartmentOutlined />
                    <span>{selectedDept.name}</span>
                    {selectedDept._count?.members === 0 && (
                      <Tag color="orange" style={{ fontSize: 11 }}>暂无成员</Tag>
                    )}
                  </Space>
                }
                extra={
                  <Space>
                    <Button
                      size="small"
                      icon={<UserAddOutlined />}
                      onClick={handleOpenMemberModal}
                    >
                      成员管理
                    </Button>
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => {
                        setEditingDept(selectedDept);
                        deptForm.setFieldsValue(selectedDept);
                        setDeptModalOpen(true);
                      }}
                    >
                      编辑
                    </Button>
                    <Popconfirm
                      title="确定删除此部门？"
                      description="删除前需确保该部门下无子部门、成员和团队"
                      onConfirm={() => {
                        deleteMutation.mutate(selectedDept.id);
                      }}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />}>
                        删除
                      </Button>
                    </Popconfirm>
                  </Space>
                }
              >
                <Descriptions column={{ xs: 1, sm: 2, md: 3 }} size="small" bordered>
                  <Descriptions.Item label="部门名称">{selectedDept.name}</Descriptions.Item>
                  <Descriptions.Item label="负责人">
                    {selectedDept.manager ? (
                      <Space>
                        <Avatar size={22} style={{ backgroundColor: '#0891b2', fontSize: 11 }}>
                          {selectedDept.manager.username.charAt(0)}
                        </Avatar>
                        <Text>{selectedDept.manager.username}</Text>
                        <Tag color="gold" icon={<CrownOutlined />} style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>
                          负责人
                        </Tag>
                      </Space>
                    ) : (
                      <Text type="secondary">未指定</Text>
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label="上级部门">
                    {selectedDept.parentId
                      ? departments?.find((d) => d.id === selectedDept.parentId)?.name || (
                          <Text type="secondary">未知</Text>
                        )
                      : <Tag>顶级部门</Tag>}
                  </Descriptions.Item>
                  <Descriptions.Item label="描述" span={3}>
                    {selectedDept.description || <Text type="secondary">暂无描述</Text>}
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              {/* ---- 部门成员列表 ---- */}
              <Card
                title={
                  <Space>
                    <UserOutlined />
                    <span>部门成员</span>
                    <Badge
                      count={currentMembers.length}
                      showZero
                      style={{ backgroundColor: '#0891b2' }}
                    />
                  </Space>
                }
                extra={
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    icon={<UserAddOutlined />}
                    onClick={handleOpenMemberModal}
                  >
                    管理成员
                  </Button>
                }
                styles={{ body: { padding: currentMembers.length > 0 ? '12px 16px' : '24px 16px' } }}
              >
                {currentMembers.length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {currentMembers.map((user) => (
                      <Tooltip
                        key={user.id}
                        title={`${user.username}${user.role ? ` | ${user.role}` : ''}${user.email ? ` | ${user.email}` : ''}`}
                      >
                        <Tag
                          style={{
                            padding: '4px 10px',
                            fontSize: 13,
                            borderRadius: 6,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <Avatar
                            size={20}
                            src={user.avatar}
                            style={{ backgroundColor: '#0891b2', fontSize: 10, flexShrink: 0 }}
                          >
                            {user.username.charAt(0)}
                          </Avatar>
                          {user.username}
                          {user.role && (
                            <Text type="secondary" style={{ fontSize: 11 }}>
                              ({user.role})
                            </Text>
                          )}
                        </Tag>
                      </Tooltip>
                    ))}
                  </div>
                ) : (
                  <Empty
                    description="暂无成员，点击'管理成员'添加"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                )}
              </Card>

              {/* ---- 子部门列表 ---- */}
              {childDepartments.length > 0 && (
                <Card
                  title={
                    <Space>
                      <ApartmentOutlined />
                      <span>下属部门</span>
                      <Badge
                        count={childDepartments.length}
                        showZero
                        style={{ backgroundColor: '#9333ea' }}
                      />
                    </Space>
                  }
                  size="small"
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {childDepartments.map((child) => (
                      <Tag
                        key={child.id}
                        color="purple"
                        style={{
                          cursor: 'pointer',
                          padding: '4px 10px',
                          fontSize: 13,
                          borderRadius: 6,
                        }}
                        onClick={() => setSelectedDeptId(child.id)}
                      >
                        <ApartmentOutlined style={{ marginRight: 4 }} />
                        {child.name}
                        <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>
                          ({child._count?.members || 0}人)
                        </Text>
                      </Tag>
                    ))}
                  </div>
                </Card>
              )}

              {/* ---- 下属团队列表 ---- */}
              <Card
                title={
                  <Space>
                    <TeamOutlined />
                    <span>下属团队</span>
                    <Badge
                      count={currentTeams.length}
                      showZero
                      style={{ backgroundColor: '#13c2c2' }}
                    />
                  </Space>
                }
                styles={{ body: { padding: currentTeams.length > 0 ? 0 : '24px 16px' } }}
              >
                {currentTeams.length > 0 ? (
                  <Table<TeamData>
                    columns={teamColumns}
                    dataSource={currentTeams}
                    rowKey="id"
                    pagination={false}
                    size="small"
                    showHeader={true}
                  />
                ) : (
                  <Empty
                    description="暂无下属团队"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                )}
              </Card>
            </Space>
          )}
        </Col>
      </Row>

      {/* ===== 新建/编辑部门 Modal ===== */}
      <Modal
        title={editingDept ? '编辑部门' : '新建部门'}
        open={deptModalOpen}
        onCancel={() => {
          setDeptModalOpen(false);
          setEditingDept(null);
          deptForm.resetFields();
        }}
        onOk={() => deptForm.submit()}
        confirmLoading={saveMutation.isPending}
        width={520}
        destroyOnClose
      >
        <Form form={deptForm} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="name" label="部门名称" rules={[{ required: true, message: '请输入部门名称' }]}>
            <Input placeholder="例如: 技术部" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <TextArea rows={3} placeholder="部门职责和目标描述" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="managerId" label="负责人">
                <Select
                  allowClear
                  placeholder="选择负责人"
                  showSearch
                  optionFilterProp="label"
                  options={(users || []).map((u: UserItem) => ({
                    value: u.id,
                    label: u.username,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="parentId" label="上级部门">
                <TreeSelect
                  treeData={buildPlainTreeData(
                    departments || [],
                    editingDept?.id,
                  )}
                  placeholder="无（顶级部门）"
                  allowClear
                  treeDefaultExpandAll
                  showSearch
                  treeNodeFilterProp="title"
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* ===== 成员管理 Modal ===== */}
      <Modal
        title={
          <Space>
            <UserAddOutlined />
            <span>成员管理 - {selectedDept?.name}</span>
          </Space>
        }
        open={memberModalOpen}
        onCancel={() => {
          setMemberModalOpen(false);
          memberForm.resetFields();
        }}
        onOk={() => memberForm.submit()}
        confirmLoading={updateMembersMutation.isPending}
        width={560}
        destroyOnClose
      >
        <div style={{ marginBottom: 16 }}>
          <Space>
            <InfoCircleOutlined style={{ color: '#0891b2' }} />
            <Text type="secondary">
              选择属于该部门的成员。保存后将更新所选用户的部门归属。
            </Text>
          </Space>
        </div>
        <Form form={memberForm} layout="vertical" onFinish={handleUpdateMembers}>
          <Form.Item name="userIds" label="部门成员">
            <Select
              mode="multiple"
              placeholder="搜索并选择成员"
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              options={(users || []).map((u: UserItem) => ({
                value: u.id,
                label: (
                  <Space>
                    <Avatar size={18} src={u.avatar} style={{ backgroundColor: '#0891b2', fontSize: 9 }}>
                      {u.username.charAt(0)}
                    </Avatar>
                    {u.username}
                    {u.departmentId && u.departmentId !== selectedDeptId && (
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        (原: {departments?.find((d) => d.id === u.departmentId)?.name || '其他部门'})
                      </Text>
                    )}
                  </Space>
                ),
              }))}
              optionRender={(option) => option.label}
              style={{ width: '100%' }}
            />
          </Form.Item>
        </Form>
        {currentMembers.length > 0 && (
          <>
            <Divider style={{ marginTop: 8, marginRight: 0, marginBottom: 12, marginLeft: 0 }}>当前成员</Divider>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {currentMembers.map((user) => (
                <Tag
                  key={user.id}
                  style={{
                    padding: '2px 8px',
                    fontSize: 12,
                    borderRadius: 4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Avatar size={16} src={user.avatar} style={{ backgroundColor: '#0891b2', fontSize: 8 }}>
                    {user.username.charAt(0)}
                  </Avatar>
                  {user.username}
                </Tag>
              ))}
            </div>
          </>
        )}
      </Modal>
    </SystemPageLayout>
  );
};

export default DepartmentPage;
