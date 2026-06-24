import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import { exportData } from '@/services/exportService';

export interface ExportField {
  key: string;
  title: string;
  checked: boolean;
  group?: string;
}

interface ExportColumn {
  key: string;
  title: string;
  transform?: (val: unknown) => string;
}

interface UseExportOptions {
  filenamePrefix: string;
  columns: ExportColumn[];
  defaultFields: ExportField[];
  getProjectName?: () => string;
  getStats?: (data: Record<string, unknown>[]) => Record<string, string | number>;
}

export function useExport(options: UseExportOptions) {
  const { filenamePrefix, columns, defaultFields, getProjectName, getStats } = options;
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const triggerExport = useCallback(() => {
    setExportModalOpen(true);
  }, []);

  const handleExportConfirm = useCallback(
    (config: {
      format: 'csv' | 'excel' | 'json';
      fields: ExportField[];
      includeProjectHeader: boolean;
    }) => {
      return (data: Record<string, unknown>[], selectedKeys?: string[]) => {
        let exportRows = data;
        if (selectedKeys && selectedKeys.length > 0) {
          exportRows = data.filter((row) => selectedKeys.includes(String(row.id)));
        }

        if (exportRows.length === 0) {
          toast.warning('暂无数据可导出');
          return;
        }

        try {
          const projectHeader = config.includeProjectHeader
            ? {
                projectName: getProjectName?.() || '全部数据',
                exportTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
                stats: getStats?.(exportRows),
              }
            : undefined;

          exportData({
            filename: `${filenamePrefix}_${dayjs().format('YYYYMMDD_HHmm')}`,
            format: config.format,
            data: exportRows,
            columns,
            fields: config.fields,
            projectHeader,
          });

          toast.success(`已导出 ${exportRows.length} 条数据 (${config.format.toUpperCase()})`);
          setExportModalOpen(false);
        } catch {
          toast.error('导出失败');
        }
      };
    },
    [filenamePrefix, columns, getProjectName, getStats],
  );

  return {
    exportModalOpen,
    setExportModalOpen,
    triggerExport,
    handleExportConfirm,
    defaultFields,
  };
}
