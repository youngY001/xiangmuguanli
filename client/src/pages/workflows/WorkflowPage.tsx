import { type FC, useCallback } from 'react';
import {
  Select,
  Button,
  Space,
  Typography,
  Empty,
  Card,
  Form,
} from 'antd';
import { PlusOutlined, LinkOutlined, ArrowRightOutlined, ApartmentOutlined } from '@ant-design/icons';
import { useWorkflowData } from './hooks/useWorkflowData';
import StateTable from './components/StateTable';
import TransitionTable from './components/TransitionTable';
import WorkflowCanvas from './components/WorkflowCanvas';
import SystemPageLayout from '@/components/ui/SystemPageLayout';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';

const { Text } = Typography;

const WorkflowPage: FC = () => {
  const {
    projects,
    workflows,
    workflowsLoading,
    currentWorkflow,
    selectedProjectId,
    selectedWorkflowId,
    stateModalOpen,
    editingState,
    transitionModalOpen,
    handleProjectChange,
    setSelectedWorkflowId,
    setStateModalOpen,
    setEditingState,
    setTransitionModalOpen,
    saveStateMutation,
    deleteStateMutation,
    addTransitionMutation,
    deleteTransitionMutation,
  } = useWorkflowData();

  const [stateForm] = Form.useForm();
  const [transitionForm] = Form.useForm();

  const handleEditState = useCallback(
    (state: any) => {
      setEditingState(state);
      stateForm.setFieldsValue({ name: state.name, color: state.color });
      setStateModalOpen(true);
    },
    [setEditingState, stateForm, setStateModalOpen],
  );

  const handleOpenAddState = useCallback(() => {
    setEditingState(null);
    stateForm.resetFields();
    stateForm.setFieldsValue({ color: '#0891b2' });
    setStateModalOpen(true);
  }, [setEditingState, stateForm, setStateModalOpen]);

  const handleOpenAddTransition = useCallback(() => {
    transitionForm.resetFields();
    setTransitionModalOpen(true);
  }, [transitionForm, setTransitionModalOpen]);

  return (
    <SystemPageLayout title="工作流配置">

      {/* 项目/工作流选择 */}
      <Card size="small" style={{ marginBottom: 16 }}>
        <Space size="middle">
          <Text strong>选择项目：</Text>
          <Select
            placeholder="请选择项目"
            style={{ width: 280 }}
            value={selectedProjectId}
            onChange={handleProjectChange}
            options={projects.map((p) => ({ label: p.name, value: p.id }))}
            allowClear
          />
          {selectedProjectId && !workflowsLoading && (
            <Select
              placeholder="选择工作流"
              style={{ width: 240 }}
              value={selectedWorkflowId}
              onChange={(val) => setSelectedWorkflowId(val)}
              options={workflows.map((w) => ({
                label: `${w.name}${w.isDefault ? ' (默认)' : ''}`,
                value: w.id,
              }))}
            />
          )}
        </Space>
      </Card>

      {/* 内容区 */}
      {!selectedProjectId ? (
        <Empty description="请先选择一个项目" />
      ) : !selectedWorkflowId ? (
        <Empty description="请选择一个工作流进行编辑" />
      ) : !currentWorkflow ? (
        <PageSkeleton table tableRows={4} />
      ) : (
        <>
          {/* 可视化流程图 */}
          <Card
            title={<Space><ApartmentOutlined /><span>流程可视化</span></Space>}
            style={{ marginBottom: 16 }}
          >
            <WorkflowCanvas
              states={currentWorkflow.states}
              transitions={currentWorkflow.transitions}
              onDeleteTransition={(id) => deleteTransitionMutation.mutate(id)}
              canEdit
            />
          </Card>

          <Card
            title={<Space><LinkOutlined /><span>状态 ({currentWorkflow.states.length})</span></Space>}
            extra={<Button type="primary" size="small" icon={<PlusOutlined />} onClick={handleOpenAddState}>添加状态</Button>}
            style={{ marginBottom: 16 }}
          >
            <StateTable
              states={currentWorkflow.states}
              transitions={currentWorkflow.transitions}
              isOpen={stateModalOpen}
              editingState={editingState}
              onOpenAdd={handleOpenAddState}
              onEdit={handleEditState}
              onDelete={(id) => deleteStateMutation.mutate(id)}
              onModalCancel={() => { setStateModalOpen(false); setEditingState(null); stateForm.resetFields(); }}
              onFormSubmit={(values) => saveStateMutation.mutate(values)}
              form={stateForm}
              isSaving={saveStateMutation.isPending}
              isDeleting={deleteStateMutation.isPending}
            />
          </Card>

          <Card
            title={<Space><ArrowRightOutlined /><span>状态转换规则 ({currentWorkflow.transitions.length})</span></Space>}
            extra={
              <Button
                type="primary" size="small" icon={<PlusOutlined />}
                disabled={currentWorkflow.states.length < 2}
                onClick={handleOpenAddTransition}
              >
                添加转换
              </Button>
            }
            style={{ marginBottom: 16 }}
          >
            <TransitionTable
              transitions={currentWorkflow.transitions}
              states={currentWorkflow.states}
              isOpen={transitionModalOpen}
              onOpenAdd={handleOpenAddTransition}
              onDelete={(id) => deleteTransitionMutation.mutate(id)}
              onModalCancel={() => { setTransitionModalOpen(false); transitionForm.resetFields(); }}
              onFormSubmit={(values) => addTransitionMutation.mutate(values)}
              form={transitionForm}
              isAdding={addTransitionMutation.isPending}
              isDeleting={deleteTransitionMutation.isPending}
            />
          </Card>
        </>
      )}
    </SystemPageLayout>
  );
};

export default WorkflowPage;