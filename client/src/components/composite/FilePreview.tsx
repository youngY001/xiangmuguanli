import React, { useState, useEffect, useRef, type FC } from 'react';
import { Modal, Button, Spin, Typography, Space, Empty } from 'antd';
import {
  DownloadOutlined,
  FilePdfOutlined,
  FileImageOutlined,
  FileTextOutlined,
  PlayCircleOutlined,
  AudioOutlined,
  FileOutlined,
  FileExcelOutlined,
  FileWordOutlined,
} from '@ant-design/icons';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { toast } from 'sonner';

const { Text } = Typography;

interface PreviewData {
  url: string;
  mimeType: string;
  originalName: string;
  size: number;
}

interface FilePreviewProps {
  fileId: string | null;
  file?: { id: string; originalName: string; mimeType: string } | null;
  open: boolean;
  onClose: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function getFileBlobUrl(url: string): Promise<Blob> {
  return api.get(url, { responseType: 'blob' }).then(res => res.data);
}

function isExcelFile(mimeType: string, name: string): boolean {
  return (
    mimeType.includes('excel') ||
    mimeType.includes('spreadsheet') ||
    name.endsWith('.xls') ||
    name.endsWith('.xlsx') ||
    name.endsWith('.xlsm')
  );
}

function isWordFile(mimeType: string, name: string): boolean {
  return (
    mimeType.includes('word') ||
    mimeType.includes('document') ||
    name.endsWith('.doc') ||
    name.endsWith('.docx')
  );
}

function isPowerPointFile(mimeType: string, name: string): boolean {
  return (
    mimeType.includes('presentation') ||
    mimeType.includes('powerpoint') ||
    name.endsWith('.ppt') ||
    name.endsWith('.pptx')
  );
}

const FilePreview: FC<FilePreviewProps> = ({ fileId, file, open, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PreviewData | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [excelHtml, setExcelHtml] = useState<string | null>(null);
  const [wordHtml, setWordHtml] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!fileId || !open) {
      setData(null);
      setTextContent(null);
      setExcelHtml(null);
      setWordHtml(null);
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
        setBlobUrl(null);
      }
      return;
    }

    const fetchPreview = async () => {
      setLoading(true);
      setTextContent(null);
      setExcelHtml(null);
      setWordHtml(null);
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
        setBlobUrl(null);
      }

      try {
        const res = await api.get<ApiResponse<PreviewData>>(`/api/files/${fileId}/preview`);
        const previewData = res.data.data;
        setData(previewData);

        const name = previewData.originalName.toLowerCase();
        const mime = previewData.mimeType;

        if (isExcelFile(mime, name)) {
          try {
            const XLSX = await import('xlsx');
            const blob = await getFileBlobUrl(previewData.url);
            const arrayBuffer = await blob.arrayBuffer();
            const workbook = XLSX.read(arrayBuffer, { type: 'array' });
            const allSheetsHtml: string[] = [];
            for (const sheetName of workbook.SheetNames) {
              const sheet = workbook.Sheets[sheetName];
              const html = XLSX.utils.sheet_to_html(sheet, { editable: false });
              allSheetsHtml.push(
                `<div class="sheet-block"><h4 class="sheet-title">${sheetName}</h4>${html}</div>`
              );
            }
            setExcelHtml(allSheetsHtml.join(''));
          } catch {
            setExcelHtml(null);
          }
        } else if (isWordFile(mime, name) && name.endsWith('.docx')) {
          try {
            const mammoth = await import('mammoth');
            const blob = await getFileBlobUrl(previewData.url);
            const arrayBuffer = await blob.arrayBuffer();
            const result = await mammoth.convertToHtml({ arrayBuffer });
            setWordHtml(result.value);
          } catch {
            setWordHtml(null);
          }
        } else if (
          mime.startsWith('text/') ||
          mime === 'application/json' ||
          mime === 'application/xml'
        ) {
          try {
            const blob = await getFileBlobUrl(previewData.url);
            const text = await blob.text();
            setTextContent(text);
          } catch {
            // 静默失败
          }
        } else if (
          mime.startsWith('image/') ||
          mime.startsWith('video/') ||
          mime.startsWith('audio/') ||
          mime === 'application/pdf'
        ) {
          const blob = await getFileBlobUrl(previewData.url);
          const url = URL.createObjectURL(blob);
          blobUrlRef.current = url;
          setBlobUrl(url);
        }
      } catch {
        toast.error('获取预览链接失败');
        onClose();
      } finally {
        setLoading(false);
      }
    };

    fetchPreview();
  }, [fileId, open]);

  const mimeType = data?.mimeType || file?.mimeType || '';
  const name = data?.originalName || file?.originalName || '';

  const renderContent = () => {
    if (!data) return null;

    if (mimeType.startsWith('image/') && blobUrl) {
      return (
        <div style={{ textAlign: 'center', maxHeight: '70vh', overflow: 'auto' }}>
          <img
            src={blobUrl}
            alt={name}
            style={{ maxWidth: '100%', height: 'auto', borderRadius: 4 }}
          />
        </div>
      );
    }

    if (mimeType === 'application/pdf' && blobUrl) {
      return (
        <div style={{ height: '70vh' }}>
          <iframe
            src={blobUrl}
            style={{ width: '100%', height: '100%', border: 'none', borderRadius: 4 }}
            title={name}
          />
        </div>
      );
    }

    if (excelHtml) {
      return (
        <div style={{ maxHeight: '70vh', overflow: 'auto' }}>
          <style>{`
            .sheet-block { margin-bottom: 24px; }
            .sheet-title { margin: 0 0 8px; padding: 8px 12px; background: #f5f5f5; border-radius: 4px; font-size: 14px; color: #333; }
            .sheet-block table { width: 100%; border-collapse: collapse; font-size: 13px; }
            .sheet-block td, .sheet-block th { border: 1px solid #e0e0e0; padding: 6px 8px; text-align: left; }
            .sheet-block th { background: #fafafa; font-weight: 600; position: sticky; top: 0; }
            .sheet-block tr:hover td { background: #f0f7ff; }
          `}</style>
          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(excelHtml) }} />
        </div>
      );
    }

    if (wordHtml) {
      return (
        <div style={{ maxHeight: '70vh', overflow: 'auto', padding: '16px 24px' }}>
          <style>{`
            .word-preview { font-family: 'SimSun', 'Times New Roman', serif; font-size: 15px; line-height: 1.8; color: #333; }
            .word-preview p { margin: 0 0 8px; }
            .word-preview table { width: 100%; border-collapse: collapse; margin: 12px 0; }
            .word-preview td, .word-preview th { border: 1px solid #ccc; padding: 6px 8px; }
            .word-preview img { max-width: 100%; }
          `}</style>
          <div className="word-preview" dangerouslySetInnerHTML={{ __html: sanitizeHtml(wordHtml) }} />
        </div>
      );
    }

    if (textContent !== null) {
      return (
        <div
          style={{
            maxHeight: '70vh',
            overflow: 'auto',
            background: '#1e1e1e',
            borderRadius: 8,
            padding: 16,
          }}
        >
          <pre
            style={{
              color: '#d4d4d4',
              margin: 0,
              fontSize: 13,
              fontFamily: "'Fira Code', 'Consolas', monospace",
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              lineHeight: 1.6,
            }}
          >
            <code>{textContent}</code>
          </pre>
        </div>
      );
    }

    if (mimeType.startsWith('video/') && blobUrl) {
      return (
        <div style={{ textAlign: 'center', maxHeight: '70vh' }}>
          <video controls style={{ maxWidth: '100%', height: 'auto', borderRadius: 4 }}>
            <source src={blobUrl} type={mimeType} />
            您的浏览器不支持视频播放
          </video>
        </div>
      );
    }

    if (mimeType.startsWith('audio/') && blobUrl) {
      return (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <audio controls style={{ width: '100%' }}>
            <source src={blobUrl} type={mimeType} />
            您的浏览器不支持音频播放
          </audio>
        </div>
      );
    }

    if (isPowerPointFile(mimeType, name)) {
      return (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Empty
            image={<FileOutlined style={{ fontSize: 64, color: '#f59e0b' }} />}
            description={
              <div>
                <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                  PPT 文件暂不支持在线预览
                </Text>
                <Text type="secondary">{name}</Text>
                {data.size > 0 && (
                  <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
                    {formatSize(data.size)}
                  </Text>
                )}
              </div>
            }
          />
        </div>
      );
    }

    return (
      <div style={{ textAlign: 'center', padding: 60 }}>
        <Empty
          image={<FileOutlined style={{ fontSize: 64, color: '#8c8c8c' }} />}
          description={
            <div>
              <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                此文件类型不支持在线预览
              </Text>
              <Text type="secondary">{name}</Text>
              {data.size > 0 && (
                <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
                  {formatSize(data.size)}
                </Text>
              )}
            </div>
          }
        >
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            onClick={async () => {
              try {
                const blobRes = await api.get(data.url, { responseType: 'blob' });
                const blob = blobRes.data as Blob;
                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = name;
                a.click();
                setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
              } catch {
                toast.error('下载失败');
              }
            }}
          >
            下载文件
          </Button>
        </Empty>
      </div>
    );
  };

  const getModalIcon = () => {
    if (mimeType.startsWith('image/')) return <FileImageOutlined />;
    if (mimeType === 'application/pdf') return <FilePdfOutlined />;
    if (isExcelFile(mimeType, name)) return <FileExcelOutlined />;
    if (isWordFile(mimeType, name)) return <FileWordOutlined />;
    if (isPowerPointFile(mimeType, name)) return <FileOutlined />;
    if (mimeType.startsWith('text/') || mimeType === 'application/json' || mimeType === 'application/xml') return <FileTextOutlined />;
    if (mimeType.startsWith('video/')) return <PlayCircleOutlined />;
    if (mimeType.startsWith('audio/')) return <AudioOutlined />;
    return <FileOutlined />;
  };

  return (
    <Modal
      title={
        <Space>
          {getModalIcon()}
          <span>{name}</span>
        </Space>
      }
      open={open}
      onCancel={onClose}
      width={isExcelFile(mimeType, name) ? 1100 : 900}
      footer={
        <Space>
          {data && (
            <Button
              icon={<DownloadOutlined />}
              onClick={async () => {
                try {
                  const blobRes = await api.get(data.url, { responseType: 'blob' });
                  const blob = blobRes.data as Blob;
                  const blobUrl = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = blobUrl;
                  a.download = name;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
                } catch {
                  toast.error('下载失败');
                }
              }}
            >
              下载
            </Button>
          )}
          <Button onClick={onClose}>关闭</Button>
        </Space>
      }
      centered
      destroyOnHidden
    >
      {loading ? (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin size="large" />
          <div style={{ marginTop: 16 }}>
            <Text type="secondary">正在加载预览...</Text>
          </div>
        </div>
      ) : (
        renderContent()
      )}
    </Modal>
  );
};

export default FilePreview;
