import { useEffect, useCallback, useState } from 'react';
import type { FormInstance } from 'antd';

interface DraftConfig {
  /** 草稿存储键名（同一个表单使用相同 key） */
  draftKey: string;
  /** antd Form 实例 */
  form: FormInstance;
  /** 草稿过期时间 (ms)，默认 24 小时 */
  expireMs?: number;
  /** 是否启用自动保存 */
  enabled?: boolean;
}

interface StoredDraft {
  values: Record<string, unknown>;
  savedAt: number;
}

/**
 * 表单草稿保存 Hook
 *
 * 自动将表单数据保存到 localStorage，关闭弹窗时数据不丢失。
 * 重新打开表单时检测草稿，提示用户恢复或丢弃。
 *
 * @example
 * ```tsx
 * const [form] = Form.useForm();
 * const draft = useFormDraft({
 *   draftKey: 'task-form',
 *   form,
 *   enabled: modalOpen,
 * });
 *
 * // 提交成功后清除草稿
 * const handleSubmit = async (values) => {
 *   await saveTask(values);
 *   draft.clearDraft();
 * };
 * ```
 */
export function useFormDraft({ draftKey, form, expireMs = 86400000, enabled = true }: DraftConfig) {
  const storageKey = `draft_${draftKey}`;
  const [draftValues, setDraftValues] = useState<Record<string, unknown> | null>(null);
  const [showRestore, setShowRestore] = useState(false);

  // 检查是否有草稿
  const checkDraft = useCallback((): Record<string, unknown> | null => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const draft: StoredDraft = JSON.parse(raw);
      if (Date.now() - draft.savedAt > expireMs) {
        localStorage.removeItem(storageKey);
        return null;
      }
      return draft.values;
    } catch {
      localStorage.removeItem(storageKey);
      return null;
    }
  }, [storageKey, expireMs]);

  // 打开表单时检测草稿
  useEffect(() => {
    if (!enabled) return;
    const existing = checkDraft();
    if (existing && Object.keys(existing).length > 0) {
      setDraftValues(existing);
      setShowRestore(true);
    }
  }, [enabled, checkDraft]);

  // 自动保存草稿（防抖 1s）
  const saveDraft = useCallback(() => {
    try {
      const values = form.getFieldsValue();
      const nonEmpty = Object.fromEntries(
        Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== ''),
      );
      if (Object.keys(nonEmpty).length === 0) return;
      const draft: StoredDraft = { values: nonEmpty, savedAt: Date.now() };
      localStorage.setItem(storageKey, JSON.stringify(draft));
    } catch {
      // localStorage 不可用时静默失败
    }
  }, [form, storageKey]);

  // 监听表单变化（轮询保存，轻量级方案）
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(saveDraft, 3000);
    return () => clearInterval(timer);
  }, [enabled, saveDraft]);

  // 恢复草稿
  const restoreDraft = useCallback(() => {
    if (draftValues) {
      form.setFieldsValue(draftValues);
    }
    setShowRestore(false);
  }, [draftValues, form]);

  // 丢弃草稿
  const discardDraft = useCallback(() => {
    setDraftValues(null);
    setShowRestore(false);
  }, []);

  // 清除草稿（提交成功后调用）
  const clearDraft = useCallback(() => {
    localStorage.removeItem(storageKey);
    setDraftValues(null);
    setShowRestore(false);
  }, [storageKey]);

  // 手动保存（弹窗关闭前调用）
  const saveNow = useCallback(() => {
    saveDraft();
  }, [saveDraft]);

  return {
    /** 是否有待恢复的草稿 */
    showRestore,
    /** 恢复草稿到表单 */
    restoreDraft,
    /** 丢弃草稿 */
    discardDraft,
    /** 手动保存草稿 */
    saveNow,
    /** 清除草稿（提交成功后调用） */
    clearDraft,
  };
}