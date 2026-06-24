import React, { useState, useMemo, useCallback, useEffect, useRef, type FC } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  Row,
  Col,
  Select,
  Typography,
  Table,
  Tag,
  Spin,
  Skeleton,
  Space,
  Progress,
  Button,
  Input,
  DatePicker,
  Divider,
  Avatar,
  Tooltip,
  Modal,
  TimePicker,
  Checkbox,
} from 'antd';
import { toast } from 'sonner';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined,
  PushpinOutlined,
  ExclamationCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  CalendarOutlined,
  TeamOutlined,
  DeleteOutlined,
  RocketOutlined,
  BulbOutlined,
  BellOutlined,
  MailOutlined,
  CopyOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import Confetti from '@/components/ui/Confetti';
import type { ConfettiRef } from '@/components/ui/Confetti';
import EmptyState from '@/components/feedback/EmptyState';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import './StandupPage.css';

const { Title, Text } = Typography;

// ============ 类型定义 ============

interface StandupTask {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'done' | 'blocked';
  priority: 'low' | 'medium' | 'high' | 'critical';
  progress: number;
  startDate: string | null;
  endDate: string | null;
  updatedAt: string;
  projectId: string;
  sprintId?: string | null;
  assignees?: Array<{ user: { id: string; username: string; avatar: string | null } }>;
}

interface ProjectItem {
  id: string;
  name: string;
  status?: string;
}

interface SprintItem {
  id: string;
  name: string;
  goal?: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  sortOrder: number;
  _count?: { tasks: number };
  tasks?: Array<{ status: string; progress: number }>;
}

interface StickyNote {
  id: string;
  content: string;
  createdAt: string;
}

interface MemberStandupItem {
  userId: string;
  username: string;
  avatar: string | null;
  doneTasks: StandupTask[];
  planTasks: StandupTask[];
  blockedTasks: StandupTask[];
}

// ============ 常量 ============

const TASK_STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  todo: { color: '#8c8c8c', label: '待办' },
  in_progress: { color: '#0891b2', label: '进行中' },
  done: { color: '#52c41a', label: '已完成' },
  blocked: { color: '#ff4d4f', label: '阻塞' },
};

const PRIORITY_CONFIG: Record<string, { color: string; label: string }> = {
  low: { color: '#8c8c8c', label: '低' },
  medium: { color: '#0891b2', label: '中' },
  high: { color: '#fa8c16', label: '高' },
  critical: { color: '#ff4d4f', label: '紧急' },
};

const NOTES_STORAGE_KEY = 'standup-notes';
const REMINDER_STORAGE_KEY = 'standup-reminder';

// ============ 站会模板 ============

const STANDUP_TEMPLATES = [
  {
    id: 'daily',
    name: '每日站会',
    description: '昨日完成 / 今日计划 / 阻塞项',
    sections: [
      { key: 'yesterday', label: '昨日完成', icon: <CheckCircleOutlined />, color: '#52c41a' },
      { key: 'today', label: '今日计划', icon: <PushpinOutlined />, color: '#0891b2' },
      { key: 'blocked', label: '阻塞项', icon: <ExclamationCircleOutlined />, color: '#ff4d4f' },
    ],
  },
  {
    id: 'weekly',
    name: '周报站会',
    description: '本周总结 / 下周计划 / 风险项',
    sections: [
      { key: 'weekSummary', label: '本周总结', icon: <CheckCircleOutlined />, color: '#52c41a' },
      { key: 'nextWeekPlan', label: '下周计划', icon: <PushpinOutlined />, color: '#0891b2' },
      { key: 'risks', label: '风险项', icon: <ExclamationCircleOutlined />, color: '#fa8c16' },
    ],
  },
  {
    id: 'sprint',
    name: '冲刺回顾',
    description: '冲刺回顾 / 改进建议',
    sections: [
      { key: 'sprintReview', label: '冲刺回顾', icon: <RocketOutlined />, color: '#9333ea' },
      { key: 'improvements', label: '改进建议', icon: <BulbOutlined />, color: '#fa8c16' },
    ],
  },
];

interface ReminderSettings {
  enabled: boolean;
  time: string;
  methods: string[];
}

function loadReminderSettings(): ReminderSettings {
  try {
    const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { enabled: false, time: '09:30', methods: ['notification'] };
  } catch {
    return { enabled: false, time: '09:30', methods: ['notification'] };
  }
}

function saveReminderSettings(settings: ReminderSettings): void {
  localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(settings));
}

// ============ 辅助函数 ============

function loadNotes(): StickyNote[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveNotesToStorage(notes: StickyNote[]): void {
  localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
}

function isYesterday(dateStr: string, referenceDate: dayjs.Dayjs): boolean {
  return dayjs(dateStr).isSame(referenceDate.subtract(1, 'day'), 'day');
}

function isToday(dateStr: string, referenceDate: dayjs.Dayjs): boolean {
  return dayjs(dateStr).isSame(referenceDate, 'day');
}

function isBeforeToday(dateStr: string, referenceDate: dayjs.Dayjs): boolean {
  return dayjs(dateStr).isBefore(referenceDate, 'day');
}

// ============ 子组件：便签区域 ============

const StandupNotes: FC<{
  notes: StickyNote[];
  onAdd: (content: string) => void;
  onDelete: (id: string) => void;
}> = ({ notes, onAdd, onDelete }) => {
  const [newNote, setNewNote] = useState('');

  const handleAdd = () => {
    if (!newNote.trim()) return;
    onAdd(newNote.trim());
    setNewNote('');
  };

  return (
    <div className="standup-notes">
      <Text strong className="standup-notes__title">站会备忘</Text>
      <div className="standup-notes__list">
        {notes.map((note, i) => (
          <div key={note.id} className="standup-notes__item">
            <Text className="standup-notes__text">{i + 1}. {note.content}</Text>
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => onDelete(note.id)}
              className="standup-notes__delete"
            />
          </div>
        ))}
        {notes.length === 0 && (
          <Text type="secondary" style={{ fontSize: 12, textAlign: 'center', display: 'block', padding: 12 }}>
            暂无备忘，添加一条吧
          </Text>
        )}
      </div>
      <Space.Compact className="standup-notes__input-row">
        <Input
          size="small"
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          onPressEnter={handleAdd}
          placeholder="输入备忘内容..."
          maxLength={200}
        />
        <Button size="small" type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
          添加
        </Button>
      </Space.Compact>
    </div>
  );
};

// ============ 子组件：任务小组件 ============

interface TaskWidgetProps {
  tasks: StandupTask[];
  title: string;
  icon: React.ReactNode;
  accentColor: string;
  emptyText: string;
}

const TaskWidget: FC<TaskWidgetProps> = ({ tasks, title, icon, accentColor, emptyText }) => {
  const columns: ColumnsType<StandupTask> = [
    {
      title: '任务',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (text: string, record: StandupTask) => (
        <Space size={4} style={{ maxWidth: '100%' }}>
          {record.status === 'blocked' && (
            <Tooltip title="此任务被阻塞" arrow={false}>
              <ExclamationCircleOutlined style={{ color: '#ff4d4f', fontSize: 12, flexShrink: 0 }} />
            </Tooltip>
          )}
          <Text ellipsis style={{ fontSize: 13 }}>{text}</Text>
          {(() => {
            const pc = PRIORITY_CONFIG[record.priority];
            if (!pc) return null;
            return <Tag color={pc.color} style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', margin: 0, flexShrink: 0 }}>{pc.label}</Tag>;
          })()}
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 60,
      render: (s: string) => {
        const cfg = TASK_STATUS_CONFIG[s] || { color: '#8c8c8c', label: s };
        return <Tag color={cfg.color} style={{ fontSize: 11, margin: 0 }}>{cfg.label}</Tag>;
      },
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 75,
      render: (v: number) => (
        <Progress
          percent={v ?? 0}
          size="small"
          style={{ minWidth: 40 }}
          strokeColor={v === 100 ? '#52c41a' : '#0891b2'}
          showInfo={false}
        />
      ),
    },
  ];

  return (
    <Card
      className="standup-widget-card"
      style={{ borderTopColor: accentColor }}
      title={
        <Space size={8}>
          <span style={{ color: accentColor, fontSize: 16 }}>{icon}</span>
          <span style={{ fontSize: 14 }}>{title}</span>
          <Tag style={{ marginLeft: 4 }}>{tasks.length}</Tag>
        </Space>
      }
      styles={{ body: { padding: tasks.length === 0 ? 24 : 8 } }}
    >
      {tasks.length === 0 ? (
        <EmptyState preset="task" title="暂无任务" description={emptyText} />
      ) : (
        <Table
          rowKey="id"
          dataSource={tasks}
          columns={columns}
          size="small"
          pagination={false}
          scroll={{ x: 'max-content' }}
          style={{ maxHeight: 420, overflow: 'auto' }}
          className="standup-table"
        />
      )}
    </Card>
  );
};

// ============ 子组件：成员站会视图 ============

const MemberStandupView: FC<{
  members: MemberStandupItem[];
  isLoading: boolean;
}> = ({ members, isLoading }) => {
  if (isLoading) {
    return (
      <Card title={<><TeamOutlined /> 成员站会状态</>} className="standup-member-card">
        <Skeleton active paragraph={{ rows: 6 }} />
      </Card>
    );
  }

  if (members.length === 0) {
    return (
      <Card title={<><TeamOutlined /> 成员站会状态</>} className="standup-member-card">
        <EmptyState preset="member" title="暂无成员" description="暂无成员任务数据" />
      </Card>
    );
  }

  return (
    <Card
      title={<Space><TeamOutlined style={{ color: '#0891b2' }} />成员站会状态</Space>}
      className="standup-member-card"
      styles={{ body: { padding: 0 } }}
    >
      <div className="standup-member-list">
        {members.map((m) => (
          <div key={m.userId} className="standup-member-row">
            <div className="standup-member-row__header">
              <Avatar size={28} style={{ backgroundColor: '#0891b2', fontSize: 12, flexShrink: 0 }}>
                {m.username.charAt(0).toUpperCase()}
              </Avatar>
              <Text strong style={{ fontSize: 14 }}>{m.username}</Text>
            </div>
            <div className="standup-member-row__items">
              <div className="standup-member-col" style={{ borderLeftColor: '#52c41a' }}>
                <Text type="secondary" style={{ fontSize: 11 }}>昨天完成</Text>
                {m.doneTasks.length > 0 ? (
                  m.doneTasks.map((t) => (
                    <div key={t.id} className="standup-member-task">
                      <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 11, flexShrink: 0 }} />
                      <Text ellipsis style={{ fontSize: 12 }}>{t.title}</Text>
                    </div>
                  ))
                ) : (
                  <Text type="secondary" style={{ fontSize: 11, paddingLeft: 16 }}>-</Text>
                )}
              </div>
              <div className="standup-member-col" style={{ borderLeftColor: '#0891b2' }}>
                <Text type="secondary" style={{ fontSize: 11 }}>今日计划</Text>
                {m.planTasks.length > 0 ? (
                  m.planTasks.map((t) => (
                    <div key={t.id} className="standup-member-task">
                      <PushpinOutlined style={{ color: '#0891b2', fontSize: 11, flexShrink: 0 }} />
                      <Text ellipsis style={{ fontSize: 12 }}>{t.title}</Text>
                    </div>
                  ))
                ) : (
                  <Text type="secondary" style={{ fontSize: 11, paddingLeft: 16 }}>-</Text>
                )}
              </div>
              <div className="standup-member-col" style={{ borderLeftColor: '#ff4d4f' }}>
                <Text type="secondary" style={{ fontSize: 11 }}>阻塞项</Text>
                {m.blockedTasks.length > 0 ? (
                  m.blockedTasks.map((t) => (
                    <div key={t.id} className="standup-member-task">
                      <ExclamationCircleOutlined style={{ color: '#ff4d4f', fontSize: 11, flexShrink: 0 }} />
                      <Text ellipsis style={{ fontSize: 12 }}>{t.title}</Text>
                    </div>
                  ))
                ) : (
                  <Text type="secondary" style={{ fontSize: 11, paddingLeft: 16 }}>-</Text>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
};

// ============ 子组件：统计面板 ============

const StatsPanel: FC<{
  yesterdayDone: number;
  todayPlanned: number;
  blockedTasks: number;
  allTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  totalProgress: number;
}> = ({ yesterdayDone, todayPlanned, blockedTasks, allTasks, doneTasks, inProgressTasks, totalProgress }) => {
  const doneRate = allTasks > 0 ? Math.round((doneTasks / allTasks) * 100) : 0;

  return (
    <Card title="今日统计" size="small" className="standup-stats-card">
      <Row gutter={[12, 16]}>
        <Col span={8}>
          <div className="standup-stats-item">
            <AnimatedCounter
              value={yesterdayDone}
              className="standup-stats-value"
              style={{ color: '#52c41a' }}
              duration={1.0}
              easing="easeOutExpo"
            />
            <Text type="secondary" className="standup-stats-label">昨日完成</Text>
          </div>
        </Col>
        <Col span={8}>
          <div className="standup-stats-item">
            <AnimatedCounter
              value={todayPlanned}
              className="standup-stats-value"
              style={{ color: '#0891b2' }}
              duration={1.0}
              easing="easeOutBack"
            />
            <Text type="secondary" className="standup-stats-label">今日计划</Text>
          </div>
        </Col>
        <Col span={8}>
          <div className="standup-stats-item">
            <AnimatedCounter
              value={blockedTasks}
              className="standup-stats-value"
              style={{ color: blockedTasks > 0 ? '#ff4d4f' : '#52c41a' }}
              duration={0.8}
              easing="easeOutExpo"
            />
            <Text type="secondary" className="standup-stats-label">阻塞项</Text>
          </div>
        </Col>
      </Row>
      <Divider style={{ marginTop: 12, marginRight: 0, marginBottom: 12, marginLeft: 0 }} />
      <div className="standup-stats-summary">
        <div className="standup-stats-summary-row">
          <Text type="secondary" style={{ fontSize: 12 }}>
            进行中任务 <Text strong style={{ color: '#0891b2' }}><AnimatedCounter value={inProgressTasks} duration={0.6} enabled={inProgressTasks > 0} /></Text> 个
          </Text>
          <Progress
            type="circle"
            percent={doneRate}
            size={48}
            strokeColor={{
              '0%': '#0891b2',
              '100%': '#52c41a',
            }}
            format={(p) => <span style={{ fontSize: 12 }}>{p}%</span>}
          />
        </div>
        <Progress
          percent={totalProgress}
          size="small"
          strokeColor={{ '0%': '#0891b2', '100%': '#69b1ff' }}
          format={() => `整体进度 ${totalProgress}%`}
          style={{ marginTop: 10 }}
        />
      </div>
    </Card>
  );
};

// ============ 主组件 ============

const StandupPage: FC = () => {
  const queryClient = useQueryClient();
  const confettiRef = useRef<ConfettiRef>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [selectedSprintId, setSelectedSprintId] = useState<string | undefined>();
  const [selectedDate, setSelectedDate] = useState<dayjs.Dayjs>(dayjs());
  const [notes, setNotes] = useState<StickyNote[]>(() => loadNotes());
  const [viewMode, setViewMode] = useState<'table' | 'member'>('table');
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(() => loadReminderSettings());
  const [reminderModalOpen, setReminderModalOpen] = useState(false);

  const _today = useMemo(() => selectedDate.format('YYYY-MM-DD'), [selectedDate]);
  const _yesterday = useMemo(() => selectedDate.subtract(1, 'day').format('YYYY-MM-DD'), [selectedDate]);

  // 持久化备注
  useEffect(() => {
    saveNotesToStorage(notes);
  }, [notes]);

  // 获取项目列表
  const { data: projects = [], isLoading: projectsLoading } = useQuery({
    queryKey: ['standup-projects'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectItem[]>>('/api/projects', { params: { pageSize: '100' } });
      return (res.data.data || []).filter((p) => (p as ProjectItem).status !== 'archived');
    },
    staleTime: 300000,
  });

  // 获取 Sprint 列表
  const { data: sprints = [], isLoading: sprintsLoading } = useQuery({
    queryKey: ['standup-sprints', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId || selectedProjectId === 'all') return [];
      const res = await api.get<ApiResponse<SprintItem[]>>(
        `/api/projects/${selectedProjectId}/sprints`,
      );
      return res.data.data || [];
    },
    enabled: !!selectedProjectId && selectedProjectId !== 'all',
  });

  // 获取项目任务
  const { data: allTasks = [], isLoading: tasksLoading, isFetching: tasksFetching, refetch: _refetch } = useQuery({
    queryKey: ['standup-tasks', selectedProjectId, selectedSprintId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const params: Record<string, string> = { pageSize: '500' };
      if (selectedSprintId) {
        params.sprintId = selectedSprintId;
      }

      // 如果选择了全部项目，查询用户所属的所有项目任务
      if (selectedProjectId === 'all') {
        const projectIds = projects.map((p) => p.id);
        if (projectIds.length === 0) return [];

        const allTasksPromises = projectIds.map((projectId) =>
          api.get<ApiResponse<StandupTask[]>>(
            `/api/projects/${projectId}/tasks`,
            { params },
          ).then((res) => res.data.data || []).catch(() => [])
        );

        const results = await Promise.all(allTasksPromises);
        return results.flat();
      }

      const res = await api.get<ApiResponse<StandupTask[]>>(
        `/api/projects/${selectedProjectId}/tasks`,
        { params },
      );
      return res.data.data || [];
    },
    enabled: !!selectedProjectId,
  });

  // 分类任务
  const { yesterdayDone, todayPlanned, blockedTasks, otherTasks: _otherTasks } = useMemo(() => {
    const yd: StandupTask[] = [];
    const tp: StandupTask[] = [];
    const bl: StandupTask[] = [];
    const ot: StandupTask[] = [];

    allTasks.forEach((task) => {
      if (task.status === 'blocked') {
        bl.push(task);
        return;
      }

      if (task.status === 'done') {
        const taskUpdatedAt = task.updatedAt || '';
        if (isYesterday(taskUpdatedAt, selectedDate) || isToday(taskUpdatedAt, selectedDate)) {
          yd.push(task);
        } else {
          ot.push(task);
        }
        return;
      }

      if (task.status === 'in_progress') {
        tp.push(task);
        return;
      }

      if (task.status === 'todo') {
        if (task.startDate && (isToday(task.startDate, selectedDate) || isBeforeToday(task.startDate, selectedDate))) {
          tp.push(task);
        } else {
          ot.push(task);
        }
        return;
      }
    });

    allTasks.forEach((task) => {
      if (task.status !== 'done' && task.status !== 'blocked' && task.endDate) {
        if (isBeforeToday(task.endDate, selectedDate) && !tp.find((t) => t.id === task.id)) {
          tp.unshift(task);
        }
      }
    });

    return { yesterdayDone: yd, todayPlanned: tp, blockedTasks: bl, otherTasks: ot };
  }, [allTasks, selectedDate]);

  // 按成员分组
  const memberStandups = useMemo((): MemberStandupItem[] => {
    const memberMap = new Map<string, MemberStandupItem>();

    allTasks.forEach((task) => {
      if (!task.assignees || task.assignees.length === 0) return;
      for (const assignee of task.assignees) {
        const user = assignee.user;
        if (!memberMap.has(user.id)) {
          memberMap.set(user.id, {
            userId: user.id,
            username: user.username,
            avatar: user.avatar,
            doneTasks: [],
            planTasks: [],
            blockedTasks: [],
          });
        }
        const member = memberMap.get(user.id)!;
        if (task.status === 'done' && (isYesterday(task.updatedAt, selectedDate) || isToday(task.updatedAt, selectedDate))) {
          member.doneTasks.push(task);
        } else if (task.status === 'in_progress' || task.status === 'todo') {
          const isPlanned = task.startDate && (isToday(task.startDate, selectedDate) || isBeforeToday(task.startDate, selectedDate));
          if (isPlanned || task.status === 'in_progress') {
            member.planTasks.push(task);
          }
        } else if (task.status === 'blocked') {
          member.blockedTasks.push(task);
        }
      }
    });

    return Array.from(memberMap.values()).sort((a, b) => a.username.localeCompare(b.username));
  }, [allTasks, selectedDate]);

  // 统计数据
  const stats = useMemo(() => {
    const doneTasks = allTasks.filter((t) => t.status === 'done').length;
    const inProgressTasks = allTasks.filter((t) => t.status === 'in_progress').length;
    const totalProgress = allTasks.length > 0
      ? Math.round(allTasks.reduce((sum, t) => sum + (t.progress || 0), 0) / allTasks.length)
      : 0;

    return {
      allTasks: allTasks.length,
      doneTasks,
      inProgressTasks,
      totalProgress,
    };
  }, [allTasks]);

  const handleAddNote = useCallback((content: string) => {
    setNotes((prev) => [
      { id: `note-${Date.now()}`, content, createdAt: new Date().toISOString() },
      ...prev,
    ]);
  }, []);

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const handleRefresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['standup-tasks'] });
    toast.success('数据已刷新');
  }, [queryClient]);

  const handleApplyTemplate = useCallback((templateId: string) => {
    const template = STANDUP_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;
    setSelectedTemplate(templateId);
    setTemplateModalOpen(false);
    toast.success(`已应用模板: ${template.name}`);
  }, []);

  const handleSaveReminder = useCallback((settings: ReminderSettings) => {
    setReminderSettings(settings);
    saveReminderSettings(settings);
    setReminderModalOpen(false);
    toast.success(settings.enabled ? `提醒已开启: ${settings.time}` : '提醒已关闭');
  }, []);

  const isLoading = projectsLoading || sprintsLoading || tasksLoading;

  // Confetti 庆祝：无阻塞任务且完成率 > 80% 时触发
  useEffect(() => {
    if (isLoading || !selectedProjectId || allTasks.length === 0) return;
    const doneRate = allTasks.filter((t) => t.status === 'done').length / allTasks.length;
    if (blockedTasks.length === 0 && doneRate >= 0.8) {
      const timer = setTimeout(() => confettiRef.current?.fire(), 800);
      return () => clearTimeout(timer);
    }
  }, [allTasks.length, blockedTasks.length, isLoading, selectedProjectId]);

  return (
    <div className="standup-page">
      {/* Confetti 庆祝 */}
      <Confetti ref={confettiRef} />

      {/* 模板选择弹窗 */}
      <Modal
        title={
          <Space>
            <CopyOutlined style={{ color: '#0891b2' }} />
            <span>选择站会模板</span>
          </Space>
        }
        open={templateModalOpen}
        onCancel={() => setTemplateModalOpen(false)}
        footer={null}
        width={520}
        destroyOnHidden
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
          {STANDUP_TEMPLATES.map((tpl) => (
            <Card
              key={tpl.id}
              hoverable
              size="small"
              style={{
                borderRadius: 12,
                border: selectedTemplate === tpl.id ? '2px solid #0891b2' : '1px solid #f0f0f0',
                background: selectedTemplate === tpl.id ? 'rgba(8, 145, 178, 0.04)' : undefined,
                cursor: 'pointer',
                transition: 'all 0.25s ease',
              }}
              onClick={() => handleApplyTemplate(tpl.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong style={{ fontSize: 15 }}>{tpl.name}</Text>
                  <br />
                  <Text type="secondary" style={{ fontSize: 12 }}>{tpl.description}</Text>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {tpl.sections.map((s) => (
                    <Tag key={s.key} color={s.color} style={{ margin: 0, fontSize: 11 }}>
                      {s.label}
                    </Tag>
                  ))}
                </div>
              </div>
            </Card>
          ))}
        </div>
      </Modal>

      {/* 提醒设置弹窗 */}
      <Modal
        title={
          <Space>
            <BellOutlined style={{ color: '#0891b2' }} />
            <span>站会提醒设置</span>
          </Space>
        }
        open={reminderModalOpen}
        onCancel={() => setReminderModalOpen(false)}
        onOk={() => handleSaveReminder(reminderSettings)}
        okText="保存设置"
        cancelText="取消"
        destroyOnHidden
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Checkbox
              checked={reminderSettings.enabled}
              onChange={(e) => setReminderSettings((prev) => ({ ...prev, enabled: e.target.checked }))}
            >
              开启定时提醒
            </Checkbox>
          </div>
          {reminderSettings.enabled && (
            <>
              <div>
                <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>提醒时间</Text>
                <TimePicker
                  value={reminderSettings.time ? dayjs(reminderSettings.time, 'HH:mm') : null}
                  onChange={(time) => {
                    const timeStr = time ? time.format('HH:mm') : '09:30';
                    setReminderSettings((prev) => ({ ...prev, time: timeStr }));
                  }}
                  format="HH:mm"
                  minuteStep={15}
                  style={{ width: '100%' }}
                  placeholder="选择提醒时间"
                />
              </div>
              <div>
                <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>提醒方式</Text>
                <Checkbox.Group
                  value={reminderSettings.methods}
                  onChange={(values) => setReminderSettings((prev) => ({ ...prev, methods: values as string[] }))}
                  options={[
                    { label: <Space><BellOutlined /> 站内通知</Space>, value: 'notification' },
                    { label: <Space><MailOutlined /> 邮件通知</Space>, value: 'email' },
                  ]}
                />
              </div>
            </>
          )}
        </div>
      </Modal>
      {/* 头部工具栏 */}
      <div className="standup-header">
        <div className="standup-header__left">
          <Title level={3} className="standup-title">
            <RocketOutlined style={{ marginRight: 8, color: '#0891b2' }} />
            每日站会看板
          </Title>
        </div>
        <div className="standup-header__right">
          <Space size={12} wrap>
            <DatePicker
              value={selectedDate}
              onChange={(d) => setSelectedDate(d || dayjs())}
              allowClear={false}
              format="YYYY-MM-DD"
              suffixIcon={<CalendarOutlined />}
              size="middle"
              style={{ width: 140 }}
            />
            <Select
              placeholder="选择项目"
              style={{ width: 180 }}
              value={selectedProjectId}
              onChange={(v) => {
                setSelectedProjectId(v || 'all');
                setSelectedSprintId(undefined);
              }}
              options={[
                { label: '全部项目', value: 'all' },
                ...projects.map((p) => ({ label: p.name, value: p.id })),
              ]}
              showSearch
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              size="middle"
            />
            {selectedProjectId && sprints.length > 0 && (
              <Select
                placeholder="选择Sprint"
                style={{ width: 160 }}
                value={selectedSprintId}
                onChange={setSelectedSprintId}
                options={sprints.map((s) => ({
                  label: s.name,
                  value: s.id,
                }))}
                allowClear
                size="middle"
              />
            )}
            <Select
              value={viewMode}
              onChange={setViewMode}
              style={{ width: 110 }}
              size="middle"
              options={[
                { value: 'table', label: '表格视图' },
                { value: 'member', label: '成员视图' },
              ]}
            />
            <Tooltip title="刷新数据">
              <Button
                icon={<ReloadOutlined spin={tasksFetching} />}
                onClick={handleRefresh}
                size="middle"
              />
            </Tooltip>
            <Tooltip title="使用模板">
              <Button
                icon={<CopyOutlined />}
                onClick={() => setTemplateModalOpen(true)}
                size="middle"
              />
            </Tooltip>
            <Tooltip title={reminderSettings.enabled ? `提醒: ${reminderSettings.time}` : '提醒设置'}>
              <Button
                icon={<BellOutlined />}
                onClick={() => setReminderModalOpen(true)}
                size="middle"
                type={reminderSettings.enabled ? 'primary' : 'default'}
              />
            </Tooltip>
          </Space>
        </div>
      </div>

      {/* 日期 & Sprint 信息 */}
      {selectedProjectId && (
        <div className="standup-info-bar">
          <Text type="secondary">
            {selectedDate.format('YYYY年MM月DD日 dddd')}
          </Text>
          {selectedSprintId && sprints.length > 0 && (() => {
            const sprint = sprints.find((s) => s.id === selectedSprintId);
            if (!sprint) return null;
            const taskProgress = sprint.tasks && sprint._count ? {
              total: sprint._count.tasks,
              done: sprint.tasks.filter((t) => t.status === 'done').length,
              avg: sprint._count.tasks > 0
                ? Math.round(sprint.tasks.reduce((sum, t) => sum + (t.progress || 0), 0) / sprint._count.tasks)
                : 0,
            } : null;
            return (
              <Space size={12} wrap>
                <Tag color="blue">{sprint.name}</Tag>
                {sprint.goal && <Text>{sprint.goal}</Text>}
                {sprint.startDate && sprint.endDate && (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {dayjs(sprint.startDate).format('MM/DD')} - {dayjs(sprint.endDate).format('MM/DD')}
                  </Text>
                )}
                {taskProgress && (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    任务 {taskProgress.done}/{taskProgress.total} · 进度 {taskProgress.avg}%
                  </Text>
                )}
              </Space>
            );
          })()}
        </div>
      )}

      {/* 内容区 */}
      {!selectedProjectId ? (
        <Card className="standup-empty-card">
          <EmptyState
            preset="default"
            title="请选择项目"
            description="选择一个项目以查看站会看板，站会看板帮助团队快速同步昨天完成、今日计划及阻塞项"
          />
        </Card>
      ) : isLoading ? (
        <div className="standup-loading">
          <Spin size="large" />
          <Text type="secondary" style={{ marginTop: 16, display: 'block' }}>
            加载站会数据...
          </Text>
          <Skeleton active paragraph={{ rows: 4 }} style={{ marginTop: 24 }} />
        </div>
      ) : (
        <>
          {viewMode === 'table' ? (
            <>
              {/* 三个任务面板 */}
              <Row gutter={[16, 16]} className="standup-widgets">
                <Col xs={24} md={12} lg={8}>
                  <TaskWidget
                    title="昨天完成"
                    icon={<CheckCircleOutlined />}
                    accentColor="#52c41a"
                    tasks={yesterdayDone}
                    emptyText="昨天没有完成任务"
                  />
                </Col>
                <Col xs={24} md={12} lg={8}>
                  <TaskWidget
                    title="今日计划"
                    icon={<PushpinOutlined />}
                    accentColor="#0891b2"
                    tasks={todayPlanned}
                    emptyText="暂无计划任务"
                  />
                </Col>
                <Col xs={24} md={24} lg={8}>
                  <TaskWidget
                    title="阻塞项"
                    icon={<ExclamationCircleOutlined />}
                    accentColor="#ff4d4f"
                    tasks={blockedTasks}
                    emptyText="无阻塞任务"
                  />
                </Col>
              </Row>
            </>
          ) : (
            <MemberStandupView members={memberStandups} isLoading={tasksLoading} />
          )}

          {/* 统计 + 备忘 */}
          <Row gutter={[16, 16]} className="standup-bottom-row">
            <Col xs={24} md={8}>
              <StatsPanel
                yesterdayDone={yesterdayDone.length}
                todayPlanned={todayPlanned.length}
                blockedTasks={blockedTasks.length}
                allTasks={stats.allTasks}
                doneTasks={stats.doneTasks}
                inProgressTasks={stats.inProgressTasks}
                totalProgress={stats.totalProgress}
              />
            </Col>
            <Col xs={24} md={16}>
              <StandupNotes
                notes={notes}
                onAdd={handleAddNote}
                onDelete={handleDeleteNote}
              />
            </Col>
          </Row>
        </>
      )}
    </div>
  );
};

export default StandupPage;