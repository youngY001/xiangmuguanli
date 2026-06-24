import { type FC, useState, useMemo, useEffect, useRef } from 'react';
import { Card, Table, Tag, Typography, Space, Select, DatePicker, Empty, Row, Col, Statistic, Segmented, Timeline, Avatar, Tooltip, Input, Button } from 'antd';
import { RiseOutlined, UnorderedListOutlined, ClockCircleOutlined, SearchOutlined, DownloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault, extractPagination } from '@/utils/apiHelpers';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import { toast } from 'sonner';
import SystemPageLayout from '@/components/ui/SystemPageLayout';
import LazyChart from '@/components/ui/LazyChart';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import { useExport } from '@/hooks/useExport';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

const { Text } = Typography;
const { RangePicker } = DatePicker;

interface AuditLogItem {
  id: string;
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  entityName: string | null;
  projectId: string | null;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: { id: string; username: string; avatar: string | null; role: string };
}

interface AuditStats {
  totalToday: number;
  totalWeek: number;
  byAction: Record<string, number>;
  byEntityType: Record<string, number>;
  dailyActivity: Array<{ date: string; count: number }>;
}

const actionColors: Record<string, string> = {
  CREATE: 'green', UPDATE: 'blue', DELETE: 'red', RESTORE: 'gold', APPROVE: 'cyan', REJECT: 'orange',
  LOGIN: 'geekblue', LOGOUT: 'default', EXPORT: 'purple', IMPORT: 'lime',
};
const actionLabels: Record<string, string> = {
  CREATE: '创建', UPDATE: '更新', DELETE: '删除', RESTORE: '恢复', APPROVE: '审批通过', REJECT: '驳回',
  LOGIN: '登录', LOGOUT: '退出', EXPORT: '导出', IMPORT: '导入',
};
const entityLabels: Record<string, string> = {
  project: '项目', task: '任务', requirement: '需求', milestone: '里程碑', sprint: 'Sprint',
  user: '用户', file: '文件', wiki: 'Wiki', risk: '风险', defect: '缺陷',
  release: '发布', objective: '目标', key_result: '关键结果', department: '部门', team: '团队',
};

const AuditLogPage: FC = () => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [entityType, setEntityType] = useState<string | undefined>();
  const [action, setAction] = useState<string | undefined>();
  const [dateRange, setDateRange] = useState<[string, string] | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('timeline');
  const [searchText, setSearchText] = useState('');

  // 时间线模式下的数据累积（支持"加载更多"追加而非替换）
  const [allTimelineLogs, setAllTimelineLogs] = useState<AuditLogItem[]>([]);

  // 导出功能
  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '审计日志导出',
    columns: [
      { key: 'user', title: '用户', transform: (val) => (val as any)?.username || '-' },
      { key: 'action', title: '操作', transform: (val) => {
        const map: Record<string, string> = { create: '创建', update: '更新', delete: '删除', login: '登录', logout: '登出', export: '导出', import: '导入' };
        return map[String(val)] || String(val);
      }},
      { key: 'entityType', title: '对象类型', transform: (val) => {
        const map: Record<string, string> = { project: '项目', task: '任务', requirement: '需求', defect: '缺陷', user: '用户', sprint: 'Sprint', epic: 'Epic', risk: '风险', release: '发布' };
        return map[String(val)] || String(val);
      }},
      { key: 'entityName', title: '对象名称', transform: (val) => String(val || '-') },
      { key: 'ipAddress', title: 'IP地址', transform: (val) => String(val || '-') },
      { key: 'detail', title: '详情', transform: (val) => String(val || '').substring(0, 200) },
      { key: 'createdAt', title: '时间', transform: (val) => val ? dayjs(String(val)).format('YYYY-MM-DD HH:mm:ss') : '' },
      { key: 'id', title: '日志ID', transform: (val) => String(val || '') },
    ],
    defaultFields: [
      { key: 'user', title: '用户', checked: true, group: '基本信息' },
      { key: 'action', title: '操作', checked: true, group: '基本信息' },
      { key: 'entityType', title: '对象类型', checked: true, group: '基本信息' },
      { key: 'entityName', title: '对象名称', checked: true, group: '基本信息' },
      { key: 'ipAddress', title: 'IP地址', checked: true, group: '网络' },
      { key: 'detail', title: '详情', checked: false, group: '详细信息' },
      { key: 'createdAt', title: '时间', checked: true, group: '时间' },
      { key: 'id', title: '日志ID', checked: false, group: '系统' },
    ],
    getStats: (data) => ({
      '总操作数': data.length,
      '创建操作': data.filter(d => d.action === 'create').length,
      '删除操作': data.filter(d => d.action === 'delete').length,
    }),
  });

  const { data: logsRes, isLoading } = useQuery({
    queryKey: ['audit-logs', page, pageSize, entityType, action, dateRange, searchText],
    queryFn: async () => {
      const params: Record<string, unknown> = { page: String(page), limit: String(pageSize) };
      if (entityType) params.entityType = entityType;
      if (action) params.action = action;
      if (dateRange) { params.startDate = dateRange[0]; params.endDate = dateRange[1]; }
      if (searchText) params.search = searchText;
      return api.get<ApiResponse<AuditLogItem[]>>('/api/audit-logs', { params });
    },
  });

  const { data: stats } = useQuery({
    queryKey: ['audit-stats'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<AuditStats>>('/api/audit-logs/stats');
      return extractDataWithDefault(res, null as AuditStats | null);
    },
  });

  const logs = extractDataWithDefault(logsRes, [] as AuditLogItem[]);
  const total = logsRes ? extractPagination(logsRes).total : 0;

  // 时间线数据累积：page=1 时替换，page>1 时追加
  useEffect(() => {
    if (page === 1) {
      setAllTimelineLogs(logs);
    } else {
      setAllTimelineLogs(prev => {
        const existingIds = new Set(prev.map(l => l.id));
        const newItems = logs.filter(l => !existingIds.has(l.id));
        if (newItems.length === 0) return prev;
        return [...prev, ...newItems];
      });
    }
  }, [logs]);

  // 筛选条件变化时重置时间线累积数据和页码
  const prevFilterKeyRef = useRef('');
  useEffect(() => {
    const filterKey = `${entityType}-${action}-${dateRange?.[0]}-${dateRange?.[1]}-${searchText}`;
    if (prevFilterKeyRef.current && prevFilterKeyRef.current !== filterKey) {
      setPage(1);
      setAllTimelineLogs([]);
    }
    prevFilterKeyRef.current = filterKey;
  }, [entityType, action, dateRange, searchText]);

  // 客户端搜索过滤（后端已支持 search 参数，此为双重保障和本地缓存场景的回退）
  const filteredLogs = useMemo(() => {
    if (!searchText) return logs;
    const lower = searchText.toLowerCase();
    return logs.filter((l) =>
      l.entityName?.toLowerCase().includes(lower) ||
      l.user?.username?.toLowerCase().includes(lower) ||
      (actionLabels[l.action] || l.action).toLowerCase().includes(lower) ||
      (entityLabels[l.entityType] || l.entityType).toLowerCase().includes(lower)
    );
  }, [logs, searchText]);

  // 时间线视图使用累积数据，同样应用客户端搜索过滤
  const filteredTimelineLogs = useMemo(() => {
    if (!searchText) return allTimelineLogs;
    const lower = searchText.toLowerCase();
    return allTimelineLogs.filter((l) =>
      l.entityName?.toLowerCase().includes(lower) ||
      l.user?.username?.toLowerCase().includes(lower) ||
      (actionLabels[l.action] || l.action).toLowerCase().includes(lower) ||
      (entityLabels[l.entityType] || l.entityType).toLowerCase().includes(lower)
    );
  }, [allTimelineLogs, searchText]);

  const timelineItems = useMemo(() => {
    return filteredTimelineLogs.map((log) => {
      const aColor = actionColors[log.action] || 'default';
      const aLabel = actionLabels[log.action] || log.action;
      const eLabel = entityLabels[log.entityType] || log.entityType;

      return {
        key: log.id,
        color: aColor === 'green' ? '#52c41a' : aColor === 'red' ? '#ff4d4f' : aColor === 'blue' ? '#0891b2' : '#8c8c8c',
        content: (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '4px 0' }}>
            <Avatar size={28} style={{ backgroundColor: '#0891b2', fontSize: 12, flexShrink: 0 }}>
              {log.user?.username?.charAt(0).toUpperCase() || '?'}
            </Avatar>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text strong style={{ fontSize: 13 }}>{log.user?.username || '未知用户'}</Text>
                <Tag color={aColor} style={{ margin: 0, fontSize: 11, lineHeight: '16px' }}>{aLabel}</Tag>
                <Text type="secondary" style={{ fontSize: 12 }}>了</Text>
                <Tag style={{ margin: 0, fontSize: 11, lineHeight: '16px' }}>{eLabel}</Tag>
                {log.entityName && (
                  <Text style={{ fontSize: 13, fontWeight: 500 }} ellipsis>
                    {log.entityName}
                  </Text>
                )}
              </div>
              {log.changes && Object.keys(log.changes).length > 0 && (
                <div className="bg-subtle" style={{ marginTop: 4, padding: '4px 8px', borderRadius: 4, fontSize: 12 }}>
                  {Object.entries(log.changes).slice(0, 3).map(([field, change]) => (
                    <div key={field} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <Text type="secondary" style={{ fontSize: 11 }}>{field}:</Text>
                      <Text type="secondary" delete style={{ fontSize: 11 }}>{String(change.from ?? '-')}</Text>
                      <Text type="secondary" style={{ fontSize: 11 }}>→</Text>
                      <Text style={{ fontSize: 11, color: '#0891b2' }}>{String(change.to ?? '-')}</Text>
                    </div>
                  ))}
                  {Object.keys(log.changes).length > 3 && (
                    <Text type="secondary" style={{ fontSize: 10 }}>
                      ...还有 {Object.keys(log.changes).length - 3} 个字段变更
                    </Text>
                  )}
                </div>
              )}
              <Tooltip title={dayjs(log.createdAt).format('YYYY-MM-DD HH:mm:ss')}>
                <Text type="secondary" style={{ fontSize: 11, marginTop: 2, display: 'block' }}>
                  {dayjs(log.createdAt).fromNow()}
                </Text>
              </Tooltip>
            </div>
          </div>
        ),
      };
    });
  }, [filteredTimelineLogs]);

  // 趋势图配置
  const lineOption = useMemo(() => ({
    tooltip: { trigger: 'axis' as const },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category' as const, data: (stats?.dailyActivity || []).map((d) => d.date), axisLabel: { rotate: 30 } },
    yAxis: { type: 'value' as const, name: '操作次数', minInterval: 1 },
    series: [{
      name: '操作次数', type: 'line', smooth: true,
      data: (stats?.dailyActivity || []).map((d) => d.count),
      areaStyle: { opacity: 0.1 }, itemStyle: { color: '#0891b2' },
    }],
  }), [stats]);

  // 操作分布柱状图
  const barOption = useMemo(() => ({
    tooltip: { trigger: 'axis' as const },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category' as const, data: Object.keys(stats?.byAction || {}).map((a) => actionLabels[a] || a) },
    yAxis: { type: 'value' as const },
    series: [{
      name: '次数', type: 'bar',
      data: Object.values(stats?.byAction || {}),
      itemStyle: {
        color: (params: any) => {
          const actionKey = Object.keys(stats?.byAction || {})[params.dataIndex];
          return actionKey === 'DELETE' ? '#ff4d4f' : actionKey === 'CREATE' ? '#52c41a' : '#0891b2';
        },
      },
    }],
  }), [stats]);

  const columns = [
    { title: '用户', dataIndex: 'user', key: 'user', width: 120, render: (u: AuditLogItem['user']) => <Text>{u?.username || '-'}</Text> },
    { title: '操作', dataIndex: 'action', key: 'action', width: 90, render: (a: string) => <Tag color={actionColors[a] || 'default'}>{actionLabels[a] || a}</Tag> },
    { title: '对象类型', dataIndex: 'entityType', key: 'entityType', width: 100, render: (e: string) => <Tag>{entityLabels[e] || e}</Tag> },
    { title: '对象名称', dataIndex: 'entityName', key: 'entityName', width: 180, render: (n: string | null) => n || <Text type="secondary">-</Text> },
    { title: 'IP地址', dataIndex: 'ipAddress', key: 'ipAddress', width: 130, render: (ip: string | null) => ip || '-' },
    {
      title: '时间', dataIndex: 'createdAt', key: 'createdAt', width: 160,
      render: (t: string) => <Text type="secondary">{dayjs(t).format('YYYY-MM-DD HH:mm:ss')}</Text>,
    },
  ];

  return (
    <SystemPageLayout title="审计日志">

      {/* 统计卡片 */}
      {stats && (
        <Row gutter={16} style={{ marginBottom: 20 }}>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="今日操作" value={stats.totalToday} prefix={<RiseOutlined />} /></Card></Col>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="本周操作" value={stats.totalWeek} prefix={<RiseOutlined />} /></Card></Col>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="操作类型数" value={Object.keys(stats.byAction).length} /></Card></Col>
          <Col xs={12} sm={6}><Card size="small"><Statistic title="实体类型数" value={Object.keys(stats.byEntityType).length} /></Card></Col>
        </Row>
      )}

      {/* 图表 */}
      {stats && (
        <Row gutter={16} style={{ marginBottom: 20 }}>
          <Col xs={24} lg={14}>
            <Card title="操作趋势（30天）">
              <LazyChart option={lineOption} height={280} />
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card title="操作类型分布">
              <LazyChart option={barOption} height={280} />
            </Card>
          </Col>
        </Row>
      )}

      {/* 筛选 */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Space wrap>
            <Input
              prefix={<SearchOutlined style={{ color: '#8c8c8c' }} />}
              placeholder="搜索用户、对象名..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              allowClear
              style={{ width: 200 }}
              size="small"
            />
            <Select allowClear placeholder="对象类型" style={{ width: 140 }} value={entityType} onChange={setEntityType}
              options={Object.entries(entityLabels).map(([k, v]) => ({ value: k, label: v }))} />
            <Select allowClear placeholder="操作类型" style={{ width: 130 }} value={action} onChange={setAction}
              options={Object.entries(actionLabels).map(([k, v]) => ({ value: k, label: v }))} />
            <RangePicker onChange={(dates) => {
              if (dates && dates[0] && dates[1]) {
                setDateRange([dates[0].startOf('day').toISOString(), dates[1].endOf('day').toISOString()]);
              } else { setDateRange(null); }
            }} />
          </Space>
          <Space>
            <Button icon={<DownloadOutlined />} onClick={triggerExport}>导出</Button>
            <Segmented
              size="small"
              value={viewMode}
              onChange={(v) => setViewMode(v as 'table' | 'timeline')}
              options={[
                { value: 'timeline', label: <Space size={4}><ClockCircleOutlined />时间线</Space> },
                { value: 'table', label: <Space size={4}><UnorderedListOutlined />表格</Space> },
              ]}
            />
          </Space>
        </div>
      </Card>

      {viewMode === 'timeline' ? (
        <Card>
          {timelineItems.length === 0 ? (
            <Empty description="暂无审计日志" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <Timeline items={timelineItems} />
          )}
          {viewMode === 'timeline' && total > (page * pageSize) && (
            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <Button onClick={() => setPage(page + 1)} loading={isLoading}>
                加载更多 ({total - page * pageSize} 条剩余)
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <Card>
          <Table<AuditLogItem>
            columns={columns}
            dataSource={filteredLogs}
            rowKey="id"
            loading={isLoading}
            pagination={{
              current: page, pageSize, total, showSizeChanger: true, showTotal: (t) => `共 ${t} 条`,
              onChange: (p, ps) => { setPage(p); setPageSize(ps); },
            }}
            locale={{ emptyText: <Empty description="暂无审计日志" /> }}
            size="middle"
          />
        </Card>
      )}
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={async (config) => {
          try {
            // 导出时请求全量数据，而非仅当前页
            const res = await api.get('/api/audit-logs', { params: { pageSize: 99999 } });
            const allLogs = res.data?.data || res.data || [];
            handleExportConfirm(config)((allLogs as unknown as Record<string, unknown>[]), []);
          } catch {
            toast.error('获取全量数据失败');
          }
        }}
        totalCount={total}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </SystemPageLayout>
  );
};

export default AuditLogPage;