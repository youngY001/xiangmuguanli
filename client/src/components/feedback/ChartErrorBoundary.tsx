/** ========================================
 *  ChartErrorBoundary - 图表错误边界
 *  捕获图表渲染异常，提供友好的降级 UI
 * ======================================== */

import { Component, type ReactNode, type ErrorInfo } from 'react';
import { Empty, Button, Space, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';

const { Text } = Typography;

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onRetry?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ChartErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ChartErrorBoundary] 图表渲染异常:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    this.props.onRetry?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Space style={{ flexDirection: 'column' }} size={4}>
              <Text>图表加载失败</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {this.state.error?.message || '未知错误'}
              </Text>
            </Space>
          }
        >
          <Button
            type="primary"
            size="small"
            icon={<ReloadOutlined />}
            onClick={this.handleRetry}
          >
            重试
          </Button>
        </Empty>
      );
    }

    return this.props.children;
  }
}

export default ChartErrorBoundary;
