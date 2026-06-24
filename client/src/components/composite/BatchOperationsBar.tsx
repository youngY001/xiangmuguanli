import { type FC } from 'react';
import { Card, Space, Typography, Select, Button, DatePicker, Tooltip } from 'antd';
import { DeleteOutlined, CloseOutlined } from '@ant-design/icons';
import { PRIORITY_CONFIG } from '@/constants/status';

const { Text } = Typography;

interface UserOption {
  id: string;
  username: string;
  avatarUrl?: string;
}

interface StatusOption {
  value: string;
  label: string;
  color?: string;
}

interface BatchOperationsBarProps {
  selectedCount: number;
  statusOptions?: StatusOption[];
  users?: UserOption[];
  showPriority?: boolean;
  showAssignee?: boolean;
  showDate?: boolean;
  onStatusChange?: (status: string) => void;
  onPriorityChange?: (priority: string) => void;
  onAssigneeChange?: (assigneeId: string) => void;
  onStartDateChange?: (date: string | null) => void;
  onEndDateChange?: (date: string | null) => void;
  onDelete: () => void;
  onClearSelection: () => void;
  isDeleting?: boolean;
}

const BatchOperationsBar: FC<BatchOperationsBarProps> = ({
  selectedCount,
  statusOptions,
  users,
  showPriority = true,
  showAssignee = true,
  showDate = false,
  onStatusChange,
  onPriorityChange,
  onAssigneeChange,
  onStartDateChange,
  onEndDateChange,
  onDelete,
  onClearSelection,
  isDeleting,
}) => {
  if (selectedCount === 0) return null;

  return (
    <Card
      size="small"
      style={{
        marginBottom: 12,
        background: 'linear-gradient(135deg, var(--color-bg-blue) 0%, var(--color-bg-blue-light) 100%)',
        borderColor: '#91caff',
        boxShadow: '0 2px 8px rgba(22, 119, 255, 0.1)',
        borderRadius: 8,
      }}
      styles={{ body: { padding: '10px 16px' } }}
    >
      <Space size="middle" wrap>
        <Text strong style={{ color: '#0891b2', fontSize: 13 }}>
          已选择 {selectedCount} 项
        </Text>

        {statusOptions && onStatusChange && (
          <Select
            placeholder="批量修改状态"
            style={{ width: 150 }}
            onChange={onStatusChange}
            options={statusOptions.map((s) => ({
              label: s.color ? (
                <Space size={4}>
                  <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: s.color }} />
                  {s.label}
                </Space>
              ) : s.label,
              value: s.value,
            }))}
          />
        )}

        {showPriority && onPriorityChange && (
          <Select
            placeholder="批量修改优先级"
            style={{ width: 150 }}
            onChange={onPriorityChange}
            options={Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({
              label: (
                <Space size={4}>
                  <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: v.color }} />
                  {v.label}
                </Space>
              ),
              value: k,
            }))}
          />
        )}

        {showAssignee && users && onAssigneeChange && (
          <Select
            placeholder="批量指派"
            style={{ width: 150 }}
            onChange={onAssigneeChange}
            showSearch
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            options={users.map((u) => ({
              label: u.username,
              value: u.id,
            }))}
          />
        )}

        {showDate && (
          <>
            <Tooltip title="批量设置开始日期">
              <DatePicker
                placeholder="开始日期"
                style={{ width: 140 }}
                onChange={(_, dateString) => onStartDateChange?.(dateString as string || null)}
              />
            </Tooltip>
            <Tooltip title="批量设置截止日期">
              <DatePicker
                placeholder="截止日期"
                style={{ width: 140 }}
                onChange={(_, dateString) => onEndDateChange?.(dateString as string || null)}
              />
            </Tooltip>
          </>
        )}

        <Button
          danger
          icon={<DeleteOutlined />}
          onClick={onDelete}
          loading={isDeleting}
        >
          批量删除
        </Button>

        <Tooltip title="取消选择">
          <Button
            icon={<CloseOutlined />}
            onClick={onClearSelection}
            size="small"
            type="text"
          />
        </Tooltip>
      </Space>
    </Card>
  );
};

export default BatchOperationsBar;
