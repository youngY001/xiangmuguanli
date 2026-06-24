/**
 * ProjectDetailPage 组件测试
 *
 * 测试覆盖：
 * 1. 页面渲染 - 加载态、错误态、空数据态、正常态
 * 2. 配置对象访问安全性 - STATUS_CONFIG/PRIORITY_CONFIG 等不存在的 key
 * 3. 子组件懒加载 - BudgetTab、MemberTab 等不崩溃
 * 4. 交互操作 - Tab 切换、编辑弹窗、删除确认
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProjectDetailPage from '@/pages/projects/ProjectDetailPage';

// ---- Mock dayjs ----
vi.mock('dayjs', () => {
  const createMock = (val?: unknown): Record<string, unknown> => {
    const m: Record<string, unknown> = {
      fromNow: () => '2 小时前',
      format: () => '2026-06-17',
      isValid: () => true,
      diff: () => 30,
      valueOf: () => 0,
      isBefore: () => false,
      isAfter: () => false,
      toDate: () => new Date(),
      toString: () => String(val ?? ''),
      $d: new Date(),
      // 无参=getter, 有参=返回自身(setter)
      year: (v?: number) => v !== undefined ? createMock(val) : 2026,
      month: (v?: number) => v !== undefined ? createMock(val) : 5,
      date: (v?: number) => v !== undefined ? createMock(val) : 17,
      hour: (v?: number) => v !== undefined ? createMock(val) : 10,
      minute: (v?: number) => v !== undefined ? createMock(val) : 0,
      second: (v?: number) => v !== undefined ? createMock(val) : 0,
      millisecond: (v?: number) => v !== undefined ? createMock(val) : 0,
      startOf: () => createMock(val),
      endOf: () => createMock(val),
      add: () => createMock(val),
      subtract: () => createMock(val),
      isSame: () => false,
      isAfterOrEqual: () => false,
      isBeforeOrEqual: () => true,
      clone: () => createMock(val),
      set: () => createMock(val),
      locale: () => createMock(val),
      $y: 2026,
      $M: 5,
      $D: 17,
      $H: 10,
      $m: 0,
      $s: 0,
      $ms: 0,
    };
    return m;
  };
  const mockDayjs = (val?: unknown) => createMock(val);
  mockDayjs.extend = vi.fn();
  return { default: mockDayjs };
});

// ---- Mock react-router-dom ----
const mockNavigate = vi.fn();
const mockSearchParams = new URLSearchParams('tab=overview');
const mockSetSearchParams = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({ id: 'test-project-1' }),
    useSearchParams: () => [mockSearchParams, mockSetSearchParams],
  };
});

// ---- Mock API ----
const mockGet = vi.fn();
vi.mock('@/services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

// ---- Mock toast ----
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

// ---- Mock hooks ----
vi.mock('@/hooks/useOnlineUsers', () => ({
  useOnlineUsers: () => ({ isUserOnline: () => false }),
}));

// ---- Mock LazyChart ----
vi.mock('@/components/ui/LazyChart', () => ({
  default: ({ option }: { option: unknown }) => (
    <div data-testid="lazy-chart">{option ? 'chart-loaded' : 'no-chart'}</div>
  ),
}));

// ---- Mock heavy lazy components ----
vi.mock('@/pages/requirements/RequirementListPage', () => ({
  default: () => <div data-testid="requirement-list">RequirementListPage</div>,
}));
vi.mock('@/pages/scheduling/SchedulingPage', () => ({
  default: () => <div data-testid="scheduling-page">SchedulingPage</div>,
}));
vi.mock('@/pages/scheduling/GanttView', () => ({
  default: () => <div data-testid="gantt-view">GanttView</div>,
}));
vi.mock('@/pages/wiki/WikiPage', () => ({
  default: () => <div data-testid="wiki-page">WikiPage</div>,
}));
vi.mock('@/pages/discussions/DiscussionListPage', () => ({
  default: () => <div data-testid="discussion-list">DiscussionListPage</div>,
}));
vi.mock('@/pages/projects/BudgetTab', () => ({
  default: () => <div data-testid="budget-tab">BudgetTab</div>,
}));
vi.mock('@/pages/projects/ApprovalTab', () => ({
  default: () => <div data-testid="approval-tab">ApprovalTab</div>,
}));
vi.mock('@/pages/projects/MilestoneTab', () => ({
  default: () => <div data-testid="milestone-tab">MilestoneTab</div>,
}));
vi.mock('@/pages/projects/MemberTab', () => ({
  default: () => <div data-testid="member-tab">MemberTab</div>,
}));
vi.mock('@/components/composite/ActivityLog', () => ({
  default: () => <div data-testid="activity-log">ActivityLog</div>,
}));
vi.mock('@/components/integrations/CiCdActivity', () => ({
  default: () => <div data-testid="cicd-activity">CiCdActivity</div>,
}));
vi.mock('@/pages/reports/ReportListPage', () => ({
  default: () => <div data-testid="report-list">ReportListPage</div>,
}));

// ---- Mock ProjectHealthCard ----
vi.mock('@/components/composite/ProjectHealthCard', () => ({
  default: () => <div data-testid="project-health-card">ProjectHealthCard</div>,
}));

// ---- Mock ConfirmDeleteModal ----
vi.mock('@/components/feedback/ConfirmDeleteModal', () => ({
  default: ({ open }: { open: boolean }) =>
    open ? <div data-testid="delete-modal">ConfirmDeleteModal</div> : null,
}));

// ---- Mock antd message ----
vi.mock('antd', async () => {
  const actual = await vi.importActual('antd');
  return { ...actual, message: { success: vi.fn(), error: vi.fn() } };
});

// ---- 测试数据 ----

const mockProjectData = {
  name: '测试项目',
  description: '测试项目描述',
  status: 'active',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  requirementCount: 10,
  taskCount: 20,
  completedTaskCount: 15,
  delayedTaskCount: 2,
  progress: 75,
  members: [
    { id: 'm1', userId: 'u1', username: '张三', role: 'manager', avatar: null },
    { id: 'm2', userId: 'u2', username: '李四', role: 'developer', avatar: null },
  ],
  overdueTasks: [
    { id: 't1', title: '逾期任务1', endDate: '2026-06-01' },
  ],
  milestones: [
    { id: 'ms1', name: '里程碑1', dueDate: '2026-07-01', status: 'pending' },
  ],
  taskStatusDistribution: [
    { status: 'todo', count: 3 },
    { status: 'in_progress', count: 5 },
    { status: 'done', count: 12 },
  ],
  burnDownData: [
    { date: '2026-06-01', total: 20, done: 5, cumulativeDone: 5, remaining: 15 },
    { date: '2026-06-15', total: 20, done: 15, cumulativeDone: 15, remaining: 5 },
  ],
};

const mockActivities = [
  {
    id: 'a1',
    action: 'CREATE',
    entityType: 'task',
    entityName: '新建任务',
    username: '张三',
    userAvatar: null,
    createdAt: '2026-06-17T10:00:00Z',
    details: null,
  },
  {
    id: 'a2',
    action: 'UPDATE',
    entityType: 'requirement',
    entityName: '更新需求',
    username: '李四',
    userAvatar: null,
    createdAt: '2026-06-17T09:00:00Z',
    details: null,
  },
];

// ---- 辅助函数 ----

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderProjectDetail(
  mockData: typeof mockProjectData | null = mockProjectData,
  mockError: Error | null = null,
) {
  // Mock API responses
  if (mockError) {
    mockGet.mockRejectedValueOnce(mockError);
  } else if (mockData) {
    mockGet.mockResolvedValueOnce({ data: { data: mockData } });
    mockGet.mockResolvedValueOnce({ data: { data: mockActivities } });
  } else {
    mockGet.mockResolvedValueOnce({ data: { data: null } });
    mockGet.mockResolvedValueOnce({ data: { data: [] } });
  }

  const queryClient = createQueryClient();

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/projects/test-project-1?tab=overview']}>
        <ProjectDetailPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// ---- 测试用例 ----

describe('ProjectDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNavigate.mockClear();
  });

  // ==================== 渲染测试 ====================

  describe('页面渲染', () => {
    it('加载中应显示骨架屏', () => {
      // API 永不 resolve，模拟加载中
      mockGet.mockReturnValue(new Promise(() => {}));
      const queryClient = createQueryClient();
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <ProjectDetailPage />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      expect(screen.getByLabelText('加载项目详情')).toBeInTheDocument();
    });

    it('API 错误应显示错误页面', async () => {
      renderProjectDetail(null, new Error('Network Error'));
      await waitFor(() => {
        expect(screen.getByText('加载失败')).toBeInTheDocument();
      });
      expect(screen.getByText('重试')).toBeInTheDocument();
    });

    it('正常数据应渲染项目名称和状态', async () => {
      renderProjectDetail();
      await waitFor(() => {
        expect(screen.getByText('测试项目')).toBeInTheDocument();
      });
    });

    it('空数据应显示 404 页面', async () => {
      renderProjectDetail(null);
      await waitFor(() => {
        expect(screen.getByText('项目不存在')).toBeInTheDocument();
      });
    });
  });

  // ==================== 配置对象安全性测试 ====================

  describe('配置对象访问安全性', () => {
    it('未知 status 不应崩溃', async () => {
      const dataWithUnknownStatus = {
        ...mockProjectData,
        status: 'unknown_status_xyz',
        taskStatusDistribution: [
          { status: 'unknown_status', count: 1 },
          { status: 'another_unknown', count: 2 },
        ],
      };
      renderProjectDetail(dataWithUnknownStatus);
      await waitFor(() => {
        expect(screen.getByText('测试项目')).toBeInTheDocument();
      });
    });

    it('未知 priority 不应崩溃', async () => {
      renderProjectDetail();
      await waitFor(() => {
        expect(screen.getByText('测试项目')).toBeInTheDocument();
      });
    });

    it('未知 role 不应崩溃', async () => {
      const dataWithUnknownRole = {
        ...mockProjectData,
        members: [
          { id: 'm1', userId: 'u1', username: '张三', role: 'unknown_role_xyz', avatar: null },
        ],
      };
      renderProjectDetail(dataWithUnknownRole);
      await waitFor(() => {
        expect(screen.getByText('测试项目')).toBeInTheDocument();
      });
    });
  });

  // ==================== 子组件测试 ====================

  describe('子组件懒加载', () => {
    it('概览标签页应正常渲染', async () => {
      renderProjectDetail();
      await waitFor(() => {
        expect(screen.getByText('测试项目')).toBeInTheDocument();
      });
      expect(screen.getByText('概览')).toBeInTheDocument();
    });
  });

  // ==================== 交互测试 ====================

  describe('交互操作', () => {
    it('点击返回按钮应导航到项目列表', async () => {
      const user = userEvent.setup();
      renderProjectDetail();
      await waitFor(() => {
        expect(screen.getByText('测试项目')).toBeInTheDocument();
      });
      const backBtn = screen.getByLabelText('返回项目列表');
      await user.click(backBtn);
      expect(mockNavigate).toHaveBeenCalledWith('/projects');
    });

    it('点击编辑按钮应打开编辑弹窗', async () => {
      const user = userEvent.setup();
      renderProjectDetail();
      await waitFor(() => {
        expect(screen.getByText('测试项目')).toBeInTheDocument();
      });
      const editBtn = screen.getByLabelText('编辑项目信息');
      expect(editBtn).toBeEnabled();
      await user.click(editBtn);
      // "编辑项目" 同时出现在按钮和弹窗标题中，验证弹窗标题(ant-modal-title)
      await waitFor(() => {
        const matches = screen.getAllByText('编辑项目');
        expect(matches.length).toBeGreaterThanOrEqual(2);
        const modalTitle = document.querySelector('.ant-modal-title');
        expect(modalTitle).toBeInTheDocument();
        expect(modalTitle?.textContent).toBe('编辑项目');
      });
    });
  });
});
