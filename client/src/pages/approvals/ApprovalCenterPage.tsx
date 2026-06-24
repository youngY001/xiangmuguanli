import { useState, type FC, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, Tabs, Typography, Tag, Button, Space, Spin, Modal, Input, Badge, Table, Skeleton, Select, Tooltip, Timeline, Row, Col, Statistic, Checkbox, Popconfirm, Pagination, Alert } from 'antd';
import {
  AuditOutlined, CheckOutlined, CloseOutlined, FileTextOutlined, ClockCircleOutlined, EyeOutlined,
  HistoryOutlined, SwapOutlined, DollarOutlined, FilterOutlined, ProjectOutlined, CheckCircleOutlined,
  CloseCircleOutlined, SyncOutlined, TeamOutlined, DownloadOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import useAuthStore from '@/stores/authStore';
import type { AxiosError } from 'axios';
import { useExport } from '@/hooks/useExport';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import type { ExportField } from '@/components/composite/ExportConfigModal';
import EmptyState from '@/components/feedback/EmptyState';

const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;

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

// 优先级和状态配置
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

const SCHEME_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  draft: { label: '草稿', color: '#8c8c8c' },
  submitted: { label: '已提交', color: '#fa8c16' },
  reviewing: { label: '审查中', color: '#9333ea' },
  approved: { label: '已通过', color: '#52c41a' },
  revision_needed: { label: '待修改', color: '#ff4d4f' },
};

interface RequirementItem {
  id: string;
  title: string;
  priority: string;
  projectName: string;
  projectId: string;
  creatorName: string;
  reviewerId?: string | null;
  reviewerName?: string | null;
  createdAt: string;
  type: 'requirement';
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
  schemes: SchemeItem[];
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

interface SchemeItem {
  id: string;
  title: string;
  status: string;
  priority: string;
  projectName: string;
  projectId: string;
  creatorName: string;
  reviewerId?: string | null;
  reviewerName?: string | null;
  submittedAt?: string;
  createdAt: string;
  type: 'scheme';
}

// 审批记录接口
interface ApprovalRecordItem {
  id: string;
  entityType: string;
  entityId: string;
  entityName: string | null;
  projectId: string | null;
  result: string;
  reviewNote: string | null;
  approverId: string;
  modifiedFrom: string | null;
  modifiedBy: string | null;
  modifiedAt: string | null;
  modifyNote: string | null;
  createdAt: string;
  approver: { id: string; username: string; avatar?: string };
  modifier: { id: string; username: string; avatar?: string } | null;
}

const PRIORITY_COLORS: Record<string, string> = {
  high: '#ff4d4f',
  P0: '#ff4d4f',
  P1: '#fa8c16',
  medium: '#fa8c16',
  P2: '#0891b2',
  low: '#52c41a',
  P3: '#52c41a',
  P4: '#8c8c8c',
};

const ApprovalCenterPage: FC = () => {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const [rejectModal, setRejectModal] = useState<{ visible: boolean; id: string; reviewNote: string }>({
    visible: false, id: '', reviewNote: '',
  });
  const [timeRejectModal, setTimeRejectModal] = useState<{ visible: boolean; id: string; reviewNote: string }>({
    visible: false, id: '', reviewNote: '',
  });
  const [viewReqId, setViewReqId] = useState<string | null>(null);
  const [modifyModal, setModifyModal] = useState<{
    visible: boolean;
    record: ApprovalRecordItem | null;
    newResult: string;
    modifyNote: string;
  }>({ visible: false, record: null, newResult: '', modifyNote: '' });
  const [recordDetailModal, setRecordDetailModal] = useState<{
    visible: boolean;
    entityType: string;
    entityId: string;
  }>({ visible: false, entityType: '', entityId: '' });

  // 筛选状态
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedRecordType, setSelectedRecordType] = useState<string>('all');
  const [selectedRecordResult, setSelectedRecordResult] = useState<string>('all');
  const [reqPage, setReqPage] = useState(1);
  const [timePage, setTimePage] = useState(1);
  const [costPage, setCostPage] = useState(1);
  const PAGE_SIZE = 10;

  // 批量选择状态
  const [selectedReqIds, setSelectedReqIds] = useState<Set<string>>(new Set());
  const [selectedTimeIds, setSelectedTimeIds] = useState<Set<string>>(new Set());
  const [selectedCostIds, setSelectedCostIds] = useState<Set<string>>(new Set());
  const [batchLoading, setBatchLoading] = useState(false);

  // 导出功能
  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '审批记录导出',
    columns: [
      { key: 'entityType', title: '类型', transform: (val) => ({ requirement: '需求', time_entry: '工时', cost_entry: '花销', scheme: '方案' }[String(val)] || String(val)) },
      { key: 'entityName', title: '名称', transform: (val) => String(val || '-') },
      { key: 'result', title: '审批结果', transform: (val) => ({ approved: '已通过', rejected: '已驳回', submitted: '已提交', withdrawn: '已撤回' }[String(val)] || String(val)) },
      { key: 'approverName', title: '审批人', transform: (val) => String(val || '-') },
      { key: 'reviewNote', title: '审批意见', transform: (val) => String(val || '-') },
      { key: 'createdAt', title: '审批时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm') : '-' },
    ],
    defaultFields: [
      { key: 'entityType', title: '类型', checked: true },
      { key: 'entityName', title: '名称', checked: true },
      { key: 'result', title: '审批结果', checked: true },
      { key: 'approverName', title: '审批人', checked: true },
      { key: 'reviewNote', title: '审批意见', checked: true },
      { key: 'createdAt', title: '审批时间', checked: true },
    ] as ExportField[],
  });

  // 需求详情查询
  const { data: requirementDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['requirement-detail-approval-center', viewReqId],
    queryFn: async () => {
      if (!viewReqId) return null;
      const res = await api.get<ApiResponse<RequirementDetail>>(`/api/requirements/${viewReqId}`);
      return res.data.data;
    },
    enabled: !!viewReqId,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['approvals'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ApprovalData>>('/api/approvals');
      return res.data.data!;
    },
  });

  // 审批记录查询
  const { data: recordsData, isLoading: recordsLoading } = useQuery({
    queryKey: ['approval-records'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ApprovalRecordItem[]>>('/api/approval-records?pageSize=100');
      return res.data.data!;
    },
  });

  // 实体审批记录查询（弹窗中用）
  const { data: entityRecords, isLoading: entityRecordsLoading } = useQuery({
    queryKey: ['entity-approval-records', recordDetailModal.entityType, recordDetailModal.entityId],
    queryFn: async () => {
      if (!recordDetailModal.entityType || !recordDetailModal.entityId) return [];
      const res = await api.get<ApiResponse<ApprovalRecordItem[]>>(
        `/api/approval-records/${recordDetailModal.entityType}/${recordDetailModal.entityId}`
      );
      return res.data.data!;
    },
    enabled: !!recordDetailModal.entityType && !!recordDetailModal.entityId,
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
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
        queryClient.invalidateQueries({ queryKey: ['approval-records'] });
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
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
          queryClient.invalidateQueries({ queryKey: ['approval-records'] });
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
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
        queryClient.invalidateQueries({ queryKey: ['approval-records'] });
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
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
          queryClient.invalidateQueries({ queryKey: ['approval-records'] });
        },
        onError: showMutationError,
      },
    );
  };

  // 花销审批
  const approveCostMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/api/approvals/cost-entry/${id}/approve`);
      return res.data;
    },
  });

  const [costRejectModal, setCostRejectModal] = useState<{ visible: boolean; id: string; reviewNote: string }>({
    visible: false, id: '', reviewNote: '',
  });

  const [reverseModal, setReverseModal] = useState<{ visible: boolean; entityType: string; id: string; reviewNote: string }>({
    visible: false, entityType: '', id: '', reviewNote: '',
  });
  const [schemeApproveModal, setSchemeApproveModal] = useState<{ visible: boolean; id: string; reviewNote: string }>({
    visible: false, id: '', reviewNote: '',
  });
  const [schemeRejectModal, setSchemeRejectModal] = useState<{ visible: boolean; id: string; reviewNote: string }>({
    visible: false, id: '', reviewNote: '',
  });

  const rejectCostMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote: string }) => {
      const res = await api.post(`/api/approvals/cost-entry/${id}/reject`, { reviewNote });
      return res.data;
    },
  });

  const handleApproveCost = (id: string, projectId: string) => {
    approveCostMutation.mutate(id, {
      onSuccess: () => {
        toast.success('花销已审批通过');
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
        queryClient.invalidateQueries({ queryKey: ['approval-records'] });
        queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
        queryClient.invalidateQueries({ queryKey: ['budget-trend'] });
      },
      onError: showMutationError,
    });
  };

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
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
          queryClient.invalidateQueries({ queryKey: ['approval-records'] });
        },
        onError: showMutationError,
      },
    );
  };

  // 修改审批结果
  const modifyResultMutation = useMutation({
    mutationFn: async ({ id, result, modifyNote }: { id: string; result: string; modifyNote: string }) => {
      const res = await api.put(`/api/approval-records/${id}/modify`, { result, modifyNote });
      return res.data;
    },
  });

  const reverseReqMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote?: string }) => {
      const res = await api.post(`/api/approvals/requirement/${id}/reverse`, { reviewNote });
      return res.data;
    },
  });

  const reverseTimeMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote?: string }) => {
      const res = await api.post(`/api/approvals/time-entry/${id}/reverse`, { reviewNote });
      return res.data;
    },
  });

  const reverseCostMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote?: string }) => {
      const res = await api.post(`/api/approvals/cost-entry/${id}/reverse`, { reviewNote });
      return res.data;
    },
  });

  const reverseSchemeMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote?: string }) => {
      const res = await api.post(`/api/approvals/scheme/${id}/reverse`, { reviewNote });
      return res.data;
    },
  });

  const approveSchemeMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote?: string }) => {
      const res = await api.post(`/api/approvals/scheme/${id}/approve`, { reviewNote });
      return res.data;
    },
  });

  const rejectSchemeMutation = useMutation({
    mutationFn: async ({ id, reviewNote }: { id: string; reviewNote: string }) => {
      const res = await api.post(`/api/approvals/scheme/${id}/reject`, { reviewNote });
      return res.data;
    },
  });

  const handleModifyResult = () => {
    if (!modifyModal.record) return;
    if (!modifyModal.newResult) {
      toast.warning('请选择要修改为的结果');
      return;
    }
    if (!modifyModal.modifyNote.trim()) {
      toast.warning('请输入修改原因');
      return;
    }
    modifyResultMutation.mutate(
      {
        id: modifyModal.record.id,
        result: modifyModal.newResult,
        modifyNote: modifyModal.modifyNote,
      },
      {
        onSuccess: () => {
          toast.success('审批结果已修改');
          setModifyModal({ visible: false, record: null, newResult: '', modifyNote: '' });
          queryClient.invalidateQueries({ queryKey: ['approval-records'] });
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
          queryClient.invalidateQueries({ queryKey: ['entity-approval-records'] });
        },
        onError: showMutationError,
      },
    );
  };

  const handleReverse = () => {
    const { entityType, id, reviewNote } = reverseModal;
    const mutation = entityType === 'requirement' ? reverseReqMutation
      : entityType === 'time_entry' ? reverseTimeMutation
      : entityType === 'scheme' ? reverseSchemeMutation
      : reverseCostMutation;
    
    mutation.mutate(
      { id, reviewNote: reviewNote.trim() || undefined },
      {
        onSuccess: () => {
          toast.success('已撤销审批，状态已恢复为待审批');
          setReverseModal({ visible: false, entityType: '', id: '', reviewNote: '' });
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
          queryClient.invalidateQueries({ queryKey: ['approval-records'] });
        },
        onError: showMutationError,
      },
    );
  };

  const handleApproveScheme = () => {
    approveSchemeMutation.mutate(
      { id: schemeApproveModal.id, reviewNote: schemeApproveModal.reviewNote.trim() || undefined },
      {
        onSuccess: () => {
          toast.success('方案已审批通过');
          setSchemeApproveModal({ visible: false, id: '', reviewNote: '' });
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
          queryClient.invalidateQueries({ queryKey: ['approval-records'] });
        },
        onError: showMutationError,
      },
    );
  };

  const handleRejectScheme = () => {
    if (!schemeRejectModal.reviewNote.trim()) {
      toast.warning('请输入驳回原因');
      return;
    }
    rejectSchemeMutation.mutate(
      { id: schemeRejectModal.id, reviewNote: schemeRejectModal.reviewNote },
      {
        onSuccess: () => {
          toast.success('方案已驳回');
          setSchemeRejectModal({ visible: false, id: '', reviewNote: '' });
          queryClient.invalidateQueries({ queryKey: ['approvals'] });
          queryClient.invalidateQueries({ queryKey: ['approval-records'] });
        },
        onError: showMutationError,
      },
    );
  };

  // 批量审批处理
  const handleBatchApprove = useCallback(async (type: 'requirement' | 'time_entry' | 'cost_entry') => {
    const ids = type === 'requirement'
      ? Array.from(selectedReqIds)
      : type === 'time_entry'
        ? Array.from(selectedTimeIds)
        : Array.from(selectedCostIds);

    if (ids.length === 0) {
      toast.warning('请先选择要审批的项目');
      return;
    }

    setBatchLoading(true);
    try {
      const endpoint = type === 'requirement'
        ? '/api/approvals/requirement'
        : type === 'time_entry'
          ? '/api/approvals/time-entry'
          : '/api/approvals/cost-entry';

      await Promise.all(ids.map(id => api.post(`${endpoint}/${id}/approve`)));
      toast.success(`已批量通过 ${ids.length} 项`);
      if (type === 'requirement') setSelectedReqIds(new Set());
      else if (type === 'time_entry') setSelectedTimeIds(new Set());
      else setSelectedCostIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['approval-records'] });
    } catch {
      toast.error('批量审批失败');
    } finally {
      setBatchLoading(false);
    }
  }, [selectedReqIds, selectedTimeIds, selectedCostIds, queryClient]);

  const handleBatchReject = useCallback(async (type: 'requirement' | 'time_entry' | 'cost_entry') => {
    const ids = type === 'requirement'
      ? Array.from(selectedReqIds)
      : type === 'time_entry'
        ? Array.from(selectedTimeIds)
        : Array.from(selectedCostIds);

    if (ids.length === 0) {
      toast.warning('请先选择要审批的项目');
      return;
    }

    setBatchLoading(true);
    try {
      const endpoint = type === 'requirement'
        ? '/api/approvals/requirement'
        : type === 'time_entry'
          ? '/api/approvals/time-entry'
          : '/api/approvals/cost-entry';

      await Promise.all(ids.map(id => api.post(`${endpoint}/${id}/reject`, { reviewNote: '批量驳回' })));
      toast.success(`已批量驳回 ${ids.length} 项`);
      if (type === 'requirement') setSelectedReqIds(new Set());
      else if (type === 'time_entry') setSelectedTimeIds(new Set());
      else setSelectedCostIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['approval-records'] });
    } catch {
      toast.error('批量驳回失败');
    } finally {
      setBatchLoading(false);
    }
  }, [selectedReqIds, selectedTimeIds, selectedCostIds, queryClient]);

  const requirements = data?.requirements || [];
  const timeEntries = data?.timeEntries || [];
  const costEntries = data?.costEntries || [];

  // 获取所有项目列表
  const projects = useMemo(() => {
    const projectMap = new Map<string, string>();
    requirements.forEach(r => projectMap.set(r.projectId, r.projectName));
    timeEntries.forEach(t => projectMap.set(t.projectId, t.projectName));
    (data?.schemes || []).forEach(s => projectMap.set(s.projectId, s.projectName));
    recordsData?.forEach(r => {
      if (r.projectId) {
        projectMap.set(r.projectId, r.entityName?.split(' - ')[0] || r.projectId);
      }
    });
    return Array.from(projectMap.entries()).map(([id, name]) => ({ id, name }));
  }, [requirements, timeEntries, data?.schemes, recordsData]);

  // 筛选后的需求
  const filteredRequirements = useMemo(() => {
    if (selectedProject === 'all') return requirements;
    return requirements.filter(r => r.projectId === selectedProject);
  }, [requirements, selectedProject]);

  // 筛选后的工时
  const filteredTimeEntries = useMemo(() => {
    if (selectedProject === 'all') return timeEntries;
    return timeEntries.filter(t => t.projectId === selectedProject);
  }, [timeEntries, selectedProject]);

  // 筛选后的花销
  const filteredCostEntries = useMemo(() => {
    if (selectedProject === 'all') return costEntries;
    return costEntries.filter(c => c.projectId === selectedProject);
  }, [costEntries, selectedProject]);

  // 筛选后的审批记录
  const filteredRecords = useMemo(() => {
    let filtered = recordsData || [];
    if (selectedProject !== 'all') {
      filtered = filtered.filter(r => r.projectId === selectedProject);
    }
    if (selectedRecordType !== 'all') {
      filtered = filtered.filter(r => r.entityType === selectedRecordType);
    }
    if (selectedRecordResult !== 'all') {
      filtered = filtered.filter(r => r.result === selectedRecordResult);
    }
    return filtered;
  }, [recordsData, selectedProject, selectedRecordType, selectedRecordResult]);

  // 统计数据
  const stats = useMemo(() => {
    const schemes = data?.schemes || [];
    const totalPending = filteredRequirements.length + filteredTimeEntries.length + filteredCostEntries.length + schemes.length;
    const totalRecords = filteredRecords.length;
    const approvedCount = filteredRecords.filter(r => r.result === 'approved').length;
    const rejectedCount = filteredRecords.filter(r => r.result === 'rejected').length;
    return { totalPending, totalRecords, approvedCount, rejectedCount };
  }, [filteredRequirements, filteredTimeEntries, filteredCostEntries, data?.schemes, filteredRecords]);

  // 项目筛选组件
  const projectFilter = (
    <Space style={{ marginBottom: 16 }}>
      <FilterOutlined style={{ color: '#8c8c8c' }} />
      <Select
        value={selectedProject}
        onChange={(val) => {
          setSelectedProject(val);
          setReqPage(1);
          setTimePage(1);
          setCostPage(1);
        }}
        style={{ width: 200 }}
        placeholder="选择项目"
        options={[
          { value: 'all', label: '全部项目' },
          ...projects.map(p => ({ value: p.id, label: p.name })),
        ]}
      />
    </Space>
  );

  const tabItems = [
    {
      key: 'requirements',
      label: (
        <Badge count={filteredRequirements.length} size="small" offset={[6, -4]}>
          <span><FileTextOutlined /> 需求审批</span>
        </Badge>
      ),
      children: (
        <div>
          {projectFilter}
          {/* 批量操作栏 */}
          {selectedReqIds.size > 0 && (
            <div style={{
              marginBottom: 12,
              padding: '10px 16px',
              background: 'rgba(8, 145, 178, 0.04)',
              borderRadius: 8,
              border: '1px solid rgba(8, 145, 178, 0.12)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <Text>已选择 <Text strong style={{ color: '#0891b2' }}>{selectedReqIds.size}</Text> 项</Text>
              <Space>
                <Button
                  size="small"
                  onClick={() => setSelectedReqIds(new Set())}
                >
                  取消选择
                </Button>
                <Popconfirm
                  title={`确定批量通过 ${selectedReqIds.size} 项需求？`}
                  onConfirm={() => handleBatchApprove('requirement')}
                  okText="确定"
                  cancelText="取消"
                >
                  <Button
                    size="small"
                    type="primary"
                    icon={<CheckOutlined />}
                    loading={batchLoading}
                    style={{ background: '#52c41a', borderColor: '#52c41a' }}
                  >
                    批量通过
                  </Button>
                </Popconfirm>
                <Popconfirm
                  title={`确定批量驳回 ${selectedReqIds.size} 项需求？`}
                  onConfirm={() => handleBatchReject('requirement')}
                  okText="确定"
                  cancelText="取消"
                >
                  <Button
                    size="small"
                    danger
                    icon={<CloseOutlined />}
                    loading={batchLoading}
                  >
                    批量驳回
                  </Button>
                </Popconfirm>
              </Space>
            </div>
          )}
          <Spin spinning={isLoading}>
            {filteredRequirements.length === 0 ? (
              <EmptyState preset="requirement" title="暂无待审批需求" description="当前没有需要审批的需求" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {filteredRequirements.slice((reqPage - 1) * PAGE_SIZE, reqPage * PAGE_SIZE).map((item) => {
                  const canReview = !item.reviewerId || item.reviewerId === currentUser?.id || currentUser?.role === 'admin' || currentUser?.role === 'project_manager';
                  const isSelected = selectedReqIds.has(item.id);
                  return (
                    <Card
                      key={item.id}
                      size="small"
                      style={{
                        borderRadius: 8,
                        border: isSelected ? '2px solid #0891b2' : '1px solid #f0f0f0',
                        boxShadow: isSelected ? '0 2px 8px rgba(8, 145, 178, 0.12)' : '0 1px 2px rgba(0,0,0,0.03)',
                        background: isSelected ? 'rgba(8, 145, 178, 0.02)' : undefined,
                      }}
                      styles={{ body: { padding: '16px 20px' } }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flex: 1 }}>
                          <Checkbox
                            checked={isSelected}
                            onChange={(e) => {
                              setSelectedReqIds((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(item.id);
                                else next.delete(item.id);
                                return next;
                              });
                            }}
                            style={{ marginTop: 4 }}
                          />
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                              <Tag color={PRIORITY_COLORS[item.priority] || '#0891b2'} style={{ margin: 0 }}>
                                {item.priority}
                              </Tag>
                              <Text strong style={{ fontSize: 15 }}>{item.title}</Text>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                              <Tag icon={<ProjectOutlined />} color="blue">{item.projectName}</Tag>
                              <Text type="secondary" style={{ fontSize: 13 }}>
                                <TeamOutlined style={{ marginRight: 4 }} />
                                创建者: {item.creatorName}
                              </Text>
                              {item.reviewerName && (
                                <Text type="secondary" style={{ fontSize: 13 }}>
                                  审核人: {item.reviewerName}
                                </Text>
                              )}
                              <Text type="secondary" style={{ fontSize: 13 }}>
                                <ClockCircleOutlined style={{ marginRight: 4 }} />
                                {dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}
                              </Text>
                            </div>
                          </div>
                        </div>
                        <Space>
                          <Button
                            type="link"
                            size="small"
                            icon={<EyeOutlined />}
                            onClick={() => setViewReqId(item.id)}
                          >
                            查看
                          </Button>
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            onClick={() => handleApproveReq(item.id)}
                            loading={approveReqMutation.isPending}
                            disabled={!canReview}
                            style={{ background: '#52c41a', borderColor: '#52c41a' }}
                          >
                            通过
                          </Button>
                          <Button
                            danger
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={() => setRejectModal({ visible: true, id: item.id, reviewNote: '' })}
                            disabled={!canReview}
                          >
                            驳回
                          </Button>
                        </Space>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
            {filteredRequirements.length > PAGE_SIZE && (
              <Pagination
                current={reqPage}
                pageSize={PAGE_SIZE}
                total={filteredRequirements.length}
                showSizeChanger={false}
                showTotal={(total) => `共 ${total} 条`}
                onChange={(p) => setReqPage(p)}
                style={{ textAlign: 'center', marginTop: 16 }}
              />
            )}
          </Spin>
        </div>
      ),
    },
    {
      key: 'time_entries',
      label: (
        <Badge count={filteredTimeEntries.length} size="small" offset={[6, -4]}>
          <span><ClockCircleOutlined /> 工时审批</span>
        </Badge>
      ),
      children: (
        <div>
          {projectFilter}
          {/* 批量操作栏 */}
          {selectedTimeIds.size > 0 && (
            <div style={{
              marginBottom: 12,
              padding: '10px 16px',
              background: 'rgba(8, 145, 178, 0.04)',
              borderRadius: 8,
              border: '1px solid rgba(8, 145, 178, 0.12)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <Text>已选择 <Text strong style={{ color: '#0891b2' }}>{selectedTimeIds.size}</Text> 项</Text>
              <Space>
                <Button size="small" onClick={() => setSelectedTimeIds(new Set())}>取消选择</Button>
                <Popconfirm
                  title={`确定批量通过 ${selectedTimeIds.size} 项工时？`}
                  onConfirm={() => handleBatchApprove('time_entry')}
                  okText="确定" cancelText="取消"
                >
                  <Button size="small" type="primary" icon={<CheckOutlined />} loading={batchLoading} style={{ background: '#52c41a', borderColor: '#52c41a' }}>批量通过</Button>
                </Popconfirm>
                <Popconfirm
                  title={`确定批量驳回 ${selectedTimeIds.size} 项工时？`}
                  onConfirm={() => handleBatchReject('time_entry')}
                  okText="确定" cancelText="取消"
                >
                  <Button size="small" danger icon={<CloseOutlined />} loading={batchLoading}>批量驳回</Button>
                </Popconfirm>
              </Space>
            </div>
          )}
          <Spin spinning={isLoading}>
            {filteredTimeEntries.length === 0 ? (
              <EmptyState preset="default" title="暂无待审批工时" description="当前没有需要审批的工时记录" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {filteredTimeEntries.slice((timePage - 1) * PAGE_SIZE, timePage * PAGE_SIZE).map((item) => {
                  const isSelected = selectedTimeIds.has(item.id);
                  return (
                    <Card
                      key={item.id}
                      size="small"
                      style={{
                        borderRadius: 8,
                        border: isSelected ? '2px solid #0891b2' : '1px solid #f0f0f0',
                        boxShadow: isSelected ? '0 2px 8px rgba(8, 145, 178, 0.12)' : '0 1px 2px rgba(0,0,0,0.03)',
                        background: isSelected ? 'rgba(8, 145, 178, 0.02)' : undefined,
                      }}
                      styles={{ body: { padding: '16px 20px' } }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                          <Checkbox
                            checked={isSelected}
                            onChange={(e) => {
                              setSelectedTimeIds((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(item.id);
                                else next.delete(item.id);
                                return next;
                              });
                            }}
                          />
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                              <Tag color="blue" style={{ margin: 0 }}>{item.hours}h</Tag>
                              <Text strong style={{ fontSize: 14 }}>{item.description || '工时记录'}</Text>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                              <Tag icon={<ProjectOutlined />} color="cyan">{item.projectName}</Tag>
                              <Text type="secondary" style={{ fontSize: 13 }}>任务: {item.taskTitle}</Text>
                              <Text type="secondary" style={{ fontSize: 13 }}>
                                <TeamOutlined style={{ marginRight: 4 }} />{item.userName}
                              </Text>
                              <Text type="secondary" style={{ fontSize: 13 }}>
                                <ClockCircleOutlined style={{ marginRight: 4 }} />
                                {dayjs(item.date).format('YYYY-MM-DD')}
                              </Text>
                            </div>
                          </div>
                        </div>
                        <Space>
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            onClick={() => handleApproveTime(item.id)}
                            loading={approveTimeMutation.isPending}
                            style={{ background: '#52c41a', borderColor: '#52c41a' }}
                          >
                            通过
                          </Button>
                          <Button
                            danger
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={() => setTimeRejectModal({ visible: true, id: item.id, reviewNote: '' })}
                            loading={rejectTimeMutation.isPending}
                          >
                            驳回
                          </Button>
                        </Space>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
            {filteredTimeEntries.length > PAGE_SIZE && (
              <Pagination
                current={timePage}
                pageSize={PAGE_SIZE}
                total={filteredTimeEntries.length}
                showSizeChanger={false}
                showTotal={(total) => `共 ${total} 条`}
                onChange={(p) => setTimePage(p)}
                style={{ textAlign: 'center', marginTop: 16 }}
              />
            )}
          </Spin>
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
        <Spin spinning={isLoading}>
          {costEntries.length === 0 ? (
            <EmptyState preset="default" title="暂无待审批花销" description="当前没有需要审批的花销记录" />
          ) : (
            <>
              {costEntries.slice((costPage - 1) * PAGE_SIZE, costPage * PAGE_SIZE).map((item) => (
              <Card key={item.id} size="small" style={{ marginBottom: 12, borderRadius: 8, border: '1px solid #f0f0f0' }} styles={{ body: { padding: '12px 16px' } }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <Tag color="orange" style={{ margin: 0 }}>¥{item.amount.toLocaleString()}</Tag>
                      <Tag color="blue" style={{ margin: 0 }}>{item.categoryName}</Tag>
                      <Text strong style={{ fontSize: 14 }}>{item.description}</Text>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <Tag>{item.projectName}</Tag>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        提交人: {item.userName}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {dayjs(item.date).format('YYYY-MM-DD')}
                      </Text>
                    </div>
                  </div>
                  <Space>
                    <Button
                      type="primary"
                      size="small"
                      icon={<CheckOutlined />}
                      onClick={() => handleApproveCost(item.id, item.projectId)}
                      loading={approveCostMutation.isPending}
                      style={{ background: '#52c41a', borderColor: '#52c41a' }}
                    >
                      通过
                    </Button>
                    <Button
                      danger
                      size="small"
                      icon={<CloseOutlined />}
                      onClick={() => setCostRejectModal({ visible: true, id: item.id, reviewNote: '' })}
                    >
                      驳回
                    </Button>
                  </Space>
                </div>
              </Card>
            ))
              }
              {costEntries.length > PAGE_SIZE && (
                <Pagination
                  current={costPage}
                  pageSize={PAGE_SIZE}
                  total={costEntries.length}
                  showSizeChanger={false}
                  showTotal={(total) => `共 ${total} 条`}
                  onChange={(p) => setCostPage(p)}
                  style={{ textAlign: 'center', marginTop: 16 }}
                />
              )}
            </>
          )}
        </Spin>
      ),
    },
    {
      key: 'schemes',
      label: (
        <Badge count={(data?.schemes || []).length} size="small" offset={[6, -4]}>
          <span><AuditOutlined /> 方案审查</span>
        </Badge>
      ),
      children: (
        <div>
          {projectFilter}
          <Spin spinning={isLoading}>
            {(data?.schemes || []).length === 0 ? (
              <EmptyState
                icon={<AuditOutlined />}
                title="暂无待审查方案"
                description="当有方案提交审查时，会显示在这里"
              />
            ) : (
              <div>
                {(data?.schemes || [])
                  .filter(s => selectedProject === 'all' || s.projectId === selectedProject)
                  .map((s) => (
                    <Card key={s.id} size="small" style={{ marginBottom: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <Space>
                            <Text strong>{s.title}</Text>
                            <Tag color={SCHEME_STATUS_CONFIG[s.status]?.color || 'blue'}>
                              {SCHEME_STATUS_CONFIG[s.status]?.label || s.status}
                            </Tag>
                            <Tag color={PRIORITY_COLORS[s.priority] || '#8c8c8c'}>{s.priority}</Tag>
                          </Space>
                          <div style={{ marginTop: 4 }}>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {s.projectName} · 创建人：{s.creatorName}
                              {s.reviewerName && ` · 审查人：${s.reviewerName}`}
                              · 提交于 {dayjs(s.submittedAt || s.createdAt).format('YYYY-MM-DD HH:mm')}
                            </Text>
                          </div>
                        </div>
                        <Space>
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            style={{ background: '#52c41a', borderColor: '#52c41a' }}
                            onClick={() => setSchemeApproveModal({ visible: true, id: s.id, reviewNote: '' })}
                          >
                            通过
                          </Button>
                          <Button
                            danger
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={() => setSchemeRejectModal({ visible: true, id: s.id, reviewNote: '' })}
                          >
                            驳回
                          </Button>
                        </Space>
                      </div>
                    </Card>
                  ))}
              </div>
            )}
          </Spin>
        </div>
      ),
    },
    {
      key: 'records',
      label: (
        <span><HistoryOutlined /> 审批记录</span>
      ),
      children: (
        <div>
          <Space style={{ marginBottom: 16 }} wrap>
            <FilterOutlined style={{ color: '#8c8c8c' }} />
            <Select
              value={selectedProject}
              onChange={setSelectedProject}
              style={{ width: 200 }}
              placeholder="选择项目"
              options={[
                { value: 'all', label: '全部项目' },
                ...projects.map(p => ({ value: p.id, label: p.name })),
              ]}
            />
            <Select
              value={selectedRecordType}
              onChange={setSelectedRecordType}
              style={{ width: 150 }}
              placeholder="选择类型"
              options={[
                { value: 'all', label: '全部类型' },
                { value: 'requirement', label: '需求审批' },
                { value: 'time_entry', label: '工时审批' },
                { value: 'cost_entry', label: '花销审批' },
                { value: 'scheme', label: '方案审查' },
              ]}
            />
            <Select
              value={selectedRecordResult}
              onChange={setSelectedRecordResult}
              style={{ width: 130 }}
              placeholder="审批结果"
              options={[
                { value: 'all', label: '全部结果' },
                { value: 'approved', label: '已通过' },
                { value: 'rejected', label: '已驳回' },
              ]}
            />
          </Space>
          <Spin spinning={recordsLoading}>
            {filteredRecords.length === 0 ? (
              <EmptyState preset="default" title="暂无审批记录" description="当前没有审批历史记录" />
            ) : (
              <Table
                rowKey="id"
                dataSource={filteredRecords}
                size="small"
                pagination={{ pageSize: 10, showSizeChanger: false, showTotal: (t) => `共 ${t} 条` }}
                style={{ borderRadius: 8, overflow: 'hidden' }}
                columns={[
                  {
                    title: '类型',
                    dataIndex: 'entityType',
                    key: 'entityType',
                    width: 90,
                    render: (t: string) => {
                      const typeMap: Record<string, { label: string; color: string }> = {
                        requirement: { label: '需求', color: 'blue' },
                        time_entry: { label: '工时', color: 'green' },
                        cost_entry: { label: '花销', color: 'orange' },
                        scheme: { label: '方案', color: 'purple' },
                      };
                      const cfg = typeMap[t] || { label: t, color: 'default' };
                      return <Tag color={cfg.color}>{cfg.label}</Tag>;
                    },
                  },
                  {
                    title: '名称',
                    dataIndex: 'entityName',
                    key: 'entityName',
                    ellipsis: true,
                    render: (name: string, record: ApprovalRecordItem) => (
                      <Button
                        type="link"
                        size="small"
                        style={{ padding: 0, height: 'auto' }}
                        onClick={() => setRecordDetailModal({ visible: true, entityType: record.entityType, entityId: record.entityId })}
                      >
                        {name || record.entityId}
                      </Button>
                    ),
                  },
                  {
                    title: '审批结果',
                    dataIndex: 'result',
                    key: 'result',
                    width: 100,
                    render: (r: string) => {
                      const resultMap: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
                        approved: { label: '已通过', color: '#52c41a', icon: <CheckCircleOutlined /> },
                        rejected: { label: '已驳回', color: '#ff4d4f', icon: <CloseCircleOutlined /> },
                        submitted: { label: '已提交', color: '#fa8c16', icon: <ClockCircleOutlined /> },
                        withdrawn: { label: '已撤回', color: '#8c8c8c', icon: <HistoryOutlined /> },
                      };
                      const cfg = resultMap[r] || { label: r, color: 'default', icon: null };
                      return <Tag icon={cfg.icon} color={cfg.color}>{cfg.label}</Tag>;
                    },
                  },
                  {
                    title: '审批人',
                    key: 'approver',
                    width: 100,
                    render: (_: unknown, r: ApprovalRecordItem) => r.approver?.username || '-',
                  },
                  {
                    title: '审批意见',
                    dataIndex: 'reviewNote',
                    key: 'reviewNote',
                    width: 150,
                    ellipsis: true,
                    render: (note: string) => note || '-',
                  },
                  {
                    title: '修改状态',
                    key: 'modified',
                    width: 120,
                    render: (_: unknown, r: ApprovalRecordItem) => {
                      if (!r.modifiedFrom) return <Text type="secondary">-</Text>;
                      return (
                        <Tooltip title={`${r.modifier?.username || ''} 于 ${dayjs(r.modifiedAt).format('YYYY-MM-DD HH:mm')} 修改`}>
                          <Tag color="orange" icon={<SyncOutlined />}>
                            已修改
                          </Tag>
                        </Tooltip>
                      );
                    },
                  },
                  {
                    title: '审批时间',
                    dataIndex: 'createdAt',
                    key: 'createdAt',
                    width: 150,
                    render: (t: string) => dayjs(t).format('YYYY-MM-DD HH:mm'),
                  },
                  {
                    title: '操作',
                    key: 'action',
                    width: 150,
                    render: (_: unknown, r: ApprovalRecordItem) => {
                      const canModify = currentUser?.role === 'admin' || currentUser?.role === 'project_manager';
                      return (
                        <Space>
                          {canModify && (
                            <Tooltip title="修改审批结果">
                              <Button
                                type="link"
                                size="small"
                                icon={<SwapOutlined />}
                                onClick={() => setModifyModal({
                                  visible: true,
                                  record: r,
                                  newResult: r.result === 'approved' ? 'rejected' : 'approved',
                                  modifyNote: '',
                                })}
                              />
                            </Tooltip>
                          )}
                          {(r.result === 'approved' || r.result === 'rejected') && canModify && (
                            <Popconfirm
                              title="确定撤销此审批？"
                              description="撤销后状态将恢复为待审批"
                              onConfirm={() => {
                                setReverseModal({
                                  visible: true,
                                  entityType: r.entityType,
                                  id: r.entityId,
                                  reviewNote: '',
                                });
                              }}
                            >
                              <Button type="text" size="small" icon={<HistoryOutlined />} style={{ color: '#fa8c16' }}>
                                反审
                              </Button>
                            </Popconfirm>
                          )}
                        </Space>
                      );
                    },
                  },
                ]}
              />
            )}
          </Spin>
        </div>
      ),
    },
  ];

  return (
    <div style={{ padding: '0 4px' }}>
      {/* 页面标题和统计 */}
      <div style={{
        marginBottom: 24,
        padding: '20px 24px',
        background: 'linear-gradient(135deg, #9333ea 0%, #9254de 100%)',
        borderRadius: 12,
        color: '#fff',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <AuditOutlined style={{ fontSize: 28 }} />
            <Title level={3} style={{ margin: 0, color: '#fff' }}>审批中心</Title>
          </div>
          <Tooltip title="导出审批记录">
            <Button
              ghost
              icon={<DownloadOutlined />}
              onClick={triggerExport}
              style={{ borderColor: 'rgba(255,255,255,0.5)', color: '#fff' }}
            />
          </Tooltip>
        </div>
        <Row gutter={24}>
          <Col span={6}>
            <Statistic
              title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>待审批总数</span>}
              value={stats.totalPending}
              styles={{ content: { color: '#fff', fontSize: 28 } }}
              prefix={<ClockCircleOutlined />}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>审批记录</span>}
              value={stats.totalRecords}
              styles={{ content: { color: '#fff', fontSize: 28 } }}
              prefix={<HistoryOutlined />}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>已通过</span>}
              value={stats.approvedCount}
              styles={{ content: { color: '#b7eb8f', fontSize: 28 } }}
              prefix={<CheckCircleOutlined />}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title={<span style={{ color: 'rgba(255,255,255,0.85)' }}>已驳回</span>}
              value={stats.rejectedCount}
              styles={{ content: { color: '#ffa39e', fontSize: 28 } }}
              prefix={<CloseCircleOutlined />}
            />
          </Col>
        </Row>
      </div>

      {/* 主要内容 */}
      <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
        <Tabs items={tabItems} />
      </Card>

      {/* 驳回需求 Modal */}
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

      {/* 修改审批结果 Modal */}
      <Modal
        title="修改审批结果"
        open={modifyModal.visible}
        onOk={handleModifyResult}
        onCancel={() => setModifyModal({ visible: false, record: null, newResult: '', modifyNote: '' })}
        okText="确认修改"
        okButtonProps={{ disabled: !modifyModal.modifyNote.trim() || !modifyModal.newResult }}
        confirmLoading={modifyResultMutation.isPending}
        destroyOnHidden
      >
        {modifyModal.record && (
          <div>
            <div style={{ marginBottom: 16 }}>
              <Text type="secondary">审批对象：</Text>
              <Text strong>{modifyModal.record.entityName || modifyModal.record.entityId}</Text>
            </div>
            <div style={{ marginBottom: 16 }}>
              <Text type="secondary">当前结果：</Text>
              <Tag color={modifyModal.record.result === 'approved' ? '#52c41a' : '#ff4d4f'}>
                {modifyModal.record.result === 'approved' ? '已通过' : '已驳回'}
              </Tag>
            </div>
            <div style={{ marginBottom: 16 }}>
              <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>修改为：</Text>
              <Select
                value={modifyModal.newResult}
                onChange={(v) => setModifyModal((p) => ({ ...p, newResult: v }))}
                style={{ width: '100%' }}
                options={[
                  { value: 'approved', label: '已通过' },
                  { value: 'rejected', label: '已驳回' },
                ]}
              />
            </div>
            <div>
              <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>修改原因（必填）：</Text>
              <TextArea
                value={modifyModal.modifyNote}
                onChange={(e) => setModifyModal((p) => ({ ...p, modifyNote: e.target.value }))}
                placeholder="请输入修改审批结果的原因..."
                rows={3}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* 反审 Modal */}
      <Modal
        title="撤销审批"
        open={reverseModal.visible}
        onOk={handleReverse}
        onCancel={() => setReverseModal({ visible: false, entityType: '', id: '', reviewNote: '' })}
        okText="确认撤销"
        okButtonProps={{ style: { background: '#fa8c16', borderColor: '#fa8c16' } }}
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <Alert
            message="撤销后状态将恢复为待审批"
            description="此操作会将已审批的记录恢复为待审批状态，提交者将收到通知。"
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <div>
            <Text style={{ display: 'block', marginBottom: 8 }}>撤销原因（可选）</Text>
            <TextArea
              value={reverseModal.reviewNote}
              onChange={(e) => setReverseModal(prev => ({ ...prev, reviewNote: e.target.value }))}
              placeholder="请输入撤销原因..."
              rows={3}
              maxLength={500}
              showCount
            />
          </div>
        </div>
      </Modal>

      {/* 方案审批通过 Modal */}
      <Modal
        title="通过方案审查"
        open={schemeApproveModal.visible}
        onOk={handleApproveScheme}
        onCancel={() => setSchemeApproveModal({ visible: false, id: '', reviewNote: '' })}
        confirmLoading={approveSchemeMutation.isPending}
        okText="确认通过"
        okButtonProps={{ style: { background: '#52c41a', borderColor: '#52c41a' } }}
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <Alert
            message="确认通过此方案的审查？"
            type="success"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <div>
            <Text style={{ display: 'block', marginBottom: 8 }}>审批意见（可选）</Text>
            <TextArea
              value={schemeApproveModal.reviewNote}
              onChange={(e) => setSchemeApproveModal(prev => ({ ...prev, reviewNote: e.target.value }))}
              placeholder="请输入审批意见..."
              rows={3}
              maxLength={500}
              showCount
            />
          </div>
        </div>
      </Modal>

      {/* 方案驳回 Modal */}
      <Modal
        title="驳回方案"
        open={schemeRejectModal.visible}
        onOk={handleRejectScheme}
        onCancel={() => setSchemeRejectModal({ visible: false, id: '', reviewNote: '' })}
        confirmLoading={rejectSchemeMutation.isPending}
        okText="确认驳回"
        okButtonProps={{ danger: true }}
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <Alert
            message="驳回后方案将退回修改"
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <div>
            <Text style={{ display: 'block', marginBottom: 8 }}>驳回原因 <Text type="danger">*</Text></Text>
            <TextArea
              value={schemeRejectModal.reviewNote}
              onChange={(e) => setSchemeRejectModal(prev => ({ ...prev, reviewNote: e.target.value }))}
              placeholder="请输入驳回原因..."
              rows={3}
              maxLength={500}
              showCount
            />
          </div>
        </div>
      </Modal>

      {/* 实体审批记录详情 Modal */}
      <Modal
        title="审批记录详情"
        open={recordDetailModal.visible}
        onCancel={() => setRecordDetailModal({ visible: false, entityType: '', entityId: '' })}
        footer={null}
        width={560}
        destroyOnHidden
      >
        <Spin spinning={entityRecordsLoading}>
          {entityRecords && entityRecords.length > 0 ? (
            <Timeline
              items={entityRecords.map((r) => ({
                color: r.result === 'approved' ? 'green' : 'red',
                content: (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <Tag
                        icon={r.result === 'approved' ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                        color={r.result === 'approved' ? '#52c41a' : '#ff4d4f'}
                      >
                        {r.result === 'approved' ? '已通过' : '已驳回'}
                      </Tag>
                      <Text type="secondary">{r.approver?.username}</Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {dayjs(r.createdAt).format('YYYY-MM-DD HH:mm')}
                      </Text>
                    </div>
                    {r.reviewNote && (
                      <Paragraph style={{ marginBottom: 4, color: '#666', fontSize: 13 }}>
                        审批意见：{r.reviewNote}
                      </Paragraph>
                    )}
                    {r.modifiedFrom && (
                      <div style={{ marginTop: 4, padding: '8px 12px', background: 'var(--color-bg-orange)', borderRadius: 6, borderLeft: '3px solid #fa8c16' }}>
                        <Text type="warning" style={{ fontSize: 12 }}>
                          <SyncOutlined style={{ marginRight: 4 }} />
                          由 {r.modifiedFrom === 'approved' ? '已通过' : '已驳回'} 修改为 {r.result === 'approved' ? '已通过' : '已驳回'}
                        </Text>
                        <br />
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          修改人：{r.modifier?.username} · {dayjs(r.modifiedAt).format('YYYY-MM-DD HH:mm')}
                        </Text>
                        {r.modifyNote && (
                          <Paragraph style={{ marginBottom: 0, fontSize: 12, color: '#666', marginTop: 4 }}>
                            修改原因：{r.modifyNote}
                          </Paragraph>
                        )}
                      </div>
                    )}
                  </div>
                ),
              }))}
            />
          ) : (
            <EmptyState preset="default" title="暂无审批记录" description="当前没有审批历史记录" />
          )}
        </Spin>
      </Modal>

      {/* 需求详情 Drawer */}
      <Modal
        title="需求详情"
        open={!!viewReqId}
        onCancel={() => setViewReqId(null)}
        footer={null}
        width={700}
        destroyOnHidden
      >
        {detailLoading ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : requirementDetail ? (
          <div>
            <Title level={4} style={{ marginBottom: 16 }}>
              {requirementDetail.title}
            </Title>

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
            <Card size="small" style={{ marginBottom: 20, borderRadius: 8 }} className="bg-subtle">
              <Row gutter={[16, 12]}>
                <Col span={12}>
                  <Text type="secondary">创建人</Text>
                  <br />
                  <Text strong>{requirementDetail.creator?.username || '未知'}</Text>
                </Col>
                <Col span={12}>
                  <Text type="secondary">审核人</Text>
                  <br />
                  <Text strong>{requirementDetail.reviewer?.username || '未指定'}</Text>
                </Col>
                <Col span={12}>
                  <Text type="secondary">创建日期</Text>
                  <br />
                  <Text strong>{dayjs(requirementDetail.createdAt).format('YYYY-MM-DD HH:mm')}</Text>
                </Col>
                <Col span={12}>
                  <Text type="secondary">所属项目</Text>
                  <br />
                  <Text strong>{requirementDetail.project?.name || '未知'}</Text>
                </Col>
              </Row>
            </Card>

            {/* 审核意见 */}
            {requirementDetail.reviewNote && (
              <Card
                size="small"
                style={{
                  marginBottom: 20,
                  borderRadius: 8,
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
              style={{ marginBottom: 20, borderRadius: 8 }}
            >
              <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap', minHeight: 40 }}>
                {requirementDetail.description || '暂无描述'}
              </Paragraph>
            </Card>

            {/* 关联任务 */}
            <Card
              size="small"
              title={<Text strong>关联任务 ({requirementDetail.tasks?.length ?? 0})</Text>}
              style={{ borderRadius: 8 }}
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
                <EmptyState preset="task" title="暂无关联任务" description="当前需求没有关联的任务" />
              )}
            </Card>
          </div>
        ) : (
          <EmptyState preset="search" title="未找到需求" description="未找到对应的需求信息" />
        )}
      </Modal>

      {/* 导出弹窗 */}
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)(
          (filteredRecords || []).map((r) => ({
            id: r.id,
            entityType: r.entityType,
            entityName: r.entityName,
            result: r.result,
            approverName: r.approver?.username || '-',
            reviewNote: r.reviewNote || '-',
            createdAt: r.createdAt,
          })) as unknown as Record<string, unknown>[],
          [],
        )}
        totalCount={filteredRecords?.length || 0}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default ApprovalCenterPage;
