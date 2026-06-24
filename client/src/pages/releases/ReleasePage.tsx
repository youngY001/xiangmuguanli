import { useState, type FC } from 'react';
import {
  Card, Table, Button, Tag, Space, Typography, Modal, Form, Input, Select,
  Row, Col, Statistic, Popconfirm, Empty, DatePicker,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, RocketOutlined, EditOutlined, DownloadOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { TextArea } = Input;

interface ReleaseData {
  id: string;
  projectId: string;
  version: string;
  name: string;
  description: string | null;
  status: string;
  releaseDate: string | null;
  notes: string | null;
  sprintId: string | null;
  createdById: string;
  createdAt: string;
  sprint?: { id: string; name: string } | null;
  createdBy?: { id: string; username: string };
}

interface ProjectOption { id: string; name: string; }

const STATUS_OPTIONS = [
  { value: 'planned', label: '计划中', color: '#0891b2' },
  { value: 'in_progress', label: '开发中', color: '#fa8c16' },
  { value: 'testing', label: '测试中', color: '#faad14' },
  { value: 'released', label: '已发布', color: '#52c41a' },
  { value: 'rolled_back', label: '已回滚', color: '#ff4d4f' },
];

const ReleasePage: FC = () => {
  const queryClient = useQueryClient();
  const [selectedProject, setSelectedProject] = useState<string | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReleaseData | null>(null);
  const [form] = Form.useForm();

  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectOption[]>>('/api/projects', { params: { pageSize: 100 } });
      return extractDataWithDefault(res, [] as ProjectOption[]);
    },
  });

  const { data: releases, isLoading } = useQuery({
    queryKey: ['releases', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return [];
      const res = await api.get<ApiResponse<ReleaseData[]>>(`/api/projects/${selectedProject}/releases`);
      return extractDataWithDefault(res, [] as ReleaseData[]);
    },
    enabled: !!selectedProject,
  });

  const saveMutation = useMutation({
    mutationFn: async (values: any) => {
      if (editing) return api.put(`/api/releases/${editing.id}`, values);
      return api.post(`/api/projects/${selectedProject}/releases`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['releases'] });
      setModalOpen(false); setEditing(null); form.resetFields();
      toast.success(editing ? '发布已更新' : '发布已创建');
    },
    onError: () => toast.error('操作失败'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/releases/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['releases'] }); toast.success('已删除'); },
  });

  const columns: ColumnsType<ReleaseData> = [
    { title: '版本号', dataIndex: 'version', key: 'version', width: 100, render: (v: string) => <Tag color="blue">v{v}</Tag> },
    { title: '发布名称', dataIndex: 'name', key: 'name', width: 200, render: (n: string) => <Text strong>{n}</Text> },
    {
      title: '状态', dataIndex: 'status', key: 'status', width: 90,
      render: (s: string) => {
        const c = STATUS_OPTIONS.find((o) => o.value === s);
        return <Tag color={c?.color}>{c?.label || s}</Tag>;
      },
    },
    {
      title: '发布日期', dataIndex: 'releaseDate', key: 'releaseDate', width: 120,
      render: (d: string | null) => d ? dayjs(d).format('YYYY-MM-DD') : <Text type="secondary">未确定</Text>,
    },
    { title: '关联Sprint', dataIndex: 'sprint', key: 'sprint', width: 120, render: (s: any) => s ? <Tag>{s.name}</Tag> : '-' },
    { title: '创建人', dataIndex: 'createdBy', key: 'createdBy', width: 90, render: (u: any) => u?.username || '-' },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 130, render: (v: string) => dayjs(v).format('MM-DD HH:mm') },
    {
      title: '操作', key: 'actions', width: 140,
      render: (_: unknown, r: ReleaseData) => (
        <Space>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => { setEditing(r); form.setFieldsValue({ ...r, releaseDate: r.releaseDate ? dayjs(r.releaseDate) : null }); setModalOpen(true); }}>编辑</Button>
          <Popconfirm title="确定删除？" onConfirm={() => deleteMutation.mutate(r.id)}><Button type="link" size="small" danger>删除</Button></Popconfirm>
        </Space>
      ),
    },
  ];

  const stats = {
    total: (releases || []).length,
    released: (releases || []).filter((r) => r.status === 'released').length,
    inProgress: (releases || []).filter((r) => r.status === 'in_progress' || r.status === 'testing').length,
  };

  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '发布导出',
    columns: [
      { key: 'version', title: '版本号', transform: (val) => String(val || '') },
      { key: 'name', title: '发布名称', transform: (val) => String(val || '') },
      { key: 'status', title: '状态', transform: (val) => {
        const map: Record<string, string> = { planning: '规划中', in_progress: '进行中', testing: '测试中', released: '已发布', rollback: '已回滚' };
        return map[String(val)] || String(val);
      }},
      { key: 'releaseDate', title: '发布日期', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD') : '未确定' },
      { key: 'sprint', title: '关联Sprint', transform: (val) => (val as any)?.name || '-' },
      { key: 'createdBy', title: '创建人', transform: (val) => (val as any)?.username || '-' },
      { key: 'description', title: '描述', transform: (val) => String(val || '').replace(/<[^>]*>/g, '').substring(0, 200) },
      { key: 'createdAt', title: '创建时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '' },
      { key: 'id', title: '发布ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'version', title: '版本号', checked: true, group: '基本信息' },
      { key: 'name', title: '发布名称', checked: true, group: '基本信息' },
      { key: 'status', title: '状态', checked: true, group: '基本信息' },
      { key: 'releaseDate', title: '发布日期', checked: true, group: '时间' },
      { key: 'sprint', title: '关联Sprint', checked: true, group: '关联' },
      { key: 'createdBy', title: '创建人', checked: true, group: '人员' },
      { key: 'description', title: '描述', checked: false, group: '详细信息' },
      { key: 'createdAt', title: '创建时间', checked: false, group: '时间' },
      { key: 'id', title: '发布ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总发布数': data.length,
      '已发布': data.filter(d => d.status === 'released').length,
      '进行中': data.filter(d => d.status === 'in_progress' || d.status === 'testing').length,
    }),
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}><RocketOutlined style={{ marginRight: 8, color: '#0891b2' }} />发布管理</Title>
        <Space>
          <Select showSearch placeholder="选择项目" style={{ width: 220 }} value={selectedProject} onChange={setSelectedProject} allowClear
            options={(projects || []).map((p: ProjectOption) => ({ value: p.id, label: p.name }))} />
          <Button icon={<DownloadOutlined />} onClick={triggerExport} disabled={!selectedProject}>导出</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setModalOpen(true); }} disabled={!selectedProject}>新建发布</Button>
        </Space>
      </div>

      {selectedProject && <Row gutter={16} style={{ marginBottom: 20 }}>
        <Col xs={12} sm={8}><Card size="small"><Statistic title="总发布" value={stats.total} prefix={<RocketOutlined />} /></Card></Col>
        <Col xs={12} sm={8}><Card size="small"><Statistic title="进行中" value={stats.inProgress} styles={{ content: { color: '#fa8c16' } }} /></Card></Col>
        <Col xs={12} sm={8}><Card size="small"><Statistic title="已发布" value={stats.released} styles={{ content: { color: '#52c41a' } }} /></Card></Col>
      </Row>}

      <Card>{!selectedProject ? <Empty description="请先选择项目" /> : (
        <Table<ReleaseData> columns={columns} dataSource={releases || []} rowKey="id" loading={isLoading} pagination={false} locale={{ emptyText: <Empty description="暂无发布记录" /> }} size="middle" />
      )}</Card>

      <Modal title={editing ? '编辑发布' : '新建发布'} open={modalOpen} onCancel={() => { setModalOpen(false); setEditing(null); form.resetFields(); }}
        onOk={() => form.submit()} confirmLoading={saveMutation.isPending} width={560}>
        <Form form={form} layout="vertical" onFinish={(values) => saveMutation.mutate({ ...values, releaseDate: values.releaseDate?.toISOString() })}>
          <Row gutter={16}>
            <Col span={8}><Form.Item name="version" label="版本号" rules={[{ required: true }]}><Input placeholder="1.0.0" /></Form.Item></Col>
            <Col span={16}><Form.Item name="name" label="发布名称" rules={[{ required: true }]}><Input placeholder="首次正式发布" /></Form.Item></Col>
          </Row>
          <Form.Item name="description" label="描述"><TextArea rows={2} /></Form.Item>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="status" label="状态" initialValue="planned"><Select options={STATUS_OPTIONS} /></Form.Item></Col>
            <Col span={12}><Form.Item name="releaseDate" label="发布日期"><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Form.Item name="notes" label="发布说明"><TextArea rows={3} placeholder="变更日志、升级说明等" /></Form.Item>
        </Form>
      </Modal>
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)((releases || []) as unknown as Record<string, unknown>[], [])}
        totalCount={(releases || []).length}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default ReleasePage;