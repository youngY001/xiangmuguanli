/// <reference types="node" />
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🔐 正在重置所有用户密码...');

  const defaultPasswords = {
    admin: await bcrypt.hash('admin123', 10),
    manager: await bcrypt.hash('manager123', 10),
    dev: await bcrypt.hash('dev123', 10),
  };

  // 超级管理员
  const admin = await prisma.user.updateMany({
    where: { email: 'admin@pm.com' },
    data: { password: defaultPasswords.admin },
  });

  // 项目经理
  const manager = await prisma.user.updateMany({
    where: { email: 'manager@pm.com' },
    data: { password: defaultPasswords.manager },
  });

  // 开发成员
  const devs = await prisma.user.updateMany({
    where: {
      email: {
        in: ['dev@pm.com', 'wangwei@pm.com', 'lina@pm.com', 'zhangqiang@pm.com'],
      },
    },
    data: { password: defaultPasswords.dev },
  });

  console.log('\n✅ 密码重置成功！');
  console.log('\n📝 登录账号:');
  console.log('  admin@pm.com     / admin123    (系统管理员)');
  console.log('  manager@pm.com   / manager123  (项目经理)');
  console.log('  dev@pm.com       / dev123      (开发成员)');
  console.log('  wangwei@pm.com   / dev123      (王伟-后端)');
  console.log('  lina@pm.com      / dev123      (李娜-前端)');
  console.log('  zhangqiang@pm.com / dev123     (张强-测试)');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
