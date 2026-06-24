import { memo, type FC } from 'react';
import { Typography, Space, Tag } from 'antd';
import { ClockCircleOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

const { Text } = Typography;

const DateRangeDisplay: FC<{ startDate?: string; endDate?: string }> = memo(({ startDate, endDate }) => {
  if (!startDate && !endDate) {
    return <Text type="secondary" className="date-range-display__no-date">未设定时间</Text>;
  }
  const isOverdue = endDate && dayjs(endDate).isBefore(dayjs());
  return (
    <Space size={4} className="date-range-display">
      <ClockCircleOutlined className="date-range-display__icon" />
      <Text type="secondary">
        {startDate ? dayjs(startDate).format('YYYY/MM/DD') : '?'}
      </Text>
      <Text type="secondary">~</Text>
      <Text type="secondary">
        {endDate ? dayjs(endDate).format('YYYY/MM/DD') : '?'}
      </Text>
      {isOverdue && (
        <Tag color="error" className="date-range-display__overdue-tag" aria-label="已逾期">
          逾期
        </Tag>
      )}
    </Space>
  );
});

DateRangeDisplay.displayName = 'DateRangeDisplay';

export default DateRangeDisplay;
