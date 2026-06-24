import { type FC } from 'react';
import { Table, Tag, Button, Space, Modal, Form, Input, ColorPicker, Popconfirm } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, EditOutlined } from '@ant-design/icons';
import type { WorkflowState, WorkflowTransition } from '../types';
import { getStateLabel } from '../types';

interface StateTableProps {
  states: WorkflowState[];
  transitions: WorkflowTransition[];
  isOpen: boolean;
  editingState: WorkflowState | null;
  onOpenAdd: () => void;
  onEdit: (state: WorkflowState) => void;
  onDelete: (stateId: string) => void;
  onModalCancel: () => void;
  onFormSubmit: (values: { name: string; color: string }) => void;
  form: any;
  isSaving: boolean;
  isDeleting: boolean;
}

const StateTable: FC<StateTableProps> = ({
  states,
  transitions,
  isOpen,
  editingState,
  _onOpenAdd,
  onEdit,
  onDelete,
  onModalCancel,
  onFormSubmit,
  form,
  isSaving,
  isDeleting,
}) => {
  const columns: ColumnsType<WorkflowState> = [
    { title: '排序', dataIndex: 'sortOrder', key: 'sortOrder', width: 60 },
    { title: '状态标识', dataIndex: 'name', key: 'name', width: 140 },
    {
      title: '显示名称', key: 'label', width: 120,
      render: (_: unknown, record: WorkflowState) => getStateLabel(record.name),
    },
    {
      title: '颜色', dataIndex: 'color', key: 'color', width: 100,
      render: (color: string, record: WorkflowState) => (
        <Tag color={color}>{getStateLabel(record.name)}</Tag>
      ),
    },
    {
      title: '操作', key: 'action', width: 160,
      render: (_: unknown, record: WorkflowState) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => onEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title="删除状态"
            description={
              transitions.some((t) => t.fromStateId === record.id || t.toStateId === record.id)
                ? '此状态有关联的转换规则，删除后相关转换也会移除，确认删除？'
                : '确认删除此状态？'
            }
            onConfirm={() => onDelete(record.id)}
            okText="确认"
            cancelText="取消"
          >
            <Button size="small" danger icon={<DeleteOutlined />} loading={isDeleting} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Table
        rowKey="id"
        dataSource={states}
        columns={columns}
        pagination={false}
        size="small"
      />

      <Modal
        title={editingState ? '编辑状态' : '添加状态'}
        open={isOpen}
        onOk={() => form.submit()}
        onCancel={onModalCancel}
        confirmLoading={isSaving}
        okText="保存"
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
            name="name"
            label="状态标识 (英文key)"
            rules={[
              { required: true, message: '请输入状态标识' },
              { pattern: /^[a-zA-Z_][a-zA-Z0-9_]*$/, message: '仅允许字母、数字、下划线，且不能以数字开头' },
            ]}
          >
            <Input placeholder="例如: review, testing" />
          </Form.Item>
          <Form.Item name="color" label="颜色" rules={[{ required: true, message: '请选择颜色' }]}>
            <ColorPicker
              showText
              presets={[{
                label: '推荐',
                colors: ['#8c8c8c', '#0891b2', '#52c41a', '#ff4d4f', '#fa8c16', '#9333ea', '#13c2c2', '#eb2f96'],
              }]}
              format="hex"
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default StateTable;