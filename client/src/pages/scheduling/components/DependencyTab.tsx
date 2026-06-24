import { type FC, useState, useCallback } from 'react';
import { Select, Button, Space, Tag, Typography, Tooltip, Empty, Popconfirm, Modal, Spin } from 'antd';
import {
  PlusOutlined, DeleteOutlined,
  WarningOutlined, CheckCircleOutlined, BranchesOutlined,
  ExclamationCircleOutlined, RightOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { Task } from '../types';

const { Text } = Typography;

interface DependencyInfo {
  id: string;
  type: string;
  targetTask: { id: string; title: string; status: string; priority: string };
}

interface DependentInfo {
  id: string;
  type: string;
  sourceTask: { id: string; title: string; status: string; priority: string };
}

interface DependencyTabProps {
  editingTask: Task;
  allTasks: Task[];
}

const DEP_TYPE_LABELS: Record<string, string> = {
  FS: '完成-开始',
  FF: '完成-完成',
  SS: '开始-开始',
  SF: '开始-完成',
};

const DEP_TYPE_COLORS: Record<string, string> = {
  FS: 'blue',
  FF: 'green',
  SS: 'orange',
  SF: 'purple',
};

const DEP_TYPE_DESCRIPTIONS: Record<string, string> = {
  FS: '前置任务完成后，后置任务才能开始',
  FF: '前置任务完成后，后置任务才能完成',
  SS: '前置任务开始后，后置任务才能开始',
  SF: '前置任务开始后，后置任务才能完成',
};

const COMPLETED_STATUSES = ['done', '已完成'];

const DependencyTab: FC<DependencyTabProps> = ({ editingTask, allTasks }) => {
  const queryClient = useQueryClient();
  const [addingDep, setAddingDep] = useState<string | null>(null);
  const [addingDepType, setAddingDepType] = useState<string>('FS');
  const [impactModalOpen, setImpactModalOpen] = useState(false);

  const dependencies: DependencyInfo[] = editingTask.dependencies || [];
  const dependents: DependentInfo[] = editingTask.dependents || [];

  // 添加依赖
  const addMutation = useMutation({
    mutationFn: async ({ targetTaskId, type }: { targetTaskId: string; type: string }) => {
      const res = await api.post(`/api/tasks/${editingTask.id}/dependencies`, { targetTaskId, type });
      return res.data;
    },
    onSuccess: (_data) => {
      toast.success('依赖已添加');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['gantt-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['task-detail'] });
      setAddingDep(null);
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message || '添加依赖失败';
      toast.error(msg);
    },
  });

  // 移除依赖
  const removeMutation = useMutation({
    mutationFn: async (depId: string) => {
      await api.delete(`/api/tasks/${editingTask.id}/dependencies/${depId}`);
    },
    onSuccess: () => {
      toast.success('依赖已移除');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['gantt-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['task-detail'] });
    },
    onError: () => toast.error('移除依赖失败'),
  });

  // 依赖影响分析
  const { data: impactData, isLoading: impactLoading, refetch: fetchImpact } = useQuery({
    queryKey: ['dependency-impact', editingTask.id],
    queryFn: async () => {
      const res = await api.get(`/api/tasks/${editingTask.id}/dependency-impact`);
      return res.data?.data;
    },
    enabled: false,
  });

  const handleImpactAnalysis = useCallback(() => {
    setImpactModalOpen(true);
    fetchImpact();
  }, [fetchImpact]);

  const availableTasks = allTasks.filter(
    (t) =>
      t.id !== editingTask.id &&
      !dependencies.some((d) => d.targetTask.id === t.id),
  );

  const handleAdd = useCallback(() => {
    if (addingDep) {
      addMutation.mutate({ targetTaskId: addingDep, type: addingDepType });
    }
  }, [addingDep, addingDepType, addMutation]);

  // 判断前置任务是否已完成
  const isDepCompleted = (status: string) => COMPLETED_STATUSES.includes(status);

  // 未完成的前置依赖数量
  const unfinishedCount = dependencies.filter((d) => !isDepCompleted(d.targetTask.status)).length;

  return (
    <div style={{ marginTop: 16 }}>
      {/* 前置依赖区域 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Space size={6}>
          <Text strong>前置任务</Text>
          {unfinishedCount > 0 && (
            <Tooltip title={`${unfinishedCount} 个前置任务尚未完成`}>
              <Tag color="warning" style={{ fontSize: 11, margin: 0 }}>
                <WarningOutlined /> {unfinishedCount} 未完成
              </Tag>
            </Tooltip>
          )}
        </Space>
        <Tooltip title="影响分析">
          <Button
            type="text"
            size="small"
            icon={<BranchesOutlined />}
            onClick={handleImpactAnalysis}
            style={{ color: 'var(--color-primary)' }}
          />
        </Tooltip>
      </div>

      {dependencies.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="暂无前置依赖"
          style={{ margin: '12px 0' }}
        />
      ) : (
        <div>
          {dependencies.map((dep: DependencyInfo) => {
            const completed = isDepCompleted(dep.targetTask.status);
            return (
              <div
                key={dep.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 10px',
                  marginBottom: 4,
                  borderRadius: 6,
                  background: completed ? 'var(--color-bg-layout, #fafafa)' : 'var(--color-warning-bg, #fffbe6)',
                  border: `1px solid ${completed ? 'transparent' : 'var(--color-warning-border, #ffe58f)'}`,
                  transition: 'all 0.15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                  {completed ? (
                    <CheckCircleOutlined style={{ color: 'var(--color-success, #52c41a)', fontSize: 14, flexShrink: 0 }} />
                  ) : (
                    <Tooltip title="前置任务尚未完成，可能影响此任务进度">
                      <ExclamationCircleOutlined style={{ color: 'var(--color-warning, #faad14)', fontSize: 14, flexShrink: 0 }} />
                    </Tooltip>
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {dep.targetTask.title}
                  </span>
                  <Tooltip title={DEP_TYPE_DESCRIPTIONS[dep.type] || dep.type}>
                    <Tag color={DEP_TYPE_COLORS[dep.type] || 'default'} style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0, flexShrink: 0 }}>
                      {dep.type}
                    </Tag>
                  </Tooltip>
                  <Tag
                    color={completed ? 'success' : 'processing'}
                    style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0, flexShrink: 0 }}
                  >
                    {completed ? '已完成' : dep.targetTask.status}
                  </Tag>
                </div>
                <Popconfirm
                  title="确认移除此依赖？"
                  onConfirm={() => removeMutation.mutate(dep.id)}
                >
                  <Button
                    type="text"
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    loading={removeMutation.isPending}
                    style={{ flexShrink: 0 }}
                  />
                </Popconfirm>
              </div>
            );
          })}
        </div>
      )}

      {/* 添加新依赖 */}
      <div style={{ marginTop: 16, padding: 12, borderRadius: 6, background: 'var(--color-bg-layout, #fafafa)' }}>
        <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
          添加前置依赖任务
        </Text>
        <Space wrap size={8}>
          <Select
            placeholder="搜索并选择前置任务"
            style={{ width: 220 }}
            value={addingDep}
            onChange={setAddingDep}
            showSearch
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            options={availableTasks.map((t) => ({
              label: t.title,
              value: t.id,
            }))}
            notFoundContent={availableTasks.length === 0 ? '已无可用任务' : '无匹配任务'}
          />
          <Select
            style={{ width: 140 }}
            value={addingDepType}
            onChange={setAddingDepType}
            options={Object.entries(DEP_TYPE_LABELS).map(([k, v]) => ({
              label: `${k} (${v})`,
              value: k,
            }))}
          />
          <Button
            type="primary"
            size="small"
            icon={<PlusOutlined />}
            disabled={!addingDep}
            loading={addMutation.isPending}
            onClick={handleAdd}
          >
            添加
          </Button>
        </Space>
      </div>

      {/* 后置任务区域 */}
      {dependents.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            后置任务
          </Text>
          <div>
            {dependents.map((item: DependentInfo) => {
              const completed = isDepCompleted(item.sourceTask.status);
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    marginBottom: 4,
                    borderRadius: 6,
                    background: 'var(--color-bg-layout, #fafafa)',
                  }}
                >
                  <RightOutlined style={{ color: 'var(--color-success, #52c41a)', fontSize: 10, flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.sourceTask?.title || '未知任务'}
                  </span>
                  <Tooltip title={DEP_TYPE_DESCRIPTIONS[item.type] || item.type}>
                    <Tag color={DEP_TYPE_COLORS[item.type] || 'default'} style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0, flexShrink: 0 }}>
                      {item.type}
                    </Tag>
                  </Tooltip>
                  <Tag
                    color={completed ? 'success' : 'processing'}
                    style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0, flexShrink: 0 }}
                  >
                    {completed ? '已完成' : item.sourceTask.status}
                  </Tag>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 影响分析弹窗 */}
      <Modal
        title={
          <Space>
            <BranchesOutlined />
            <span>依赖影响分析</span>
          </Space>
        }
        open={impactModalOpen}
        onCancel={() => setImpactModalOpen(false)}
        footer={null}
        width={600}
      >
        {impactLoading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <Spin />
          </div>
        ) : impactData ? (
          <div>
            {/* 概览 */}
            <div style={{
              padding: 16,
              borderRadius: 8,
              background: 'var(--color-bg-layout, #fafafa)',
              marginBottom: 16,
            }}>
              <Text strong style={{ fontSize: 14 }}>
                变更「{impactData.task?.title}」将影响
                <Text strong style={{ color: 'var(--color-error, #ff4d4f)', fontSize: 18, margin: '0 4px' }}>
                  {impactData.totalImpactedTasks}
                </Text>
                个下游任务
              </Text>
            </div>

            {/* 直接下游 */}
            {impactData.directDownstream?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <Text strong style={{ display: 'block', marginBottom: 8 }}>
                  直接下游任务 ({impactData.directDownstream.length})
                </Text>
                {impactData.directDownstream.map((task: any) => (
                  <div
                    key={task.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 10px',
                      marginBottom: 4,
                      borderRadius: 4,
                      background: 'var(--color-bg-layout, #fafafa)',
                    }}
                  >
                    <Tag color={DEP_TYPE_COLORS[task.dependencyType] || 'default'} style={{ fontSize: 10, margin: 0 }}>
                      {task.dependencyType}
                    </Tag>
                    <span style={{ flex: 1 }}>{task.title}</span>
                    <Tag color={task.status === 'done' ? 'success' : 'processing'} style={{ fontSize: 10, margin: 0 }}>
                      {task.status}
                    </Tag>
                  </div>
                ))}
              </div>
            )}

            {/* 间接下游 */}
            {impactData.indirectDownstream?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <Text strong style={{ display: 'block', marginBottom: 8 }}>
                  间接下游任务 ({impactData.indirectDownstream.length})
                </Text>
                {impactData.indirectDownstream.map((task: any) => (
                  <div
                    key={task.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 10px',
                      marginBottom: 4,
                      borderRadius: 4,
                      background: 'var(--color-bg-layout, #fafafa)',
                      paddingLeft: 10 + (task.level - 1) * 16,
                    }}
                  >
                    <Tag color={DEP_TYPE_COLORS[task.dependencyType] || 'default'} style={{ fontSize: 10, margin: 0 }}>
                      {task.dependencyType}
                    </Tag>
                    <span style={{ flex: 1 }}>{task.title}</span>
                    <Tag color={task.status === 'done' ? 'success' : 'processing'} style={{ fontSize: 10, margin: 0 }}>
                      {task.status}
                    </Tag>
                    <Text type="secondary" style={{ fontSize: 10 }}>L{task.level}</Text>
                  </div>
                ))}
              </div>
            )}

            {/* 受影响的Sprint */}
            {impactData.affectedSprints?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <Text strong style={{ display: 'block', marginBottom: 8 }}>
                  受影响的冲刺
                </Text>
                <Space wrap>
                  {impactData.affectedSprints.map((sprint: any) => (
                    <Tag key={sprint.id} color="blue">{sprint.name}</Tag>
                  ))}
                </Space>
              </div>
            )}

            {/* 受影响的里程碑 */}
            {impactData.affectedMilestones?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <Text strong style={{ display: 'block', marginBottom: 8 }}>
                  受影响的里程碑
                </Text>
                <Space wrap>
                  {impactData.affectedMilestones.map((milestone: any) => (
                    <Tag key={milestone.id} color="orange">{milestone.name}</Tag>
                  ))}
                </Space>
              </div>
            )}

            {impactData.totalImpactedTasks === 0 && (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="此任务没有下游依赖，变更不会影响其他任务"
              />
            )}
          </div>
        ) : (
          <Empty description="无法获取影响分析数据" />
        )}
      </Modal>
    </div>
  );
};

export default DependencyTab;
