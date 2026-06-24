import { useEffect, useState, type FC } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Result, Spin } from 'antd';
import useAuthStore from '@/stores/authStore';
import { updateSocketToken } from '@/services/socket';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import type { User } from '@/types';

const OAuthCallbackPage: FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = searchParams.get('token');

    if (!token) {
      setError('未收到有效的认证信息');
      return;
    }

    api
      .get<ApiResponse<User>>('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        const user = res.data.data;
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        useAuthStore.setState({ token, user });
        updateSocketToken(token);
        navigate('/', { replace: true });
      })
      .catch(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setError('获取用户信息失败，请重新登录');
      });
  }, [searchParams, navigate]);

  if (error) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Result
          status="error"
          title="OAuth 登录失败"
          subTitle={error}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <Spin size="large" />
      <span style={{ color: '#666' }}>正在完成登录，请稍候...</span>
    </div>
  );
};

export default OAuthCallbackPage;
