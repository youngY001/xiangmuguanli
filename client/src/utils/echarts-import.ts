/**
 * ECharts 按需导入配置
 * 只引入项目实际使用的图表类型和组件，大幅减小 bundle 体积
 *
 * 通过 Vite alias 将 'echarts' 重定向到此文件，
 * 使 echarts-for-react 的 import * as echarts from 'echarts' 使用按需版本
 */
import * as echarts from 'echarts/core';

// 引入图表类型（仅项目实际使用的）
import { BarChart, LineChart, LinesChart, PieChart, GaugeChart, CustomChart } from 'echarts/charts';

// 引入组件（仅项目实际使用的）
import {
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  DatasetComponent,
  TransformComponent,
  DataZoomComponent,
  GraphicComponent,
  MarkLineComponent,
} from 'echarts/components';

// 引入渲染器
import { CanvasRenderer } from 'echarts/renderers';

// 注册所有需要的组件
echarts.use([
  BarChart,
  LineChart,
  LinesChart,
  PieChart,
  GaugeChart,
  CustomChart,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  DatasetComponent,
  TransformComponent,
  DataZoomComponent,
  GraphicComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

// 重新导出 echarts/core 的所有命名导出（init, use, dispose, getInstanceByDom 等）
// 确保 import * as echarts from 'echarts' 能获取完整的 API
export * from 'echarts/core';
export default echarts;
