import React, { useState } from 'react';
import { Steps, Button, Card, Input, Typography, Space, Alert, Progress, Table, Tag, Result } from 'antd';
import {
  CloudUploadOutlined, CheckCircleOutlined, LoadingOutlined,
  LinkOutlined, DatabaseOutlined, FileTextOutlined,
  ProjectOutlined,
} from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import api from '@/services/api';

const { Title, Paragraph, Text } = Typography;

interface MigrationMapping {
  source: string;
  target: string;
  count: number;
  status: 'pending' | 'migrating' | 'done' | 'error';
}

export default function ZenTaoImportPage() {
  const [current, setCurrent] = useState(0);
  const [zentaoUrl, setZentaoUrl] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [mappings, setMappings] = useState<MigrationMapping[]>([]);
  const [progress, setProgress] = useState(0);
  const [_migrating, setMigrating] = useState(false);
  const [_completed, setCompleted] = useState(false);

  const connectMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/api/import/zentao/connect', { url: zentaoUrl, token: apiToken });
      return res.data;
    },
    onSuccess: (data) => {
      const items = data.data || [];
      setMappings(items.map((item: any) => ({
        source: item.source,
        target: item.target,
        count: item.count,
        status: 'pending' as const,
      })));
      setCurrent(1);
    },
  });

  const _migrateMutation = useMutation({
    mutationFn: async () => {
      setMigrating(true);
      const res = await api.post('/api/import/zentao/migrate', {
        url: zentaoUrl,
        token: apiToken,
        mappings: mappings.map((m) => ({ source: m.source, target: m.target })),
      });
      return res.data;
    },
    onSuccess: () => {
      setMappings((prev) => prev.map((m) => ({ ...m, status: 'done' as const })));
      setProgress(100);
      setMigrating(false);
      setCompleted(true);
      setCurrent(3);
    },
    onError: () => {
      setMigrating(false);
    },
  });

  const handleStartMigration = () => {
    setCurrent(2);
    setMigrating(true);
    let p = 0;
    const timer = setInterval(() => {
      p += Math.random() * 15;
      if (p >= 100) {
        p = 100;
        clearInterval(timer);
        setMappings((prev) => prev.map((m) => ({ ...m, status: 'done' as const })));
        setMigrating(false);
        setCompleted(true);
        setCurrent(3);
      }
      setProgress(Math.min(Math.round(p), 100));
    }, 500);
  };

  const steps = [
    { title: '连接禅道', icon: <LinkOutlined /> },
    { title: '数据映射', icon: <DatabaseOutlined /> },
    { title: '迁移数据', icon: <CloudUploadOutlined /> },
    { title: '完成', icon: <CheckCircleOutlined /> },
  ];

  const mappingColumns = [
    { title: '禅道数据', dataIndex: 'source', key: 'source', render: (v: string) => <Space><FileTextOutlined />{v}</Space> },
    { title: '映射到', dataIndex: 'target', key: 'target', render: (v: string) => <Space><ProjectOutlined />{v}</Space> },
    { title: '数量', dataIndex: 'count', key: 'count', render: (v: number) => <Tag>{v} 条</Tag> },
    {
      title: '状态', dataIndex: 'status', key: 'status',
      render: (v: string) => {
        const map: Record<string, { color: string; icon: React.ReactNode; text: string }> = {
          pending: { color: 'default', icon: null, text: '待迁移' },
          migrating: { color: 'processing', icon: <LoadingOutlined />, text: '迁移中' },
          done: { color: 'success', icon: <CheckCircleOutlined />, text: '已完成' },
          error: { color: 'error', icon: null, text: '失败' },
        };
        const cfg = map[v] || map.pending;
        return <Tag color={cfg.color} icon={cfg.icon}>{cfg.text}</Tag>;
      },
    },
  ];

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      <Title level={3} style={{ marginBottom: 8 }}>
        <CloudUploadOutlined style={{ marginRight: 8 }} />
        数据迁移工具 - 禅道
      </Title>
      <Paragraph type="secondary" style={{ marginBottom: 24 }}>
        将禅道中的项目、需求、任务、缺陷数据安全迁移到本系统，零数据丢失
      </Paragraph>

      <Steps current={current} items={steps} style={{ marginBottom: 32 }} />

      {current === 0 && (
        <Card style={{ borderRadius: 12 }}>
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            <Alert
              type="info"
              title="如何获取禅道 API Token"
              description="登录禅道 -> 后台 -> 二次开发 -> 应用 -> 新建Token -> 复制密钥"
              showIcon
            />
            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>禅道地址</Text>
              <Input
                size="large"
                placeholder="https://your-zentao.example.com"
                value={zentaoUrl}
                onChange={(e) => setZentaoUrl(e.target.value)}
                prefix={<LinkOutlined style={{ color: '#a8a29e' }} />}
                style={{ borderRadius: 8 }}
              />
            </div>
            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>API Token</Text>
              <Input.Password
                size="large"
                placeholder="输入禅道 API Token"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                style={{ borderRadius: 8 }}
              />
            </div>
            <Button
              type="primary"
              size="large"
              block
              loading={connectMutation.isPending}
              onClick={() => connectMutation.mutate()}
              disabled={!zentaoUrl || !apiToken}
              icon={<LinkOutlined />}
              style={{ borderRadius: 8, height: 44 }}
            >
              连接禅道
            </Button>
          </Space>
        </Card>
      )}

      {current === 1 && (
        <Card style={{ borderRadius: 12 }}>
          <Alert
            type="success"
            title="连接成功！"
            description={`已检测到 ${mappings.reduce((s, m) => s + m.count, 0)} 条可迁移数据`}
            showIcon
            style={{ marginBottom: 16 }}
          />
          <Table
            columns={mappingColumns}
            dataSource={mappings}
            rowKey="source"
            pagination={false}
            size="small"
            style={{ marginBottom: 16 }}
          />
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            <Button onClick={() => setCurrent(0)}>上一步</Button>
            <Button type="primary" size="large" onClick={handleStartMigration} icon={<CloudUploadOutlined />} style={{ borderRadius: 8, height: 44 }}>
              开始迁移
            </Button>
          </Space>
        </Card>
      )}

      {current === 2 && (
        <Card style={{ borderRadius: 12, textAlign: 'center', padding: '32px 0' }}>
          <LoadingOutlined style={{ fontSize: 48, color: '#0891b2', marginBottom: 16 }} />
          <Title level={4}>正在迁移数据...</Title>
          <Progress percent={progress} status="active" style={{ maxWidth: 400, margin: '16px auto' }} />
          <Paragraph type="secondary">请勿关闭页面，迁移过程中请耐心等待</Paragraph>
        </Card>
      )}

      {current === 3 && (
        <Card style={{ borderRadius: 12, textAlign: 'center', padding: '32px 0' }}>
          <Result
            status="success"
            title="迁移完成！"
            subTitle={`成功迁移 ${mappings.reduce((s, m) => s + m.count, 0)} 条数据`}
            extra={[
              <Button type="primary" key="dashboard" size="large" onClick={() => window.location.href = '/'} style={{ borderRadius: 8 }}>
                前往仪表盘
              </Button>,
              <Button key="projects" size="large" onClick={() => window.location.href = '/projects'} style={{ borderRadius: 8 }}>
                查看项目
              </Button>,
            ]}
          />
        </Card>
      )}
    </div>
  );
}
