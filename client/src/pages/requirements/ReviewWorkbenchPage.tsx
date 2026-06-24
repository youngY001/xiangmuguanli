import React, { useState, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Table,
  Tag,
  Button,
  App,
  Modal,
  Input,
  Typography,
  Space,
  Empty,
  Spin,
  Badge,
  Card,
  Tooltip,
  Tabs,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckOutlined,
  CloseOutlined,
  SearchOutlined,
  ReloadOutlined,
  AuditOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import useAuthStore from '@/stores/authStore';

const { Title, Text } = Typography;

type RequirementStatus = 'pending_review' | 'reviewing' | 'final_review' | 'approved' | 'rejected';

interface PendingRequirement {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  projectId: string;
  projectName: string;
  creator: { id: string; username: string };
  reviewerId?: string | null;
  createdAt: string;
  status: RequirementStatus;
}

const PRIORITY_CONFIG: Record<string, { color: string; label: string }> = {
  low: { color: '#8c8c8c', label: '低' },
  medium: { color: '#0891b2', label: '中' },
  high: { color: '#fa8c16', label: '高' },
  critical: { color: '#ff4d4f', label: '紧急' },
};

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  pending_review: { color: 'orange', label: '待审核' },
  reviewing: { color: 'blue', label: '初审中' },
  final_review: { color: 'purple', label: '终审中' },
};

const ReviewWorkbenchPage: FC = () => {
  const queryClient = useQueryClient();
  const { modal } = App.useApp();
  const currentUser = useAuthStore((s) => s.user);
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<PendingRequirement | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [activeTab, setActiveTab] = useState<'initial' | 'final'>('initial');

  const isCurrentUserAdmin = currentUser?.role === 'admin';

  // 获取待审核需求（分页）
  const { data: pendingResult, isLoading } = useQuery({
    queryKey: ['pending-requirements', searchText, page, pageSize],
    queryFn: async () => {
      const res = await api.get<ApiResponse<PendingRequirement[]> & { pagination?: { total: number; page: number; pageSize: number; totalPages: number } }>(
        '/api/requirements/pending',
        { params: { search: searchText || undefined, page, pageSize } },
      );
      return {
        data: res.data.data,
        pagination: res.data.pagination || { page, pageSize, total: res.data.data.length, totalPages: 1 },
      };
    },
  });

  const pendingReqs = pendingResult?.data ?? [];
  const pagination = pendingResult?.pagination;

  const initialReviewReqs = pendingReqs.filter((r) => r.status === 'pending_review' || r.status === 'reviewing');
  const finalReviewReqs = pendingReqs.filter((r) => r.status === 'final_review');
  const _displayReqs = activeTab === 'initial' ? initialReviewReqs : finalReviewReqs;

  // 开始初审
  const startReviewMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.put(`/api/requirements/${id}/review`, { status: 'reviewing' });
    },
    onSuccess: () => {
      toast.success('已开始初审');
      queryClient.invalidateQueries({ queryKey: ['pending-requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '操作失败');
    },
  });

  // 开始终审
  const startFinalReviewMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.put(`/api/requirements/${id}/review`, { status: 'final_review' });
    },
    onSuccess: () => {
      toast.success('已开始终审');
      queryClient.invalidateQueries({ queryKey: ['pending-requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '操作失败');
    },
  });

  // 审核通过（支持批量）
  const approveMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) =>
        api.put(`/api/requirements/${id}/review`, { status: 'approved' }),
      ));
    },
    onSuccess: () => {
      toast.success(selectedRowKeys.length > 1 ? `已批量通过 ${selectedRowKeys.length} 个需求` : '需求已通过审核');
      setSelectedRowKeys([]);
      queryClient.invalidateQueries({ queryKey: ['pending-requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '审核操作失败');
    },
  });

  // 驳回
  const rejectMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      await api.put(`/api/requirements/${id}/review`, {
        status: 'rejected',
        reviewNote: reason,
      });
    },
    onSuccess: () => {
      toast.success('需求已驳回');
      setRejectModalOpen(false);
      setRejectTarget(null);
      setRejectReason('');
      queryClient.invalidateQueries({ queryKey: ['pending-requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirements'] });
      queryClient.invalidateQueries({ queryKey: ['requirement-detail'] });
    },
    onError: (err: Error) => {
      toast.error(err?.message || '驳回操作失败');
    },
  });

  const handleReject = () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      toast.warning('请输入驳回原因');
      return;
    }
    rejectMutation.mutate({ id: rejectTarget.id, reason: rejectReason.trim() });
  };

  const handleBatchApprove = () => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: '批量审核通过',
      content: `确认通过选中的 ${selectedRowKeys.length} 个需求？`,
      okText: '确认通过',
      cancelText: '取消',
      onOk: () => approveMutation.mutate(selectedRowKeys as string[]),
    });
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys: React.Key[]) => setSelectedRowKeys(keys),
  };

  const columns: ColumnsType<PendingRequirement> = [
    {
      title: '需求标题',
      dataIndex: 'title',
      key: 'title',
      width: 280,
      ellipsis: true,
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: '所属项目',
      dataIndex: 'projectName',
      key: 'projectName',
      width: 150,
      ellipsis: true,
      render: (name: string) => (
        <Tag color="geekblue" style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      filters: Object.entries(STATUS_CONFIG).map(([k, v]) => ({ text: v.label, value: k })),
      onFilter: (value, record) => record.status === value,
      render: (s: string) => (
        <Badge color={STATUS_CONFIG[s]?.color || '#8c8c8c'} text={STATUS_CONFIG[s]?.label || s} />
      ),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      filters: Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ text: v.label, value: k })),
      onFilter: (value, record) => record.priority === value,
      render: (p: string) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 4, height: 14, borderRadius: 2, backgroundColor: PRIORITY_CONFIG[p]?.color || '#8c8c8c' }} />
          <Text style={{ fontSize: 13 }}>{PRIORITY_CONFIG[p]?.label || p}</Text>
        </div>
      ),
    },
    {
      title: '提交人',
      key: 'creator',
      width: 100,
      render: (_: unknown, record: PendingRequirement) =>
        record.creator?.username || '未知',
    },
    {
      title: '提交时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      sorter: (a, b) => dayjs(a.createdAt).unix() - dayjs(b.createdAt).unix(),
      render: (d: string) => (
        <Tooltip title={dayjs(d).format('YYYY-MM-DD HH:mm:ss')}>
          <Text style={{ fontSize: 13 }}>{dayjs(d).format('MM-DD HH:mm')}</Text>
        </Tooltip>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 260,
      fixed: 'right',
      render: (_: unknown, record: PendingRequirement) => {
        const canReview = !record.reviewerId || record.reviewerId === currentUser?.id;
        return (
          <Space size="small">
            {record.status === 'pending_review' && (
              <Button
                size="small"
                icon={<AuditOutlined />}
                onClick={() => startReviewMutation.mutate(record.id)}
                loading={startReviewMutation.isPending}
              >
                开始初审
              </Button>
            )}
            {record.status === 'reviewing' && isCurrentUserAdmin && (
              <Button
                size="small"
                icon={<SafetyOutlined />}
                onClick={() => startFinalReviewMutation.mutate(record.id)}
                loading={startFinalReviewMutation.isPending}
              >
                开始终审
              </Button>
            )}
            {(record.status === 'reviewing' || record.status === 'final_review' || record.status === 'pending_review') && (
              <>
                <Button
                  type="primary"
                  size="small"
                  icon={<CheckOutlined />}
                  onClick={() => approveMutation.mutate([record.id])}
                  loading={approveMutation.isPending}
                  disabled={!canReview}
                >
                  通过
                </Button>
                <Button
                  danger
                  size="small"
                  icon={<CloseOutlined />}
                  onClick={() => {
                    setRejectTarget(record);
                    setRejectReason('');
                    setRejectModalOpen(true);
                  }}
                  disabled={!canReview}
                >
                  驳回
                </Button>
              </>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div style={{ padding: '0 0 24px' }}>
      {/* 顶部工具栏 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Space size="large">
          <Title level={3} style={{ margin: 0 }}>
            需求审核工作台
          </Title>
          {pagination && pagination.total > 0 && (
            <Badge
              count={pagination.total}
              style={{ backgroundColor: '#fa8c16' }}
              title={`${pagination.total} 条待审核`}
              overflowCount={999}
            />
          )}
        </Space>
        <Space>
          <Input
            placeholder="搜索需求标题..."
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              setPage(1);
            }}
            style={{ width: 240 }}
            allowClear
          />
          <Tooltip title="刷新列表">
            <Button
              icon={<ReloadOutlined />}
              onClick={() => queryClient.invalidateQueries({ queryKey: ['pending-requirements'] })}
            />
          </Tooltip>
        </Space>
      </div>

      {/* 批量操作工具栏 */}
      {selectedRowKeys.length > 0 && (
        <Card
          size="small"
          style={{
            marginBottom: 12,
            background: 'var(--color-bg-blue)',
            borderColor: '#91caff',
            borderRadius: 6,
          }}
        >
          <Space size="middle">
            <Text strong style={{ color: '#0891b2' }}>
              已选择 {selectedRowKeys.length} 个需求
            </Text>
            <Button
              type="primary"
              icon={<CheckOutlined />}
              onClick={handleBatchApprove}
              loading={approveMutation.isPending}
            >
              批量通过
            </Button>
            <Button onClick={() => setSelectedRowKeys([])}>
              取消选择
            </Button>
          </Space>
        </Card>
      )}

      {/* 内容区域 */}
      <Spin spinning={isLoading}>
        {pendingReqs.length === 0 && !isLoading ? (
          <Empty
            description={
              <span>
                {searchText ? '没有匹配的待审核需求' : '暂无待审核需求'}
              </span>
            }
            style={{ marginTop: 48 }}
          />
        ) : (
          <Tabs
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key as 'initial' | 'final')}
            items={[
              {
                key: 'initial',
                label: (
                  <Space>
                    <AuditOutlined />
                    <span>初审</span>
                    <Badge count={initialReviewReqs.length} size="small" style={{ backgroundColor: '#0891b2' }} />
                  </Space>
                ),
                children: (
                  <Table
                    rowKey="id"
                    dataSource={initialReviewReqs}
                    columns={columns}
                    rowSelection={rowSelection}
                    pagination={
                      pagination
                        ? {
                            current: pagination.page,
                            pageSize: pagination.pageSize,
                            total: initialReviewReqs.length,
                            showSizeChanger: true,
                            pageSizeOptions: ['10', '20', '50', '100'],
                            showTotal: (t) => `共 ${t} 条待初审`,
                            onChange: (p, ps) => {
                              setPage(p);
                              setPageSize(ps);
                              setSelectedRowKeys([]);
                            },
                          }
                        : { pageSize: 20, showSizeChanger: true, showTotal: (t) => `共 ${t} 条` }
                    }
                    scroll={{ x: 1200 }}
                    size="middle"
                    expandable={{
                      expandedRowRender: (record) => (
                        <div className="bg-subtle" style={{ padding: '12px 16px', borderRadius: 4 }}>
                          <Text type="secondary" strong>需求描述：</Text>
                          <Typography.Paragraph
                            style={{ marginTop: 8, marginBottom: 0, whiteSpace: 'pre-wrap' }}
                          >
                            {record.description || '暂无描述'}
                          </Typography.Paragraph>
                        </div>
                      ),
                    }}
                  />
                ),
              },
              ...(isCurrentUserAdmin ? [{
                key: 'final',
                label: (
                  <Space>
                    <SafetyOutlined />
                    <span>终审</span>
                    <Badge count={finalReviewReqs.length} size="small" style={{ backgroundColor: '#9333ea' }} />
                  </Space>
                ),
                children: (
                  <Table
                    rowKey="id"
                    dataSource={finalReviewReqs}
                    columns={columns}
                    rowSelection={rowSelection}
                    pagination={false}
                    scroll={{ x: 1200 }}
                    size="middle"
                    expandable={{
                      expandedRowRender: (record) => (
                        <div className="bg-subtle" style={{ padding: '12px 16px', borderRadius: 4 }}>
                          <Text type="secondary" strong>需求描述：</Text>
                          <Typography.Paragraph
                            style={{ marginTop: 8, marginBottom: 0, whiteSpace: 'pre-wrap' }}
                          >
                            {record.description || '暂无描述'}
                          </Typography.Paragraph>
                        </div>
                      ),
                    }}
                  />
                ),
              }] : []),
            ]}
          />
        )}
      </Spin>

      {/* 驳回原因 Modal */}
      <Modal
        title="驳回需求"
        open={rejectModalOpen}
        onOk={handleReject}
        onCancel={() => {
          setRejectModalOpen(false);
          setRejectTarget(null);
          setRejectReason('');
        }}
        confirmLoading={rejectMutation.isPending}
        okText="确认驳回"
        cancelText="取消"
        okButtonProps={{ danger: true }}
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <p>
            确认驳回需求：<strong>{rejectTarget?.title}</strong>
          </p>
          <Input.TextArea
            rows={4}
            placeholder="请输入驳回原因（必填）"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
};

export default ReviewWorkbenchPage;