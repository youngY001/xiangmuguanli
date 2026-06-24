import { type FC, useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Card,
  Select,
  Button,
  Tag,
  Avatar,
  Space,
  Typography,
  Modal,
  Input,
  Radio,
  Pagination,
  Skeleton,
  Row,
  Col,
  Statistic,
  Input as SearchInput,
  Tooltip,
} from 'antd';
import {
  PlusOutlined,
  UserOutlined,
  PushpinFilled,
  MessageOutlined,
  ClockCircleOutlined,
  SearchOutlined,
  EyeOutlined,
  CheckCircleFilled,
  BarChartOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import dayjs from 'dayjs';
import EmptyState from '@/components/feedback/EmptyState';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Title, Text } = Typography;
const { TextArea } = Input;

// ============ 类型定义 ============

interface DiscussionItem {
  id: string;
  projectId: string;
  title: string;
  content: string;
  category: string;
  isPinned: boolean;
  isResolved: boolean;
  viewCount: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  createdBy: {
    id: string;
    username: string;
    avatar: string | null;
  };
  _count: {
    replies: number;
  };
}

interface ProjectOption {
  id: string;
  name: string;
}

interface DiscussionStats {
  total: number;
  pinned: number;
  byCategory: Record<string, number>;
  resolvedRate: number;
  resolved: number;
  totalQuestionAndBug: number;
}

// ============ Props ============

interface DiscussionListPageProps {
  projectId?: string;
  embedded?: boolean;
}

// ============ 分类配置 ============

const categoryConfig: Record<string, { label: string; color: string }> = {
  general: { label: '通用', color: 'blue' },
  question: { label: '问题', color: 'orange' },
  idea: { label: '建议', color: 'purple' },
  announcement: { label: '公告', color: 'red' },
  bug: { label: 'Bug', color: 'volcano' },
};

const categoryTabs = [
  { key: '', label: '全部' },
  { key: 'general', label: '通用' },
  { key: 'question', label: '问题' },
  { key: 'idea', label: '建议' },
  { key: 'announcement', label: '公告' },
  { key: 'bug', label: 'Bug' },
];

// ============ 主组件 ============

const DiscussionListPage: FC<DiscussionListPageProps> = ({ projectId: propProjectId, embedded }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const urlProjectId = searchParams.get('projectId') || '';
  const effectiveProjectId = propProjectId || urlProjectId;

  const [selectedProject, setSelectedProject] = useState<string>(effectiveProjectId);
  const [category, setCategory] = useState<string>(searchParams.get('category') || '');
  const [sort, setSort] = useState<string>('latest');
  const [page, setPage] = useState<number>(parseInt(searchParams.get('page') || '1'));
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState('general');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchPage, setSearchPage] = useState(1);
  const [statsExpanded, setStatsExpanded] = useState(false);

  // 搜索防抖：输入后 300ms 才真正触发搜索
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchKeyword(searchInput);
      setSearchPage(1);
      if (searchInput.trim()) {
        setIsSearching(true);
      } else {
        setIsSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // 当 propProjectId 变化时同步
  useEffect(() => {
    if (propProjectId && propProjectId !== selectedProject) {
      setSelectedProject(propProjectId);
    }
  }, [propProjectId]);

  // 获取项目列表（嵌入式模式下不获取）
  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<any>>('/api/projects', { params: { pageSize: 100 } });
      return (res.data.data || []) as ProjectOption[];
    },
    enabled: !embedded,
  });

  // 获取讨论列表
  const { data: discussionsData, isLoading } = useQuery({
    queryKey: ['discussions', selectedProject, category, sort, page],
    queryFn: async () => {
      if (!selectedProject) return null;
      const res = await api.get<ApiResponse<DiscussionItem[]>>(
        `/api/projects/${selectedProject}/discussions`,
        { params: { category: category || undefined, sort, page, limit: 20 } },
      );
      return res.data;
    },
    enabled: !!selectedProject && !isSearching,
  });

  // 搜索讨论
  const { data: searchData, isLoading: isSearchLoading } = useQuery({
    queryKey: ['discussions-search', selectedProject, searchKeyword, searchPage],
    queryFn: async () => {
      if (!selectedProject || !searchKeyword.trim()) return null;
      const res = await api.get<ApiResponse<DiscussionItem[]>>(
        `/api/projects/${selectedProject}/discussions/search`,
        { params: { q: searchKeyword, page: searchPage, limit: 20 } },
      );
      return res.data;
    },
    enabled: !!selectedProject && !!searchKeyword.trim() && isSearching,
  });

  // 获取讨论统计
  const { data: statsData } = useQuery({
    queryKey: ['discussions-stats', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return null;
      const res = await api.get<ApiResponse<DiscussionStats>>(
        `/api/projects/${selectedProject}/discussions/stats`,
      );
      return res.data.data;
    },
    enabled: !!selectedProject,
  });

  // 创建讨论
  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/api/projects/${selectedProject}/discussions`, {
        title: newTitle,
        content: newContent,
        category: newCategory,
      });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('讨论创建成功');
      setCreateModalOpen(false);
      setNewTitle('');
      setNewContent('');
      setNewCategory('general');
      queryClient.invalidateQueries({ queryKey: ['discussions', selectedProject] });
      queryClient.invalidateQueries({ queryKey: ['discussions-stats', selectedProject] });
    },
    onError: () => {
      toast.error('创建讨论失败');
    },
  });

  const handleProjectChange = (value: string) => {
    setSelectedProject(value);
    setPage(1);
    setIsSearching(false);
    setSearchInput('');
    setSearchKeyword('');
    setSearchPage(1);
    if (!embedded) {
      setSearchParams({ projectId: value, category, page: '1' });
    }
  };

  const handleCategoryChange = (cat: string) => {
    setCategory(cat);
    setPage(1);
    setIsSearching(false);
    setSearchInput('');
    setSearchKeyword('');
    setSearchPage(1);
    if (!embedded) {
      setSearchParams({ projectId: selectedProject, category: cat, page: '1' });
    }
  };

  const handlePageChange = (p: number) => {
    if (isSearching) {
      setSearchPage(p);
    } else {
      setPage(p);
    }
    if (!embedded) {
      setSearchParams({ projectId: selectedProject, category, page: String(p) });
    }
  };

  const _handleSearch = useCallback((value: string) => {
    setSearchKeyword(value);
    setSearchPage(1);
    if (value.trim()) {
      setIsSearching(true);
    } else {
      setIsSearching(false);
    }
  }, []);

  const handleClearSearch = () => {
    setSearchInput('');
    setSearchKeyword('');
    setIsSearching(false);
    setSearchPage(1);
  };

  const discussions = isSearching
    ? (searchData?.data || [])
    : (discussionsData?.data || []);
  const total = isSearching
    ? ((searchData as any)?.pagination?.total || 0)
    : ((discussionsData as any)?.pagination?.total || 0);
  const currentPage = isSearching ? searchPage : page;
  const loadingState = isSearching ? isSearchLoading : isLoading;

  // 渲染讨论卡片
  const renderDiscussionCard = (disc: DiscussionItem) => (
    <Card
      key={disc.id}
      hoverable
      className="discussion-card"
      style={{
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        borderLeft: disc.isResolved ? '3px solid #52c41a' : undefined,
      }}
      onClick={() => navigate(`/discussions/${disc.id}`)}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        {/* 头像 */}
        <Avatar
          size={40}
          src={disc.createdBy?.avatar}
          icon={<UserOutlined />}
        />

        {/* 内容 */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
            {disc.isPinned && (
              <PushpinFilled style={{ color: '#fa541c', fontSize: 14 }} />
            )}
            <Text strong style={{ fontSize: 16 }} ellipsis>
              {disc.title}
            </Text>
            <Tag color={categoryConfig[disc.category]?.color}>
              {categoryConfig[disc.category]?.label || disc.category}
            </Tag>
            {disc.isResolved && (
              <Tag color="green" icon={<CheckCircleFilled />}>已解决</Tag>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 8, flexWrap: 'wrap' }}>
            <Space size={4}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {disc.createdBy?.username || '未知用户'}
              </Text>
            </Space>
            <Space size={4}>
              <ClockCircleOutlined style={{ fontSize: 12, color: '#999' }} />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {dayjs(disc.createdAt).fromNow()}
              </Text>
            </Space>
            <Space size={4}>
              <MessageOutlined style={{ fontSize: 12, color: '#999' }} />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {disc._count?.replies || 0} 回复
              </Text>
            </Space>
            <Space size={4}>
              <EyeOutlined style={{ fontSize: 12, color: '#999' }} />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {disc.viewCount || 0} 浏览
              </Text>
            </Space>
          </div>
        </div>
      </div>
    </Card>
  );

  // 渲染骨架屏
  const _renderSkeletons = (count: number) => (
    <Space orientation="vertical" style={{ width: '100%' }} size={12}>
      {Array.from({ length: count }).map((_, i) => (
        <Card key={`skeleton-${i}`}>
          <Skeleton active avatar paragraph={{ rows: 2 }} />
        </Card>
      ))}
    </Space>
  );

  return (
    <div>
      {!embedded && <Title level={3} style={{ marginBottom: 24 }}>项目论坛</Title>}

      {/* 统计面板 */}
      {selectedProject && statsData && !embedded && (
        <Card
          size="small"
          style={{ marginBottom: 16 }}
          className="bg-subtle"
          styles={{ body: { padding: statsExpanded ? '12px 16px' : '8px 16px' } }}
        >
          <div
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
            onClick={() => setStatsExpanded(!statsExpanded)}
          >
            <Space>
              <BarChartOutlined style={{ color: '#0891b2' }} />
              <Text strong>论坛统计</Text>
            </Space>
            <Button type="link" size="small">{statsExpanded ? '收起' : '展开'}</Button>
          </div>
          {statsExpanded && (
            <Row gutter={[16, 8]} style={{ marginTop: 12 }}>
              <Col xs={12} sm={6}>
                <Statistic title="总讨论数" value={statsData.total} />
              </Col>
              <Col xs={12} sm={6}>
                <Statistic title="置顶数" value={statsData.pinned} />
              </Col>
              <Col xs={12} sm={6}>
                <Statistic
                  title="解决率"
                  value={statsData.resolvedRate}
                  suffix="%"
                  styles={{ content: { color: statsData.resolvedRate > 50 ? '#3f8600' : '#cf1322' } }}
                />
              </Col>
              <Col xs={12} sm={6}>
                <Statistic title="已解决" value={statsData.resolved} suffix={statsData.totalQuestionAndBug > 0 ? ` / ${statsData.totalQuestionAndBug}` : ''} />
              </Col>
              {Object.entries(statsData.byCategory).length > 0 && (
                <Col span={24}>
                  <Space size={8} wrap>
                    <Text type="secondary">分类分布：</Text>
                    {Object.entries(statsData.byCategory).map(([cat, count]) => (
                      <Tag key={cat} color={categoryConfig[cat]?.color}>
                        {categoryConfig[cat]?.label || cat}: {count}
                      </Tag>
                    ))}
                  </Space>
                </Col>
              )}
            </Row>
          )}
        </Card>
      )}

      {/* 顶部操作栏 */}
      <Card style={{ marginBottom: embedded ? 0 : 16 }}>
        <Space orientation="vertical" style={{ width: '100%' }} size={12}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <Space wrap>
              {!embedded && (
                <>
                  <Text strong>选择项目：</Text>
                  <Select
                    showSearch
                    placeholder="选择项目"
                    style={{ width: 200 }}
                    value={selectedProject || undefined}
                    onChange={handleProjectChange}
                    optionFilterProp="label"
                    options={(projects || []).map((p) => ({
                      value: p.id,
                      label: p.name,
                    }))}
                  />
                </>
              )}
              {/* 搜索框 */}
              {selectedProject && (
                <SearchInput
                  placeholder="搜索讨论..."
                  allowClear
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (!e.target.value) handleClearSearch();
                  }}
                  onPressEnter={() => {
                    setSearchKeyword(searchInput);
                    if (searchInput.trim()) setIsSearching(true);
                  }}
                  prefix={<SearchOutlined />}
                  style={{ width: 220 }}
                />
              )}
              {isSearching && (
                <Tooltip title="清除搜索结果">
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    onClick={handleClearSearch}
                  >
                    返回列表
                  </Button>
                </Tooltip>
              )}
            </Space>
            <Space wrap>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setCreateModalOpen(true)}
                disabled={!selectedProject}
              >
                创建讨论
              </Button>
              <Radio.Group
                value={sort}
                onChange={(e) => { setSort(e.target.value); setIsSearching(false); setSearchInput(''); setSearchKeyword(''); }}
                optionType="button"
                size="small"
              >
                <Radio.Button value="latest">最新</Radio.Button>
                <Radio.Button value="popular">最热</Radio.Button>
              </Radio.Group>
            </Space>
          </div>

          {/* 分类 Tab */}
          {!isSearching && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {categoryTabs.map((tab) => (
                <Button
                  key={tab.key}
                  type={category === tab.key ? 'primary' : 'default'}
                  size="small"
                  shape="round"
                  onClick={() => handleCategoryChange(tab.key)}
                  style={{
                    transition: 'all 0.2s',
                    fontWeight: category === tab.key ? 600 : 400,
                  }}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          )}
        </Space>
      </Card>

      {/* 讨论列表 */}
      {!selectedProject ? (
        <Card>
          <EmptyState
            preset="default"
            title="请选择项目"
            description="请先选择一个项目以查看讨论"
          />
        </Card>
      ) : loadingState ? (
        <PageSkeleton table tableRows={4} />
      ) : discussions.length === 0 ? (
        <Card>
          {isSearching ? (
            <EmptyState
              preset="search"
              title="未找到结果"
              description={`未找到与 "${searchKeyword}" 相关的讨论`}
            />
          ) : (
            <EmptyState
              preset="default"
              title="暂无讨论"
              description="还没有讨论话题，点击上方按钮创建第一个讨论"
              actionText="创建讨论"
              onAction={() => setCreateModalOpen(true)}
            />
          )}
        </Card>
      ) : (
        <Space orientation="vertical" style={{ width: '100%' }} size={12}>
          {discussions.map(renderDiscussionCard)}

          {/* 分页 */}
          {total > 20 && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
              <Pagination
                current={currentPage}
                total={total}
                pageSize={20}
                onChange={handlePageChange}
                showTotal={(t) => `共 ${t} 条讨论`}
                showSizeChanger={false}
              />
            </div>
          )}
        </Space>
      )}

      {/* 创建讨论 Modal */}
      <Modal
        title="创建讨论"
        open={createModalOpen}
        onCancel={() => {
          setCreateModalOpen(false);
          setNewTitle('');
          setNewContent('');
        }}
        onOk={() => createMutation.mutate()}
        confirmLoading={createMutation.isPending}
        okText="发布"
        cancelText="取消"
        width={640}
        destroyOnHidden
      >
        <Space orientation="vertical" style={{ width: '100%' }} size={16}>
          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>标题</Text>
            <Input
              placeholder="请输入讨论标题"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              maxLength={200}
              showCount
            />
          </div>
          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>分类</Text>
            <Radio.Group
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              optionType="button"
              buttonStyle="solid"
              size="small"
            >
              {Object.entries(categoryConfig).map(([key, val]) => (
                <Radio.Button key={key} value={key}>{val.label}</Radio.Button>
              ))}
            </Radio.Group>
          </div>
          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>内容</Text>
            <TextArea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="请输入讨论内容"
              rows={6}
              maxLength={10000}
              showCount
            />
          </div>
        </Space>
      </Modal>
    </div>
  );
};

export default DiscussionListPage;