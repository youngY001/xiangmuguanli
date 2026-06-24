import dayjs from 'dayjs';

interface TaskData {
  id: string;
  title: string;
  description: string;
  goal: string;
  priority: string;
  status: string;
  progress: number;
  startDate: string;
  endDate: string;
  milestone: string;
  acceptanceStandard: string;
  acceptanceDate: string;
  helpers: string[];
  taskRemark: string;
}

interface ProjectData {
  projectName: string;
  tasks: TaskData[];
}

interface MonthlyGoalData {
  user: {
    id: string;
    username: string;
    employeeId: string | null;
  };
  year: number;
  month: number;
  monthName: string;
  projects: ProjectData[];
  totalTasks: number;
}

interface ExportOptions {
  data: MonthlyGoalData;
  department?: string;
}

export async function generateMonthlyGoalExcel(options: ExportOptions) {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
    import('exceljs'),
    // @ts-expect-error - file-saver has no types
    import('file-saver').then((m) => ({ saveAs: m.saveAs })),
  ]);
  const { data, department = 'IT中心' } = options;
  const { user, monthName, projects } = data;
  
  const workbook = new ExcelJS.Workbook();
  workbook.creator = '项目管理系统';
  workbook.created = new Date();
  
  const sheet = workbook.addWorksheet('月度工作目标', {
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
    { width: 14 },  // 项目
    { width: 20 },  // 具体内容
    { width: 16 },  // 目标
    { width: 8 },   // 起
    { width: 8 },   // 止
    { width: 10 },  // 实施方案
    { width: 8 },   // 权重
    { width: 16 },  // 验收标准
    { width: 10 },  // 验收日期
    { width: 8 },   // 负责人
    { width: 8 },   // 参与人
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
  
  // 用户姓名（用于标题）
  const userName = user.username || 'XX';
  
  // ===== 第1行：公司名称（居中） =====
  sheet.mergeCells('A1:L1');
  const companyNameCell = sheet.getCell('A1');
  companyNameCell.value = '嘉喆科技（嘉兴）股份有限公司';
  companyNameCell.font = { bold: true, size: 14, name: '宋体' };
  companyNameCell.alignment = centerAlign;
  sheet.getRow(1).height = 25;
  
  // ===== 第2行：标题 =====
  sheet.mergeCells('A2:L2');
  const titleCell = sheet.getCell('A2');
  titleCell.value = `${department}（${userName}）${monthName}工作目标`;
  titleCell.font = { bold: true, size: 16, name: '宋体' };
  titleCell.alignment = centerAlign;
  sheet.getRow(2).height = 30;
  
  // ===== 第3行：空行 =====
  sheet.getRow(3).height = 8;
  
  // ===== 第4行：表头第一层 =====
  const headerRow4 = sheet.getRow(4);
  headerRow4.height = 25;
  
  // 合并单元格
  sheet.mergeCells('A4:A5'); // 序号
  sheet.mergeCells('B4:B5'); // 项目
  sheet.mergeCells('C4:C5'); // 具体内容
  sheet.mergeCells('D4:D5'); // 目标
  sheet.mergeCells('E4:F4'); // 起止日期
  sheet.mergeCells('G4:G5'); // 实施方案
  sheet.mergeCells('H4:H5'); // 权重
  sheet.mergeCells('I4:I5'); // 验收标准
  sheet.mergeCells('J4:J5'); // 验收日期
  sheet.mergeCells('K4:L4'); // 验收人员
  
  // 填写表头第一层
  const headerValues4 = ['序号', '项目', '具体内容', '目标', '起止日期', '', '实施方案', '权重', '验收标准', '验收日期', '验收人员', ''];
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
  
  const headerValues5 = ['', '', '', '', '起', '止', '', '', '', '', '负责人', '参与人'];
  headerValues5.forEach((val, idx) => {
    const cell = headerRow5.getCell(idx + 1);
    cell.value = val;
    cell.font = headerFont;
    cell.fill = headerFill;
    cell.alignment = centerAlign;
    cell.border = borderStyle;
  });
  
  // ===== 数据行 =====
  let currentRow = 6;
  let taskIndex = 1;
  
  projects.forEach((project) => {
    const projectTaskCount = project.tasks.length;
    
    project.tasks.forEach((task, taskIdx) => {
      const dataRow = sheet.getRow(currentRow);
      dataRow.height = 35;
      
      const values = [
        taskIndex,                          // 序号
        taskIdx === 0 ? project.projectName : '', // 项目（只显示一次）
        task.title,                         // 具体内容
        task.goal || task.description || '', // 目标
        task.startDate || '',               // 起
        task.endDate || '',                 // 止
        task.taskRemark || '',              // 实施方案
        '',                               // 权重（留空让用户填写）
        task.acceptanceStandard || '',      // 验收标准
        task.acceptanceDate || '',          // 验收日期
        userName,                           // 负责人
        task.helpers ? task.helpers.join(', ') : '', // 参与人
      ];
      
      values.forEach((val, idx) => {
        const cell = dataRow.getCell(idx + 1);
        cell.value = val;
        cell.font = { size: 10, name: '宋体' };
        cell.alignment = centerAlign;
        cell.border = borderStyle;
      });
      
      // 如果是项目的第一个任务，合并项目列
      if (taskIdx === 0 && projectTaskCount > 1) {
        sheet.mergeCells(`B${currentRow}:B${currentRow + projectTaskCount - 1}`);
        const projectCell = dataRow.getCell(2);
        projectCell.alignment = { ...centerAlign, vertical: 'middle' };
      }
      
      currentRow++;
      taskIndex++;
    });
  });
  
  // 如果没有数据，添加空行模板
  if (projects.length === 0 || taskIndex === 1) {
    for (let i = 0; i < 6; i++) {
      const dataRow = sheet.getRow(currentRow + i);
      dataRow.height = 35;
      
      for (let col = 1; col <= 12; col++) {
        const cell = dataRow.getCell(col);
        if (col === 1) cell.value = i + 1;
        cell.font = { size: 10, name: '宋体' };
        cell.alignment = centerAlign;
        cell.border = borderStyle;
      }
    }
    currentRow += 6;
  }
  
  // ===== 合计行 =====
  const totalRow = sheet.getRow(currentRow);
  totalRow.height = 25;
  
  sheet.mergeCells(`A${currentRow}:D${currentRow}`);
  const totalCell = totalRow.getCell(1);
  totalCell.value = '合计';
  totalCell.font = { bold: true, size: 10, name: '宋体' };
  totalCell.alignment = centerAlign;
  totalCell.border = borderStyle;
  totalCell.fill = headerFill;
  
  // 合并权重列并显示0%
  sheet.mergeCells(`E${currentRow}:H${currentRow}`);
  const weightCell = totalRow.getCell(5);
  weightCell.value = '0%';
  weightCell.font = { bold: true, size: 10, name: '宋体' };
  weightCell.alignment = centerAlign;
  weightCell.border = borderStyle;
  weightCell.fill = headerFill;
  
  // 其他列也填充样式
  for (let col = 9; col <= 12; col++) {
    const cell = totalRow.getCell(col);
    cell.border = borderStyle;
    cell.fill = headerFill;
  }
  
  currentRow++;
  
  // ===== 底部审批栏 =====
  const footerRow1 = sheet.getRow(currentRow);
  footerRow1.height = 25;
  
  sheet.mergeCells(`A${currentRow}:C${currentRow}`);
  sheet.mergeCells(`D${currentRow}:F${currentRow}`);
  sheet.mergeCells(`G${currentRow}:I${currentRow}`);
  sheet.mergeCells(`J${currentRow}:L${currentRow}`);
  
  const footerLabels = ['审批：', '会签：', '审查/会签：', '编制：'];
  const footerCells = ['A', 'D', 'G', 'J'];
  footerLabels.forEach((label, idx) => {
    const cell = footerRow1.getCell(footerCells[idx]);
    cell.value = label;
    cell.font = { size: 10, name: '宋体' };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
    cell.border = borderStyle;
  });
  
  // 设置边框
  for (let col = 1; col <= 12; col++) {
    const cell = footerRow1.getCell(col);
    cell.border = borderStyle;
  }
  
  // 导出文件
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  
  const fileName = `${department}(${userName})${monthName}工作目标_${dayjs().format('YYYYMMDD')}.xlsx`;
  saveAs(blob, fileName);
}
