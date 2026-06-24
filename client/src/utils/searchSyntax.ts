export interface ParsedSearchQuery {
  text: string;
  filters: Record<string, string>;
}

export function parseSearchQuery(query: string): ParsedSearchQuery {
  const filters: Record<string, string> = {};
  const textParts: string[] = [];

  const quotedRegex = /"([^"]+)"|(\S+)/g;
  let match;
  while ((match = quotedRegex.exec(query)) !== null) {
    const token = match[1] || match[2];
    const colonIdx = token.indexOf(':');
    if (colonIdx > 0 && !token.startsWith('"')) {
      const key = token.substring(0, colonIdx).toLowerCase();
      const value = token.substring(colonIdx + 1);
      filters[key] = value;
    } else {
      textParts.push(token.replace(/^"|"$/g, ''));
    }
  }

  return { text: textParts.join(' '), filters };
}

export function getSearchSyntaxHelp(): { key: string; description: string; example: string }[] {
  return [
    { key: 'status:', description: '按状态筛选', example: 'status:open' },
    { key: 's:', description: '状态简写', example: 's:done' },
    { key: 'priority:', description: '按优先级筛选', example: 'priority:high' },
    { key: 'p:', description: '优先级简写', example: 'p:critical' },
    { key: 'assignee:', description: '按指派人筛选', example: 'assignee:me' },
    { key: 'a:', description: '指派人简写', example: 'a:张三' },
    { key: 'type:', description: '按类型筛选', example: 'type:task' },
    { key: 't:', description: '类型简写', example: 't:requirement' },
    { key: 'label:', description: '按标签筛选', example: 'label:bug' },
    { key: 'l:', description: '标签简写', example: 'l:feature' },
    { key: 'project:', description: '按项目筛选', example: 'project:项目A' },
    { key: '"..."', description: '精确匹配', example: '"用户登录"' },
  ];
}

export const SEARCH_SYNTAX_KEYS = [
  'status', 's', 'priority', 'p', 'assignee', 'a', 'type', 't', 'label', 'l', 'project',
];

export function detectSyntaxHint(input: string): { key: string; partial: string } | null {
  const lastToken = input.split(/\s+/).pop() || '';
  const colonIdx = lastToken.indexOf(':');
  if (colonIdx > 0) {
    const key = lastToken.substring(0, colonIdx).toLowerCase();
    const partial = lastToken.substring(colonIdx + 1);
    if (SEARCH_SYNTAX_KEYS.includes(key)) {
      return { key, partial };
    }
  }
  if (lastToken.endsWith(':')) {
    const key = lastToken.slice(0, -1).toLowerCase();
    if (SEARCH_SYNTAX_KEYS.includes(key)) {
      return { key, partial: '' };
    }
  }
  return null;
}

export const SYNTAX_KEY_OPTIONS: Record<string, { label: string; values: string[] }> = {
  status: {
    label: '状态',
    values: ['open', 'todo', 'in_progress', 'done', 'blocked', 'pending_review'],
  },
  s: {
    label: '状态',
    values: ['open', 'todo', 'in_progress', 'done', 'blocked', 'pending_review'],
  },
  priority: {
    label: '优先级',
    values: ['critical', 'high', 'medium', 'low'],
  },
  p: {
    label: '优先级',
    values: ['critical', 'high', 'medium', 'low'],
  },
  assignee: {
    label: '指派人',
    values: ['me'],
  },
  a: {
    label: '指派人',
    values: ['me'],
  },
  type: {
    label: '类型',
    values: ['task', 'requirement', 'project', 'wiki', 'discussion', 'epic', 'file'],
  },
  t: {
    label: '类型',
    values: ['task', 'requirement', 'project', 'wiki', 'discussion', 'epic', 'file'],
  },
  label: {
    label: '标签',
    values: [],
  },
  l: {
    label: '标签',
    values: [],
  },
  project: {
    label: '项目',
    values: [],
  },
};
