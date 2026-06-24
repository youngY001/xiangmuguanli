import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AutoComplete, Input, Tag, Typography, Space, Empty, Spin, Button } from 'antd';
import {
  SearchOutlined, ProjectOutlined, FileTextOutlined, CalendarOutlined,
  ClockCircleOutlined, ClearOutlined, EnterOutlined,
  MessageOutlined, FileOutlined, BugOutlined, RocketOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getStatusConfig } from '@/constants/status';
import { parseSearchQuery, detectSyntaxHint, SYNTAX_KEY_OPTIONS } from '@/utils/searchSyntax';

const { Text } = Typography;

const RECENT_SEARCH_KEY = 'pm_recent_searches';
const MAX_RECENT = 5;

const getRecentSearches = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_SEARCH_KEY) || '[]');
  } catch { return []; }
};

const addRecentSearch = (keyword: string) => {
  const recent = getRecentSearches().filter((s) => s !== keyword);
  recent.unshift(keyword);
  localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(recent.slice(0, MAX_RECENT)));
};

const ENTITY_ICONS: Record<string, React.ReactNode> = {
  task: <CalendarOutlined />,
  project: <ProjectOutlined />,
  requirement: <FileTextOutlined />,
  discussion: <MessageOutlined />,
  file: <FileOutlined />,
  defect: <BugOutlined />,
  sprint: <RocketOutlined />,
};

const ENTITY_COLORS: Record<string, string> = {
  task: '#0891b2',
  project: '#52c41a',
  requirement: '#fa8c16',
  discussion: '#9333ea',
  file: '#13c2c2',
  defect: '#ff4d4f',
  sprint: '#eb2f96',
};

const ENTITY_LABELS: Record<string, string> = {
  task: '任务',
  project: '项目',
  requirement: '需求',
  discussion: '讨论',
  file: '文件',
  defect: '缺陷',
  sprint: 'Sprint',
};

interface SuggestionItem {
  id: string;
  type: string;
  title: string;
  status?: string;
  projectName?: string;
}

interface SearchTask { id: string; title: string; status: string; projectName: string; }
interface SearchProject { id: string; name: string; status: string; }
interface SearchRequirement { id: string; title: string; status: string; projectName: string; }

interface SearchResults {
  tasks: SearchTask[];
  projects: SearchProject[];
  requirements: SearchRequirement[];
}

export default function GlobalSearch() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const inputRef = useRef<any>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedKeyword(keyword), 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [keyword]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const syntaxHint = useMemo(() => detectSyntaxHint(keyword), [keyword]);

  const { data: searchResults, isLoading } = useQuery({
    queryKey: ['global-search', debouncedKeyword],
    queryFn: async () => {
      if (!debouncedKeyword.trim()) return { tasks: [], projects: [], requirements: [] };
      const { filters } = parseSearchQuery(debouncedKeyword);
      const params: Record<string, string> = { q: debouncedKeyword, type: 'all' };
      if (filters.status || filters.s) params.status = filters.status || filters.s;
      if (filters.priority || filters.p) params.priority = filters.priority || filters.p;
      if (filters.assignee || filters.a) params.assignee = filters.assignee || filters.a;
      if (filters.type || filters.t) params.type = filters.type || filters.t;
      if (filters.label || filters.l) params.label = filters.label || filters.l;
      if (filters.project) params.projectId = filters.project;
      const res = await api.get<ApiResponse<SearchResults>>('/api/search', { params });
      return res.data.data;
    },
    enabled: debouncedKeyword.trim().length > 0,
  });

  const { data: suggestions = [] } = useQuery({
    queryKey: ['search-suggestions-global', debouncedKeyword],
    queryFn: async () => {
      if (!debouncedKeyword.trim() || debouncedKeyword.trim().length < 2) return [];
      const res = await api.get<ApiResponse<SuggestionItem[]>>('/api/search/suggestions', {
        params: { q: debouncedKeyword },
      });
      return res.data.data || [];
    },
    enabled: debouncedKeyword.trim().length >= 2,
  });

  const results = searchResults || { tasks: [], projects: [], requirements: [] };

  const handleSelect = useCallback((value: string) => {
    if (value.startsWith('recent:')) return;
    if (value.startsWith('group-')) return;
    if (value.startsWith('syntax-header')) return;
    if (value.startsWith('syntax:')) {
      const [, key, val] = value.split(':');
      const tokens = keyword.split(/\s+/);
      tokens[tokens.length - 1] = `${key}:${val}`;
      setKeyword(tokens.join(' ') + ' ');
      return;
    }
    if (value.startsWith('suggestion:')) {
      const [, type, id] = value.split(':');
      addRecentSearch(keyword);
      setOpen(false);
      setKeyword('');
      navigateToEntity(type, id);
      return;
    }
    const [type, id] = value.split(':');
    addRecentSearch(keyword);
    setOpen(false);
    setKeyword('');
    navigateToEntity(type, id);
  }, [navigate, keyword]);

  const navigateToEntity = (type: string, id: string) => {
    switch (type) {
      case 'task': navigate(`/scheduling?taskId=${id}`); break;
      case 'project': navigate(`/projects/${id}`); break;
      case 'requirement': navigate(`/requirements?reqId=${id}`); break;
      case 'discussion': navigate(`/discussions/${id}`); break;
      case 'file': navigate(`/files`); break;
      default: navigate(`/search?q=${id}`);
    }
  };

  const hasResults = results.tasks.length > 0 || results.projects.length > 0 || results.requirements.length > 0;
  const recentSearches = useMemo(() => getRecentSearches(), [open]);

  const allOptions: { value: string; label: React.ReactNode }[] = [];

  if (syntaxHint && SYNTAX_KEY_OPTIONS[syntaxHint.key]) {
    const optionConfig = SYNTAX_KEY_OPTIONS[syntaxHint.key];
    const filteredValues = optionConfig.values.filter(
      (v) => !syntaxHint.partial || v.toLowerCase().startsWith(syntaxHint.partial.toLowerCase())
    );
    if (filteredValues.length > 0 || syntaxHint.partial === '') {
      allOptions.push({
        value: 'syntax-header',
        label: (
          <div style={{ padding: '6px 12px' }}>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 500 }}>
              {optionConfig.label}筛选
            </Text>
          </div>
        ),
      });
      filteredValues.forEach((val) => {
        allOptions.push({
          value: `syntax:${syntaxHint.key}:${val}`,
          label: (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', cursor: 'pointer' }}>
              <Tag style={{ fontSize: 11, margin: 0 }}>{syntaxHint.key}:{val}</Tag>
              <Text style={{ fontSize: 13 }}>{val}</Text>
            </div>
          ),
        });
      });
    }
  }

  if (!debouncedKeyword.trim() && recentSearches.length > 0 && open) {
    allOptions.push({
      value: 'recent-header',
      label: (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 12px' }}>
          <Space size={6}>
            <ClockCircleOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 500 }}>最近搜索</Text>
          </Space>
          <Button
            type="text"
            size="small"
            icon={<ClearOutlined style={{ fontSize: 11 }} />}
            onClick={(e) => { e.stopPropagation(); localStorage.removeItem(RECENT_SEARCH_KEY); setKeyword(' '); setTimeout(() => setKeyword(''), 0); }}
            style={{ fontSize: 11, color: '#8c8c8c', padding: '0 4px', height: 20 }}
          >
            清除
          </Button>
        </div>
      ),
    });
    recentSearches.forEach((s) => {
      allOptions.push({
        value: `recent:${s}`,
        label: (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', cursor: 'pointer' }}>
            <ClockCircleOutlined style={{ color: '#bfbfbf', fontSize: 11 }} />
            <Text style={{ fontSize: 13 }}>{s}</Text>
          </div>
        ),
      });
    });
  }

  if (suggestions.length > 0 && debouncedKeyword.trim().length >= 2) {
    allOptions.push({
      value: 'suggestion-header',
      label: (
        <div style={{ padding: '6px 12px' }}>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 500 }}>搜索建议</Text>
        </div>
      ),
    });
    suggestions.slice(0, 5).forEach((s) => {
      const icon = ENTITY_ICONS[s.type] || <SearchOutlined />;
      const color = ENTITY_COLORS[s.type] || '#8c8c8c';
      const label = ENTITY_LABELS[s.type] || s.type;
      const statusCfg = s.status ? getStatusConfig(s.status) : null;
      allOptions.push({
        value: `suggestion:${s.type}:${s.id}`,
        label: (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 6 }}>
            <Space size={8}>
              <span style={{ color, fontSize: 14 }}>{icon}</span>
              <Text ellipsis style={{ maxWidth: 260, fontSize: 13 }}>{s.title}</Text>
              {statusCfg && <Tag color={statusCfg.color} style={{ fontSize: 10, lineHeight: '16px', margin: 0 }}>{statusCfg.label}</Tag>}
            </Space>
            <Space size={4}>
              <Tag style={{ fontSize: 10, lineHeight: '14px', margin: 0, color, border: `1px solid ${color}33`, background: `${color}0D` }}>{label}</Tag>
              {s.projectName && <Text type="secondary" style={{ fontSize: 11 }}>{s.projectName}</Text>}
            </Space>
          </div>
        ),
      });
    });
  }

  if (hasResults) {
    if (results.tasks.length > 0) {
      allOptions.push({
        value: 'group-tasks',
        label: (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', margin: '4px 0', fontWeight: 600, color: '#57534e', fontSize: 12 }}>
            <CalendarOutlined style={{ color: '#0891b2' }} />
            任务 ({results.tasks.length})
          </div>
        ),
      });
      results.tasks.forEach((t) => {
        const statusCfg = getStatusConfig(t.status);
        allOptions.push({
          value: `task:${t.id}`,
          label: (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', marginLeft: 4, borderRadius: 6 }}>
              <Space size={10}>
                <Text ellipsis style={{ maxWidth: 280, color: '#1c1917' }}>{t.title}</Text>
                {t.status && <Tag color={statusCfg.color} style={{ fontSize: 11, lineHeight: '18px', borderRadius: 4 }}>{statusCfg.label}</Tag>}
              </Space>
              <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap', marginLeft: 12, color: '#78716c' }}>{t.projectName}</Text>
            </div>
          ),
        });
      });
    }

    if (results.projects.length > 0) {
      allOptions.push({
        value: 'group-projects',
        label: (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', margin: '4px 0', fontWeight: 600, color: '#57534e', fontSize: 12 }}>
            <ProjectOutlined style={{ color: '#22c55e' }} />
            项目 ({results.projects.length})
          </div>
        ),
      });
      results.projects.forEach((p) => {
        const statusCfg = getStatusConfig(p.status);
        allOptions.push({
          value: `project:${p.id}`,
          label: (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', marginLeft: 4, borderRadius: 6 }}>
              <Space size={10}>
                <Text ellipsis style={{ maxWidth: 320, color: '#1c1917' }}>{p.name}</Text>
                {p.status && <Tag color={statusCfg.color} style={{ fontSize: 11, lineHeight: '18px', borderRadius: 4 }}>{statusCfg.label}</Tag>}
              </Space>
            </div>
          ),
        });
      });
    }

    if (results.requirements.length > 0) {
      allOptions.push({
        value: 'group-requirements',
        label: (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', margin: '4px 0', fontWeight: 600, color: '#57534e', fontSize: 12 }}>
            <FileTextOutlined style={{ color: '#f97316' }} />
            需求 ({results.requirements.length})
          </div>
        ),
      });
      results.requirements.forEach((r) => {
        const statusCfg = getStatusConfig(r.status);
        allOptions.push({
          value: `requirement:${r.id}`,
          label: (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', marginLeft: 4, borderRadius: 6 }}>
              <Space size={10}>
                <Text ellipsis style={{ maxWidth: 280, color: '#1c1917' }}>{r.title}</Text>
                {r.status && <Tag color={statusCfg.color} style={{ fontSize: 11, lineHeight: '18px', borderRadius: 4 }}>{statusCfg.label}</Tag>}
              </Space>
              <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap', marginLeft: 12, color: '#78716c' }}>{r.projectName}</Text>
            </div>
          ),
        });
      });
    }
  }

  if (debouncedKeyword.trim().length > 0 && hasResults) {
    allOptions.push({
      value: 'view-all',
      label: (
        <div
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '10px 12px', cursor: 'pointer', borderTop: '1px solid #f0f0f0' }}
          onClick={() => { addRecentSearch(keyword); navigate(`/search?q=${keyword}`); setOpen(false); setKeyword(''); }}
        >
          <SearchOutlined style={{ fontSize: 12 }} />
          <Text style={{ fontSize: 13 }}>查看所有「{keyword}」的搜索结果</Text>
          <EnterOutlined style={{ fontSize: 10, color: '#8c8c8c' }} />
        </div>
      ),
    });
  }

  const notFoundContent = debouncedKeyword.trim().length > 0 && !isLoading && !hasResults ? (
    <Empty description="未找到匹配结果" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ margin: '8px 0' }} />
  ) : undefined;

  return (
    <AutoComplete
      open={open}
      onOpenChange={setOpen}
      value={keyword}
      onChange={(val) => setKeyword(val)}
      onSelect={handleSelect}
      options={allOptions}
      notFoundContent={notFoundContent}
      style={{ width: '100%', maxWidth: 500 }}
      popupMatchSelectWidth={560}
      getPopupContainer={(trigger) => trigger.parentElement || document.body}
      className="global-search-input"
    >
      <Input
        ref={inputRef}
        prefix={isLoading ? <Spin size="small" style={{ color: '#78716c' }} /> : <SearchOutlined style={{ color: '#78716c' }} />}
        placeholder="搜索... (支持 status:open 等语法, Ctrl+K)"
        allowClear
        onPressEnter={() => {
          if (keyword.trim()) {
            addRecentSearch(keyword);
            navigate(`/search?q=${keyword}`);
            setOpen(false);
            setKeyword('');
          } else {
            setOpen(true);
          }
        }}
        style={{
          borderRadius: 8,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
        }}
      />
    </AutoComplete>
  );
}
