import { type FC } from 'react';
import { Table, Tag, Button, Modal, Form, Select, Popconfirm, Empty } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, ArrowRightOutlined } from '@ant-design/icons';
import type { WorkflowTransition, WorkflowState } from '../types';
import { getStateLabel } from '../types';

interface TransitionTableProps {
  transitions: WorkflowTransition[];
  states: WorkflowState[];
  isOpen: boolean;
  onOpenAdd: () => void;
  onDelete: (id: string) => void;
  onModalCancel: () => void;
  onFormSubmit: (values: { fromStateId: string; toStateId: string }) => void;
  form: any;
  isAdding: boolean;
  isDeleting: boolean;
}

const TransitionTable: FC<TransitionTableProps> = ({
  transitions,
  states,
  isOpen,
  _onOpenAdd,
  onDelete,
  onModalCancel,
  onFormSubmit,
  form,
  isAdding,
  isDeleting,
}) => {
  const columns: ColumnsType<WorkflowTransition> = [
    {
      title: '来源状态', key: 'from', width: 150,
      render: (_: unknown, record: WorkflowTransition) => (
        <Tag color={record.fromState.color}>{getStateLabel(record.fromState.name)}</Tag>
      ),
    },
    { title: '', key: 'arrow', width: 40, render: () => <ArrowRightOutlined /> },
    {
      title: '目标状态', key: 'to', width: 150,
      render: (_: unknown, record: WorkflowTransition) => (
        <Tag color={record.toState.color}>{getStateLabel(record.toState.name)}</Tag>
      ),
    },
    {
      title: '操作', key: 'action',
      render: (_: unknown, record: WorkflowTransition) => (
        <Popconfirm
          title="确认删除此转换规则？"
          onConfirm={() => onDelete(record.id)}
          okText="确认"
          cancelText="取消"
        >
          <Button size="small" danger icon={<DeleteOutlined />} loading={isDeleting}>
            删除
          </Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <>
      {transitions.length === 0 ? (
        <Empty description="暂无转换规则，请添加" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <Table
          rowKey="id"
          dataSource={transitions}
          columns={columns}
          pagination={false}
          size="small"
        />
      )}

      <Modal
        title="添加状态转换"
        open={isOpen}
        onOk={() => form.submit()}
        onCancel={onModalCancel}
        confirmLoading={isAdding}
        okText="添加"
        cancelText="取消"
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          style={{ marginTop: 16 }}
          onFinish={onFormSubmit}
        >
          <Form.Item
            name="fromStateId"
            label="来源状态"
            rules={[{ required: true, message: '请选择来源状态' }]}
          >
            <Select
              placeholder="选择来源状态"
              options={states.map((s) => ({ label: getStateLabel(s.name), value: s.id }))}
            />
          </Form.Item>
          <Form.Item
            name="toStateId"
            label="目标状态"
            rules={[{ required: true, message: '请选择目标状态' }]}
            dependencies={['fromStateId']}
          >
            <Select
              placeholder="选择目标状态"
              options={states
                .filter((s) => s.id !== form.getFieldValue('fromStateId'))
                .map((s) => ({ label: getStateLabel(s.name), value: s.id }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default TransitionTable;