import { type FC, useMemo } from 'react';
import { Timeline, Typography } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, SyncOutlined, RocketOutlined, CodeOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';

const { Text } = Typography;

interface CiCdActivityProps {
  projectId: string;
}

const statusConfig: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
  success: { color: 'success', icon: <CheckCircleOutlined />, label: '成功' },
  failed: { color: 'error', icon: <CloseCircleOutlined />, label: '失败' },
  running: { color: 'processing', icon: <SyncOutlined spin />, label: '运行中' },
  pending: { color: 'warning', icon: <SyncOutlined />, label: '等待中' },
  unknown: { color: 'default', icon: <SyncOutlined />, label: '未知' },
};

const CiCdActivity: FC<CiCdActivityProps> = ({ projectId }) => {
  const { data: activities } = useQuery({
    queryKey: ['cicd-activity', projectId],
    queryFn: async () => {
      const res = await api.get(`/api/projects/${projectId}/activity`, {
        params: { actions: 'ci_build,deployment,git_push', limit: 20 },
      });
      return res.data?.data || [];
    },
    refetchInterval: 30000,
  });

  const timelineItems = useMemo(() => {
    if (!activities) return [];
    return activities.map((act: any) => {
      const details = typeof act.details === 'string' ? JSON.parse(act.details) : act.details;
      const isBuild = act.action === 'ci_build';
      const isDeploy = act.action === 'deployment';
      const isPush = act.action === 'git_push';

      let icon: React.ReactNode = <CodeOutlined />;
      let color = 'blue';
      let content = '';

      if (isBuild) {
        const status = statusConfig[details?.status] || statusConfig.unknown;
        icon = status.icon;
        color = status.color === 'success' ? 'green' : status.color === 'error' ? 'red' : 'blue';
        content = `构建 ${details?.pipeline || '未命名'} - ${status.label}${details?.branch ? ` (${details.branch})` : ''}`;
      } else if (isDeploy) {
        const status = statusConfig[details?.status] || statusConfig.unknown;
        icon = <RocketOutlined />;
        color = status.color === 'success' ? 'green' : status.color === 'error' ? 'red' : 'blue';
        content = `部署到 ${details?.environment || '未知'} - ${status.label}${details?.version ? ` v${details.version}` : ''}`;
      } else if (isPush) {
        icon = <CodeOutlined />;
        color = 'gray';
        content = `${details?.author || '未知'} 推送到 ${details?.branch || 'main'}: ${details?.message || '代码推送'}`;
      }

      return {
        icon: icon,
        color,
        content: (
          <div>
            <Text style={{ fontSize: 13 }}>{content}</Text>
            <br />
            <Text type="secondary" style={{ fontSize: 11 }}>
              {new Date(act.createdAt).toLocaleString('zh-CN')}
              {details?.integrationName && ` · ${details.integrationName}`}
            </Text>
          </div>
        ),
      };
    });
  }, [activities]);

  if (!activities || activities.length === 0) {
    return <Text type="secondary">暂无 CI/CD 活动</Text>;
  }

  return <Timeline items={timelineItems} />;
};

export default CiCdActivity;
