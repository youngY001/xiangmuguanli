export async function generateExcel(data: any) {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
    import('exceljs'),
    // @ts-expect-error - file-saver has no types
    import('file-saver').then((m) => ({ saveAs: m.saveAs })),
  ]);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('任务列表');

  sheet.columns = [
    { header: '标题', key: '标题', width: 40 },
    { header: '状态', key: '状态', width: 12 },
    { header: '优先级', key: '优先级', width: 10 },
    { header: '负责人', key: '负责人', width: 20 },
    { header: '开始日期', key: '开始日期', width: 15 },
    { header: '截止日期', key: '截止日期', width: 15 },
    { header: '进度', key: '进度', width: 10 },
    { header: '预估工时', key: '预估工时', width: 10 },
    { header: '里程碑', key: '里程碑', width: 15 },
  ];

  const rows = (data.tasks || []).map((t: any) => ({
    标题: t.标题 || t.title || '',
    状态: t.状态 || t.status || '',
    优先级: t.优先级 || t.priority || '',
    负责人: t.负责人 || t.assignees?.map((a: any) => a.username || a).join(',') || '',
    开始日期: t.开始日期 || (t.startDate ? new Date(t.startDate).toLocaleDateString() : ''),
    截止日期: t.截止日期 || (t.endDate ? new Date(t.endDate).toLocaleDateString() : ''),
    进度: t.进度 || `${t.progress || 0}%`,
    预估工时: t.预估工时 || t.estimatedHours || '',
    里程碑: t.里程碑 || t.milestone?.name || '',
  }));

  sheet.addRows(rows);

  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4472C4' },
  };
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `${data.reportTitle || '报告'}.xlsx`);
}
