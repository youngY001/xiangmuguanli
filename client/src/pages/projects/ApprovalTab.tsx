import { useState, useMemo, useCallback, type FC, memo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Tabs, Typography, Tag, Button, Space, Empty, Modal, Input, Badge,
  Skeleton, Tooltip, Checkbox, Drawer, Table,
} from 'antd';
import { CheckOutlined, CloseOutlined, FileTextOutlined, ClockCircleOutlined,
  ReloadOutlined, CheckCircleFilled, WarningOutlined, EyeOutlined, DollarOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';
import useAuthStore from '@/stores/authStore';
import type { AxiosError } from 'axios';

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

interface RequirementItem {
  id: string;
  title: string;
  priority: string;
  projectName: string;
  projectId: string;
  creatorName: string;
  createdAt: string;
  type: 'requirement';
  reviewerId?: string;
}

interface TimeEntryItem {
  id: string;
  description: string;
  hours: number;
  userName: string;
  taskTitle: string;
  projectName: string;
  projectId: string;
  date: string;
  createdAt: string;
  type: 'time_entry';
}

interface ApprovalData {
  requirements: RequirementItem[];
  timeEntries: TimeEntryItem[];
  costEntries: CostEntryItem[];
  total: number;
}

interface CostEntryItem {
  id: string;
  description: string;
  amount: number;
  category: string;
  categoryName: string;
  userName: string;
  projectName: string;
  projectId: string;
  date: string;
  createdAt: string;
  type: 'cost_entry';
}

const PRIORITY_COLORS: Record<string, string> = {
  high: '#ff4d4f', P0: '#ff4d4f', P1: '#fa8c16',
  medium: '#fa8c16', P2: '#0891b2',
  low: '#52c41a', P3: '#52c41a', P4: '#8c8c8c',
};

const PRIORITY_LABELS: Record<string, string> = {
  high: '高', P0: 'P0', P1: 'P1',
  medium: '中', P2: 'P2',
  low: '低', P3: 'P3', P4: 'P4',
};

interface Props {
  projectId: string;
}

// ── 骨架屏卡片 ──
const ApprovalCardSkeleton: FC = () => (
  <Card size="small" style={{ marginBottom: 12 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
      <div style={{ flex: 1 }}>
        <Skeleton active paragraph={false} title={{ width: '70%', style: { height: 20 } }} />
        <Skeleton active paragraph={false} title={{ width: '40%', style: { height: 14, marginTop: 8 } }} />
      </div>
      <Space>
        <Skeleton.Button active size="small" />
        <Skeleton.Button active size="small" />
      </Space>
    </div>
  </Card>
);

// ── 主组件 ──
// 需求详情接口
interface RequirementDetail {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  storyPoints?: number;
  tags?: string[];
  creator?: { username: string };
  reviewer?: { username: string };
  project?: { name: string };
  epic?: { title: string; color?: string };
  reviewNote?: string;
  createdAt: string;
  tasks?: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    progress: number;
    assignees?: Array<{ user: { username: string } }>;
  }>;
}

// 优先级和状态配置（和需求页一致）
const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  pending_review: { label: '待审核', color: '#0891b2' },
  reviewing: { label: '审核中', color: '#9333ea' },
  approved: { label: '已通过', color: '#52c41a' },
  rejected: { label: '已驳回', color: '#ff4d4f' },
  todo: { label: '待办', color: '#8c8c8c' },
  in_progress: { label: '进行中', color: '#0891b2' },
  done: { label: '已完成', color: '#52c41a' },
};

const PRIORITY_CONFIG: Record<string, { label: string; color: string }> = {
  low: { label: '低', color: '#52c41a' },
  medium: { label: '中', color: '#0891b2' },
  high: { label: '高', color: '#fa8c16' },
  critical: { label: '紧急', color: '#ff4d4f' },
  P0: { label: 'P0', color: '#ff4d4f' },
  P1: { label: 'P1', color: '#fa8c16' },
  P2: { label: 'P2', color: '#0891b2' },
  P3: { label: 'P3', color: '#52c41a' },
  P4: { label: 'P4', color: '#8c8c8c' },
};

const ApprovalTab: FC<Props> = ({ projectId }) => {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const [rejectModal, setRejectModal] = useState<{ visible: boolean; id: string; reviewNote: string }>({
    visible: false, id: '', reviewNote: '',
  });
  const [timeRejectModal, setTimeRejectModal] = useState<{ visible: boolean; id: string; reviewNote: string }>({
    visible: false, id: '', reviewNote: '',
  });
  const [selectedReqIds, setSelectedReqIds] = useState<string[]>([]);
  const [selectedTimeIds, setSelectedTimeIds] = useState<string[]>([]);
  const [selectedCostIds, setSelectedCostIds] = useState<string[]>([]);
  const [costRejectModal, setCostRejectModal] = useState<{ visible: boolean; id: string; reviewNote: string }>({
    visible: false, id: '', reviewNote: '',
  });
  const [activeTab, setActiveTab] = useState<string>('requirements');
  const [viewReqId, setViewReqId] = useState<string | null>(null);

  // 需求详情查询
  const { data: requirementDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['requirement-detail-approval', viewReqId],
    queryFn: async () => {
      if (!viewReqId) return null;
      const res = await api.get<ApiResponse<RequirementDetail>>(`/api/requirements/${viewReqId}`);
      return res.data.data;
    },
    enabled: !!viewReqId,
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['project-approvals', projectId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ApprovalData>>(`/api/approvals?projectId=${projectId}`);
      return res.data.data!;
    },
    enabled: !!projectId,
    staleTime: 30000,
    gcTime: 180000,
  });

  const showMutationError = (err: Error) => {
    const axiosErr = err as AxiosError<ApiResponse>;
    const msg = (axiosErr.response?.data as any)?.error?.message || '操作失败，请重试';
    toast.error(msg);
  };

  const approveReqMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/api/approvals/requirement/${id}/approve`);
      return res.data;
    },
  });

  const handleApproveReq = (id: string) => {
    approveReqMutation.mutate(id, {
      onSuccess: () => {
        toast.success('需求已审批通过');
        setSelectedReqIds((p) => p.filter((i) => i !== id));
        queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
        queryClient.invalidateQueries({ queryKey: ['requirements'] });
        queryClient.invalidateQueries({ queryKey: ['project-requirements'] });
      },
      onError: showMutationError,
    });
  };

  const rejectReqMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote: string }) => {
      const res = await api.post(`/api/approvals/requirement/${id}/reject`, { reviewNote });
      return res.data;
    },
  });

  const handleRejectReq = () => {
    if (!rejectModal.reviewNote.trim()) {
      toast.warning('请输入驳回原因');
      return;
    }
    rejectReqMutation.mutate(
      { id: rejectModal.id, reviewNote: rejectModal.reviewNote },
      {
        onSuccess: () => {
          toast.success('需求已驳回');
          setRejectModal({ visible: false, id: '', reviewNote: '' });
          setSelectedReqIds((p) => p.filter((i) => i !== rejectModal.id));
          queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
          queryClient.invalidateQueries({ queryKey: ['requirements'] });
          queryClient.invalidateQueries({ queryKey: ['project-requirements'] });
        },
        onError: showMutationError,
      },
    );
  };

  const approveTimeMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/api/approvals/time-entry/${id}/approve`);
      return res.data;
    },
  });

  const handleApproveTime = (id: string) => {
    approveTimeMutation.mutate(id, {
      onSuccess: () => {
        toast.success('工时已审批通过');
        setSelectedTimeIds((p) => p.filter((i) => i !== id));
        queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
      },
      onError: showMutationError,
    });
  };

  const rejectTimeMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote: string }) => {
      const res = await api.post(`/api/approvals/time-entry/${id}/reject`, reviewNote ? { reviewNote } : {});
      return res.data;
    },
  });

  const handleRejectTime = () => {
    if (!timeRejectModal.reviewNote.trim()) {
      toast.warning('请输入驳回原因');
      return;
    }
    rejectTimeMutation.mutate(
      { id: timeRejectModal.id, reviewNote: timeRejectModal.reviewNote },
      {
        onSuccess: () => {
          toast.success('工时已驳回');
          setTimeRejectModal({ visible: false, id: '', reviewNote: '' });
          setSelectedTimeIds((p) => p.filter((i) => i !== timeRejectModal.id));
          queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
        },
        onError: showMutationError,
      },
    );
  };

  // 批量审批需求
  const batchApproveReqsMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.post(`/api/approvals/requirement/${id}/approve`)));
    },
  });

  const handleBatchApproveReqs = (ids: string[]) => {
    batchApproveReqsMutation.mutate(ids, {
      onSuccess: () => {
        toast.success(`已批量通过 ${ids.length} 条需求`);
        setSelectedReqIds([]);
        queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
        queryClient.invalidateQueries({ queryKey: ['requirements'] });
        queryClient.invalidateQueries({ queryKey: ['project-requirements'] });
      },
      onError: showMutationError,
    });
  };

  // 批量审批工时
  const batchApproveTimeMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.post(`/api/approvals/time-entry/${id}/approve`)));
    },
  });

  const handleBatchApproveTimes = (ids: string[]) => {
    batchApproveTimeMutation.mutate(ids, {
      onSuccess: () => {
        toast.success(`已批量通过 ${ids.length} 条工时`);
        setSelectedTimeIds([]);
        queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
      },
      onError: showMutationError,
    });
  };

  // 花销审批
  const approveCostMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/api/approvals/cost-entry/${id}/approve`);
      return res.data;
    },
  });

  const handleApproveCost = (id: string) => {
    approveCostMutation.mutate(id, {
      onSuccess: () => {
        toast.success('花销已审批通过');
        setSelectedCostIds((p) => p.filter((i) => i !== id));
        queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
      },
      onError: showMutationError,
    });
  };

  const rejectCostMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote: string }) => {
      const res = await api.post(`/api/approvals/cost-entry/${id}/reject`, { reviewNote });
      return res.data;
    },
  });

  const handleRejectCost = () => {
    if (!costRejectModal.reviewNote.trim()) {
      toast.warning('请输入驳回原因');
      return;
    }
    rejectCostMutation.mutate(
      { id: costRejectModal.id, reviewNote: costRejectModal.reviewNote },
      {
        onSuccess: () => {
          toast.success('花销已驳回');
          setCostRejectModal({ visible: false, id: '', reviewNote: '' });
          setSelectedCostIds((p) => p.filter((i) => i !== costRejectModal.id));
          queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
        },
        onError: showMutationError,
      },
    );
  };

  // 批量审批花销
  const batchApproveCostMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.post(`/api/approvals/cost-entry/${id}/approve`)));
    },
  });

  const handleBatchApproveCosts = (ids: string[]) => {
    batchApproveCostMutation.mutate(ids, {
      onSuccess: () => {
        toast.success(`已批量通过 ${ids.length} 条花销`);
        setSelectedCostIds([]);
        queryClient.invalidateQueries({ queryKey: ['project-approvals', projectId] });
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
      },
      onError: showMutationError,
    });
  };

  const requirements = data?.requirements || [];
  const timeEntries = data?.timeEntries || [];
  const costEntries = data?.costEntries || [];
  const allDone = !isLoading && data && data.total === 0;

  // 需求的选中态集合
  const reqSelectedSet = useMemo(() => new Set(selectedReqIds), [selectedReqIds]);
  const timeSelectedSet = useMemo(() => new Set(selectedTimeIds), [selectedTimeIds]);
  const costSelectedSet = useMemo(() => new Set(selectedCostIds), [selectedCostIds]);

  const toggleReqSelect = useCallback((id: string) => {
    setSelectedReqIds((p) => p.includes(id) ? p.filter((i) => i !== id) : [...p, id]);
  }, []);

  const toggleTimeSelect = useCallback((id: string) => {
    setSelectedTimeIds((p) => p.includes(id) ? p.filter((i) => i !== id) : [...p, id]);
  }, []);

  const toggleCostSelect = useCallback((id: string) => {
    setSelectedCostIds((p) => p.includes(id) ? p.filter((i) => i !== id) : [...p, id]);
  }, []);

  const selectAllReqs = useCallback(() => {
    if (selectedReqIds.length === requirements.length) {
      setSelectedReqIds([]);
    } else {
      setSelectedReqIds(requirements.map((r) => r.id));
    }
  }, [selectedReqIds.length, requirements]);

  const selectAllTimes = useCallback(() => {
    if (selectedTimeIds.length === timeEntries.length) {
      setSelectedTimeIds([]);
    } else {
      setSelectedTimeIds(timeEntries.map((t) => t.id));
    }
  }, [selectedTimeIds.length, timeEntries]);

  const selectAllCosts = useCallback(() => {
    if (selectedCostIds.length === costEntries.length) {
      setSelectedCostIds([]);
    } else {
      setSelectedCostIds(costEntries.map((c) => c.id));
    }
  }, [selectedCostIds.length, costEntries]);

  // Esc 关闭驳回弹窗 + Ctrl+R 刷新
  useKeyboardShortcuts({
    onCloseModal: () => {
      if (rejectModal.visible) setRejectModal({ visible: false, id: '', reviewNote: '' });
      if (timeRejectModal.visible) setTimeRejectModal({ visible: false, id: '', reviewNote: '' });
      if (costRejectModal.visible) setCostRejectModal({ visible: false, id: '', reviewNote: '' });
    },
    onRefresh: () => refetch(),
  });

  const tabItems = [
    {
      key: 'requirements',
      label: (
        <Badge count={requirements.length} size="small" offset={[6, -4]}>
          <span><FileTextOutlined /> 需求审批</span>
        </Badge>
      ),
      children: (
        <div>
          {/* 批量操作栏 */}
          {requirements.length > 0 && (
            <div
              style={{
                marginBottom: 12,
                padding: '8px 12px',
                background: selectedReqIds.length > 0 ? 'var(--color-bg-blue)' : 'var(--color-bg-blue-light)',
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space>
                <Checkbox
                  checked={selectedReqIds.length === requirements.length && requirements.length > 0}
                  indeterminate={selectedReqIds.length > 0 && selectedReqIds.length < requirements.length}
                  onChange={selectAllReqs}
                />
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {selectedReqIds.length > 0
                    ? `已选择 ${selectedReqIds.length}/${requirements.length} 条`
                    : '勾选以批量操作'}
                </Text>
              </Space>
              {selectedReqIds.length > 0 && (
                <Space>
                  <Button size="small" onClick={() => setSelectedReqIds([])}>取消选择</Button>
                  <Button
                    type="primary" size="small" icon={<CheckOutlined />}
                    onClick={() => handleBatchApproveReqs(selectedReqIds)}
                    loading={batchApproveReqsMutation.isPending}
                  >
                    批量通过
                  </Button>
                </Space>
              )}
            </div>
          )}

          {/* 骨架 / 空 / 列表 */}
          {isLoading ? (
            Array.from({ length: 2 }).map((_, i) => <ApprovalCardSkeleton key={`sk-${i}`} />)
          ) : requirements.length === 0 ? (
            <Empty
              description="暂无待审批需求"
              image={allDone ? <CheckCircleFilled style={{ fontSize: 48, color: '#52c41a' }} /> : Empty.PRESENTED_IMAGE_SIMPLE}
            >
              {allDone && <Text type="secondary">所有审批项已处理完毕</Text>}
            </Empty>
          ) : (
            requirements.map((item) => {
              const canReview = !item.reviewerId || item.reviewerId === currentUser?.id || currentUser?.role === 'admin' || currentUser?.role === 'project_manager';
              return (
              <Card
                key={item.id}
                size="small"
                className="approval-card"
                style={{
                  marginBottom: 12,
                  borderLeft: selectedReqIds.includes(item.id) ? '3px solid #0891b2' : '3px solid transparent',
                  transition: 'border-left-color 0.2s, box-shadow 0.2s',
                  cursor: 'pointer',
                }}
                styles={{ body: { padding: '12px 16px' } }}
                onClick={() => toggleReqSelect(item.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Checkbox
                        checked={reqSelectedSet.has(item.id)}
                        onChange={() => toggleReqSelect(item.id)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <Text strong style={{ fontSize: 15 }}>{item.title}</Text>
                      {item.reviewerId && item.reviewerId !== currentUser?.id && (
                        <Tag color="orange" style={{ fontSize: 11 }}>已指定审核人</Tag>
                      )}
                    </div>
                    <div style={{ marginTop: 4, marginLeft: 30 }}>
                      <Space size={8} wrap>
                        <Tag color={PRIORITY_COLORS[item.priority] || '#0891b2'}>
                          {PRIORITY_LABELS[item.priority] || item.priority}
                        </Tag>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          创建者: {item.creatorName}
                        </Text>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}
                        </Text>
                      </Space>
                    </div>
                  </div>
                  <Space>
                    <Tooltip title="查看需求详情">
                      <Button
                        type="link" size="small" icon={<EyeOutlined />}
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewReqId(item.id);
                        }}
                      >
                        查看
                      </Button>
                    </Tooltip>
                    <Tooltip title={!canReview ? '该需求已指定其他审核人，您无权审批' : undefined}>
                      <Button
                        type="primary" size="small" icon={<CheckOutlined />}
                        onClick={(e) => { e.stopPropagation(); handleApproveReq(item.id); }}
                        loading={approveReqMutation.isPending}
                        disabled={!canReview}
                      >
                        通过
                      </Button>
                    </Tooltip>
                    <Tooltip title={!canReview ? '该需求已指定其他审核人，您无权审批' : undefined}>
                      <Button
                        danger size="small" icon={<CloseOutlined />}
                        onClick={(e) => {
                          e.stopPropagation();
                          setRejectModal({ visible: true, id: item.id, reviewNote: '' });
                        }}
                        disabled={!canReview}
                      >
                        驳回
                      </Button>
                    </Tooltip>
                  </Space>
                </div>
              </Card>
            )})
          )}
        </div>
      ),
    },
    {
      key: 'time_entries',
      label: (
        <Badge count={timeEntries.length} size="small" offset={[6, -4]}>
          <span><ClockCircleOutlined /> 工时审批</span>
        </Badge>
      ),
      children: (
        <div>
          {/* 批量操作栏 */}
          {timeEntries.length > 0 && (
            <div
              style={{
                marginBottom: 12,
                padding: '8px 12px',
                background: selectedTimeIds.length > 0 ? 'var(--color-bg-blue)' : 'var(--color-bg-blue-light)',
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space>
                <Checkbox
                  checked={selectedTimeIds.length === timeEntries.length && timeEntries.length > 0}
                  indeterminate={selectedTimeIds.length > 0 && selectedTimeIds.length < timeEntries.length}
                  onChange={selectAllTimes}
                />
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {selectedTimeIds.length > 0
                    ? `已选择 ${selectedTimeIds.length}/${timeEntries.length} 条`
                    : '勾选以批量操作'}
                </Text>
              </Space>
              {selectedTimeIds.length > 0 && (
                <Space>
                  <Button size="small" onClick={() => setSelectedTimeIds([])}>取消选择</Button>
                  <Button
                    type="primary" size="small" icon={<CheckOutlined />}
                    onClick={() => handleBatchApproveTimes(selectedTimeIds)}
                    loading={batchApproveTimeMutation.isPending}
                  >
                    批量通过
                  </Button>
                </Space>
              )}
            </div>
          )}

          {/* 骨架 / 空 / 列表 */}
          {isLoading ? (
            Array.from({ length: 2 }).map((_, i) => <ApprovalCardSkeleton key={`sk-${i}`} />)
          ) : timeEntries.length === 0 ? (
            <Empty
              description="暂无待审批工时"
              image={allDone ? <CheckCircleFilled style={{ fontSize: 48, color: '#52c41a' }} /> : Empty.PRESENTED_IMAGE_SIMPLE}
            >
              {allDone && <Text type="secondary">所有审批项已处理完毕</Text>}
            </Empty>
          ) : (
            timeEntries.map((item) => (
              <Card
                key={item.id}
                size="small"
                className="approval-card"
                style={{
                  marginBottom: 12,
                  borderLeft: selectedTimeIds.includes(item.id) ? '3px solid #0891b2' : '3px solid transparent',
                  transition: 'border-left-color 0.2s, box-shadow 0.2s',
                  cursor: 'pointer',
                }}
                styles={{ body: { padding: '12px 16px' } }}
                onClick={() => toggleTimeSelect(item.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Checkbox
                        checked={timeSelectedSet.has(item.id)}
                        onChange={() => toggleTimeSelect(item.id)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <Text strong>{item.description || '工时记录'}</Text>
                    </div>
                    <div style={{ marginTop: 4, marginLeft: 30 }}>
                      <Space size={8} wrap>
                        <Tag color="blue">{item.hours}h</Tag>
                        <Text type="secondary">{item.taskTitle}</Text>
                        <Text type="secondary">
                          {item.userName} · {dayjs(item.date).format('YYYY-MM-DD')}
                        </Text>
                      </Space>
                    </div>
                  </div>
                  <Space>
                    <Button
                      type="primary" size="small" icon={<CheckOutlined />}
                      onClick={(e) => { e.stopPropagation(); handleApproveTime(item.id); }}
                      loading={approveTimeMutation.isPending}
                    >
                      通过
                    </Button>
                    <Button
                      danger size="small" icon={<CloseOutlined />}
                      onClick={(e) => { e.stopPropagation(); setTimeRejectModal({ visible: true, id: item.id, reviewNote: '' }); }}
                      loading={rejectTimeMutation.isPending}
                    >
                      驳回
                    </Button>
                  </Space>
                </div>
              </Card>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'cost_entries',
      label: (
        <Badge count={costEntries.length} size="small" offset={[6, -4]}>
          <span><DollarOutlined /> 花销审批</span>
        </Badge>
      ),
      children: (
        <div>
          {costEntries.length > 0 && (
            <div
              style={{
                marginBottom: 12,
                padding: '8px 12px',
                background: selectedCostIds.length > 0 ? 'var(--color-bg-blue)' : 'var(--color-bg-blue-light)',
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space>
                <Checkbox
                  checked={selectedCostIds.length === costEntries.length && costEntries.length > 0}
                  indeterminate={selectedCostIds.length > 0 && selectedCostIds.length < costEntries.length}
                  onChange={selectAllCosts}
                />
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {selectedCostIds.length > 0
                    ? `已选择 ${selectedCostIds.length}/${costEntries.length} 条`
                    : '勾选以批量操作'}
                </Text>
              </Space>
              {selectedCostIds.length > 0 && (
                <Space>
                  <Button size="small" onClick={() => setSelectedCostIds([])}>取消选择</Button>
                  <Button
                    type="primary" size="small" icon={<CheckOutlined />}
                    onClick={() => handleBatchApproveCosts(selectedCostIds)}
                    loading={batchApproveCostMutation.isPending}
                  >
                    批量通过
                  </Button>
                </Space>
              )}
            </div>
          )}

          {isLoading ? (
            Array.from({ length: 2 }).map((_, i) => <ApprovalCardSkeleton key={`sk-cost-${i}`} />)
          ) : costEntries.length === 0 ? (
            <Empty
              description="暂无待审批花销"
              image={allDone ? <CheckCircleFilled style={{ fontSize: 48, color: '#52c41a' }} /> : Empty.PRESENTED_IMAGE_SIMPLE}
            >
              {allDone && <Text type="secondary">所有审批项已处理完毕</Text>}
            </Empty>
          ) : (
            costEntries.map((item) => (
              <Card
                key={item.id}
                size="small"
                className="approval-card"
                style={{
                  marginBottom: 12,
                  borderLeft: selectedCostIds.includes(item.id) ? '3px solid #0891b2' : '3px solid transparent',
                  transition: 'border-left-color 0.2s, box-shadow 0.2s',
                  cursor: 'pointer',
                }}
                styles={{ body: { padding: '12px 16px' } }}
                onClick={() => toggleCostSelect(item.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Checkbox
                        checked={costSelectedSet.has(item.id)}
                        onChange={() => toggleCostSelect(item.id)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <Tag color="orange" style={{ margin: 0 }}>¥{item.amount.toLocaleString()}</Tag>
                      <Tag color="blue" style={{ margin: 0 }}>{item.categoryName}</Tag>
                      <Text strong>{item.description}</Text>
                    </div>
                    <div style={{ marginTop: 4, marginLeft: 30 }}>
                      <Space size={8} wrap>
                        <Text type="secondary">
                          {item.userName} · {dayjs(item.date).format('YYYY-MM-DD')}
                        </Text>
                      </Space>
                    </div>
                  </div>
                  <Space>
                    <Button
                      type="primary" size="small" icon={<CheckOutlined />}
                      onClick={(e) => { e.stopPropagation(); handleApproveCost(item.id); }}
                      loading={approveCostMutation.isPending}
                    >
                      通过
                    </Button>
                    <Button
                      danger size="small" icon={<CloseOutlined />}
                      onClick={(e) => { e.stopPropagation(); setCostRejectModal({ visible: true, id: item.id, reviewNote: '' }); }}
                    >
                      驳回
                    </Button>
                  </Space>
                </div>
              </Card>
            ))
          )}
        </div>
      ),
    },
  ];

  return (
    <div role="region" aria-label="审批管理">
      {/* 顶部概要 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 12,
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        {data && (
          <Space>
            <Badge count={data.total} style={{ backgroundColor: data.total > 0 ? '#9333ea' : '#52c41a' }}>
              <Text strong style={{ fontSize: 15 }}>待审批项</Text>
            </Badge>
            {data.total > 0 && data.total >= 5 && (
              <Tag color="orange" icon={<WarningOutlined />}>积压较多</Tag>
            )}
          </Space>
        )}
        <Tooltip title="刷新审批列表">
          <Button icon={<ReloadOutlined />} size="small" onClick={() => refetch()} loading={isLoading} />
        </Tooltip>
      </div>

      <Card>
        <Tabs
          items={tabItems}
          activeKey={activeTab}
          onChange={setActiveTab}
        />
      </Card>

      {/* 驳回 Modal */}
      <Modal
        title="驳回需求"
        open={rejectModal.visible}
        onOk={handleRejectReq}
        onCancel={() => setRejectModal({ visible: false, id: '', reviewNote: '' })}
        okText="确认驳回"
        okButtonProps={{ danger: true, disabled: !rejectModal.reviewNote.trim() }}
        confirmLoading={rejectReqMutation.isPending}
        destroyOnHidden
      >
        <Text type="secondary">请输入驳回原因：</Text>
        <TextArea
          value={rejectModal.reviewNote}
          onChange={(e) => setRejectModal((p) => ({ ...p, reviewNote: e.target.value }))}
          placeholder="驳回原因..."
          rows={3}
          style={{ marginTop: 8 }}
        />
      </Modal>

      {/* 驳回工时 Modal */}
      <Modal
        title="驳回工时"
        open={timeRejectModal.visible}
        onOk={handleRejectTime}
        onCancel={() => setTimeRejectModal({ visible: false, id: '', reviewNote: '' })}
        okText="确认驳回"
        okButtonProps={{ danger: true, disabled: !timeRejectModal.reviewNote.trim() }}
        confirmLoading={rejectTimeMutation.isPending}
        destroyOnHidden
      >
        <Text type="secondary">请输入驳回原因：</Text>
        <TextArea
          value={timeRejectModal.reviewNote}
          onChange={(e) => setTimeRejectModal((p) => ({ ...p, reviewNote: e.target.value }))}
          placeholder="驳回原因..."
          rows={3}
          style={{ marginTop: 8 }}
        />
      </Modal>

      {/* 驳回花销 Modal */}
      <Modal
        title="驳回花销"
        open={costRejectModal.visible}
        onOk={handleRejectCost}
        onCancel={() => setCostRejectModal({ visible: false, id: '', reviewNote: '' })}
        okText="确认驳回"
        okButtonProps={{ danger: true, disabled: !costRejectModal.reviewNote.trim() }}
        confirmLoading={rejectCostMutation.isPending}
        destroyOnHidden
      >
        <Text type="secondary">请输入驳回原因：</Text>
        <TextArea
          value={costRejectModal.reviewNote}
          onChange={(e) => setCostRejectModal((p) => ({ ...p, reviewNote: e.target.value }))}
          placeholder="驳回原因..."
          rows={3}
          style={{ marginTop: 8 }}
        />
      </Modal>

      {/* 需求详情 Drawer */}
      <Drawer
        title="需求详情"
        placement="right"
        size={600}
        open={!!viewReqId}
        onClose={() => setViewReqId(null)}
        destroyOnHidden
      >
        {detailLoading ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : requirementDetail ? (
          <div>
            <Typography.Title level={4} style={{ marginBottom: 16 }}>
              {requirementDetail.title}
            </Typography.Title>

            {/* 标签区域 */}
            <div style={{ marginBottom: 20, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <Tag color={STATUS_CONFIG[requirementDetail.status]?.color || '#0891b2'} style={{ fontSize: 13, padding: '2px 10px' }}>
                {STATUS_CONFIG[requirementDetail.status]?.label || requirementDetail.status}
              </Tag>
              <Tag color={PRIORITY_CONFIG[requirementDetail.priority]?.color || '#0891b2'} style={{ fontSize: 13, padding: '2px 10px' }}>
                {PRIORITY_CONFIG[requirementDetail.priority]?.label || requirementDetail.priority}优先级
              </Tag>
              {requirementDetail.storyPoints != null && (
                <Tag color="purple" style={{ fontSize: 13, padding: '2px 10px' }}>
                  {requirementDetail.storyPoints} 故事点
                </Tag>
              )}
              {requirementDetail.epic && (
                <Tag color={requirementDetail.epic.color || 'blue'} style={{ fontSize: 13, padding: '2px 10px' }}>
                  {requirementDetail.epic.title}
                </Tag>
              )}
              {requirementDetail.tags && requirementDetail.tags.length > 0 && requirementDetail.tags.map((tag) => (
                <Tag key={tag} color="cyan" style={{ fontSize: 13, padding: '2px 10px' }}>
                  {tag}
                </Tag>
              ))}
            </div>

            {/* 元信息 */}
            <Card size="small" style={{ marginBottom: 20, borderRadius: 6 }} className="bg-subtle">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px' }}>
                <div>
                  <Text type="secondary">创建人</Text>
                  <br />
                  <Text strong>{requirementDetail.creator?.username || '未知'}</Text>
                </div>
                <div>
                  <Text type="secondary">审核人</Text>
                  <br />
                  <Text strong>{requirementDetail.reviewer?.username || '未指定'}</Text>
                </div>
                <div>
                  <Text type="secondary">创建日期</Text>
                  <br />
                  <Text strong>{dayjs(requirementDetail.createdAt).format('YYYY-MM-DD HH:mm')}</Text>
                </div>
                <div>
                  <Text type="secondary">所属项目</Text>
                  <br />
                  <Text strong>{requirementDetail.project?.name || '未知'}</Text>
                </div>
              </div>
            </Card>

            {/* 审核意见 */}
            {requirementDetail.reviewNote && (
              <Card
                size="small"
                style={{
                  marginBottom: 20,
                  borderRadius: 6,
                  background: '#fffbe6',
                  borderColor: '#ffe58f',
                }}
              >
                <Text type="warning" strong style={{ display: 'block', marginBottom: 6 }}>
                  审核意见
                </Text>
                <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                  {requirementDetail.reviewNote}
                </Paragraph>
              </Card>
            )}

            {/* 需求描述 */}
            <Card
              size="small"
              title={<Text strong>需求描述</Text>}
              style={{ marginBottom: 20, borderRadius: 6 }}
            >
              <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap', minHeight: 40 }}>
                {requirementDetail.description || '暂无描述'}
              </Paragraph>
            </Card>

            {/* 关联任务 */}
            <Card
              size="small"
              title={<Text strong>关联任务 ({requirementDetail.tasks?.length ?? 0})</Text>}
              style={{ borderRadius: 6 }}
            >
              {requirementDetail.tasks && requirementDetail.tasks.length > 0 ? (
                <Table
                  rowKey="id"
                  dataSource={requirementDetail.tasks}
                  size="small"
                  pagination={false}
                  columns={[
                    { title: '任务名称', dataIndex: 'title', key: 'title', ellipsis: true },
                    {
                      title: '状态', dataIndex: 'status', key: 'status', width: 80,
                      render: (s: string) => {
                        const labelMap: Record<string, string> = { todo: '待办', in_progress: '进行中', done: '已完成', blocked: '阻塞' };
                        const colorMap: Record<string, string> = { todo: '#8c8c8c', in_progress: '#0891b2', done: '#52c41a', blocked: '#ff4d4f' };
                        return <Tag color={colorMap[s] || '#8c8c8c'}>{labelMap[s] || s}</Tag>;
                      },
                    },
                    {
                      title: '优先级', dataIndex: 'priority', key: 'priority', width: 70,
                      render: (p: string) => {
                        const labelMap: Record<string, string> = { low: '低', medium: '中', high: '高', critical: '紧急' };
                        const colorMap: Record<string, string> = { low: '#8c8c8c', medium: '#0891b2', high: '#fa8c16', critical: '#ff4d4f' };
                        return <Tag color={colorMap[p]}>{labelMap[p] || p}</Tag>;
                      },
                    },
                    {
                      title: '指派人', key: 'assignees', width: 120,
                      render: (_: unknown, r: any) =>
                        r.assignees?.map((a: any) => a.user.username).join(', ') || '-',
                    },
                    {
                      title: '进度', dataIndex: 'progress', key: 'progress', width: 100,
                      render: (v: number) => `${v ?? 0}%`,
                    },
                  ]}
                />
              ) : (
                <Empty description="暂无关联任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              )}
            </Card>
          </div>
        ) : (
          <Empty description="未找到需求" />
        )}
      </Drawer>
    </div>
  );
};

export default memo(ApprovalTab);