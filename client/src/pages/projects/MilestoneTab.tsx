import { useState, useMemo, useCallback, type FC, memo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';
import useKeyboardShortcuts from '@/hooks/useKeyboardShortcuts';
import MilestoneTable from '@/components/milestones/MilestoneTable';
import MilestoneFormModal from '@/components/milestones/MilestoneFormModal';
import MilestoneStatsCards from '@/components/milestones/MilestoneStatsCards';
import type { MilestoneRecord } from '@/components/milestones/MilestoneTable';
import type { MilestoneFormValues } from '@/components/milestones/MilestoneFormModal';

interface Props {
  projectId: string;
}

const MilestoneTab: FC<Props> = ({ projectId }) => {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<MilestoneRecord | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  // 获取里程碑列表
  const { data: milestones, isLoading } = useQuery({
    queryKey: ['milestones', projectId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<MilestoneRecord[]>>(
        `/api/projects/${projectId}/milestones`,
      );
      return (res.data.data || []) as MilestoneRecord[];
    },
    enabled: !!projectId,
    staleTime: 60000,
    gcTime: 300000,
  });

  // 键盘快捷键
  useKeyboardShortcuts({
    onCloseModal: useCallback(() => {
      if (modalOpen) { setModalOpen(false); setEditingMilestone(null); setServerError(null); }
    }, [modalOpen]),
    onRefresh: useCallback(() => queryClient.invalidateQueries({ queryKey: ['milestones', projectId] }), [queryClient, projectId]),
  });

  const createMutation = useMutation({
    mutationFn: async (values: {
      name: string;
      description?: string;
      dueDate: string;
    }) => {
      const res = await api.post<ApiResponse<MilestoneRecord>>(
        `/api/projects/${projectId}/milestones`,
        values,
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('里程碑创建成功');
      setModalOpen(false);
      setServerError(null);
      queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(err) || '创建里程碑失败';
      setServerError(msg);
    },
  });

  // 更新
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
      const res = await api.put<ApiResponse<MilestoneRecord>>(
        `/api/milestones/${id}`,
        values,
      );
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('里程碑更新成功');
      setModalOpen(false);
      setEditingMilestone(null);
      setServerError(null);
      queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(err) || '更新里程碑失败';
      setServerError(msg);
    },
  });

  // 删除（含撤销）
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
                queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
              })
              .catch(() => toast.error('撤销失败'));
          },
        },
        duration: 5000,
      });
      queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
    },
    onError: () => toast.error('删除里程碑失败'),
  });

  // 批量删除
  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await api.post('/api/milestones/batch-delete', { ids });
    },
    onSuccess: () => {
      toast.success('批量删除成功');
      queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
    },
    onError: () => toast.error('批量删除失败'),
  });

  // 批量状态
  const batchStatusMutation = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: string }) => {
      await api.post('/api/milestones/batch-status', { ids, status });
    },
    onSuccess: () => {
      toast.success('批量状态更新成功');
      queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
    },
    onError: () => toast.error('批量状态更新失败'),
  });

  // 快速状态
  const quickStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await api.put(`/api/milestones/${id}`, { status });
    },
    onSuccess: () => {
      toast.success('状态已更新');
      queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
    },
    onError: (err: unknown) => {
      const msg = getErrorMessage(err) || '状态更新失败';
      toast.error(msg);
    },
  });

  const handleCreate = useCallback(() => {
    setEditingMilestone(null);
    setServerError(null);
    setModalOpen(true);
  }, []);

  const handleEdit = useCallback((milestone: MilestoneRecord) => {
    setEditingMilestone(milestone);
    setServerError(null);
    setModalOpen(true);
  }, []);

  const handleSubmit = useCallback(
    (values: MilestoneFormValues) => {
      const payload = {
        name: values.name,
        description: values.description || undefined,
        dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') : null,
        status: values.status,
        progress: values.progress,
      };
      if (editingMilestone) {
        updateMutation.mutate({ id: editingMilestone.id, ...payload });
      } else {
        createMutation.mutate(payload);
      }
    },
    [editingMilestone, createMutation, updateMutation],
  );

  const handleDelete = useCallback(
    (id: string) => {
      deleteMutation.mutate(id);
    },
    [deleteMutation],
  );

  const handleQuickStatusChange = useCallback(
    (id: string, status: string) => {
      quickStatusMutation.mutate({ id, status });
    },
    [quickStatusMutation],
  );

  const handleCancelModal = useCallback(() => {
    setModalOpen(false);
    setEditingMilestone(null);
    setServerError(null);
  }, []);

  // 统计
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
    };
  }, [milestones]);

  return (
    <div role="region" aria-label="里程碑管理">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 12,
        }}
      >
        <div style={{ flex: 1 }}>
          <MilestoneStatsCards stats={stats} compact loading={isLoading && !milestones?.length} />
        </div>
        <Button
          type="primary"
          size="small"
          icon={<PlusOutlined />}
          onClick={handleCreate}
          style={{ flexShrink: 0, marginTop: 4 }}
        >
          创建里程碑
        </Button>
      </div>

      <MilestoneTable
        milestones={milestones || []}
        loading={isLoading}
        compact
        onCreate={handleCreate}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onStatusChange={handleQuickStatusChange}
        onBatchDelete={(ids) => batchDeleteMutation.mutate(ids)}
        onBatchStatus={(ids, status) => batchStatusMutation.mutate({ ids, status })}
      />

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

export default memo(MilestoneTab);