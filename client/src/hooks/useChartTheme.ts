import { useMemo } from 'react';
import useThemeStore from '@/stores/themeStore';

export function useChartTheme() {
  const theme = useThemeStore((s) => s.theme);
  const isDark = theme === 'dark';

  const chartTheme = useMemo(() => {
    if (!isDark) return undefined;

    return {
      color: ['#0891b2', '#9333ea', '#10b981', '#d97706', '#ef4444', '#06b6d4', '#ec4899', '#6366f1'],
      backgroundColor: 'transparent',
      textStyle: { color: 'rgba(255, 255, 255, 0.85)' },
      title: { textStyle: { color: 'rgba(255, 255, 255, 0.85)' }, subtextStyle: { color: 'rgba(255, 255, 255, 0.65)' } },
      line: { itemStyle: { borderWidth: 1 }, lineStyle: { width: 2 }, symbolSize: 6, symbol: 'circle' },
      radar: { name: { textStyle: { color: 'rgba(255, 255, 255, 0.85)' } } },
      categoryAxis: { axisLine: { lineStyle: { color: '#434343' } }, axisTick: { lineStyle: { color: '#434343' } }, axisLabel: { color: 'rgba(255, 255, 255, 0.65)' }, splitLine: { lineStyle: { color: '#303030' } } },
      valueAxis: { axisLine: { lineStyle: { color: '#434343' } }, axisTick: { lineStyle: { color: '#434343' } }, axisLabel: { color: 'rgba(255, 255, 255, 0.65)' }, splitLine: { lineStyle: { color: '#303030' } } },
      legend: { textStyle: { color: 'rgba(255, 255, 255, 0.85)' } },
      tooltip: { backgroundColor: '#262626', borderColor: '#434343', textStyle: { color: 'rgba(255, 255, 255, 0.85)' } },
    };
  }, [isDark]);

  return { isDark, chartTheme };
}
