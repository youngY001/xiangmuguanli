import { useState, useEffect, type FC } from 'react';
import { Input, Select, DatePicker, Space, Button, Row, Col } from 'antd';
import { SearchOutlined, FilterOutlined, ClearOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { User, TagItem } from '../types';

const { RangePicker } = DatePicker;

export interface FilterValues {
  searchText: string;
  assigneeIds: string[];
  tagIds: string[];
  dateRange: [dayjs.Dayjs, dayjs.Dayjs] | null;
  priority: string | undefined;
  status: string[];
}

interface FilterBarProps {
  filterValues: FilterValues;
  onChange: (values: FilterValues) => void;
  users: User[];
  tags: TagItem[];
  onReset: () => void;
}

const PRIORITY_OPTIONS = [
  { label: '全部优先级', value: undefined },
  { label: '紧急', value: 'critical' },
  { label: '高', value: 'high' },
  { label: '中', value: 'medium' },
  { label: '低', value: 'low' },
];

const STATUS_OPTIONS = [
  { label: '待办', value: 'todo' },
  { label: '进行中', value: 'in_progress' },
  { label: '已完成', value: 'done' },
  { label: '已阻塞', value: 'blocked' },
  { label: '待审核', value: 'pending_review' },
];

const FilterBar: FC<FilterBarProps> = ({ filterValues, onChange, users, tags, onReset }) => {
  const [localSearch, setLocalSearch] = useState(filterValues.searchText);

  // 搜索防抖 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch !== filterValues.searchText) {
        onChange({ ...filterValues, searchText: localSearch });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  // 同步外部搜索值
  useEffect(() => {
    setLocalSearch(filterValues.searchText);
  }, [filterValues.searchText]);

  const hasFilters =
    filterValues.assigneeIds.length > 0 ||
    filterValues.tagIds.length > 0 ||
    filterValues.dateRange !== null ||
    filterValues.priority !== undefined ||
    filterValues.status.length > 0;

  return (
    <div className="filter-bar-container">
      <Row gutter={[12, 12]} align="middle">
        <Col xs={24} sm={12} md={6}>
          <Input
            placeholder="搜索任务标题..."
            prefix={<SearchOutlined />}
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            allowClear
            onClear={() => onChange({ ...filterValues, searchText: '' })}
          />
        </Col>
        <Col xs={12} sm={6} md={4}>
          <Select
            placeholder="指派人筛选"
            mode="multiple"
            maxTagCount={1}
            style={{ width: '100%' }}
            value={filterValues.assigneeIds}
            onChange={(val) => onChange({ ...filterValues, assigneeIds: val })}
            options={users.map((u) => ({ label: u.username, value: u.id }))}
            allowClear
          />
        </Col>
        <Col xs={12} sm={6} md={4}>
          <Select
            placeholder="标签筛选"
            mode="multiple"
            maxTagCount={1}
            style={{ width: '100%' }}
            value={filterValues.tagIds}
            onChange={(val) => onChange({ ...filterValues, tagIds: val })}
            options={tags.map((t) => ({ label: t.name, value: t.id }))}
            allowClear
          />
        </Col>
        <Col xs={12} sm={6} md={3}>
          <Select
            placeholder="优先级"
            style={{ width: '100%' }}
            value={filterValues.priority}
            onChange={(val) => onChange({ ...filterValues, priority: val })}
            options={PRIORITY_OPTIONS}
            allowClear
          />
        </Col>
        <Col xs={12} sm={6} md={3}>
          <Select
            placeholder="状态筛选"
            mode="multiple"
            maxTagCount={1}
            style={{ width: '100%' }}
            value={filterValues.status}
            onChange={(val) => onChange({ ...filterValues, status: val })}
            options={STATUS_OPTIONS}
            allowClear
          />
        </Col>
        <Col xs={12} sm={6} md={3}>
          <RangePicker
            style={{ width: '100%' }}
            value={filterValues.dateRange as any}
            onChange={(dates) => onChange({ ...filterValues, dateRange: dates as any })}
            placeholder={['开始日期', '结束日期']}
            size="middle"
          />
        </Col>
        <Col xs={24} sm={12} md={4}>
          <Space>
            {hasFilters && (
              <Button icon={<ClearOutlined />} size="small" onClick={onReset}>
                重置筛选
              </Button>
            )}
            <span style={{ fontSize: 12, color: '#8c8c8c' }}>
              <FilterOutlined /> {hasFilters ? '筛选中' : ''}
            </span>
          </Space>
        </Col>
      </Row>
    </div>
  );
};

export default FilterBar;