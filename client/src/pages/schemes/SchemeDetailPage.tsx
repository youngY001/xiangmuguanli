import { useState, useCallback, useEffect, useRef, type FC } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  Row,
  Col,
  Button,
  Select,
  App,
  Dropdown,
  Modal,
  Drawer,
  Input,
  InputNumber,
  Tag,
  Typography,
  Space,
  Timeline,
  Empty,
  Descriptions,
  Tooltip,
  Popconfirm,
  Steps,
  Avatar,
  Alert,
} from 'antd';
import {
  ArrowLeftOutlined,
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  SaveOutlined,
  CloseOutlined,
  SendOutlined,
  SnippetsOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  RollbackOutlined,
  BoldOutlined,
  ItalicOutlined,
  OrderedListOutlined,
  UnorderedListOutlined,
  CodeOutlined,
  MessageOutlined,
  FontSizeOutlined,
  ApartmentOutlined,
  LinkOutlined,
  AuditOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  UserOutlined,
  ProjectOutlined,
  TagsOutlined,
  DiffOutlined,
  PartitionOutlined,
  CommentOutlined,
  DownloadOutlined,
  CopyOutlined,
} from '@ant-design/icons';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import type { AxiosError } from 'axios';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import useAuthStore from '@/stores/authStore';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';
import sanitizeHtml from '@/utils/sanitize';
import { SCHEME_STATUS_CONFIG, SCHEME_PRIORITY_CONFIG } from '@/constants/status';

const { Title, Text } = Typography;

type SchemeStatus = 'draft' | 'submitted' | 'reviewing' | 'approved' | 'revision_needed';

interface SchemeDetail {
  id: string;
  title: string;
  content?: string;
  contentHtml?: string;
  status: SchemeStatus;
  priority: string;
  category?: string;
  tags: string[];
  projectId: string;
  project?: { id: string; name: string };
  createdBy?: { id: string; username: string; avatar?: string };
  updatedBy?: { id: string; username: string; avatar?: string };
  reviewer?: { id: string; username: string; avatar?: string };
  reviewNote?: string;
  submittedAt?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  versionCount?: number;
  currentVersion?: number;
  flowcharts?: Array<{ id: string; name: string; description?: string; updatedAt: string }>;
  associations?: Array<{ id: string; entityType: string; entityId: string; entityName?: string; note?: string; createdBy?: { username: string } }>;
}

interface FlowchartItem {
  id: string;
  name: string;
  description?: string;
  nodesData?: string;
  edgesData?: string;
  updatedAt: string;
}

interface MindMapItem {
  id: string;
  name: string;
  description?: string;
  content?: string;
  layout?: string;
  theme?: string;
  updatedAt: string;
}

interface VersionItem {
  id: string;
  versionNumber: number;
  title: string;
  changeLog?: string;
  contentHtml?: string;
  createdBy?: { id: string; username: string };
  createdAt: string;
}

interface ReviewItem {
  id: string;
  action: 'submit' | 'approve' | 'reject' | 'withdraw';
  note?: string;
  reviewer?: { id: string; username: string; avatar?: string };
  createdAt: string;
}

interface AssociationItem {
  id: string;
  entityType: string;
  entityId: string;
  entityName?: string;
  note?: string;
  createdBy?: { username: string };
}

interface SearchEntity {
  id: string;
  title?: string;
  name?: string;
}

interface CommentUser {
  id?: string;
  username: string;
  avatar?: string;
}

interface CommentReply {
  id: string;
  content: string;
  createdBy?: CommentUser;
  createdAt: string;
}

interface CommentItem {
  id: string;
  content: string;
  quoteText?: string;
  resolved: boolean;
  parentId?: string;
  createdBy?: CommentUser;
  createdAt: string;
  replies?: CommentReply[];
}

interface CostItem {
  type: string;
  role: string;
  description: string;
  unit: string;
  quantity: number;
  unitCost: number;
}

const ENTITY_TYPE_CONFIG: Record<string, { label: string; color: string }> = {
  requirement: { label: '需求', color: 'blue' },
  defect: { label: '缺陷', color: 'red' },
  task: { label: '任务', color: 'green' },
};

const REVIEW_ACTION_CONFIG: Record<string, { label: string; color: string }> = {
  submit: { label: '提交审查', color: 'blue' },
  approve: { label: '通过', color: 'green' },
  reject: { label: '驳回', color: 'red' },
  withdraw: { label: '撤回', color: 'gray' },
};

// ============ 方案内容标准模板 ============

const SCHEME_TEMPLATES = [
  {
    id: 'standard',
    name: '标准方案模板',
    icon: 'FileTextOutlined',
    sections: [
      { title: '背景与目标', content: '<h3>背景与目标</h3><p><strong>业务背景：</strong></p><p>描述当前业务现状和存在的问题。</p><p><strong>项目目标：</strong></p><ul><li>目标 1：具体可衡量的目标</li><li>目标 2：具体可衡量的目标</li></ul><p><strong>预期收益：</strong></p><ul><li>量化收益（如效率提升 X%）</li><li>质量收益（如缺陷率降低 X%）</li></ul>' },
      { title: '需求分析', content: '<h3>需求分析</h3><p><strong>功能需求：</strong></p><ol><li>需求 1：详细描述</li><li>需求 2：详细描述</li></ol><p><strong>非功能需求：</strong></p><ul><li>性能：响应时间 &lt; Xms</li><li>安全：数据加密、权限控制</li><li>可用性：支持 X 并发用户</li></ul><p><strong>约束条件：</strong></p><ul><li>技术约束</li><li>时间约束</li><li>资源约束</li></ul>' },
      { title: '技术方案', content: '<h3>技术方案</h3><p><strong>整体架构：</strong></p><p>描述系统整体架构设计。</p><p><strong>技术选型：</strong></p><ul><li>前端：xxx</li><li>后端：xxx</li><li>数据库：xxx</li></ul><p><strong>关键设计：</strong></p><ol><li>核心模块设计说明</li><li>数据流设计</li><li>接口设计</li></ol><p><strong>技术风险：</strong></p><ul><li>风险 1 及应对方案</li><li>风险 2 及应对方案</li></ul>' },
      { title: '实施计划', content: '<h3>实施计划</h3><p><strong>阶段划分：</strong></p><table><thead><tr><th>阶段</th><th>时间</th><th>交付物</th><th>负责人</th></tr></thead><tbody><tr><td>需求确认</td><td>第 1 周</td><td>需求文档</td><td>xxx</td></tr><tr><td>设计评审</td><td>第 2 周</td><td>设计文档</td><td>xxx</td></tr><tr><td>开发实现</td><td>第 3-4 周</td><td>代码交付</td><td>xxx</td></tr><tr><td>测试验收</td><td>第 5 周</td><td>测试报告</td><td>xxx</td></tr></tbody></table><p><strong>里程碑：</strong></p><ul><li>M1：方案评审通过</li><li>M2：开发完成</li><li>M3：上线发布</li></ul>' },
      { title: '风险评估', content: '<h3>风险评估</h3><table><thead><tr><th>风险项</th><th>影响程度</th><th>发生概率</th><th>应对措施</th></tr></thead><tbody><tr><td>技术风险</td><td>高</td><td>中</td><td>技术预研、备选方案</td></tr><tr><td>进度风险</td><td>中</td><td>低</td><td>预留缓冲时间</td></tr><tr><td>资源风险</td><td>中</td><td>低</td><td>提前协调资源</td></tr></tbody></table>' },
    ],
  },
  {
    id: 'simple',
    name: '简易方案模板',
    icon: 'FileTextOutlined',
    sections: [
      { title: '方案概述', content: '<h3>方案概述</h3><p><strong>一句话描述：</strong></p><p>用一句话概括方案核心内容。</p><p><strong>解决什么问题：</strong></p><p></p><p><strong>预期效果：</strong></p><p></p>' },
      { title: '方案详情', content: '<h3>方案详情</h3><p><strong>具体做法：</strong></p><ol><li>步骤 1</li><li>步骤 2</li><li>步骤 3</li></ol><p><strong>关键决策：</strong></p><ul><li>决策 1 及原因</li><li>决策 2 及原因</li></ul>' },
      { title: '时间与资源', content: '<h3>时间与资源</h3><p><strong>预计工期：</strong></p><p><strong>所需资源：</strong></p><ul><li>人力：</li><li>工具/环境：</li></ul><p><strong>关键依赖：</strong></p><ul><li></li></ul>' },
    ],
  },
  {
    id: 'technical',
    name: '技术方案模板',
    icon: 'CodeOutlined',
    sections: [
      { title: '问题定义', content: '<h3>问题定义</h3><p><strong>现状分析：</strong></p><p>当前系统的现状和痛点。</p><p><strong>目标状态：</strong></p><p>期望达到的状态。</p><p><strong>技术指标：</strong></p><ul><li>性能指标：</li><li>可靠性指标：</li><li>可维护性指标：</li></ul>' },
      { title: '技术设计', content: '<h3>技术设计</h3><p><strong>架构图：</strong></p><p>[请在此处插入架构图]</p><p><strong>核心模块：</strong></p><ol><li>模块 A：职责、接口、依赖</li><li>模块 B：职责、接口、依赖</li></ol><p><strong>数据模型：</strong></p><p>[请描述核心数据结构]</p><p><strong>API 设计：</strong></p><table><thead><tr><th>接口</th><th>方法</th><th>说明</th></tr></thead><tbody><tr><td>/api/xxx</td><td>GET</td><td>xxx</td></tr></tbody></table>' },
      { title: '技术实现', content: '<h3>技术实现</h3><p><strong>关键代码片段：</strong></p><pre><code>// 核心逻辑伪代码</code></pre><p><strong>第三方依赖：</strong></p><ul><li>依赖 1：用途、版本</li><li>依赖 2：用途、版本</li></ul><p><strong>配置变更：</strong></p><ul><li></li></ul>' },
      { title: '测试方案', content: '<h3>测试方案</h3><p><strong>单元测试：</strong></p><ul><li>覆盖核心业务逻辑</li><li>覆盖率目标：≥ 80%</li></ul><p><strong>集成测试：</strong></p><ul><li>端到端流程验证</li></ul><p><strong>性能测试：</strong></p><ul><li>压测场景</li><li>预期 QPS</li></ul>' },
    ],
  },
  {
    id: 'review',
    name: '评审汇报模板',
    icon: 'AuditOutlined',
    sections: [
      { title: '项目背景', content: '<h3>项目背景</h3><p><strong>业务价值：</strong></p><p></p><p><strong>优先级说明：</strong></p><p></p><p><strong>相关方：</strong></p><ul><li>产品方：</li><li>技术方：</li><li>业务方：</li></ul>' },
      { title: '方案对比', content: '<h3>方案对比</h3><table><thead><tr><th>维度</th><th>方案 A</th><th>方案 B</th><th>推荐方案</th></tr></thead><tbody><tr><td>开发成本</td><td></td><td></td><td></td></tr><tr><td>维护成本</td><td></td><td></td><td></td></tr><tr><td>扩展性</td><td></td><td></td><td></td></tr><tr><td>风险</td><td></td><td></td><td></td></tr></tbody></table><p><strong>推荐理由：</strong></p><p></p>' },
      { title: '资源与排期', content: '<h3>资源与排期</h3><p><strong>团队组成：</strong></p><table><thead><tr><th>角色</th><th>人员</th><th>投入</th></tr></thead><tbody><tr><td>产品</td><td></td><td></td></tr><tr><td>前端</td><td></td><td></td></tr><tr><td>后端</td><td></td><td></td></tr><tr><td>测试</td><td></td><td></td></tr></tbody></table><p><strong>里程碑：</strong></p><table><thead><tr><th>里程碑</th><th>日期</th><th>交付物</th></tr></thead><tbody><tr><td>M1</td><td></td><td></td></tr><tr><td>M2</td><td></td><td></td></tr></tbody></table>' },
      { title: '决策请求', content: '<h3>决策请求</h3><p><strong>需要决策的事项：</strong></p><ol><li></li></ol><p><strong>建议方案：</strong></p><p></p><p><strong>风险提示：</strong></p><p></p>' },
    ],
  },
];

const SchemeDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromReqId = searchParams.get('fromReq');
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const { modal } = App.useApp();

  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [activeTab, setActiveTab] = useState('content');
  const [newFlowchartModalOpen, setNewFlowchartModalOpen] = useState(false);
  const [newFlowchartForm, setNewFlowchartForm] = useState({ name: '', description: '' });
  const [newMindMapModalOpen, setNewMindMapModalOpen] = useState(false);
  const [newMindMapForm, setNewMindMapForm] = useState({ name: '', description: '' });
  const [addAssocModalOpen, setAddAssocModalOpen] = useState(false);
  const [assocEntityType, setAssocEntityType] = useState<string>('requirement');
  const [assocSearchText, setAssocSearchText] = useState('');
  const [assocNote, setAssocNote] = useState('');
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<VersionItem | null>(null);
  const [diffModalOpen, setDiffModalOpen] = useState(false);
  const [diffVersionA, setDiffVersionA] = useState<string | null>(null);
  const [diffVersionB, setDiffVersionB] = useState<string | null>(null);
  const [diffContentA, setDiffContentA] = useState('');
  const [diffContentB, setDiffContentB] = useState('');
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveNote, setApproveNote] = useState('');
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [selectedReviewerId, setSelectedReviewerId] = useState<string | undefined>(undefined);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [changeLogInput, setChangeLogInput] = useState('');
  const [templateDrawerOpen, setTemplateDrawerOpen] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [costItems, setCostItems] = useState<CostItem[]>([]);
  const [costInitialized, setCostInitialized] = useState(false);
  const [costDrawerOpen, setCostDrawerOpen] = useState(false);
  const [quoteSelection, setQuoteSelection] = useState<{ text: string; targetType: string } | null>(null);
  const [quoteCommentText, setQuoteCommentText] = useState('');
  const contentRef = useRef<HTMLDivElement>(null);
  const commentListRef = useRef<HTMLDivElement>(null);
  const [showAllComments, setShowAllComments] = useState(false);
  const DISPLAY_LIMIT = 5;
  const [activeQuoteComment, setActiveQuoteComment] = useState<CommentItem | null>(null);

  const { data: scheme, isLoading } = useQuery({
    queryKey: ['scheme', id],
    queryFn: async () => {
      if (!id) return null;
      const res = await api.get<ApiResponse<SchemeDetail>>(`/api/schemes/${id}`);
      return res.data.data;
    },
    enabled: !!id,
  });

  const { data: projectMembers = [] } = useQuery({
    queryKey: ['project-members-for-review', scheme?.projectId],
    queryFn: async () => {
      if (!scheme?.projectId) return [];
      const res = await api.get<ApiResponse<Array<{ id: string; userId: string; user: { id: string; username: string; avatar?: string }; role: string }>>>(`/api/projects/${scheme.projectId}/members`);
      return res.data.data || [];
    },
    enabled: !!scheme?.projectId,
  });

  const { data: flowcharts = [] } = useQuery({
    queryKey: ['scheme-flowcharts', id],
    queryFn: async () => {
      if (!id) return [];
      const res = await api.get<ApiResponse<FlowchartItem[]>>(`/api/schemes/${id}/flowcharts`);
      return res.data.data || [];
    },
    enabled: !!id,
  });

  const { data: mindmaps = [] } = useQuery({
    queryKey: ['scheme-mindmaps', id],
    queryFn: async () => {
      if (!id) return [];
      const res = await api.get<ApiResponse<MindMapItem[]>>(`/api/schemes/${id}/mindmaps`);
      return res.data.data || [];
    },
    enabled: !!id,
  });

  const { data: associations = [] } = useQuery({
    queryKey: ['scheme-associations', id],
    queryFn: async () => {
      if (!id) return [];
      const res = await api.get<ApiResponse<AssociationItem[]>>(`/api/schemes/${id}/associations`);
      return res.data.data || [];
    },
    enabled: !!id,
  });

  const { data: versions = [] } = useQuery({
    queryKey: ['scheme-versions', id],
    queryFn: async () => {
      if (!id) return [];
      const res = await api.get<ApiResponse<VersionItem[]>>(`/api/schemes/${id}/versions`);
      return res.data.data || [];
    },
    enabled: !!id,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ['scheme-reviews', id],
    queryFn: async () => {
      if (!id) return [];
      const res = await api.get<ApiResponse<ReviewItem[]>>(`/api/schemes/${id}/reviews`);
      return res.data.data || [];
    },
    enabled: !!id,
  });

  const { data: searchEntities = [] } = useQuery({
    queryKey: ['search-entities', scheme?.projectId, assocEntityType, assocSearchText],
    queryFn: async () => {
      if (!scheme?.projectId || !assocSearchText) return [];
      const endpoints: Record<string, string> = {
        requirement: `/api/projects/${scheme.projectId}/requirements`,
        defect: `/api/projects/${scheme.projectId}/defects`,
        task: `/api/projects/${scheme.projectId}/tasks`,
      };
      const res = await api.get<ApiResponse<SearchEntity[]>>(endpoints[assocEntityType], {
        params: { search: assocSearchText },
      });
      return res.data.data || [];
    },
    enabled: !!scheme?.projectId && !!assocSearchText && addAssocModalOpen,
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['scheme-comments', id],
    queryFn: async () => {
      if (!id) return [];
      const res = await api.get<ApiResponse<CommentItem[]>>(`/api/schemes/${id}/comments`);
      return res.data.data || [];
    },
    enabled: !!id,
  });

  const { data: costEstimates = [] } = useQuery({
    queryKey: ['scheme-costs', id],
    queryFn: async () => {
      if (!id) return [];
      const res = await api.get<ApiResponse<CostItem[]>>(`/api/schemes/${id}/costs`);
      return res.data.data || [];
    },
    enabled: !!id,
  });

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: '请输入方案内容...' }),
    ],
    content: scheme?.contentHtml || '',
    editable: isEditing,
  });

  useEffect(() => {
    if (editor && scheme?.contentHtml !== undefined) {
      editor.commands.setContent(scheme.contentHtml || '');
    }
  }, [scheme?.contentHtml, editor]);

  useEffect(() => {
    if (editor) {
      editor.setEditable(isEditing);
    }
  }, [isEditing, editor]);

  useEffect(() => {
    if (costEstimates.length > 0 && !costInitialized) {
      setCostItems(costEstimates);
      setCostInitialized(true);
    }
  }, [costEstimates, costInitialized]);

  // 按ESC关闭批注内联面板
  useEffect(() => {
    if (!quoteSelection && !activeQuoteComment) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuoteSelection(null);
        setQuoteCommentText('');
        setActiveQuoteComment(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [quoteSelection, activeQuoteComment]);

  // 回复输入框出现时自动滚动到可见位置
  useEffect(() => {
    if (replyTo && commentListRef.current) {
      const textarea = commentListRef.current.querySelector('textarea');
      if (textarea) {
        textarea.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        textarea.focus();
      }
    }
  }, [replyTo]);

  const updateMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const res = await api.put<ApiResponse<SchemeDetail>>(`/api/schemes/${id}`, values);
      return res.data.data;
    },
    onSuccess: (savedData) => {
      toast.success('方案更新成功');
      /* 使用 setQueryData 局部更新缓存，避免重新拉取导致编辑器重置 */
      if (savedData) {
        queryClient.setQueryData(['scheme', id], (old: SchemeDetail | null | undefined) => {
          if (!old) return old;
          return { ...old, ...savedData };
        });
      }
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '方案更新失败';
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/api/schemes/${id}`);
    },
    onSuccess: () => {
      toast.success('方案已删除');
      navigate(-1);
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '方案删除失败';
      toast.error(msg);
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (reviewerId?: string) => {
      await api.post(`/api/schemes/${id}/submit`, { reviewerId });
    },
    onSuccess: () => {
      toast.success('方案已提交审查');
      queryClient.invalidateQueries({ queryKey: ['scheme', id] });
      queryClient.invalidateQueries({ queryKey: ['scheme-reviews', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '提交审查失败';
      toast.error(msg);
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (reviewNote?: string) => {
      await api.post(`/api/schemes/${id}/approve`, { reviewNote });
    },
    onSuccess: () => {
      toast.success('方案已通过审查');
      setApproveModalOpen(false);
      setApproveNote('');
      queryClient.invalidateQueries({ queryKey: ['scheme', id] });
      queryClient.invalidateQueries({ queryKey: ['scheme-reviews', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '通过审查失败';
      toast.error(msg);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async (note: string) => {
      await api.post(`/api/schemes/${id}/reject`, { note });
    },
    onSuccess: () => {
      toast.success('方案已驳回');
      setRejectModalOpen(false);
      setRejectNote('');
      queryClient.invalidateQueries({ queryKey: ['scheme', id] });
      queryClient.invalidateQueries({ queryKey: ['scheme-reviews', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '驳回失败';
      toast.error(msg);
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/api/schemes/${id}/withdraw`);
    },
    onSuccess: () => {
      toast.success('方案已撤回');
      queryClient.invalidateQueries({ queryKey: ['scheme', id] });
      queryClient.invalidateQueries({ queryKey: ['scheme-reviews', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '撤回失败';
      toast.error(msg);
    },
  });

  const createFlowchartMutation = useMutation({
    mutationFn: async (data: { name: string; description?: string }) => {
      const res = await api.post<ApiResponse<FlowchartItem>>(`/api/schemes/${id}/flowcharts`, data);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('流程图已创建');
      setNewFlowchartModalOpen(false);
      setNewFlowchartForm({ name: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['scheme-flowcharts', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '创建流程图失败';
      toast.error(msg);
    },
  });

  const deleteFlowchartMutation = useMutation({
    mutationFn: async (flowchartId: string) => {
      await api.delete(`/api/schemes/${id}/flowcharts/${flowchartId}`);
    },
    onSuccess: () => {
      toast.success('流程图已删除');
      queryClient.invalidateQueries({ queryKey: ['scheme-flowcharts', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '删除流程图失败';
      toast.error(msg);
    },
  });

  const createMindMapMutation = useMutation({
    mutationFn: async (data: { name: string; description?: string }) => {
      const res = await api.post<ApiResponse<MindMapItem>>(`/api/schemes/${id}/mindmaps`, data);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('思维导图已创建');
      setNewMindMapModalOpen(false);
      setNewMindMapForm({ name: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['scheme-mindmaps', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '创建思维导图失败';
      toast.error(msg);
    },
  });

  const deleteMindMapMutation = useMutation({
    mutationFn: async (mindmapId: string) => {
      await api.delete(`/api/schemes/${id}/mindmaps/${mindmapId}`);
    },
    onSuccess: () => {
      toast.success('思维导图已删除');
      queryClient.invalidateQueries({ queryKey: ['scheme-mindmaps', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '删除思维导图失败';
      toast.error(msg);
    },
  });

  const addAssociationMutation = useMutation({
    mutationFn: async (data: { entityType: string; entityId: string; note?: string }) => {
      await api.post(`/api/schemes/${id}/associations`, data);
    },
    onSuccess: () => {
      toast.success('关联已添加');
      setAddAssocModalOpen(false);
      setAssocSearchText('');
      setAssocNote('');
      setSelectedEntityId(null);
      queryClient.invalidateQueries({ queryKey: ['scheme-associations', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '添加关联失败';
      toast.error(msg);
    },
  });

  const deleteAssociationMutation = useMutation({
    mutationFn: async (associationId: string) => {
      await api.delete(`/api/schemes/${id}/associations/${associationId}`);
    },
    onSuccess: () => {
      toast.success('关联已删除');
      queryClient.invalidateQueries({ queryKey: ['scheme-associations', id] });
    },
    onError: (error: AxiosError<ApiResponse>) => {
      const msg = error?.response?.data?.error?.message || '删除关联失败';
      toast.error(msg);
    },
  });

  const addCommentMutation = useMutation({
    mutationFn: async (data: { content: string; parentId?: string; targetType?: string; targetId?: string; quoteText?: string }) => {
      const res = await api.post(`/api/schemes/${id}/comments`, data);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheme-comments', id] });
      setNewComment('');
      setReplyTo(null);
      setReplyContent('');
      setQuoteSelection(null);
      setQuoteCommentText('');
      toast.success('评论已添加');
    },
  });

  const resolveCommentMutation = useMutation({
    mutationFn: async ({ commentId, resolved }: { commentId: string; resolved: boolean }) => {
      const res = await api.put(`/api/schemes/${id}/comments/${commentId}/resolve`, { resolved });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheme-comments', id] });
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: async (commentId: string) => {
      await api.delete(`/api/schemes/${id}/comments/${commentId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheme-comments', id] });
      toast.success('评论已删除');
    },
  });

  const saveCostsMutation = useMutation({
    mutationFn: async (items: CostItem[]) => {
      const res = await api.post(`/api/schemes/${id}/costs`, { items });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scheme-costs', id] });
      toast.success('成本估算已保存');
    },
  });

  const copyMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/api/schemes/${id}/copy`, {});
      return res.data.data;
    },
    onSuccess: (newScheme) => {
      toast.success('方案已复制');
      navigate(`/schemes/${newScheme.id}`);
    },
    onError: () => {
      toast.error('复制方案失败');
    },
  });

  const handleStartEdit = useCallback(() => {
    if (!scheme) return;
    setEditTitle(scheme.title);
    setIsEditing(true);
  }, [scheme]);

  const handleSave = useCallback(() => {
    if (!editTitle.trim()) {
      toast.warning('方案标题不能为空');
      return;
    }
    setChangeLogInput('');
    setSaveModalOpen(true);
  }, [editTitle]);

  const handleConfirmSave = useCallback(() => {
    const htmlContent = editor?.getHTML() || '';
    updateMutation.mutate({
      title: editTitle.trim(),
      contentHtml: htmlContent,
      changeLog: changeLogInput.trim() || undefined,
    }, {
      onSuccess: () => {
        setIsEditing(false);
        setSaveModalOpen(false);
        setChangeLogInput('');
      },
    });
  }, [editTitle, editor, changeLogInput, updateMutation]);

  const handleApplyTemplate = useCallback((templateId: string, mode: 'replace' | 'append') => {
    const template = SCHEME_TEMPLATES.find((t) => t.id === templateId);
    if (!template || !editor) return;

    const htmlContent = template.sections.map((s) => s.content).join('\n');

    if (mode === 'replace') {
      editor.commands.setContent(htmlContent);
    } else {
      const currentContent = editor.getHTML();
      editor.commands.setContent(currentContent + '\n' + htmlContent);
    }

    setTemplateDrawerOpen(false);
    toast.success(`已应用「${template.name}」`);
  }, [editor]);

  const handleCancelEdit = useCallback(() => {
    setIsEditing(false);
    if (scheme?.contentHtml !== undefined && editor) {
      editor.commands.setContent(scheme.contentHtml || '');
    }
  }, [scheme?.contentHtml, editor]);

  const handleSubmit = useCallback(() => {
    setSubmitModalOpen(true);
  }, []);

  const handleApprove = useCallback(() => {
    setApproveModalOpen(true);
  }, []);

  const handleReject = useCallback(() => {
    setRejectModalOpen(true);
  }, []);

  const handleWithdraw = useCallback(() => {
    modal.confirm({
      title: '确认撤回',
      content: '撤回后方案将回到草稿状态，确认撤回？',
      okText: '撤回',
      cancelText: '取消',
      onOk: () => withdrawMutation.mutate(),
    });
  }, [withdrawMutation, modal]);

  const handleDelete = useCallback(() => {
    modal.confirm({
      title: '确认删除',
      content: `确认删除方案"${scheme?.title}"？此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => deleteMutation.mutate(),
    });
  }, [scheme, deleteMutation, modal]);

  const handleViewVersion = useCallback(async (version: VersionItem) => {
    if (version.contentHtml) {
      setSelectedVersion(version);
      setVersionModalOpen(true);
      return;
    }
    try {
      const res = await api.get<ApiResponse<VersionItem>>(`/api/schemes/${id}/versions/${version.id}`);
      const v = res.data.data;
      setSelectedVersion(v);
      setVersionModalOpen(true);
    } catch {
      toast.error('获取版本详情失败');
    }
  }, [id]);

  const handleDiffVersions = useCallback(async () => {
    if (!diffVersionA || !diffVersionB) {
      toast.warning('请选择两个版本进行对比');
      return;
    }
    try {
      const [resA, resB] = await Promise.all([
        api.get<ApiResponse<VersionItem>>(`/api/schemes/${id}/versions/${diffVersionA}`),
        api.get<ApiResponse<VersionItem>>(`/api/schemes/${id}/versions/${diffVersionB}`),
      ]);
      setDiffContentA(resA.data.data?.contentHtml || '');
      setDiffContentB(resB.data.data?.contentHtml || '');
      setDiffModalOpen(true);
    } catch {
      toast.error('获取版本内容失败');
    }
  }, [id, diffVersionA, diffVersionB]);

  const handleExportMarkdown = useCallback(() => {
    if (!scheme) return;
    let md = `# ${scheme.title}\n\n`;
    md += `> 状态: ${SCHEME_STATUS_CONFIG[scheme.status]?.label || scheme.status}\n`;
    md += `> 优先级: ${SCHEME_PRIORITY_CONFIG[scheme.priority]?.label || scheme.priority}\n`;
    md += `> 创建人: ${scheme.createdBy?.username}\n`;
    md += `> 创建时间: ${dayjs(scheme.createdAt).format('YYYY-MM-DD HH:mm')}\n\n`;
    md += `---\n\n`;

    const html = scheme.contentHtml || '';
    md = md + html
      .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '# $1\n\n')
      .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '## $1\n\n')
      .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '### $1\n\n')
      .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
      .replace(/<b[^>]*>(.*?)<\/b>/gi, '**$1**')
      .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*')
      .replace(/<i[^>]*>(.*?)<\/i>/gi, '*$1*')
      .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/\n{3,}/g, '\n\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scheme.title}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Markdown 已导出');
  }, [scheme]);

  const handleExportHtml = useCallback(() => {
    if (!scheme) return;
    const htmlContent = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${scheme.title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 800px; margin: 40px auto; padding: 0 20px; color: #333; line-height: 1.8; }
    h1 { border-bottom: 2px solid #1677ff; padding-bottom: 8px; }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    th, td { border: 1px solid #d9d9d9; padding: 8px 12px; text-align: left; }
    th { background: #fafafa; }
    pre { background: #f6f6f6; padding: 16px; border-radius: 4px; overflow-x: auto; }
    code { background: #f6f6f6; padding: 2px 6px; border-radius: 3px; }
    blockquote { border-left: 4px solid #1677ff; margin: 16px 0; padding: 8px 16px; background: #f6f8fa; }
    .meta { color: #666; font-size: 14px; margin-bottom: 24px; }
  </style>
</head>
<body>
  <h1>${scheme.title}</h1>
  <div class="meta">
    <p>状态: ${SCHEME_STATUS_CONFIG[scheme.status]?.label || scheme.status} | 优先级: ${SCHEME_PRIORITY_CONFIG[scheme.priority]?.label || scheme.priority} | 创建人: ${scheme.createdBy?.username} | 创建时间: ${dayjs(scheme.createdAt).format('YYYY-MM-DD HH:mm')}</p>
  </div>
  <hr>
  ${scheme.contentHtml || '<p>暂无内容</p>'}
</body>
</html>`;

    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scheme.title}.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('HTML 已导出');
  }, [scheme]);

  const handleCopyScheme = useCallback(() => {
    copyMutation.mutate();
  }, [copyMutation]);

  const computeDiff = (textA: string, textB: string) => {
    const linesA = textA.split('\n');
    const linesB = textB.split('\n');
    const maxLen = Math.max(linesA.length, linesB.length);
    const result: Array<{ type: 'same' | 'added' | 'removed'; line: string }> = [];

    const setA = new Set(linesA);
    const setB = new Set(linesB);

    for (let i = 0; i < maxLen; i++) {
      const lineA = linesA[i];
      const lineB = linesB[i];
      if (lineA === lineB) {
        result.push({ type: 'same', line: lineA || '' });
      } else {
        if (lineA !== undefined && !setB.has(lineA)) {
          result.push({ type: 'removed', line: lineA });
        }
        if (lineB !== undefined && !setA.has(lineB)) {
          result.push({ type: 'added', line: lineB });
        }
      }
    }
    return result;
  };

  const isCreator = scheme?.createdBy?.id === currentUser?.id;
  const isReviewer = scheme?.reviewer?.id === currentUser?.id;
  const isAdmin = currentUser?.role === 'admin';

  const canEdit = isEditing || ((scheme?.status === 'draft' || scheme?.status === 'revision_needed') && (isCreator || isAdmin));
  const canSubmit = (scheme?.status === 'draft' || scheme?.status === 'revision_needed') && (isCreator || isAdmin);
  const canApprove = (scheme?.status === 'submitted' || scheme?.status === 'reviewing') && (isReviewer || isAdmin);
  const canReject = (scheme?.status === 'submitted' || scheme?.status === 'reviewing') && (isReviewer || isAdmin);
  const canWithdraw = (scheme?.status === 'submitted' || scheme?.status === 'reviewing') && (isCreator || isAdmin);

  if (isLoading) {
    return <PageSkeleton statCards={4} chart chartHeight={200} table tableRows={6} />;
  }

  if (!scheme) {
    return (
      <div className="page-fade-in">
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)} style={{ marginBottom: 24 }}>
          返回
        </Button>
        <Empty description="方案不存在或已被删除" />
      </div>
    );
  }

  const renderReviewWorkflow = () => {
    const statusSteps = [
      { key: 'draft', title: '草稿', content: '编辑方案内容' },
      { key: 'submitted', title: '已提交', content: '等待审查' },
      { key: 'reviewing', title: '审查中', content: '审查人审核中' },
      { key: 'approved', title: '已通过', content: '方案审查通过' },
    ];

    let currentStep = 0;
    if (scheme.status === 'submitted') currentStep = 1;
    else if (scheme.status === 'reviewing') currentStep = 2;
    else if (scheme.status === 'approved') currentStep = 3;
    else if (scheme.status === 'revision_needed') currentStep = 1;

    const stepStatus = scheme.status === 'revision_needed' ? 'error' : scheme.status === 'approved' ? 'finish' : scheme.status === 'draft' ? 'wait' : 'process';

    return (
      <Card size="small" style={{ marginBottom: 16 }}>
        <Steps
          current={currentStep}
          status={stepStatus}
          size="small"
          items={statusSteps.map((step, index) => ({
            title: step.title,
            content: index === currentStep ? step.content : undefined,
          }))}
        />
        {scheme.status === 'revision_needed' && scheme.reviewNote && (
          <Alert
            type="warning"
            showIcon
            message="审查意见"
            description={scheme.reviewNote}
            style={{ marginTop: 12 }}
          />
        )}
      </Card>
    );
  };

  const renderToolbar = () => {
    if (!isEditing || !editor) return null;
    return (
      <div
        style={{
          display: 'flex',
          gap: 4,
          padding: '8px 12px',
          borderBottom: '1px solid #f0f0f0',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <Tooltip title="加粗">
          <Button
            size="small"
            type={editor.isActive('bold') ? 'primary' : 'default'}
            icon={<BoldOutlined />}
            onClick={() => editor.chain().focus().toggleBold().run()}
          />
        </Tooltip>
        <Tooltip title="斜体">
          <Button
            size="small"
            type={editor.isActive('italic') ? 'primary' : 'default'}
            icon={<ItalicOutlined />}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          />
        </Tooltip>
        <Tooltip title="标题">
          <Button
            size="small"
            type={editor.isActive('heading', { level: 2 }) ? 'primary' : 'default'}
            icon={<FontSizeOutlined />}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          />
        </Tooltip>
        <Tooltip title="无序列表">
          <Button
            size="small"
            type={editor.isActive('bulletList') ? 'primary' : 'default'}
            icon={<UnorderedListOutlined />}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          />
        </Tooltip>
        <Tooltip title="有序列表">
          <Button
            size="small"
            type={editor.isActive('orderedList') ? 'primary' : 'default'}
            icon={<OrderedListOutlined />}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          />
        </Tooltip>
        <Tooltip title="代码块">
          <Button
            size="small"
            type={editor.isActive('codeBlock') ? 'primary' : 'default'}
            icon={<CodeOutlined />}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          />
        </Tooltip>
        <Tooltip title="引用">
          <Button
            size="small"
            type={editor.isActive('blockquote') ? 'primary' : 'default'}
            icon={<MessageOutlined />}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          />
        </Tooltip>
        <div style={{ width: 1, height: 20, background: '#e8e8e8', margin: '0 4px' }} />
        <Tooltip title="使用标准模板填充内容">
          <Button
            size="small"
            icon={<SnippetsOutlined />}
            onClick={() => setTemplateDrawerOpen(true)}
          >
            模板
          </Button>
        </Tooltip>
      </div>
    );
  };

  const renderVersionsTab = () => (
    <div>
      {versions.length >= 2 && (
        <Card size="small" style={{ marginBottom: 16 }}>
          <Space wrap>
            <Text strong>版本对比：</Text>
            <Select
              style={{ width: 200 }}
              placeholder="选择版本 A"
              value={diffVersionA}
              onChange={setDiffVersionA}
              options={versions.map((v) => ({
                label: `v${v.versionNumber} - ${v.title}`,
                value: v.id,
              }))}
            />
            <Text>vs</Text>
            <Select
              style={{ width: 200 }}
              placeholder="选择版本 B"
              value={diffVersionB}
              onChange={setDiffVersionB}
              options={versions.map((v) => ({
                label: `v${v.versionNumber} - ${v.title}`,
                value: v.id,
              }))}
            />
            <Button
              icon={<DiffOutlined />}
              onClick={handleDiffVersions}
              disabled={!diffVersionA || !diffVersionB}
            >
              对比
            </Button>
          </Space>
        </Card>
      )}
      {versions.length === 0 ? (
        <Empty description="暂无版本历史" />
      ) : (
        <Timeline
          items={versions.map((v) => ({
            color: 'blue',
            icon: (
              <div style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: '#e6f7ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                fontWeight: 700,
                color: '#1677ff',
                border: '2px solid #91d5ff',
              }}>
                v{v.versionNumber}
              </div>
            ),
            content: (
              <Card
                size="small"
                hoverable
                style={{ marginBottom: 8 }}
                onClick={() => handleViewVersion(v)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text strong>{v.title}</Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    <ClockCircleOutlined style={{ marginRight: 4 }} />
                    {dayjs(v.createdAt).format('YYYY-MM-DD HH:mm')}
                  </Text>
                </div>
                {v.changeLog && (
                  <Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 12 }}>
                    {v.changeLog}
                  </Text>
                )}
                <Space style={{ marginTop: 4 }}>
                  <Avatar size="small" icon={<UserOutlined />}>
                    {v.createdBy?.username?.[0]}
                  </Avatar>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {v.createdBy?.username || '未知'}
                  </Text>
                </Space>
              </Card>
            ),
          }))}
        />
      )}
    </div>
  );

  const renderReviewsTab = () => (
    <div>
      {renderReviewWorkflow()}
      {reviews.length === 0 ? (
        <Empty description="暂无审查记录" />
      ) : (
        <Timeline
          items={reviews.map((r) => {
            const cfg = REVIEW_ACTION_CONFIG[r.action];
            const actionIcons: Record<string, React.ReactNode> = {
              submit: <SendOutlined />,
              approve: <CheckCircleOutlined />,
              reject: <CloseCircleOutlined />,
              withdraw: <RollbackOutlined />,
            };
            return {
              color: cfg?.color === 'green' ? 'green' : cfg?.color === 'red' ? 'red' : cfg?.color === 'gray' ? 'gray' : 'blue',
              icon: (
                <div style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: cfg?.color === 'green' ? '#f6ffed' : cfg?.color === 'red' ? '#fff2f0' : cfg?.color === 'gray' ? '#f5f5f5' : '#e6f7ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 14,
                  color: cfg?.color === 'green' ? '#52c41a' : cfg?.color === 'red' ? '#ff4d4f' : cfg?.color === 'gray' ? '#8c8c8c' : '#1677ff',
                }}>
                  {actionIcons[r.action]}
                </div>
              ),
              content: (
                <Card size="small" style={{ marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <Space>
                      <Tag color={cfg?.color || 'blue'}>{cfg?.label || r.action}</Tag>
                      {r.reviewer && (
                        <Space size={4}>
                          <Avatar size="small" src={r.reviewer.avatar} icon={<UserOutlined />}>
                            {r.reviewer.username?.[0]}
                          </Avatar>
                          <Text>{r.reviewer.username}</Text>
                        </Space>
                      )}
                    </Space>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      <ClockCircleOutlined style={{ marginRight: 4 }} />
                      {dayjs(r.createdAt).format('YYYY-MM-DD HH:mm')}
                    </Text>
                  </div>
                  {r.note && (
                    <div style={{
                      padding: '8px 12px',
                      background: cfg?.color === 'red' ? '#fff2f0' : '#f6f6f6',
                      borderRadius: 6,
                      borderLeft: `3px solid ${cfg?.color === 'red' ? '#ff4d4f' : '#d9d9d9'}`,
                    }}>
                      <Text type="secondary" style={{ fontSize: 13 }}>{r.note}</Text>
                    </div>
                  )}
                </Card>
              ),
            };
          })}
        />
      )}
    </div>
  );

  const renderCommentsTab = () => {
    const contentHtml = scheme?.contentHtml || '<p style="color:#999">暂无内容</p>';
    const quoteComments = comments.filter((c: CommentItem) => c.quoteText);
    const unresolvedCount = quoteComments.filter((c: CommentItem) => !c.resolved).length;

    // 为方案内容中的批注文字添加高亮
    const highlightQuoteText = (html: string): string => {
      if (!quoteComments.length) return html;
      let result = html;
      // 按quoteText长度降序排序，避免短文本误匹配
      const sortedComments = [...quoteComments].sort((a, b) => (b.quoteText?.length || 0) - (a.quoteText?.length || 0));
      for (const comment of sortedComments) {
        if (!comment.quoteText) continue;
        // 转义正则特殊字符
        const escapedText = comment.quoteText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escapedText, 'g');
        const bgColor = comment.resolved ? '#e6f7e6' : '#fff3cd';
        const borderColor = comment.resolved ? '#52c41a' : '#faad14';
        result = result.replace(regex, `<mark class="quote-highlight" data-comment-id="${comment.id}" style="background:${bgColor};border-bottom:2px solid ${borderColor};padding:1px 2px;border-radius:2px;cursor:pointer;">${comment.quoteText}</mark>`);
      }
      return result;
    };

    // 处理点击高亮文字 → 右侧面板显示批注详情
    const handleContentClick = (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.classList.contains('quote-highlight')) {
        const commentId = target.getAttribute('data-comment-id');
        const comment = quoteComments.find(c => c.id === commentId);
        if (comment) {
          setActiveQuoteComment(comment);
          setQuoteSelection(null);
          setQuoteCommentText('');
          // 滚动到右侧评论区
          setTimeout(() => {
            commentListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 100);
        }
      } else {
        setActiveQuoteComment(null);
      }
    };

    // 选中文字 → 右侧面板显示添加批注表单
    const handleContentMouseUp = () => {
      const selection = window.getSelection();
      const selectedText = selection?.toString().trim();
      if (selectedText && selectedText.length > 0) {
        setActiveQuoteComment(null);
        setQuoteSelection({ text: selectedText, targetType: 'content' });
        setQuoteCommentText('');
        // 滚动到右侧评论区
        setTimeout(() => {
          commentListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
    };

    const handleAddQuoteComment = () => {
      if (!quoteCommentText.trim()) return;
      addCommentMutation.mutate({
        content: quoteCommentText,
        targetType: quoteSelection?.targetType,
        quoteText: quoteSelection?.text,
      });
    };

    return (
      <div style={{ display: 'flex', gap: 16, height: '100%' }}>
          {/* 左侧：方案内容（可独立滚动） */}
          <div style={{ flex: '1 1 58%', minWidth: 0, height: '100%', overflowY: 'auto' }}>
          <div style={{ position: 'relative' }} ref={contentRef}>
            <Card
              size="small"
              title={
                <Space>
                  <FileTextOutlined />
                  <span>方案内容</span>
                  {quoteComments.length > 0 && (
                    <Tag color={unresolvedCount > 0 ? 'orange' : 'green'}>
                      {unresolvedCount > 0 ? `${unresolvedCount} 条待处理` : '全部已解决'}
                    </Tag>
                  )}
                </Space>
              }
              extra={
                <Text type="secondary" style={{ fontSize: 12 }}>选中文字可添加批注</Text>
              }
              style={{ marginBottom: 16 }}
            >
              <div
                onMouseUp={handleContentMouseUp}
                onClick={handleContentClick}
                style={{
                  minHeight: 300,
                  padding: '8px 0',
                  lineHeight: 1.8,
                  cursor: 'text',
                  userSelect: 'text',
                }}
                dangerouslySetInnerHTML={{ __html: highlightQuoteText(sanitizeHtml(contentHtml)) }}
              />
              </Card>
            </div>
          </div>

        {/* 右侧：评论与批注区（独立滚动，始终可见） */}
        <div style={{ flex: '0 0 42%', minWidth: 0, height: '100%', overflowY: 'auto' }} ref={commentListRef}>
          {/* 情况1：点击高亮文字 → 内联显示批注详情 */}
          {activeQuoteComment ? (
            <Card
              size="small"
              title={
                <Space>
                  <MessageOutlined style={{ color: '#1677ff' }} />
                  <span>批注详情</span>
                  {activeQuoteComment.resolved && <Tag color="green" style={{ margin: 0 }}>已解决</Tag>}
                </Space>
              }
              extra={
                <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setActiveQuoteComment(null)}>
                  返回列表
                </Button>
              }
              style={{ marginBottom: 12 }}
              styles={{ body: { padding: '12px' } }}
            >
              {/* 引用文本 */}
              {activeQuoteComment.quoteText && (
                <div style={{ padding: '8px 10px', marginBottom: 10, background: activeQuoteComment.resolved ? '#e6f7e6' : '#fffbe6', borderRadius: 4, borderLeft: `3px solid ${activeQuoteComment.resolved ? '#52c41a' : '#faad14'}`, fontSize: 12, color: '#595959', lineHeight: 1.6 }}>
                  {'"'}{activeQuoteComment.quoteText.length > 120 ? activeQuoteComment.quoteText.slice(0, 120) + '...' : activeQuoteComment.quoteText}{'"'}
                </div>
              )}
              {/* 批注头部 */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Space size={6}>
                  <div style={{
                    width: 20, height: 20, borderRadius: '50%',
                    background: activeQuoteComment.resolved ? '#d9d9d9' : '#1677ff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10, color: '#fff', fontWeight: 500,
                  }}>
                    {activeQuoteComment.createdBy?.username?.[0] || '?'}
                  </div>
                  <Text style={{ fontSize: 12, color: '#595959', fontWeight: 500 }}>{activeQuoteComment.createdBy?.username}</Text>
                  <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(activeQuoteComment.createdAt).format('YYYY-MM-DD HH:mm')}</Text>
                </Space>
              </div>
              {/* 批注内容 */}
              <div style={{ fontSize: 13, lineHeight: 1.8, marginBottom: 10, padding: '4px 0' }}>{activeQuoteComment.content}</div>

              {/* 回复列表 */}
              {activeQuoteComment.replies && activeQuoteComment.replies.length > 0 && (
                <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #f5f5f5' }}>
                  <Text type="secondary" style={{ fontSize: 11, marginBottom: 6, display: 'block' }}>
                    回复 ({activeQuoteComment.replies.length})
                  </Text>
                  {activeQuoteComment.replies.map((reply: CommentReply) => (
                    <div key={reply.id} style={{ marginBottom: 6, padding: '6px 8px', background: '#fafafa', borderRadius: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                        <Space size={4}>
                          <div style={{
                            width: 16, height: 16, borderRadius: '50%', background: '#8c8c8c',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 9, color: '#fff',
                          }}>
                            {reply.createdBy?.username?.[0] || '?'}
                          </div>
                          <Text style={{ fontSize: 11, color: '#595959' }}>{reply.createdBy?.username}</Text>
                          <Text type="secondary" style={{ fontSize: 10 }}>{dayjs(reply.createdAt).format('MM-DD HH:mm')}</Text>
                        </Space>
                      </div>
                      <div style={{ fontSize: 12, lineHeight: 1.5, paddingLeft: 20 }}>{reply.content}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* 回复输入框 */}
              {replyTo === activeQuoteComment.id ? (
                <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid #f5f5f5' }}>
                  <Input.TextArea
                    value={replyContent}
                    onChange={(e) => setReplyContent(e.target.value)}
                    placeholder="回复此批注..."
                    rows={2}
                    maxLength={500}
                    autoFocus
                    style={{ fontSize: 13 }}
                  />
                  <Space style={{ marginTop: 6 }} size={4}>
                    <Button size="small" type="primary" onClick={() => addCommentMutation.mutate({ content: replyContent, parentId: activeQuoteComment.id })} disabled={!replyContent.trim()}>回复</Button>
                    <Button size="small" onClick={() => { setReplyTo(null); setReplyContent(''); }}>取消</Button>
                  </Space>
                </div>
              ) : (
                <Button type="link" size="small" style={{ padding: 0, marginTop: 8, fontSize: 12 }} onClick={() => setReplyTo(activeQuoteComment.id)}>
                  回复此批注
                </Button>
              )}

              {/* 操作按钮 */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4, borderTop: '1px solid #f5f5f5', paddingTop: 8, marginTop: 8 }}>
                <Tooltip title={activeQuoteComment.resolved ? '取消解决' : '标记为已解决'}>
                  <Button type="text" size="small" style={{ color: '#8c8c8c', padding: '0 8px' }}
                    icon={activeQuoteComment.resolved ? <CloseCircleOutlined /> : <CheckCircleOutlined />}
                    onClick={() => resolveCommentMutation.mutate({ commentId: activeQuoteComment.id, resolved: !activeQuoteComment.resolved })}
                  >
                    {activeQuoteComment.resolved ? '取消解决' : '已解决'}
                  </Button>
                </Tooltip>
                <Popconfirm title="确认删除此批注？" onConfirm={() => { deleteCommentMutation.mutate(activeQuoteComment.id); setActiveQuoteComment(null); }}>
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} style={{ padding: '0 8px' }}>
                    删除
                  </Button>
                </Popconfirm>
              </div>
            </Card>
          ) : quoteSelection ? (
            /* 情况2：选中文字 → 内联显示添加批注表单 */
            <Card
              size="small"
              title={
                <Space>
                  <MessageOutlined style={{ color: '#1677ff' }} />
                  <span>添加批注</span>
                </Space>
              }
              extra={
                <Button type="link" size="small" style={{ padding: 0 }} onClick={() => { setQuoteSelection(null); setQuoteCommentText(''); }}>
                  取消
                </Button>
              }
              style={{ marginBottom: 12 }}
              styles={{ body: { padding: '12px' } }}
            >
              <div style={{ marginBottom: 10 }}>
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>引用内容：</Text>
                <div style={{ padding: '8px 10px', background: '#fffbe6', borderRadius: 4, borderLeft: '3px solid #faad14', fontSize: 12, color: '#595959', lineHeight: 1.6, maxHeight: 80, overflow: 'auto' }}>
                  {'"'}{quoteSelection.text.length > 150 ? quoteSelection.text.slice(0, 150) + '...' : quoteSelection.text}{'"'}
                </div>
              </div>
              <Input.TextArea
                value={quoteCommentText}
                onChange={(e) => setQuoteCommentText(e.target.value)}
                placeholder="输入批注内容..."
                rows={3}
                maxLength={1000}
                autoFocus
                style={{ fontSize: 13 }}
              />
              <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text type="secondary" style={{ fontSize: 11 }}>{quoteCommentText.length}/1000</Text>
                <Space size={6}>
                  <Button size="small" onClick={() => { setQuoteSelection(null); setQuoteCommentText(''); }}>
                    取消
                  </Button>
                  <Button
                    type="primary"
                    size="small"
                    onClick={handleAddQuoteComment}
                    loading={addCommentMutation.isPending}
                    disabled={!quoteCommentText.trim()}
                  >
                    提交批注
                  </Button>
                </Space>
              </div>
            </Card>
          ) : (
            /* 情况3：默认 → 发表评论 + 评论列表 */
            <>
              {/* 添加通用评论 */}
              <Card
                size="small"
                title={<Space><CommentOutlined /> 发表评论</Space>}
                style={{ marginBottom: 12 }}
                styles={{ body: { padding: '12px' } }}
              >
                <Input.TextArea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="发表全局评论，对方案整体提出意见或建议..."
                  rows={2}
                  maxLength={1000}
                  showCount
                  style={{ fontSize: 13 }}
                />
                <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    type="primary"
                    size="small"
                    icon={<CommentOutlined />}
                    onClick={() => addCommentMutation.mutate({ content: newComment })}
                    loading={addCommentMutation.isPending}
                    disabled={!newComment.trim()}
                  >
                    发表评论
                  </Button>
                </div>
              </Card>

              {/* 评论列表 */}
              <div>
                <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Text strong style={{ fontSize: 13 }}>
                    <MessageOutlined style={{ marginRight: 4, color: '#1677ff' }} />
                    评论
                  </Text>
                  <Tag color="blue" style={{ margin: 0 }}>{comments.length}</Tag>
                </div>
                {comments.length === 0 ? (
                  <Empty description="暂无评论，发表第一条吧" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: '24px 0' }} />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {(showAllComments ? comments : comments.slice(0, DISPLAY_LIMIT)).map((comment: CommentItem) => (
                      <div
                        key={comment.id}
                        style={{
                          padding: '10px 12px',
                          background: '#fff',
                          borderRadius: 6,
                          border: '1px solid #f0f0f0',
                          opacity: comment.resolved ? 0.7 : 1,
                        }}
                      >
                        {/* 评论头部：用户名 + 时间 + 操作 */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <Space size={6}>
                            <div style={{
                              width: 18, height: 18, borderRadius: '50%',
                              background: comment.resolved ? '#d9d9d9' : '#1677ff',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 10, color: '#fff', fontWeight: 500,
                            }}>
                              {comment.createdBy?.username?.[0] || '?'}
                            </div>
                            <Text style={{ fontSize: 12, color: '#595959' }}>{comment.createdBy?.username}</Text>
                            <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(comment.createdAt).format('MM-DD HH:mm')}</Text>
                          </Space>
                          <Space size={2}>
                            {comment.resolved && (
                              <Tag color="green" style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>
                                已解决
                              </Tag>
                            )}
                            <Tooltip title={comment.resolved ? '取消解决' : '标记为已解决'}>
                              <Button type="text" size="small" style={{ color: '#8c8c8c', padding: '0 2px' }}
                                icon={comment.resolved ? <CloseCircleOutlined /> : <CheckCircleOutlined />}
                                onClick={() => resolveCommentMutation.mutate({ commentId: comment.id, resolved: !comment.resolved })}
                              />
                            </Tooltip>
                            <Popconfirm title="确认删除此评论？" onConfirm={() => deleteCommentMutation.mutate(comment.id)}>
                              <Button type="text" size="small" danger icon={<DeleteOutlined />} style={{ padding: '0 2px' }} />
                            </Popconfirm>
                          </Space>
                        </div>

                        {/* 引用文本 */}
                        {comment.quoteText && (
                          <div style={{ padding: '4px 8px', marginBottom: 4, background: 'rgba(0,0,0,0.04)', borderRadius: 3, fontSize: 11, color: '#888', fontStyle: 'italic' }}>
                            {comment.quoteText.length > 60 ? comment.quoteText.slice(0, 60) + '...' : comment.quoteText}
                          </div>
                        )}

                        {/* 评论内容 */}
                        <div style={{ fontSize: 13, lineHeight: 1.6 }}>{comment.content}</div>

                        {/* 回复列表 */}
                        {comment.replies && comment.replies.length > 0 && (
                          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #f5f5f5' }}>
                            {comment.replies.map((reply: CommentReply) => (
                              <div key={reply.id} style={{ marginBottom: 4, padding: '6px 8px', background: '#fafafa', borderRadius: 4 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                                  <Space size={4}>
                                    <div style={{
                                      width: 16, height: 16, borderRadius: '50%', background: '#8c8c8c',
                                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                                      fontSize: 9, color: '#fff',
                                    }}>
                                      {reply.createdBy?.username?.[0] || '?'}
                                    </div>
                                    <Text style={{ fontSize: 11, color: '#595959' }}>{reply.createdBy?.username}</Text>
                                    <Text type="secondary" style={{ fontSize: 10 }}>{dayjs(reply.createdAt).format('MM-DD HH:mm')}</Text>
                                  </Space>
                                </div>
                                <div style={{ fontSize: 12, lineHeight: 1.5, paddingLeft: 20 }}>{reply.content}</div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* 回复输入 */}
                        {replyTo === comment.id ? (
                          <div style={{ marginTop: 8 }}>
                            <Input.TextArea
                              value={replyContent}
                              onChange={(e) => setReplyContent(e.target.value)}
                              placeholder="回复..."
                              rows={2}
                              maxLength={500}
                              style={{ fontSize: 13 }}
                            />
                            <Space style={{ marginTop: 4 }} size={4}>
                              <Button size="small" type="primary" onClick={() => addCommentMutation.mutate({ content: replyContent, parentId: comment.id })} disabled={!replyContent.trim()}>回复</Button>
                              <Button size="small" onClick={() => { setReplyTo(null); setReplyContent(''); }}>取消</Button>
                            </Space>
                          </div>
                        ) : (
                          <Button type="link" size="small" style={{ padding: 0, marginTop: 4, fontSize: 12 }} onClick={() => setReplyTo(comment.id)}>
                            回复
                          </Button>
                        )}
                      </div>
                    ))}
                    {comments.length > DISPLAY_LIMIT && (
                      <Button type="link" size="small" style={{ padding: 0, fontSize: 12 }} onClick={() => setShowAllComments(!showAllComments)}>
                        {showAllComments ? '收起' : `查看全部 ${comments.length} 条评论`}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderCostsTab = () => {
    const totalCost = costItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0), 0);

    return (
      <div>
        <Card size="small" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text strong>成本明细</Text>
            <Space>
              <Button size="small" icon={<PlusOutlined />} onClick={() => setCostItems([...costItems, { type: 'labor', role: '', description: '', unit: '人天', quantity: 0, unitCost: 0 }])}>
                添加行
              </Button>
              <Button size="small" type="primary" onClick={() => saveCostsMutation.mutate(costItems)} loading={saveCostsMutation.isPending}>
                保存
              </Button>
            </Space>
          </div>
        </Card>

        {costItems.length === 0 ? (
          <Empty description="暂无成本估算，点击上方「添加行」开始" />
        ) : (
          <div>
            {costItems.map((item, index) => (
              <Card key={index} size="small" style={{ marginBottom: 8 }}>
                <Row gutter={12} align="middle">
                  <Col span={3}>
                    <Select
                      value={item.type}
                      onChange={(val) => {
                        const updated = [...costItems];
                        updated[index].type = val;
                        setCostItems(updated);
                      }}
                      size="small"
                      style={{ width: '100%' }}
                      options={[
                        { value: 'labor', label: '人力' },
                        { value: 'resource', label: '资源' },
                        { value: 'other', label: '其他' },
                      ]}
                    />
                  </Col>
                  <Col span={4}>
                    <Input size="small" placeholder="角色/名称" value={item.role || ''} onChange={(e) => { const updated = [...costItems]; updated[index].role = e.target.value; setCostItems(updated); }} />
                  </Col>
                  <Col span={5}>
                    <Input size="small" placeholder="描述" value={item.description || ''} onChange={(e) => { const updated = [...costItems]; updated[index].description = e.target.value; setCostItems(updated); }} />
                  </Col>
                  <Col span={2}>
                    <Input size="small" placeholder="单位" value={item.unit || ''} onChange={(e) => { const updated = [...costItems]; updated[index].unit = e.target.value; setCostItems(updated); }} />
                  </Col>
                  <Col span={3}>
                    <InputNumber size="small" placeholder="数量" value={item.quantity} min={0} style={{ width: '100%' }} onChange={(val) => { const updated = [...costItems]; updated[index].quantity = val || 0; setCostItems(updated); }} />
                  </Col>
                  <Col span={3}>
                    <InputNumber size="small" placeholder="单价" value={item.unitCost} min={0} style={{ width: '100%' }} onChange={(val) => { const updated = [...costItems]; updated[index].unitCost = val || 0; setCostItems(updated); }} />
                  </Col>
                  <Col span={3}>
                    <Text strong>¥{((Number(item.quantity) || 0) * (Number(item.unitCost) || 0)).toLocaleString()}</Text>
                  </Col>
                  <Col span={1}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} onClick={() => setCostItems(costItems.filter((_, i) => i !== index))} />
                  </Col>
                </Row>
              </Card>
            ))}

            <Card size="small" style={{ background: '#fafafa' }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 16 }}>
                <Text>共 {costItems.length} 项</Text>
                <Text strong style={{ fontSize: 18, color: '#1677ff' }}>
                  总计：¥{totalCost.toLocaleString()}
                </Text>
              </div>
            </Card>
          </div>
        )}
      </div>
    );
  };

  const renderSidebar = () => {
    const totalCost = costItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0), 0);

    return (
      <div>
        {/* 方案元信息 */}
        <Card
          title={<Space><FileTextOutlined /> <span>方案信息</span></Space>}
          size="small"
          style={{ marginBottom: 16 }}
        >
          <Descriptions column={1} size="small" colon={false} items={[
            { key: '1', label: <><ProjectOutlined /> 项目</>, children: scheme.project?.name || '未知' },
            ...(scheme.category ? [{ key: '2', label: '分类', children: <Tag>{scheme.category}</Tag> }] : []),
            { key: '3', label: <><TagsOutlined /> 标签</>, children: scheme.tags?.length > 0 ? scheme.tags.map((tag) => <Tag key={tag}>{tag}</Tag>) : <Text type="secondary">无</Text> },
            { key: '4', label: <><UserOutlined /> 创建人</>, children: scheme.createdBy?.username || '未知' },
            { key: '5', label: <><ClockCircleOutlined /> 创建时间</>, children: dayjs(scheme.createdAt).format('YYYY-MM-DD HH:mm') },
            { key: '6', label: '更新时间', children: dayjs(scheme.updatedAt).format('YYYY-MM-DD HH:mm') },
            ...(scheme.currentVersion !== undefined ? [{ key: '7', label: '当前版本', children: `v${scheme.currentVersion}` }] : []),
            ...(scheme.reviewer ? [{ key: '8', label: <><AuditOutlined /> 审查人</>, children: scheme.reviewer.username }] : []),
            ...(scheme.reviewedAt ? [{ key: '9', label: '审查时间', children: dayjs(scheme.reviewedAt).format('YYYY-MM-DD HH:mm') }] : []),
          ]} />
        </Card>

        {/* 关联管理（紧凑版） */}
        <Card
          title={<Space><LinkOutlined /> <span>关联</span> <Tag>{associations.length}</Tag></Space>}
          size="small"
          style={{ marginBottom: 16 }}
          extra={
            <Button
              type="link"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => setAddAssocModalOpen(true)}
              disabled={scheme.status !== 'draft' && scheme.status !== 'revision_needed'}
              style={{ padding: 0 }}
            >
              添加
            </Button>
          }
        >
          {associations.length === 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>暂无关联</Text>
          ) : (
            <Space orientation="vertical" style={{ width: '100%' }} size={4}>
              {associations.slice(0, 5).map((assoc) => (
                <div key={assoc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0' }}>
                  <Space size={4}>
                    <Tag color="blue" style={{ margin: 0, fontSize: 11 }}>{assoc.entityType === 'requirement' ? '需求' : assoc.entityType === 'task' ? '任务' : assoc.entityType}</Tag>
                    <Text style={{ fontSize: 12 }} ellipsis>{assoc.entity?.title || assoc.entityId}</Text>
                  </Space>
                  {(isCreator || isAdmin) && (
                    <Popconfirm title="确认移除此关联？" onConfirm={() => deleteAssociationMutation.mutate(assoc.id)}>
                      <Button type="text" size="small" danger icon={<DeleteOutlined />} style={{ padding: 0, minWidth: 'auto' }} />
                    </Popconfirm>
                  )}
                </div>
              ))}
              {associations.length > 5 && (
                <Text type="secondary" style={{ fontSize: 11 }}>还有 {associations.length - 5} 条关联...</Text>
              )}
            </Space>
          )}
        </Card>

        {/* 成本估算（紧凑版） */}
        <Card
          title={<Space><FileTextOutlined /> <span>成本估算</span></Space>}
          size="small"
          style={{ marginBottom: 16 }}
          extra={
            <Space size={4}>
              <Text strong style={{ fontSize: 14, color: '#fa8c16' }}>&#165;{totalCost.toLocaleString()}</Text>
              <Button type="link" size="small" onClick={() => setCostDrawerOpen(true)} style={{ padding: 0, fontSize: 12 }}>管理</Button>
            </Space>
          }
        >
          {costItems.length === 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>暂无成本项</Text>
          ) : (
            <Space orientation="vertical" style={{ width: '100%' }} size={4}>
              {costItems.slice(0, 5).map((item) => (
                <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 0' }}>
                  <Text style={{ fontSize: 12 }} ellipsis>{item.description || item.role || item.type}</Text>
                  <Text style={{ fontSize: 12, color: '#fa8c16' }}>&#165;{((Number(item.quantity) || 0) * (Number(item.unitCost) || 0)).toLocaleString()}</Text>
                </div>
              ))}
              {costItems.length > 5 && (
                <Text type="secondary" style={{ fontSize: 11 }}>还有 {costItems.length - 5} 项...</Text>
              )}
            </Space>
          )}
        </Card>

        {/* 危险操作 */}
        {(isCreator || isAdmin) && !isEditing && (
          <Card size="small">
            <Popconfirm title="确认删除此方案？" onConfirm={handleDelete} okText="删除" cancelText="取消">
              <Button block danger icon={<DeleteOutlined />} loading={deleteMutation.isPending}>
                删除方案
              </Button>
            </Popconfirm>
          </Card>
        )}
      </div>
    );
  };

  const tabItems = [
    // 第1组：方案内容（编写区 - 最核心的工作区域）
    {
      key: 'content',
      label: (
        <Space>
          <EditOutlined />
          方案内容
        </Space>
      ),
      children: (
        <Card>
          {renderToolbar()}
          {isEditing ? (
            <div style={{ minHeight: 400 }}>
              <EditorContent editor={editor} />
            </div>
          ) : (
            <div
              style={{ minHeight: 400, padding: '8px 0', lineHeight: 1.8 }}
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(scheme.contentHtml || '<p style="color:#999">暂无内容</p>') }}
            />
          )}
        </Card>
      ),
    },
    // 第2组：可视化设计（流程图 + 思维导图）
    {
      key: 'visual',
      label: (
        <Space>
          <ApartmentOutlined />
          可视化设计
          <Text type="secondary" style={{ fontSize: 11 }}>
            ({flowcharts.length + mindmaps.length})
          </Text>
        </Space>
      ),
      children: (
        <div>
          {/* 流程图区域 */}
          <div style={{ marginBottom: 32 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text strong style={{ fontSize: 15 }}>流程图</Text>
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => setNewFlowchartModalOpen(true)}
                disabled={scheme.status !== 'draft' && scheme.status !== 'revision_needed'}
              >
                新建流程图
              </Button>
            </div>
            {flowcharts.length === 0 ? (
              <Empty description="暂无流程图" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <Row gutter={[16, 16]}>
                {flowcharts.map((fc) => (
                  <Col xs={24} sm={12} md={8} key={fc.id}>
                    <Card
                      hoverable
                      onClick={() => navigate(`/schemes/${id}/flowcharts/${fc.id}${scheme.status === 'approved' ? '?readonly=true' : ''}`)}
                      style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}
                      styles={{ body: { padding: 0 } }}
                      actions={[
                        <Popconfirm
                          key="delete"
                          title="确认删除此流程图？"
                          onConfirm={(e) => { e?.stopPropagation(); deleteFlowchartMutation.mutate(fc.id); }}
                          okText="删除"
                          cancelText="取消"
                        >
                          <DeleteOutlined onClick={(e) => e.stopPropagation()} />
                        </Popconfirm>,
                      ]}
                    >
                      <div style={{ height: 4, background: 'linear-gradient(90deg, #0891b2, #22d3ee)' }} />
                      <div style={{ padding: '16px 16px 12px' }}>
                        <Card.Meta
                          title={
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <ApartmentOutlined style={{ color: 'var(--color-primary)', fontSize: 14 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fc.name}</span>
                            </div>
                          }
                          description={
                            <div>
                              {fc.description && (
                                <Text type="secondary" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginBottom: 8, fontSize: 13, lineHeight: 1.5 }}>
                                  {fc.description}
                                </Text>
                              )}
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                <ClockCircleOutlined style={{ marginRight: 4 }} />
                                {dayjs(fc.updatedAt).format('MM-DD HH:mm')}
                              </Text>
                            </div>
                          }
                        />
                      </div>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </div>

          {/* 分割线 */}
          <div style={{ height: 1, background: '#f0f0f0', margin: '8px 0 32px' }} />

          {/* 思维导图区域 */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text strong style={{ fontSize: 15 }}>思维导图</Text>
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => setNewMindMapModalOpen(true)}
                disabled={scheme.status !== 'draft' && scheme.status !== 'revision_needed'}
              >
                新建思维导图
              </Button>
            </div>
            {mindmaps.length === 0 ? (
              <Empty description="暂无思维导图" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <Row gutter={[16, 16]}>
                {mindmaps.map((mm) => (
                  <Col xs={24} sm={12} md={8} key={mm.id}>
                    <Card
                      hoverable
                      onClick={() => navigate(`/schemes/${id}/mindmaps/${mm.id}${scheme.status === 'approved' ? '?readonly=true' : ''}`)}
                      style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}
                      styles={{ body: { padding: 0 } }}
                      actions={[
                        <Popconfirm
                          key="delete"
                          title="确认删除此思维导图？"
                          onConfirm={(e) => { e?.stopPropagation(); deleteMindMapMutation.mutate(mm.id); }}
                          okText="删除"
                          cancelText="取消"
                        >
                          <DeleteOutlined onClick={(e) => e.stopPropagation()} />
                        </Popconfirm>,
                      ]}
                    >
                      <div style={{ height: 4, background: 'linear-gradient(90deg, #8b5cf6, #a78bfa)' }} />
                      <div style={{ padding: '16px 16px 12px' }}>
                        <Card.Meta
                          title={
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <PartitionOutlined style={{ color: '#8b5cf6', fontSize: 14 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mm.name}</span>
                            </div>
                          }
                          description={
                            <div>
                              {mm.description && (
                                <Text type="secondary" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginBottom: 8, fontSize: 13, lineHeight: 1.5 }}>
                                  {mm.description}
                                </Text>
                              )}
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                <ClockCircleOutlined style={{ marginRight: 4 }} />
                                {dayjs(mm.updatedAt).format('MM-DD HH:mm')}
                              </Text>
                            </div>
                          }
                        />
                      </div>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </div>
        </div>
      ),
    },
    // 第3组：审查与版本（审核轨迹 + 版本历史）
    {
      key: 'review',
      label: (
        <Space>
          <AuditOutlined />
          审查与版本
        </Space>
      ),
      children: (
        <div>
          {renderReviewsTab()}
          <div style={{ height: 1, background: '#f0f0f0', margin: '24px 0' }} />
          {renderVersionsTab()}
        </div>
      ),
    },
    // 第4组：批注与评论
    {
      key: 'comments',
      label: (
        <Space>
          <CommentOutlined />
          批注与评论
          {comments.length > 0 && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              ({comments.length})
            </Text>
          )}
        </Space>
      ),
      children: renderCommentsTab(),
    },
  ];

  // 当前激活 Tab 的内容
  const activeTabContent = tabItems.find((item) => item.key === activeTab)?.children;

  return (
    <div
      className="page-fade-in"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      {/* 头部固定区域：面包屑 + 标题行 + 操作按钮 + Tab 标签栏 */}
      <div style={{ flexShrink: 0 }}>
        {/* 面包屑导航 */}
        <div style={{ marginBottom: 16 }}>
          <Space>
            <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)} size="small">
              返回
            </Button>
            {fromReqId && (
              <>
                <Text type="secondary">/</Text>
                <Button type="link" icon={<RollbackOutlined />} onClick={() => navigate(-1)} style={{ padding: 0 }} size="small">
                  返回需求
                </Button>
              </>
            )}
          </Space>
        </div>

        {/* 标题行 */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              {isEditing ? (
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  style={{ fontSize: 22, fontWeight: 700 }}
                  maxLength={100}
                  placeholder="输入方案标题"
                />
              ) : (
                <Title level={3} style={{ margin: 0, lineHeight: 1.4 }}>
                  {scheme.title}
                </Title>
              )}
              <Space style={{ marginTop: 8 }}>
                <Tag color={SCHEME_STATUS_CONFIG[scheme.status]?.color}>
                  {SCHEME_STATUS_CONFIG[scheme.status]?.label || scheme.status}
                </Tag>
                {SCHEME_PRIORITY_CONFIG[scheme.priority] && (
                  <Tag color={SCHEME_PRIORITY_CONFIG[scheme.priority]?.color || '#8c8c8c'}>
                    {SCHEME_PRIORITY_CONFIG[scheme.priority]?.label || scheme.priority}
                  </Tag>
                )}
                {scheme.category && <Tag>{scheme.category}</Tag>}
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {scheme.createdBy?.username} 创建于 {dayjs(scheme.createdAt).format('YYYY-MM-DD')}
                </Text>
              </Space>
            </div>

            <Space wrap>
              {isEditing ? (
                <>
                  <Button
                    type="primary"
                    icon={<SaveOutlined />}
                    onClick={handleSave}
                    loading={updateMutation.isPending}
                  >
                    保存
                  </Button>
                  <Button icon={<CloseOutlined />} onClick={handleCancelEdit}>
                    取消
                  </Button>
                </>
              ) : (
                <>
                  {canSubmit && (
                    <Button type="primary" icon={<SendOutlined />} onClick={handleSubmit} loading={submitMutation.isPending}>
                      提交审查
                    </Button>
                  )}
                  {canApprove && (
                    <Button type="primary" icon={<CheckCircleOutlined />} onClick={handleApprove} loading={approveMutation.isPending} style={{ background: '#52c41a', borderColor: '#52c41a' }}>
                      通过
                    </Button>
                  )}
                  {canReject && (
                    <Button danger icon={<CloseCircleOutlined />} onClick={handleReject} loading={rejectMutation.isPending}>
                      驳回
                    </Button>
                  )}
                  {canWithdraw && (
                    <Button icon={<RollbackOutlined />} onClick={handleWithdraw} loading={withdrawMutation.isPending}>
                      撤回
                    </Button>
                  )}
                  <div style={{ width: 1, height: 20, background: '#e8e8e8', margin: '0 4px' }} />
                  {canEdit && (
                    <Button icon={<EditOutlined />} onClick={handleStartEdit}>
                      编辑
                    </Button>
                  )}
                  <Dropdown
                    menu={{
                      items: [
                        { key: 'markdown', label: '导出 Markdown', icon: <FileTextOutlined />, onClick: handleExportMarkdown },
                        { key: 'html', label: '导出 HTML', icon: <FileTextOutlined />, onClick: handleExportHtml },
                        { key: 'copy', label: '复制方案', icon: <CopyOutlined />, onClick: handleCopyScheme },
                      ],
                    }}
                  >
                    <Button icon={<DownloadOutlined />}>更多</Button>
                  </Dropdown>
                </>
              )}
            </Space>
          </div>
        </div>

        {/* 审查流程指示器 */}
        {scheme.status !== 'draft' && scheme.status !== 'revision_needed' && scheme.status !== 'approved' && (
          <div style={{ marginBottom: 16 }}>
            {renderReviewWorkflow()}
          </div>
        )}

        {/* Tab 标签栏（固定） */}
        <div
          style={{
            borderBottom: '1px solid #f0f0f0',
            marginBottom: 16,
          }}
        >
          <Row gutter={24}>
            <Col xs={24} lg={18}>
              <div style={{ display: 'flex', gap: 4, marginBottom: -1 }}>
                {tabItems.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '10px 16px',
                      background: 'transparent',
                      border: 'none',
                      borderBottom: activeTab === tab.key ? '2px solid #1677ff' : '2px solid transparent',
                      color: activeTab === tab.key ? '#1677ff' : 'rgba(0, 0, 0, 0.88)',
                      fontSize: 14,
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      fontWeight: activeTab === tab.key ? 500 : 400,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </Col>
            <Col xs={24} lg={6} />
          </Row>
        </div>
      </div>

      {/* 内容滚动区域：Tab 内容 + 侧边栏 */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
        }}
      >
        <Row gutter={24}>
          <Col xs={24} lg={18}>
            {activeTabContent}
          </Col>
          <Col xs={24} lg={6}>
            {renderSidebar()}
          </Col>
        </Row>
      </div>

      <Modal
        title="新建流程图"
        open={newFlowchartModalOpen}
        onOk={() => {
          if (!newFlowchartForm.name.trim()) {
            toast.warning('请输入流程图名称');
            return;
          }
          createFlowchartMutation.mutate({
            name: newFlowchartForm.name.trim(),
            description: newFlowchartForm.description.trim() || undefined,
          });
        }}
        onCancel={() => {
          setNewFlowchartModalOpen(false);
          setNewFlowchartForm({ name: '', description: '' });
        }}
        confirmLoading={createFlowchartMutation.isPending}
        okText="创建"
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 16 }}>
            <Text style={{ display: 'block', marginBottom: 4 }}>名称</Text>
            <Input
              value={newFlowchartForm.name}
              onChange={(e) => setNewFlowchartForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="请输入流程图名称"
              maxLength={100}
            />
          </div>
          <div>
            <Text style={{ display: 'block', marginBottom: 4 }}>描述</Text>
            <Input.TextArea
              value={newFlowchartForm.description}
              onChange={(e) => setNewFlowchartForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="请输入流程图描述（可选）"
              rows={3}
              maxLength={500}
            />
          </div>
        </div>
      </Modal>

      <Modal
        title="新建思维导图"
        open={newMindMapModalOpen}
        onOk={() => {
          if (!newMindMapForm.name.trim()) {
            toast.warning('请输入思维导图名称');
            return;
          }
          createMindMapMutation.mutate({
            name: newMindMapForm.name.trim(),
            description: newMindMapForm.description.trim() || undefined,
          });
        }}
        onCancel={() => {
          setNewMindMapModalOpen(false);
          setNewMindMapForm({ name: '', description: '' });
        }}
        confirmLoading={createMindMapMutation.isPending}
        okText="创建"
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 16 }}>
            <Text style={{ display: 'block', marginBottom: 4 }}>名称</Text>
            <Input
              value={newMindMapForm.name}
              onChange={(e) => setNewMindMapForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="请输入思维导图名称"
              maxLength={100}
            />
          </div>
          <div>
            <Text style={{ display: 'block', marginBottom: 4 }}>描述</Text>
            <Input.TextArea
              value={newMindMapForm.description}
              onChange={(e) => setNewMindMapForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="请输入思维导图描述（可选）"
              rows={3}
              maxLength={500}
            />
          </div>
        </div>
      </Modal>

      <Modal
        title="添加关联"
        open={addAssocModalOpen}
        onOk={() => {
          if (!selectedEntityId) {
            toast.warning('请选择要关联的实体');
            return;
          }
          addAssociationMutation.mutate({
            entityType: assocEntityType,
            entityId: selectedEntityId,
            note: assocNote.trim() || undefined,
          });
        }}
        onCancel={() => {
          setAddAssocModalOpen(false);
          setAssocSearchText('');
          setAssocNote('');
          setSelectedEntityId(null);
        }}
        confirmLoading={addAssociationMutation.isPending}
        okText="添加"
        cancelText="取消"
        destroyOnHidden
        size={560}
      >
        <div style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 16 }}>
            <Text style={{ display: 'block', marginBottom: 4 }}>实体类型</Text>
            <Select
              style={{ width: '100%' }}
              value={assocEntityType}
              onChange={(val) => {
                setAssocEntityType(val);
                setSelectedEntityId(null);
                setAssocSearchText('');
              }}
              options={Object.entries(ENTITY_TYPE_CONFIG).map(([key, cfg]) => ({
                label: cfg.label,
                value: key,
              }))}
            />
          </div>
          <div style={{ marginBottom: 16 }}>
            <Text style={{ display: 'block', marginBottom: 4 }}>搜索选择</Text>
            <Select
              style={{ width: '100%' }}
              showSearch
              value={selectedEntityId}
              onChange={setSelectedEntityId}
              onSearch={setAssocSearchText}
              filterOption={false}
              placeholder="输入关键词搜索..."
              notFoundContent={assocSearchText ? '无匹配结果' : '请输入关键词搜索'}
              options={searchEntities.map((e) => ({
                label: e.title || e.name || e.id,
                value: e.id,
              }))}
            />
          </div>
          <div>
            <Text style={{ display: 'block', marginBottom: 4 }}>备注</Text>
            <Input.TextArea
              value={assocNote}
              onChange={(e) => setAssocNote(e.target.value)}
              placeholder="关联备注（可选）"
              rows={2}
              maxLength={200}
            />
          </div>
        </div>
      </Modal>

      <Modal
        title={selectedVersion ? `v${selectedVersion.versionNumber} - ${selectedVersion.title}` : '版本详情'}
        open={versionModalOpen}
        onCancel={() => {
          setVersionModalOpen(false);
          setSelectedVersion(null);
        }}
        footer={null}
        size={720}
        destroyOnHidden
      >
        {selectedVersion?.contentHtml ? (
          <div
            style={{ padding: '8px 0', lineHeight: 1.8 }}
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedVersion.contentHtml) }}
          />
        ) : (
          <Empty description="暂无版本内容" />
        )}
      </Modal>

      <Modal
        title="版本对比"
        open={diffModalOpen}
        onCancel={() => {
          setDiffModalOpen(false);
          setDiffContentA('');
          setDiffContentB('');
        }}
        footer={null}
        size={900}
        destroyOnHidden
      >
        <Row gutter={16}>
          <Col span={12}>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>版本 A</Text>
            <div
              style={{
                border: '1px solid #f0f0f0',
                borderRadius: 6,
                padding: 12,
                maxHeight: 500,
                overflow: 'auto',
                fontSize: 12,
                lineHeight: 1.6,
              }}
            >
              {computeDiff(diffContentA, diffContentB).map((line, i) => (
                <div
                  key={i}
                  style={{
                    backgroundColor: line.type === 'removed' ? 'var(--color-bg-red)' : 'transparent',
                    textDecoration: line.type === 'removed' ? 'line-through' : 'none',
                    padding: '2px 4px',
                  }}
                >
                  {line.type === 'removed' && <Text type="danger" style={{ marginRight: 8 }}>-</Text>}
                  {line.line}
                </div>
              ))}
            </div>
          </Col>
          <Col span={12}>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>版本 B</Text>
            <div
              style={{
                border: '1px solid #f0f0f0',
                borderRadius: 6,
                padding: 12,
                maxHeight: 500,
                overflow: 'auto',
                fontSize: 12,
                lineHeight: 1.6,
              }}
            >
              {computeDiff(diffContentB, diffContentA).map((line, i) => (
                <div
                  key={`diff-b-${i}`}
                  style={{
                    backgroundColor: line.type === 'added' ? 'var(--color-bg-green)' : 'transparent',
                    padding: '2px 4px',
                  }}
                >
                  {line.type === 'added' && <Text style={{ color: '#52c41a', marginRight: 8 }}>+</Text>}
                  {line.line}
                </div>
              ))}
            </div>
          </Col>
        </Row>
      </Modal>

      <Modal
        title="驳回方案"
        open={rejectModalOpen}
        onOk={() => {
          if (!rejectNote.trim()) {
            toast.warning('请输入驳回理由');
            return;
          }
          rejectMutation.mutate(rejectNote.trim());
        }}
        onCancel={() => {
          setRejectModalOpen(false);
          setRejectNote('');
        }}
        confirmLoading={rejectMutation.isPending}
        okText="驳回"
        okType="danger"
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <Input.TextArea
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="请输入驳回理由"
            rows={4}
            maxLength={500}
            showCount
          />
        </div>
      </Modal>

      {/* 提交审查 Modal - 指定审查人 */}
      <Modal
        title="提交审查"
        open={submitModalOpen}
        onOk={() => {
          submitMutation.mutate(selectedReviewerId);
          setSubmitModalOpen(false);
          setSelectedReviewerId(undefined);
        }}
        onCancel={() => {
          setSubmitModalOpen(false);
          setSelectedReviewerId(undefined);
        }}
        confirmLoading={submitMutation.isPending}
        okText="提交"
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <Alert
            message="提交后方案将进入审查流程"
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <div>
            <Text style={{ display: 'block', marginBottom: 8 }}>指定审查人（可选）</Text>
            <Select
              style={{ width: '100%' }}
              value={selectedReviewerId}
              onChange={setSelectedReviewerId}
              allowClear
              placeholder="选择审查人，留空则由项目经理或管理员审查"
              options={projectMembers
                .filter(m => m.role === 'project_manager' || m.role === 'admin')
                .map(m => ({
                  label: m.user.username,
                  value: m.user.id,
                }))}
              showSearch
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
            />
          </div>
        </div>
      </Modal>

      {/* 通过审查 Modal */}
      <Modal
        title="通过审查"
        open={approveModalOpen}
        onOk={() => {
          approveMutation.mutate(approveNote.trim() || undefined);
        }}
        onCancel={() => {
          setApproveModalOpen(false);
          setApproveNote('');
        }}
        confirmLoading={approveMutation.isPending}
        okText="确认通过"
        okButtonProps={{ style: { background: '#52c41a', borderColor: '#52c41a' } }}
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <Alert
            message="确认通过此方案的审查？"
            description="通过后方案状态将变为'已通过'，方案创建者将收到通知。"
            type="success"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <div>
            <Text style={{ display: 'block', marginBottom: 8 }}>审批意见（可选）</Text>
            <Input.TextArea
              value={approveNote}
              onChange={(e) => setApproveNote(e.target.value)}
              placeholder="请输入审批意见..."
              rows={3}
              maxLength={500}
              showCount
            />
          </div>
        </div>
      </Modal>

      {/* 保存确认 Modal - 输入变更说明 */}
      <Modal
        title="保存方案"
        open={saveModalOpen}
        onOk={handleConfirmSave}
        onCancel={() => {
          setSaveModalOpen(false);
          setChangeLogInput('');
        }}
        confirmLoading={updateMutation.isPending}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ marginTop: 16 }}>
          <Alert
            message="保存将自动创建版本快照"
            description="填写变更说明有助于后续版本追溯和对比。"
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <div>
            <Text style={{ display: 'block', marginBottom: 8 }}>变更说明（可选）</Text>
            <Input.TextArea
              value={changeLogInput}
              onChange={(e) => setChangeLogInput(e.target.value)}
              placeholder="例：修正了技术方案中的接口设计部分..."
              rows={3}
              maxLength={200}
              showCount
            />
          </div>
        </div>
      </Modal>

      {/* 方案模板 Drawer */}
      <Drawer
        title="选择方案模板"
        placement="right"
        size={420}
        open={templateDrawerOpen}
        onClose={() => setTemplateDrawerOpen(false)}
        destroyOnHidden
      >
        <Alert
          message="选择模板将填充方案内容区域"
          description="可选择替换当前内容或追加到末尾。"
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />
        <Space orientation="vertical" style={{ width: '100%' }} size={12}>
          {SCHEME_TEMPLATES.map((template) => (
            <Card
              key={template.id}
              size="small"
              hoverable
              style={{ borderRadius: 'var(--radius-md)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                  <Text strong style={{ fontSize: 15 }}>{template.name}</Text>
                  <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>
                    包含 {template.sections.length} 个章节
                  </Text>
                </div>
              </div>
              <div style={{ marginBottom: 12 }}>
                {template.sections.map((section, idx) => (
                  <Tag key={idx} style={{ marginBottom: 4 }}>{section.title}</Tag>
                ))}
              </div>
              <Space>
                <Button
                  size="small"
                  type="primary"
                  onClick={() => handleApplyTemplate(template.id, 'replace')}
                >
                  替换内容
                </Button>
                <Button
                  size="small"
                  onClick={() => handleApplyTemplate(template.id, 'append')}
                >
                  追加到末尾
                </Button>
              </Space>
            </Card>
          ))}
        </Space>
      </Drawer>

      {/* 成本管理Drawer */}
      <Drawer
        title="成本估算管理"
        placement="right"
        size={680}
        open={costDrawerOpen}
        onClose={() => setCostDrawerOpen(false)}
        destroyOnHidden
      >
        {renderCostsTab()}
      </Drawer>
    </div>
  );
};

export default SchemeDetailPage;
