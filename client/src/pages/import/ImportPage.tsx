import { useState, useRef, type FC } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Card, Upload, Button, Select, Table, Typography, Space, Tag, Alert,
  Steps, Radio, Progress, Result,
} from 'antd';
import type { UploadProps } from 'antd';
import {
  InboxOutlined, CloudUploadOutlined, CheckCircleOutlined,
  ExclamationCircleOutlined,
} from '@ant-design/icons';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { getErrorMessage } from '@/utils/apiHelpers';

const { Dragger } = Upload;
const { Title, Text } = Typography;

// ============ 类型 ============

interface ImportPreview {
  headers: string[];
  rows: string[][];
  totalRows: number;
}

interface ImportResult {
  created: number;
  errors: string[];
  total: number;
}

interface ProjectSimple {
  id: string;
  name: string;
}

type ImportType = 'tasks' | 'requirements';
type Step = 'select' | 'preview' | 'result';

const TASKS_FIELDS = [
  { key: 'title', label: '标题', required: true },
  { key: 'description', label: '描述', required: false },
  { key: 'status', label: '状态', required: false },
  { key: 'priority', label: '优先级', required: false },
  { key: 'startDate', label: '开始日期', required: false },
  { key: 'endDate', label: '截止日期', required: false },
  { key: 'estimatedHours', label: '预估工时(h)', required: false },
];

const REQ_FIELDS = [
  { key: 'title', label: '标题', required: true },
  { key: 'description', label: '描述', required: false },
  { key: 'priority', label: '优先级', required: false },
];

const ImportPage: FC = () => {
  const [step, setStep] = useState<Step>('select');
  const [projectId, setProjectId] = useState<string>('');
  const [importType, setImportType] = useState<ImportType>('tasks');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<File | null>(null);

  const fields = importType === 'tasks' ? TASKS_FIELDS : REQ_FIELDS;

  const { data: projects } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectSimple[]>>('/api/projects', { params: { pageSize: 100 } });
      return (res.data.data || []) as ProjectSimple[];
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post<ApiResponse<ImportPreview>>('/api/import/preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data.data!;
    },
    onSuccess: (data) => {
      setPreview(data);
      setColumnMap({});
      setStep('preview');
      toast.success('文件解析成功');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || '文件解析失败');
    },
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      if (!preview) throw new Error('无预览数据');

      // 将 header 映射应用到数据行
      const data = preview.rows.map((row) => {
        const obj: Record<string, string> = {};
        preview.headers.forEach((header, idx) => {
          const mappedKey = columnMap[header] || '';
          if (mappedKey) {
            obj[mappedKey] = String(row[idx] || '');
          }
        });
        return obj;
      });

      const endpoint = importType === 'tasks' ? '/api/import/tasks' : '/api/import/requirements';
      const res = await api.post<ApiResponse<ImportResult>>(endpoint, {
        projectId,
        data,
        columnMap,
      });
      return res.data.data!;
    },
    onSuccess: (data) => {
      setResult(data);
      setStep('result');
      if (data.errors.length === 0) {
        toast.success(`成功导入 ${data.created} 条记录`);
      } else {
        toast.warning(`导入完成: ${data.created} 成功, ${data.errors.length} 失败`);
      }
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || '导入失败');
    },
  });

  const handleUpload: UploadProps['customRequest'] = ({ file }) => {
    setUploading(true);
    fileRef.current = file as File;
    uploadMutation.mutate(file as File, {
      onSettled: () => setUploading(false),
    });
  };

  const handleColumnMapChange = (header: string, fieldKey: string) => {
    setColumnMap((prev) => {
      const next = { ...prev };
      // 移除已有映射
      Object.keys(next).forEach((k) => {
        if (next[k] === fieldKey) delete next[k];
      });
      if (fieldKey) {
        next[header] = fieldKey;
      } else {
        delete next[header];
      }
      return next;
    });
  };

  const handleReset = () => {
    setStep('select');
    setPreview(null);
    setResult(null);
    setColumnMap({});
    fileRef.current = null;
  };

  const canImport =
    fields.every((f) => {
      if (!f.required) return true;
      return Object.values(columnMap).includes(f.key);
    }) && Object.keys(columnMap).length > 0;

  return (
    <div>
      <Title level={3} style={{ marginBottom: 24 }}>
        <CloudUploadOutlined /> 批量导入
      </Title>

      <Steps
        current={step === 'select' ? 0 : step === 'preview' ? 1 : 2}
        style={{ marginBottom: 24 }}
        items={[
          { title: '选择文件' },
          { title: '映射字段' },
          { title: '导入结果' },
        ]}
      />

      {step === 'select' && (
        <Card>
          <div style={{ marginBottom: 24, display: 'flex', gap: 16, alignItems: 'center' }}>
            <Text strong>目标项目：</Text>
            <Select
              showSearch
              placeholder="选择项目"
              style={{ width: 280 }}
              value={projectId || undefined}
              onChange={setProjectId}
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
            />
            <Text strong style={{ marginLeft: 8 }}>导入类型：</Text>
            <Radio.Group value={importType} onChange={(e) => setImportType(e.target.value)}>
              <Radio.Button value="tasks">任务</Radio.Button>
              <Radio.Button value="requirements">需求</Radio.Button>
            </Radio.Group>
          </div>

          {!projectId ? (
            <Alert
              title="请先选择目标项目"
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
            />
          ) : (
            <Dragger
              name="file"
              multiple={false}
              accept=".csv,.xlsx,.xls"
              customRequest={handleUpload}
              showUploadList={false}
              disabled={uploading}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
              <p className="ant-upload-hint">
                支持 CSV 和 Excel (.xlsx, .xls) 格式，最大 10MB
              </p>
            </Dragger>
          )}

          {uploading && (
            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <Progress percent={100} status="active" />
              <Text type="secondary">正在解析文件...</Text>
            </div>
          )}
        </Card>
      )}

      {step === 'preview' && preview && (
        <>
          <Card style={{ marginBottom: 16 }}>
            <Space wrap>
              <Text strong>文件解析结果：</Text>
              <Tag color="blue">{preview.headers.length} 个字段</Tag>
              <Tag color="green">{preview.totalRows} 行数据</Tag>
            </Space>
          </Card>

          {/* 字段映射 */}
          <Card title="字段映射（将文件列映射到系统字段）" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
              {preview.headers.map((header) => (
                <div key={header} style={{ minWidth: 200 }}>
                  <Text style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                    文件列: <Tag>{header}</Tag>
                  </Text>
                  <Select
                    style={{ width: '100%' }}
                    placeholder="选择映射字段"
                    allowClear
                    value={
                      Object.entries(columnMap).find(([, v]) => v === columnMap[header])
                        ? columnMap[header]
                        : undefined
                    }
                    onChange={(val) => handleColumnMapChange(header, val || '')}
                    options={fields.map((f) => {
                      const isMapped = Object.values(columnMap).includes(f.key);
                      const isCurrent = columnMap[header] === f.key;
                      return {
                        value: f.key,
                        label: `${f.label}${f.required ? ' *' : ''}`,
                        disabled: isMapped && !isCurrent,
                      };
                    })}
                  />
                </div>
              ))}
            </div>
          </Card>

          {/* 预览 */}
          <Card
            title={`数据预览（前 ${Math.min(preview.rows.length, 10)} 行，共 ${preview.totalRows} 行）`}
            extra={
              <Space>
                <Button onClick={handleReset}>重新上传</Button>
                <Button
                  type="primary"
                  icon={<CloudUploadOutlined />}
                  onClick={() => importMutation.mutate()}
                  loading={importMutation.isPending}
                  disabled={!canImport}
                >
                  开始导入
                </Button>
              </Space>
            }
          >
            <Table
              dataSource={preview.rows.slice(0, 10).map((row, i) => {
                const obj: Record<string, string> = {};
                preview.headers.forEach((h, idx) => {
                  obj[h] = String(row[idx] || '');
                });
                return { ...obj, _key: i };
              })}
              columns={preview.headers.map((header) => ({
                title: () => (
                  <Space size={4}>
                    <span>{header}</span>
                    {columnMap[header] && (
                      <Tag color="blue" style={{ fontSize: 10 }}>
                        → {fields.find((f) => f.key === columnMap[header])?.label}
                      </Tag>
                    )}
                  </Space>
                ),
                dataIndex: header,
                key: header,
                ellipsis: true,
                width: 150,
              }))}
              rowKey="_key"
              scroll={{ x: 'max-content' }}
              size="small"
              pagination={false}
            />
          </Card>
        </>
      )}

      {step === 'result' && result && (
        <Card>
          <Result
            status={result.errors.length === 0 ? 'success' : 'warning'}
            icon={
              result.errors.length === 0 ? (
                <CheckCircleOutlined />
              ) : (
                <ExclamationCircleOutlined />
              )
            }
            title={`导入完成: ${result.created} / ${result.total} 条成功`}
            subTitle={
              result.errors.length > 0
                ? `${result.errors.length} 条记录导入失败`
                : '所有记录已成功导入'
            }
            extra={
              <Space>
                <Button type="primary" onClick={handleReset}>
                  再次导入
                </Button>
                <Button
                  onClick={() =>
                    window.open(
                      `/${importType === 'tasks' ? 'scheduling' : 'requirements'}?projectId=${projectId}`,
                    )
                  }
                >
                  查看{importType === 'tasks' ? '任务' : '需求'}
                </Button>
              </Space>
            }
          >
            {result.errors.length > 0 && (
              <Card
                title={`失败详情 (${result.errors.length} 条)`}
                size="small"
                style={{ marginTop: 16, textAlign: 'left', maxHeight: 300, overflow: 'auto' }}
              >
                {result.errors.map((err, i) => (
                  <div key={`error-${i}`} style={{ marginBottom: 4 }}>
                    <Text type="danger">• {err}</Text>
                  </div>
                ))}
              </Card>
            )}
          </Result>
        </Card>
      )}
    </div>
  );
};

export default ImportPage;