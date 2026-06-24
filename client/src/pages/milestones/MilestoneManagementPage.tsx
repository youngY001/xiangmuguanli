import { useState, useMemo, useCallback, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Button, Select, Space, Typography, Empty, Spin,
} from 'antd';
import {
  PlusOutlined, FlagOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';
import MilestoneTable from '@/components/milestones/MilestoneTable';
import MilestoneFormModal from '@/components/milestones/MilestoneFormModal';
import MilestoneStatsCards from '@/components/milestones/MilestoneStatsCards';
import type { MilestoneRecord } from '@/components/milestones/MilestoneTable';
import type { MilestoneFormValues } from '@/components/milestones/MilestoneFormModal';

const { Title, Text } = Typography;

interface ProjectSimple {
  id: string;
  name: string;
}

const MilestoneManagementPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProjectId = searchParams.get('projectId') || '';
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<MilestoneRecord | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  // 获取项目列表
  const { data: projects, isLoading: projectsLoading } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectSimple[]>>('/api/projects', { params: { pageSize: 100 } });
      return (res.data.data || []) as ProjectSimple[];
    },
  });

  // 获取里程碑列表
  const { data: milestones, isLoading: milestonesLoading } = useQuery({
    queryKey: ['milestones', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<MilestoneRecord[]>>(
        `/api/projects/${selectedProjectId}/milestones`,
      );
      return (res.data.data || []) as MilestoneRecord[];
    },
    enabled: !!selectedProjectId,
  });

  // 创建里程碑
  const createMutation = useMutation({
    mutationFn: async (values: { name: string; description?: string; dueDate: string }) => {
      const res = await api.post<ApiResponse<MilestoneRecord>>(
        `/api/projects/${selectedProjectId}/milestones`,
        values,
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('里程碑创建成功');
      setModalOpen(false);
      setServerError(null);
      queryClient.invalidateQueries({ queryKey: ['milestones', selectedProjectId] });
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(err) || '创建里程碑失败';
      setServerError(msg);
    },
  });

  // 更新里程碑
  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      ...values
    }: {
      id: string;
      name?: string;
      description?: string;
      dueDate?: string;
      status?: string;
      progress?: number;
    }) => {
      const res = await api.put<ApiResponse<MilestoneRecord>>(`/api/milestones/${id}`, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('里程碑更新成功');
      setModalOpen(false);
      setEditingMilestone(null);
      setServerError(null);
      queryClient.invalidateQueries({ queryKey: ['milestones', selectedProjectId] });
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(err) || '更新里程碑失败';
      setServerError(msg);
    },
  });

  // 删除里程碑（含撤销）
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/milestones/${id}`);
    },
    onSuccess: (_data, id) => {
      toast.success('里程碑已删除', {
        action: {
          label: '撤销',
          onClick: () => {
            api
              .put(`/api/milestones/${id}/restore`)
              .then(() => {
                toast.success('已撤销删除');
                queryClient.invalidateQueries({ queryKey: ['milestones', selectedProjectId] });
              })
              .catch(() => toast.error('撤销失败'));
          },
        },
        duration: 5000,
      });
      queryClient.invalidateQueries({ queryKey: ['milestones', selectedProjectId] });
    },
    onError: () => toast.error('删除里程碑失败'),
  });

  // 批量删除
  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await api.post('/milestones/batch-delete', { ids });
    },
    onSuccess: () => {
      toast.success('批量删除成功');
      queryClient.invalidateQueries({ queryKey: ['milestones', selectedProjectId] });
    },
    onError: () => toast.error('批量删除失败'),
  });

  // 批量状态变更
  const batchStatusMutation = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: string }) => {
      await api.post('/milestones/batch-status', { ids, status });
    },
    onSuccess: () => {
      toast.success('批量状态更新成功');
      queryClient.invalidateQueries({ queryKey: ['milestones', selectedProjectId] });
    },
    onError: () => toast.error('批量状态更新失败'),
  });

  // 单个状态快速变更
  const quickStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await api.put(`/api/milestones/${id}`, { status });
    },
    onSuccess: () => {
      toast.success('状态已更新');
      queryClient.invalidateQueries({ queryKey: ['milestones', selectedProjectId] });
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(err) || '状态更新失败';
      toast.error(msg);
    },
  });

  // 处理创建
  const handleCreate = useCallback(() => {
    setEditingMilestone(null);
    setServerError(null);
    setModalOpen(true);
  }, []);

  // 处理编辑
  const handleEdit = useCallback((milestone: MilestoneRecord) => {
    setEditingMilestone(milestone);
    setServerError(null);
    setModalOpen(true);
  }, []);

  // 处理表单提交
  const handleSubmit = useCallback(
    (values: MilestoneFormValues) => {
      const payload = {
        name: values.name,
        description: values.description || undefined,
        dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') : null,
        status: values.status,
        progress: values.progress,
        priority: values.priority || 'medium',
        tags: values.tags || [],
      };
      if (editingMilestone) {
        updateMutation.mutate({ id: editingMilestone.id, ...payload });
      } else {
        createMutation.mutate(payload);
      }
    },
    [editingMilestone, createMutation, updateMutation],
  );

  // 处理删除
  const handleDelete = useCallback(
    (id: string) => {
      deleteMutation.mutate(id);
    },
    [deleteMutation],
  );

  // 处理快速状态切换
  const handleQuickStatusChange = useCallback(
    (id: string, status: string) => {
      quickStatusMutation.mutate({ id, status });
    },
    [quickStatusMutation],
  );

  // 处理弹窗取消
  const handleCancelModal = useCallback(() => {
    setModalOpen(false);
    setEditingMilestone(null);
    setServerError(null);
  }, []);

  // 统计数据
  const stats = useMemo(() => {
    const data = milestones || [];
    return {
      total: data.length,
      completed: data.filter((m) => m.status === 'completed').length,
      inProgress: data.filter((m) => m.status === 'in_progress').length,
      pending: data.filter((m) => m.status === 'pending').length,
      overdue: data.filter((m) => m.isOverdue).length,
      overallProgress:
        data.length > 0
          ? Math.round(
              (data.filter((m) => m.status === 'completed').length / data.length) * 100,
            )
          : 0,
      highPriority: data.filter((m) => m.priority === 'high').length,
      mediumPriority: data.filter((m) => m.priority === 'medium').length,
      lowPriority: data.filter((m) => m.priority === 'low').length,
    };
  }, [milestones]);

  // 未选择项目
  if (!selectedProjectId) {
    return (
      <div className="page-fade-in">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <FlagOutlined style={{ fontSize: 24, color: '#0891b2' }} />
          <Title level={3} style={{ margin: 0 }}>
            里程碑管理
          </Title>
        </div>
        <Card style={{ borderRadius: 8, textAlign: 'center', padding: '60px 0' }}>
          <Empty description="请先选择一个项目以查看里程碑">
            <Spin spinning={projectsLoading}>
              <Select
                showSearch
                placeholder="搜索并选择项目"
                style={{ width: 320, marginTop: 16 }}
                filterOption={(input, option) =>
                  (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                }
                options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
                onChange={(value) => setSearchParams({ projectId: value })}
                size="large"
              />
            </Spin>
          </Empty>
        </Card>
      </div>
    );
  }

  const currentProject = projects?.find((p) => p.id === selectedProjectId);

  return (
    <div className="page-fade-in">
      {/* 头部 */}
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
        <Space size={12}>
          <FlagOutlined style={{ fontSize: 24, color: '#0891b2' }} />
          <div>
            <Title level={3} style={{ margin: 0 }}>
              里程碑管理
            </Title>
            {currentProject && (
              <Text type="secondary" style={{ fontSize: 13 }}>
                当前项目: {currentProject.name}
              </Text>
            )}
          </div>
        </Space>

        <Space>
          <Select
            value={selectedProjectId}
            showSearch
            style={{ width: 200 }}
            placeholder="切换项目"
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
            onChange={(value) => setSearchParams({ projectId: value })}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            创建里程碑
          </Button>
        </Space>
      </div>

      {/* 统计卡片 */}
      <MilestoneStatsCards stats={stats} loading={milestonesLoading && !(milestones?.length)} />

      {/* 里程碑表格 + 时间线 */}
      <Card style={{ borderRadius: 8 }}>
        <MilestoneTable
          milestones={milestones || []}
          loading={milestonesLoading}
          compact={false}
          onCreate={handleCreate}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onStatusChange={handleQuickStatusChange}
          onBatchDelete={(ids) => batchDeleteMutation.mutate(ids)}
          onBatchStatus={(ids, status) => batchStatusMutation.mutate({ ids, status })}
        />
      </Card>

      {/* 创建/编辑弹窗 */}
      <MilestoneFormModal
        open={modalOpen}
        editingMilestone={
          editingMilestone
            ? {
                id: editingMilestone.id,
                name: editingMilestone.name,
                description: editingMilestone.description,
                dueDate: editingMilestone.dueDate,
                status: editingMilestone.status,
                progress: editingMilestone.progress,
                priority: editingMilestone.priority,
                tags: editingMilestone.tags,
              }
            : null
        }
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        serverError={serverError}
        onOk={handleSubmit}
        onCancel={handleCancelModal}
      />
    </div>
  );
};

export default MilestoneManagementPage;