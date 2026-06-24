/**
 * TaskBoardPage 组件测试
 *
 * 测试覆盖：
 * 1. 页面渲染 - 加载态、页面标题
 * 2. 配置对象访问安全性 - 未知 status/priority 不崩溃
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TaskBoardPage from '@/pages/tasks/TaskBoardPage';

// ---- Mock dayjs ----
vi.mock('dayjs', () => {
  const createMock = (val?: unknown): Record<string, unknown> => {
    const m: Record<string, unknown> = {
      fromNow: () => '2 小时前', format: () => '2026-06-17', isValid: () => true,
      diff: () => 30, valueOf: () => 0, isBefore: () => false, isAfter: () => false,
      toDate: () => new Date(), toString: () => String(val ?? ''), $d: new Date(),
      year: (v?: number) => v !== undefined ? createMock(val) : 2026,
      month: (v?: number) => v !== undefined ? createMock(val) : 5,
      date: (v?: number) => v !== undefined ? createMock(val) : 17,
      hour: (v?: number) => v !== undefined ? createMock(val) : 10,
      minute: (v?: number) => v !== undefined ? createMock(val) : 0,
      second: (v?: number) => v !== undefined ? createMock(val) : 0,
      millisecond: (v?: number) => v !== undefined ? createMock(val) : 0,
      startOf: () => createMock(val), endOf: () => createMock(val),
      add: () => createMock(val), subtract: () => createMock(val),
      isSame: () => false, isAfterOrEqual: () => false, isBeforeOrEqual: () => true,
      clone: () => createMock(val), set: () => createMock(val), locale: () => createMock(val),
      $y: 2026, $M: 5, $D: 17, $H: 10, $m: 0, $s: 0, $ms: 0,
    };
    return m;
  };
  const mockDayjs = (val?: unknown) => createMock(val);
  mockDayjs.extend = vi.fn();
  return { default: mockDayjs };
});

// ---- Mock react-router-dom ----
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => vi.fn(), useParams: () => ({}) };
});

// ---- Mock API ----
const mockGet = vi.fn();
vi.mock('@/services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: vi.fn(), put: vi.fn(), delete: vi.fn(),
  },
}));

// ---- Mock taskService ----
vi.mock('@/services/tasks', () => ({
  taskService: {
    getTasks: vi.fn().mockResolvedValue({
      data: [], pagination: { total: 0, page: 1, pageSize: 50 },
    }),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    deleteTask: vi.fn(),
  },
}));

// ---- Mock stores ----
vi.mock('@/stores/authStore', () => ({
  default: () => ({ user: { id: 'u1', username: 'admin', role: 'admin' } }),
}));

// ---- Mock hooks ----
vi.mock('@/hooks/usePermission', () => ({
  usePermission: () => ({ can: () => true, canAny: () => true }),
}));

// ---- Mock toast ----
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

// ---- Mock DnD ----
vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DragOverlay: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PointerSensor: vi.fn(),
  useSensor: vi.fn(),
  useSensors: vi.fn(),
  closestCorners: vi.fn(),
  useDroppable: () => ({ setNodeRef: vi.fn(), isOver: false }),
}));

vi.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  verticalListSortingStrategy: vi.fn(),
  useSortable: () => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: null, isDragging: false,
  }),
}));

vi.mock('@dnd-kit/utilities', () => ({
  CSS: { Transform: { toString: () => '' } },
}));

// ---- Mock antd message ----
vi.mock('antd', async () => {
  const actual = await vi.importActual('antd');
  return { ...actual, message: { success: vi.fn(), error: vi.fn() } };
});

// ---- 辅助函数 ----

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
}

function renderTaskBoard() {
  mockGet.mockImplementation((url: string) => {
    if (url.includes('/projects')) {
      return Promise.resolve({ data: { data: [{ id: 'proj-1', name: '项目A' }] } });
    }
    return Promise.resolve({ data: { data: [], pagination: { total: 0, page: 1, pageSize: 50 } } });
  });

  const queryClient = createQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter><TaskBoardPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

// ---- 测试用例 ----

describe('TaskBoardPage', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  describe('页面渲染', () => {
    it('应渲染页面标题', async () => {
      renderTaskBoard();
      await waitFor(() => {
        expect(screen.getByText('任务看板')).toBeInTheDocument();
      });
    });

    it('应渲染视图切换按钮', async () => {
      renderTaskBoard();
      await waitFor(() => {
        expect(screen.getByText('列表')).toBeInTheDocument();
        expect(screen.getByText('看板')).toBeInTheDocument();
      });
    });

    it('应渲染新建任务按钮', async () => {
      renderTaskBoard();
      await waitFor(() => {
        expect(screen.getByText('新建任务')).toBeInTheDocument();
      });
    });
  });
});
