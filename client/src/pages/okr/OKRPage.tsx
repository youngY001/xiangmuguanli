import { useState, useCallback, type FC } from 'react';
import {
  Card, Button, Tag, Space, Typography, Modal, Form, Input, Select,
  Row, Col, Statistic, Progress, Popconfirm, InputNumber,
  Tooltip, Slider,
} from 'antd';
import {
  PlusOutlined, AimOutlined, TrophyOutlined, EditOutlined, DeleteOutlined,
  CheckCircleOutlined, ArrowRightOutlined, SwapOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import EmptyState from '@/components/feedback/EmptyState';

const { Title, Text } = Typography;
const { TextArea } = Input;

interface KeyResultData {
  id: string;
  objectiveId: string;
  title: string;
  type: string;
  unit: string | null;
  target: number;
  current: number;
  status: string;
  sortOrder: number;
}

interface ObjectiveData {
  id: string;
  title: string;
  description: string | null;
  status: string;
  progress: number;
  period: string;
  periodStart: string | null;
  periodEnd: string | null;
  project?: { id: string; name: string } | null;
  owner?: { id: string; username: string };
  keyResults: KeyResultData[];
  children?: { id: string; title: string; progress: number; status: string }[];
}

interface ProjectOption { id: string; name: string; }
interface UserOption { id: string; username: string; }

const PERIOD_OPTIONS = [
  { value: 'weekly', label: '本周' }, { value: 'monthly', label: '本月' },
  { value: 'quarterly', label: '本季度' }, { value: 'annual', label: '本年度' },
];

const KR_TYPE_OPTIONS = [
  { value: 'percentage', label: '百分比(%)' }, { value: 'number', label: '数值' }, { value: 'boolean', label: '布尔' },
];

const OKRPage: FC = () => {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [krModalOpen, setKrModalOpen] = useState(false);
  const [editingObj, setEditingObj] = useState<ObjectiveData | null>(null);
  const [editingKr, setEditingKr] = useState<KeyResultData | null>(null);
  const [form] = Form.useForm();
  const [krForm] = Form.useForm();

  const { data: projects } = useQuery({
    queryKey: ['projects-select'], queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectOption[]>>('/api/projects', { params: { pageSize: 100 } });
      return extractDataWithDefault(res, [] as ProjectOption[]);
    },
  });

  const { data: users } = useQuery({
    queryKey: ['users-select'], queryFn: async () => {
      const res = await api.get<ApiResponse<UserOption[]>>('/api/users', { params: { pageSize: 200 } });
      return extractDataWithDefault(res, [] as UserOption[]);
    },
  });

  const { data: objectives, _isLoading } = useQuery({
    queryKey: ['objectives'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ObjectiveData[]>>('/api/objectives');
      return extractDataWithDefault(res, [] as ObjectiveData[]);
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (values: any) => {
      if (editingObj) return api.put(`/api/objectives/${editingObj.id}`, values);
      return api.post('/api/objectives', values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['objectives'] });
      setModalOpen(false); setEditingObj(null); form.resetFields();
      toast.success(editingObj ? '目标已更新' : '目标已创建');
    },
    onError: () => { toast.error(editingObj ? '更新目标失败' : '创建目标失败'); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/objectives/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['objectives'] }); toast.success('已删除'); },
    onError: () => { toast.error('删除失败'); },
  });

  const krSaveMutation = useMutation({
    mutationFn: async (values: any) => {
      if (editingKr) return api.put(`/api/key-results/${editingKr.id}`, values);
      return api.post(`/api/objectives/${editingObj!.id}/key-results`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['objectives'] });
      setKrModalOpen(false); setEditingKr(null); krForm.resetFields();
      toast.success('关键结果已保存');
    },
    onError: () => { toast.error('保存关键结果失败'); },
  });

  const krDeleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/key-results/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['objectives'] }); toast.success('已删除'); },
    onError: () => { toast.error('删除失败'); },
  });

  // 快速更新关键结果进度
  const krProgressMutation = useMutation({
    mutationFn: async ({ id, current }: { id: string; current: number }) => {
      const res = await api.put(`/api/key-results/${id}`, { current });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['objectives'] });
      toast.success('进度已更新');
    },
    onError: () => { toast.error('更新进度失败'); },
  });

  // 快速切换 OKR 状态
  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await api.put(`/api/objectives/${id}`, { status });
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['objectives'] });
      const statusLabel = variables.status === 'active' ? '进行中' : variables.status === 'completed' ? '已完成' : '已取消';
      toast.success(`状态已切换为: ${statusLabel}`);
    },
    onError: () => { toast.error('状态切换失败'); },
  });

  const handleQuickProgressUpdate = useCallback((krId: string, current: number) => {
    krProgressMutation.mutate({ id: krId, current });
  }, [krProgressMutation]);

  const handleStatusChange = useCallback((objId: string, status: string) => {
    statusMutation.mutate({ id: objId, status });
  }, [statusMutation]);

  const activeObjs = objectives?.filter((o) => o.status === 'active') || [];
  const completedObjs = objectives?.filter((o) => o.status === 'completed') || [];
  const avgProgress = activeObjs.length > 0 ? Math.round(activeObjs.reduce((s, o) => s + o.progress, 0) / activeObjs.length) : 0;

  const openKrModal = (obj: ObjectiveData, kr?: KeyResultData) => {
    setEditingObj(obj);
    setEditingKr(kr || null);
    if (kr) { krForm.setFieldsValue(kr); }
    else { krForm.resetFields(); }
    setKrModalOpen(true);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}><TrophyOutlined style={{ marginRight: 8, color: '#fa8c16' }} />OKR 目标管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingObj(null); form.resetFields(); setModalOpen(true); }}>
          新建目标
        </Button>
      </div>

      <Row gutter={16} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={6}><Card size="small"><Statistic title="全部目标" value={(objectives || []).length} prefix={<AimOutlined />} /></Card></Col>
        <Col xs={12} sm={6}><Card size="small"><Statistic title="进行中" value={activeObjs.length} styles={{ content: { color: '#0891b2' } }} /></Card></Col>
        <Col xs={12} sm={6}><Card size="small"><Statistic title="已完成" value={completedObjs.length} styles={{ content: { color: '#52c41a' } }} /></Card></Col>
        <Col xs={12} sm={6}><Card size="small"><Statistic title="平均进度" value={avgProgress} suffix="%" /></Card></Col>
      </Row>

      {!objectives || objectives.length === 0 ? (
        <Card><EmptyState preset="default" title="暂无目标" description="点击右上角创建第一个 OKR" /></Card>
      ) : (
        objectives.map((obj) => (
          <Card
            key={obj.id}
            style={{ marginBottom: 16 }}
            title={
              <Space>
                <AimOutlined style={{ color: '#0891b2' }} />
                <Text strong style={{ fontSize: 16 }}>{obj.title}</Text>
                <Tag color={obj.status === 'active' ? 'blue' : obj.status === 'completed' ? 'green' : 'default'}>{obj.status === 'active' ? '进行中' : obj.status === 'completed' ? '已完成' : '已取消'}</Tag>
                {obj.project && <Tag color="purple">{obj.project.name}</Tag>}
              </Space>
            }
            extra={
              <Space>
                {/* 快速状态切换 */}
                {obj.status === 'active' && (
                  <>
                    <Tooltip title="标记为已完成">
                      <Button
                        size="small"
                        type="primary"
                        ghost
                        icon={<CheckCircleOutlined />}
                        onClick={() => handleStatusChange(obj.id, 'completed')}
                        loading={statusMutation.isPending}
                        style={{ borderColor: '#52c41a', color: '#52c41a' }}
                      >
                        完成
                      </Button>
                    </Tooltip>
                    <Popconfirm title="确定取消此目标？" onConfirm={() => handleStatusChange(obj.id, 'cancelled')}>
                      <Button size="small" danger ghost>取消</Button>
                    </Popconfirm>
                  </>
                )}
                {obj.status === 'completed' && (
                  <Tooltip title="重新激活">
                    <Button size="small" icon={<SwapOutlined />} onClick={() => handleStatusChange(obj.id, 'active')}>
                      重新激活
                    </Button>
                  </Tooltip>
                )}
                {obj.status === 'cancelled' && (
                  <Tooltip title="重新激活">
                    <Button size="small" icon={<SwapOutlined />} onClick={() => handleStatusChange(obj.id, 'active')}>
                      重新激活
                    </Button>
                  </Tooltip>
                )}
                <Button size="small" icon={<EditOutlined />} onClick={() => {
                  setEditingObj(obj);
                  form.setFieldsValue({ ...obj, projectId: obj.project?.id, ownerId: obj.owner?.id });
                  setModalOpen(true);
                }}>编辑</Button>
                <Popconfirm title="确定删除？" onConfirm={() => deleteMutation.mutate(obj.id)}>
                  <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                </Popconfirm>
              </Space>
            }
          >
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={8}><Text type="secondary">负责人: {obj.owner?.username || '-'}</Text></Col>
              <Col span={8}><Text type="secondary">周期: {PERIOD_OPTIONS.find((p) => p.value === obj.period)?.label || obj.period}</Text></Col>
              <Col span={8}>
                <Progress percent={obj.progress} size="small" style={{ maxWidth: 200 }} strokeColor={obj.progress >= 100 ? '#52c41a' : obj.progress >= 70 ? '#0891b2' : obj.progress >= 30 ? '#faad14' : '#ff4d4f'} />
              </Col>
            </Row>

            {/* 对齐关系展示 */}
            {obj.children && obj.children.length > 0 && (
              <div style={{ marginBottom: 12, padding: '8px 12px', background: '#fafafa', borderRadius: 6, border: '1px solid #f0f0f0' }}>
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                  <ArrowRightOutlined style={{ marginRight: 4 }} />对齐的子目标:
                </Text>
                <Space size={8} wrap>
                  {obj.children.map((child) => (
                    <Tag
                      key={child.id}
                      color={child.status === 'completed' ? 'green' : child.status === 'active' ? 'blue' : 'default'}
                      style={{ cursor: 'default' }}
                    >
                      {child.title} - {child.progress}%
                    </Tag>
                  ))}
                </Space>
              </div>
            )}

            {obj.keyResults.map((kr) => {
              const krPercent = kr.target > 0 ? Math.round((kr.current / kr.target) * 100) : 0;
              return (
                <Card
                  key={kr.id}
                  type="inner"
                  size="small"
                  style={{ marginBottom: 8 }}
                  extra={
                    <Space size={4}>
                      <Button type="link" size="small" onClick={() => openKrModal(obj, kr)}>编辑</Button>
                      <Popconfirm title="确定删除？" onConfirm={() => krDeleteMutation.mutate(kr.id)}>
                        <Button type="link" size="small" danger>删除</Button>
                      </Popconfirm>
                    </Space>
                  }
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Space>
                      <Progress type="circle" percent={krPercent} size={32} strokeColor={krPercent >= 100 ? '#52c41a' : krPercent >= 70 ? '#0891b2' : krPercent >= 30 ? '#faad14' : '#ff4d4f'} />
                      <Text>{kr.title}</Text>
                      <Text type="secondary">
                        {kr.current}/{kr.target}{kr.type === 'percentage' ? '%' : kr.unit || ''}
                      </Text>
                    </Space>
                    <Tag color={kr.status === 'completed' ? 'green' : kr.status === 'on_track' ? 'blue' : kr.status === 'at_risk' ? 'orange' : 'red'}>
                      {kr.status === 'completed' ? '已完成' : kr.status === 'on_track' ? '正常' : kr.status === 'at_risk' ? '有风险' : kr.status === 'behind' ? '滞后' : '未开始'}
                    </Tag>
                  </div>
                  {/* 关键结果进度条 */}
                  <div style={{ marginTop: 8 }}>
                    <Progress
                      percent={Math.min(krPercent, 100)}
                      size="small"
                      strokeColor={krPercent >= 100 ? '#52c41a' : krPercent >= 70 ? '#0891b2' : krPercent >= 30 ? '#faad14' : '#ff4d4f'}
                      format={() => `${krPercent}%`}
                    />
                  </div>
                  {/* 快速进度更新 */}
                  {kr.status !== 'completed' && (
                    <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>快速更新:</Text>
                      <Slider
                        min={0}
                        max={kr.target}
                        value={kr.current}
                        onChange={(val) => handleQuickProgressUpdate(kr.id, val)}
                        style={{ flex: 1 }}
                        disabled={krProgressMutation.isPending}
                      />
                      <InputNumber
                        min={0}
                        max={kr.target}
                        value={kr.current}
                        onChange={(val) => val !== null && handleQuickProgressUpdate(kr.id, val)}
                        size="small"
                        style={{ width: 70 }}
                        disabled={krProgressMutation.isPending}
                      />
                    </div>
                  )}
                </Card>
              );
            })}

            <Button type="dashed" icon={<PlusOutlined />} block onClick={() => openKrModal(obj)}>
              添加关键结果
            </Button>
          </Card>
        ))
      )}

      {/* 目标 Modal */}
      <Modal title={editingObj ? '编辑目标' : '新建目标'} open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditingObj(null); form.resetFields(); }}
        onOk={() => form.submit()} confirmLoading={saveMutation.isPending} width={560}>
        <Form form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="title" label="目标标题" rules={[{ required: true }]}><Input placeholder="例如: 提升系统稳定性" /></Form.Item>
          <Form.Item name="description" label="描述"><TextArea rows={2} /></Form.Item>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="period" label="周期" initialValue="quarterly"><Select options={PERIOD_OPTIONS} /></Form.Item></Col>
            <Col span={12}><Form.Item name="ownerId" label="负责人" rules={[{ required: true }]}>
              <Select showSearch placeholder="选择负责人" optionFilterProp="label"
                options={(users || []).map((u: UserOption) => ({ value: u.id, label: u.username }))} />
            </Form.Item></Col>
          </Row>
          <Form.Item name="projectId" label="关联项目">
            <Select allowClear placeholder="选择项目（可选）" options={(projects || []).map((p: ProjectOption) => ({ value: p.id, label: p.name }))} />
          </Form.Item>
          {editingObj && <Form.Item name="status" label="状态"><Select options={[{ value: 'active', label: '进行中' }, { value: 'completed', label: '已完成' }, { value: 'cancelled', label: '已取消' }]} /></Form.Item>}
        </Form>
      </Modal>

      {/* 关键结果 Modal */}
      <Modal title={editingKr ? '编辑关键结果' : '添加关键结果'} open={krModalOpen}
        onCancel={() => { setKrModalOpen(false); setEditingKr(null); krForm.resetFields(); }}
        onOk={() => krForm.submit()} confirmLoading={krSaveMutation.isPending} width={500}>
        <Form form={krForm} layout="vertical" onFinish={(values) => krSaveMutation.mutate(values)}>
          <Form.Item name="title" label="关键结果" rules={[{ required: true, message: '请输入关键结果' }]}>
            <Input placeholder="例如: 将 API 响应时间降低至 200ms" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}><Form.Item name="type" label="类型" initialValue="percentage"><Select options={KR_TYPE_OPTIONS} /></Form.Item></Col>
            <Col span={8}><Form.Item name="current" label="当前值" initialValue={0}><InputNumber style={{ width: '100%' }} min={0} /></Form.Item></Col>
            <Col span={8}><Form.Item name="target" label="目标值" initialValue={100}><InputNumber style={{ width: '100%' }} min={1} /></Form.Item></Col>
          </Row>
          <Form.Item name="unit" label="单位"><Input placeholder="例如: 个、小时（可选）" /></Form.Item>
          {editingKr && <Form.Item name="status" label="状态">
            <Select options={[
              { value: 'not_started', label: '未开始' }, { value: 'on_track', label: '正常' },
              { value: 'at_risk', label: '有风险' }, { value: 'behind', label: '滞后' }, { value: 'completed', label: '已完成' },
            ]} />
          </Form.Item>}
        </Form>
      </Modal>
    </div>
  );
};

export default OKRPage;