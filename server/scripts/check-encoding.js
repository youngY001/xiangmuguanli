const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  // 测试写入中文
  const testNote = '测试中文审批意见';
  console.log('写入内容:', testNote);
  console.log('写入内容 hex:', Buffer.from(testNote, 'utf8').toString('hex'));
  
  const record = await prisma.approvalRecord.findFirst();
  if (record) {
    // 更新 modify_note 为中文测试内容
    await prisma.approvalRecord.update({
      where: { id: record.id },
      data: { reviewNote: '中文审批通过意见' },
    });
    
    // 读取回来
    const updated = await prisma.approvalRecord.findUnique({
      where: { id: record.id },
      select: { reviewNote: true },
    });
    
    console.log('读取结果:', updated.reviewNote);
    console.log('读取结果 hex:', updated.reviewNote ? Buffer.from(updated.reviewNote, 'utf8').toString('hex') : 'null');
    console.log('字符长度:', updated.reviewNote ? updated.reviewNote.length : 0);
  }
  
  await prisma.$disconnect();
})();