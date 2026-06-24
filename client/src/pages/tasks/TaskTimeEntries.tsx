import { useState, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Table,
  Button,
  Modal,
  Form,
  DatePicker,
  InputNumber,
  Input,
  Tag,
  Space,
  Popconfirm,
  Tooltip,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import { timeEntryService } from '@/services/timeEntries';
import useAuthStore from '@/stores/authStore';

type TimeEntryStatus = 'pending' | 'pending_approval' | 'approved' | 'rejected';

interface TimeEntryRaw {
  id: string;
  taskId: string;
  userId: string;
  date: string;
  hours: number;
  description: string | null;
  status: TimeEntryStatus;
  approverId: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: string; username: string; avatar: string | null };
  approver: { id: string; username: string; avatar: string | null } | null;
}

interface TaskTimeEntriesProps {
  taskId: string;
  /** 当嵌入到 Tabs 中时，设置此属性以便缩小卡片内边距 */
  embedded?: boolean;
}

const STATUS_CONFIG: Record<TimeEntryStatus, { color: string; label: string }> = {
  pending: { color: '#faad14', label: '待审批' },
  pending_approval: { color: '#faad14', label: '待审批' },
  approved: { color: '#52c41a', label: '已审批' },
  rejected: { color: '#ff4d4f', label: '已驳回' },
};

const TaskTimeEntries: FC<TaskTimeEntriesProps> = ({ taskId, embedded = false }) => {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntryRaw | null>(null);
  const [form] = Form.useForm();

  const { data: response, isLoading } = useQuery({
    queryKey: ['time-entries', taskId],
    queryFn: async () => {
      const res = await timeEntryService.list(taskId);
      return res.data.data as TimeEntryRaw[];
    },
    enabled: !!taskId,
  });

  const timeEntries = response || [];

  const createMutation = useMutation({
    mutationFn: async (values: { date: string; hours: number; description?: string }) => {
      const res = await timeEntryService.create(taskId, values);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('工时填报成功');
      setModalOpen(false);
      setEditingEntry(null);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['time-entries', taskId] });
    },
    onError: () => {
      toast.error('工时填报失败');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { date?: string; hours?: number; description?: string } }) => {
      const res = await timeEntryService.update(id, data);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('工时记录更新成功');
      setModalOpen(false);
      setEditingEntry(null);
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['time-entries', taskId] });
    },
    onError: () => {
      toast.error('工时记录更新失败');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await timeEntryService.delete(id);
    },
    onSuccess: () => {
      toast.success('工时记录已删除');
      queryClient.invalidateQueries({ queryKey: ['time-entries', taskId] });
    },
    onError: () => {
      toast.error('删除工时记录失败');
    },
  });

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        date: dayjs(values.date).toISOString(),
        hours: values.hours,
        description: values.description || '',
      };

      if (editingEntry) {
        updateMutation.mutate({ id: editingEntry.id, data: payload });
      } else {
        createMutation.mutate(payload);
      }
    } catch {
      // 表单校验失败
    }
  };

  const openEditModal = (entry: TimeEntryRaw) => {
    setEditingEntry(entry);
    form.setFieldsValue({
      date: dayjs(entry.date),
      hours: entry.hours,
      description: entry.description || '',
    });
    setModalOpen(true);
  };

  const openCreateModal = () => {
    setEditingEntry(null);
    form.resetFields();
    setModalOpen(true);
  };

  const columns: ColumnsType<TimeEntryRaw> = [
    {
      title: '日期',
      dataIndex: 'date',
      key: 'date',
      width: 120,
      sorter: (a, b) => dayjs(a.date).unix() - dayjs(b.date).unix(),
      defaultSortOrder: 'descend',
      render: (date: string) => dayjs(date).format('YYYY-MM-DD'),
    },
    {
      title: '人员',
      key: 'user',
      width: 100,
      render: (_, record) => record.user?.username || '-',
    },
    {
      title: '时长(h)',
      dataIndex: 'hours',
      key: 'hours',
      width: 90,
      sorter: (a, b) => a.hours - b.hours,
      render: (hours: number) => `${hours}h`,
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: { showTitle: false },
      render: (text: string | null) => (
        text ? (
          <Tooltip title={text}>
            <span>{text}</span>
          </Tooltip>
        ) : '-'
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      filters: Object.entries(STATUS_CONFIG).map(([k, v]) => ({
        text: v.label,
        value: k,
      })),
      onFilter: (value, record) => record.status === value,
      render: (status: TimeEntryStatus) => {
        const config = STATUS_CONFIG[status] || { color: '#8c8c8c', label: status || '未知' };
        return <Tag color={config.color}>{config.label}</Tag>;
      },
    },
    {
      title: '审批人',
      key: 'approver',
      width: 100,
      render: (_, record) => record.approver?.username || '-',
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (_, record) => {
        const isOwner = currentUser?.id === record.userId;
        const isPending = record.status === 'pending' || record.status === 'pending_approval';

        if (!isOwner || !isPending) return null;

        return (
          <Space size="small">
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEditModal(record)}
            />
            <Popconfirm
              title="确认删除？"
              description="删除后不可恢复"
              onConfirm={() => deleteMutation.mutate(record.id)}
              okText="确认"
              cancelText="取消"
            >
              <Button
                type="link"
                size="small"
                danger
                icon={<DeleteOutlined />}
              />
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {!embedded && <strong>工时记录</strong>}
        <Button
          type="primary"
          size="small"
          icon={<PlusOutlined />}
          onClick={openCreateModal}
        >
          填报工时
        </Button>
      </div>

      <Table
        rowKey="id"
        dataSource={timeEntries}
        columns={columns}
        loading={isLoading}
        size="small"
        pagination={{ pageSize: 10, size: 'small', showTotal: (t) => `共 ${t} 条` }}
        locale={{ emptyText: '暂无工时记录' }}
      />

      <Modal
        title={editingEntry ? '编辑工时' : '填报工时'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => {
          setModalOpen(false);
          setEditingEntry(null);
          form.resetFields();
        }}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        width={480}
        okText={editingEntry ? '保存' : '提交'}
        cancelText="取消"
      >
        <Form
          form={form}
          layout="vertical"
          style={{ marginTop: 16 }}
          // 切换新增/编辑模式时强制重建 Form，避免同一 form 实例残留旧值
          key={editingEntry ? editingEntry.id : 'create'}
        >
          <Form.Item
            name="date"
            label="日期"
            rules={[{ required: true, message: '请选择日期' }]}
          >
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item
            name="hours"
            label="工时（小时）"
            rules={[
              { required: true, message: '请输入工时' },
              { type: 'number', min: 0.5, message: '工时至少为 0.5 小时' },
            ]}
          >
            <InputNumber
              style={{ width: '100%' }}
              min={0.5}
              step={0.5}
              placeholder="请输入工时，精确到 0.5h"
            />
          </Form.Item>

          <Form.Item name="description" label="工作描述">
            <Input.TextArea rows={3} placeholder="请输入工作描述（可选）" maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default TaskTimeEntries;