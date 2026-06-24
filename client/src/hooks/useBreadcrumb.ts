import { useMemo } from 'react';

interface BreadcrumbItem {
  title: string;
  path: string;
}

const routeMap: Record<string, string> = {
  '/': '仪表盘',
  '/projects': '项目列表',
  '/projects/:id': '项目详情',
  '/requirements': '需求管理',
  '/requirements/:id': '需求详情',
  '/requirements/review': '审核工作台',
  '/scheduling': '排期管理',
  '/tasks': '任务看板',
  '/sprints': 'Sprint',
  '/sprints/:id': 'Sprint 详情',
  '/epics': 'Epic',
  '/epics/:id': 'Epic 详情',
  '/milestones': '里程碑',
  '/roadmap': '路线图',
  '/releases': '发布管理',
  '/wiki': 'Wiki 文档',
  '/schemes': '方案管理',
  '/schemes/:id': '方案详情',
  '/discussions': '项目讨论',
  '/discussions/:id': '讨论详情',
  '/risks': '风险管理',
  '/defects': '缺陷管理',
  '/tests': '测试管理',
  '/files': '文件管理',
  '/daily-reports': '日报汇报',
  '/compiled-reports': '编译报告',
  '/reports': '项目汇报',
  '/time-report': '工时统计',
  '/analytics': '数据分析',
  '/database-graph': '数据库关系图',
  '/business-graph': '业务全景图',
  '/approvals': '审批中心',
  '/budgets': '成本管理',
  '/tags': '标签管理',
  '/resource-load': '资源负载',
  '/import': '批量导入',
  '/okr': 'OKR 目标',
  '/users': '用户管理',
  '/departments': '组织架构',
  '/teams': '团队管理',
  '/roles': '角色权限',
  '/workflows': '工作流',
  '/automation-rules': '自动化',
  '/project-templates': '项目模板',
  '/settings': '系统设置',
  '/integrations': '集成配置',
  '/smtp-config': '邮件配置',
  '/oauth-config': 'OAuth 配置',
  '/backup': '自动备份',
  '/audit-logs': '审计日志',
  '/system-health': '系统监控',
  '/trash': '回收站',
  '/calendar': '日程',
  '/notifications': '通知',
  '/standup': '站会',
  '/search': '搜索结果',
  '/profile': '个人中心',
  '/cross-project': '跨项目视图',
};

function matchRoute(path: string): string {
  if (routeMap[path]) return routeMap[path];

  const segments = path.split('/').filter(Boolean);
  for (let i = segments.length; i >= 1; i--) {
    const template = '/' + segments.slice(0, i - 1).concat(':id').join('/');
    if (routeMap[template]) return routeMap[template];
  }

  return segments[segments.length - 1] || '页面';
}

export function useBreadcrumb(pathname: string): BreadcrumbItem[] {
  return useMemo(() => {
    if (pathname === '/') return [];

    const segments = pathname.split('/').filter(Boolean);
    const items: BreadcrumbItem[] = [];

    for (let i = 0; i < segments.length; i++) {
      const currentPath = '/' + segments.slice(0, i + 1).join('/');
      const title = matchRoute(currentPath);
      items.push({ title, path: currentPath });
    }

    return items;
  }, [pathname]);
}
