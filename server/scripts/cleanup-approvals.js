const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function cleanupAndReset() {
  console.log('=== 清理损坏的审批记录 ===');
  
  // 1. 删除所有审批记录
  const deletedRecords = await prisma.approvalRecord.deleteMany();
  console.log(`已删除 ${deletedRecords.count} 条审批记录`);

  // 2. 将所有需求状态重置为 pending_review，清除审批信息
  const updatedReqs = await prisma.requirement.updateMany({
    data: {
      status: 'pending_review',
      reviewerId: null,
      reviewNote: null,
    },
  });
  console.log(`已重置 ${updatedReqs.count} 条需求为待审批状态`);

  // 3. 将所有工时状态重置为 pending_approval
  const updatedTime = await prisma.timeEntry.updateMany({
    data: {
      status: 'pending_approval',
      approverId: null,
    },
  });
  console.log(`已重置 ${updatedTime.count} 条工时为待审批状态`);

  // 4. 创建新的审批记录（使用正确的中文）
  // 获取管理员
  const admin = await prisma.user.findFirst({ where: { role: 'admin' } });
  if (!admin) {
    console.log('未找到管理员用户');
    return;
  }

  // 获取一些需求
  const requirements = await prisma.requirement.findMany({
    where: { status: 'pending_review', deletedAt: null },
    select: { id: true, title: true, projectId: true },
    take: 3,
  });

  console.log(`\n找到 ${requirements.length} 条待审批需求`);

  // 模拟审批通过 2 条
  const records = [];
  for (let i = 0; i < Math.min(2, requirements.length); i++) {
    const req = requirements[i];
    const record = await prisma.approvalRecord.create({
      data: {
        entityType: 'requirement',
        entityId: req.id,
        entityName: req.title,
        projectId: req.projectId,
        result: 'approved',
        reviewNote: i === 0 ? '需求内容完整，技术方案可行，通过审批' : '评审通过，尽快启动开发',
        approverId: admin.id,
      },
    });
    records.push(record);

    // 更新需求状态
    await prisma.requirement.update({
      where: { id: req.id },
      data: {
        status: 'approved',
        reviewerId: admin.id,
        reviewNote: record.reviewNote,
      },
    });

    console.log(`  已审批: ${req.title}`);
    console.log(`    意见: ${record.reviewNote}`);
  }

  // 驳回 1 条
  if (requirements.length > 2) {
    const req = requirements[2];
    const record = await prisma.approvalRecord.create({
      data: {
        entityType: 'requirement',
        entityId: req.id,
        entityName: req.title,
        projectId: req.projectId,
        result: 'rejected',
        reviewNote: '技术方案不完整，请补充详细的数据库设计和接口文档后重新提交',
        approverId: admin.id,
      },
    });
    records.push(record);

    await prisma.requirement.update({
      where: { id: req.id },
      data: {
        status: 'rejected',
        reviewerId: admin.id,
        reviewNote: record.reviewNote,
      },
    });

    console.log(`  已驳回: ${req.title}`);
    console.log(`    意见: ${record.reviewNote}`);
  }

  // 工时审批
  const timeEntries = await prisma.timeEntry.findMany({
    where: { status: 'pending_approval' },
    select: { id: true, description: true, projectId: true },
    take: 2,
  });

  console.log(`\n找到 ${timeEntries.length} 条待审批工时`);

  for (let i = 0; i < Math.min(1, timeEntries.length); i++) {
    const entry = timeEntries[i];
    const record = await prisma.approvalRecord.create({
      data: {
        entityType: 'time_entry',
        entityId: entry.id,
        entityName: entry.description || '工时记录',
        projectId: entry.projectId,
        result: 'approved',
        reviewNote: '工时记录合理，审批通过',
        approverId: admin.id,
      },
    });
    records.push(record);

    await prisma.timeEntry.update({
      where: { id: entry.id },
      data: { status: 'approved', approverId: admin.id },
    });

    console.log(`  已审批工时: ${entry.description}`);
  }

  console.log(`\n=== 清理完成 ===`);
  console.log(`共创建 ${records.length} 条新审批记录（含正确中文意见）`);
}

cleanupAndReset()
  .catch(console.error)
  .finally(() => prisma.$disconnect());