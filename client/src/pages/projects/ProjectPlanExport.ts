interface PlanRow {
  projectName?: string;
  description?: string;
  goal?: string;
  assignee?: string;
  helper?: string;
  startDate?: string;
  endDate?: string;
  acceptanceStandard?: string;
  acceptanceDate?: string;
  acceptanceLeader?: string;
  acceptanceParticipant?: string;
  remark?: string;
}

interface ExportOptions {
  projectName?: string;
  rows?: PlanRow[];
}

export async function generateProjectPlanExcel(options: ExportOptions = {}) {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
    import('exceljs'),
    // @ts-expect-error - file-saver has no types
    import('file-saver').then((m) => ({ saveAs: m.saveAs })),
  ]);
  const { projectName = '______', rows = [] } = options;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = '项目管理系统';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('项目推进管制计划表', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
    },
  });

  // 定义列宽
  sheet.columns = [
    { width: 6 },   // 序号
    { width: 10 },  // 项目
    { width: 16 },  // 具体内容
    { width: 10 },  // 目标
    { width: 8 },   // 责任人
    { width: 8 },   // 协助人
    { width: 8 },   // 起止日期-起
    { width: 8 },   // 起止日期-止
    { width: 8 },   // 实施方案
    { width: 12 },  // 验收标准
    { width: 10 },  // 验收日期
    { width: 8 },   // 验收人员-负责人
    { width: 8 },   // 验收人员-参与人
    { width: 10 },  // 备注
  ];

  const borderStyle: Partial<ExcelJS.Borders> = {
    top: { style: 'thin' },
    left: { style: 'thin' },
    bottom: { style: 'thin' },
    right: { style: 'thin' },
  };

  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD9E1F2' },
  };

  const headerFont: Partial<ExcelJS.Font> = {
    bold: true,
    size: 10,
    name: '宋体',
  };

  const centerAlign: Partial<ExcelJS.Alignment> = {
    horizontal: 'center',
    vertical: 'middle',
    wrapText: true,
  };

  // ===== 第1行：文档编号（左上角） =====
  const row1 = sheet.getRow(1);
  row1.height = 20;
  sheet.mergeCells('A1:B1');
  const docNumCell = sheet.getCell('A1');
  docNumCell.value = 'JZ-R-12.11-05A';
  docNumCell.font = { size: 9, name: '宋体' };
  docNumCell.alignment = { horizontal: 'left', vertical: 'middle' };

  // ===== 第1行：受控文件标识（右上角） =====
  sheet.mergeCells('M1:N2');
  const controlledCell = sheet.getCell('M1');
  controlledCell.value = '嘉喆科技(嘉兴)股份有限公司\n受控文件\n日期：2025年1月20日';
  controlledCell.font = { size: 9, name: '宋体', color: { argb: 'FFFF0000' } };
  controlledCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  controlledCell.border = {
    top: { style: 'medium', color: { argb: 'FFFF0000' } },
    left: { style: 'medium', color: { argb: 'FFFF0000' } },
    bottom: { style: 'medium', color: { argb: 'FFFF0000' } },
    right: { style: 'medium', color: { argb: 'FFFF0000' } },
  };

  // ===== 第2行：公司名称（居中） =====
  sheet.mergeCells('A2:L2');
  const companyNameCell = sheet.getCell('A2');
  companyNameCell.value = '嘉喆科技（嘉兴）股份有限公司';
  companyNameCell.font = { bold: true, size: 14, name: '宋体' };
  companyNameCell.alignment = centerAlign;

  // ===== 第3行：标题 =====
  sheet.mergeCells('A3:L3');
  const titleCell = sheet.getCell('A3');
  titleCell.value = `${projectName}项目推进管制计划表`;
  titleCell.font = { bold: true, size: 16, name: '宋体' };
  titleCell.alignment = centerAlign;
  sheet.getRow(3).height = 30;

  // ===== 第4行：表头第一层 =====
  const headerRow4 = sheet.getRow(4);
  headerRow4.height = 25;

  // 合并单元格
  sheet.mergeCells('A4:A5'); // 序号
  sheet.mergeCells('B4:B5'); // 项目
  sheet.mergeCells('C4:C5'); // 具体内容
  sheet.mergeCells('D4:D5'); // 目标
  sheet.mergeCells('E4:E5'); // 责任人
  sheet.mergeCells('F4:F5'); // 协助人
  sheet.mergeCells('G4:H4'); // 起止日期
  sheet.mergeCells('I4:I5'); // 实施方案
  sheet.mergeCells('J4:J5'); // 验收标准
  sheet.mergeCells('K4:K5'); // 验收日期
  sheet.mergeCells('L4:M4'); // 验收人员
  sheet.mergeCells('N4:N5'); // 备注

  // 填写表头第一层
  const headerValues4 = ['序号', '项目', '具体内容', '目标', '责任人', '协助人', '起止日期', '', '实施方案', '验收标准', '验收日期', '验收人员', '', '备注'];
  headerValues4.forEach((val, idx) => {
    const cell = headerRow4.getCell(idx + 1);
    cell.value = val;
    cell.font = headerFont;
    cell.fill = headerFill;
    cell.alignment = centerAlign;
    cell.border = borderStyle;
  });

  // ===== 第5行：表头第二层（起止日期的子列、验收人员的子列） =====
  const headerRow5 = sheet.getRow(5);
  headerRow5.height = 20;

  const headerValues5 = ['', '', '', '', '', '', '起', '止', '', '', '', '负责人', '参与人', ''];
  headerValues5.forEach((val, idx) => {
    const cell = headerRow5.getCell(idx + 1);
    cell.value = val;
    cell.font = headerFont;
    cell.fill = headerFill;
    cell.alignment = centerAlign;
    cell.border = borderStyle;
  });

  // ===== 第6-20行：数据行（预设15行空行） =====
  const dataStartRow = 6;
  const emptyRowCount = Math.max(15, rows.length);

  for (let i = 0; i < emptyRowCount; i++) {
    const rowNum = dataStartRow + i;
    const dataRow = sheet.getRow(rowNum);
    dataRow.height = 28;

    if (i < rows.length) {
      const row = rows[i];
      const values = [
        i + 1,                    // 序号
        row.projectName || '',    // 项目
        row.description || '',    // 具体内容
        row.goal || '',           // 目标
        row.assignee || '',       // 责任人
        row.helper || '',         // 协助人
        row.startDate || '',      // 起
        row.endDate || '',        // 止
        row.implementationPlan || '', // 实施方案（关联方案名称或手动填写）
        row.acceptanceStandard || '', // 验收标准
        row.acceptanceDate || '', // 验收日期
        row.acceptanceLeader || '',   // 负责人
        row.acceptanceParticipant || '', // 参与人
        row.remark || '',         // 备注
      ];
      values.forEach((val, idx) => {
        const cell = dataRow.getCell(idx + 1);
        cell.value = val;
        cell.font = { size: 10, name: '宋体' };
        cell.alignment = centerAlign;
        cell.border = borderStyle;
      });
    } else {
      // 空行：填序号和边框
      for (let col = 1; col <= 14; col++) {
        const cell = dataRow.getCell(col);
        if (col === 1) cell.value = i + 1;
        cell.font = { size: 10, name: '宋体' };
        cell.alignment = centerAlign;
        cell.border = borderStyle;
      }
    }
  }

  // ===== 最后一行：审批栏 =====
  const footerRowNum = dataStartRow + emptyRowCount;
  const footerRow = sheet.getRow(footerRowNum);
  footerRow.height = 30;

  sheet.mergeCells(`A${footerRowNum}:C${footerRowNum}`);
  sheet.mergeCells(`D${footerRowNum}:F${footerRowNum}`);
  sheet.mergeCells(`G${footerRowNum}:I${footerRowNum}`);
  sheet.mergeCells(`J${footerRowNum}:N${footerRowNum}`);

  const footerLabels = ['审批：', '会签：', '审查：', '编制：'];
  const footerCells = ['A', 'D', 'G', 'J'];
  footerLabels.forEach((label, idx) => {
    const cell = footerRow.getCell(footerCells[idx]);
    cell.value = label;
    cell.font = { size: 10, name: '宋体' };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
    cell.border = borderStyle;
  });

  // 设置边框
  for (let col = 1; col <= 14; col++) {
    const cell = footerRow.getCell(col);
    cell.border = borderStyle;
  }

  // 导出文件
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, `项目推进管制计划表_${projectName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
