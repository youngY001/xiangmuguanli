import * as XLSX from 'xlsx';

type ExportFormat = 'csv' | 'excel' | 'json';

interface ExportColumn {
  key: string;
  title: string;
  transform?: (val: unknown) => string;
}

interface ProjectHeader {
  projectName: string;
  exportTime: string;
  stats?: Record<string, string | number>;
}

interface ExportOptions {
  filename: string;
  format: ExportFormat;
  data: Record<string, unknown>[];
  columns: ExportColumn[];
  selectedKeys?: string[];
  projectHeader?: ProjectHeader;
  fields?: { key: string; title: string }[];
}

export function exportData(options: ExportOptions): void {
  const { filename, format, data, columns, selectedKeys, projectHeader, fields } = options;

  let exportRows = data;
  if (selectedKeys && selectedKeys.length > 0) {
    exportRows = data.filter(row => selectedKeys.includes(String(row.id)));
  }

  const activeColumns = fields && fields.length > 0
    ? fields.map(f => columns.find(c => c.key === f.key)!).filter(Boolean)
    : columns;

  const headers = activeColumns.map(c => c.title);
  const rows = exportRows.map(row =>
    activeColumns.map(c => {
      const val = row[c.key];
      return c.transform ? c.transform(val) : val != null ? String(val) : '';
    })
  );

  switch (format) {
    case 'csv':
      exportAsCsv(filename, headers, rows, projectHeader);
      break;
    case 'excel':
      exportAsExcel(filename, headers, rows, projectHeader);
      break;
    case 'json':
      exportAsJson(filename, exportRows, activeColumns, projectHeader);
      break;
  }
}

function buildHeaderLines(header: ProjectHeader): string[] {
  const lines: string[] = [];
  lines.push(`项目: ${header.projectName}`);
  lines.push(`导出时间: ${header.exportTime}`);
  if (header.stats) {
    Object.entries(header.stats).forEach(([key, value]) => {
      lines.push(`${key}: ${value}`);
    });
  }
  lines.push('');
  lines.push('');
  return lines;
}

function exportAsCsv(filename: string, headers: string[], rows: string[][], projectHeader?: ProjectHeader): void {
  const BOM = '\uFEFF';
  const headerLines = projectHeader
    ? buildHeaderLines(projectHeader)
    : [];

  const csvContent = BOM + [
    ...headerLines,
    headers.join(','),
    ...rows.map(r => r.map(escapeCsvCell).join(',')),
  ].join('\n');

  downloadFile(csvContent, `${filename}.csv`, 'text/csv;charset=utf-8');
}

function exportAsExcel(filename: string, headers: string[], rows: string[][], projectHeader?: ProjectHeader): void {
  const wb = XLSX.utils.book_new();

  if (projectHeader) {
    const headerRows: string[][] = [];
    headerRows.push([`项目: ${projectHeader.projectName}`]);
    headerRows.push([`导出时间: ${projectHeader.exportTime}`]);
    if (projectHeader.stats) {
      Object.entries(projectHeader.stats).forEach(([key, value]) => {
        headerRows.push([`${key}: ${String(value)}`]);
      });
    }
    headerRows.push([]);

    const allData = [...headerRows, headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(allData);

    const colWidths = headers.map((h) => ({ wch: Math.max(h.length * 2, 12) }));
    ws['!cols'] = colWidths;

    XLSX.utils.book_append_sheet(wb, ws, '任务数据');
  } else {
    const wsData = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const colWidths = headers.map((h) => ({ wch: Math.max(h.length * 2, 12) }));
    ws['!cols'] = colWidths;
    XLSX.utils.book_append_sheet(wb, ws, '任务数据');
  }

  XLSX.writeFile(wb, `${filename}.xlsx`);
}

function exportAsJson(filename: string, data: Record<string, unknown>[], columns: ExportColumn[], projectHeader?: ProjectHeader): void {
  const jsonData = data.map(row => {
    const obj: Record<string, unknown> = {};
    columns.forEach(c => { obj[c.title] = row[c.key]; });
    return obj;
  });

  const output = projectHeader
    ? {
        projectInfo: {
          name: projectHeader.projectName,
          exportTime: projectHeader.exportTime,
          stats: projectHeader.stats,
        },
        data: jsonData,
      }
    : jsonData;

  const content = JSON.stringify(output, null, 2);
  downloadFile(content, `${filename}.json`, 'application/json');
}

function escapeCsvCell(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
