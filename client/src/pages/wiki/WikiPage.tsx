import React, { useState, useMemo, useCallback, useRef, lazy, Suspense, type FC, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Layout,
  Tree,
  Typography,
  Spin,
  Button,
  Space,
  Input,
  Modal,
  Dropdown,
  Breadcrumb,
  Card,
  Select,
  Tooltip,
  Tag,
  Drawer,
  Divider,
  Affix,
} from 'antd';
import type { MenuProps } from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  MoreOutlined,
  FileTextOutlined,
  HomeOutlined,
  ExclamationCircleOutlined,
  HistoryOutlined,
  PushpinOutlined,
  PushpinFilled,
  ClockCircleOutlined,
  EyeOutlined,
  OrderedListOutlined,
  DownloadOutlined,
  UserOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
const LazyMentionEditor = lazy(() => import('@/components/composite/MentionEditor'));
import EmptyState from '@/components/feedback/EmptyState';
import sanitizeHtml from '@/utils/sanitize';
import type { DataNode, EventDataNode } from 'antd/es/tree';

const { Sider, Content } = Layout;
const { Title, Text } = Typography;
const { confirm } = Modal;

// ============ 类型定义 ============

interface WikiTreeNode {
  id: string;
  title: string;
  parentId: string | null;
  sortOrder: number;
  isPinned: boolean;
  children: WikiTreeNode[];
}

interface WikiPageDetail {
  id: string;
  projectId: string;
  title: string;
  content: string;
  contentHtml: string | null;
  parentId: string | null;
  sortOrder: number;
  viewCount: number;
  isPinned: boolean;
  versionCount: number;
  currentVersion: number;
  createdBy: { id: string; username: string; avatar: string | null };
  updatedBy: { id: string; username: string; avatar: string | null } | null;
  parent: { id: string; title: string } | null;
  children: { id: string; title: string }[];
  createdAt: string;
  updatedAt: string;
}

interface WikiVersionItem {
  id: string;
  version: number;
  title: string;
  createdById: string;
  createdAt: string;
  createdBy: { id: string; username: string; avatar: string | null };
}

interface WikiVersionDetail {
  id: string;
  version: number;
  title: string;
  content: string;
  contentHtml: string | null;
  createdAt: string;
  createdBy: { id: string; username: string; avatar: string | null };
}

// ============ 将树数据转为 antd Tree DataNode ============

function toTreeData(nodes: WikiTreeNode[]): DataNode[] {
  return nodes.map((node) => ({
    key: node.id,
    title: (
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {node.isPinned && <PushpinFilled style={{ color: '#faad14', fontSize: 11 }} />}
        <span>{node.title}</span>
      </span>
    ),
    children: node.children.length > 0 ? toTreeData(node.children) : undefined,
    isLeaf: node.children.length === 0,
  }));
}

// ============ 从内容中提取标题用于 TOC ============

function extractTOC(content: string): { id: string; level: number; text: string }[] {
  if (!content) return [];
  const lines = content.split('\n');
  const toc: { id: string; level: number; text: string }[] = [];
  const headingRegex = /^(#{1,4})\s+(.+)/;

  for (const line of lines) {
    const match = line.match(headingRegex);
    if (match) {
      const level = match[1].length;
      const text = match[2].trim();
      const id = `heading-${text.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '-').toLowerCase()}`;
      toc.push({ id, level, text });
    }
  }
  return toc;
}

// ============ 渲染内容为带锚点的 HTML ============

function renderContentWithAnchors(text: string): string {
  if (!text) return '<span style="color: #999;">暂无内容</span>';

  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // @提及
  html = html.replace(
    /@\[([^\]]+)\]\(([\w-]+)\)/g,
    '<span style="color: #0891b2; font-weight: 500;">@$1</span>',
  );

  // 标题带锚点
  html = html.replace(/^(#{1,4})\s+(.+)$/gm, (_match, hashes: string, title: string) => {
    const level = hashes.length;
    const id = `heading-${title.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '-').toLowerCase()}`;
    const fontSize = [0, 26, 22, 18, 16][level] || 16;
    return `<h${level} id="${id}" style="font-size:${fontSize}px;margin:${level === 1 ? '24px 0 16px' : '20px 0 12px'};font-weight:600;line-height:1.4;scroll-margin-top:80px;">${title}</h${level}>`;
  });

  // 粗体、斜体
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // 代码块
  html = html.replace(/```([\s\S]*?)```/g, (_match, code: string) => {
    return `<pre style="background:#f6f8fa;border-radius:6px;padding:16px;overflow-x:auto;font-size:13px;line-height:1.5;"><code>${code.trim()}</code></pre>`;
  });

  // 行内代码
  html = html.replace(/`([^`]+)`/g, '<code style="background:#f0f0f0;padding:2px 6px;border-radius:3px;font-size:13px;">$1</code>');

  // 无序列表
  html = html.replace(/^- (.+)$/gm, '<li style="margin:4px 0;">$1</li>');
  html = html.replace(/((?:<li[^>]*>.*<\/li>\n?)+)/g, '<ul style="padding-left:24px;margin:8px 0;">$1</ul>');

  // 换行
  html = html.replace(/\n/g, '<br/>');

  return html;
}

// ============ 导出 Markdown ============

function exportMarkdown(title: string, content: string): void {
  const blob = new Blob([`# ${title}\n\n${content}`], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

// ============ 版本对比辅助 ============

function diffLines(oldText: string, newText: string): Array<{ type: 'same' | 'added' | 'removed'; content: string }> {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');
  const result: Array<{ type: 'same' | 'added' | 'removed'; content: string }> = [];

  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen; i++) {
    const oldLine = oldLines[i];
    const newLine = newLines[i];
    if (i < oldLines.length && i < newLines.length) {
      if (oldLine === newLine) {
        result.push({ type: 'same', content: oldLine });
      } else {
        result.push({ type: 'removed', content: oldLine });
        result.push({ type: 'added', content: newLine });
      }
    } else if (i < oldLines.length) {
      result.push({ type: 'removed', content: oldLine });
    } else {
      result.push({ type: 'added', content: newLine });
    }
  }
  return result;
}

// ============ 主组件 ============

interface WikiPageProps {
  projectId?: string;
  embedded?: boolean;
}

const WikiPage: FC<WikiPageProps> = ({ projectId: propProjectId, embedded }) => {
  const [searchParams] = useSearchParams();
  const projectId = propProjectId || searchParams.get('projectId') || '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createParentId, setCreateParentId] = useState<string | null>(null);
  const [isTopLevel, setIsTopLevel] = useState(false);
  const [siderCollapsed, setSiderCollapsed] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [showToc, setShowToc] = useState(true);
  const [versionDrawerOpen, setVersionDrawerOpen] = useState(false);
  const [versions, setVersions] = useState<WikiVersionItem[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [viewingVersion, setViewingVersion] = useState<WikiVersionDetail | null>(null);
  const [compareVersion, setCompareVersion] = useState<WikiVersionDetail | null>(null);
  const [searchInputValue, setSearchInputValue] = useState('');
  const [triggerSearch, setTriggerSearch] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasUnsavedChanges = useRef(false);

  // 搜索防抖
  useEffect(() => {
    if (!searchInputValue.trim() && triggerSearch) {
      setTriggerSearch(false);
      setSearchText('');
      queryClient.invalidateQueries({ queryKey: ['wiki-tree', projectId] });
    }
  }, [searchInputValue, triggerSearch, projectId, queryClient]);

  // 清理搜索定时器
  useEffect(() => {
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, []);

  // 获取项目列表
  const { data: projects } = useQuery({
    queryKey: ['projects-for-wiki'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ id: string; name: string }[]>>('/api/projects', {
        params: { pageSize: 100 },
      });
      return (res.data.data || []) as { id: string; name: string }[];
    },
  });

  // 获取 Wiki 页面树（支持搜索）
  const { data: wikiTree, isLoading: treeLoading } = useQuery({
    queryKey: ['wiki-tree', projectId, triggerSearch ? searchText : ''],
    queryFn: async () => {
      if (!projectId) return [];
      const params: Record<string, string> = {};
      if (triggerSearch && searchText.trim()) {
        params.search = searchText.trim();
      }
      const res = await api.get<ApiResponse<WikiTreeNode[]>>(`/api/projects/${projectId}/wiki`, { params });
      return res.data.data || [];
    },
    enabled: !!projectId,
  });

  // 获取当前选中页面的详情
  const { data: pageDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['wiki-detail', selectedPageId],
    queryFn: async () => {
      if (!selectedPageId) return null;
      const res = await api.get<ApiResponse<WikiPageDetail>>(`/api/wiki/${selectedPageId}`);
      return res.data.data || null;
    },
    enabled: !!selectedPageId,
  });

  // 获取版本历史
  const loadVersions = useCallback(async () => {
    if (!selectedPageId) return;
    setVersionsLoading(true);
    try {
      const res = await api.get<ApiResponse<WikiVersionItem[]>>(`/api/wiki/${selectedPageId}/versions`);
      setVersions(res.data.data || []);
    } catch {
      toast.error('获取版本历史失败');
    } finally {
      setVersionsLoading(false);
    }
  }, [selectedPageId]);

  // 加载特定版本内容
  const loadVersionDetail = useCallback(async (versionId: string) => {
    if (!selectedPageId) return;
    try {
      const res = await api.get<ApiResponse<WikiVersionDetail>>(
        `/api/wiki/${selectedPageId}/versions/${versionId}`,
      );
      setViewingVersion(res.data.data || null);
    } catch {
      toast.error('获取版本内容失败');
    }
  }, [selectedPageId]);

  // 创建页面 mutation
  const createMutation = useMutation({
    mutationFn: async (data: { title: string; parentId?: string }) => {
      const res = await api.post<ApiResponse<WikiPageDetail>>(
        `/api/projects/${projectId}/wiki`,
        {
          title: data.title,
          content: '',
          contentHtml: '',
          parentId: data.parentId || null,
        },
      );
      return res.data.data;
    },
    onSuccess: (data) => {
      toast.success('页面创建成功');
      setCreateModalOpen(false);
      setCreateTitle('');
      setCreateParentId(null);
      setSelectedPageId(data!.id);
      queryClient.invalidateQueries({ queryKey: ['wiki-tree', projectId] });
    },
    onError: () => {
      toast.error('页面创建失败');
    },
  });

  // 更新页面 mutation
  const updateMutation = useMutation({
    mutationFn: async (data: { id: string; title: string; content: string; contentHtml: string; isPinned?: boolean }) => {
      const res = await api.put<ApiResponse<WikiPageDetail>>(`/api/wiki/${data.id}`, {
        title: data.title,
        content: data.content,
        contentHtml: data.contentHtml,
        isPinned: data.isPinned,
      });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('页面保存成功');
      setEditing(false);
      hasUnsavedChanges.current = false;
      queryClient.invalidateQueries({ queryKey: ['wiki-detail', selectedPageId] });
      queryClient.invalidateQueries({ queryKey: ['wiki-tree', projectId] });
    },
    onError: () => {
      toast.error('页面保存失败');
    },
  });

  // 置顶/取消置顶 mutation
  const pinMutation = useMutation({
    mutationFn: async (data: { id: string; isPinned: boolean }) => {
      await api.put(`/api/wiki/${data.id}`, { isPinned: data.isPinned });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wiki-tree', projectId] });
      queryClient.invalidateQueries({ queryKey: ['wiki-detail', selectedPageId] });
    },
  });

  // 删除页面 mutation
  const deleteMutation = useMutation({
    mutationFn: async (pageId: string) => {
      await api.delete(`/api/wiki/${pageId}`);
    },
    onSuccess: () => {
      toast.success('页面已删除');
      setSelectedPageId(null);
      queryClient.invalidateQueries({ queryKey: ['wiki-tree', projectId] });
      queryClient.invalidateQueries({ queryKey: ['wiki-detail'] });
    },
    onError: () => {
      toast.error('页面删除失败');
    },
  });

  // 重新排序 mutation
  const _reorderMutation = useMutation({
    mutationFn: async (data: { pageId: string; newParentId?: string | null; newIndex: number }) => {
      await api.put(`/api/wiki/${data.pageId}/reorder`, {
        newParentId: data.newParentId,
        newIndex: data.newIndex,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wiki-tree', projectId] });
    },
  });

  // Tree 数据
  const treeData = useMemo(() => {
    if (!wikiTree) return [];
    return toTreeData(wikiTree);
  }, [wikiTree]);

  // 点击树节点
  const handleTreeSelect = useCallback(
    (_selectedKeys: React.Key[], info: { node: EventDataNode<DataNode> }) => {
      if (info.node.key === '__search__') return;
      if (hasUnsavedChanges.current) {
        confirm({
          title: '未保存的更改',
          icon: <ExclamationCircleOutlined />,
          content: '当前页面有未保存的更改，确定要离开吗？',
          okText: '确定离开',
          cancelText: '继续编辑',
          onOk: () => {
            setSelectedPageId(info.node.key as string);
            setEditing(false);
            hasUnsavedChanges.current = false;
          },
        });
      } else {
        setSelectedPageId(info.node.key as string);
        setEditing(false);
      }
      setViewingVersion(null);
    },
    [],
  );

  // 开始编辑
  const handleStartEdit = useCallback(() => {
    if (pageDetail) {
      setEditTitle(pageDetail.title);
      setEditContent(pageDetail.content);
      setEditing(true);
    }
  }, [pageDetail]);

  // 取消编辑
  const handleCancelEdit = useCallback(() => {
    if (hasUnsavedChanges.current) {
      confirm({
        title: '放弃更改？',
        icon: <ExclamationCircleOutlined />,
        content: '当前有未保存的更改，确定要放弃吗？',
        okText: '放弃',
        okType: 'danger',
        cancelText: '继续编辑',
        onOk: () => {
          setEditing(false);
          hasUnsavedChanges.current = false;
        },
      });
    } else {
      setEditing(false);
    }
  }, []);

  // 保存编辑
  const handleSaveEdit = useCallback(() => {
    if (!selectedPageId) return;

    const renderMentions = (text: string): string => {
      return text.replace(
        /@\[([^\]]+)\]\(([\w-]+)\)/g,
        '<span style="color: #0891b2; font-weight: 500;">@$1</span>',
      );
    };

    updateMutation.mutate({
      id: selectedPageId,
      title: editTitle,
      content: editContent,
      contentHtml: renderMentions(editContent),
    });
  }, [selectedPageId, editTitle, editContent, updateMutation]);

  // 删除页面
  const handleDelete = useCallback(() => {
    if (!selectedPageId) return;
    confirm({
      title: '确认删除',
      icon: <ExclamationCircleOutlined />,
      content: '删除此页面将同时删除其所有子页面，确定要继续吗？',
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => {
        deleteMutation.mutate(selectedPageId);
      },
    });
  }, [selectedPageId, deleteMutation]);

  // 创建子页面
  const handleCreateSubPage = useCallback(() => {
    setCreateParentId(selectedPageId);
    setIsTopLevel(false);
    setCreateTitle('');
    setCreateModalOpen(true);
  }, [selectedPageId]);

  // 创建顶级页面
  const handleCreateTopPage = useCallback(() => {
    setCreateParentId(null);
    setIsTopLevel(true);
    setCreateTitle('');
    setCreateModalOpen(true);
  }, []);

  // 内容变更时标记
  const handleContentChange = useCallback((value: string) => {
    setEditContent(value);
    hasUnsavedChanges.current = true;
  }, []);

  // 处理搜索（300ms 防抖）
  const handleSearch = useCallback((value: string) => {
    setSearchInputValue(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (value.trim()) {
      searchTimer.current = setTimeout(() => {
        setTriggerSearch(true);
        setSearchText(value);
        queryClient.invalidateQueries({ queryKey: ['wiki-tree', projectId] });
      }, 300);
    } else {
      setTriggerSearch(false);
      setSearchText('');
      queryClient.invalidateQueries({ queryKey: ['wiki-tree', projectId] });
    }
  }, [projectId, queryClient]);

  // 切换置顶
  const handleTogglePin = useCallback(() => {
    if (!pageDetail) return;
    pinMutation.mutate({ id: pageDetail.id, isPinned: !pageDetail.isPinned });
  }, [pageDetail, pinMutation]);

  // 导出
  const handleExport = useCallback(() => {
    if (!pageDetail) return;
    exportMarkdown(pageDetail.title, pageDetail.content);
    toast.success('导出成功');
  }, [pageDetail]);

  // 打开版本历史
  const handleOpenVersions = useCallback(() => {
    setVersionDrawerOpen(true);
    setViewingVersion(null);
    loadVersions();
  }, [loadVersions]);

  // TOC
  const tocItems = useMemo(() => {
    if (!pageDetail?.content) return [];
    return extractTOC(pageDetail.content);
  }, [pageDetail?.content]);

  // 计算面包屑
  const breadcrumbItems = useMemo(() => {
    const items = [
      { title: <HomeOutlined />, onClick: () => { setSelectedPageId(null); setViewingVersion(null); } },
    ];
    if (pageDetail?.parent) {
      items.push({
        title: (
          <Button type="link" size="small" onClick={() => { setSelectedPageId(pageDetail.parent!.id); setViewingVersion(null); }}>
            {pageDetail.parent.title}
          </Button>
        ),
        onClick: () => { setSelectedPageId(pageDetail.parent!.id); setViewingVersion(null); },
      });
    }
    if (pageDetail) {
      items.push({ title: <span>{pageDetail.title}</span>, onClick: () => {} });
    }
    return items;
  }, [pageDetail]);

  // Dropdown 菜单项
  const menuItems: MenuProps['items'] = [
    {
      key: 'edit',
      icon: <EditOutlined />,
      label: '编辑',
      onClick: handleStartEdit,
    },
    {
      key: 'pin',
      icon: pageDetail?.isPinned ? <PushpinOutlined /> : <PushpinFilled />,
      label: pageDetail?.isPinned ? '取消置顶' : '置顶',
      onClick: handleTogglePin,
    },
    {
      key: 'new-sub',
      icon: <PlusOutlined />,
      label: '新建子页面',
      onClick: handleCreateSubPage,
    },
    { type: 'divider' },
    {
      key: 'history',
      icon: <HistoryOutlined />,
      label: `版本历史 (${pageDetail?.versionCount || 0})`,
      onClick: handleOpenVersions,
    },
    {
      key: 'export',
      icon: <DownloadOutlined />,
      label: '导出 Markdown',
      onClick: handleExport,
    },
    { type: 'divider' },
    {
      key: 'delete',
      icon: <DeleteOutlined />,
      label: '删除',
      danger: true,
      onClick: handleDelete,
    },
  ];

  // 无项目时的空状态
  if (!projectId) {
    return (
      <div style={{ padding: 24 }}>
        <Title level={4}>Wiki 文档</Title>
        <Card>
          <EmptyState
            preset="default"
            title="请选择项目"
            description="请先从下方选择一个项目以查看Wiki文档"
          />
          {!embedded && (
            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <Select
                showSearch
                placeholder="选择项目"
                style={{ width: 300 }}
                filterOption={(input, option) =>
                  (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                }
                options={(projects || []).map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
                onChange={(value) => navigate(`/wiki?projectId=${value}`)}
              />
            </div>
          )}
          {embedded && (
            <Text type="secondary" style={{ display: 'block', textAlign: 'center', marginTop: 12 }}>该项目暂无Wiki内容</Text>
          )}
        </Card>
      </div>
    );
  }

  return (
    <Layout style={{ background: 'transparent', minHeight: 'calc(100vh - 120px)' }} className="wiki-page-container">
      {/* 左侧导航 */}
      <Sider
        width={260}
        collapsedWidth={0}
        collapsible
        collapsed={siderCollapsed}
        onCollapse={setSiderCollapsed}
        theme="light"
        className="wiki-sider"
        style={{
          borderRight: '1px solid #f0f0f0',
          background: '#fff',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* 搜索 + 项目选择 + 新建 */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid #f0f0f0', flexShrink: 0 }}>
          <Space orientation="vertical" style={{ width: '100%' }} size={8}>
            {!embedded && (
              <Select
                value={projectId}
                showSearch
                size="small"
                style={{ width: '100%' }}
                placeholder="选择项目"
                filterOption={(input, option) =>
                  (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                }
                options={(projects || []).map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
                onChange={(value) => navigate(`/wiki?projectId=${value}`)}
              />
            )}
            <Input.Search
              size="small"
              placeholder="搜索Wiki页面..."
              allowClear
              value={searchInputValue}
              onSearch={handleSearch}
              onChange={(e) => handleSearch(e.target.value)}
            />
            <Button
              type="dashed"
              size="small"
              block
              icon={<PlusOutlined />}
              onClick={handleCreateTopPage}
            >
              新建顶级页面
            </Button>
          </Space>
        </div>

        {/* 树形导航 */}
        <div style={{ flex: 1, overflow: 'auto', padding: '4px 0' }}>
          {treeLoading ? (
            <div style={{ textAlign: 'center', padding: 24 }}>
              <Spin />
            </div>
          ) : treeData.length === 0 ? (
            triggerSearch ? (
              <EmptyState
                preset="search"
                title="未找到匹配页面"
                description="没有找到匹配的Wiki页面"
              />
            ) : (
              <EmptyState
                preset="default"
                title="暂无Wiki页面"
                description="还没有Wiki页面，点击上方按钮创建第一个页面"
                actionText="创建页面"
                onAction={handleCreateTopPage}
              />
            )
          ) : (
            <Tree
              showLine={{ showLeafIcon: false }}
              showIcon
              defaultExpandAll
              treeData={treeData}
              selectedKeys={selectedPageId ? [selectedPageId] : []}
              onSelect={handleTreeSelect}
              style={{ padding: '0 8px' }}
            />
          )}
        </div>
      </Sider>

      {/* 中间内容区 */}
      <Content style={{ padding: '0 24px', overflow: 'auto', flex: 1 }}>
        {detailLoading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
            <Spin size="large" />
          </div>
        ) : !pageDetail ? (
          <div style={{ padding: 60, textAlign: 'center' }}>
            <FileTextOutlined style={{ fontSize: 64, color: '#d9d9d9' }} />
            <h3 style={{ color: '#999', marginTop: 16 }}>请从左侧选择一个页面</h3>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleCreateTopPage}
              style={{ marginTop: 16 }}
            >
              创建第一个页面
            </Button>
          </div>
        ) : viewingVersion ? (
          /* ====== 查看历史版本 ====== */
          <div>
            <div style={{ marginBottom: 16 }}>
              <Tag color="orange" icon={<HistoryOutlined />}>
                版本 #{viewingVersion.version}
              </Tag>
              <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
                {viewingVersion.createdBy?.username} 创建于{' '}
                {dayjs(viewingVersion.createdAt).format('YYYY-MM-DD HH:mm')}
              </Text>
              <Button
                size="small"
                style={{ marginLeft: 16 }}
                onClick={() => {
                  setEditTitle(viewingVersion.title);
                  setEditContent(viewingVersion.content);
                  setViewingVersion(null);
                  setVersionDrawerOpen(false);
                  setEditing(true);
                }}
              >
                恢复此版本
              </Button>
            </div>

            <Title level={3} style={{ marginTop: 0 }}>
              {viewingVersion.title}
            </Title>

            <div
              style={{
                padding: '24px 0',
                borderTop: '1px solid #f0f0f0',
                lineHeight: 1.8,
                fontSize: 15,
              }}
              dangerouslySetInnerHTML={{
                __html:
                  (viewingVersion.contentHtml ? sanitizeHtml(viewingVersion.contentHtml) : '') ||
                  renderContentWithAnchors(viewingVersion.content) ||
                  '<span style="color: #999;">暂无内容</span>',
              }}
            />
          </div>
        ) : editing ? (
          /* ====== 编辑模式 ====== */
          <div>
            <div style={{ marginBottom: 16 }}>
              <Input
                size="large"
                value={editTitle}
                onChange={(e) => { setEditTitle(e.target.value); hasUnsavedChanges.current = true; }}
                placeholder="页面标题"
                style={{ fontSize: 20, fontWeight: 600, marginBottom: 16 }}
              />
              <Suspense fallback={<div style={{ minHeight: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Spin /></div>}>
                <LazyMentionEditor
                  value={editContent}
                  onChange={handleContentChange}
                  placeholder="编写Wiki内容... 使用 @ 提及成员&#10;支持 Markdown 语法：**粗体** *斜体* # 标题 ` 代码 &#10;--- 分割线"
                  style={{ minHeight: 400 }}
                />
              </Suspense>
            </div>
            <Space style={{ marginTop: 16 }}>
              <Button type="primary" onClick={handleSaveEdit} loading={updateMutation.isPending}>
                保存
              </Button>
              <Button onClick={handleCancelEdit}>取消</Button>
            </Space>
          </div>
        ) : (
          /* ====== 查看模式 ====== */
          <div style={{ display: 'flex', gap: 24 }}>
            {/* 内容主体 */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16,
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <Breadcrumb items={breadcrumbItems} />
                <Space>
                  <Button icon={<PlusOutlined />} size="small" onClick={handleCreateSubPage}>
                    新建子页面
                  </Button>
                  <Dropdown menu={{ items: menuItems }} trigger={['click']}>
                    <Button icon={<MoreOutlined />} size="small">
                      操作
                    </Button>
                  </Dropdown>
                  <Tooltip title={showToc ? '隐藏目录' : '显示目录'}>
                    <Button
                      icon={<OrderedListOutlined />}
                      size="small"
                      type={showToc ? 'primary' : 'default'}
                      onClick={() => setShowToc(!showToc)}
                    />
                  </Tooltip>
                </Space>
              </div>

              {/* 元数据栏 */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  marginBottom: 20,
                  flexWrap: 'wrap',
                }}
              >
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <UserOutlined style={{ marginRight: 4 }} />
                  {pageDetail.createdBy?.username || '未知'}
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <ClockCircleOutlined style={{ marginRight: 4 }} />
                  {dayjs(pageDetail.updatedAt).format('YYYY-MM-DD HH:mm')}
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <EyeOutlined style={{ marginRight: 4 }} />
                  {pageDetail.viewCount} 次浏览
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <HistoryOutlined style={{ marginRight: 4 }} />
                  {pageDetail.versionCount} 个版本
                </Text>
                {pageDetail.isPinned && (
                  <Tag color="gold" icon={<PushpinFilled />} style={{ fontSize: 11 }}>
                    已置顶
                  </Tag>
                )}
              </div>

              <Title level={3} style={{ marginTop: 0, marginBottom: 20 }}>
                {pageDetail.title}
              </Title>

              <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 12 }} />

              {/* 页面内容 */}
              <div
                className="wiki-content"
                style={{
                  lineHeight: 1.8,
                  fontSize: 15,
                }}
                dangerouslySetInnerHTML={{
                  __html:
                    (pageDetail.contentHtml ? sanitizeHtml(pageDetail.contentHtml) : '') ||
                    renderContentWithAnchors(pageDetail.content) ||
                    '<span style="color: #999;">暂无内容，点击上方"操作" → "编辑"开始编写内容。</span>',
                }}
              />

              {/* 子页面列表 */}
              {pageDetail.children && pageDetail.children.length > 0 && (
                <div style={{ marginTop: 40, paddingTop: 24, borderTop: '1px solid #f0f0f0' }}>
                  <Text strong style={{ fontSize: 14 }}>
                    <FileTextOutlined style={{ marginRight: 6 }} />
                    子页面 ({pageDetail.children.length})
                  </Text>
                  <div style={{ marginTop: 12 }}>
                    {pageDetail.children.map((child) => (
                      <Card
                        key={child.id}
                        size="small"
                        hoverable
                        style={{ marginBottom: 8 }}
                        onClick={() => { setSelectedPageId(child.id); setViewingVersion(null); }}
                      >
                        <Text strong>{child.title}</Text>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 右侧 TOC */}
            {showToc && tocItems.length > 0 && (
              <div style={{ width: 200, flexShrink: 0 }}>
                <Affix offsetTop={80}>
                  <div
                    style={{
                      borderLeft: '2px solid #e8e8e8',
                      paddingLeft: 12,
                    }}
                  >
                    <Text strong style={{ fontSize: 12, color: '#8c8c8c', textTransform: 'uppercase', letterSpacing: 1 }}>
                      目录
                    </Text>
                    <div style={{ marginTop: 8 }}>
                      {tocItems.map((item) => (
                        <a
                          key={item.id}
                          href={`#${item.id}`}
                          style={{
                            display: 'block',
                            fontSize: 12,
                            lineHeight: 1.6,
                            padding: '2px 0',
                            paddingLeft: (item.level - 1) * 12,
                            color: '#595959',
                            textDecoration: 'none',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          onMouseEnter={(e) => { (e.target as HTMLElement).style.color = '#0891b2'; }}
                          onMouseLeave={(e) => { (e.target as HTMLElement).style.color = '#595959'; }}
                        >
                          {item.text}
                        </a>
                      ))}
                    </div>
                  </div>
                </Affix>
              </div>
            )}
          </div>
        )}
      </Content>

      {/* 创建页面 Modal */}
      <Modal
        title={isTopLevel ? '新建顶级页面' : '新建子页面'}
        open={createModalOpen}
        onOk={() => {
          if (!createTitle.trim()) {
            toast.error('请输入页面名称');
            return;
          }
          createMutation.mutate({
            title: createTitle.trim(),
            parentId: isTopLevel ? undefined : createParentId || undefined,
          });
        }}
        onCancel={() => {
          setCreateModalOpen(false);
          setCreateTitle('');
        }}
        confirmLoading={createMutation.isPending}
        okText="创建"
        cancelText="取消"
      >
        <div style={{ marginTop: 16 }}>
          <Input
            placeholder="页面名称"
            value={createTitle}
            onChange={(e) => setCreateTitle(e.target.value)}
            onPressEnter={() => {
              if (!createTitle.trim()) return;
              createMutation.mutate({
                title: createTitle.trim(),
                parentId: isTopLevel ? undefined : createParentId || undefined,
              });
            }}
            autoFocus
          />
        </div>
      </Modal>

      {/* 版本历史 Drawer */}
      <Drawer
        title={
          <Space>
            <HistoryOutlined />
            <span>版本历史</span>
          </Space>
        }
        open={versionDrawerOpen}
        onClose={() => { setVersionDrawerOpen(false); setViewingVersion(null); }}
        styles={{ body: { width: 400 } }}
        extra={
          <Space>
            {viewingVersion && !compareVersion && (
              <Button
                size="small"
                icon={<SwapOutlined />}
                onClick={() => {
                  setCompareVersion(viewingVersion);
                  setViewingVersion(null);
                }}
              >
                对比
              </Button>
            )}
            {(viewingVersion || compareVersion) && (
              <Button
                size="small"
                onClick={() => { setViewingVersion(null); setCompareVersion(null); }}
              >
                返回列表
              </Button>
            )}
          </Space>
        }
      >
        {compareVersion && viewingVersion ? (
          /* ====== 版本对比视图 ====== */
          <div>
            <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
              <Tag color="orange">旧版 #{compareVersion.version}</Tag>
              <Tag color="blue">新版 #{viewingVersion.version}</Tag>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                旧版: {compareVersion.createdBy?.username} · {dayjs(compareVersion.createdAt).format('YYYY-MM-DD HH:mm')}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>→</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                新版: {viewingVersion.createdBy?.username} · {dayjs(viewingVersion.createdAt).format('YYYY-MM-DD HH:mm')}
              </Text>
            </div>
            <Divider style={{ marginTop: 8, marginRight: 0, marginBottom: 8, marginLeft: 0 }} />
            <div style={{ fontFamily: 'monospace', fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
              {diffLines(compareVersion.content, viewingVersion.content).map((line, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '2px 8px',
                    background: line.type === 'added' ? 'rgba(82,196,26,0.1)' : line.type === 'removed' ? 'rgba(255,77,79,0.1)' : 'transparent',
                    borderLeft: line.type === 'added' ? '3px solid #52c41a' : line.type === 'removed' ? '3px solid #ff4d4f' : '3px solid transparent',
                    color: line.type === 'removed' ? '#ff4d4f' : line.type === 'added' ? '#389e0d' : 'inherit',
                    textDecoration: line.type === 'removed' ? 'line-through' : 'none',
                  }}
                >
                  {line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  '}{line.content}
                </div>
              ))}
            </div>
            <Divider />
            <Space>
              <Button
                type="primary"
                onClick={() => {
                  setEditTitle(viewingVersion.title);
                  setEditContent(viewingVersion.content);
                  setViewingVersion(null);
                  setCompareVersion(null);
                  setVersionDrawerOpen(false);
                  setEditing(true);
                }}
              >
                恢复为新版
              </Button>
              <Button
                onClick={() => {
                  setEditTitle(compareVersion.title);
                  setEditContent(compareVersion.content);
                  setViewingVersion(null);
                  setCompareVersion(null);
                  setVersionDrawerOpen(false);
                  setEditing(true);
                }}
              >
                恢复为旧版
              </Button>
            </Space>
          </div>
        ) : viewingVersion ? (
          <div>
            <Tag color="orange">版本 #{viewingVersion.version}</Tag>
            <Title level={5} style={{ marginTop: 8 }}>
              {viewingVersion.title}
            </Title>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {viewingVersion.createdBy?.username} 创建于{' '}
              {dayjs(viewingVersion.createdAt).format('YYYY-MM-DD HH:mm:ss')}
            </Text>
            <Divider />
            <div
              style={{ lineHeight: 1.7, fontSize: 14 }}
              dangerouslySetInnerHTML={{
                __html:
                  (viewingVersion.contentHtml ? sanitizeHtml(viewingVersion.contentHtml) : '') ||
                  renderContentWithAnchors(viewingVersion.content) ||
                  '<span style="color: #999;">(空内容)</span>',
              }}
            />
            <Divider />
            <Button
              type="primary"
              block
              onClick={() => {
                setEditTitle(viewingVersion.title);
                setEditContent(viewingVersion.content);
                setViewingVersion(null);
                setVersionDrawerOpen(false);
                setEditing(true);
              }}
            >
              恢复此版本
            </Button>
          </div>
        ) : versionsLoading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <Spin />
          </div>
        ) : versions.length === 0 ? (
          <EmptyState preset="default" title="暂无版本历史" description="当前页面没有版本历史记录" />
        ) : (
          <div>
            {versions.map((v) => (
              <Card
                key={v.id}
                size="small"
                hoverable
                style={{ marginBottom: 8 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Space
                    orientation="vertical"
                    size={2}
                    style={{ cursor: 'pointer', flex: 1 }}
                    onClick={() => {
                      if (compareVersion) {
                        loadVersionDetail(v.id);
                      } else {
                        loadVersionDetail(v.id);
                      }
                    }}
                  >
                    <Text strong>
                      <Tag color="blue" style={{ marginRight: 6 }}>v{v.version}</Tag>
                      {v.title}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {v.createdBy?.username} · {dayjs(v.createdAt).format('MM-DD HH:mm')}
                    </Text>
                  </Space>
                  <Space size={4}>
                    <Tooltip title="选择为对比版本">
                      <Button
                        type={compareVersion?.version === v.version ? 'primary' : 'text'}
                        size="small"
                        icon={<SwapOutlined />}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (compareVersion?.version === v.version) {
                            setCompareVersion(null);
                          } else {
                            loadVersionDetail(v.id).then(() => {
                              // 设置为对比基准版本
                            });
                          }
                        }}
                      />
                    </Tooltip>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => loadVersionDetail(v.id)}
                    >
                      查看
                    </Button>
                  </Space>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Drawer>
    </Layout>
  );
};

export default WikiPage;