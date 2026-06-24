const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function seedTimeEntryApprovals() {
  console.log('=== 补充工时审批记录 ===');

  const admin = await prisma.user.findFirst({ where: { role: 'admin' } });
  if (!admin) { console.log('未找到管理员用户'); return; }

  const timeEntries = await prisma.timeEntry.findMany({
    where: { status: 'pending_approval' },
    include: {
      task: { select: { id: true, title: true, projectId: true, project: { select: { name: true } } } },
      user: { select: { username: true } },
    },
    take: 3,
  });

  console.log(`找到 ${timeEntries.length} 条待审批工时`);

  let count = 0;
  for (let i = 0; i < Math.min(2, timeEntries.length); i++) {
    const entry = timeEntries[i];
    const result = i === 0 ? 'approved' : 'rejected';
    const reviewNote = i === 0 ? '工时记录合理，工作量与任务匹配，审批通过' : '工时填报与实际任务不符，请核实后重新提交';

    const record = await prisma.approvalRecord.create({
      data: {
        entityType: 'time_entry',
        entityId: entry.id,
        entityName: entry.description || `工时记录 - ${entry.user?.username || ''}`,
        projectId: entry.task?.projectId || null,
        result,
        reviewNote,
        approverId: admin.id,
      },
    });

    await prisma.timeEntry.update({
      where: { id: entry.id },
      data: { status: result, approverId: admin.id },
    });

    count++;
    console.log(`  已${result === 'approved' ? '通过' : '驳回'}工时: ${entry.description || entry.id}`);
    console.log(`    意见: ${reviewNote}`);
  }

  console.log(`\n=== 完成 ===`);
  console.log(`共创建 ${count} 条工时审批记录（含正确中文意见）`);
}

seedTimeEntryApprovals()
  .catch(console.error)
  .finally(() => prisma.$disconnect());