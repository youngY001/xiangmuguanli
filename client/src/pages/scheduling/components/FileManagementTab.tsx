import { type FC } from 'react';
import { App, Upload, Button, Tooltip, Space, Empty, Form } from 'antd';
import {
  DeleteOutlined,
  DownloadOutlined,
  UploadOutlined,
  PaperClipOutlined,
  EyeOutlined,
  LockOutlined,
  GlobalOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type { TaskFile } from '../types';
import { useFileOperations } from '../hooks/useFileOperations';
import { useTaskFiles } from '../hooks/useTaskData';
import FilePreview from '@/components/composite/FilePreview';
import { useState } from 'react';

interface FileManagementTabProps {
  taskId: string;
  projectId: string | undefined;
}

const CATEGORY_CONFIG: Record<string, { label: string; color: string }> = {
  contract: { label: '合同文件', color: '#0891b2' },
  signature: { label: '签字文件', color: '#ef4444' },
  technical: { label: '技术文档', color: '#9333ea' },
  report: { label: '报告文件', color: '#22c55e' },
  meeting: { label: '会议纪要', color: '#d97706' },
  finance: { label: '财务文件', color: '#14b8a6' },
  other: { label: '其他文件', color: '#78716c' },
};

const ACCESS_LEVEL_CONFIG: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  public: { label: '公开', icon: <GlobalOutlined />, color: '#22c55e' },
  project: { label: '项目成员', icon: <TeamOutlined />, color: '#0891b2' },
  private: { label: '仅自己', icon: <LockOutlined />, color: '#ef4444' },
};

const FileManagementTab: FC<FileManagementTabProps> = ({ taskId, projectId }) => {
  const { modal } = App.useApp();
  const { data: taskFiles = [], refetch: refetchTaskFiles } = useTaskFiles(taskId, projectId);
  const { uploadFileMutation, deleteFileMutation, handleDownloadFile } = useFileOperations(projectId, refetchTaskFiles);

  const [_previewFileId, _setPreviewFileId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<{ id: string; originalName: string; mimeType: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <div style={{ marginTop: 16 }}>
      <Upload
        multiple
        showUploadList={false}
        beforeUpload={(file) => {
          uploadFileMutation.mutate({ files: [file as unknown as File], options: { category: 'other', accessLevel: 'project' } });
          return false;
        }}
      >
        <Button
          type="dashed"
          icon={<UploadOutlined />}
          loading={uploadFileMutation.isPending}
          block
        >
          上传附件
        </Button>
      </Upload>
      <div style={{ marginTop: 12 }}>
        {taskFiles.length === 0 ? (
          <Empty description="暂无附件" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          taskFiles.map((file: TaskFile) => {
            const catCfg = CATEGORY_CONFIG[file.category] || CATEGORY_CONFIG.other;
            const accessCfg = ACCESS_LEVEL_CONFIG[file.accessLevel] || ACCESS_LEVEL_CONFIG.project;
            return (
              <div
                key={file.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 0',
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                  <div style={{ flexShrink: 0 }}>
                    <PaperClipOutlined style={{ fontSize: 18, color: '#8c8c8c' }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <a onClick={() => handleDownloadFile(file.id, file.originalName)} style={{ fontWeight: 500 }}>
                        {file.originalName}
                      </a>
                      <span style={{ fontSize: 11, padding: '0 4px', borderRadius: 4, background: `${catCfg.color}10`, color: catCfg.color }}>
                        {catCfg.label}
                      </span>
                      {file.accessLevel !== 'project' && (
                        <span style={{ fontSize: 11, color: accessCfg.color, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                          {accessCfg.icon} {accessCfg.label}
                        </span>
                      )}
                    </div>
                    <div style={{ color: '#8c8c8c', fontSize: 13 }}>
                      <Space size={12}>
                        <span>{file.sizeFormatted}</span>
                        <span>{file.user?.username}</span>
                        <span>{dayjs(file.createdAt).format('MM-DD HH:mm')}</span>
                      </Space>
                    </div>
                  </div>
                </div>
                <div style={{ flexShrink: 0 }}>
                  <Tooltip title="预览">
                    <Button
                      type="link"
                      size="small"
                      icon={<EyeOutlined />}
                      onClick={() => {
                        setPreviewFile({ id: file.id, originalName: file.originalName, mimeType: file.mimeType });
                        setPreviewOpen(true);
                      }}
                    />
                  </Tooltip>
                  <Tooltip title="下载">
                    <Button
                      type="link"
                      size="small"
                      icon={<DownloadOutlined />}
                      onClick={() => handleDownloadFile(file.id, file.originalName)}
                    />
                  </Tooltip>
                  <Tooltip title="删除">
                    <Button
                      type="link"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => {
                        modal.confirm({
                          title: '确认删除附件',
                          content: `确认删除 "${file.originalName}"？`,
                          okText: '确认',
                          okType: 'danger',
                          cancelText: '取消',
                          onOk: () => deleteFileMutation.mutate(file.id),
                        });
                      }}
                    />
                  </Tooltip>
                </div>
              </div>
            );
          })
        )}
      </div>

      <FilePreview
        fileId={previewFile?.id || null}
        file={previewFile}
        open={previewOpen}
        onClose={() => { setPreviewOpen(false); setPreviewFile(null); }}
      />
    </div>
  );
};

export default FileManagementTab;
