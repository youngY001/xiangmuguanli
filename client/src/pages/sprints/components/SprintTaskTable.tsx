import { type FC, useCallback, useMemo, useState } from 'react';
import {
  Card,
  Table,
  Button,
  Modal,
  Select,
  Tag,
  Typography,
  Progress,
  Empty,
  Badge,
  Space,
  Segmented,
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { toast } from 'sonner';
import type { TaskItem, TaskStatus, TaskPriority, ProjectTask } from '../types';
import { TASK_STATUS_CONFIG, PRIORITY_CONFIG } from '../types';

const { Text } = Typography;

interface SprintTaskTableProps {
  tasks: TaskItem[];
  sprintId: string;
  projectTasks: ProjectTask[];
  addTaskModalOpen: boolean;
  selectedTaskIds: string[];
  onSelectedChange: (ids: string[]) => void;
  onOpenModal: () => void;
  onCloseModal: () => void;
  onAddTasks: (ids: string[]) => void;
  onRemoveTask: (taskId: string, taskTitle: string) => void;
  isAdding: boolean;
  isRemoving: boolean;
}

const SprintTaskTable: FC<SprintTaskTableProps> = ({
  tasks,
  sprintId,
  projectTasks,
  addTaskModalOpen,
  selectedTaskIds,
  onSelectedChange,
  onOpenModal,
  onCloseModal,
  onAddTasks,
  onRemoveTask,
  isAdding,
  isRemoving,
}) => {
  const [taskStatusFilter, setTaskStatusFilter] = useState<TaskStatus | 'all'>('all');

  const availableTasks = projectTasks.filter((t) => !t.sprintId || t.sprintId === sprintId);

  const filteredTasks = useMemo(() => {
    if (taskStatusFilter === 'all') return tasks;
    return tasks.filter((t) => t.status === taskStatusFilter);
  }, [tasks, taskStatusFilter]);

  const handleAdd = useCallback(() => {
    if (selectedTaskIds.length === 0) {
      toast.warning('请选择要添加的任务');
      return;
    }
    onAddTasks(selectedTaskIds);
  }, [selectedTaskIds, onAddTasks]);

  const columns: ColumnsType<TaskItem> = [
    {
      title: '标题', dataIndex: 'title', key: 'title', ellipsis: true,
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: '状态', dataIndex: 'status', key: 'status', width: 90,
      render: (s: TaskStatus) => (
        <Tag color={TASK_STATUS_CONFIG[s]?.color || '#8c8c8c'}>{TASK_STATUS_CONFIG[s]?.label || s}</Tag>
      ),
    },
    {
      title: '优先级', dataIndex: 'priority', key: 'priority', width: 80,
      render: (p: TaskPriority) => (
        <Badge
          color={PRIORITY_CONFIG[p]?.color || '#8c8c8c'}
          text={PRIORITY_CONFIG[p]?.label || p}
        />
      ),
    },
    {
      title: '指派人', key: 'assignees', width: 130,
      render: (_: unknown, record: TaskItem) =>
        record.assignees?.length
          ? record.assignees.map((a) => a.user.username).join(', ')
          : <Text type="secondary">未分配</Text>,
    },
    {
      title: '进度', dataIndex: 'progress', key: 'progress', width: 130,
      render: (p: number, record: TaskItem) => (
        <Progress
          percent={p || 0}
          size="small"
          style={{ minWidth: 80 }}
          status={record.status === 'done' ? 'success' : 'active'}
        />
      ),
    },
    {
      title: '关联需求', key: 'requirement', width: 140,
      render: (_: unknown, record: TaskItem) =>
        record.requirement ? (
          <Text style={{ fontSize: 12 }}>{record.requirement.title}</Text>
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>-</Text>
        ),
    },
    {
      title: '操作', key: 'actions', width: 80,
      render: (_: unknown, record: TaskItem) => (
        <Button
          size="small"
          danger
          icon={<DeleteOutlined />}
          onClick={() => onRemoveTask(record.id, record.title)}
          loading={isRemoving}
        >
          移除
        </Button>
      ),
    },
  ];

  return (
    <Card
      title={
        <Space>
          任务列表
          <Badge count={tasks.length} style={{ backgroundColor: '#0891b2' }} showZero />
        </Space>
      }
      extra={
        <Space>
          <Segmented
            size="small"
            options={[
              { label: '全部', value: 'all' },
              { label: '待办', value: 'todo' },
              { label: '进行中', value: 'in_progress' },
              { label: '已完成', value: 'done' },
              { label: '阻塞', value: 'blocked' },
            ]}
            value={taskStatusFilter}
            onChange={(val) => setTaskStatusFilter(val as TaskStatus | 'all')}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={onOpenModal}>
            添加任务
          </Button>
        </Space>
      }
      style={{ marginBottom: 24 }}
    >
      <Table
        rowKey="id"
        dataSource={filteredTasks}
        columns={columns}
        pagination={{
          pageSize: 20,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 个任务`,
        }}
        size="middle"
        scroll={{ x: 850 }}
        locale={{
          emptyText: tasks.length === 0
            ? <Empty description="暂无任务，点击上方「添加任务」按钮将项目任务关联到此 Sprint" />
            : <Empty description="没有匹配的任务，请调整筛选条件" />,
        }}
      />

      <Modal
        title="添加任务到 Sprint"
        open={addTaskModalOpen}
        onOk={handleAdd}
        onCancel={onCloseModal}
        confirmLoading={isAdding}
        okText="添加"
        cancelText="取消"
        width={600}
        destroyOnHidden
      >
        <div style={{ marginBottom: 12 }}>
          <Space>
            <SearchOutlined />
            <Text type="secondary">
              选择项目中未分配或已属于当前 Sprint 的任务
            </Text>
          </Space>
        </div>
        <Select
          mode="multiple"
          style={{ width: '100%' }}
          placeholder="搜索并选择任务"
          value={selectedTaskIds}
          onChange={(vals) => onSelectedChange(vals)}
          options={availableTasks.map((t) => ({
            label: t.title,
            value: t.id,
          }))}
          filterOption={(input, option) =>
            (option?.label as string).toLowerCase().includes(input.toLowerCase())
          }
          optionRender={(option) => {
            const task = availableTasks.find((t) => t.id === option.data.value);
            return (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{option.data.label}</span>
                {task?.sprintId === sprintId && (
                  <Tag color="blue" style={{ marginLeft: 8 }}>已加入</Tag>
                )}
              </div>
            );
          }}
        />
      </Modal>
    </Card>
  );
};

export default SprintTaskTable;