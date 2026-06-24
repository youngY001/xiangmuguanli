import { useEffect, useCallback, useState } from 'react';
import { type FormInstance } from 'antd';
import type { ModalStaticFunctions } from 'antd/es/modal/confirm';

interface UseFormModalOptions {
  /** 表单实例 */
  form: FormInstance;
  /** 弹窗是否打开 */
  open: boolean;
  /** 是否处于编辑模式（影响提示文案） */
  isEdit?: boolean;
  /** 提交回调 */
  onSubmit: () => Promise<void> | void;
  /** 关闭回调（不含确认逻辑） */
  onClose: () => void;
  /** 是否启用 Ctrl+Enter 快捷键，默认 true */
  enableShortcut?: boolean;
  /** 是否启用未保存提示，默认 true */
  enableDirtyCheck?: boolean;
  /** modal 实例（来自 App.useApp()），用于替代 Modal.confirm 静态方法 */
  modal?: Pick<ModalStaticFunctions, 'confirm'>;
}

/**
 * 表单弹窗通用 Hook
 *
 * 统一处理：
 * 1. Ctrl+Enter 快捷键提交 + Escape 关闭
 * 2. 表单脏检测 + 关闭确认提示
 * 3. 表单值变化追踪
 */
export function useFormModal({
  form: _form,
  open,
  isEdit = false,
  onSubmit,
  onClose,
  enableShortcut = true,
  enableDirtyCheck = true,
  modal,
}: UseFormModalOptions) {
  const [isDirty, setIsDirty] = useState(false);

  // 弹窗打开时重置脏状态
  useEffect(() => {
    if (open) {
      setIsDirty(false);
    }
  }, [open]);

  // Ctrl+Enter / Escape 快捷键
  useEffect(() => {
    if (!open || !enableShortcut) return;

    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        onSubmit();
        return;
      }
      if (e.key === 'Escape' && !enableDirtyCheck) {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, enableShortcut, enableDirtyCheck, onSubmit]);

  // 表单值变化回调（给 Form.onValuesChange 使用）
  const handleValuesChange = useCallback(() => {
    if (enableDirtyCheck) {
      setIsDirty(true);
    }
  }, [enableDirtyCheck]);

  // 关闭前确认（带脏检测）
  const handleCancel = useCallback(() => {
    if (enableDirtyCheck && isDirty) {
      if (!modal) {
        onClose();
        return;
      }
      modal.confirm({
        title: '确认关闭',
        content: isEdit
          ? '表单内容已修改，关闭后将丢失所有更改，确认关闭吗？'
          : '表单内容已填写，关闭后将丢失所有内容，确认关闭吗？',
        okText: '确认关闭',
        cancelText: '继续编辑',
        centered: true,
        onOk: () => {
          setIsDirty(false); // 先重置避免二次弹窗
          onClose();
        },
      });
    } else {
      onClose();
    }
  }, [isDirty, isEdit, onClose, enableDirtyCheck, modal]);

  return {
    isDirty,
    handleValuesChange,
    handleCancel,
    /** 键盘提示文字 */
    shortcutHint: enableShortcut ? 'Ctrl+Enter 快速提交 · Esc 关闭' : undefined,
  };
}