import { useState, useCallback, useMemo, useEffect, useRef, type FC } from 'react';
import HighlightText from '@/components/ui/HighlightText';
import {
  Card, Input, Tabs, Typography, Tag, Empty, Space, Spin, Avatar,
  Select, Row, Col, Divider, Button, Modal,
} from 'antd';
import {
  SearchOutlined, ProjectOutlined, FileTextOutlined, ClockCircleOutlined,
  ReadOutlined, FileOutlined, UserOutlined, MessageOutlined, HighlightOutlined,
  FilterOutlined, HistoryOutlined, CloseOutlined, EnterOutlined, QuestionCircleOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import dayjs from 'dayjs';
import { parseSearchQuery, getSearchSyntaxHelp } from '@/utils/searchSyntax';

const { Title, Text } = Typography;

interface SearchResult {
  projects: Array<{
    id: string; name: string; description: string | null; status: string;
    updatedAt: string; taskCount: number; requirementCount: number; memberCount: number;
  }>;
  tasks: Array<{
    id: string; title: string; description: string | null; status: string;
    priority: string; projectId: string; projectName: string; assigneeName: string; updatedAt: string;
  }>;
  requirements: Array<{
    id: string; title: string; description: string | null; status: string;
    priority: string; projectId: string; projectName: string; updatedAt: string;
  }>;
  wikiPages: Array<{ id: string; title: string; content: string; projectId: string; projectName: string; updatedAt: string }>;
  files: Array<{ id: string; originalName: string; mimeType: string; size: number; projectId: string; projectName: string; updatedAt: string }>;
  discussions: Array<{ id: string; title: string; content: string; projectId: string; projectName: string; commentCount: number; updatedAt: string }>;
  epics: Array<{ id: string; title: string; description: string; status: string; projectId: string; projectName: string; updatedAt: string }>;
}

interface SearchSuggestion {
  id: string;
  type: 'project' | 'task';
  title: string;
  status: string;
  projectName: string;
}

const ENTITY_CONFIG: Record<string, { icon: React.ReactNode; color: string; bgColor: string; label: string; route: string }> = {
  project: { icon: <ProjectOutlined />, color: '#0891b2', bgColor: 'var(--color-bg-blue)', label: '项目', route: '/projects' },
  task: { icon: <ClockCircleOutlined />, color: '#52c41a', bgColor: 'var(--color-bg-green)', label: '任务', route: '/scheduling' },
  requirement: { icon: <FileTextOutlined />, color: '#fa8c16', bgColor: 'var(--color-bg-orange)', label: '需求', route: '/requirements' },
  wiki: { icon: <ReadOutlined />, color: '#13c2c2', bgColor: 'var(--color-bg-cyan)', label: 'Wiki', route: '/wiki' },
  file: { icon: <FileOutlined />, color: '#9333ea', bgColor: 'var(--color-bg-purple)', label: '文件', route: '/files' },
  discussion: { icon: <MessageOutlined />, color: '#eb2f96', bgColor: 'var(--color-bg-magenta)', label: '讨论', route: '/discussions' },
  epic: { icon: <HighlightOutlined />, color: '#fa541c', bgColor: '#fff2e8', label: 'Epic', route: '/epics' },
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  todo: { label: '待办', color: 'default' },
  in_progress: { label: '进行中', color: 'processing' },
  done: { label: '已完成', color: 'success' },
  blocked: { label: '已阻塞', color: 'error' },
  pending_review: { label: '待审核', color: 'warning' },
  active: { label: '进行中', color: 'processing' },
  completed: { label: '已完成', color: 'success' },
  on_hold: { label: '已暂停', color: 'warning' },
};

const PRIORITY_LABELS: Record<string, { label: string; color: string }> = {
  critical: { label: '紧急', color: '#ff4d4f' },
  high: { label: '高', color: '#ff7a45' },
  medium: { label: '中', color: '#faad14' },
  low: { label: '低', color: '#52c41a' },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const SearchResultPage: FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [activeTab, setActiveTab] = useState('all');
  const [filterProject, setFilterProject] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterPriority, setFilterPriority] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(-1);
  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('search-history') || '[]');
    } catch { return []; }
  });
  const inputRef = useRef<any>(null);
  const _resultsRef = useRef<HTMLDivElement>(null);

  const searchQuery = searchParams.get('q') || '';

  useEffect(() => {
    if (searchQuery && !searchHistory.includes(searchQuery)) {
      const newHistory = [searchQuery, ...searchHistory].slice(0, 8);
      setSearchHistory(newHistory);
      localStorage.setItem('search-history', JSON.stringify(newHistory));
    }
  }, [searchQuery]);

  const { data: suggestions } = useQuery({
    queryKey: ['search-suggestions', query],
    queryFn: async () => {
      if (query.trim().length < 2) return [];
      const res = await api.get<ApiResponse<SearchSuggestion[]>>('/api/search/suggestions', { params: { q: query } });
      return extractDataWithDefault(res, [] as SearchSuggestion[]);
    },
    enabled: query.trim().length >= 2 && query !== searchQuery,
    staleTime: 10000,
  });

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['search', searchQuery, filterProject, filterStatus, filterPriority],
    queryFn: async () => {
      if (!searchQuery.trim()) return null;
      const { filters } = parseSearchQuery(searchQuery);
      const params: Record<string, string> = { q: searchQuery };
      if (filterProject || filters.project) params.projectId = filterProject || filters.project;
      if (filterStatus || filters.status || filters.s) params.status = filterStatus || filters.status || filters.s;
      if (filterPriority || filters.priority || filters.p) params.priority = filterPriority || filters.priority || filters.p;
      if (filters.assignee || filters.a) params.assignee = filters.assignee || filters.a;
      if (filters.type || filters.t) params.type = filters.type || filters.t;
      if (filters.label || filters.l) params.label = filters.label || filters.l;
      const res = await api.get<ApiResponse<SearchResult>>('/api/search', { params });
      return extractDataWithDefault(res, null as SearchResult | null);
    },
    enabled: searchQuery.trim().length > 0,
  });

  const { data: userProjects = [] } = useQuery({
    queryKey: ['search-filter-projects'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<any[]>>('/api/projects', { params: { pageSize: 100 } });
      const d = extractDataWithDefault(res, { items: [] as any[] });
      return (d as any)?.items || [];
    },
    staleTime: 120000,
  });

  const results = data;
  const totalResults = results
    ? (results.projects?.length || 0) + (results.tasks?.length || 0) + (results.requirements?.length || 0) + (results.wikiPages?.length || 0) + (results.files?.length || 0) + (results.discussions?.length || 0) + (results.epics?.length || 0)
    : 0;

  const handleSearch = useCallback((value?: string) => {
    const q = value ?? query;
    if (q.trim()) {
      setSearchParams({ q: q.trim() });
      setSelectedIdx(-1);
    }
  }, [query, setSearchParams]);

  const clearHistory = useCallback(() => {
    setSearchHistory([]);
    localStorage.removeItem('search-history');
  }, []);

  const removeHistoryItem = useCallback((item: string) => {
    const newHistory = searchHistory.filter((h) => h !== item);
    setSearchHistory(newHistory);
    localStorage.setItem('search-history', JSON.stringify(newHistory));
  }, [searchHistory]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((prev) => {
          const max = totalResults > 0 ? Math.min(totalResults, 20) - 1 : -1;
          if (e.key === 'ArrowDown') return prev >= max ? max : prev + 1;
          return prev <= 0 ? 0 : prev - 1;
        });
      }
      if (e.key === 'Enter' && selectedIdx >= 0) {
        e.preventDefault();
        const allItems = document.querySelectorAll('[data-search-result]');
        (allItems[selectedIdx] as HTMLElement)?.click();
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        const target = e.target as HTMLElement;
        if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
          e.preventDefault();
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [selectedIdx, totalResults]);

  const renderResultCard = (
    item: any,
    type: string,
    idx: number,
    onClick: () => void,
    extra?: React.ReactNode,
  ) => {
    const cfg = ENTITY_CONFIG[type];
    const statusCfg = STATUS_LABELS[item.status];
    return (
      <div
        data-search-result
        className={`search-result-item ${selectedIdx === idx ? 'search-result-item--selected' : ''}`}
        style={{
          cursor: 'pointer',
          padding: '12px 16px',
          borderBottom: '1px solid #f5f5f5',
          borderLeft: `3px solid ${cfg.color}`,
          background: selectedIdx === idx ? 'var(--color-bg-blue-light)' : 'transparent',
          transition: 'background 0.15s ease, border-color 0.15s ease',
          borderRadius: 4,
          marginBottom: 4,
        }}
        onClick={onClick}
        onMouseEnter={() => setSelectedIdx(idx)}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <Avatar
            icon={cfg.icon}
            size={36}
            style={{ backgroundColor: cfg.bgColor, color: cfg.color, flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>
              <HighlightText text={item.title || item.name || item.originalName} highlight={searchQuery} />
            </div>
            <Space wrap size={4}>
              <Tag color={cfg.color} style={{ fontSize: 11 }}>{cfg.label}</Tag>
              {statusCfg && <Tag color={statusCfg.color} style={{ fontSize: 11 }}>{statusCfg.label}</Tag>}
              {item.priority && PRIORITY_LABELS[item.priority] && (
                <Tag color={PRIORITY_LABELS[item.priority].color} style={{ fontSize: 11 }}>
                  {PRIORITY_LABELS[item.priority].label}
                </Tag>
              )}
              {item.projectName && <Tag style={{ fontSize: 11 }}>{item.projectName}</Tag>}
              {item.assigneeName && (
                <Space size={4}>
                  <UserOutlined style={{ fontSize: 11, color: '#8c8c8c' }} />
                  <Text type="secondary" style={{ fontSize: 11 }}>{item.assigneeName}</Text>
                </Space>
              )}
              {item.commentCount !== undefined && item.commentCount > 0 && (
                <Text type="secondary" style={{ fontSize: 11 }}>{item.commentCount} 评论</Text>
              )}
              {item.size !== undefined && (
                <Text type="secondary" style={{ fontSize: 11 }}>{formatFileSize(item.size)}</Text>
              )}
            </Space>
            {item.description && (
              <div style={{ marginTop: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                  <HighlightText text={item.description.substring(0, 120)} highlight={searchQuery} />
                </Text>
              </div>
            )}
            {item.content && !item.description && (
              <div style={{ marginTop: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                  <HighlightText text={item.content.substring(0, 120)} highlight={searchQuery} />
                </Text>
              </div>
            )}
          </div>
          <div style={{ flexShrink: 0, textAlign: 'right' }}>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {dayjs(item.updatedAt || item.createdAt).format('MM-DD HH:mm')}
            </Text>
            {extra}
          </div>
        </div>
      </div>
    );
  };

  let globalIdx = -1;

  const buildResultItems = (type: string, items: any[], routeBuilder: (item: any) => string) => {
    return items.map((item) => {
      globalIdx++;
      const idx = globalIdx;
      return renderResultCard(item, type, idx, () => navigate(routeBuilder(item)));
    });
  };

  const tabItems = useMemo(() => {
    globalIdx = -1;
    return [
      {
        key: 'all',
        label: `全部 (${totalResults})`,
        children: (
          <div>
            {results?.projects?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <ProjectOutlined style={{ color: ENTITY_CONFIG.project.color }} />
                  <Text strong>项目</Text>
                  <Tag color="blue">{results.projects.length}</Tag>
                </div>
                {buildResultItems('project', results.projects.slice(0, 3), (p) => `/projects/${p.id}`)}
              </div>
            )}
            {results?.tasks?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <ClockCircleOutlined style={{ color: ENTITY_CONFIG.task.color }} />
                  <Text strong>任务</Text>
                  <Tag color="green">{results.tasks.length}</Tag>
                </div>
                {buildResultItems('task', results.tasks.slice(0, 5), (t) => `/projects/${t.projectId}`)}
              </div>
            )}
            {results?.requirements?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <FileTextOutlined style={{ color: ENTITY_CONFIG.requirement.color }} />
                  <Text strong>需求</Text>
                  <Tag color="orange">{results.requirements.length}</Tag>
                </div>
                {buildResultItems('requirement', results.requirements.slice(0, 5), (r) => `/projects/${r.projectId}`)}
              </div>
            )}
            {results?.wikiPages?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <ReadOutlined style={{ color: ENTITY_CONFIG.wiki.color }} />
                  <Text strong>Wiki</Text>
                  <Tag color="cyan">{results.wikiPages.length}</Tag>
                </div>
                {buildResultItems('wiki', results.wikiPages.slice(0, 3), () => '/wiki')}
              </div>
            )}
            {results?.files?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <FileOutlined style={{ color: ENTITY_CONFIG.file.color }} />
                  <Text strong>文件</Text>
                  <Tag color="purple">{results.files.length}</Tag>
                </div>
                {buildResultItems('file', results.files.slice(0, 3), () => '/files')}
              </div>
            )}
            {results?.discussions?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <MessageOutlined style={{ color: ENTITY_CONFIG.discussion.color }} />
                  <Text strong>讨论</Text>
                  <Tag color="magenta">{results.discussions.length}</Tag>
                </div>
                {buildResultItems('discussion', results.discussions.slice(0, 3), (d) => `/discussions/${d.id}`)}
              </div>
            )}
            {results?.epics?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <HighlightOutlined style={{ color: ENTITY_CONFIG.epic.color }} />
                  <Text strong>Epic</Text>
                  <Tag color="volcano">{results.epics.length}</Tag>
                </div>
                {buildResultItems('epic', results.epics.slice(0, 3), () => '/epics')}
              </div>
            )}
          </div>
        ),
      },
      ...[
        { key: 'projects', label: `项目 (${results?.projects?.length || 0})`, type: 'project', items: results?.projects || [], route: (p: any) => `/projects/${p.id}` },
        { key: 'tasks', label: `任务 (${results?.tasks?.length || 0})`, type: 'task', items: results?.tasks || [], route: (t: any) => `/projects/${t.projectId}` },
        { key: 'requirements', label: `需求 (${results?.requirements?.length || 0})`, type: 'requirement', items: results?.requirements || [], route: (r: any) => `/projects/${r.projectId}` },
        { key: 'wiki', label: `Wiki (${results?.wikiPages?.length || 0})`, type: 'wiki', items: results?.wikiPages || [], route: () => '/wiki' },
        { key: 'files', label: `文件 (${results?.files?.length || 0})`, type: 'file', items: results?.files || [], route: () => '/files' },
        { key: 'discussions', label: `讨论 (${results?.discussions?.length || 0})`, type: 'discussion', items: results?.discussions || [], route: (d: any) => `/discussions/${d.id}` },
        { key: 'epics', label: `Epic (${results?.epics?.length || 0})`, type: 'epic', items: results?.epics || [], route: () => '/epics' },
      ].map((tab) => ({
        key: tab.key,
        label: tab.label,
        children: tab.items.length === 0 ? (
          <Empty description={`未找到匹配的${ENTITY_CONFIG[tab.type]?.label || tab.key}`} image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <div>{buildResultItems(tab.type, tab.items, tab.route)}</div>
        ),
      })),
    ];
  }, [results, searchQuery, selectedIdx, navigate]);

  return (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      <Title level={3} style={{ marginBottom: 20 }}>
        <SearchOutlined style={{ marginRight: 8 }} />
        全局搜索
      </Title>

      <Card style={{ marginBottom: 20 }}>
        <div style={{ position: 'relative' }}>
          <Input.Search
            ref={inputRef}
            size="large"
            placeholder="搜索项目、任务、需求... (支持 status:open 等语法, 按 / 聚焦)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onSearch={handleSearch}
            loading={isFetching}
            enterButton
            autoFocus
          />
          {suggestions && suggestions.length > 0 && query !== searchQuery && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, right: 0,
              background: '#fff', border: '1px solid #e8e8e8', borderRadius: 8,
              boxShadow: '0 4px 12px rgba(0,0,0,0.1)', zIndex: 100, marginTop: 4,
              overflow: 'hidden',
            }}>
              {suggestions.map((s) => {
                const cfg = ENTITY_CONFIG[s.type];
                return (
                  <div
                    key={`${s.type}-${s.id}`}
                    style={{
                      padding: '8px 16px', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 8,
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#f5f5f5')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    onClick={() => {
                      setQuery(s.title);
                      handleSearch(s.title);
                    }}
                  >
                    <Avatar icon={cfg.icon} size={24} style={{ backgroundColor: cfg.bgColor, color: cfg.color }} />
                    <Text style={{ flex: 1 }} ellipsis>
                      <HighlightText text={s.title} highlight={query} />
                    </Text>
                    <Tag color={cfg.color} style={{ fontSize: 10 }}>{cfg.label}</Tag>
                    {s.projectName && <Text type="secondary" style={{ fontSize: 11 }}>{s.projectName}</Text>}
                    <EnterOutlined style={{ color: '#bfbfbf', fontSize: 12 }} />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {searchHistory.length > 0 && !searchQuery && (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Space size={4}>
                <HistoryOutlined style={{ color: '#8c8c8c' }} />
                <Text type="secondary" style={{ fontSize: 12 }}>搜索历史</Text>
              </Space>
              <Button type="text" size="small" icon={<CloseOutlined />} onClick={clearHistory}>清除</Button>
            </div>
            <Space wrap size={[8, 4]}>
              {searchHistory.map((h) => (
                <Tag
                  key={h}
                  style={{ cursor: 'pointer', fontSize: 12 }}
                  closable
                  onClose={(e) => { e.preventDefault(); removeHistoryItem(h); }}
                  onClick={() => { setQuery(h); handleSearch(h); }}
                >
                  {h}
                </Tag>
              ))}
            </Space>
          </div>
        )}

        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            <Button
              type="text"
              size="small"
              icon={<FilterOutlined />}
              onClick={() => setShowFilters(!showFilters)}
              style={{ color: showFilters ? '#0891b2' : undefined }}
            >
              高级筛选 {showFilters ? '▲' : '▼'}
            </Button>
            <Button
              type="text"
              size="small"
              icon={<QuestionCircleOutlined />}
              onClick={() => setShowSyntaxHelp(true)}
              style={{ color: '#8c8c8c' }}
            >
              搜索语法
            </Button>
          </Space>
          {searchQuery && totalResults > 0 && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              找到 {totalResults} 个结果 (耗时 {isFetching ? '...' : '<1s'})
            </Text>
          )}
        </div>

        {showFilters && (
          <div className="bg-subtle" style={{ marginTop: 12, padding: 12, borderRadius: 8 }}>
            <Row gutter={[12, 12]}>
              <Col xs={24} sm={8}>
                <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>项目</div>
                <Select
                  placeholder="全部项目"
                  allowClear
                  style={{ width: '100%' }}
                  value={filterProject || undefined}
                  onChange={setFilterProject}
                  options={userProjects.map((p: any) => ({ value: p.id, label: p.name }))}
                />
              </Col>
              <Col xs={24} sm={8}>
                <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>状态</div>
                <Select
                  placeholder="全部状态"
                  allowClear
                  style={{ width: '100%' }}
                  value={filterStatus || undefined}
                  onChange={setFilterStatus}
                  options={Object.entries(STATUS_LABELS).map(([value, { label }]) => ({ value, label }))}
                />
              </Col>
              <Col xs={24} sm={8}>
                <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>优先级</div>
                <Select
                  placeholder="全部优先级"
                  allowClear
                  style={{ width: '100%' }}
                  value={filterPriority || undefined}
                  onChange={setFilterPriority}
                  options={Object.entries(PRIORITY_LABELS).map(([value, { label }]) => ({ value, label }))}
                />
              </Col>
            </Row>
          </div>
        )}
      </Card>

      {searchQuery.trim().length === 0 ? (
        <Card>
          <Empty description="输入关键词开始搜索" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        </Card>
      ) : isLoading ? (
        <Card><Spin size="large" style={{ display: 'block', margin: '60px auto' }} /></Card>
      ) : totalResults === 0 ? (
        <Card>
          <Empty description={`未找到与 "${searchQuery}" 相关的结果`} />
        </Card>
      ) : (
        <Card>
          <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />
        </Card>
      )}

      <Modal
        title="搜索语法帮助"
        open={showSyntaxHelp}
        onCancel={() => setShowSyntaxHelp(false)}
        footer={<Button onClick={() => setShowSyntaxHelp(false)}>知道了</Button>}
        width={520}
      >
        <div style={{ marginBottom: 12 }}>
          <Text type="secondary" style={{ fontSize: 13 }}>
            在搜索框中使用 <Text code>key:value</Text> 语法可以快速筛选结果，支持以下筛选键：
          </Text>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {getSearchSyntaxHelp().map((item) => (
            <div
              key={item.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '8px 12px',
                background: '#fafafa',
                borderRadius: 6,
              }}
            >
              <Tag color="blue" style={{ minWidth: 90, textAlign: 'center', margin: 0, fontSize: 12 }}>
                {item.key}
              </Tag>
              <Text style={{ flex: 1, fontSize: 13 }}>{item.description}</Text>
              <Text code style={{ fontSize: 12 }}>{item.example}</Text>
            </div>
          ))}
        </div>
        <Divider style={{ marginTop: 16, marginRight: 0, marginBottom: 12, marginLeft: 0 }} />
        <div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            示例：<Text code>登录 status:open priority:high</Text> — 搜索标题/描述含&quot;登录&quot;且状态为待办、优先级为高的结果
          </Text>
        </div>
        <div style={{ marginTop: 8 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            使用双引号进行精确匹配：<Text code>&quot;用户登录&quot; status:done</Text>
          </Text>
        </div>
      </Modal>

      <style>{`
        .search-result-item:hover {
          background: var(--color-bg-blue-light) !important;
        }
        .search-result-item--selected {
          background: var(--color-bg-blue) !important;
          box-shadow: 0 0 0 2px #0891b233;
        }
      `}</style>
    </div>
  );
};

export default SearchResultPage;
