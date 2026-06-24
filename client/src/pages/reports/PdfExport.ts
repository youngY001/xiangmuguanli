export async function generatePdf(data: any) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFontSize(18);
  doc.text(data.title || '项目报告', pageWidth / 2, 15, { align: 'center' });
  doc.setFontSize(12);
  doc.text(`项目: ${data.projectName} | 类型: ${data.type === 'weekly' ? '周报' : '月报'}`, pageWidth / 2, 22, { align: 'center' });

  let y = 30;

  if (data.summary) {
    doc.setFontSize(14);
    doc.text('完成情况', 14, y);
    y += 8;
    doc.setFontSize(11);
    doc.text(`总任务: ${data.summary.totalTasks}  已完成: ${data.summary.completedTasks}  进行中: ${data.summary.inProgressTasks}  延期: ${data.summary.overdueTasks}  完成率: ${data.summary.completionRate}%`, 14, y);
    y += 10;
  }

  if (data.completedTasks?.length > 0) {
    doc.setFontSize(14);
    doc.text('已完成任务', 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [['标题', '优先级']],
      body: data.completedTasks.map((t: any) => [t.title, t.priority]),
      theme: 'striped',
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  if (data.overdueTasks?.length > 0) {
    doc.setFontSize(14);
    doc.text('延期任务', 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [['标题', '优先级', '截止日期']],
      body: data.overdueTasks.map((t: any) => [t.title, t.priority, t.endDate ? new Date(t.endDate).toLocaleDateString() : '']),
      theme: 'striped',
    });
  }

  doc.save(`${data.title || '报告'}.pdf`);
}
