import React, { useState, useCallback, useEffect, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Select,
  Table,
  Button,
  Upload,
  Modal,
  Typography,
  Space,
  Tag,
  Tooltip,
  Card,
  Input,
  DatePicker,
  Form,
  Dropdown,
  Timeline,
  Badge,
  App,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { UploadFile } from 'antd/es/upload';
import {
  UploadOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EyeOutlined,
  FilePdfOutlined,
  FileExcelOutlined,
  FileImageOutlined,
  FileTextOutlined,
  FileWordOutlined,
  FilePptOutlined,
  FileZipOutlined,
  FileOutlined,
  PaperClipOutlined,
  CloseOutlined,
  SearchOutlined,
  HistoryOutlined,
  CloudUploadOutlined,
  LockOutlined,
  GlobalOutlined,
  TeamOutlined,
  EditOutlined,
} from '@ant-design/icons';
import FilePreview from '@/components/composite/FilePreview';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import EmptyState from '@/components/feedback/EmptyState';
import { PageSkeleton } from '@/components/feedback/SkeletonLoader';

const { Title, Text } = Typography;
const { Dragger } = Upload;
const { RangePicker } = DatePicker;

interface FileRecord {
  id: string;
  projectId: string;
  taskId: string | null;
  userId: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  sizeFormatted: string;
  objectKey: string;
  category: string;
  description: string | null;
  accessLevel: string;
  version: number;
  parentFileId: string | null;
  tags: string[];
  versionCount: number;
  createdAt: string;
  updatedAt: string;
  user: { id: string; username: string; avatar: string | null };
  task?: { id: string; title: string } | null;
}

interface Project {
  id: string;
  name: string;
}

interface CategoryOption {
  value: string;
  label: string;
  icon: string;
  color: string;
}

const CATEGORY_CONFIG: Record<string, { label: string; color: string }> = {
  contract: { label: '合同文件', color: '#0891b2' },
  signature: { label: '签字文件', color: '#dc2626' },
  technical: { label: '技术文档', color: '#9333ea' },
  report: { label: '报告文件', color: '#16a34a' },
  meeting: { label: '会议纪要', color: '#d97706' },
  finance: { label: '财务文件', color: '#0891b2' },
  other: { label: '其他文件', color: '#78716c' },
};

const ACCESS_LEVEL_CONFIG: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  public: { label: '公开', icon: <GlobalOutlined />, color: '#16a34a' },
  project: { label: '项目成员', icon: <TeamOutlined />, color: '#0891b2' },
  private: { label: '仅自己', icon: <LockOutlined />, color: '#dc2626' },
};

function getFileIcon(mimeType: string): React.ReactNode {
  if (mimeType.includes('pdf')) return <FilePdfOutlined style={{ color: '#dc2626', fontSize: 24 }} />;
  if (mimeType.includes('excel') || mimeType.includes('spreadsheet'))
    return <FileExcelOutlined style={{ color: '#16a34a', fontSize: 24 }} />;
  if (mimeType.includes('image')) return <FileImageOutlined style={{ color: '#9333ea', fontSize: 24 }} />;
  if (mimeType.includes('word') || mimeType.includes('document'))
    return <FileWordOutlined style={{ color: '#0891b2', fontSize: 24 }} />;
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint'))
    return <FilePptOutlined style={{ color: '#d97706', fontSize: 24 }} />;
  if (mimeType.includes('zip') || mimeType.includes('rar') || mimeType.includes('tar'))
    return <FileZipOutlined style={{ color: '#9333ea', fontSize: 24 }} />;
  if (mimeType.includes('text'))
    return <FileTextOutlined style={{ color: '#78716c', fontSize: 24 }} />;
  return <FileOutlined style={{ color: '#78716c', fontSize: 24 }} />;
}

const FileListPage: FC = () => {
  const { modal } = App.useApp();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(undefined);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [previewFile, setPreviewFile] = useState<{ id: string; originalName: string; mimeType: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // 搜索防抖：300ms 延迟，避免每次按键都触发 API 请求
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const [filterCategory, setFilterCategory] = useState<string | undefined>(undefined);
  const [filterAccessLevel, setFilterAccessLevel] = useState<string | undefined>(undefined);
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);

  const [uploadCategory, setUploadCategory] = useState<string>('other');
  const [uploadAccessLevel, setUploadAccessLevel] = useState<string>('project');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadTags, setUploadTags] = useState<string[]>([]);

  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionFileId, setVersionFileId] = useState<string | null>(null);
  const [versionUploading, setVersionUploading] = useState(false);
  const [versionFileList, setVersionFileList] = useState<UploadFile[]>([]);

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyFileId, setHistoryFileId] = useState<string | null>(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<FileRecord | null>(null);
  const [editForm] = Form.useForm();

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data.data;
    },
  });

  const { data: _categories = [] } = useQuery({
    queryKey: ['file-categories'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<CategoryOption[]>>('/api/files/categories');
      return res.data.data;
    },
  });

  const buildQueryParams = useCallback(() => {
    const params: Record<string, string> = {};
    if (debouncedSearch) params.search = debouncedSearch;
    if (filterCategory) params.category = filterCategory;
    if (filterAccessLevel) params.accessLevel = filterAccessLevel;
    if (dateRange && dateRange[0]) params.startDate = dateRange[0].startOf('day').toISOString();
    if (dateRange && dateRange[1]) params.endDate = dateRange[1].endOf('day').toISOString();
    return params;
  }, [debouncedSearch, filterCategory, filterAccessLevel, dateRange]);

  const { data: filesData, isLoading } = useQuery({
    queryKey: ['files', selectedProjectId, debouncedSearch, filterCategory, filterAccessLevel, dateRange],
    queryFn: async () => {
      if (!selectedProjectId) return { data: [], pagination: { total: 0, page: 1, pageSize: 20, totalPages: 0 } };
      const params = buildQueryParams();
      const res = await api.get(`/api/projects/${selectedProjectId}/files`, { params });
      return res.data;
    },
    enabled: !!selectedProjectId,
  });

  const files = filesData?.data || [];

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/files/${id}`);
    },
    onSuccess: () => {
      toast.success('文件已删除');
      queryClient.invalidateQueries({ queryKey: ['files'] });
    },
    onError: () => {
      toast.error('文件删除失败');
    },
  });

  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await api.delete<ApiResponse<{ deletedCount: number }>>('/api/files/batch-delete', { data: { ids } });
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('批量删除成功');
      queryClient.invalidateQueries({ queryKey: ['files'] });
      setSelectedRowKeys([]);
    },
    onError: () => toast.error('批量删除失败'),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const res = await api.put(`/api/files/${id}`, data);
      return res.data;
    },
    onSuccess: () => {
      toast.success('文件信息已更新');
      queryClient.invalidateQueries({ queryKey: ['files'] });
      setEditModalOpen(false);
      setEditingFile(null);
    },
    onError: () => toast.error('更新失败'),
  });

  const { data: versionHistory = [] } = useQuery({
    queryKey: ['file-versions', historyFileId],
    queryFn: async () => {
      if (!historyFileId) return [];
      const res = await api.get(`/api/files/${historyFileId}/versions`);
      return res.data.data || [];
    },
    enabled: !!historyFileId && historyModalOpen,
  });

  const handleBatchDownload = useCallback(async () => {
    if (selectedRowKeys.length === 0) return;
    for (const key of selectedRowKeys) {
      const file = files.find((f: FileRecord) => f.id === key);
      if (file) {
        try {
          const res = await api.get<ApiResponse<{ url: string }>>(`/api/files/${file.id}/url`);
          const url = res.data.data.url;
          const blobRes = await api.get(url, { responseType: 'blob' });
          const blob = blobRes.data as Blob;
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = file.originalName;
          a.click();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
        } catch {
          toast.error(`获取 ${file.originalName} 下载链接失败`);
        }
      }
    }
  }, [selectedRowKeys, files]);

  const handleBatchDelete = useCallback(() => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: '确认批量删除',
      content: `确认删除选中的 ${selectedRowKeys.length} 个文件？此操作不可撤销。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => batchDeleteMutation.mutate(selectedRowKeys as string[]),
    });
  }, [selectedRowKeys, batchDeleteMutation]);

  const handleDownload = async (id: string, originalName: string) => {
    try {
      const res = await api.get<ApiResponse<{ url: string }>>(`/api/files/${id}/url`);
      const url = res.data.data.url;
      const blobRes = await api.get(url, { responseType: 'blob' });
      const blob = blobRes.data as Blob;
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = originalName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
    } catch {
      toast.error('获取下载链接失败');
    }
  };

  const handleUpload = async () => {
    if (!selectedProjectId || fileList.length === 0) return;

    const formData = new FormData();
    for (const file of fileList) {
      if (file.originFileObj) {
        formData.append('files', file.originFileObj);
      }
    }
    formData.append('category', uploadCategory);
    formData.append('accessLevel', uploadAccessLevel);
    if (uploadDescription) formData.append('description', uploadDescription);
    if (uploadTags.length > 0) formData.append('tags', uploadTags.join(','));

    try {
      setUploading(true);
      await api.post(`/api/projects/${selectedProjectId}/files`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('文件上传成功');
      setUploadModalOpen(false);
      setFileList([]);
      setUploadCategory('other');
      setUploadAccessLevel('project');
      setUploadDescription('');
      setUploadTags([]);
      queryClient.invalidateQueries({ queryKey: ['files'] });
    } catch {
      toast.error('文件上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadNewVersion = async () => {
    if (!versionFileId || versionFileList.length === 0) return;

    const formData = new FormData();
    if (versionFileList[0].originFileObj) {
      formData.append('files', versionFileList[0].originFileObj);
    }

    try {
      setVersionUploading(true);
      await api.post(`/api/files/${versionFileId}/versions`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('新版本上传成功');
      setVersionModalOpen(false);
      setVersionFileId(null);
      setVersionFileList([]);
      queryClient.invalidateQueries({ queryKey: ['files'] });
      if (historyModalOpen && historyFileId) {
        queryClient.invalidateQueries({ queryKey: ['file-versions', historyFileId] });
      }
    } catch {
      toast.error('新版本上传失败');
    } finally {
      setVersionUploading(false);
    }
  };

  const handleEditFile = (record: FileRecord) => {
    setEditingFile(record);
    editForm.setFieldsValue({
      category: record.category,
      description: record.description || '',
      accessLevel: record.accessLevel,
      tags: record.tags,
    });
    setEditModalOpen(true);
  };

  const handleEditSubmit = async () => {
    if (!editingFile) return;
    const values = await editForm.validateFields();
    updateMutation.mutate({ id: editingFile.id, data: values });
  };

  const columns: ColumnsType<FileRecord> = [
    {
      title: '文件名',
      dataIndex: 'originalName',
      key: 'name',
      render: (_: string, record: FileRecord) => (
        <Space>
          <div style={{
            width: 36,
            height: 36,
            borderRadius: 8,
            background: 'rgba(8, 145, 178, 0.06)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            {getFileIcon(record.mimeType)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div>
              <a onClick={() => handleDownload(record.id, record.originalName)} style={{ fontWeight: 500 }}>
                {record.originalName}
              </a>
              {record.versionCount > 1 && (
                <Tag color="blue" style={{ marginLeft: 6, fontSize: 11 }}>
                  v{record.version}
                </Tag>
              )}
            </div>
            {record.description && (
              <div style={{ color: '#a8a29e', fontSize: 12, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>
                {record.description}
              </div>
            )}
            {record.tags.length > 0 && (
              <div style={{ marginTop: 2 }}>
                {record.tags.slice(0, 3).map(tag => (
                  <Tag key={tag} style={{ fontSize: 11, padding: '0 4px', margin: '0 2px' }}>{tag}</Tag>
                ))}
                {record.tags.length > 3 && <Tag style={{ fontSize: 11 }}>+{record.tags.length - 3}</Tag>}
              </div>
            )}
          </div>
        </Space>
      ),
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      width: 110,
      render: (val: string) => {
        const cfg = CATEGORY_CONFIG[val] || CATEGORY_CONFIG.other;
        return <Tag color={cfg.color}>{cfg.label}</Tag>;
      },
    },
    {
      title: '权限',
      dataIndex: 'accessLevel',
      key: 'accessLevel',
      width: 100,
      render: (val: string) => {
        const cfg = ACCESS_LEVEL_CONFIG[val] || ACCESS_LEVEL_CONFIG.project;
        return (
          <Space size={4}>
            {cfg.icon}
            <span style={{ fontSize: 12, color: cfg.color }}>{cfg.label}</span>
          </Space>
        );
      },
    },
    {
      title: '大小',
      dataIndex: 'sizeFormatted',
      key: 'size',
      width: 90,
      sorter: (a, b) => a.size - b.size,
    },
    {
      title: '上传者',
      key: 'uploader',
      width: 100,
      render: (_: unknown, record: FileRecord) => record.user?.username || '-',
    },
    {
      title: '关联任务',
      key: 'task',
      width: 130,
      render: (_: unknown, record: FileRecord) =>
        record.task ? (
          <a onClick={() => navigate(`/scheduling?projectId=${record.projectId}`)}>
            <PaperClipOutlined /> {record.task.title}
          </a>
        ) : (
          <span style={{ color: '#a8a29e' }}>-</span>
        ),
    },
    {
      title: '上传时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 140,
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm'),
      sorter: (a, b) => dayjs(a.createdAt).unix() - dayjs(b.createdAt).unix(),
    },
    {
      title: '操作',
      key: 'actions',
      width: 200,
      render: (_: unknown, record: FileRecord) => (
        <Space size={4}>
          <Tooltip title="预览">
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => {
                setPreviewFile({ id: record.id, originalName: record.originalName, mimeType: record.mimeType });
                setPreviewOpen(true);
              }}
            />
          </Tooltip>
          <Tooltip title="下载">
            <Button
              type="link"
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => handleDownload(record.id, record.originalName)}
            />
          </Tooltip>
          <Tooltip title="版本历史">
            <Button
              type="link"
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => {
                setHistoryFileId(record.id);
                setHistoryModalOpen(true);
              }}
            />
          </Tooltip>
          <Tooltip title="上传新版本">
            <Button
              type="link"
              size="small"
              icon={<CloudUploadOutlined />}
              onClick={() => {
                setVersionFileId(record.id);
                setVersionFileList([]);
                setVersionModalOpen(true);
              }}
            />
          </Tooltip>
          <Dropdown
            menu={{
              items: [
                { key: 'edit', label: '编辑信息', icon: <EditOutlined /> },
                { key: 'delete', label: '删除文件', icon: <DeleteOutlined />, danger: true },
              ],
              onClick: ({ key }) => {
                if (key === 'edit') handleEditFile(record);
                if (key === 'delete') {
                  modal.confirm({
                    title: '确认删除',
                    content: `确认删除文件 "${record.originalName}"？`,
                    okText: '确认删除',
                    okType: 'danger',
                    cancelText: '取消',
                    onOk: () => deleteMutation.mutate(record.id),
                  });
                }
              },
            }}
          >
            <Button type="link" size="small" icon={<span style={{ fontSize: 14 }}>⋯</span>} />
          </Dropdown>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0 }}>文件管理</Title>
        <Space>
          <Select
            placeholder="选择项目"
            style={{ width: 220 }}
            value={selectedProjectId}
            onChange={(val) => setSelectedProjectId(val)}
            options={projects.map((p) => ({ label: p.name, value: p.id }))}
            allowClear
          />
          <Button
            type="primary"
            icon={<UploadOutlined />}
            disabled={!selectedProjectId}
            onClick={() => {
              if (!selectedProjectId) {
                toast.warning('请先选择项目');
                return;
              }
              setFileList([]);
              setUploadCategory('other');
              setUploadAccessLevel('project');
              setUploadDescription('');
              setUploadTags([]);
              setUploadModalOpen(true);
            }}
          >
            上传文件
          </Button>
        </Space>
      </div>

      {!selectedProjectId ? (
        <EmptyState
          preset="default"
          title="请选择项目"
          description="选择一个项目后即可查看和管理项目文件"
          actionText="选择项目"
          onAction={() => {
            const selectEl = document.querySelector('.ant-select-selector') as HTMLElement;
            if (selectEl) selectEl.click();
          }}
        />
      ) : isLoading ? (
        <PageSkeleton table />
      ) : (
        <>
          <Card
            size="small"
            style={{ marginBottom: 12, borderRadius: 8 }}
            styles={{ body: { padding: '12px 16px' } }}
          >
            <Space size="middle" wrap>
              <Input
                placeholder="搜索文件名或描述"
                prefix={<SearchOutlined style={{ color: '#a8a29e' }} />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                style={{ width: 220 }}
                allowClear
              />
              <Select
                placeholder="文件分类"
                value={filterCategory}
                onChange={setFilterCategory}
                style={{ width: 130 }}
                allowClear
                options={Object.entries(CATEGORY_CONFIG).map(([value, cfg]) => ({
                  value,
                  label: cfg.label,
                }))}
              />
              <Select
                placeholder="访问权限"
                value={filterAccessLevel}
                onChange={setFilterAccessLevel}
                style={{ width: 130 }}
                allowClear
                options={Object.entries(ACCESS_LEVEL_CONFIG).map(([value, cfg]) => ({
                  value,
                  label: cfg.label,
                }))}
              />
              <RangePicker
                value={dateRange}
                onChange={(dates) => setDateRange(dates)}
                style={{ width: 240 }}
                placeholder={['开始日期', '结束日期']}
              />
              {(searchText || filterCategory || filterAccessLevel || dateRange) && (
                <Button
                  type="link"
                  size="small"
                  onClick={() => {
                    setSearchText('');
                    setDebouncedSearch('');
                    setFilterCategory(undefined);
                    setFilterAccessLevel(undefined);
                    setDateRange(null);
                  }}
                >
                  清除筛选
                </Button>
              )}
            </Space>
          </Card>

          {selectedRowKeys.length > 0 && (
            <Card
              size="small"
              style={{
                marginBottom: 12,
                background: 'linear-gradient(135deg, var(--color-bg-blue) 0%, var(--color-bg-blue-light) 100%)',
                borderColor: '#67e8f9',
                boxShadow: '0 2px 8px rgba(8, 145, 178, 0.1)',
                borderRadius: 8,
              }}
              styles={{ body: { padding: '10px 16px' } }}
            >
              <Space size="middle" wrap>
                <Typography.Text strong style={{ color: '#0891b2', fontSize: 13 }}>
                  已选择 {selectedRowKeys.length} 项
                </Typography.Text>
                <Button icon={<DownloadOutlined />} onClick={handleBatchDownload}>批量下载</Button>
                <Button danger icon={<DeleteOutlined />} onClick={handleBatchDelete} loading={batchDeleteMutation.isPending}>批量删除</Button>
                <Tooltip title="取消选择">
                  <Button icon={<CloseOutlined />} onClick={() => setSelectedRowKeys([])} size="small" type="text" />
                </Tooltip>
              </Space>
            </Card>
          )}

          <Table
            rowKey="id"
            dataSource={files}
            columns={columns}
            pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `共 ${t} 个文件` }}
            rowSelection={{
              selectedRowKeys,
              onChange: (keys) => setSelectedRowKeys(keys),
            }}
            size="middle"
            locale={{ emptyText: <EmptyState description="暂无文件" actionText="上传文件" actionIcon={<UploadOutlined />} onAction={() => { setFileList([]); setUploadModalOpen(true); }} /> }}
          />
        </>
      )}

      <Modal
        title="上传文件"
        open={uploadModalOpen}
        onOk={handleUpload}
        onCancel={() => { setUploadModalOpen(false); setFileList([]); }}
        okText="上传"
        cancelText="取消"
        confirmLoading={uploading}
        width={600}
      >
        <Dragger
          multiple
          fileList={fileList}
          onChange={({ fileList: newFileList }) => setFileList(newFileList)}
          beforeUpload={() => false}
          accept=".jpg,.jpeg,.png,.gif,.svg,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.zip,.rar,.7z,.json,.xml"
        >
          <div style={{ padding: '20px 0' }}>
            <div style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: 'rgba(8, 145, 178, 0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <UploadOutlined style={{ fontSize: 28, color: '#0891b2' }} />
            </div>
            <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>点击或拖拽文件到此区域上传</p>
            <p style={{ color: '#a8a29e', fontSize: 13, marginBottom: 12 }}>支持多文件同时上传，单文件最大 50MB</p>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
              {[
                { icon: <FileExcelOutlined />, label: 'Excel', color: '#22c55e' },
                { icon: <FileWordOutlined />, label: 'Word', color: '#0891b2' },
                { icon: <FilePdfOutlined />, label: 'PDF', color: '#ef4444' },
                { icon: <FilePptOutlined />, label: 'PPT', color: '#d97706' },
                { icon: <FileImageOutlined />, label: '图片', color: '#9333ea' },
                { icon: <FileZipOutlined />, label: '压缩包', color: '#9333ea' },
              ].map((t) => (
                <span key={t.label} style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 8px',
                  borderRadius: 4,
                  background: `${t.color}10`,
                  color: t.color,
                  fontSize: 11,
                }}>
                  {t.icon} {t.label}
                </span>
              ))}
            </div>
          </div>
        </Dragger>

        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, marginBottom: 4, display: 'block' }}>文件分类</Text>
              <Select
                value={uploadCategory}
                onChange={setUploadCategory}
                style={{ width: '100%' }}
                options={Object.entries(CATEGORY_CONFIG).map(([value, cfg]) => ({
                  value,
                  label: cfg.label,
                }))}
              />
            </div>
            <div style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, marginBottom: 4, display: 'block' }}>访问权限</Text>
              <Select
                value={uploadAccessLevel}
                onChange={setUploadAccessLevel}
                style={{ width: '100%' }}
                options={Object.entries(ACCESS_LEVEL_CONFIG).map(([value, cfg]) => ({
                  value,
                  label: (
                    <Space>
                      {cfg.icon}
                      <span>{cfg.label}</span>
                    </Space>
                  ),
                }))}
              />
            </div>
          </div>
          <div>
            <Text style={{ fontSize: 13, marginBottom: 4, display: 'block' }}>文件描述</Text>
            <Input.TextArea
              value={uploadDescription}
              onChange={(e) => setUploadDescription(e.target.value)}
              placeholder="请输入文件描述（可选）"
              rows={2}
            />
          </div>
          <div>
            <Text style={{ fontSize: 13, marginBottom: 4, display: 'block' }}>标签</Text>
            <Select
              mode="tags"
              value={uploadTags}
              onChange={setUploadTags}
              style={{ width: '100%' }}
              placeholder="输入标签后按回车添加"
              maxCount={5}
            />
          </div>
        </div>
      </Modal>

      <Modal
        title="上传新版本"
        open={versionModalOpen}
        onOk={handleUploadNewVersion}
        onCancel={() => { setVersionModalOpen(false); setVersionFileId(null); setVersionFileList([]); }}
        okText="上传"
        cancelText="取消"
        confirmLoading={versionUploading}
      >
        <Upload
          maxCount={1}
          fileList={versionFileList}
          onChange={({ fileList: newFileList }) => setVersionFileList(newFileList)}
          beforeUpload={() => false}
        >
          <Button icon={<CloudUploadOutlined />}>选择文件</Button>
        </Upload>
        <div style={{ marginTop: 12, color: '#a8a29e', fontSize: 13 }}>
          新版本将继承原文件的分类、权限等设置
        </div>
      </Modal>

      <Modal
        title={<Space><HistoryOutlined /> 版本历史</Space>}
        open={historyModalOpen}
        onCancel={() => { setHistoryModalOpen(false); setHistoryFileId(null); }}
        footer={null}
        width={700}
      >
        <Timeline
          items={versionHistory.map((v: any) => ({
            color: v.version === versionHistory[versionHistory.length - 1]?.version ? '#0891b2' : 'gray',
            children: (
              <Card
                size="small"
                style={{
                  marginBottom: 8,
                  borderColor: v.version === versionHistory[versionHistory.length - 1]?.version ? '#0891b2' : '#e7e5e4',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Space>
                    <Badge count={`v${v.version}`} style={{ backgroundColor: v.version === versionHistory[versionHistory.length - 1]?.version ? '#0891b2' : '#a8a29e' }} />
                    <Text strong>{v.originalName}</Text>
                    <Text type="secondary">{v.sizeFormatted}</Text>
                  </Space>
                  <Space>
                    <Button
                      type="link"
                      size="small"
                      icon={<EyeOutlined />}
                      onClick={() => {
                        setPreviewFile({ id: v.id, originalName: v.originalName, mimeType: v.mimeType });
                        setPreviewOpen(true);
                      }}
                    />
                    <Button
                      type="link"
                      size="small"
                      icon={<DownloadOutlined />}
                      onClick={() => handleDownload(v.id, v.originalName)}
                    />
                  </Space>
                </div>
                <div style={{ color: '#a8a29e', fontSize: 12, marginTop: 4 }}>
                  {v.user?.username} · {dayjs(v.createdAt).format('YYYY-MM-DD HH:mm')}
                  {v.description && ` · ${v.description}`}
                </div>
              </Card>
            ),
          }))}
        />
        {versionHistory.length === 0 && (
          <div style={{ textAlign: 'center', padding: 24, color: '#a8a29e' }}>暂无版本历史</div>
        )}
      </Modal>

      <Modal
        title="编辑文件信息"
        open={editModalOpen}
        onOk={handleEditSubmit}
        onCancel={() => { setEditModalOpen(false); setEditingFile(null); }}
        okText="保存"
        cancelText="取消"
        confirmLoading={updateMutation.isPending}
      >
        <Form form={editForm} layout="vertical">
          <Form.Item name="category" label="文件分类">
            <Select
              options={Object.entries(CATEGORY_CONFIG).map(([value, cfg]) => ({
                value,
                label: cfg.label,
              }))}
            />
          </Form.Item>
          <Form.Item name="accessLevel" label="访问权限">
            <Select
              options={Object.entries(ACCESS_LEVEL_CONFIG).map(([value, cfg]) => ({
                value,
                label: (
                  <Space>
                    {cfg.icon}
                    <span>{cfg.label}</span>
                  </Space>
                ),
              }))}
            />
          </Form.Item>
          <Form.Item name="description" label="文件描述">
            <Input.TextArea rows={3} placeholder="请输入文件描述" />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Select mode="tags" placeholder="输入标签后按回车添加" maxCount={5} />
          </Form.Item>
        </Form>
      </Modal>

      <FilePreview
        fileId={previewFile?.id || null}
        file={previewFile}
        open={previewOpen}
        onClose={() => { setPreviewOpen(false); setPreviewFile(null); }}
      />
    </div>
  );
};

export default FileListPage;
