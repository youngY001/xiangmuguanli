import { type FC, useState, useEffect } from 'react';
import { App, Button, Space, Tabs, Form, Alert } from 'antd';
import dayjs from 'dayjs';
import type { Task, User, Requirement, Sprint, TagItem } from '../types';
import { useUpdateTaskTags } from '../hooks/useTaskOperations';
import TaskForm from './TaskForm';
import FileManagementTab from './FileManagementTab';
import DependencyTab from './DependencyTab';
import ActivityLogTab from './ActivityLogTab';
import TaskTimeEntries from '@/pages/tasks/TaskTimeEntries';
import AnimatedModal from '@/components/common/AnimatedModal';
import { useFormModal } from '@/hooks/useFormModal';
import { useFormDraft } from '@/hooks/useFormDraft';
import { customFieldService } from '@/services/customFields';

interface TaskFormModalProps {
  open: boolean;
  editingTask: Task | null;
  projectId: string | undefined;
  users: User[];
  requirements: Requirement[];
  sprints: Sprint[];
  tasks: Task[];
  tags: TagItem[];
  statusConfig: Record<string, { color: string; label: string }>;
  isCreating: boolean;
  isUpdating: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onCreate: (values: Record<string, unknown>) => void;
  onUpdate: (taskId: string, values: Record<string, unknown>) => void;
  onDelete: (taskId: string) => void;
  defaultValues?: Record<string, unknown>;
}

const TaskFormModal: FC<TaskFormModalProps> = ({
  open,
  editingTask,
  projectId,
  users,
  requirements,
  sprints,
  tasks,
  tags,
  statusConfig,
  isCreating,
  isUpdating,
  isDeleting,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
  defaultValues,
}) => {
  const [form] = Form.useForm();
  const { modal } = App.useApp();
  const draft = useFormDraft({
    draftKey: 'task-form',
    form,
    enabled: open,
  });
  const [activeTab, setActiveTab] = useState('info');
  const { updateTags } = useUpdateTaskTags();

  const isEditing = !!editingTask;

  // 当 editingTask 变化时设置表单值
  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      form.setFieldsValue({
        title: editingTask.title,
        description: editingTask.description,
        priority: editingTask.priority,
        status: editingTask.status,
        startDate: editingTask.startDate ? dayjs(editingTask.startDate) : null,
        endDate: editingTask.endDate ? dayjs(editingTask.endDate) : null,
        estimatedHours: editingTask.estimatedHours,
        parentId: editingTask.parentId,
        requirementId: editingTask.requirementId || undefined,
        sprintId: editingTask.sprintId || undefined,
        assigneeIds: editingTask.assignees?.map((a) => a.id) || [],
        storyPoints: editingTask.storyPoints || undefined,
        tagIds: editingTask.tags?.map((t) => t.id) || [],
        isKeyTask: editingTask.isKeyTask || false,
        schemeId: editingTask.schemeId,
        taskGoal: editingTask.taskGoal,
        helpers: editingTask.helpers,
        acceptanceStandard: editingTask.acceptanceStandard,
        acceptanceDate: editingTask.acceptanceDate ? dayjs(editingTask.acceptanceDate) : null,
        taskRemark: editingTask.taskRemark,
      });
    } else {
      form.resetFields();
      if (defaultValues) {
        form.setFieldsValue({
          ...defaultValues,
          startDate: defaultValues.startDate ? dayjs(defaultValues.startDate as string) : undefined,
          endDate: defaultValues.endDate ? dayjs(defaultValues.endDate as string) : undefined,
        });
      }
    }
    setActiveTab('info');
  }, [open, editingTask, form]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const payload: Record<string, unknown> = {
        title: values.title,
        description: values.description || '',
        priority: values.priority,
        status: values.status,
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
        estimatedHours: values.estimatedHours,
        parentId: values.parentId || null,
        requirementId: values.requirementId || null,
        sprintId: values.sprintId || null,
        assigneeIds: values.assigneeIds || [],
        storyPoints: values.storyPoints || null,
        tagIds: values.tagIds || [],
        isKeyTask: values.isKeyTask || false,
        schemeId: values.schemeId || null,
        taskGoal: values.taskGoal || null,
        helpers: values.helpers || null,
        acceptanceStandard: values.acceptanceStandard || null,
        acceptanceDate: values.acceptanceDate ? dayjs(values.acceptanceDate).format('YYYY-MM-DD') : null,
        taskRemark: values.taskRemark || null,
      };

      const tagIds = values.tagIds || [];
      const { tagIds: _tagIds, ...restPayload } = payload;

      const customValues: Record<string, string | null> = {};
      Object.keys(values).forEach((key) => {
        if (key.startsWith('custom_')) {
          const val = values[key];
          if (val !== undefined && val !== null) {
            customValues[key.replace('custom_', '')] = typeof val === 'object' && val.format
              ? val.format('YYYY-MM-DD')
              : String(val);
          }
        }
      });

      if (isEditing) {
        onUpdate(editingTask!.id, restPayload);
        updateTags(editingTask!.id, tagIds);
        if (Object.keys(customValues).length > 0) {
          customFieldService.saveValues(editingTask!.id, customValues).catch((err) => console.error('[TaskFormModal]', err));
        }
      } else {
        onCreate({ ...restPayload, _tagIds: tagIds, _customValues: customValues });
      }
      draft.clearDraft();
    } catch {
      // 校验失败
    }
  };

  // 通用弹窗 Hook
  const { handleValuesChange: _handleValuesChange, handleCancel, shortcutHint: _shortcutHint } = useFormModal({
    modal,
    form,
    open,
    isEdit: isEditing,
    onSubmit: handleSubmit,
    onClose,
    enableDirtyCheck: true,
  });

  const handleCancelWithDraft = () => {
    draft.saveNow();
    handleCancel();
  };

  const handleDelete = () => {
    if (!editingTask) return;
    modal.confirm({
      title: '确认删除',
      content: `确认删除任务 "${editingTask.title}"？`,
      okButtonProps: { danger: true },
      onOk: () => {
        onDelete(editingTask.id);
        // 不在此处调用 onClose，由父组件 onSuccess 回调统一关闭
      },
    });
  };

  const tabItems = [
    {
      key: 'info',
      label: '任务信息',
      children: (
        <TaskForm
          form={form}
          users={users}
          requirements={requirements}
          sprints={sprints}
          tasks={tasks}
          tags={tags}
          statusConfig={statusConfig}
          editingTask={editingTask}
          isEditing={isEditing}
          projectId={projectId}
        />
      ),
    },
  ];

  if (isEditing && editingTask) {
    tabItems.push(
      {
        key: 'dependencies',
        label: '依赖关系',
        children: (
          <DependencyTab editingTask={editingTask} allTasks={tasks} />
        ),
      },
      {
        key: 'time-entries',
        label: '工时记录',
        children: (
          <div style={{ marginTop: 16 }}>
            <TaskTimeEntries taskId={editingTask.id} embedded />
          </div>
        ),
      },
      {
        key: 'attachments',
        label: '附件',
        children: (
          <FileManagementTab taskId={editingTask.id} projectId={projectId} />
        ),
      },
      {
        key: 'activity',
        label: '活动日志',
        children: (
          <ActivityLogTab taskId={editingTask.id} />
        ),
      },
    );
  }

  return (
    <AnimatedModal
      title={isEditing ? '编辑任务' : '创建任务'}
      open={open}
      onOk={handleSubmit}
      onCancel={handleCancelWithDraft}
      confirmLoading={isCreating || isUpdating}
      destroyOnHidden
      width={720}
      okText={isEditing ? '保存' : '创建'}
      cancelText="取消"
      styles={{ body: { padding: '20px 24px 24px' } }}
      footer={(_, { OkBtn, CancelBtn }) => (
        <Space>
          {isEditing && (
            <Button
              danger
              onClick={handleDelete}
              loading={isDeleting}
            >
              删除
            </Button>
          )}
          <CancelBtn />
          <OkBtn />
        </Space>
      )}
    >
      {draft.showRestore && (
        <Alert
          title="检测到未完成的草稿"
          description="您之前编辑的内容已自动保存"
          type="info"
          showIcon
          action={
            <Space size="small">
              <Button size="small" type="primary" onClick={draft.restoreDraft}>恢复</Button>
              <Button size="small" onClick={draft.discardDraft}>丢弃</Button>
            </Space>
          }
          style={{ marginBottom: 16 }}
        />
      )}
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={tabItems}
        tabBarStyle={isEditing ? { marginBottom: 20 } : { display: 'none' }}
      />
    </AnimatedModal>
  );
};

export default TaskFormModal;