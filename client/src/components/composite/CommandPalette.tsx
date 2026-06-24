import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import HighlightText from '@/components/ui/HighlightText';
import { Spin, Typography, Tag } from 'antd';
import {
  SearchOutlined, ClockCircleOutlined, ProjectOutlined,
  FileTextOutlined, BookOutlined, PaperClipOutlined,
  MessageOutlined, ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getStatusConfig } from '@/constants/status';
import useAuthStore from '@/stores/authStore';
import useThemeStore from '@/stores/themeStore';
import {
  buildNavigationCommands,
  buildActionCommands,
  matchCommand,
  scoreCommand,
  getRecentCommandIds,
  addRecentCommandId,
  COMMAND_SECTIONS,
  type CommandItem,
  type CommandSection,
} from './commandRegistry';
import { getRecentVisits } from '@/hooks/useRecentVisits';

const { Text } = Typography;

type SearchEntityType = 'task' | 'project' | 'requirement' | 'wiki' | 'file' | 'discussion' | 'epic';

interface SearchResult {
  id: string;
  title: string;
  status?: string;
  priority?: string;
  projectName?: string;
  projectId?: string;
  type: SearchEntityType;
  updatedAt?: string;
  mimeType?: string;
  size?: number;
  content?: string;
}

const ENTITY_CONFIG: Record<SearchEntityType, { label: string; icon: React.ReactNode; color: string; route: (id: string, projectId?: string) => string }> = {
  task: { label: '任务', icon: <ProjectOutlined />, color: '#0891b2', route: (id) => `/scheduling?taskId=${id}` },
  project: { label: '项目', icon: <ProjectOutlined />, color: '#9333ea', route: (id) => `/projects/${id}` },
  requirement: { label: '需求', icon: <FileTextOutlined />, color: '#13c2c2', route: (id) => `/requirements?reqId=${id}` },
  wiki: { label: 'Wiki', icon: <BookOutlined />, color: '#52c41a', route: (id, projectId) => `/projects/${projectId}/wiki/${id}` },
  file: { label: '文件', icon: <PaperClipOutlined />, color: '#fa8c16', route: (id, projectId) => `/projects/${projectId}/files` },
  discussion: { label: '讨论', icon: <MessageOutlined />, color: '#eb2f96', route: (id, projectId) => `/projects/${projectId}/discussions/${id}` },
  epic: { label: 'Epic', icon: <ThunderboltOutlined />, color: '#faad14', route: (id, projectId) => `/projects/${projectId}?tab=epics` },
};

const SEARCH_HISTORY_KEY = 'command-palette-search-history';
const MAX_HISTORY = 8;

function getSearchHistory(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]');
  } catch { return []; }
}

function addSearchHistory(keyword: string) {
  if (!keyword.trim()) return;
  const history = getSearchHistory().filter((h) => h !== keyword.trim());
  history.unshift(keyword.trim());
  localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
}

function clearSearchHistory() {
  localStorage.removeItem(SEARCH_HISTORY_KEY);
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenShortcutHelp: () => void;
  onOpenQuickCreate?: (type: 'task' | 'requirement') => void;
}

export default function CommandPalette({ open, onClose, onOpenShortcutHelp, onOpenQuickCreate }: CommandPaletteProps) {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const currentTheme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedQuery(query), 200);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const { data: searchResults, isLoading: searchLoading } = useQuery({
    queryKey: ['command-palette-search', debouncedQuery],
    queryFn: async () => {
      if (!debouncedQuery.trim()) return [] as SearchResult[];
      const res = await api.get<ApiResponse<Record<string, unknown[]>>>('/api/search', {
        params: { q: debouncedQuery, type: 'all' },
      });
      const raw = res.data.data || {};
      const results: SearchResult[] = [];

      const entityMappings: Array<{ key: string; type: SearchEntityType; titleField: string }> = [
        { key: 'tasks', type: 'task', titleField: 'title' },
        { key: 'projects', type: 'project', titleField: 'name' },
        { key: 'requirements', type: 'requirement', titleField: 'title' },
        { key: 'wikiPages', type: 'wiki', titleField: 'title' },
        { key: 'files', type: 'file', titleField: 'originalName' },
        { key: 'discussions', type: 'discussion', titleField: 'title' },
        { key: 'epics', type: 'epic', titleField: 'title' },
      ];

      for (const mapping of entityMappings) {
        const items = (raw[mapping.key] || []) as Record<string, unknown>[];
        for (const item of items) {
          results.push({
            id: item.id as string,
            title: (item[mapping.titleField] as string) || '',
            status: item.status as string | undefined,
            priority: item.priority as string | undefined,
            projectName: item.projectName as string | undefined,
            projectId: item.projectId as string | undefined,
            type: mapping.type,
            updatedAt: (item.updatedAt || item.createdAt) as string | undefined,
            mimeType: item.mimeType as string | undefined,
            size: item.size as number | undefined,
            content: item.content as string | undefined,
          });
        }
      }

      return results;
    },
    enabled: debouncedQuery.trim().length > 0,
  });

  const allCommands = useMemo(() => {
    const navCommands = buildNavigationCommands(navigate);
    const actCommands = buildActionCommands(navigate, toggleTheme, currentTheme, onOpenShortcutHelp, () => { logout(); navigate('/login'); }, onOpenQuickCreate);
    return [...navCommands, ...actCommands];
  }, [navigate, toggleTheme, currentTheme, onOpenShortcutHelp, logout, onOpenQuickCreate]);

  const filteredCommands = useMemo(() => {
    if (!query.trim()) return allCommands;
    return allCommands
      .filter((cmd) => matchCommand(cmd, query))
      .sort((a, b) => scoreCommand(b, query) - scoreCommand(a, query));
  }, [allCommands, query]);

  const searchCommandItems = useMemo<CommandItem[]>(() => {
    if (!searchResults?.length) return [];
    return searchResults.map((r) => {
      const cfg = ENTITY_CONFIG[r.type];
      return {
        id: `search-${r.type}-${r.id}`,
        label: r.title,
        section: 'search' as CommandSection,
        icon: cfg.icon,
        keywords: [cfg.label, r.projectName || '', r.status || ''],
        action: () => {
          addSearchHistory(debouncedQuery);
          navigate(cfg.route(r.id, r.projectId));
        },
      };
    });
  }, [searchResults, navigate, debouncedQuery]);

  const recentIds = useMemo(() => getRecentCommandIds(), [open]);
  const recentCommands = useMemo(() => {
    if (query.trim()) return [];
    return recentIds
      .map((id) => allCommands.find((c) => c.id === id))
      .filter(Boolean) as CommandItem[];
  }, [recentIds, allCommands, query]);

  const searchHistory = useMemo(() => {
    if (query.trim()) return [];
    return getSearchHistory();
  }, [query, open]);

  const displayItems = useMemo(() => {
    if (query.trim() && searchCommandItems.length > 0) {
      return [...searchCommandItems, ...filteredCommands];
    }
    return filteredCommands;
  }, [query, searchCommandItems, filteredCommands]);

  const recentVisitItems = useMemo(() => {
    if (query.trim()) return [];
    const visits = getRecentVisits().slice(0, 5);
    return visits.map((v) => ({
      id: `visit-${v.path}`,
      label: v.title,
      section: 'recentVisits' as CommandSection,
      icon: <ClockCircleOutlined />,
      keywords: [v.title, v.path],
      action: () => navigate(v.path),
    }));
  }, [query, open, navigate]);

  const groupedItems = useMemo(() => {
    const groups: Record<string, CommandItem[]> = {};

    if (!query.trim() && recentCommands.length > 0) {
      groups['recent'] = recentCommands;
    }

    if (!query.trim() && recentVisitItems.length > 0) {
      groups['recentVisits'] = recentVisitItems;
    }

    if (query.trim() && searchCommandItems.length > 0) {
      groups['search'] = searchCommandItems;
    }

    for (const cmd of filteredCommands) {
      if (!groups[cmd.section]) groups[cmd.section] = [];
      groups[cmd.section].push(cmd);
    }

    const sortedKeys = Object.keys(groups).sort((a, b) => {
      if (a === 'recent') return -1;
      if (b === 'recent') return 1;
      if (a === 'recentVisits') return -1;
      if (b === 'recentVisits') return 1;
      if (a === 'search') return -1;
      if (b === 'search') return 1;
      const sa = COMMAND_SECTIONS.find((s) => s.key === a);
      const sb = COMMAND_SECTIONS.find((s) => s.key === b);
      return (sa?.order ?? 99) - (sb?.order ?? 99);
    });

    const result: Array<{ key: string; label: string; icon: React.ReactNode; items: CommandItem[] }> = [];
    for (const key of sortedKeys) {
      const section = COMMAND_SECTIONS.find((s) => s.key === key);
      let label: string;
      let icon: React.ReactNode;
      if (key === 'recent') {
        label = '最近使用';
        icon = <ClockCircleOutlined />;
      } else if (key === 'recentVisits') {
        label = '最近访问';
        icon = <ClockCircleOutlined />;
      } else if (key === 'search') {
        label = '搜索结果';
        icon = <SearchOutlined />;
      } else {
        label = section?.label || key;
        icon = section?.labelIcon || <SearchOutlined />;
      }
      result.push({ key, label, icon, items: groups[key] });
    }

    return result;
  }, [displayItems, filteredCommands, recentCommands, recentVisitItems, searchCommandItems, query]);

  const flatItems = useMemo(() => {
    return groupedItems.flatMap((g) => g.items);
  }, [groupedItems]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (selectedIndex >= flatItems.length) {
      setSelectedIndex(Math.max(0, flatItems.length - 1));
    }
  }, [flatItems.length, selectedIndex]);

  const executeCommand = useCallback((cmd: CommandItem) => {
    addRecentCommandId(cmd.id);
    cmd.action();
    onClose();
  }, [onClose]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(flatItems.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev <= 0 ? Math.max(flatItems.length - 1, 0) : prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = flatItems[selectedIndex];
      if (cmd) executeCommand(cmd);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  }, [flatItems, selectedIndex, executeCommand, onClose]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      const el = listRef.current?.querySelector(`[data-index="${selectedIndex}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedIndex, open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  const searchResultMeta = (r: SearchResult) => {
    const cfg = ENTITY_CONFIG[r.type];
    const parts: React.ReactNode[] = [];

    parts.push(
      <Tag key="type" style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', borderRadius: 3, border: `1px solid ${cfg.color}33`, color: cfg.color, background: `${cfg.color}0D`, margin: 0 }}>
        {cfg.label}
      </Tag>
    );

    if (r.status) {
      const statusCfg = getStatusConfig(r.status);
      parts.push(
        <Tag key="status" style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', borderRadius: 3, margin: 0, border: `1px solid ${statusCfg?.color || '#8c8c8c'}33`, color: statusCfg?.color || '#8c8c8c', background: `${statusCfg?.color || '#8c8c8c'}0D` }}>
          {statusCfg?.label || r.status}
        </Tag>
      );
    }

    if (r.projectName) {
      parts.push(
        <span key="project" style={{ fontSize: 11, color: 'var(--color-text-quaternary, #bfbfbf)' }}>
          {r.projectName}
        </span>
      );
    }

    if (r.type === 'file' && r.size) {
      parts.push(
        <span key="size" style={{ fontSize: 11, color: 'var(--color-text-quaternary, #bfbfbf)' }}>
          {formatFileSize(r.size)}
        </span>
      );
    }

    return parts;
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '15vh',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(4px)',
        }}
      />
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 640,
          maxHeight: '70vh',
          background: 'var(--color-bg-elevated, #ffffff)',
          borderRadius: 16,
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.05)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'commandPaletteIn 0.15s ease-out',
        }}
        onKeyDown={handleKeyDown}
      >
        <style>{`
          @keyframes commandPaletteIn {
            from { opacity: 0; transform: scale(0.96) translateY(-8px); }
            to { opacity: 1; transform: scale(1) translateY(0); }
          }
          .cmd-item:hover, .cmd-item-active {
            background: var(--color-primary-bg, #e6f4ff) !important;
          }
          .cmd-item-active .cmd-shortcut {
            color: var(--color-primary, #0891b2) !important;
          }
        `}</style>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '12px 16px',
            borderBottom: '1px solid var(--color-border-secondary, #f0f0f0)',
            gap: 12,
          }}
        >
          {searchLoading ? (
            <Spin size="small" />
          ) : (
            <SearchOutlined style={{ color: 'var(--color-text-tertiary, #8c8c8c)', fontSize: 18 }} />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索任务、需求、项目、Wiki、文件、讨论、Epic..."
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              fontSize: 16,
              background: 'transparent',
              color: 'var(--color-text, #1f1f1f)',
              fontFamily: 'inherit',
            }}
          />
          <kbd
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '2px 8px',
              fontSize: 12,
              fontFamily: 'inherit',
              color: 'var(--color-text-tertiary, #8c8c8c)',
              background: 'var(--color-fill-quaternary, #fafafa)',
              border: '1px solid var(--color-border, #d9d9d9)',
              borderRadius: 6,
              lineHeight: '20px',
              whiteSpace: 'nowrap',
            }}
          >
            ESC
          </kbd>
        </div>

        <div
          ref={listRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '8px 0',
          }}
        >
          {!query.trim() && searchHistory.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '8px 16px 4px', fontSize: 11, fontWeight: 600,
                color: 'var(--color-text-tertiary, #8c8c8c)', textTransform: 'uppercase', letterSpacing: 0.5,
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ClockCircleOutlined style={{ fontSize: 12 }} />
                  搜索历史
                </span>
                <span
                  style={{ cursor: 'pointer', fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}
                  onClick={(e) => { e.stopPropagation(); clearSearchHistory(); setQuery(''); }}
                >
                  清除
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '4px 16px' }}>
                {searchHistory.map((keyword) => (
                  <Tag
                    key={keyword}
                    style={{ cursor: 'pointer', borderRadius: 12, margin: 0, fontSize: 12 }}
                    onClick={() => setQuery(keyword)}
                  >
                    {keyword}
                  </Tag>
                ))}
              </div>
            </div>
          )}

          {groupedItems.length === 0 && query.trim() && !searchLoading && (
            <div style={{ padding: '32px 16px', textAlign: 'center' }}>
              <Text type="secondary" style={{ fontSize: 14 }}>
                未找到匹配「{query}」的结果
              </Text>
              <div style={{ marginTop: 8 }}>
                <Text
                  style={{ fontSize: 13, color: 'var(--color-primary, #0891b2)', cursor: 'pointer' }}
                  onClick={() => { navigate(`/search?q=${encodeURIComponent(query)}`); onClose(); }}
                >
                  在搜索页面中查看更多结果 →
                </Text>
              </div>
            </div>
          )}

          {!query.trim() && groupedItems.length === 0 && searchHistory.length === 0 && (
            <div style={{ padding: '32px 16px', textAlign: 'center' }}>
              <Text type="secondary" style={{ fontSize: 14 }}>
                输入关键词开始搜索或执行命令
              </Text>
            </div>
          )}

          {groupedItems.map((group) => {
            let globalIdx = 0;
            for (const g of groupedItems) {
              if (g.key === group.key) break;
              globalIdx += g.items.length;
            }

            return (
              <div key={group.key}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 16px 4px',
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'var(--color-text-tertiary, #8c8c8c)',
                    textTransform: 'uppercase',
                    letterSpacing: 0.5,
                  }}
                >
                  {React.cloneElement(group.icon as React.ReactElement, {
                    style: { fontSize: 12 },
                  })}
                  {group.label}
                  {group.key === 'search' && searchResults && (
                    <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
                      ({searchResults.length} 条)
                    </span>
                  )}
                </div>

                {group.items.map((cmd, i) => {
                  const idx = globalIdx + i;
                  const isActive = idx === selectedIndex;
                  const searchResult = cmd.id.startsWith('search-') ? searchResults?.find((r) => `search-${r.type}-${r.id}` === cmd.id) : null;

                  return (
                    <div
                      key={cmd.id}
                      data-index={idx}
                      className={isActive ? 'cmd-item cmd-item-active' : 'cmd-item'}
                      onClick={() => executeCommand(cmd)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '8px 16px',
                        margin: '0 8px',
                        borderRadius: 8,
                        cursor: 'pointer',
                        background: isActive
                          ? 'var(--color-primary-bg, #e6f4ff)'
                          : 'transparent',
                        transition: 'background 0.1s',
                      }}
                    >
                      {cmd.icon && (
                        <span style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          background: isActive
                            ? 'var(--color-primary, #0891b2)'
                            : searchResult ? `${ENTITY_CONFIG[searchResult.type]?.color || '#8c8c8c'}15` : 'var(--color-fill-quaternary, #fafafa)',
                          color: isActive ? '#fff' : searchResult ? (ENTITY_CONFIG[searchResult.type]?.color || '#8c8c8c') : 'var(--color-text-secondary, #595959)',
                          fontSize: 14,
                          flexShrink: 0,
                          transition: 'all 0.1s',
                        }}>
                          {cmd.icon}
                        </span>
                      )}
                      <span style={{
                        flex: 1,
                        fontSize: 14,
                        color: 'var(--color-text, #1f1f1f)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {searchResult ? <HighlightText text={searchResult.title} highlight={debouncedQuery} /> : cmd.label}
                      </span>
                      {searchResult && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                          {searchResultMeta(searchResult)}
                        </span>
                      )}
                      {cmd.shortcut && !searchResult && (
                        <kbd className="cmd-shortcut" style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '2px 6px',
                          fontSize: 11,
                          fontFamily: 'inherit',
                          color: isActive
                            ? 'var(--color-primary, #0891b2)'
                            : 'var(--color-text-quaternary, #bfbfbf)',
                          background: 'var(--color-fill-quaternary, #fafafa)',
                          border: '1px solid var(--color-border, #d9d9d9)',
                          borderRadius: 4,
                          lineHeight: '18px',
                          whiteSpace: 'nowrap',
                          transition: 'color 0.1s',
                        }}>
                          {cmd.shortcut}
                        </kbd>
                      )}
                      {!searchResult && cmd.id.startsWith('search-') && (
                        <span style={{
                          fontSize: 11,
                          color: 'var(--color-text-quaternary, #bfbfbf)',
                          flexShrink: 0,
                        }}>
                          {cmd.keywords?.[0] as string || ''}
                        </span>
                      )}
                    </div>
                  );
                })}

                {group.key === 'search' && searchResults && searchResults.length > 0 && (
                  <div
                    style={{
                      padding: '4px 16px 4px 56px',
                      cursor: 'pointer',
                    }}
                    onClick={() => { navigate(`/search?q=${encodeURIComponent(debouncedQuery)}`); onClose(); }}
                    onMouseEnter={() => setSelectedIndex(-1)}
                  >
                    <Text style={{ fontSize: 12, color: 'var(--color-primary, #0891b2)' }}>
                      查看更多搜索结果 →
                    </Text>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 16px',
            borderTop: '1px solid var(--color-border-secondary, #f0f0f0)',
            fontSize: 11,
            color: 'var(--color-text-quaternary, #bfbfbf)',
          }}
        >
          <div style={{ display: 'flex', gap: 16 }}>
            <span>
              <kbd style={{ padding: '1px 4px', background: 'var(--color-fill-quaternary, #fafafa)', border: '1px solid var(--color-border, #d9d9d9)', borderRadius: 3, fontSize: 10 }}>↑↓</kbd> 导航
            </span>
            <span>
              <kbd style={{ padding: '1px 4px', background: 'var(--color-fill-quaternary, #fafafa)', border: '1px solid var(--color-border, #d9d9d9)', borderRadius: 3, fontSize: 10 }}>↵</kbd> 执行
            </span>
            <span>
              <kbd style={{ padding: '1px 4px', background: 'var(--color-fill-quaternary, #fafafa)', border: '1px solid var(--color-border, #d9d9d9)', borderRadius: 3, fontSize: 10 }}>Esc</kbd> 关闭
            </span>
          </div>
          <span>支持拼音首字母搜索 · 7 种实体</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
