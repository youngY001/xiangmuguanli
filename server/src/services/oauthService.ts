import { env } from '../config/env';

type OAuthProvider = 'github' | 'google';

interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  authUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
}

const DEFAULT_CONFIGS: Record<OAuthProvider, OAuthConfig> = {
  github: {
    clientId: env.githubClientId,
    clientSecret: env.githubClientSecret,
    callbackUrl: env.githubCallbackUrl,
    authUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userInfoUrl: 'https://api.github.com/user',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    callbackUrl: process.env.GOOGLE_CALLBACK_URL || '',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v2/userinfo',
  },
};

export interface OAuthUserInfo {
  email: string;
  username: string;
  avatar: string;
}

/**
 * 从数据库加载 OAuth 配置，合并到默认配置
 */
async function loadOAuthConfigFromDb(provider: string): Promise<OAuthConfig> {
  const defaultCfg = DEFAULT_CONFIGS[provider as OAuthProvider];
  if (!defaultCfg) {
    throw new Error(`不支持的OAuth服务提供商: ${provider}`);
  }

  try {
    const { default: prisma } = await import('../config/database');
    const keys = [
      `oauth.${provider}.clientId`,
      `oauth.${provider}.clientSecret`,
      `oauth.${provider}.callbackUrl`,
      `oauth.${provider}.enabled`,
    ];
    const rows = await prisma.systemSettings.findMany({ where: { key: { in: keys } } });
    const map: Record<string, string> = {};
    for (const row of rows) {
      map[row.key] = row.value;
    }

    // DB 配置优先
    return {
      ...defaultCfg,
      clientId: map[`oauth.${provider}.clientId`] || defaultCfg.clientId,
      clientSecret: map[`oauth.${provider}.clientSecret`] || defaultCfg.clientSecret,
      callbackUrl: map[`oauth.${provider}.callbackUrl`] || defaultCfg.callbackUrl,
    };
  } catch {
    // DB 不可用时使用默认配置
    return defaultCfg;
  }
}

/**
 * 生成 OAuth 授权 URL
 */
export async function generateAuthUrl(provider: string): Promise<string> {
  const config = await loadOAuthConfigFromDb(provider);

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.callbackUrl,
    scope: provider === 'google' ? 'openid email profile' : 'read:user user:email',
    state: Buffer.from(JSON.stringify({ provider })).toString('base64'),
  });

  return `${config.authUrl}?${params.toString()}`;
}

/**
 * 处理 OAuth 回调，获取用户信息
 */
export async function handleCallback(provider: string, code: string): Promise<OAuthUserInfo> {
  const config = await loadOAuthConfigFromDb(provider);

  if (provider === 'google') {
    return handleGoogleCallback(config, code);
  }
  return handleGithubCallback(config, code);
}

async function handleGithubCallback(config: OAuthConfig, code: string): Promise<OAuthUserInfo> {
  const tokenResponse = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.callbackUrl,
    }),
  });

  if (!tokenResponse.ok) {
    throw new Error(`获取access_token失败: ${tokenResponse.statusText}`);
  }

  const tokenData = (await tokenResponse.json()) as {
    access_token?: string; error?: string; error_description?: string;
  };

  if (tokenData.error) {
    throw new Error(`OAuth错误: ${tokenData.error_description || tokenData.error}`);
  }

  const accessToken = tokenData.access_token;
  if (!accessToken) throw new Error('未获取到access_token');

  const userResponse = await fetch(config.userInfoUrl, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  });

  if (!userResponse.ok) throw new Error(`获取用户信息失败: ${userResponse.statusText}`);

  const userData = (await userResponse.json()) as {
    login?: string; avatar_url?: string; email?: string;
  };

  let email: string | null = userData.email || null;
  if (!email) {
    const emailsResponse = await fetch('https://api.github.com/user/emails', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    });
    if (emailsResponse.ok) {
      const emails = (await emailsResponse.json()) as { primary?: boolean; email: string }[];
      const primaryEmail = emails.find((e) => e.primary);
      email = primaryEmail?.email || emails[0]?.email || null;
    }
  }

  if (!email) {
    throw new Error('无法获取GitHub账号的邮箱地址');
  }

  return { email, username: userData.login || '', avatar: userData.avatar_url || '' };
}

async function handleGoogleCallback(config: OAuthConfig, code: string): Promise<OAuthUserInfo> {
  const tokenResponse = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.callbackUrl,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenResponse.ok) throw new Error(`获取access_token失败: ${tokenResponse.statusText}`);

  const tokenData = (await tokenResponse.json()) as {
    access_token?: string; error?: string;
  };

  if (tokenData.error) throw new Error(`OAuth错误: ${tokenData.error}`);
  const accessToken = tokenData.access_token;
  if (!accessToken) throw new Error('未获取到access_token');

  const userResponse = await fetch(config.userInfoUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!userResponse.ok) throw new Error(`获取用户信息失败: ${userResponse.statusText}`);

  const userData = (await userResponse.json()) as {
    email?: string; name?: string; picture?: string;
  };

  if (!userData.email) throw new Error('无法获取Google账号的邮箱地址');

  return { email: userData.email, username: userData.name || userData.email, avatar: userData.picture || '' };
}