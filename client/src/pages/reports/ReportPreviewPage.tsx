import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, Button, Progress, Tag, Space, Spin, Typography, Divider } from 'antd';
import { ArrowLeftOutlined, FilePdfOutlined, FileExcelOutlined } from '@ant-design/icons';
import { toast } from 'sonner';
import { reportService } from '@/services/reports';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import { generatePdf } from './PdfExport';
import { generateExcel } from './ExcelExport';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

interface ReportData {
  id: string;
  title: string;
  type: string;
  status: string;
  createdAt: string;
  content: string;
  projectName?: string;
  projectId: string;
}

const ReportPreviewPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['report', id],
    queryFn: () => reportService.get(id!),
    enabled: !!id,
    staleTime: 60000,
    gcTime: 300000,
  });

  if (isLoading) return <div style={{ padding: 100, textAlign: 'center' }}><Spin size="large" /></div>;

  const report = extractDataWithDefault(data, undefined as ReportData | undefined);
  if (!report) return <div style={{ padding: 24 }}>报告不存在</div>;

  const content = report.content ? JSON.parse(report.content) : {};

  const handleExportPdf = async () => {
    try {
      const res = await reportService.exportPdf(id!);
      generatePdf(res.data?.data);
      toast.success('PDF 下载中');
    } catch {
      toast.error('导出 PDF 失败');
    }
  };

  const handleExportExcel = async () => {
    try {
      const res = await reportService.exportExcel(id!);
      await generateExcel(res.data?.data);
      toast.success('Excel 下载中');
    } catch {
      toast.error('导出 Excel 失败');
    }
  };

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/reports')}>返回</Button>
      </Space>

      <Card>
        <Title level={3}>{report.title}</Title>
        <Space>
          <Tag color={report.type === 'weekly' ? 'blue' : 'purple'}>{report.type === 'weekly' ? '周报' : '月报'}</Tag>
          <Tag color={report.status === 'published' ? 'green' : 'default'}>
            {report.status === 'draft' ? '草稿' : report.status === 'published' ? '已发布' : '已归档'}
          </Tag>
          <Text type="secondary">{dayjs(report.createdAt).format('YYYY-MM-DD HH:mm')}</Text>
        </Space>

        <Divider />

        {report.status === 'draft' ? (
          <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>
            报告尚未生成内容，请先在列表页点击 &quot;生成&quot; 按钮
          </div>
        ) : (
          <>
            <Card size="small" style={{ marginBottom: 16 }}>
              <Title level={5}>完成情况</Title>
              <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                <Progress type="circle" percent={content.summary?.completionRate || 0} />
                <div>
                  <Text>总任务: {content.summary?.totalTasks || 0}</Text><br />
                  <Text>已完成: {content.summary?.completedTasks || 0}</Text><br />
                  <Text>进行中: {content.summary?.inProgressTasks || 0}</Text><br />
                  <Text type="danger">延期: {content.summary?.overdueTasks || 0}</Text>
                </div>
              </div>
            </Card>

            {content.completedTasks?.length > 0 && (
              <Card size="small" title="已完成任务" style={{ marginBottom: 16 }}>
                <div>
                  {content.completedTasks.map((item: any) => (
                    <div key={item.id || item.title} style={{ padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
                      <Tag>{item.priority}</Tag> {item.title}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {content.overdueTasks?.length > 0 && (
              <Card size="small" title={<span style={{ color: 'red' }}>延期任务</span>} style={{ marginBottom: 16, borderColor: '#ff4d4f' }}>
                <div>
                  {content.overdueTasks.map((item: any) => (
                    <div key={item.id || item.title} style={{ padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
                      <Tag>{item.priority}</Tag> {item.title}
                      <Text type="danger" style={{ marginLeft: 8 }}>
                        截止: {dayjs(item.endDate).format('MM-DD')}
                      </Text>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}

        <Divider />

        <Space>
          <Button type="primary" icon={<FilePdfOutlined />} onClick={handleExportPdf} disabled={report.status === 'draft'}>
            导出 PDF
          </Button>
          <Button icon={<FileExcelOutlined />} onClick={handleExportExcel} disabled={report.status === 'draft'}>
            导出 Excel
          </Button>
        </Space>
      </Card>
    </div>
  );
};

export default ReportPreviewPage;