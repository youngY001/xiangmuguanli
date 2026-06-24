import { useState, useMemo, useCallback, useRef, useEffect, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  Row,
  Col,
  Select,
  Typography,
  Tag,
  Spin,
  Space,
  Button,
  Input,
  InputNumber,
  DatePicker,
  Divider,
  Popconfirm,
  Tooltip,
  Statistic,
  Table,
} from 'antd';
import {
  PlusOutlined,
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  RocketOutlined,
  CopyOutlined,
  CheckCircleOutlined,
  DownloadOutlined,
  TeamOutlined,
  TrophyOutlined,
  BarChartOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { useExport } from '@/hooks/useExport';
import ExportConfigModal from '@/components/composite/ExportConfigModal';
import type { ExportField } from '@/components/composite/ExportConfigModal';
import EmptyState from '@/components/feedback/EmptyState';
import './DailyReportPage.css';

const { Text } = Typography;
const { TextArea } = Input;

interface ProjectItem {
  id: string;
  name: string;
}

interface TaskItem {
  id: string;
  title: string;
  status: string;
}

interface ReportItem {
  id: string;
  projectId: string;
  projectName?: string;
  taskId: string | null;
  taskTitle?: string;
  workType: string;
  workContent: string;
  workHours: number;
  sortOrder: number;
}

interface DailyReport {
  id: string;
  reportDate: string;
  title: string;
  summary: string;
  risks: string;
  notes: string;
  status: string;
  items: ReportItem[];
  createdAt: string;
  updatedAt: string;
}

const WORK_TYPE_CONFIG: Record<string, { color: string; label: string }> = {
  development: { color: '#0891b2', label: '开发' },
  testing: { color: '#52c41a', label: '测试' },
  design: { color: '#9333ea', label: '设计' },
  meeting: { color: '#fa8c16', label: '会议' },
  review: { color: '#13c2c2', label: '评审' },
  documentation: { color: '#eb2f96', label: '文档' },
  bugfix: { color: '#ff4d4f', label: '修复' },
  maintenance: { color: '#faad14', label: '运维' },
  other: { color: '#8c8c8c', label: '其他' },
};

const WORK_TYPE_OPTIONS = Object.entries(WORK_TYPE_CONFIG).map(([value, config]) => ({
  value,
  label: config.label,
}));

interface ItemEditorProps {
  projects: ProjectItem[];
  tasks: TaskItem[];
  tasksLoading: boolean;
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string | null) => void;
  workType: string;
  onChangeWorkType: (workType: string) => void;
  workContent: string;
  onChangeWorkContent: (content: string) => void;
  workHours: number;
  onChangeWorkHours: (hours: number) => void;
  onAdd: () => void;
  onCancel: () => void;
  isSubmitting: boolean;
  lastItem?: ReportItem;
}

const ItemEditor: FC<ItemEditorProps> = ({
  projects,
  tasks,
  tasksLoading,
  selectedProjectId,
  onSelectProject,
  selectedTaskId,
  onSelectTask,
  workType,
  onChangeWorkType,
  workContent,
  onChangeWorkContent,
  workHours,
  onChangeWorkHours,
  onAdd,
  onCancel,
  isSubmitting,
  lastItem,
}) => (
  <div className="daily-report-editor" role="region" aria-label="新增汇报条目表单">
    <div className="daily-report-editor-title">
      <PlusOutlined aria-hidden="true" />
      {lastItem ? '新增同任务汇报' : '新增汇报条目'}
    </div>
    <Row gutter={[16, 12]}>
      <Col xs={24} sm={8}>
        <label className="daily-report-editor-label" htmlFor="editor-project-select">
          项目（必填）
        </label>
        <Select
          id="editor-project-select"
          placeholder="选择项目"
          style={{ width: '100%' }}
          value={selectedProjectId || undefined}
          onChange={onSelectProject}
          options={projects.map((p) => ({ label: p.name, value: p.id }))}
          showSearch
          filterOption={(input, option) =>
            (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
          }
          aria-required="true"
        />
      </Col>
      <Col xs={24} sm={8}>
        <label className="daily-report-editor-label" htmlFor="editor-task-select">
          关联任务（可选）
        </label>
        <Select
          id="editor-task-select"
          placeholder="选择任务"
          style={{ width: '100%' }}
          value={selectedTaskId || undefined}
          onChange={onSelectTask}
          options={tasks.map((t) => ({ label: t.title, value: t.id }))}
          loading={tasksLoading}
          allowClear
          showSearch
          filterOption={(input, option) =>
            (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
          }
          disabled={!selectedProjectId}
        />
      </Col>
      <Col xs={24} sm={8}>
        <label className="daily-report-editor-label" htmlFor="editor-work-type-select">
          工作类型
        </label>
        <Select
          id="editor-work-type-select"
          placeholder="选择类型"
          style={{ width: '100%' }}
          value={workType}
          onChange={onChangeWorkType}
          options={WORK_TYPE_OPTIONS}
        />
      </Col>
      <Col xs={24}>
        <label className="daily-report-editor-label" htmlFor="editor-work-content">
          工作内容
        </label>
        <TextArea
          id="editor-work-content"
          placeholder="分点汇报：1、xxx；2、xxx"
          value={workContent}
          onChange={(e) => onChangeWorkContent(e.target.value)}
          autoSize={{ minRows: 3, maxRows: 6 }}
          maxLength={2000}
          showCount
        />
      </Col>
      <Col xs={24} sm={8}>
        <label className="daily-report-editor-label" htmlFor="editor-work-hours">
          工时（小时）
        </label>
        <InputNumber
          id="editor-work-hours"
          placeholder="工时"
          style={{ width: '100%' }}
          value={workHours}
          onChange={(v) => onChangeWorkHours(v || 0)}
          min={0}
          max={24}
          step={0.5}
          precision={1}
        />
      </Col>
    </Row>
    <div className="daily-report-editor-actions">
      <Button onClick={onCancel}>取消</Button>
      <Button
        type="primary"
        icon={<PlusOutlined />}
        onClick={onAdd}
        loading={isSubmitting}
        disabled={!selectedProjectId || !workContent.trim()}
        aria-label="添加汇报条目"
      >
        添加
      </Button>
    </div>
  </div>
);

interface ReportItemRowProps {
  item: ReportItem;
  index: number;
  onDelete: (itemId: string) => void;
  onUpdate: (itemId: string, data: { workContent: string; workType: string; workHours: number; projectId?: string; taskId?: string | null }) => void;
  isDeleting: boolean;
  isUpdating: boolean;
  projects: ProjectItem[];
}

const ReportItemRow: FC<ReportItemRowProps> = ({
  item,
  index,
  onDelete,
  onUpdate,
  isDeleting,
  isUpdating,
  projects,
}) => {
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(item.workContent);
  const [editType, setEditType] = useState(item.workType);
  const [editHours, setEditHours] = useState(item.workHours);
  const [editProjectId, setEditProjectId] = useState(item.projectId);
  const [editTaskId, setEditTaskId] = useState<string | null>(item.taskId);

  useEffect(() => {
    if (!editing) {
      setEditContent(item.workContent);
      setEditType(item.workType);
      setEditHours(item.workHours);
      setEditProjectId(item.projectId);
      setEditTaskId(item.taskId);
    }
  }, [item.workContent, item.workType, item.workHours, item.projectId, item.taskId, editing]);

  const { data: editTasks = [], isLoading: editTasksLoading } = useQuery({
    queryKey: ['daily-report-edit-tasks', editProjectId],
    queryFn: async () => {
      if (!editProjectId) return [];
      const res = await api.get<ApiResponse<TaskItem[]>>(
        `/api/projects/${editProjectId}/tasks`,
      );
      return res.data?.data || [];
    },
    enabled: !!editProjectId && editing,
    staleTime: 60000,
  });

  const workTypeConfig = WORK_TYPE_CONFIG[item.workType] || WORK_TYPE_CONFIG.other;
  const projectName = item.projectName || projects.find((p) => p.id === item.projectId)?.name || '未知项目';
  const lines = item.workContent.split(/[；;]/).filter((l) => l.trim());

  const handleSave = () => {
    onUpdate(item.id, { workContent: editContent, workType: editType, workHours: editHours, projectId: editProjectId, taskId: editTaskId });
    setEditing(false);
  };

  const handleCancel = () => {
    setEditContent(item.workContent);
    setEditType(item.workType);
    setEditHours(item.workHours);
    setEditProjectId(item.projectId);
    setEditTaskId(item.taskId);
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="report-item-row report-item-row--editing" role="listitem">
        <div className="report-item-number">{index + 1}</div>
        <div className="report-item-content">
          <Row gutter={[8, 8]}>
            <Col xs={24} sm={8}>
              <label className="daily-report-editor-label" htmlFor={`edit-project-${item.id}`}>
                项目
              </label>
              <Select
                id={`edit-project-${item.id}`}
                size="small"
                style={{ width: '100%' }}
                value={editProjectId}
                onChange={setEditProjectId}
                options={projects.map((p) => ({ label: p.name, value: p.id }))}
                showSearch
                filterOption={(input, option) =>
                  (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                }
              />
            </Col>
            <Col xs={24} sm={8}>
              <label className="daily-report-editor-label" htmlFor={`edit-task-${item.id}`}>
                关联任务
              </label>
              <Select
                id={`edit-task-${item.id}`}
                size="small"
                style={{ width: '100%' }}
                value={editTaskId || undefined}
                onChange={(v) => setEditTaskId(v || null)}
                options={editTasks.map((t) => ({ label: t.title, value: t.id }))}
                loading={editTasksLoading}
                allowClear
                placeholder="关联任务"
                showSearch
                filterOption={(input, option) =>
                  (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                }
                disabled={!editProjectId}
              />
            </Col>
            <Col xs={24} sm={8}>
              <label className="daily-report-editor-label" htmlFor={`edit-type-${item.id}`}>
                工作类型
              </label>
              <Select
                id={`edit-type-${item.id}`}
                size="small"
                style={{ width: '100%' }}
                value={editType}
                onChange={setEditType}
                options={WORK_TYPE_OPTIONS}
              />
            </Col>
            <Col xs={24}>
              <label className="daily-report-editor-label" htmlFor={`edit-content-${item.id}`}>
                工作内容
              </label>
              <Input.TextArea
                id={`edit-content-${item.id}`}
                size="small"
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                autoSize={{ minRows: 2, maxRows: 4 }}
                maxLength={2000}
                showCount
              />
            </Col>
            <Col xs={24} sm={8}>
              <label className="daily-report-editor-label" htmlFor={`edit-hours-${item.id}`}>
                工时
              </label>
              <Space.Compact>
                <span style={{ lineHeight: '32px', fontSize: 12, color: '#8c8c8c', paddingRight: 4 }}>工时</span>
                <InputNumber
                  id={`edit-hours-${item.id}`}
                  size="small"
                  style={{ width: 80 }}
                  value={editHours}
                  onChange={(v) => setEditHours(v || 0)}
                  min={0}
                  max={24}
                  step={0.5}
                  precision={1}
                />
                <span style={{ lineHeight: '32px', fontSize: 12, color: '#8c8c8c', paddingLeft: 4 }}>h</span>
              </Space.Compact>
            </Col>
          </Row>
          <div className="daily-report-editor-actions">
            <Button size="small" onClick={handleCancel}>取消</Button>
            <Button size="small" type="primary" onClick={handleSave} loading={isUpdating}
              disabled={!editContent.trim() || !editProjectId}
              aria-label={`保存条目 ${index + 1} 的编辑`}>
              保存
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="report-item-row" role="listitem">
      <div className="report-item-number" aria-label={`第 ${index + 1} 项`}>{index + 1}</div>
      <div className="report-item-content">
        <div className="report-item-meta">
          <Tag className="report-item-work-type" color={workTypeConfig.color}>
            {workTypeConfig.label}
          </Tag>
          {item.taskTitle && (
            <Tag className="report-item-task-tag" color="blue">
              {item.taskTitle}
            </Tag>
          )}
          <Tag className="report-item-project-tag" color="default">{projectName}</Tag>
        </div>
        <div className="report-item-text">
          {lines.length > 1 ? (
            lines.map((line, i) => (
              <div key={`line-${i}`}>{line.trim()}</div>
            ))
          ) : (
            item.workContent
          )}
        </div>
      </div>
      <div className="report-item-hours" aria-label={`工时 ${item.workHours} 小时`}>
        <ClockCircleOutlined aria-hidden="true" />
        <span>{item.workHours}h</span>
      </div>
      <div className="report-item-actions">
        <Tooltip title="编辑条目">
          <Button
            className="report-item-action-btn"
            type="text"
            size="small"
            icon={<EditOutlined />}
            onClick={() => setEditing(true)}
            aria-label={`编辑条目 ${index + 1}`}
          />
        </Tooltip>
        <Popconfirm
          title="确定删除此条目？"
          onConfirm={() => onDelete(item.id)}
          okText="删除"
          cancelText="取消"
        >
          <Tooltip title="删除条目">
            <Button
              className="report-item-action-btn report-item-action-btn--danger"
              type="text"
              danger
              size="small"
              icon={<DeleteOutlined />}
              loading={isDeleting}
              aria-label={`删除条目 ${index + 1}`}
            />
          </Tooltip>
        </Popconfirm>
      </div>
    </div>
  );
};

const DailyReportPage: FC = () => {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<dayjs.Dayjs>(dayjs());
  const [showEditor, setShowEditor] = useState(false);
  const [editorProjectId, setEditorProjectId] = useState<string>('');
  const [editorTaskId, setEditorTaskId] = useState<string | null>(null);
  const [editorWorkType, setEditorWorkType] = useState<string>('development');
  const [editorWorkContent, setEditorWorkContent] = useState<string>('');
  const [editorWorkHours, setEditorWorkHours] = useState<number>(1);
  const [showWeeklyStats, setShowWeeklyStats] = useState(false);

  const reportDate = selectedDate.format('YYYY-MM-DD');

  const [localRisks, setLocalRisks] = useState('');
  const [localNotes, setLocalNotes] = useState('');
  const [localTitle, setLocalTitle] = useState('');

  // 导出功能
  const { exportModalOpen, setExportModalOpen, triggerExport, handleExportConfirm, defaultFields } = useExport({
    filenamePrefix: '日报导出',
    columns: [
      { key: 'projectName', title: '项目名称', transform: (val) => String(val || '') },
      { key: 'taskTitle', title: '关联任务', transform: (val) => String(val || '-') },
      { key: 'workType', title: '工作类型', transform: (val) => WORK_TYPE_CONFIG[String(val)]?.label || String(val) },
      { key: 'workContent', title: '工作内容', transform: (val) => String(val || '') },
      { key: 'workHours', title: '工时(h)', transform: (val) => String(val ?? 0) },
    ],
    defaultFields: [
      { key: 'projectName', title: '项目名称', checked: true },
      { key: 'taskTitle', title: '关联任务', checked: true },
      { key: 'workType', title: '工作类型', checked: true },
      { key: 'workContent', title: '工作内容', checked: true },
      { key: 'workHours', title: '工时(h)', checked: true },
    ] as ExportField[],
  });

  // 获取本周日报统计
  const { data: weeklyStats } = useQuery({
    queryKey: ['daily-report-weekly-stats'],
    queryFn: async () => {
      const startOfWeek = dayjs().startOf('week').add(1, 'day').format('YYYY-MM-DD');
      const endOfWeek = dayjs().endOf('week').add(1, 'day').format('YYYY-MM-DD');
      const res = await api.get<ApiResponse<{
        submitterCount: number;
        submissionRate: number;
        streakRanking: Array<{ userId: string; username: string; streak: number }>;
      }>>('/api/daily-reports/weekly-stats', {
        params: { startDate: startOfWeek, endDate: endOfWeek },
      });
      return res.data?.data || { submitterCount: 0, submissionRate: 0, streakRanking: [] };
    },
    staleTime: 60000,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['daily-report-projects'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectItem[]>>('/api/projects');
      return res.data?.data || [];
    },
    staleTime: 300000,
  });

  const { data: tasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['daily-report-tasks', editorProjectId],
    queryFn: async () => {
      if (!editorProjectId) return [];
      const res = await api.get<ApiResponse<TaskItem[]>>(
        `/api/projects/${editorProjectId}/tasks`,
      );
      return res.data?.data || [];
    },
    enabled: !!editorProjectId,
    staleTime: 60000,
  });

  const { data: reportData, isLoading: reportLoading } = useQuery({
    queryKey: ['daily-report', reportDate],
    queryFn: async () => {
      const res = await api.get<ApiResponse<DailyReport>>(
        `/api/daily-reports/${reportDate}`,
      );
      return res.data?.data || null;
    },
  });

  const report: DailyReport | null = reportData;
  const updateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reportRef = useRef(report);
  reportRef.current = report;

  useEffect(() => {
    if (report) {
      setLocalRisks(report.risks || '');
      setLocalNotes(report.notes || '');
      setLocalTitle(report.title || '');
    }
  }, [report?.id, report?.risks, report?.notes, report?.title]);

  useEffect(() => {
    return () => {
      if (updateTimerRef.current) clearTimeout(updateTimerRef.current);
    };
  }, []);

  const createReportMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<ApiResponse<DailyReport>>('/api/daily-reports', {
        reportDate,
        title: `${selectedDate.format('YYYY年MM月DD日')} 日报`,
      });
      return res.data?.data;
    },
    onSuccess: () => {
      toast.success('日报创建成功');
      queryClient.invalidateQueries({ queryKey: ['daily-report', reportDate] });
    },
    onError: () => {
      toast.error('创建日报失败');
    },
  });

  const updateReportMutation = useMutation({
    mutationFn: async (data: { title?: string; summary?: string; status?: string; risks?: string; notes?: string }) => {
      if (!report) return;
      const res = await api.put<ApiResponse<DailyReport>>(
        `/api/daily-reports/${report.id}`,
        data,
      );
      return res.data?.data;
    },
    onSuccess: () => {
      toast.success('日报更新成功');
      queryClient.invalidateQueries({ queryKey: ['daily-report', reportDate] });
    },
    onError: () => {
      toast.error('更新日报失败');
    },
  });

  const debouncedUpdateReport = useCallback((data: { title?: string; summary?: string; status?: string; risks?: string; notes?: string }) => {
    if (updateTimerRef.current) clearTimeout(updateTimerRef.current);
    updateTimerRef.current = setTimeout(() => {
      const currentReport = reportRef.current;
      if (!currentReport) return;
      api.put<ApiResponse<DailyReport>>(
        `/api/daily-reports/${currentReport.id}`,
        data,
      ).catch(() => {
        toast.error('更新日报失败');
      });
    }, 500);
  }, []);

  const addItemMutation = useMutation({
    mutationFn: async (data: {
      projectId: string;
      taskId: string | null;
      workType: string;
      workContent: string;
      workHours: number;
    }) => {
      if (!report) return;
      const res = await api.post<ApiResponse<ReportItem>>(
        `/api/daily-reports/${report.id}/items`,
        data,
      );
      return res.data?.data;
    },
    onSuccess: () => {
      toast.success('条目添加成功');
      queryClient.invalidateQueries({ queryKey: ['daily-report', reportDate] });
      setShowEditor(false);
      resetEditor();
    },
    onError: () => {
      toast.error('添加条目失败');
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (itemId: string) => {
      if (!report) return;
      await api.delete(`/api/daily-reports/${report.id}/items/${itemId}`);
    },
    onSuccess: () => {
      toast.success('条目已删除');
      queryClient.invalidateQueries({ queryKey: ['daily-report', reportDate] });
    },
    onError: () => {
      toast.error('删除条目失败');
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: async ({ itemId, data }: { itemId: string; data: { workContent: string; workType: string; workHours: number; projectId?: string; taskId?: string | null } }) => {
      if (!report) return;
      const res = await api.put<ApiResponse<ReportItem>>(
        `/api/daily-reports/${report.id}/items/${itemId}`,
        data,
      );
      return res.data?.data;
    },
    onSuccess: () => {
      toast.success('条目更新成功');
      queryClient.invalidateQueries({ queryKey: ['daily-report', reportDate] });
    },
    onError: () => {
      toast.error('更新条目失败');
    },
  });

  const deleteReportMutation = useMutation({
    mutationFn: async () => {
      if (!report) return;
      await api.delete(`/api/daily-reports/${report.id}`);
    },
    onSuccess: () => {
      toast.success('日报已删除');
      queryClient.invalidateQueries({ queryKey: ['daily-report', reportDate] });
    },
    onError: () => {
      toast.error('删除日报失败');
    },
  });

  const resetEditor = useCallback(() => {
    setEditorProjectId('');
    setEditorTaskId(null);
    setEditorWorkType('development');
    setEditorWorkContent('');
    setEditorWorkHours(1);
  }, []);

  const handleAddItem = useCallback(() => {
    if (!editorProjectId || !editorWorkContent.trim()) return;
    addItemMutation.mutate({
      projectId: editorProjectId,
      taskId: editorTaskId,
      workType: editorWorkType,
      workContent: editorWorkContent.trim(),
      workHours: editorWorkHours,
    });
  }, [editorProjectId, editorTaskId, editorWorkType, editorWorkContent, editorWorkHours, addItemMutation]);

  const handleAddSimilarItem = useCallback((lastItem: ReportItem) => {
    setEditorProjectId(lastItem.projectId);
    setEditorTaskId(lastItem.taskId);
    setEditorWorkType(lastItem.workType);
    setEditorWorkContent('');
    setEditorWorkHours(lastItem.workHours);
    setShowEditor(true);
  }, []);

  const handleSubmit = useCallback(() => {
    if (!report) return;
    updateReportMutation.mutate({ status: 'submitted' });
  }, [report, updateReportMutation]);

  const handlePrevDay = useCallback(() => {
    setSelectedDate((prev) => prev.subtract(1, 'day'));
  }, []);

  const handleNextDay = useCallback(() => {
    setSelectedDate((prev) => prev.add(1, 'day'));
  }, []);

  const groupedItems = useMemo(() => {
    if (!report?.items) return [];
    const groups = new Map<string, ReportItem[]>();
    report.items.forEach((item) => {
      const projectId = item.projectId;
      if (!groups.has(projectId)) {
        groups.set(projectId, []);
      }
      groups.get(projectId)!.push(item);
    });
    return Array.from(groups.entries()).map(([projectId, items]) => ({
      projectId,
      projectName: items[0]?.projectName || projects.find((p) => p.id === projectId)?.name || '未知项目',
      items: items.sort((a, b) => a.sortOrder - b.sortOrder),
    }));
  }, [report?.items, projects]);

  const stats = useMemo(() => {
    if (!report?.items) return { totalHours: 0, totalItems: 0 };
    return {
      totalHours: report.items.reduce((sum, item) => sum + (item.workHours || 0), 0),
      totalItems: report.items.length,
    };
  }, [report?.items]);

  return (
    <div className="daily-report-page">
      <div className="daily-report-banner" role="banner" aria-label="日报工具栏">
        <div className="daily-report-banner-left">
          <div className="daily-report-banner-icon">
            <FileTextOutlined aria-hidden="true" />
          </div>
          <div>
            <h2 className="daily-report-banner-title">日报汇报</h2>
            <p className="daily-report-banner-desc">
              {selectedDate.format('YYYY年MM月DD日')}
            </p>
          </div>
        </div>
        <div className="daily-report-banner-right">
          <Space size={12} wrap>
            <Button
              className="daily-report-nav-btn"
              onClick={handlePrevDay}
              aria-label="前一天"
            >
              &lt;
            </Button>
            <DatePicker
              value={selectedDate}
              onChange={(d) => setSelectedDate(d || dayjs())}
              allowClear={false}
              format="YYYY-MM-DD"
              suffixIcon={<CalendarOutlined />}
              style={{ width: 140 }}
              aria-label="选择日期"
            />
            <Button
              className="daily-report-nav-btn"
              onClick={handleNextDay}
              aria-label="后一天"
            >
              &gt;
            </Button>
            {!report && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => createReportMutation.mutate()}
                loading={createReportMutation.isPending}
              >
                创建今日日报
              </Button>
            )}
            <Tooltip title="本周统计">
              <Button
                className="daily-report-nav-btn"
                icon={<BarChartOutlined />}
                onClick={() => setShowWeeklyStats(!showWeeklyStats)}
                type={showWeeklyStats ? 'primary' : 'default'}
              />
            </Tooltip>
            {report && (
              <Tooltip title="导出日报">
                <Button
                  className="daily-report-nav-btn"
                  icon={<DownloadOutlined />}
                  onClick={triggerExport}
                />
              </Tooltip>
            )}
          </Space>
        </div>
      </div>

      {reportLoading ? (
        <div className="daily-report-loading" role="status" aria-label="加载中">
          <Spin size="large" />
          <span className="daily-report-loading-text">加载日报数据...</span>
        </div>
      ) : !report ? (
        <div className="daily-report-empty">
          <Card>
            <EmptyState
              preset="default"
              title="当天暂无日报"
              description="点击&quot;创建今日日报&quot;开始编写"
              actionText="创建今日日报"
              onAction={() => createReportMutation.mutate()}
            />
          </Card>
        </div>
      ) : (
        <div className="daily-report-content">
          <div className="daily-report-title-input">
            <Input
              prefix={<EditOutlined style={{ color: '#8c8c8c' }} aria-hidden="true" />}
              value={localTitle}
              onChange={(e) => {
                setLocalTitle(e.target.value);
                debouncedUpdateReport({ title: e.target.value });
              }}
              variant="borderless"
              placeholder="输入日报标题"
              aria-label="日报标题"
            />
          </div>

          <div role="list" aria-label="汇报条目列表">
            {groupedItems.map((group) => (
              <div key={group.projectId} className="report-project-group" role="group" aria-label={`项目: ${group.projectName}`}>
                <Card
                  className="daily-report-table-card"
                  title={
                    <Space>
                      <span className="report-project-header-icon"><CalendarOutlined aria-hidden="true" /></span>
                      <span className="report-project-header-name">{group.projectName}</span>
                      <Tag className="report-project-header-count">{group.items.length} 条</Tag>
                    </Space>
                  }
                  size="small"
                >
                  {group.items.map((item, index) => (
                    <ReportItemRow
                      key={item.id}
                      item={item}
                      index={index}
                      onDelete={(itemId) => deleteItemMutation.mutate(itemId)}
                      onUpdate={(itemId, data) => updateItemMutation.mutate({ itemId, data })}
                      isDeleting={deleteItemMutation.isPending}
                      isUpdating={updateItemMutation.isPending}
                      projects={projects}
                    />
                  ))}
                  <div className="report-add-similar-btn">
                    <Button
                      type="dashed"
                      size="small"
                      icon={<CopyOutlined />}
                      onClick={() => handleAddSimilarItem(group.items[group.items.length - 1])}
                      aria-label={`在项目 ${group.projectName} 中新增同任务汇报`}
                    >
                      新增同任务汇报
                    </Button>
                  </div>
                </Card>
              </div>
            ))}
          </div>

          {!showEditor ? (
            <div className="daily-report-add-main-btn">
              <Button
                type="dashed"
                icon={<PlusOutlined />}
                onClick={() => setShowEditor(true)}
                aria-label="添加汇报条目"
              >
                添加汇报条目
              </Button>
            </div>
          ) : (
            <ItemEditor
              projects={projects}
              tasks={tasks}
              tasksLoading={tasksLoading}
              selectedProjectId={editorProjectId}
              onSelectProject={(projectId) => {
                setEditorProjectId(projectId);
                setEditorTaskId(null);
              }}
              selectedTaskId={editorTaskId}
              onSelectTask={setEditorTaskId}
              workType={editorWorkType}
              onChangeWorkType={setEditorWorkType}
              workContent={editorWorkContent}
              onChangeWorkContent={setEditorWorkContent}
              workHours={editorWorkHours}
              onChangeWorkHours={setEditorWorkHours}
              onAdd={handleAddItem}
              onCancel={() => {
                setShowEditor(false);
                resetEditor();
              }}
              isSubmitting={addItemMutation.isPending}
            />
          )}

          <div className="report-summary-section">
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <div className="report-risks-card">
                  <Card
                    className="daily-report-config-card"
                    size="small"
                    title={
                      <span>
                        <span className="report-section-icon report-section-icon--risk">!</span>
                        风险点
                      </span>
                    }
                  >
                    <TextArea
                      placeholder="记录当前项目/任务中遇到的风险、阻塞问题..."
                      value={localRisks}
                      onChange={(e) => {
                        setLocalRisks(e.target.value);
                        debouncedUpdateReport({ risks: e.target.value });
                      }}
                      autoSize={{ minRows: 3, maxRows: 6 }}
                      maxLength={2000}
                      showCount
                      aria-label="风险点记录"
                    />
                  </Card>
                </div>
              </Col>
              <Col xs={24} md={12}>
                <div className="report-notes-card">
                  <Card
                    className="daily-report-config-card"
                    size="small"
                    title={<span>备注</span>}
                  >
                    <TextArea
                      placeholder="其他需要备注的信息..."
                      value={localNotes}
                      onChange={(e) => {
                        setLocalNotes(e.target.value);
                        debouncedUpdateReport({ notes: e.target.value });
                      }}
                      autoSize={{ minRows: 3, maxRows: 6 }}
                      maxLength={2000}
                      showCount
                      aria-label="备注信息"
                    />
                  </Card>
                </div>
              </Col>
            </Row>
          </div>

          {/* 本周统计面板 */}
          {showWeeklyStats && (
            <Card
              className="daily-report-config-card"
              size="small"
              title={
                <Space>
                  <BarChartOutlined style={{ color: '#0891b2' }} />
                  <span>本周日报统计</span>
                </Space>
              }
              style={{ marginBottom: 16 }}
            >
              <Row gutter={[16, 16]}>
                <Col xs={24} sm={8}>
                  <Statistic
                    title="本周提交人数"
                    value={weeklyStats?.submitterCount ?? 0}
                    prefix={<TeamOutlined style={{ color: '#0891b2' }} />}
                    suffix="人"
                    valueStyle={{ color: '#0891b2' }}
                  />
                </Col>
                <Col xs={24} sm={8}>
                  <Statistic
                    title="本周日报提交率"
                    value={weeklyStats?.submissionRate ?? 0}
                    suffix="%"
                    prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                    valueStyle={{ color: '#52c41a' }}
                  />
                </Col>
                <Col xs={24} sm={8}>
                  <Statistic
                    title="连续提交最长"
                    value={weeklyStats?.streakRanking?.[0]?.streak ?? 0}
                    suffix="天"
                    prefix={<TrophyOutlined style={{ color: '#fa8c16' }} />}
                    valueStyle={{ color: '#fa8c16' }}
                  />
                </Col>
              </Row>
              {weeklyStats?.streakRanking && weeklyStats.streakRanking.length > 0 && (
                <>
                  <Divider style={{ marginTop: 16, marginRight: 0, marginBottom: 12, marginLeft: 0 }} />
                  <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
                    连续提交天数排行
                  </Text>
                  <Table
                    rowKey="userId"
                    dataSource={weeklyStats.streakRanking.slice(0, 10)}
                    size="small"
                    pagination={false}
                    columns={[
                      {
                        title: '排名',
                        width: 60,
                        render: (_, __, idx) => (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 24,
                            height: 24,
                            borderRadius: '50%',
                            background: idx < 3 ? ['#fa8c16', '#8c8c8c', '#d4a84b'][idx] : '#f0f0f0',
                            color: idx < 3 ? '#fff' : '#8c8c8c',
                            fontSize: 12,
                            fontWeight: 600,
                          }}>
                            {idx + 1}
                          </span>
                        ),
                      },
                      { title: '用户', dataIndex: 'username', key: 'username' },
                      {
                        title: '连续天数',
                        dataIndex: 'streak',
                        key: 'streak',
                        render: (v: number) => <Tag color="orange">{v} 天</Tag>,
                      },
                    ]}
                  />
                </>
              )}
            </Card>
          )}

          <div className="report-stats-bar" role="status" aria-label="日报统计">
            <div className="report-stats-item">
              <div className="report-stats-icon report-stats-icon--hours" aria-hidden="true">
                <ClockCircleOutlined />
              </div>
              <div>
                <div className="report-stats-value" aria-label={`总工时 ${stats.totalHours} 小时`}>
                  {stats.totalHours}
                </div>
                <div className="report-stats-label">总工时（小时）</div>
              </div>
            </div>
            <div className="report-stats-item">
              <div className="report-stats-icon report-stats-icon--items" aria-hidden="true">
                <FileTextOutlined />
              </div>
              <div>
                <div className="report-stats-value" aria-label={`总条目 ${stats.totalItems} 条`}>
                  {stats.totalItems}
                </div>
                <div className="report-stats-label">总条目数</div>
              </div>
            </div>
            <div className="report-stats-status">
              <Tag
                className="report-stats-status-tag"
                color={report.status === 'submitted' ? 'green' : 'orange'}
              >
                {report.status === 'submitted' ? '已提交' : '草稿'}
              </Tag>
            </div>
          </div>

          <div className="report-submit-section">
            <Popconfirm
              title="确定删除此日报？"
              onConfirm={() => deleteReportMutation.mutate()}
              okText="删除"
              cancelText="取消"
            >
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deleteReportMutation.isPending}
                aria-label="删除日报"
              >
                删除日报
              </Button>
            </Popconfirm>
            <Button
              className={report.status === 'submitted'
                ? 'report-submit-primary-btn report-submit-primary-btn--done'
                : 'report-submit-primary-btn'
              }
              type="primary"
              icon={report.status === 'submitted' ? <CheckCircleOutlined /> : <RocketOutlined />}
              onClick={handleSubmit}
              loading={updateReportMutation.isPending}
              aria-label={report.status === 'submitted' ? '日报已提交' : '提交日报'}
            >
              {report.status === 'submitted' ? '已提交' : '提交日报'}
            </Button>
          </div>
        </div>
      )}

      {/* 导出弹窗 */}
      <ExportConfigModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={(config) => handleExportConfirm(config)(
          (report?.items || []) as unknown as Record<string, unknown>[],
          [],
        )}
        totalCount={report?.items?.length || 0}
        selectedCount={0}
        defaultFields={defaultFields}
      />
    </div>
  );
};

export default DailyReportPage;
