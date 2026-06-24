import { useState, type FC } from 'react';
import {
  Card, Table, Button, Tag, Space, Typography, App, Modal, Form, Input,
  Select, Row, Col, Statistic, Popconfirm, Empty,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, WarningOutlined, UserOutlined, DownloadOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import EmptyState from '@/components/feedback/EmptyState';
import BatchOperationsBar from '@/components/composite/BatchOperationsBar';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { TextArea } = Input;

// ============ 类型 ============

interface RiskData {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  probability: string;
  impact: string;
  riskLevel: string;
  status: string;
  mitigation: string | null;
  ownerId: string;
  closedAt: string | null;
  createdAt: string;
  owner: { id: string; username: string; avatar: string | null };
}

interface ProjectOption {
  id: string;
  name: string;
}

interface RiskStats {
  total: number;
  byLevel: Record<string, number>;
  byStatus: Record<string, number>;
}

// ============ 常量 ============

const LEVEL_OPTIONS = [
  { value: 'low', label: '低', color: '#52c41a' },
  { value: 'medium', label: '中', color: '#faad14' },
  { value: 'high', label: '高', color: '#fa8c16' },
  { value: 'critical', label: '严重', color: '#ff4d4f' },
];

const STATUS_OPTIONS = [
  { value: 'identified', label: '已识别', color: '#0891b2' },
  { value: 'analyzing', label: '分析中', color: '#faad14' },
  { value: 'mitigated', label: '已缓解', color: '#52c41a' },
  { value: 'closed', label: '已关闭', color: '#8c8c8c' },
];

// ============ 主组件 ============

const RiskPage: FC = () => {
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const [selectedProject, setSelectedProject] = useState<string | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState<RiskData | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [form] = Form.useForm();

  // 获取项目列表
  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectOption[]>>('/api/projects', { params: { pageSize: 100 } });
      return extractDataWithDefault(res, [] as ProjectOption[]);
    },
  });

  // 获取风险列表
  const { data: risks, isLoading } = useQuery({
    queryKey: ['risks', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return [];
      const res = await api.get<ApiResponse<RiskData[]>>(`/api/projects/${selectedProject}/risks`);
      return extractDataWithDefault(res, [] as RiskData[]);
    },
    enabled: !!selectedProject,
  });

  // 获取风险统计
  const { data: stats } = useQuery({
    queryKey: ['risk-stats', selectedProject],
    queryFn: async () => {
      const res = await api.get<ApiResponse<RiskStats>>('/api/risks/stats', {
        params: { projectId: selectedProject },
      });
      return extractDataWithDefault(res, { total: 0, byLevel: {}, byStatus: {} } as RiskStats);
    },
    enabled: !!selectedProject,
  });

  // 创建/更新
  const saveMutation = useMutation({
    mutationFn: async (values: any) => {
      if (editingRisk) {
        return api.put(`/api/risks/${editingRisk.id}`, values);
      }
      return api.post(`/api/projects/${selectedProject}/risks`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['risks'] });
      queryClient.invalidateQueries({ queryKey: ['risk-stats'] });
      setModalOpen(false);
      setEditingRisk(null);
      form.resetFields();
      toast.success(editingRisk ? '风险已更新' : '风险已创建');
    },
    onError: () => toast.error('操作失败'),
  });

  // 删除
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/risks/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['risks'] });
      queryClient.invalidateQueries({ queryKey: ['risk-stats'] });
      toast.success('风险已删除');
    },
    onError: () => toast.error('删除失败'),
  });

  const batchUpdateMutation = useMutation({
    mutationFn: async ({ ids, data }: { ids: string[]; data: Record<string, unknown> }) => {
      const res = await api.patch<ApiResponse<{ updatedCount: number }>>('/api/risks/batch-update', { ids, data });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('批量更新成功');
      queryClient.invalidateQueries({ queryKey: ['risks'] });
      queryClient.invalidateQueries({ queryKey: ['risk-stats'] });
      setSelectedRowKeys([]);
    },
    onError: () => toast.error('批量更新失败'),
  });

  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await api.delete<ApiResponse<{ deletedCount: number }>>('/api/risks/batch-delete', { data: { ids } });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('批量删除成功');
      queryClient.invalidateQueries({ queryKey: ['risks'] });
      queryClient.invalidateQueries({ queryKey: ['risk-stats'] });
      setSelectedRowKeys([]);
    },
    onError: () => toast.error('批量删除失败'),
  });

  const handleBatchStatusChange = (status: string) => {
    if (selectedRowKeys.length === 0) return;
    batchUpdateMutation.mutate({ ids: selectedRowKeys as string[], data: { status } });
  };

  const handleBatchRiskLevelChange = (riskLevel: string) => {
    if (selectedRowKeys.length === 0) return;
    batchUpdateMutation.mutate({ ids: selectedRowKeys as string[], data: { riskLevel } });
  };

  const handleBatchDelete = () => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: '确认批量删除',
      content: `确认删除选中的 ${selectedRowKeys.length} 个风险？此操作不可撤销。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => batchDeleteMutation.mutate(selectedRowKeys as string[]),
    });
  };

  const openCreate = () => {
    setEditingRisk(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (risk: RiskData) => {
    setEditingRisk(risk);
    form.setFieldsValue(risk);
    setModalOpen(true);
  };

  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '风险导出',
    columns: [
      { key: 'title', title: '风险标题', transform: (val) => String(val || '') },
      { key: 'riskLevel', title: '风险等级', transform: (val) => {
        const map: Record<string, string> = { critical: '极高', high: '高', medium: '中', low: '低' };
        return map[String(val)] || String(val);
      }},
      { key: 'probability', title: '可能性', transform: (val) => {
        const map: Record<string, string> = { high: '高', medium: '中', low: '低' };
        return map[String(val)] || String(val);
      }},
      { key: 'impact', title: '影响', transform: (val) => {
        const map: Record<string, string> = { high: '高', medium: '中', low: '低' };
        return map[String(val)] || String(val);
      }},
      { key: 'status', title: '状态', transform: (val) => {
        const map: Record<string, string> = { identified: '已识别', analyzing: '分析中', mitigating: '缓解中', resolved: '已解决', accepted: '已接受' };
        return map[String(val)] || String(val);
      }},
      { key: 'owner', title: '负责人', transform: (val) => (val as any)?.username || '' },
      { key: 'mitigation', title: '缓解措施', transform: (val) => String(val || '未制定') },
      { key: 'description', title: '描述', transform: (val) => String(val || '').replace(/<[^>]*>/g, '').substring(0, 200) },
      { key: 'createdAt', title: '创建时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '' },
      { key: 'id', title: '风险ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'title', title: '风险标题', checked: true, group: '基本信息' },
      { key: 'riskLevel', title: '风险等级', checked: true, group: '评估' },
      { key: 'probability', title: '可能性', checked: true, group: '评估' },
      { key: 'impact', title: '影响', checked: true, group: '评估' },
      { key: 'status', title: '状态', checked: true, group: '基本信息' },
      { key: 'owner', title: '负责人', checked: true, group: '人员' },
      { key: 'mitigation', title: '缓解措施', checked: true, group: '详细信息' },
      { key: 'description', title: '描述', checked: false, group: '详细信息' },
      { key: 'createdAt', title: '创建时间', checked: true, group: '时间' },
      { key: 'id', title: '风险ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总风险数': data.length,
      '极高/高': data.filter(d => d.riskLevel === 'critical' || d.riskLevel === 'high').length,
      '已解决': data.filter(d => d.status === 'resolved').length,
    }),
  });

  // 表格列
  const columns: ColumnsType<RiskData> = [
    {
      title: '风险标题',
      dataIndex: 'title',
      key: 'title',
      width: 250,
      render: (title: string) => <Text strong>{title}</Text>,
    },
    {
      title: '风险等级',
      dataIndex: 'riskLevel',
      key: 'riskLevel',
      width: 100,
      render: (level: string) => {
        const cfg = LEVEL_OPTIONS.find((l) => l.value === level);
        return <Tag color={cfg?.color || '#8c8c8c'}>{cfg?.label || level}</Tag>;
      },
    },
    {
      title: '可能性',
      dataIndex: 'probability',
      key: 'probability',
      width: 80,
      render: (p: string) => {
        const cfg = LEVEL_OPTIONS.find((l) => l.value === p);
        return <Tag color={cfg?.color}>{cfg?.label || p}</Tag>;
      },
    },
    {
      title: '影响',
      dataIndex: 'impact',
      key: 'impact',
      width: 80,
      render: (i: string) => {
        const cfg = LEVEL_OPTIONS.find((l) => l.value === i);
        return <Tag color={cfg?.color}>{cfg?.label || i}</Tag>;
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (s: string) => {
        const cfg = STATUS_OPTIONS.find((st) => st.value === s);
        return <Tag color={cfg?.color}>{cfg?.label || s}</Tag>;
      },
    },
    {
      title: '负责人',
      dataIndex: 'owner',
      key: 'owner',
      width: 100,
      render: (owner: RiskData['owner']) => (
        <Tag icon={<UserOutlined />}>{owner.username}</Tag>
      ),
    },
    {
      title: '缓解措施',
      dataIndex: 'mitigation',
      key: 'mitigation',
      width: 200,
      ellipsis: true,
      render: (m: string | null) => m || <Text type="secondary">未制定</Text>,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 130,
      render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      render: (_: unknown, record: RiskData) => (
        <Space>
          <Button type="link" size="small" onClick={() => openEdit(record)}>编辑</Button>
          <Popconfirm title="确定删除此风险？" onConfirm={() => deleteMutation.mutate(record.id)}>
            <Button type="link" size="small" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}>
          <WarningOutlined style={{ marginRight: 8, color: '#fa8c16' }} />
          风险管理
        </Title>
        <Space>
          <Select
            showSearch
            placeholder="选择项目"
            style={{ width: 220 }}
            value={selectedProject}
            onChange={setSelectedProject}
            optionFilterProp="label"
            allowClear
            options={(projects || []).map((p: ProjectOption) => ({ value: p.id, label: p.name }))}
          />
          <Button icon={<DownloadOutlined />} onClick={triggerExport}>导出</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate} disabled={!selectedProject}>
            登记风险
          </Button>
        </Space>
      </div>

      {/* 统计卡片 */}
      {selectedProject && (
        <Row gutter={16} style={{ marginBottom: 20 }}>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="总风险" value={stats?.total || 0} prefix={<WarningOutlined />} /></Card></Col>
          {LEVEL_OPTIONS.map((level) => (
            <Col xs={12} sm={4} key={level.value}>
              <Card size="small">
                <Statistic
                  title={level.label}
                  value={stats?.byLevel?.[level.value] || 0}
                  styles={{ content: { color: level.color } }}
                />
              </Card>
            </Col>
          ))}
        </Row>
      )}

      {/* 表格 */}
      <Card>
        {!selectedProject ? (
          <Empty description="请先选择一个项目以查看风险列表" />
        ) : (
          <>
            <BatchOperationsBar
              selectedCount={selectedRowKeys.length}
              statusOptions={STATUS_OPTIONS}
              showPriority={false}
              showAssignee={false}
              onStatusChange={handleBatchStatusChange}
              onPriorityChange={handleBatchRiskLevelChange}
              onDelete={handleBatchDelete}
              onClearSelection={() => setSelectedRowKeys([])}
              isDeleting={batchDeleteMutation.isPending}
            />
            <Table<RiskData>
              columns={columns}
              dataSource={risks || []}
              rowKey="id"
              loading={isLoading}
              pagination={false}
              rowSelection={{
                selectedRowKeys,
                onChange: (keys) => setSelectedRowKeys(keys),
              }}
              locale={{ emptyText: <EmptyState description="暂无风险" actionText="添加风险" actionIcon={<PlusOutlined />} onAction={openCreate} /> }}
              size="middle"
            />
          </>
        )}
      </Card>

      {/* 创建/编辑 Modal */}
      <Modal
        title={editingRisk ? '编辑风险' : '登记风险'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditingRisk(null); form.resetFields(); }}
        onOk={() => form.submit()}
        confirmLoading={saveMutation.isPending}
        width={560}
      >
        <Form form={form} layout="vertical" onFinish={(values) => {
          if (!selectedProject) return;
          saveMutation.mutate({ ...values, ownerId: values.ownerId, projectId: selectedProject });
        }}>
          <Form.Item name="title" label="风险标题" rules={[{ required: true, message: '请输入风险标题' }]}>
            <Input placeholder="描述潜在风险" />
          </Form.Item>
          <Form.Item name="description" label="详细描述">
            <TextArea rows={2} placeholder="详细描述该风险" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="probability" label="可能性" initialValue="medium">
                <Select options={LEVEL_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="impact" label="影响程度" initialValue="medium">
                <Select options={LEVEL_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="mitigation" label="缓解措施">
            <TextArea rows={2} placeholder="应对措施和计划" />
          </Form.Item>
          {editingRisk && (
            <Form.Item name="status" label="状态">
              <Select options={STATUS_OPTIONS} />
            </Form.Item>
          )}
        </Form>
      </Modal>
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)((risks || []) as unknown as Record<string, unknown>[], [])}
        totalCount={(risks || []).length}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default RiskPage;