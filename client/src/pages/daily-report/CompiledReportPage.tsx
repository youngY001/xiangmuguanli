import { useState, useCallback, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  Tabs,
  Select,
  Typography,
  Tag,
  Space,
  Button,
  Input,
  DatePicker,
  Popconfirm,
  Empty,
  Spin,
  Table,
  Modal,
} from 'antd';
import {
  CalendarOutlined,
  DeleteOutlined,
  EyeOutlined,
  CopyOutlined,
  RocketOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  BookOutlined,
  ProjectOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import sanitizeHtml from '@/utils/sanitize';

const { Text } = Typography;
const { TextArea } = Input;
const { RangePicker } = DatePicker;

interface ProjectItem {
  id: string;
  name: string;
}

interface ReportVersion {
  id: string;
  versionNumber: number;
  content: string;
  sourceType: string;
  createdAt: string;
}

interface CompiledReport {
  id: string;
  type: string;
  title: string;
  status: string;
  content: string;
  createdAt: string;
  versions?: ReportVersion[];
  currentVersion?: ReportVersion;
}

const typeColors: Record<string, string> = {
  weekly: 'blue',
  monthly: 'purple',
  project: 'cyan',
};

const typeLabels: Record<string, string> = {
  weekly: '周报',
  monthly: '月报',
  project: '项目汇报',
};

const statusColors: Record<string, string> = {
  draft: 'default',
  processed: 'purple',
  published: 'green',
  archived: 'orange',
};

const statusLabels: Record<string, string> = {
  draft: '草稿',
  processed: '已处理',
  published: '已发布',
  archived: '已归档',
};

const WeeklyMonthlyTab: FC<{ type: 'weekly' | 'monthly' }> = ({ type }) => {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<dayjs.Dayjs>(dayjs());
  const [generatedReport, setGeneratedReport] = useState<CompiledReport | null>(null);
  const [aiContent, setAiContent] = useState<string>('');
  const [editingTitle, setEditingTitle] = useState<string>('');

  const compileMutation = useMutation({
    mutationFn: async () => {
      const dateStr = selectedDate.format('YYYY-MM-DD');
      const endpoint = type === 'weekly'
        ? '/api/daily-reports/compile/weekly'
        : '/api/daily-reports/compile/monthly';
      const res = await api.post<ApiResponse<CompiledReport>>(endpoint, { date: dateStr });
      return res.data?.data;
    },
    onSuccess: (data) => {
      if (data) {
        const reportWithVersions: CompiledReport = {
          ...data,
          versions: data.versions || (data.currentVersion ? [data.currentVersion] : []),
        };
        setGeneratedReport(reportWithVersions);
        setEditingTitle(data.title || '');
      }
      queryClient.invalidateQueries({ queryKey: ['compiled-reports'] });
      toast.success(type === 'weekly' ? '周报生成成功' : '月报生成成功');
    },
    onError: () => {
      toast.error('生成失败');
    },
  });

  const updateTitleMutation = useMutation({
    mutationFn: async () => {
      if (!generatedReport) return;
      const res = await api.put<ApiResponse<CompiledReport>>(
        `/api/compiled-reports/${generatedReport.id}`,
        { title: editingTitle },
      );
      return res.data?.data;
    },
    onSuccess: (data) => {
      if (data && generatedReport) {
        setGeneratedReport({ ...generatedReport, title: data.title });
      }
      queryClient.invalidateQueries({ queryKey: ['compiled-reports'] });
      toast.success('标题已保存');
    },
    onError: () => {
      toast.error('保存标题失败');
    },
  });

  const saveVersionMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!generatedReport) return;
      const res = await api.post<ApiResponse<ReportVersion>>(
        `/api/compiled-reports/${generatedReport.id}/versions`,
        { content, sourceType: 'ai_processed' },
      );
      return res.data?.data;
    },
    onSuccess: (data) => {
      toast.success('AI处理版本保存成功');
      setAiContent('');
      if (data && generatedReport) {
        setGeneratedReport({
          ...generatedReport,
          status: 'processed',
          versions: [...(generatedReport.versions || []), data],
        });
      }
      queryClient.invalidateQueries({ queryKey: ['compiled-reports'] });
    },
    onError: () => {
      toast.error('保存失败');
    },
  });

  const handleCopy = useCallback(async () => {
    if (!generatedReport?.content) return;
    try {
      await navigator.clipboard.writeText(generatedReport.content);
      toast.success('已复制到剪贴板');
    } catch {
      toast.error('复制失败');
    }
  }, [generatedReport?.content]);

  const handleSaveAiVersion = useCallback(() => {
    if (!aiContent.trim()) {
      toast.error('请输入AI处理结果');
      return;
    }
    saveVersionMutation.mutate(aiContent);
  }, [aiContent, saveVersionMutation]);

  return (
    <div>
      <Card className="compiled-report-config-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Space>
            <CalendarOutlined style={{ color: '#0891b2' }} aria-hidden="true" />
            <Text strong>
              {type === 'weekly' ? '选择周' : '选择月'}
            </Text>
            <DatePicker
              value={selectedDate}
              onChange={(d) => setSelectedDate(d || dayjs())}
              picker={type === 'weekly' ? 'week' : 'month'}
              format={type === 'weekly' ? 'YYYY 第 ww 周' : 'YYYY年MM月'}
              style={{ width: 180 }}
              aria-label={type === 'weekly' ? '选择周' : '选择月'}
            />
          </Space>
          <Button
            className="compiled-report-generate-btn"
            type="primary"
            icon={<RocketOutlined />}
            onClick={() => compileMutation.mutate()}
            loading={compileMutation.isPending}
            aria-label={`一键生成${type === 'weekly' ? '周报' : '月报'}`}
          >
            一键生成
          </Button>
        </div>
      </Card>

      {compileMutation.isPending && (
        <div className="daily-report-loading" role="status" aria-label="生成中">
          <Spin size="large" />
          <span className="daily-report-loading-text">
            正在生成{type === 'weekly' ? '周报' : '月报'}...
          </span>
        </div>
      )}

      {!compileMutation.isPending && !generatedReport && (
        <Card className="compiled-report-config-card">
          <Empty
            description={
              <Text type="secondary">
                选择日期后点击&quot;一键生成&quot;按钮
              </Text>
            }
          />
        </Card>
      )}

      {!compileMutation.isPending && generatedReport && (
        <>
          <Card
            className="compiled-report-table-card"
            title={
              <Input
                value={editingTitle}
                onChange={(e) => setEditingTitle(e.target.value)}
                onBlur={() => {
                  if (editingTitle.trim() && editingTitle !== generatedReport?.title) {
                    updateTitleMutation.mutate();
                  }
                }}
                onPressEnter={() => {
                  if (editingTitle.trim() && editingTitle !== generatedReport?.title) {
                    updateTitleMutation.mutate();
                  }
                }}
                variant="borderless"
                style={{ fontSize: 18, fontWeight: 600 }}
                placeholder="输入标题"
                aria-label="报告标题"
              />
            }
            extra={
              <Button icon={<CopyOutlined />} onClick={handleCopy} aria-label="复制报告内容">
                一键复制
              </Button>
            }
            style={{ marginBottom: 16 }}
          >
            <div
              className="compiled-report-content"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderMarkdown(generatedReport.content)) }}
            />
          </Card>

          <Card
            className="compiled-report-config-card"
            title={
              <Space>
                <BookOutlined style={{ color: '#9333ea' }} aria-hidden="true" />
                <span>AI处理</span>
              </Space>
            }
          >
            <TextArea
              placeholder="粘贴AI处理结果..."
              value={aiContent}
              onChange={(e) => setAiContent(e.target.value)}
              autoSize={{ minRows: 4, maxRows: 10 }}
              style={{ marginBottom: 12 }}
              aria-label="AI处理结果输入"
            />
            <div style={{ textAlign: 'right' }}>
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                onClick={handleSaveAiVersion}
                loading={saveVersionMutation.isPending}
                disabled={!aiContent.trim()}
                aria-label="保存AI处理版本"
              >
                保存AI处理版本
              </Button>
            </div>
          </Card>

          {generatedReport.versions && generatedReport.versions.length > 0 && (
            <Card
              className="compiled-report-table-card"
              title={
                <Space>
                  <ClockCircleOutlined style={{ color: '#fa8c16' }} aria-hidden="true" />
                  <span>版本历史</span>
                </Space>
              }
            >
              <div className="version-list">
                {generatedReport.versions.map((version) => (
                  <div key={version.id} className="version-item">
                    <div className="version-item-info">
                      <div className="version-item-number">
                        v{version.versionNumber}
                      </div>
                      <div className="version-item-meta">
                        <span className="version-item-type">
                          {version.sourceType === 'ai_processed' ? 'AI处理' : version.sourceType === 'compiled' ? '编译' : '手动'}
                        </span>
                        <span className="version-item-time">
                          {dayjs(version.createdAt).format('YYYY-MM-DD HH:mm')}
                        </span>
                      </div>
                    </div>
                    <Tag className="version-item-tag" color={version.sourceType === 'ai_processed' ? 'purple' : version.sourceType === 'compiled' ? 'blue' : 'default'}>
                      {version.sourceType === 'ai_processed' ? 'AI版本' : version.sourceType === 'compiled' ? '编译版本' : '原始版本'}
                    </Tag>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
};

const ProjectReportTab: FC<{ projects: ProjectItem[] }> = ({ projects }) => {
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [generatedReport, setGeneratedReport] = useState<CompiledReport | null>(null);
  const [aiContent, setAiContent] = useState<string>('');
  const [editingTitle, setEditingTitle] = useState<string>('');

  const compileMutation = useMutation({
    mutationFn: async () => {
      if (!selectedProjectId || !dateRange) return;
      const [start, end] = dateRange;
      const res = await api.post<ApiResponse<CompiledReport>>(
        '/api/daily-reports/compile/project',
        {
          projectId: selectedProjectId,
          startDate: start.format('YYYY-MM-DD'),
          endDate: end.format('YYYY-MM-DD'),
        },
      );
      return res.data?.data;
    },
    onSuccess: (data) => {
      if (data) {
        const reportWithVersions: CompiledReport = {
          ...data,
          versions: data.versions || (data.currentVersion ? [data.currentVersion] : []),
        };
        setGeneratedReport(reportWithVersions);
        setEditingTitle(data.title || '');
      }
      queryClient.invalidateQueries({ queryKey: ['compiled-reports'] });
      toast.success('项目汇报生成成功');
    },
    onError: () => {
      toast.error('生成失败');
    },
  });

  const updateTitleMutation = useMutation({
    mutationFn: async () => {
      if (!generatedReport) return;
      const res = await api.put<ApiResponse<CompiledReport>>(
        `/api/compiled-reports/${generatedReport.id}`,
        { title: editingTitle },
      );
      return res.data?.data;
    },
    onSuccess: (data) => {
      if (data && generatedReport) {
        setGeneratedReport({ ...generatedReport, title: data.title });
      }
      queryClient.invalidateQueries({ queryKey: ['compiled-reports'] });
      toast.success('标题已保存');
    },
    onError: () => {
      toast.error('保存标题失败');
    },
  });

  const saveVersionMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!generatedReport) return;
      const res = await api.post<ApiResponse<ReportVersion>>(
        `/api/compiled-reports/${generatedReport.id}/versions`,
        { content, sourceType: 'ai_processed' },
      );
      return res.data?.data;
    },
    onSuccess: (data) => {
      toast.success('AI处理版本保存成功');
      setAiContent('');
      if (data && generatedReport) {
        setGeneratedReport({
          ...generatedReport,
          status: 'processed',
          versions: [...(generatedReport.versions || []), data],
        });
      }
      queryClient.invalidateQueries({ queryKey: ['compiled-reports'] });
    },
    onError: () => {
      toast.error('保存失败');
    },
  });

  const handleCopy = useCallback(async () => {
    if (!generatedReport?.content) return;
    try {
      await navigator.clipboard.writeText(generatedReport.content);
      toast.success('已复制到剪贴板');
    } catch {
      toast.error('复制失败');
    }
  }, [generatedReport?.content]);

  const handleSaveAiVersion = useCallback(() => {
    if (!aiContent.trim()) {
      toast.error('请输入AI处理结果');
      return;
    }
    saveVersionMutation.mutate(aiContent);
  }, [aiContent, saveVersionMutation]);

  return (
    <div>
      <Card className="compiled-report-config-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Space wrap>
            <ProjectOutlined style={{ color: '#0891b2' }} aria-hidden="true" />
            <Text strong>选择项目</Text>
            <Select
              placeholder="选择项目"
              style={{ width: 200 }}
              value={selectedProjectId || undefined}
              onChange={setSelectedProjectId}
              options={projects.map((p) => ({ label: p.name, value: p.id }))}
              showSearch
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              aria-label="选择项目"
            />
            <Text strong>日期范围</Text>
            <RangePicker
              value={dateRange}
              onChange={(dates) => setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null)}
              format="YYYY-MM-DD"
              aria-label="选择日期范围"
            />
          </Space>
          <Button
            className="compiled-report-generate-btn"
            type="primary"
            icon={<RocketOutlined />}
            onClick={() => compileMutation.mutate()}
            loading={compileMutation.isPending}
            disabled={!selectedProjectId || !dateRange}
            aria-label="一键生成项目汇报"
          >
            一键生成
          </Button>
        </div>
      </Card>

      {compileMutation.isPending && (
        <div className="daily-report-loading" role="status" aria-label="生成中">
          <Spin size="large" />
          <span className="daily-report-loading-text">
            正在生成项目汇报...
          </span>
        </div>
      )}

      {!compileMutation.isPending && !generatedReport && (
        <Card className="compiled-report-config-card">
          <Empty
            description={
              <Text type="secondary">
                选择项目和日期范围后点击&quot;一键生成&quot;按钮
              </Text>
            }
          />
        </Card>
      )}

      {!compileMutation.isPending && generatedReport && (
        <>
          <Card
            className="compiled-report-table-card"
            title={
              <Input
                value={editingTitle}
                onChange={(e) => setEditingTitle(e.target.value)}
                onBlur={() => {
                  if (editingTitle.trim() && editingTitle !== generatedReport?.title) {
                    updateTitleMutation.mutate();
                  }
                }}
                onPressEnter={() => {
                  if (editingTitle.trim() && editingTitle !== generatedReport?.title) {
                    updateTitleMutation.mutate();
                  }
                }}
                variant="borderless"
                style={{ fontSize: 18, fontWeight: 600 }}
                placeholder="输入标题"
                aria-label="报告标题"
              />
            }
            extra={
              <Button icon={<CopyOutlined />} onClick={handleCopy} aria-label="复制报告内容">
                一键复制
              </Button>
            }
            style={{ marginBottom: 16 }}
          >
            <div
              className="compiled-report-content"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderMarkdown(generatedReport.content)) }}
            />
          </Card>

          <Card
            className="compiled-report-config-card"
            title={
              <Space>
                <BookOutlined style={{ color: '#9333ea' }} aria-hidden="true" />
                <span>AI处理</span>
              </Space>
            }
          >
            <TextArea
              placeholder="粘贴AI处理结果..."
              value={aiContent}
              onChange={(e) => setAiContent(e.target.value)}
              autoSize={{ minRows: 4, maxRows: 10 }}
              style={{ marginBottom: 12 }}
              aria-label="AI处理结果输入"
            />
            <div style={{ textAlign: 'right' }}>
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                onClick={handleSaveAiVersion}
                loading={saveVersionMutation.isPending}
                disabled={!aiContent.trim()}
                aria-label="保存AI处理版本"
              >
                保存AI处理版本
              </Button>
            </div>
          </Card>

          {generatedReport.versions && generatedReport.versions.length > 0 && (
            <Card
              className="compiled-report-table-card"
              title={
                <Space>
                  <ClockCircleOutlined style={{ color: '#fa8c16' }} aria-hidden="true" />
                  <span>版本历史</span>
                </Space>
              }
            >
              <div className="version-list">
                {generatedReport.versions.map((version) => (
                  <div key={version.id} className="version-item">
                    <div className="version-item-info">
                      <div className="version-item-number">
                        v{version.versionNumber}
                      </div>
                      <div className="version-item-meta">
                        <span className="version-item-type">
                          {version.sourceType === 'ai_processed' ? 'AI处理' : version.sourceType === 'compiled' ? '编译' : '手动'}
                        </span>
                        <span className="version-item-time">
                          {dayjs(version.createdAt).format('YYYY-MM-DD HH:mm')}
                        </span>
                      </div>
                    </div>
                    <Tag className="version-item-tag" color={version.sourceType === 'ai_processed' ? 'purple' : version.sourceType === 'compiled' ? 'blue' : 'default'}>
                      {version.sourceType === 'ai_processed' ? 'AI版本' : version.sourceType === 'compiled' ? '编译版本' : '原始版本'}
                    </Tag>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderMarkdown(content: string): string {
  if (!content) return '';
  const lines = content.split('\n');
  const htmlParts: string[] = [];
  let inList = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];

    if (raw.match(/^### (.+)/)) {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      const text = raw.replace(/^### /, '');
      htmlParts.push(`<h3>${escapeHtml(text)}</h3>`);
    } else if (raw.match(/^## (.+)/)) {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      const text = raw.replace(/^## /, '');
      htmlParts.push(`<h2>${escapeHtml(text)}</h2>`);
    } else if (raw.match(/^# (.+)/)) {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      const text = raw.replace(/^# /, '');
      htmlParts.push(`<h1>${escapeHtml(text)}</h1>`);
    } else if (raw.match(/^- (.+)/)) {
      const text = raw.replace(/^- /, '');
      const formatted = escapeHtml(text)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>');
      if (!inList) { htmlParts.push('<ul>'); inList = true; }
      htmlParts.push(`<li>${formatted}</li>`);
    } else if (raw.trim() === '') {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      if (i > 0 && i < lines.length - 1 && lines[i - 1].trim() !== '' && lines[i + 1]?.trim() !== '') {
        htmlParts.push('</p><p>');
      }
    } else {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      const formatted = escapeHtml(raw)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>');
      htmlParts.push(formatted);
    }
  }

  if (inList) { htmlParts.push('</ul>'); }

  let html = htmlParts.join('\n');
  if (!html.startsWith('<')) {
    html = '<p>' + html + '</p>';
  }
  return html;
}

const CompiledReportPage: FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<string>('weekly');
  const [viewModalVisible, setViewModalVisible] = useState<boolean>(false);
  const [selectedReport, setSelectedReport] = useState<CompiledReport | null>(null);

  const viewReportQuery = useQuery({
    queryKey: ['compiled-report-detail', selectedReport?.id],
    queryFn: async () => {
      if (!selectedReport) return null;
      const res = await api.get<ApiResponse<CompiledReport>>(
        `/api/compiled-reports/${selectedReport.id}`,
      );
      const data = res.data?.data;
      if (data?.versions?.length > 0) {
        data.content = data.versions[0].content;
      }
      return data;
    },
    enabled: !!selectedReport?.id && viewModalVisible,
  });

  const handleViewReport = (record: CompiledReport) => {
    setSelectedReport(record);
    setViewModalVisible(true);
  };

  const { data: projects = [] } = useQuery({
    queryKey: ['compiled-report-projects'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectItem[]>>('/api/projects');
      return res.data?.data || [];
    },
    staleTime: 300000,
  });

  const { data: reportsData, isLoading: reportsLoading } = useQuery({
    queryKey: ['compiled-reports', activeTab],
    queryFn: async () => {
      const res = await api.get<ApiResponse<CompiledReport[]>>(
        `/api/compiled-reports?type=${activeTab}`,
      );
      return res.data?.data || [];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/compiled-reports/${id}`);
    },
    onSuccess: () => {
      toast.success('报告已删除');
      queryClient.invalidateQueries({ queryKey: ['compiled-reports'] });
    },
    onError: () => {
      toast.error('删除失败');
    },
  });

  const publishMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.put<ApiResponse<CompiledReport>>(
        `/api/compiled-reports/${id}/publish`,
      );
      return res.data?.data;
    },
    onSuccess: () => {
      toast.success('发布成功');
      queryClient.invalidateQueries({ queryKey: ['compiled-reports'] });
    },
    onError: () => {
      toast.error('发布失败');
    },
  });

  const reports: CompiledReport[] = reportsData || [];

  const columns = [
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 100,
      render: (t: string) => (
        <Tag color={typeColors[t] || 'default'}>
          {typeLabels[t] || t}
        </Tag>
      ),
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      render: (title: string) => (
        <Space>
          <FileTextOutlined style={{ color: '#9333ea' }} />
          <span style={{ fontWeight: 500 }}>{title}</span>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (s: string) => (
        <Tag
          color={statusColors[s] || 'default'}
          icon={s === 'published' ? <CheckCircleOutlined /> : undefined}
        >
          {statusLabels[s] || s}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (d: string) => (
        <Space>
          <ClockCircleOutlined style={{ color: '#8c8c8c' }} />
          {dayjs(d).format('YYYY-MM-DD HH:mm')}
        </Space>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 180,
      render: (_: unknown, record: CompiledReport) => (
        <Space>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => handleViewReport(record)}
          >
            查看
          </Button>
          {record.status === 'draft' && (
            <Button
              size="small"
              type="primary"
              icon={<CheckCircleOutlined />}
              onClick={() => publishMutation.mutate(record.id)}
              loading={publishMutation.isPending}
            >
              发布
            </Button>
          )}
          <Popconfirm
            title="确定删除此报告？"
            onConfirm={() => deleteMutation.mutate(record.id)}
            okText="删除"
            cancelText="取消"
          >
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const tabItems = [
    {
      key: 'weekly',
      label: (
        <Space>
          <CalendarOutlined />
          周报
        </Space>
      ),
      children: <WeeklyMonthlyTab type="weekly" />,
    },
    {
      key: 'monthly',
      label: (
        <Space>
          <CalendarOutlined />
          月报
        </Space>
      ),
      children: <WeeklyMonthlyTab type="monthly" />,
    },
    {
      key: 'project',
      label: (
        <Space>
          <ProjectOutlined />
          项目汇报
        </Space>
      ),
      children: <ProjectReportTab projects={projects} />,
    },
  ];

  return (
    <div style={{ padding: '0 4px' }}>
      <div className="compiled-report-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="compiled-report-banner-icon">
            <BookOutlined aria-hidden="true" />
          </div>
          <div>
            <h2 className="compiled-report-banner-title">编译报告</h2>
            <p className="compiled-report-banner-desc">
              生成周报、月报和项目汇报
            </p>
          </div>
        </div>
      </div>

      <Card className="compiled-report-tabs-card">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={tabItems}
          size="large"
        />
      </Card>

      <Card
        className="compiled-report-table-card"
        title={
          <Space>
            <FileTextOutlined style={{ color: '#0891b2' }} aria-hidden="true" />
            <span>已生成的报告</span>
          </Space>
        }
      >
        <Table
          columns={columns}
          dataSource={reports}
          rowKey="id"
          loading={reportsLoading}
          locale={{ emptyText: '暂无已生成的报告' }}
          pagination={{
            pageSize: 10,
            showSizeChanger: false,
            showTotal: (t) => `共 ${t} 条`,
          }}
        />
      </Card>

      <Modal
        title={selectedReport?.title || '查看报告'}
        open={viewModalVisible}
        onCancel={() => { setViewModalVisible(false); setSelectedReport(null); }}
        footer={null}
        width={800}
        className="compiled-report-modal"
        styles={{ body: { maxHeight: '70vh', overflowY: 'auto' } }}
      >
        {viewReportQuery.isLoading ? (
          <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
        ) : viewReportQuery.data?.content ? (
          <div className="compiled-report-content" style={{ padding: '0 16px' }}>
            {viewReportQuery.data.versions?.length > 1 && (
              <div style={{ marginBottom: 16 }}>
                <Text type="secondary">
                  共 {viewReportQuery.data.versions.length} 个版本，当前显示最新版本 (v{viewReportQuery.data.versions[0]?.versionNumber})
                </Text>
              </div>
            )}
            <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderMarkdown(viewReportQuery.data.content)) }} />
          </div>
        ) : (
          <Empty description="暂无报告内容" />
        )}
      </Modal>
    </div>
  );
};

export default CompiledReportPage;
