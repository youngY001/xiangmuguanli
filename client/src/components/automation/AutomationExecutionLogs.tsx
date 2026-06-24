import { useState, type FC } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Table, Tag, Select, Space, Typography, Tooltip } from 'antd';
import {
  CheckCircleOutlined, CloseCircleOutlined, ClockCircleOutlined,
} from '@ant-design/icons';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';

const { Text } = Typography;

interface ExecutionLog {
  id: string;
  ruleId: string;
  triggerEvent: string;
  entityType: string | null;
  entityId: string | null;
  success: boolean;
  error: string | null;
  executionMs: number | null;
  createdAt: string;
}

const TRIGGER_EVENT_LABELS: Record<string, string> = {
  task_created: '任务创建',
  status_change: '状态变更',
  task_assigned: '任务被分配',
  task_due: '到期提醒',
  priority_change: '优先级变更',
};

interface AutomationExecutionLogsProps {
  ruleId: string;
}

const AutomationExecutionLogs: FC<AutomationExecutionLogsProps> = ({ ruleId }) => {
  const [successFilter, setSuccessFilter] = useState<string | undefined>(undefined);

  const { data, isLoading } = useQuery({
    queryKey: ['automation-logs', ruleId, successFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (successFilter !== undefined) params.success = successFilter;
      const res = await api.get<ApiResponse<ExecutionLog[]>>(
        `/api/automation-rules/${ruleId}/logs`,
        { params },
      );
      return {
        data: res.data.data || [],
        pagination: res.data.pagination,
      };
    },
    enabled: !!ruleId,
  });

  const columns = [
    {
      title: '时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (v: string) => new Date(v).toLocaleString('zh-CN'),
    },
    {
      title: '触发事件',
      dataIndex: 'triggerEvent',
      key: 'triggerEvent',
      width: 140,
      render: (v: string) => (
        <Tag color="blue">{TRIGGER_EVENT_LABELS[v] || v}</Tag>
      ),
    },
    {
      title: '实体',
      key: 'entity',
      width: 120,
      render: (_: unknown, record: ExecutionLog) =>
        record.entityType ? (
          <Text style={{ fontSize: 12 }}>
            {record.entityType}/{record.entityId?.substring(0, 8)}...
          </Text>
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>-</Text>
        ),
    },
    {
      title: '结果',
      dataIndex: 'success',
      key: 'success',
      width: 90,
      render: (v: boolean) =>
        v ? (
          <Tag icon={<CheckCircleOutlined />} color="success">成功</Tag>
        ) : (
          <Tag icon={<CloseCircleOutlined />} color="error">失败</Tag>
        ),
    },
    {
      title: '耗时',
      dataIndex: 'executionMs',
      key: 'executionMs',
      width: 90,
      render: (v: number | null) =>
        v !== null ? (
          <Tooltip title={`${v}ms`}>
            <Space size={4}>
              <ClockCircleOutlined style={{ color: v > 1000 ? '#faad14' : '#52c41a', fontSize: 12 }} />
              <Text style={{ fontSize: 12 }}>{v < 1000 ? `${v}ms` : `${(v / 1000).toFixed(1)}s`}</Text>
            </Space>
          </Tooltip>
        ) : (
          <Text type="secondary">-</Text>
        ),
    },
    {
      title: '错误信息',
      dataIndex: 'error',
      key: 'error',
      ellipsis: true,
      render: (v: string | null) =>
        v ? (
          <Tooltip title={v}>
            <Text type="danger" style={{ fontSize: 12 }}>{v}</Text>
          </Tooltip>
        ) : (
          <Text type="secondary">-</Text>
        ),
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text strong>执行日志</Text>
        <Select
          placeholder="筛选结果"
          allowClear
          style={{ width: 140 }}
          value={successFilter}
          onChange={(v) => setSuccessFilter(v)}
          options={[
            { value: 'true', label: '成功' },
            { value: 'false', label: '失败' },
          ]}
        />
      </div>
      <Table
        dataSource={data?.data || []}
        columns={columns}
        rowKey="id"
        loading={isLoading}
        size="small"
        pagination={{
          pageSize: 10,
          total: data?.pagination?.total || 0,
          showTotal: (total) => `共 ${total} 条`,
          showSizeChanger: false,
        }}
        scroll={{ y: 400 }}
      />
    </div>
  );
};

export default AutomationExecutionLogs;
