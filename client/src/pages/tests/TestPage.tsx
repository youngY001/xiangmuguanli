import { useState, useMemo, type FC } from 'react';
import {
  Card, Table, Button, Tag, Space, Typography, Modal, Form, Input, Select,
  Row, Col, Statistic, Popconfirm, Empty, Progress, Tabs,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, ExperimentOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import LazyChart from '@/components/ui/LazyChart';

const { Title, Text } = Typography;
const { TextArea } = Input;

// ============ 类型 ============

interface TestPlanData {
  id: string; projectId: string; name: string; description: string | null;
  status: string; sprintId?: string | null; startDate: string | null; endDate: string | null;
  sprint?: { id: string; name: string } | null;
  createdBy?: { id: string; username: string };
  _count?: { executions: number };
}

interface TestCaseData {
  id: string; testPlanId: string | null; title: string; description: string | null;
  steps: string | null; expectedResult: string | null;
  type: string; priority: string; status: string;
  requirementId: string | null; taskId: string | null;
  requirement?: { id: string; title: string } | null;
  createdBy?: { id: string; username: string };
  _count?: { executions: number };
}

interface ExecutionData {
  id: string; testCaseId: string; testPlanId: string;
  status: string; actualResult: string | null; notes: string | null;
  executedAt: string | null;
  testCase: { id: string; title: string; type: string; priority: string };
  executedBy: { id: string; username: string };
}

interface PlanStats {
  totalCases: number; executedCases: number;
  byStatus: Record<string, number>; passRate: number;
}

interface ProjectOption { id: string; name: string; }

// ============ 常量 ============

const PLAN_STATUS_OPTIONS = [
  { value: 'draft', label: '草稿', color: '#8c8c8c' },
  { value: 'active', label: '执行中', color: '#0891b2' },
  { value: 'completed', label: '已完成', color: '#52c41a' },
];

const CASE_TYPE_OPTIONS = [
  { value: 'functional', label: '功能测试' }, { value: 'performance', label: '性能测试' },
  { value: 'security', label: '安全测试' }, { value: 'ui', label: 'UI测试' },
  { value: 'api', label: 'API测试' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: '低', color: '#8c8c8c' }, { value: 'medium', label: '中', color: '#0891b2' },
  { value: 'high', label: '高', color: '#fa8c16' }, { value: 'critical', label: '严重', color: '#ff4d4f' },
];

const CASE_STATUS = [
  { value: 'draft', label: '草稿', color: '#8c8c8c' }, { value: 'ready', label: '就绪', color: '#0891b2' },
  { value: 'running', label: '执行中', color: '#fa8c16' }, { value: 'passed', label: '通过', color: '#52c41a' },
  { value: 'failed', label: '失败', color: '#ff4d4f' }, { value: 'skipped', label: '跳过', color: '#faad14' },
];

const EXEC_STATUS = [
  { value: 'passed', label: '通过', color: '#52c41a' }, { value: 'failed', label: '失败', color: '#ff4d4f' },
  { value: 'blocked', label: '阻塞', color: '#fa8c16' }, { value: 'skipped', label: '跳过', color: '#8c8c8c' },
];

// ============ 主组件 ============

const TestPage: FC = () => {
  const queryClient = useQueryClient();
  const [selectedProject, setSelectedProject] = useState<string | undefined>();
  const [selectedPlan, setSelectedPlan] = useState<TestPlanData | null>(null);
  const [planModal, setPlanModal] = useState(false);
  const [caseModal, setCaseModal] = useState(false);
  const [execModal, setExecModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<TestPlanData | null>(null);
  const [editingCase, setEditingCase] = useState<TestCaseData | null>(null);
  const [executingCase, setExecutingCase] = useState<TestCaseData | null>(null);
  const [planForm] = Form.useForm();
  const [caseForm] = Form.useForm();
  const [execForm] = Form.useForm();

  const { data: projects } = useQuery({
    queryKey: ['projects-select'], queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectOption[]>>('/api/projects', { params: { pageSize: 100 } });
      return extractDataWithDefault(res, [] as ProjectOption[]);
    },
  });

  const { data: plans, isLoading } = useQuery({
    queryKey: ['test-plans', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return [];
      const res = await api.get<ApiResponse<TestPlanData[]>>(`/api/projects/${selectedProject}/test-plans`);
      return extractDataWithDefault(res, [] as TestPlanData[]);
    },
    enabled: !!selectedProject,
  });

  const { data: testCases, isLoading: casesLoading } = useQuery({
    queryKey: ['test-cases', selectedPlan?.id],
    queryFn: async () => {
      if (!selectedPlan?.id) return [];
      const res = await api.get<ApiResponse<TestCaseData[]>>(`/api/test-plans/${selectedPlan.id}/test-cases`);
      return extractDataWithDefault(res, [] as TestCaseData[]);
    },
    enabled: !!selectedPlan?.id,
  });

  const { data: stats } = useQuery({
    queryKey: ['plan-stats', selectedPlan?.id],
    queryFn: async () => {
      if (!selectedPlan?.id) return null;
      const res = await api.get<ApiResponse<PlanStats>>(`/api/test-plans/${selectedPlan.id}/stats`);
      return extractDataWithDefault(res, null as PlanStats | null);
    },
    enabled: !!selectedPlan?.id,
  });

  const { data: _executions } = useQuery({
    queryKey: ['executions', selectedPlan?.id],
    queryFn: async () => {
      if (!selectedPlan?.id) return [];
      const res = await api.get<ApiResponse<ExecutionData[]>>(`/api/test-plans/${selectedPlan.id}/executions`);
      return extractDataWithDefault(res, [] as ExecutionData[]);
    },
    enabled: !!selectedPlan?.id,
  });

  // Mutations
  const planSave = useMutation({
    mutationFn: async (values: any) => {
      if (editingPlan) return api.put(`/api/test-plans/${editingPlan.id}`, values);
      return api.post(`/api/projects/${selectedProject}/test-plans`, values);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['test-plans'] }); setPlanModal(false); setEditingPlan(null); planForm.resetFields(); toast.success('已保存'); },
  });
  const planDelete = useMutation({
    mutationFn: (id: string) => api.delete(`/api/test-plans/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['test-plans'] }); if (selectedPlan?.id === id) setSelectedPlan(null); toast.success('已删除'); },
  });
  const caseSave = useMutation({
    mutationFn: async (values: any) => {
      if (editingCase) return api.put(`/api/test-cases/${editingCase.id}`, values);
      return api.post(`/api/test-plans/${selectedPlan!.id}/test-cases`, values);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['test-cases'] }); setCaseModal(false); setEditingCase(null); caseForm.resetFields(); toast.success('已保存'); },
  });
  const caseDelete = useMutation({
    mutationFn: (id: string) => api.delete(`/api/test-cases/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['test-cases'] }); toast.success('已删除'); },
  });
  const execSave = useMutation({
    mutationFn: (values: any) => api.post('/api/test-executions', { ...values, testCaseId: executingCase!.id, testPlanId: selectedPlan!.id }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['test-cases'] }); queryClient.invalidateQueries({ queryKey: ['plan-stats'] }); queryClient.invalidateQueries({ queryKey: ['executions'] }); setExecModal(false); execForm.resetFields(); toast.success('执行结果已记录'); },
  });

  // 饼图
  const pieOption = useMemo(() => ({
    tooltip: { trigger: 'item' as const },
    legend: { bottom: '0%' },
    series: [{
      name: '用例状态', type: 'pie' as const, radius: ['40%', '70%'],
      data: CASE_STATUS.map((s) => ({ name: s.label, value: stats?.byStatus?.[s.value] || 0 })),
      label: { formatter: '{b}: {c}' },
    }],
  }), [stats]);

  // 计划表格列
  const planColumns: ColumnsType<TestPlanData> = [
    { title: '计划名称', dataIndex: 'name', key: 'name', width: 200, render: (n: string) => <Text strong><ExperimentOutlined style={{ marginRight: 6 }} />{n}</Text> },
    { title: '状态', dataIndex: 'status', key: 'status', width: 80, render: (s: string) => { const c = PLAN_STATUS_OPTIONS.find((o) => o.value === s); return <Tag color={c?.color}>{c?.label}</Tag>; } },
    { title: '关联Sprint', dataIndex: 'sprint', key: 'sprint', width: 120, render: (s: any) => s ? <Tag>{s.name}</Tag> : '-' },
    { title: '创建人', dataIndex: 'createdBy', key: 'createdBy', width: 90, render: (u: any) => u?.username || '-' },
    {
      title: '操作', key: 'actions', width: 100,
      render: (_: unknown, r: TestPlanData) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => { setEditingPlan(r); planForm.setFieldsValue(r); setPlanModal(true); }}>编辑</Button>
          <Popconfirm title="确定删除？" onConfirm={() => planDelete.mutate(r.id)}><Button type="link" size="small" danger>删除</Button></Popconfirm>
        </Space>
      ),
    },
  ];

  // 用例表格列
  const caseColumns: ColumnsType<TestCaseData> = [
    { title: '用例标题', dataIndex: 'title', key: 'title', width: 250, render: (t: string) => <Text strong>{t}</Text> },
    { title: '类型', dataIndex: 'type', key: 'type', width: 90, render: (t: string) => { const c = CASE_TYPE_OPTIONS.find((o) => o.value === t); return <Tag>{c?.label || t}</Tag>; } },
    { title: '优先级', dataIndex: 'priority', key: 'priority', width: 80, render: (p: string) => { const c = PRIORITY_OPTIONS.find((o) => o.value === p); return <Tag color={c?.color}>{c?.label}</Tag>; } },
    {
      title: '状态', dataIndex: 'status', key: 'status', width: 80,
      render: (s: string) => { const c = CASE_STATUS.find((o) => o.value === s); return <Tag color={c?.color}>{c?.label}</Tag>; },
    },
    { title: '关联需求', dataIndex: 'requirement', key: 'requirement', width: 120, render: (r: any) => r ? <Tag color="blue">{r.title}</Tag> : '-' },
    {
      title: '操作', key: 'actions', width: 180,
      render: (_: unknown, r: TestCaseData) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => { setEditingCase(r); caseForm.setFieldsValue(r); setCaseModal(true); }}>编辑</Button>
          <Button type="link" size="small" onClick={() => { setExecutingCase(r); execForm.resetFields(); setExecModal(true); }}>执行</Button>
          <Popconfirm title="确定删除？" onConfirm={() => caseDelete.mutate(r.id)}><Button type="link" size="small" danger>删除</Button></Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}><ExperimentOutlined style={{ marginRight: 8, color: '#9333ea' }} />测试管理</Title>
        <Space>
          <Select showSearch placeholder="选择项目" style={{ width: 200 }} value={selectedProject} onChange={(v) => { setSelectedProject(v); setSelectedPlan(null); }} allowClear
            options={(projects || []).map((p: ProjectOption) => ({ value: p.id, label: p.name }))} />
          <Button icon={<PlusOutlined />} disabled={!selectedProject} onClick={() => { setEditingPlan(null); planForm.resetFields(); setPlanModal(true); }}>新建测试计划</Button>
        </Space>
      </div>

      {!selectedProject ? <Card><Empty description="请先选择项目" /></Card> : (
        <Tabs defaultActiveKey="plans" items={[
          {
            key: 'plans', label: '测试计划',
            children: (
              <Table<TestPlanData>
                columns={planColumns} dataSource={plans || []} rowKey="id" loading={isLoading} pagination={false}
                locale={{ emptyText: <Empty description="暂无测试计划，点击右上角新建" /> }}
                onRow={(record) => ({
                  onClick: () => setSelectedPlan(record),
                  style: { cursor: 'pointer', background: selectedPlan?.id === record.id ? 'var(--color-bg-blue)' : undefined },
                })}
              />
            ),
          },
          {
            key: 'cases', label: `测试用例 (${testCases?.length || 0})`, disabled: !selectedPlan,
            children: !selectedPlan ? <Empty description="请先在左侧选择测试计划" /> : (
              <>
                {stats && (
                  <Row gutter={16} style={{ marginBottom: 16 }}>
                    <Col xs={12} sm={4}><Card size="small"><Statistic title="总用例" value={stats.totalCases} /></Card></Col>
                    <Col xs={12} sm={4}><Card size="small"><Statistic title="已执行" value={stats.executedCases} styles={{ content: { color: '#0891b2' } }} /></Card></Col>
                    <Col xs={12} sm={4}><Card size="small"><Statistic title="通过率" value={stats.passRate} suffix="%" styles={{ content: { color: stats.passRate >= 80 ? '#52c41a' : '#fa8c16' } }} /></Card></Col>
                    <Col xs={12} sm={12}>
                      {stats.totalCases > 0 && <Progress percent={Math.round((stats.executedCases / stats.totalCases) * 100)} format={() => `${stats.executedCases}/${stats.totalCases}`} />}
                    </Col>
                  </Row>
                )}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                  {stats && stats.totalCases > 0 && (
                    <Card style={{ width: 200, flexShrink: 0 }}>
                      <LazyChart option={pieOption} height={200} />
                    </Card>
                  )}
                  <div style={{ flex: 1 }}>
                    <Button type="dashed" icon={<PlusOutlined />} block style={{ marginBottom: 12 }}
                      onClick={() => { setEditingCase(null); caseForm.resetFields(); setCaseModal(true); }}>
                      添加测试用例
                    </Button>
                    <Table<TestCaseData>
                      columns={caseColumns} dataSource={testCases || []} rowKey="id" loading={casesLoading}
                      pagination={false} size="small"
                      locale={{ emptyText: <Empty description="暂无测试用例" /> }}
                    />
                  </div>
                </div>
              </>
            ),
          },
        ]} />
      )}

      {/* 计划弹窗 */}
      <Modal title={editingPlan ? '编辑测试计划' : '新建测试计划'} open={planModal}
        onCancel={() => { setPlanModal(false); setEditingPlan(null); planForm.resetFields(); }}
        onOk={() => planForm.submit()} confirmLoading={planSave.isPending} width={500}>
        <Form form={planForm} layout="vertical" onFinish={(values) => planSave.mutate(values)}>
          <Form.Item name="name" label="计划名称" rules={[{ required: true }]}><Input placeholder="Sprint 1 测试计划" /></Form.Item>
          <Form.Item name="description" label="描述"><TextArea rows={2} /></Form.Item>
          {editingPlan && <Form.Item name="status" label="状态"><Select options={PLAN_STATUS_OPTIONS} /></Form.Item>}
        </Form>
      </Modal>

      {/* 用例弹窗 */}
      <Modal title={editingCase ? '编辑测试用例' : '新建测试用例'} open={caseModal}
        onCancel={() => { setCaseModal(false); setEditingCase(null); caseForm.resetFields(); }}
        onOk={() => caseForm.submit()} confirmLoading={caseSave.isPending} width={600}>
        <Form form={caseForm} layout="vertical" onFinish={(values) => caseSave.mutate(values)}>
          <Form.Item name="title" label="用例标题" rules={[{ required: true }]}><Input placeholder="例如: 用户登录功能测试" /></Form.Item>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="type" label="类型" initialValue="functional"><Select options={CASE_TYPE_OPTIONS} /></Form.Item></Col>
            <Col span={12}><Form.Item name="priority" label="优先级" initialValue="medium"><Select options={PRIORITY_OPTIONS} /></Form.Item></Col>
          </Row>
          <Form.Item name="steps" label="测试步骤"><TextArea rows={3} placeholder="1. 打开登录页面&#10;2. 输入用户名和密码&#10;3. 点击登录" /></Form.Item>
          <Form.Item name="expectedResult" label="预期结果"><TextArea rows={2} placeholder="成功登录并跳转到仪表盘" /></Form.Item>
          {editingCase && <Form.Item name="status" label="状态"><Select options={CASE_STATUS} /></Form.Item>}
        </Form>
      </Modal>

      {/* 执行弹窗 */}
      <Modal title="记录执行结果" open={execModal}
        onCancel={() => { setExecModal(false); execForm.resetFields(); }}
        onOk={() => execForm.submit()} confirmLoading={execSave.isPending} width={450}>
        <p><Text strong>用例: </Text>{executingCase?.title}</p>
        <Form form={execForm} layout="vertical" onFinish={(values) => execSave.mutate(values)}>
          <Form.Item name="status" label="执行结果" rules={[{ required: true }]} initialValue="passed">
            <Select options={EXEC_STATUS} />
          </Form.Item>
          <Form.Item name="actualResult" label="实际结果"><TextArea rows={2} placeholder="实际观察到的结果" /></Form.Item>
          <Form.Item name="notes" label="备注"><Input placeholder="额外说明" /></Form.Item>
        </Form>
      </Modal>
      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={planForm} style={{ display: 'none' }} />
      <Form form={caseForm} style={{ display: 'none' }} />
      <Form form={execForm} style={{ display: 'none' }} />
    </div>
  );
};

export default TestPage;