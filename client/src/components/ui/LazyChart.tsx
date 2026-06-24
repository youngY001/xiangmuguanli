/** ========================================
 *  LazyChart - 懒加载图表组件
 *  配合 Suspense 实现 ECharts 代码分割
 * ======================================== */

import React, { Suspense } from 'react';
import { Skeleton } from 'antd';
import echarts from '@/utils/echarts-import';

const ReactEChartsLazy = React.lazy(() => import('echarts-for-react'));

interface LazyChartProps {
  option: object;
  style?: React.CSSProperties;
  height?: number;
  onEvents?: Record<string, (params: any) => void>;
  notMerge?: boolean;
  lazyUpdate?: boolean;
  className?: string;
  opts?: Record<string, any>;
  theme?: string;
}

const LazyChart: React.FC<LazyChartProps> = ({
  option,
  style,
  height,
  onEvents,
  notMerge,
  lazyUpdate,
  className,
  opts,
  theme,
}) => (
  <Suspense
    fallback={
      <div style={{ ...style, height: height || 320, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Skeleton active paragraph={{ rows: 4 }} title={{ width: '40%' }} />
      </div>
    }
  >
    <ReactEChartsLazy
      echarts={echarts}
      option={option}
      style={style || { height: height || 320 }}
      onEvents={onEvents}
      notMerge={notMerge}
      lazyUpdate={lazyUpdate}
      className={className}
      opts={opts}
      theme={theme}
    />
  </Suspense>
);

export default LazyChart;
