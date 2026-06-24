import { type FC } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Timeline, Typography, Tag, Spin, Empty } from 'antd';
import { ClockCircleOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';

const { Text } = Typography;

interface ActivityLogEntry {
  id: string;
  action: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  userId: string;
  username: string;
  createdAt: string;
}

const ACTION_LABELS: Record<string, string> = {
  CREATE: '创建了任务',
  UPDATE: '更新了',
  DELETE: '删除了任务',
  STATUS_CHANGE: '变更了状态',
  ASSIGNEE_CHANGE: '变更了指派人',
  DEPENDENCY_ADD: '添加了依赖',
  DEPENDENCY_REMOVE: '移除了依赖',
  FILE_UPLOAD: '上传了文件',
  FILE_DELETE: '删除了文件',
  TIME_ENTRY: '记录了工时',
  TAG_UPDATE: '更新了标签',
};

interface ActivityLogTabProps {
  taskId: string;
}

const ActivityLogTab: FC<ActivityLogTabProps> = ({ taskId }) => {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['task-activity-log', taskId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ActivityLogEntry[]>>(`/api/tasks/${taskId}/activity`);
      return res.data?.data || [];
    },
    enabled: !!taskId,
    staleTime: 30000,
  });

  if (isLoading) {
    return <Spin style={{ display: 'block', marginTop: 24 }} />;
  }

  if (logs.length === 0) {
    return (
      <Empty
        description="暂无活动记录"
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        style={{ marginTop: 24 }}
      />
    );
  }

  return (
    <div style={{ marginTop: 16, maxHeight: 400, overflowY: 'auto', paddingRight: 8 }}>
      <Timeline
        items={logs.map((log: ActivityLogEntry) => ({
          icon: <ClockCircleOutlined style={{ fontSize: 14 }} />,
          content: (
            <div>
              <Text style={{ fontSize: 13 }}>
                <Text strong>{log.username}</Text>{' '}
                {ACTION_LABELS[log.action] || log.action}
                {log.field && (
                  <>
                    {' '}
                    <Text type="secondary">{log.field}</Text>
                  </>
                )}
              </Text>
              {log.oldValue && log.newValue && (
                <div style={{ marginTop: 2 }}>
                  <Tag color="default" style={{ fontSize: 11 }}>
                    {log.oldValue}
                  </Tag>
                  <Text type="secondary" style={{ margin: '0 4px', fontSize: 12 }}>
                    →
                  </Text>
                  <Tag color="blue" style={{ fontSize: 11 }}>
                    {log.newValue}
                  </Tag>
                </div>
              )}
              <div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {dayjs(log.createdAt).format('MM-DD HH:mm')}
                </Text>
              </div>
            </div>
          ),
        }))}
      />
    </div>
  );
};

export default ActivityLogTab;