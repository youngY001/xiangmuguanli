import React, { useState, useMemo, useCallback, useEffect, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Select,
  Typography,
  Drawer,
  Tag,
  Badge,
  Space,
  Spin,
  Button,
  Card,
  Tooltip,
  Modal,
  Form,
  Input,
  DatePicker,
  Popconfirm,
} from 'antd';
import {
  LeftOutlined,
  RightOutlined,
  CalendarOutlined,
  UnorderedListOutlined,
  FlagOutlined,
  RocketOutlined,
  WarningOutlined,
  HomeOutlined,
  ReloadOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { motion, AnimatePresence } from 'framer-motion';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { toast } from 'sonner';
import EmptyState from '@/components/feedback/EmptyState';
import './CalendarPage.css';

const { Title, Text } = Typography;

// ==================== 类型定义 ====================

interface CalendarEvent {
  id: string;
  type: 'task' | 'milestone' | 'sprint';
  title: string;
  start: string;
  end: string;
  status: string;
  color: string;
  projectName: string;
  projectId: string;
}

interface Project {
  id: string;
  name: string;
}

interface CalendarStats {
  totalEvents: number;
  taskCount: number;
  milestoneCount: number;
  sprintCount: number;
  overdueCount: number;
}

// ==================== 常量 ====================

const STATUS_LABELS: Record<string, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
  blocked: '已阻塞',
  review: '审核中',
  pending: '待处理',
  active: '进行中',
  completed: '已完成',
  planning: '规划中',
};

const EVENT_TYPE_LABELS: Record<string, string> = {
  task: '任务',
  milestone: '里程碑',
  sprint: 'Sprint',
};

const EVENT_TYPE_ICONS: Record<string, React.ReactNode> = {
  task: <UnorderedListOutlined />,
  milestone: <FlagOutlined />,
  sprint: <RocketOutlined />,
};

const EVENT_TYPE_COLORS: Record<string, string> = {
  task: '#0891b2',
  milestone: '#fa8c16',
  sprint: '#9333ea',
};

const ALL_EVENT_TYPES = ['task', 'milestone', 'sprint'] as const;

const MAX_DATE_RANGE = 366;

// ==================== 动画变体 ====================

const fadeScaleIn = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.96 },
  transition: { duration: 0.25, ease: 'easeOut' as const },
};

const slideInRight = {
  initial: { opacity: 0, x: 30 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 30 },
};

const staggerList = {
  animate: {
    transition: { staggerChildren: 0.06 },
  },
};

const listItemAnim = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, ease: 'easeOut' as const },
};

// ==================== 辅助函数 ====================

const getDateRange = (start: string, end: string): string[] => {
  const s = dayjs(start);
  const e = dayjs(end);
  if (!s.isValid() || !e.isValid()) return [start];
  let diff = e.diff(s, 'day');
  if (diff > MAX_DATE_RANGE) diff = MAX_DATE_RANGE;
  const dates: string[] = [];
  for (let i = 0; i <= diff; i++) {
    dates.push(s.add(i, 'day').format('YYYY-MM-DD'));
  }
  return dates;
};

const formatDate = (dateStr: string) => {
  const d = dayjs(dateStr);
  return d.isValid() ? d.format('YYYY-MM-DD') : dateStr;
};

// ==================== 组件 ====================

const CalendarPage: FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(undefined);
  const [currentDate, setCurrentDate] = useState<Dayjs>(dayjs());
  const [viewType, setViewType] = useState<'month' | 'year'>('month');
  const [enabledTypes, setEnabledTypes] = useState<Set<string>>(
    new Set(ALL_EVENT_TYPES),
  );

  // ---- 事件 CRUD 状态 ----
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<any>(null);
  const [eventForm] = Form.useForm();

  // ---- 键盘快捷键 ----
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 't' || e.key === 'T') {
        setCurrentDate(dayjs());
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // ---- 数据查询 ----

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data.data;
    },
  });

  const dateRange = useMemo(() => {
    if (viewType === 'year') {
      return {
        startDate: currentDate.startOf('year').format('YYYY-MM-DD'),
        endDate: currentDate.endOf('year').format('YYYY-MM-DD'),
      };
    }
    return {
      startDate: currentDate.startOf('month').format('YYYY-MM-DD'),
      endDate: currentDate.endOf('month').format('YYYY-MM-DD'),
    };
  }, [currentDate, viewType]);

  const eventTypesParam = useMemo(() => {
    if (enabledTypes.size >= ALL_EVENT_TYPES.length) return undefined;
    return Array.from(enabledTypes).join(',');
  }, [enabledTypes]);

  const { data: events = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: [
      'calendar-events',
      selectedProjectId,
      dateRange.startDate,
      dateRange.endDate,
      eventTypesParam,
    ],
    queryFn: async () => {
      const params: Record<string, string> = {
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      };
      if (selectedProjectId) params.projectId = selectedProjectId;
      if (eventTypesParam) params.eventTypes = eventTypesParam;
      const res = await api.get<ApiResponse<CalendarEvent[]>>('/api/calendar/events', { params });
      return res.data.data;
    },
  });

  const { data: stats } = useQuery({
    queryKey: ['calendar-stats', selectedProjectId, dateRange.startDate, dateRange.endDate],
    queryFn: async () => {
      const params: Record<string, string> = {
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      };
      if (selectedProjectId) params.projectId = selectedProjectId;
      const res = await api.get<ApiResponse<CalendarStats>>('/api/calendar/stats', { params });
      return res.data.data;
    },
  });

  // ---- 数据派生 ----

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const event of events) {
      if (!event.start) continue;
      if (event.end && event.end !== event.start) {
        const dates = getDateRange(event.start, event.end);
        for (const date of dates) {
          if (!map[date]) map[date] = [];
          map[date].push(event);
        }
      } else {
        if (!map[event.start]) map[event.start] = [];
        map[event.start].push(event);
      }
    }
    return map;
  }, [events]);

  const eventsByMonth = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const event of events) {
      if (!event.start) continue;
      const months = new Set<string>();
      if (event.end && event.end !== event.start) {
        const dates = getDateRange(event.start, event.end);
        for (const date of dates) months.add(date.substring(0, 7));
      } else {
        months.add(event.start.substring(0, 7));
      }
      for (const month of months) {
        if (!map[month]) map[month] = [];
        map[month].push(event);
      }
    }
    return map;
  }, [events]);

  const selectedDateEvents = useMemo(() => {
    if (!selectedDate) return [];
    return eventsByDate[selectedDate] || [];
  }, [selectedDate, eventsByDate]);

  // ---- 事件处理 ----

  const handleNavigate = useCallback((event: CalendarEvent) => {
    if (event.type === 'task') navigate(`/scheduling?projectId=${event.projectId}`);
    else if (event.type === 'sprint') navigate(`/sprints/${event.id.replace('sprint-', '')}`);
    else if (event.type === 'milestone') navigate(`/scheduling?projectId=${event.projectId}`);
    setDrawerOpen(false);
  }, [navigate]);

  const openDateDrawer = useCallback((dateStr: string) => {
    setSelectedDate(dateStr);
    setDrawerOpen(true);
  }, []);

  const toggleType = useCallback((type: string) => {
    setEnabledTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        if (next.size > 1) next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }, []);

  const goToToday = useCallback(() => {
    setCurrentDate(dayjs());
  }, []);

  // ---- 事件 CRUD 操作 ----

  const createEventMutation = useMutation({
    mutationFn: async (values: any) => {
      const payload = {
        ...values,
        start: values.start?.toISOString(),
        end: values.end?.toISOString() || values.start?.toISOString(),
        projectId: selectedProjectId,
      };
      if (editingEvent) {
        const res = await api.put(`/api/calendar-events/${editingEvent.id}`, payload);
        return res.data.data;
      }
      const res = await api.post('/api/calendar-events', payload);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-stats'] });
      toast.success(editingEvent ? '事件已更新' : '事件已创建');
      setEventModalOpen(false);
      setEditingEvent(null);
      eventForm.resetFields();
    },
    onError: () => {
      toast.error('操作失败');
    },
  });

  const deleteEventMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/calendar-events/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-stats'] });
      toast.success('事件已删除');
    },
    onError: () => {
      toast.error('删除失败');
    },
  });

  const handleCreateEvent = useCallback((values: any) => {
    createEventMutation.mutate(values);
  }, [createEventMutation]);

  const handleDeleteEvent = useCallback((id: string) => {
    deleteEventMutation.mutate(id);
  }, [deleteEventMutation]);

  const openCreateEventModal = useCallback((date?: string) => {
    setEditingEvent(null);
    eventForm.resetFields();
    if (date) {
      eventForm.setFieldsValue({
        start: dayjs(date),
        end: dayjs(date),
      });
    }
    setEventModalOpen(true);
  }, [eventForm]);

  const openEditEventModal = useCallback((event: any) => {
    setEditingEvent(event);
    eventForm.setFieldsValue({
      title: event.title,
      start: dayjs(event.start),
      end: event.end ? dayjs(event.end) : undefined,
      description: event.description || '',
      color: event.color,
    });
    setEventModalOpen(true);
  }, [eventForm]);

  // ---- 渲染函数 ----

  const cellRender = useCallback((current: Dayjs, info: { type: string }) => {
    if (info.type === 'month') {
      const monthKey = current.format('YYYY-MM');
      const monthEvents = eventsByMonth[monthKey] || [];
      if (monthEvents.length === 0) return null;

      return (
        <ul className="calendar-cell-list">
          {monthEvents.slice(0, 2).map((event) => (
            <li
              key={event.id}
              className="calendar-cell-item"
              onClick={(e) => { e.stopPropagation(); openDateDrawer(current.format('YYYY-MM-DD')); }}
            >
              <Badge
                color={event.color}
                text={<span style={{ fontSize: 10 }}>{event.title.length > 5 ? event.title.substring(0, 5) + '...' : event.title}</span>}
              />
            </li>
          ))}
          {monthEvents.length > 2 && (
            <li className="calendar-cell-more" onClick={(e) => { e.stopPropagation(); openDateDrawer(current.format('YYYY-MM-DD')); }}>
              +{monthEvents.length - 2} 个事件
            </li>
          )}
        </ul>
      );
    }

    const dateStr = current.format('YYYY-MM-DD');
    const dayEvents = eventsByDate[dateStr] || [];
    if (dayEvents.length === 0) return null;

    return (
      <ul className="calendar-cell-list">
        {dayEvents.slice(0, 3).map((event) => (
          <li
            key={event.id}
            className="calendar-cell-item"
            onClick={(e) => { e.stopPropagation(); openDateDrawer(dateStr); }}
          >
            <Badge
              color={event.color}
              text={<span style={{ fontSize: 11 }}>{event.title.length > 7 ? event.title.substring(0, 7) + '...' : event.title}</span>}
            />
          </li>
        ))}
        {dayEvents.length > 3 && (
          <li
            className="calendar-cell-more"
            onClick={(e) => { e.stopPropagation(); openDateDrawer(dateStr); }}
          >
            +{dayEvents.length - 3} 更多
          </li>
        )}
      </ul>
    );
  }, [eventsByDate, eventsByMonth, openDateDrawer]);

  const onSelect = useCallback((date: Dayjs) => {
    openDateDrawer(date.format('YYYY-MM-DD'));
  }, [openDateDrawer]);

  const onPanelChange = useCallback((value: Dayjs, mode: 'month' | 'year') => {
    setCurrentDate(value);
    setViewType(mode);
  }, []);

  // ---- 统计卡片 ----
  const statsCards = stats && (
    <div className="calendar-stats-row">
      <div className="stat-badge calendar-stat-badge">
        <CalendarOutlined className="stat-badge__icon" />
        <span className="stat-badge__label">总计</span>
        <span className="stat-badge__value">{stats.totalEvents}</span>
      </div>
      <div className="stat-badge stat-badge--task calendar-stat-badge">
        <UnorderedListOutlined className="stat-badge__icon" />
        <span className="stat-badge__label">任务</span>
        <span className="stat-badge__value">{stats.taskCount}</span>
      </div>
      <div className="stat-badge stat-badge--milestone calendar-stat-badge">
        <FlagOutlined className="stat-badge__icon" />
        <span className="stat-badge__label">里程碑</span>
        <span className="stat-badge__value">{stats.milestoneCount}</span>
      </div>
      <div className="stat-badge stat-badge--sprint calendar-stat-badge">
        <RocketOutlined className="stat-badge__icon" />
        <span className="stat-badge__label">Sprint</span>
        <span className="stat-badge__value">{stats.sprintCount}</span>
      </div>
      {stats.overdueCount > 0 && (
        <div className="stat-badge stat-badge--overdue calendar-stat-badge calendar-stat-badge--pulse">
          <WarningOutlined className="stat-badge__icon" />
          <span className="stat-badge__label">逾期</span>
          <span className="stat-badge__value">{stats.overdueCount}</span>
        </div>
      )}
    </div>
  );

  // ==================== 主渲染 ====================

  return (
    <div className="calendar-page">
      {/* ---- 顶部标题栏 ---- */}
      <motion.div
        className="calendar-header"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="calendar-header-left">
          <CalendarOutlined className="calendar-header-icon" />
          <Title level={3} style={{ margin: 0 }}>
            项目日历
          </Title>
          <Text type="secondary" style={{ marginLeft: 16, fontSize: 13 }}>
            {viewType === 'month'
              ? currentDate.format('YYYY年MM月')
              : currentDate.format('YYYY年')}
          </Text>
        </div>
        <div className="calendar-header-right">
          <Space size={8}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => openCreateEventModal()}
            >
              新建事件
            </Button>
            <Tooltip title="刷新数据">
              <Button
                icon={<ReloadOutlined spin={isFetching} />}
                onClick={() => refetch()}
                size="middle"
              />
            </Tooltip>
            <Select
              placeholder="全部项目"
              style={{ width: 200 }}
              value={selectedProjectId}
              onChange={(val) => setSelectedProjectId(val)}
              options={[
                { label: '全部项目', value: undefined as any },
                ...projects.map((p) => ({ label: p.name, value: p.id })),
              ]}
              allowClear
            />
          </Space>
        </div>
      </motion.div>

      {/* ---- 统计面板 ---- */}
      {statsCards}

      {/* ---- 筛选工具栏 ---- */}
      <div className="calendar-toolbar">
        <Space size={12} wrap>
          <Tooltip title="快捷键: T">
            <Button size="small" icon={<HomeOutlined />} onClick={goToToday}>
              今天
            </Button>
          </Tooltip>

          <div className="calendar-toolbar-divider" />

          <Text type="secondary" style={{ fontSize: 12 }}>类型:</Text>
          {ALL_EVENT_TYPES.map((type) => {
            const active = enabledTypes.has(type);
            return (
              <motion.div
                key={type}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                style={{ display: 'inline-block' }}
              >
                <Button
                  size="small"
                  type={active ? 'primary' : 'default'}
                  ghost={!active}
                  onClick={() => toggleType(type)}
                  icon={EVENT_TYPE_ICONS[type]}
                  style={{
                    borderColor: active ? EVENT_TYPE_COLORS[type] : undefined,
                    color: active ? EVENT_TYPE_COLORS[type] : undefined,
                  }}
                >
                  {EVENT_TYPE_LABELS[type]}
                </Button>
              </motion.div>
            );
          })}

          <div className="calendar-toolbar-divider" />

          <Space size={6}>
            <Badge color="#0891b2" text={<span style={{ fontSize: 11 }}>任务</span>} />
            <Badge color="#fa8c16" text={<span style={{ fontSize: 11 }}>里程碑</span>} />
            <Badge color="#9333ea" text={<span style={{ fontSize: 11 }}>Sprint</span>} />
          </Space>
        </Space>
      </div>

      {/* ---- 日历主体 ---- */}
      <Card className="calendar-card" styles={{ body: { padding: 12 } }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={`${viewType}-${currentDate.format('YYYY-MM')}`}
            {...fadeScaleIn}
          >
            <Spin spinning={isLoading}>
              <Calendar
                cellRender={cellRender}
                onSelect={onSelect}
                onPanelChange={onPanelChange}
                headerRender={({ value, onChange, onTypeChange, type }) => (
                  <div className="calendar-nav">
                    <Space>
                      <Select
                        size="small"
                        value={type}
                        onChange={(t) => {
                          onTypeChange(t);
                          setViewType(t);
                        }}
                        options={[
                          { label: '月视图', value: 'month' as const },
                          { label: '年视图', value: 'year' as const },
                        ]}
                        style={{ width: 100 }}
                      />
                    </Space>

                    <Space size={4} className="calendar-nav-center">
                      <Button
                        size="small"
                        type="text"
                        icon={<LeftOutlined />}
                        onClick={() => onChange(value.subtract(1, type === 'month' ? 'month' : 'year'))}
                      />
                      <span className="calendar-nav-title">
                        {value.format(type === 'month' ? 'YYYY年MM月' : 'YYYY年')}
                      </span>
                      <Button
                        size="small"
                        type="text"
                        icon={<RightOutlined />}
                        onClick={() => onChange(value.add(1, type === 'month' ? 'month' : 'year'))}
                      />
                    </Space>

                    <Button
                      size="small"
                      type="dashed"
                      icon={<HomeOutlined />}
                      onClick={() => onChange(dayjs())}
                    >
                      今天
                    </Button>
                  </div>
                )}
              />
            </Spin>
          </motion.div>
        </AnimatePresence>
      </Card>

      {/* ---- 事件详情抽屉 ---- */}
      <Drawer
        title={
          <Space size={8}>
            <CalendarOutlined />
            <span>
              {selectedDate ? dayjs(selectedDate).format('YYYY年MM月DD日') : ''} 事件
            </span>
            <Tag color="blue">{selectedDateEvents.length} 个</Tag>
          </Space>
        }
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        placement="right"
        styles={{ body: { padding: '12px 8px' } }}
        className="calendar-drawer"
      >
        <AnimatePresence mode="wait">
          {selectedDateEvents.length === 0 ? (
            <motion.div key="empty" {...slideInRight}>
              <EmptyState
                preset="calendar"
                title="无计划事件"
                description={selectedDate
                  ? `${dayjs(selectedDate).format('MM月DD日')} 无计划事件`
                  : '当天无事件'}
                actionText="在此日添加事件"
                onAction={() => openCreateEventModal(selectedDate)}
              />
            </motion.div>
          ) : (
            <motion.div key="list" variants={staggerList} initial="initial" animate="animate">
              <div>
                {selectedDateEvents.map((event, index) => (
                  <motion.div key={event.id} variants={listItemAnim} custom={index}>
                    <div
                      onClick={() => handleNavigate(event)}
                      className="drawer-event-item"
                      style={{
                        cursor: 'pointer',
                        padding: '12px 0',
                        borderBottom: '1px solid #f0f0f0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                        <div style={{ flexShrink: 0 }}>
                          <div
                            className="drawer-event-dot"
                            style={{
                              backgroundColor: event.color,
                              boxShadow: `0 0 6px ${event.color}40`,
                            }}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ fontWeight: 500 }}>
                              <Space size={8} wrap>
                                <span className="drawer-event-title">{event.title}</span>
                                <Tag
                                  color={EVENT_TYPE_COLORS[event.type]}
                                  style={{ fontSize: 11, margin: 0 }}
                                >
                                  {EVENT_TYPE_LABELS[event.type]}
                                </Tag>
                                {event.status && (
                                  <Tag
                                    style={{ fontSize: 11, margin: 0 }}
                                    color={
                                      event.status === 'blocked' ? 'red'
                                        : event.status === 'done' || event.status === 'completed' ? 'green'
                                          : event.status === 'in_progress' || event.status === 'active' ? 'blue'
                                            : 'default'
                                    }
                                  >
                                    {STATUS_LABELS[event.status] || event.status}
                                  </Tag>
                                )}
                              </Space>
                            </div>
                            <Space size={4}>
                              <Tooltip title="编辑">
                                <Button
                                  type="text"
                                  size="small"
                                  icon={<EditOutlined style={{ fontSize: 12 }} />}
                                  onClick={(e) => { e.stopPropagation(); openEditEventModal(event); }}
                                />
                              </Tooltip>
                              <Popconfirm
                                title="确定删除此事件？"
                                onConfirm={() => handleDeleteEvent(event.id)}
                                okText="确定"
                                cancelText="取消"
                              >
                                <Tooltip title="删除">
                                  <Button
                                    type="text"
                                    size="small"
                                    danger
                                    icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </Tooltip>
                              </Popconfirm>
                            </Space>
                          </div>
                          <div className="drawer-event-desc" style={{ color: '#8c8c8c', fontSize: 12 }}>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {event.projectName}
                            </Text>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {formatDate(event.start)}
                              {event.end && event.end !== event.start ? ` ~ ${formatDate(event.end)}` : ''}
                            </Text>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Drawer>

      {/* ---- 事件创建/编辑 Modal ---- */}
      <Modal
        title={editingEvent ? '编辑事件' : '新建事件'}
        open={eventModalOpen}
        onCancel={() => { setEventModalOpen(false); setEditingEvent(null); eventForm.resetFields(); }}
        onOk={() => eventForm.submit()}
        confirmLoading={createEventMutation.isPending}
        okText={editingEvent ? '保存' : '创建'}
        cancelText="取消"
        width={520}
        destroyOnHidden
      >
        <Form form={eventForm} layout="vertical" onFinish={handleCreateEvent}>
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入标题' }]}>
            <Input placeholder="事件标题" />
          </Form.Item>
          <Space size={16} style={{ width: '100%' }}>
            <Form.Item name="start" label="开始时间" rules={[{ required: true, message: '请选择开始时间' }]}>
              <DatePicker showTime style={{ width: 220 }} />
            </Form.Item>
            <Form.Item name="end" label="结束时间">
              <DatePicker showTime style={{ width: 220 }} />
            </Form.Item>
          </Space>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} placeholder="事件描述（可选）" />
          </Form.Item>
          <Form.Item name="color" label="颜色" initialValue="#0891b2">
            <Select options={[
              { value: '#0891b2', label: '蓝色' },
              { value: '#22c55e', label: '绿色' },
              { value: '#d97706', label: '橙色' },
              { value: '#ef4444', label: '红色' },
              { value: '#9333ea', label: '紫色' },
            ]} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default CalendarPage;