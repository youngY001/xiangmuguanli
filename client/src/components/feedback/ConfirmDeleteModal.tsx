/** ========================================
 *  ConfirmDeleteModal - 安全删除确认弹窗
 *  要求用户输入确认文字后才能执行删除操作
 * ======================================== */

import { useState, type FC } from 'react';
import { Modal, Input, Typography } from 'antd';
import { ExclamationCircleOutlined } from '@ant-design/icons';

const { Text } = Typography;

interface ConfirmDeleteModalProps {
  open: boolean;
  title?: string;
  description?: string;
  confirmText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

const ConfirmDeleteModal: FC<ConfirmDeleteModalProps> = ({
  open,
  title = '确认删除',
  description = '此操作不可撤销',
  confirmText = '确认删除',
  onConfirm,
  onCancel,
  loading = false,
}) => {
  const [inputValue, setInputValue] = useState('');

  const handleOk = () => {
    if (inputValue === confirmText) {
      onConfirm();
      setInputValue('');
    }
  };

  const handleCancel = () => {
    setInputValue('');
    onCancel();
  };

  return (
    <Modal
      title={
        <span>
          <ExclamationCircleOutlined style={{ color: 'var(--color-danger)', marginRight: 8 }} />
          {title}
        </span>
      }
      open={open}
      onOk={handleOk}
      onCancel={handleCancel}
      okText="确认删除"
      cancelText="取消"
      okButtonProps={{
        danger: true,
        disabled: inputValue !== confirmText,
        loading,
      }}
      destroyOnHidden
    >
      <div style={{ marginTop: 16 }}>
        <Text type="danger">{description}</Text>
        <div style={{ marginTop: 12 }}>
          <Text>
            请输入 <Text code style={{ color: 'var(--color-danger)' }}>{confirmText}</Text> 以确认操作：
          </Text>
          <Input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={confirmText}
            style={{ marginTop: 8 }}
            status={inputValue && inputValue !== confirmText ? 'error' : undefined}
          />
        </div>
      </div>
    </Modal>
  );
};

export default ConfirmDeleteModal;
