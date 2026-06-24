/**
 * LoginPage 组件测试
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '@/pages/auth/LoginPage';

// ---- Mock react-router-dom ----
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useSearchParams: () => [new URLSearchParams('')],
  };
});

// ---- Mock authStore ----
const mockLogin = vi.fn();
const mockLoading = vi.fn(() => false);

vi.mock('@/stores/authStore', () => ({
  default: (selector: (s: any) => any) => {
    const state = {
      login: mockLogin,
      loading: mockLoading(),
    };
    return selector(state);
  },
}));

// ---- Mock antd message ----
vi.mock('antd', async () => {
  const actual = await vi.importActual('antd');
  return {
    ...actual,
    message: {
      success: vi.fn(),
      error: vi.fn(),
    },
  };
});

function renderLoginPage() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
}

// antd v6 按钮的 accessible name 会在中文字符间插入空格
const LOGIN_BTN_NAME = '登 录';

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLogin.mockReset();
    mockLoading.mockReturnValue(false);
    mockNavigate.mockReset();
  });

  it('应该渲染登录表单', () => {
    renderLoginPage();

    expect(screen.getByText('项目管理器')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/邮箱|email/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/密码|password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: LOGIN_BTN_NAME })).toBeInTheDocument();
  });

  it('应显示 GitHub 登录按钮', () => {
    renderLoginPage();
    // GitHub 按钮 accessible name: "github 使用 GitHub 登录"
    expect(screen.getByRole('button', { name: /使用 GitHub 登录/ })).toBeInTheDocument();
  });

  it('应显示注册链接', () => {
    renderLoginPage();

    const registerLink = screen.getByText('立即注册');
    expect(registerLink).toBeInTheDocument();
    expect(registerLink.closest('a')).toHaveAttribute('href', '/register');
  });

  it('提交按钮应触发 login API 调用', async () => {
    mockLogin.mockResolvedValue(undefined);

    const user = userEvent.setup();
    renderLoginPage();

    await user.type(screen.getByPlaceholderText(/邮箱|email/i), 'test@example.com');
    await user.type(screen.getByPlaceholderText(/密码|password/i), 'password123');

    await user.click(screen.getByRole('button', { name: LOGIN_BTN_NAME }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('test@example.com', 'password123');
    });
  });

  it('登录失败时应触发 login 调用并 reject', async () => {
    mockLogin.mockRejectedValue(new Error('登录失败'));

    const user = userEvent.setup();
    renderLoginPage();

    await user.type(screen.getByPlaceholderText(/邮箱|email/i), 'wrong@example.com');
    await user.type(screen.getByPlaceholderText(/密码|password/i), 'wrongpass');

    await user.click(screen.getByRole('button', { name: LOGIN_BTN_NAME }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalled();
    });
  });

  it('登录成功应导航到首页', async () => {
    mockLogin.mockResolvedValue(undefined);

    const user = userEvent.setup();
    renderLoginPage();

    await user.type(screen.getByPlaceholderText(/邮箱|email/i), 'admin@example.com');
    await user.type(screen.getByPlaceholderText(/密码|password/i), 'correctpass');

    await user.click(screen.getByRole('button', { name: LOGIN_BTN_NAME }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });
});