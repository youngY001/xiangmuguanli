import { useState, useEffect, useCallback, type FC, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Table, Button, Select, Modal, Form, Input, Radio, Tag, Space, Popconfirm, Card, Row, Col, Statistic } from 'antd';
import {
  PlusOutlined, EyeOutlined, DeleteOutlined, PlayCircleOutlined, LinkOutlined,
  FileTextOutlined, CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined,
  FilterOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { reportService } from '@/services/reports';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import dayjs from 'dayjs';

const typeColors: Record<string, string> = { weekly: 'blue', monthly: 'purple' };
const statusColors: Record<string, string> = { draft: 'default', published: 'green', archived: 'orange' };
const typeLabels: Record<string, string> = { weekly: '周报', monthly: '月报' };
const statusLabels: Record<string, string> = { draft: '草稿', published: '已发布', archived: '已归档' };

interface ProjectItem { id: string; name: string; }

const ReportListPage: FC<{ projectId?: string }> = ({ projectId }) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // 当 projectId prop 传入时自动选中
  useEffect(() => {
    if (projectId) setSelectedProjectId(projectId);
  }, [projectId]);

  const { data: projectRes } = useQuery({
    queryKey: ['projects-list'],
    queryFn: () => api.get<ApiResponse<ProjectItem[]>>('/api/projects'),
    staleTime: 120000,
    gcTime: 300000,
  });
  const projects: ProjectItem[] = extractDataWithDefault(projectRes, [] as ProjectItem[]);

  const effectiveProjectId = selectedProjectId || 'all';

  const { data, isLoading } = useQuery({
    queryKey: ['reports', effectiveProjectId],
    queryFn: () => reportService.list(effectiveProjectId),
    staleTime: 30000,
    gcTime: 180000,
  });

  const createMutation = useMutation({
    mutationFn: useCallback((values: { title: string; type: string }) =>
      reportService.create(effectiveProjectId, values), [effectiveProjectId]),
    onSuccess: () => { toast.success('报告创建成功'); setModalOpen(false); form.resetFields(); queryClient.invalidateQueries({ queryKey: ['reports'] }); },
    onError: () => toast.error('创建报告失败'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => reportService.delete(id),
    onSuccess: () => { toast.success('报告已删除'); queryClient.invalidateQueries({ queryKey: ['reports'] }); },
  });

  const generateMutation = useMutation({
    mutationFn: (id: string) => reportService.generate(id),
    onSuccess: () => { toast.success('报告生成成功'); queryClient.invalidateQueries({ queryKey: ['reports'] }); },
    onError: () => toast.error('生成失败'),
  });

  const reports: Array<{ id: string; title: string; type: string; status: string; createdAt: string }> =
    extractDataWithDefault(data, [] as Array<{ id: string; title: string; type: string; status: string; createdAt: string }>);

  // 统计数据
  const stats = useMemo(() => {
    const total = reports.length;
    const published = reports.filter(r => r.status === 'published').length;
    const draft = reports.filter(r => r.status === 'draft').length;
    const weekly = reports.filter(r => r.type === 'weekly').length;
    const monthly = reports.filter(r => r.type === 'monthly').length;
    return { total, published, draft, weekly, monthly };
  }, [reports]);

  const columns = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      render: (title: string) => (
        <Space>
          <FileTextOutlined style={{ color: '#9333ea' }} />
          <span style={{ fontWeight: 500 }}>{title}</span>
        </Space>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 100,
      render: (t: string) => (
        <Tag color={typeColors[t] || 'default'} icon={<CalendarOutlined />}>
          {typeLabels[t] || t}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (s: string) => (
        <Tag
          color={statusColors[s] || 'default'}
          icon={s === 'published' ? <CheckCircleOutlined /> : s === 'draft' ? <ClockCircleOutlined /> : undefined}
        >
          {statusLabels[s] || s}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (d: string) => (
        <Space>
          <ClockCircleOutlined style={{ color: '#8c8c8c' }} />
          {dayjs(d).format('YYYY-MM-DD HH:mm')}
        </Space>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 200,
      render: (_: unknown, record: { id: string; status: string }) => (
        <Space>
          <Button size="small" type="link" icon={<EyeOutlined />} onClick={() => navigate(`/reports/${record.id}`)}>
            预览
          </Button>
          {record.status === 'draft' && (
            <Button size="small" type="primary" icon={<PlayCircleOutlined />} onClick={() => generateMutation.mutate(record.id)}
              style={{ background: '#52c41a', borderColor: '#52c41a' }}>
              生成
            </Button>
          )}
          <Popconfirm title="确定删除?" onConfirm={() => deleteMutation.mutate(record.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: projectId ? 0 : '0 4px' }}>
      {/* 页面标题和统计 */}
      {!projectId && (
        <div style={{
          marginBottom: 24,
          padding: '20px 24px',
          background: 'linear-gradient(135deg, #0891b2 0%, #4096ff 100%)',
          borderRadius: 12,
          color: '#fff',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <FileTextOutlined style={{ fontSize: 28 }} />
              <div>
                <h2 style={{ margin: 0, color: '#fff', fontSize: 22 }}>项目汇报</h2>
                <p style={{ margin: 0, color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>生成和管理项目周报、月报</p>
              </div>
            </div>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setModalOpen(true)}
              disabled={!effectiveProjectId}
              style={{ background: 'rgba(255,255,255,0.2)', borderColor: 'rgba(255,255,255,0.3)' }}
            >
              创建报告
            </Button>
          </div>
          <Row gutter={24}>
            <Col span={6}>
              <Statistic
                title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>报告总数</span>}
                value={stats.total}
                styles={{ content: { color: '#fff', fontSize: 28 } }}
                prefix={<FileTextOutlined />}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>已发布</span>}
                value={stats.published}
                styles={{ content: { color: '#b7eb8f', fontSize: 28 } }}
                prefix={<CheckCircleOutlined />}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>草稿</span>}
                value={stats.draft}
                styles={{ content: { color: '#fff', fontSize: 28 } }}
                prefix={<ClockCircleOutlined />}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>周报/月报</span>}
                value={`${stats.weekly}/${stats.monthly}`}
                styles={{ content: { color: '#fff', fontSize: 28 } }}
                prefix={<CalendarOutlined />}
              />
            </Col>
          </Row>
        </div>
      )}

      {/* 筛选区域 */}
      <Card style={{ marginBottom: 16, borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            <FilterOutlined style={{ color: '#8c8c8c' }} />
            <Select
              placeholder="选择项目"
              style={{ width: 240 }}
              value={selectedProjectId}
              onChange={setSelectedProjectId}
              options={[
                { label: '全部项目', value: 'all' },
                ...projects.map((p) => ({ label: p.name, value: p.id })),
              ]}
            />
          </Space>
          {projectId && (
            <Button icon={<LinkOutlined />} onClick={() => navigate('/reports')}>
              查看全部报告
            </Button>
          )}
        </div>
      </Card>

      {/* 报告列表 */}
      <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
          <Table
            columns={columns}
            dataSource={reports}
            rowKey="id"
            loading={isLoading}
            locale={{ emptyText: '暂无报告，点击右上角"创建报告"' }}
            pagination={{ pageSize: 10, showSizeChanger: false, showTotal: (t) => `共 ${t} 条` }}
          />
      </Card>

      {/* 创建报告弹窗 */}
      <Modal
        title={
          <Space>
            <FileTextOutlined style={{ color: '#0891b2' }} />
            <span>创建报告</span>
          </Space>
        }
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        okText="创建"
        cancelText="取消"
      >
        <Form form={form} layout="vertical" onFinish={(v) => createMutation.mutate(v)} style={{ marginTop: 16 }}>
          <Form.Item name="title" label="报告标题" rules={[{ required: true, message: '请输入报告标题' }]}>
            <Input placeholder="输入报告标题" prefix={<FileTextOutlined />} />
          </Form.Item>
          <Form.Item name="type" label="报告类型" rules={[{ required: true, message: '请选择报告类型' }]}>
            <Radio.Group>
              <Radio.Button value="weekly">
                <Space>
                  <CalendarOutlined />
                  周报
                </Space>
              </Radio.Button>
              <Radio.Button value="monthly">
                <Space>
                  <CalendarOutlined />
                  月报
                </Space>
              </Radio.Button>
            </Radio.Group>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default ReportListPage;
