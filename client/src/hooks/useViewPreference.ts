import { useState, useCallback, useEffect } from 'react';

/**
 * 视图偏好管理 Hook
 * 自动将用户偏好持久化到 localStorage，支持跨会话恢复
 */
function useViewPreference<T extends string>(
  key: string,
  defaultValue: T,
): [T, (value: T) => void] {
  const storageKey = `view_pref_${key}`;

  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored ? (stored as T) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  const setAndPersist = useCallback(
    (newValue: T) => {
      setValue(newValue);
      try {
        localStorage.setItem(storageKey, newValue);
      } catch {
        // localStorage 不可用时静默失败
      }
    },
    [storageKey],
  );

  // 跨标签页同步
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === storageKey && e.newValue) {
        setValue(e.newValue as T);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [storageKey]);

  return [value, setAndPersist];
}

export default useViewPreference;