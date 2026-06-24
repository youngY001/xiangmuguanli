/** ========================================
 *  SystemPageLayout - 系统类页面固定高度布局容器
 *
 *  特性：
 *  - 100% 占满可用视口高度（配合 MainLayout flex 布局）
 *  - 内容超出时在内部显示垂直滚动条
 *  - 自定义滚动条样式
 *  - 统一的标题区域 + 内容区域结构
 * ======================================== */

import { type FC, type ReactNode } from 'react';
import { Typography, Divider, Space } from 'antd';

const { Title, Text } = Typography;

interface SystemPageLayoutProps {
  /** 页面标题 */
  title: string;
  /** 页面副标题（可选） */
  subtitle?: string;
  /** 标题图标（可选） */
  icon?: ReactNode;
  /** 标题右侧操作区（可选） */
  extra?: ReactNode;
  /** 主内容区域 */
  children: ReactNode;
  /** 自定义类名 */
  className?: string;
  /** 自定义样式 */
  style?: React.CSSProperties;
  /** 标题区域下方是否显示分割线 */
  showDivider?: boolean;
  /** 内容区域自定义内边距 */
  contentPadding?: string | number;
}

const SystemPageLayout: FC<SystemPageLayoutProps> = ({
  title,
  subtitle,
  icon,
  extra,
  children,
  className = '',
  style,
  showDivider = true,
  contentPadding = '0 0 16px 0',
}) => (
  <div
    className={`system-page-layout ${className}`.trim()}
    style={{
      display: 'flex',
      flexDirection: 'column',
      flex: 1,
      minHeight: 0,
      ...style,
    }}
  >
    {/* 标题区域 - 固定不滚动 */}
    <div
      className="system-page-header"
      style={{
        flexShrink: 0,
        padding: '0 4px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Space align="baseline" size={12}>
            {icon && <span style={{ fontSize: 20, color: '#0891b2' }}>{icon}</span>}
            <Title level={4} style={{ margin: 0, fontWeight: 600 }}>
              {title}
            </Title>
            {subtitle && (
              <Text type="secondary" style={{ fontSize: 14 }}>
                {subtitle}
              </Text>
            )}
          </Space>
        </div>
        {extra && <div style={{ flexShrink: 0 }}>{extra}</div>}
      </div>
      {showDivider && <Divider style={{ marginTop: 12, marginRight: 0, marginBottom: 16, marginLeft: 0 }} />}
    </div>

    {/* 内容区域 - 可滚动 */}
    <div
      className="system-page-content"
      style={{
        flex: 1,
        overflowY: 'auto',
        overflowX: 'hidden',
        minHeight: 0,
        padding: contentPadding,
      }}
    >
      {children}
    </div>
  </div>
);

export default SystemPageLayout;