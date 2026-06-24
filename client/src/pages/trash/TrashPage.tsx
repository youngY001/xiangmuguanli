import { useState, type FC } from 'react';
import {
  Table,
  Tag,
  Button,
  Space,
  Select,
  Card,
  Empty,
} from 'antd';
import { toast } from 'sonner';
import {
  DeleteOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { trashService, type TrashItem } from '@/services/trash';
import { extractDataWithDefault, extractPagination } from '@/utils/apiHelpers';
import dayjs from 'dayjs';
import SystemPageLayout from '@/components/ui/SystemPageLayout';
import ConfirmDeleteModal from '@/components/feedback/ConfirmDeleteModal';
import { useUndo } from '@/hooks/useUndo';

// 实体类型中文映射
const entityTypeLabels: Record<string, { label: string; color: string }> = {
  project: { label: '项目', color: 'blue' },
  task: { label: '任务', color: 'green' },
  requirement: { label: '需求', color: 'orange' },
  milestone: { label: '里程碑', color: 'purple' },
  report: { label: '报告', color: 'cyan' },
  template: { label: '模板', color: 'magenta' },
};

const TrashPage: FC = () => {
  const queryClient = useQueryClient();
  const [typeFilter, setTypeFilter] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<TrashItem | null>(null);
  const { withUndo } = useUndo();

  const { data, isLoading } = useQuery({
    queryKey: ['trash', typeFilter, page, pageSize],
    queryFn: () => trashService.list({ type: typeFilter, page, pageSize }),
  });

  const trashList: TrashItem[] = extractDataWithDefault(data, [] as TrashItem[]);
  const pagination = data ? extractPagination(data) : { total: 0, page: 1, pageSize: 20 };

  // 恢复 mutation
  const restoreMutation = useMutation({
    mutationFn: ({ entityType, id }: { entityType: string; id: string }) =>
      trashService.restore(entityType, id),
    onSuccess: () => {
      toast.success('恢复成功');
      queryClient.invalidateQueries({ queryKey: ['trash'] });
    },
    onError: () => {
      toast.error('恢复失败');
    },
  });

  // 永久删除 mutation
  const permanentDeleteMutation = useMutation({
    mutationFn: ({ entityType, id }: { entityType: string; id: string }) =>
      trashService.permanentDelete(entityType, id),
    onSuccess: (_, variables) => {
      const item = deletingItem;
      const label = item ? (entityTypeLabels[item.entityType]?.label || item.entityType) : '';
      withUndo({
        description: `已永久删除${label}「${item?.title || ''}」`,
        restoreFn: () => trashService.restore(variables.entityType, variables.id),
      });
      setDeleteModalOpen(false);
      setDeletingItem(null);
      queryClient.invalidateQueries({ queryKey: ['trash'] });
    },
    onError: () => {
      toast.error('永久删除失败');
    },
  });

  const typeOptions = Object.entries(entityTypeLabels).map(([value, { label }]) => ({
    value,
    label,
  }));

  const columns = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (text: string) => (
        <span style={{ fontWeight: 500 }}>{text || '(无标题)'}</span>
      ),
    },
    {
      title: '类型',
      dataIndex: 'entityType',
      key: 'entityType',
      width: 120,
      render: (entityType: string) => {
        const info = entityTypeLabels[entityType];
        return info ? <Tag color={info.color}>{info.label}</Tag> : <Tag>{entityType}</Tag>;
      },
    },
    {
      title: '删除时间',
      dataIndex: 'deletedAt',
      key: 'deletedAt',
      width: 200,
      render: (val: string) => (
        <span>{val ? dayjs(val).format('YYYY-MM-DD HH:mm:ss') : '-'}</span>
      ),
      sorter: (a: TrashItem, b: TrashItem) =>
        new Date(a.deletedAt).getTime() - new Date(b.deletedAt).getTime(),
      defaultSortOrder: 'descend' as const,
    },
    {
      title: '操作',
      key: 'actions',
      width: 220,
      render: (_: unknown, record: TrashItem) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<UndoOutlined />}
            loading={restoreMutation.isPending}
            onClick={() =>
              restoreMutation.mutate({ entityType: record.entityType, id: record.id })
            }
          >
            恢复
          </Button>
          <Button
            type="link"
            size="small"
            danger
            icon={<DeleteOutlined />}
            loading={permanentDeleteMutation.isPending}
            onClick={() => {
              setDeletingItem(record);
              setDeleteModalOpen(true);
            }}
          >
            永久删除
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <SystemPageLayout
      title="回收站"
      extra={
        <Space>
          <Select
            allowClear
            placeholder="按类型筛选"
            style={{ width: 160 }}
            options={typeOptions}
            value={typeFilter}
            onChange={(val) => {
              setTypeFilter(val);
              setPage(1);
            }}
          />
        </Space>
      }
    >

      <Card>
        <Table<TrashItem>
          rowKey="id"
          columns={columns}
          dataSource={trashList}
          loading={isLoading}
          locale={{ emptyText: <Empty description="回收站为空" /> }}
          pagination={{
            current: pagination.page || page,
            pageSize: pagination.pageSize || pageSize,
            total: pagination.total,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条记录`,
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            },
          }}
        />
      </Card>

      <ConfirmDeleteModal
        open={deleteModalOpen}
        title="永久删除"
        description={`确定要永久删除${deletingItem ? entityTypeLabels[deletingItem.entityType]?.label || '' : ''}「${deletingItem?.title || ''}」吗？此操作不可撤销。`}
        confirmText="确认删除"
        onConfirm={() => {
          if (deletingItem) {
            permanentDeleteMutation.mutate({
              entityType: deletingItem.entityType,
              id: deletingItem.id,
            });
          }
        }}
        onCancel={() => {
          setDeleteModalOpen(false);
          setDeletingItem(null);
        }}
        loading={permanentDeleteMutation.isPending}
      />
    </SystemPageLayout>
  );
};

export default TrashPage;