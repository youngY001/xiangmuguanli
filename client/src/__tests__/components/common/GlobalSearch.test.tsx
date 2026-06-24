/**
 * GlobalSearch 组件测试
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import GlobalSearch from '@/components/composite/GlobalSearch';

// ---- Mock 依赖 ----
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockGet = vi.fn();
vi.mock('@/services/api', () => ({
  default: {
    get: (...args: any[]) => mockGet(...args),
  },
}));

// ---- 辅助 ----
function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });
}

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const PLACEHOLDER = '搜索... (支持 status:open 等语法, Ctrl+K)';

describe('GlobalSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue({
      data: { data: { tasks: [], projects: [], requirements: [] } },
    });
  });

  it('应该渲染搜索输入框', () => {
    renderWithProviders(<GlobalSearch />);

    const input = screen.getByPlaceholderText(PLACEHOLDER);
    expect(input).toBeInTheDocument();
  });

  it('输入关键词后应触发 API 调用', async () => {
    mockGet.mockResolvedValue({
      data: {
        data: {
          tasks: [
            {
              id: 't1',
              title: '实现登录功能',
              status: 'in_progress',
              projectName: '测试项目',
            },
          ],
          projects: [],
          requirements: [],
        },
      },
    });

    const user = userEvent.setup();
    renderWithProviders(<GlobalSearch />);

    const input = screen.getByPlaceholderText(PLACEHOLDER);
    await user.click(input);
    await user.type(input, '登录');

    // 等待防抖 (300ms) + API 调用
    await waitFor(
      () => {
        expect(mockGet).toHaveBeenCalled();
      },
      { timeout: 3000 },
    );
  });

  it('应在搜索无结果时触发空查询', async () => {
    mockGet.mockResolvedValue({
      data: { data: { tasks: [], projects: [], requirements: [] } },
    });

    const user = userEvent.setup();
    renderWithProviders(<GlobalSearch />);

    const input = screen.getByPlaceholderText(PLACEHOLDER);
    await user.click(input);
    await user.type(input, '不存在');

    await waitFor(
      () => {
        expect(mockGet).toHaveBeenCalled();
      },
      { timeout: 3000 },
    );
  });

  it('应正确设置 debouncedKeyword 防抖', async () => {
    mockGet.mockResolvedValue({
      data: { data: { tasks: [], projects: [], requirements: [] } },
    });

    const user = userEvent.setup();
    renderWithProviders(<GlobalSearch />);

    const input = screen.getByPlaceholderText(PLACEHOLDER);
    await user.click(input);
    await user.type(input, 'a');

    // 立即检查 - API 不应被调用（防抖中）
    expect(mockGet).not.toHaveBeenCalled();

    // 等待防抖完成
    await waitFor(
      () => {
        expect(mockGet).toHaveBeenCalled();
      },
      { timeout: 3000 },
    );
  });

  it('输入框应有清除按钮', () => {
    renderWithProviders(<GlobalSearch />);

    const input = screen.getByPlaceholderText(PLACEHOLDER);
    expect(input).toBeInTheDocument();

    // antd Input 的 allowClear 会渲染清除图标
    const wrapper = input.closest('.ant-input-affix-wrapper');
    expect(wrapper).toBeInTheDocument();
  });
});