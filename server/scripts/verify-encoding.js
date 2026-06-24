const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function verify() {
  const records = await prisma.approvalRecord.findMany({
    include: { approver: { select: { username: true } } },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  console.log('=== 数据库审批记录验证 ===');
  for (const r of records) {
    const note = r.reviewNote || '(无)';
    const hex = Buffer.from(note, 'utf8').toString('hex');
    console.log(`ID: ${r.id.slice(0, 8)}... | 类型: ${r.entityType} | 结果: ${r.result} | 审批人: ${r.approver?.username}`);
    console.log(`  审批意见: ${note}`);
    console.log(`  Hex: ${hex}`);
    console.log('');
  }
}

verify()
  .catch(console.error)
  .finally(() => prisma.$disconnect());