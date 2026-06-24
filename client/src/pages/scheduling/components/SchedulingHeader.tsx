import { type FC } from 'react';
import { Input, Button, Select, Segmented, Typography, Space, Dropdown } from 'antd';
import { PlusOutlined, SearchOutlined, FileTextOutlined, AppstoreOutlined } from '@ant-design/icons';
import { toast } from 'sonner';
import type { Project } from '../types';

const { Title } = Typography;

interface SchedulingHeaderProps {
  embedded: boolean;
  selectedProjectId: string | undefined;
  projects: Project[];
  onProjectChange: (val: string | undefined) => void;
  searchText: string;
  onSearchChange: (text: string) => void;
  viewMode: 'list' | 'gantt' | 'load' | 'kanban';
  onViewModeChange: (mode: 'list' | 'gantt' | 'load' | 'kanban') => void;
  onCreateTask: () => void;
  effectiveProjectId: string | undefined;
  onOpenTemplateManager: () => void;
  onOpenTemplateSelect: () => void;
}

const SchedulingHeader: FC<SchedulingHeaderProps> = ({
  embedded,
  selectedProjectId,
  projects,
  onProjectChange,
  searchText,
  onSearchChange,
  viewMode,
  onViewModeChange,
  onCreateTask,
  effectiveProjectId,
  onOpenTemplateManager,
  onOpenTemplateSelect,
}) => {
  if (embedded) return null;

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <Title level={3} style={{ margin: 0 }}>
        任务管理
      </Title>
      <Space>
        <Select
          placeholder="选择项目"
          style={{ width: 200 }}
          value={selectedProjectId}
          onChange={(val) => onProjectChange(val)}
          options={projects.map((p) => ({ label: p.name, value: p.id }))}
          allowClear
        />
        <Input
          placeholder="搜索任务..."
          prefix={<SearchOutlined />}
          value={searchText}
          onChange={(e) => onSearchChange(e.target.value)}
          style={{ width: 220 }}
          allowClear
        />
        <Segmented
          options={[
            { label: '列表', value: 'list' },
            { label: '甘特图', value: 'gantt' },
            { label: '看板', value: 'kanban' },
            { label: '负载', value: 'load' },
          ]}
          value={viewMode}
          onChange={(val) => {
            onViewModeChange(val as 'list' | 'gantt' | 'load' | 'kanban');
          }}
        />
        <Dropdown
          menu={{
            items: [
              {
                key: 'blank',
                label: '空白任务',
                icon: <PlusOutlined />,
                onClick: () => {
                  if (!effectiveProjectId) {
                    toast.warning('请先选择项目');
                    return;
                  }
                  onCreateTask();
                },
              },
              {
                key: 'from-template',
                label: '从模板创建',
                icon: <AppstoreOutlined />,
                onClick: () => {
                  if (!effectiveProjectId) {
                    toast.warning('请先选择项目');
                    return;
                  }
                  onOpenTemplateSelect();
                },
              },
              { type: 'divider' },
              {
                key: 'manage-templates',
                label: '管理模板',
                icon: <FileTextOutlined />,
                onClick: onOpenTemplateManager,
              },
            ],
          }}
        >
          <Button type="primary" icon={<PlusOutlined />} disabled={!effectiveProjectId}>
            创建任务
          </Button>
        </Dropdown>
      </Space>
    </div>
  );
};

export default SchedulingHeader;