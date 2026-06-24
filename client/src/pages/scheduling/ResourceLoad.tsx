import { useMemo, type FC } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Table, Spin, Empty, Alert, Space } from 'antd';
import { WarningFilled } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';

// ============ 类型定义 ============

interface MemberTask {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'done' | 'blocked';
  estimatedHours: number;
  startDate?: string;
  endDate?: string;
}

interface MemberLoad {
  id: string;
  username: string;
  avatar?: string;
  tasks: MemberTask[];
  totalHours: number;
  taskCount: number;
}

interface ResourceData {
  members: MemberLoad[];
  threshold: number;
}

// ============ 常量 ============

const OVERLOAD_THRESHOLD = 40;

// ============ 辅助函数 ============

/** 检测同一成员的任务是否有时间重叠 */
function findTimeConflicts(tasks: MemberTask[]): Array<[MemberTask, MemberTask]> {
  const conflicts: Array<[MemberTask, MemberTask]> = [];
  const active = tasks.filter((t) => t.status !== 'done' && t.startDate && t.endDate);
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const aStart = new Date(active[i].startDate!).getTime();
      const aEnd = new Date(active[i].endDate!).getTime();
      const bStart = new Date(active[j].startDate!).getTime();
      const bEnd = new Date(active[j].endDate!).getTime();
      if (aStart <= bEnd && bStart <= aEnd) {
        conflicts.push([active[i], active[j]] as [MemberTask, MemberTask]);
      }
    }
  }
  return conflicts;
}

// ============ 组件 ============

interface ResourceLoadProps {
  projectId?: string;
}

const ResourceLoad: FC<ResourceLoadProps> = ({ projectId }) => {
  const { data, isLoading } = useQuery({
    queryKey: ['resource-load', projectId],
    queryFn: async () => {
      if (!projectId) return null;
      const res = await api.get<ApiResponse<ResourceData>>(
        `/api/projects/${projectId}/resource-load`,
      );
      return res.data.data;
    },
    enabled: !!projectId,
  });

  const chartOption: EChartsOption = useMemo(() => {
    if (!data?.members?.length) return {} as EChartsOption;

    const members = data.members;
    const threshold = data.threshold || OVERLOAD_THRESHOLD;

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      legend: {
        data: ['任务数', '总工时(h)'],
        top: 0,
      },
      grid: {
        left: 100,
        right: 60,
        top: 40,
        bottom: 40,
      },
      xAxis: {
        type: 'category',
        data: members.map((m) => m.username),
        axisLabel: {
          rotate: 30,
          fontSize: 11,
        },
      },
      yAxis: [
        {
          type: 'value',
          name: '任务数',
          min: 0,
          axisLabel: { formatter: '{value}' },
        },
        {
          type: 'value',
          name: '工时(h)',
          min: 0,
          axisLabel: { formatter: '{value}h' },
        },
      ],
      series: [
        {
          name: '任务数',
          type: 'bar',
          data: members.map((m) => m.taskCount),
          itemStyle: {
            color: (params: any) => {
              const member = members[params.dataIndex as number];
              return member && member.totalHours >= threshold ? '#ff4d4f' : '#0891b2';
            },
            borderRadius: [4, 4, 0, 0],
          },
          barMaxWidth: 40,
        },
        {
          name: '总工时(h)',
          type: 'bar',
          yAxisIndex: 1,
          data: members.map((m) => m.totalHours),
          itemStyle: {
            color: (params: any) => {
              const member = members[params.dataIndex as number];
              return member && member.totalHours >= threshold ? '#ffa39e' : '#91caff';
            },
            borderRadius: [4, 4, 0, 0],
          },
          barMaxWidth: 40,
        },
      ],
    };
  }, [data]);

  const tableColumns: ColumnsType<MemberLoad> = [
    {
      title: '成员',
      dataIndex: 'username',
      key: 'username',
      width: 120,
      render: (name: string, record: MemberLoad) => (
        <span
          style={{
            color: record.totalHours >= (data?.threshold || OVERLOAD_THRESHOLD) ? '#ff4d4f' : undefined,
            fontWeight: record.totalHours >= (data?.threshold || OVERLOAD_THRESHOLD) ? 'bold' : undefined,
          }}
        >
          {name}
        </span>
      ),
    },
    {
      title: '任务清单',
      key: 'tasks',
      render: (_: unknown, record: MemberLoad) =>
        record.tasks?.map((t) => t.title).join('、') || '-',
    },
    {
      title: '任务数',
      dataIndex: 'taskCount',
      key: 'taskCount',
      width: 80,
    },
    {
      title: '总工时(h)',
      dataIndex: 'totalHours',
      key: 'totalHours',
      width: 100,
      render: (hours: number, _record: MemberLoad) => {
        const overload = hours >= (data?.threshold || OVERLOAD_THRESHOLD);
        return (
          <span style={{ color: overload ? '#ff4d4f' : undefined, fontWeight: overload ? 'bold' : undefined }}>
            {hours}h
          </span>
        );
      },
    },
    {
      title: '状态',
      key: 'status',
      width: 80,
      render: (_: unknown, record: MemberLoad) => {
        const overload = record.totalHours >= (data?.threshold || OVERLOAD_THRESHOLD);
        return overload ? (
          <span style={{ color: '#ff4d4f', fontWeight: 'bold' }}>超载</span>
        ) : (
          <span style={{ color: '#52c41a' }}>正常</span>
        );
      },
    },
  ];

  if (!projectId) {
    return <Empty description="请选择项目查看资源负载" />;
  }

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!data?.members?.length) {
    return <Empty description="暂无成员数据" />;
  }

  // 计算超载和冲突摘要
  const threshold = data.threshold || OVERLOAD_THRESHOLD;
  const overloadedMembers = data.members.filter((m) => m.totalHours >= threshold);
  const allTimeConflicts = data.members.flatMap((m) => {
    const conflicts = findTimeConflicts(m.tasks);
    return conflicts.length > 0 ? [{ username: m.username, conflicts }] : [];
  });

  return (
    <div>
      {/* 冲突/超载警告 */}
      {(overloadedMembers.length > 0 || allTimeConflicts.length > 0) && (
        <Space orientation="vertical" style={{ width: '100%', marginBottom: 16 }}>
          {overloadedMembers.length > 0 && (
            <Alert
              type="warning"
              showIcon
              icon={<WarningFilled />}
              title={`${overloadedMembers.length} 位成员工时超载（≥${threshold}h）`}
              description={overloadedMembers.map((m) => m.username).join('、')}
            />
          )}
          {allTimeConflicts.map((memberConflict) => (
            <Alert
              key={memberConflict.username}
              type="error"
              showIcon
              title={`${memberConflict.username} 存在时间冲突`}
              description={memberConflict.conflicts
                .map(([a, b]) => `"${a.title}" 与 "${b.title}" 时间重叠`)
                .join('；')}
            />
          ))}
        </Space>
      )}

      {/* 柱状图 */}
      <div style={{ marginBottom: 24 }}>
        <LazyChart
          option={chartOption}
          style={{ height: 350 }}
          notMerge
          lazyUpdate
        />
      </div>

      {/* 成员详情表格 */}
      <Table
        rowKey="id"
        dataSource={data.members}
        columns={tableColumns}
        pagination={false}
        size="middle"
        onRow={(record) => {
          const overload = record.totalHours >= (data?.threshold || OVERLOAD_THRESHOLD);
          return overload ? { style: { backgroundColor: '#fff2f0' } } : {};
        }}
      />
    </div>
  );
};

export default ResourceLoad;