import { useMemo, useRef, useEffect, type FC } from 'react';
import { Empty, Skeleton } from 'antd';

const STATUS_CONFIG: Record<string, { color: string }> = {
  pending: { color: '#8c8c8c' },
  in_progress: { color: '#0891b2' },
  completed: { color: '#52c41a' },
};

const PRIORITY_LABELS: Record<string, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

// 甘特图常量
const BAR_HEIGHT = 26;
const ROW_GAP = 8;
const LEFT_PADDING = 180;
const RIGHT_PADDING = 40;
const TOP_PADDING = 50;
const BOTTOM_PADDING = 20;
const MONTH_LABEL_HEIGHT = 24;

interface Props {
  milestones: MilestoneRecord[];
  onEdit: (m: MilestoneRecord) => void;
  loading?: boolean;
}

const MilestoneGantt: FC<Props> = ({ milestones, onEdit, loading = false }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // ===== 甘特图配置 =====
  const ganttConfig = useMemo(() => {
    if (milestones.length === 0) return null;

    // 计算时间范围（宽放前后15天）
    const today = dayjs();
    let minDate = today.subtract(15, 'day');
    let maxDate = today.add(15, 'day');

    milestones.forEach((m) => {
      // 使用 actualStartDate 或 createdAt 作为开始
      const start = m.actualStartDate ? dayjs(m.actualStartDate) : dayjs(m.createdAt);
      const end = m.dueDate ? dayjs(m.dueDate) : start.add(7, 'day');

      if (start.isBefore(minDate)) minDate = start;
      if (end.isAfter(maxDate)) maxDate = end;
    });

    // 再宽放 5 天
    minDate = minDate.subtract(5, 'day');
    maxDate = maxDate.add(5, 'day');

    const totalDays = maxDate.diff(minDate, 'day');
    const chartWidth = Math.max(400, totalDays * 30); // 每天30px
    const dayWidth = chartWidth / totalDays;

    // 生成月份标签
    const monthLabels: { label: string; x: number }[] = [];
    let cursor = minDate.startOf('month');
    while (cursor.isBefore(maxDate) || cursor.isSame(maxDate, 'day')) {
      const x = cursor.diff(minDate, 'day') * dayWidth;
      monthLabels.push({ label: cursor.format('YYYY年M月'), x });
      cursor = cursor.add(1, 'month');
    }

    // 今日线位置
    const todayX = today.diff(minDate, 'day') * dayWidth;

    return {
      minDate,
      maxDate,
      totalDays,
      chartWidth,
      dayWidth,
      monthLabels,
      todayX,
      totalHeight: milestones.length * (BAR_HEIGHT + ROW_GAP) + TOP_PADDING + BOTTOM_PADDING,
    };
  }, [milestones]);

  // 鼠标滚轮横向滚动
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  if (loading) {
    return (
      <div style={{ padding: 16 }}>
        <Skeleton active paragraph={{ rows: 1 }} title={false} />
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
    );
  }

  if (!ganttConfig || milestones.length === 0) {
    return <Empty description="没有里程碑数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  const { minDate, dayWidth, monthLabels, todayX, chartWidth, totalHeight } = ganttConfig;
  const svgWidth = LEFT_PADDING + chartWidth + RIGHT_PADDING;

  return (
    <div
      ref={scrollRef}
      style={{ overflowX: 'auto', width: '100%', userSelect: 'none', cursor: 'default' }}
      role="region"
      aria-label="里程碑甘特图"
    >
      <svg
        width={svgWidth}
        height={totalHeight}
        style={{ minWidth: '100%', fontFamily: 'inherit' }}
      >
        {/* 月份标签 */}
        {monthLabels.map((m) => (
          <text
            key={`month-${m.label}`}
            x={LEFT_PADDING + m.x + dayWidth * 2}
            y={20}
            fontSize={12}
            fill="#8c8c8c"
            fontWeight={500}
          >
            {m.label}
          </text>
        ))}

        {/* 月份分隔线 */}
        {monthLabels.map((m, i) => (
          <line
            key={`ml-${i}`}
            x1={LEFT_PADDING + m.x}
            y1={MONTH_LABEL_HEIGHT}
            x2={LEFT_PADDING + m.x}
            y2={totalHeight}
            stroke="#f0f0f0"
            strokeWidth={1}
            strokeDasharray="4 2"
          />
        ))}

        {/* 今日线 */}
        {todayX >= 0 && todayX <= chartWidth && (
          <>
            <line
              x1={LEFT_PADDING + todayX}
              y1={MONTH_LABEL_HEIGHT}
              x2={LEFT_PADDING + todayX}
              y2={totalHeight}
              stroke="#ff4d4f"
              strokeWidth={1.5}
              strokeDasharray="6 3"
            />
            <text
              x={LEFT_PADDING + todayX + 4}
              y={MONTH_LABEL_HEIGHT + MONTH_LABEL_HEIGHT / 2}
              fontSize={10}
              fill="#ff4d4f"
              fontWeight={600}
            >
              今天
            </text>
          </>
        )}

        {/* 左侧名称列 */}
        {milestones.map((m, index) => {
          const y = TOP_PADDING + index * (BAR_HEIGHT + ROW_GAP);
          const config = STATUS_CONFIG[m.status] || STATUS_CONFIG.pending;
          const isOverdue = m.isOverdue;

          // 裁剪名称以适应宽度
          const maxNameLength = 16;
          const displayName = m.name.length > maxNameLength 
            ? m.name.slice(0, maxNameLength - 2) + '...' 
            : m.name;

          return (
            <g
              key={`label-${m.id}`}
              style={{ cursor: 'pointer' }}
              onClick={() => onEdit(m)}
            >
              {/* 状态图标 - 使用简单的圆点代替 */}
              <circle
                cx={16}
                cy={y + BAR_HEIGHT / 2}
                r={4}
                fill={config.color}
              />
              {/* 名称文本 */}
              <text
                x={28}
                y={y + BAR_HEIGHT / 2 + 2}
                fontSize={12}
                fill={isOverdue ? '#ff4d4f' : '#262626'}
                fontWeight={m.status === 'in_progress' ? 500 : 400}
                textDecoration={m.status === 'completed' ? 'line-through' : undefined}
                dominantBaseline="middle"
              >
                {displayName}
              </text>
              {/* 过期警告 */}
              {isOverdue && (
                <text
                  x={28 + displayName.length * 6.5 + 4}
                  y={y + BAR_HEIGHT / 2 + 2}
                  fontSize={10}
                  fill="#ff4d4f"
                  dominantBaseline="middle"
                >
                  ⚠
                </text>
              )}
            </g>
          );
        })}

        {/* 里程碑条形 */}
        {milestones.map((m, index) => {
          const y = TOP_PADDING + index * (BAR_HEIGHT + ROW_GAP);

          const start = m.actualStartDate
            ? dayjs(m.actualStartDate)
            : dayjs(m.createdAt);
          const end = m.dueDate ? dayjs(m.dueDate) : start.add(7, 'day');

          const barX = start.diff(minDate, 'day') * dayWidth;
          const barW = Math.max(
            end.diff(start, 'day') * dayWidth,
            6,
          );

          const config = STATUS_CONFIG[m.status] || STATUS_CONFIG.pending;
          const isOverdue = m.isOverdue;
          const opacity = m.status === 'completed' ? 0.7 : 1;

          // 进度填充
          const progressFillX = barX;
          const progressFillW = Math.max(barW * (m.progress / 100), 0);

          return (
            <g
              key={m.id}
              style={{ cursor: 'pointer' }}
              onClick={() => onEdit(m)}
              role="button"
              aria-label={`里程碑甘特条: ${m.name}`}
            >
              <title>
                {m.name}
                {'\n'}状态: {m.status === 'completed' ? '已完成' : m.status === 'in_progress' ? '进行中' : '待开始'}
                {'\n'}开始: {start.format('YYYY-MM-DD')}
                {'\n'}截止: {end.format('YYYY-MM-DD')}
                {'\n'}进度: {m.progress}%
                {m.priority ? `\n优先级: ${PRIORITY_LABELS[m.priority] || m.priority}` : ''}
                {isOverdue ? '\n已过期' : ''}
              </title>
              {/* 背景条 */}
              <rect
                x={LEFT_PADDING + barX}
                y={y}
                width={barW}
                height={BAR_HEIGHT}
                rx={4}
                ry={4}
                fill={isOverdue ? '#fff2f0' : `${config.color}18`}
                stroke={isOverdue ? '#ff4d4f' : config.color}
                strokeWidth={1}
                opacity={opacity}
              />
              {/* 进度填充 */}
              {progressFillW > 0 && (
                <rect
                  x={LEFT_PADDING + progressFillX}
                  y={y + 2}
                  width={progressFillW - 4}
                  height={BAR_HEIGHT - 4}
                  rx={3}
                  ry={3}
                  fill={isOverdue ? '#ff4d4f' : config.color}
                  opacity={opacity * 0.6}
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default MilestoneGantt;
