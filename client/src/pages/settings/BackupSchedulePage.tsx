import { useState, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card, Form, Input, Switch, Typography, Spin, Alert, Tag, Descriptions, Space, Button, Result, InputNumber, Table, Divider,
} from 'antd';
import {
  PlayCircleOutlined, HistoryOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import SystemPageLayout from '@/components/ui/SystemPageLayout';

const { Text } = Typography;

interface BackupSchedule {
  enabled: boolean;
  cron: string;
  retention: number;
  type: string;
}

interface BackupRunResult {
  message: string;
}

const CRON_PRESETS = [
  { label: '每天凌晨2点', value: '0 2 * * *' },
  { label: '每天中午12点', value: '0 12 * * *' },
  { label: '每周日凌晨3点', value: '0 3 * * 0' },
  { label: '每6小时', value: '0 */6 * * *' },
  { label: '每小时', value: '0 * * * *' },
];

const BackupSchedulePage: FC = () => {
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const [runResult, setRunResult] = useState<BackupRunResult | null>(null);
  const [running, setRunning] = useState(false);

  const { data: schedule, isLoading } = useQuery({
    queryKey: ['backup-schedule'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<BackupSchedule>>('/api/admin/backup-schedule');
      return res.data.data;
    },
  });

  const { data: backups, isLoading: backupsLoading } = useQuery({
    queryKey: ['backup-history'],
    queryFn: async () => {
      const res = await api.get('/api/admin/backup-schedule/history');
      return res.data?.data || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (values: BackupSchedule) => {
      await api.put('/api/admin/backup-schedule', values);
    },
    onSuccess: () => {
      toast.success('备份计划已保存');
      queryClient.invalidateQueries({ queryKey: ['backup-schedule'] });
    },
    onError: () => toast.error('保存失败'),
  });

  const handleRunBackup = async () => {
    setRunning(true);
    setRunResult(null);
    try {
      const res = await api.post<ApiResponse<BackupRunResult>>('/api/admin/backup-schedule/run-now');
      setRunResult(res.data.data);
      toast.success('备份执行完成');
      queryClient.invalidateQueries({ queryKey: ['backup-schedule'] });
    } catch {
      toast.error('备份执行失败');
    } finally {
      setRunning(false);
    }
  };

  if (isLoading) return <Spin spinning style={{ width: '100%', padding: 100 }} />;

  return (
    <SystemPageLayout title="自动备份配置">

      <Card style={{ maxWidth: 720 }}>
        <Alert
          title="自动备份会将项目数据导出为 JSON 文件保存在服务器 backups 目录中"
          type="info"
          showIcon
          style={{ marginBottom: 24 }}
        />

        <Form
          form={form}
          layout="vertical"
          initialValues={schedule ? { enabled: schedule.enabled, cron: schedule.cron, keepCount: schedule.retention } : { enabled: false, cron: '0 2 * * *', keepCount: 7 }}
          onFinish={(values) => saveMutation.mutate({
            enabled: values.enabled,
            cron: values.cron,
            retention: values.keepCount,
            type: 'full',
          })}
        >
          <Form.Item label="启用自动备份" name="enabled" valuePropName="checked">
            <Switch checkedChildren="开" unCheckedChildren="关" />
          </Form.Item>

          <Form.Item
            label="备份时间 (Cron 表达式)"
            name="cron"
            tooltip="格式: 分 时 日 月 周"
            rules={[
              { required: true, message: '请输入Cron表达式' },
              {
                validator(_, value) {
                  if (!value) return Promise.resolve();
                  const parts = value.trim().split(/\s+/);
                  if (parts.length < 5 || parts.length > 6) {
                    return Promise.reject(new Error('Cron表达式需要5-6个字段'));
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input placeholder="0 2 * * *" />
          </Form.Item>

          <Form.Item label="常用预设">
            <Space wrap>
              {CRON_PRESETS.map((p) => (
                <Tag
                  key={p.value}
                  color={schedule?.cron === p.value ? 'blue' : 'default'}
                  style={{ cursor: 'pointer' }}
                  onClick={() => form.setFieldsValue({ cron: p.value })}
                >
                  {p.label}
                </Tag>
              ))}
            </Space>
          </Form.Item>

          <Form.Item label="保留最近备份数" name="keepCount">
            <InputNumber min={1} max={100} style={{ width: 200 }} formatter={(value) => `${value} 份`} parser={(value) => value?.replace(' 份', '') as any} />
          </Form.Item>

          <Button type="primary" htmlType="submit" loading={saveMutation.isPending}>
            保存配置
          </Button>
        </Form>
      </Card>

      <Card title={<span><HistoryOutlined /> 备份状态</span>} style={{ maxWidth: 720, marginTop: 16 }}>
        <Descriptions column={1} size="small" items={[
          { key: '1', label: '自动备份', children: schedule?.enabled ? (
            <Tag color="green">已启用 {schedule.cron}</Tag>
          ) : (
            <Tag color="default">未启用</Tag>
          ) },
          { key: '2', label: '备份保留', children: <Text>保留最近 {schedule?.retention || 7} 份</Text> },
        ]} />

        <div style={{ marginTop: 16 }}>
          <Button
            type="primary"
            icon={<PlayCircleOutlined />}
            onClick={handleRunBackup}
            loading={running}
          >
            立即执行备份
          </Button>
        </div>
      </Card>

      {runResult && (
        <Card style={{ maxWidth: 720, marginTop: 16 }}>
          <Result
            status="success"
            title="备份已触发"
            subTitle={runResult.message}
          />
        </Card>
      )}

      <Card style={{ maxWidth: 720, marginTop: 16 }}>
        <Divider />
        <Text strong style={{ fontSize: 14, marginBottom: 12, display: 'block' }}>备份历史</Text>
        {backupsLoading ? <Spin /> : (
          <Table
            size="small"
            dataSource={backups || []}
            rowKey="filename"
            pagination={false}
            columns={[
              { title: '文件名', dataIndex: 'filename', key: 'filename' },
              { title: '大小', dataIndex: 'size', key: 'size', render: (val: number) => val > 1048576 ? `${(val / 1048576).toFixed(1)} MB` : `${(val / 1024).toFixed(1)} KB` },
              { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', render: (val: string) => val ? dayjs(val).format('YYYY-MM-DD HH:mm:ss') : '-' },
            ]}
          />
        )}
      </Card>
    </SystemPageLayout>
  );
};

export default BackupSchedulePage;
