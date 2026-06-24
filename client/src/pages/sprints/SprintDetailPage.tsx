import { type FC, useCallback, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { App, Modal, Empty, Form, Input, DatePicker, Row, Col } from 'antd';
import dayjs from 'dayjs';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import type { SprintStatus } from './types';
import { STATUS_CONFIG } from './types';
import { useSprintDetail } from './hooks/useSprintDetail';
import SprintHeader from './components/SprintHeader';
import BurndownChart from './components/BurndownChart';
import VelocityChart from './components/VelocityChart';
import SprintTaskTable from './components/SprintTaskTable';

const SprintDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { modal } = App.useApp();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm] = Form.useForm();

  const {
    sprint,
    isLoading,
    velocityData,
    projectTasks,
    addTaskModalOpen,
    selectedTaskIds,
    setSelectedTaskIds,
    updateStatusMutation,
    addTasksMutation,
    removeTaskMutation,
    updateSprintMutation,
    openAddModal,
    closeAddModal,
  } = useSprintDetail(id);

  const handleStatusChange = useCallback(
    (newStatus: SprintStatus) => {
      if (!sprint) return;
      const label = STATUS_CONFIG[newStatus].label;
      modal.confirm({
        title: '确认操作',
        content: `确认将 Sprint 状态切换为"${label}"？`,
        okText: '确认',
        cancelText: '取消',
        onOk: () => updateStatusMutation.mutate(newStatus),
      });
    },
    [sprint, updateStatusMutation],
  );

  const handleEdit = useCallback(() => {
    if (!sprint) return;
    editForm.setFieldsValue({
      name: sprint.name,
      goal: sprint.goal,
      startDate: sprint.startDate ? dayjs(sprint.startDate) : null,
      endDate: sprint.endDate ? dayjs(sprint.endDate) : null,
    });
    setEditModalOpen(true);
  }, [sprint, editForm]);

  const handleEditSubmit = useCallback(async () => {
    try {
      const values = await editForm.validateFields();
      const payload: Record<string, unknown> = {
        name: values.name,
        goal: values.goal || null,
        startDate: values.startDate ? dayjs(values.startDate).format('YYYY-MM-DD') : undefined,
        endDate: values.endDate ? dayjs(values.endDate).format('YYYY-MM-DD') : undefined,
      };
      updateSprintMutation.mutate(payload, {
        onSuccess: () => setEditModalOpen(false),
      });
    } catch {
      // 校验失败
    }
  }, [editForm, updateSprintMutation]);

  const handleRemoveTask = useCallback(
    (taskId: string, taskTitle: string) => {
      modal.confirm({
        title: '移除任务',
        content: `确认将任务 "${taskTitle}" 从当前 Sprint 中移除？`,
        okText: '确认移除',
        okType: 'danger',
        cancelText: '取消',
        onOk: () => removeTaskMutation.mutate(taskId),
      });
    },
    [removeTaskMutation],
  );

  if (isLoading) return <PageSkeleton statCards={4} chart tableRows={6} />;

  if (!sprint) {
    return <Empty description="Sprint 不存在或已被删除" />;
  }

  return (
    <div className="page-fade-in">
      <SprintHeader
        sprint={sprint}
        onBack={() => navigate('/sprints')}
        onStatusChange={handleStatusChange}
        onEdit={handleEdit}
        isUpdating={updateStatusMutation.isPending}
      />

      <BurndownChart sprint={sprint} />

      {velocityData && <VelocityChart velocityData={velocityData} />}

      <SprintTaskTable
        tasks={sprint.tasks}
        sprintId={sprint.id}
        projectTasks={projectTasks}
        addTaskModalOpen={addTaskModalOpen}
        selectedTaskIds={selectedTaskIds}
        onSelectedChange={setSelectedTaskIds}
        onOpenModal={openAddModal}
        onCloseModal={closeAddModal}
        onAddTasks={(ids) => addTasksMutation.mutate(ids)}
        onRemoveTask={handleRemoveTask}
        isAdding={addTasksMutation.isPending}
        isRemoving={removeTaskMutation.isPending}
      />

      {/* 编辑 Modal */}
      <Modal
        title={`编辑 Sprint: ${sprint.name}`}
        open={editModalOpen}
        onOk={handleEditSubmit}
        onCancel={() => {
          setEditModalOpen(false);
          editForm.resetFields();
        }}
        confirmLoading={updateSprintMutation.isPending}
        destroyOnHidden
        okText="保存"
        cancelText="取消"
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="Sprint 名称"
            rules={[{ required: true, message: '请输入 Sprint 名称' }]}
          >
            <Input placeholder="例如：Sprint 1" maxLength={100} />
          </Form.Item>

          <Form.Item name="goal" label="Sprint 目标">
            <Input.TextArea rows={3} placeholder="请输入 Sprint 目标（可选）" maxLength={500} showCount />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="startDate" label="开始日期">
                <DatePicker style={{ width: '100%' }} placeholder="选择开始日期" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="endDate"
                label="结束日期"
                dependencies={['startDate']}
                rules={[
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      const start = getFieldValue('startDate');
                      if (start && value && dayjs(value).isBefore(dayjs(start), 'day')) {
                        return Promise.reject(new Error('结束日期不能早于开始日期'));
                      }
                      return Promise.resolve();
                    },
                  }),
                ]}
              >
                <DatePicker style={{ width: '100%' }} placeholder="选择结束日期" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
      {/* 隐藏表单：保持 form 实例始终与 Form 组件连接，避免 antd 5 useForm 悬空警告 */}
      <Form form={editForm} style={{ display: 'none' }} />
    </div>
  );
};

export default SprintDetailPage;