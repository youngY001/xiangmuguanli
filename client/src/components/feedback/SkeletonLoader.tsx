import { type FC } from 'react';
import { Card, Row, Col, Space } from 'antd';

const shimmerStyle = {
  background: 'linear-gradient(90deg, #f0f0f0 25%, #e8e8e8 50%, #f0f0f0 75%)',
  backgroundSize: '200% 100%',
  animation: 'skeletonShimmer 1.5s ease-in-out infinite',
};

const shimmerCSS = `
@keyframes skeletonShimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
@keyframes pulseGlow {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
}
`;

export const PageLoading: FC = () => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      flexDirection: 'column',
      gap: 20,
      position: 'relative',
    }}
  >
    <style>{shimmerCSS}</style>
    <div style={{
      width: 48,
      height: 48,
      borderRadius: 12,
      background: 'linear-gradient(135deg, #0891b2, #9333ea)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 4px 16px rgba(8, 145, 178, 0.3)',
      animation: 'pulseGlow 2s ease-in-out infinite',
    }}>
      <span style={{ color: '#fff', fontWeight: 800, fontSize: 22 }}>P</span>
    </div>
    <div style={{ width: 120, height: 10, borderRadius: 5, ...shimmerStyle }} />
    <span style={{ color: '#a8a29e', fontSize: 13, marginTop: -4 }}>正在加载...</span>
  </div>
);

interface PageSkeletonProps {
  statCards?: number;
  table?: boolean;
  tableRows?: number;
  chart?: boolean;
  chartHeight?: number;
}

const StatCardSkeleton: FC = () => (
  <Card size="small" style={{ borderRadius: 10, overflow: 'hidden' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
      <div style={{
        width: 42,
        height: 42,
        borderRadius: 10,
        background: 'linear-gradient(135deg, rgba(8, 145, 178, 0.08), rgba(147, 51, 234, 0.06))',
        flexShrink: 0,
      }} />
      <div style={{ flex: 1 }}>
        <div style={{ width: '60%', height: 9, borderRadius: 5, marginBottom: 8, ...shimmerStyle }} />
        <div style={{ width: '40%', height: 7, borderRadius: 4, ...shimmerStyle }} />
      </div>
    </div>
  </Card>
);

const TableRowSkeleton: FC = () => (
  <div style={{
    display: 'flex',
    alignItems: 'center',
    padding: '12px 16px',
    borderBottom: '1px solid #f0f0f0',
    gap: 16,
  }}>
    <div style={{ width: 32, height: 32, borderRadius: 8, ...shimmerStyle, flexShrink: 0 }} />
    {['30%', '22%', '18%', '15%', '15%'].map((w, i) => (
      <div key={i} style={{ width: w, height: 10, borderRadius: 5, ...shimmerStyle, flex: i === 0 ? 'none' : 1, minWidth: 60 }} />
    ))}
  </div>
);

export const PageSkeleton: FC<PageSkeletonProps> = ({
  statCards = 0,
  table = true,
  tableRows = 8,
  chart = false,
  chartHeight = 300,
}) => (
  <>
    <style>{shimmerCSS}</style>
    <div style={{ padding: '0 0 24px' }}>
      {statCards > 0 && (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          {Array.from({ length: statCards }).map((_, i) => (
            <Col key={i} xs={12} sm={6}>
              <StatCardSkeleton />
            </Col>
          ))}
        </Row>
      )}

      {chart && (
        <Card style={{ marginBottom: 16, borderRadius: 10 }}>
          <div style={{ width: '30%', height: 11, borderRadius: 5, marginBottom: 16, ...shimmerStyle }} />
          <div style={{ width: '100%', height: chartHeight, borderRadius: 8, ...shimmerStyle }} />
        </Card>
      )}

      {table && (
        <Card style={{ borderRadius: 10, overflow: 'hidden' }}>
          <Space orientation="vertical" style={{ width: '100%' }} size={0}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
              <div style={{ width: 200, height: 34, borderRadius: 8, ...shimmerStyle }} />
            </div>
            <div style={{ padding: '10px 16px', borderBottom: '1px solid #f5f5f5' }}>
              <div style={{ width: '100%', height: 36, borderRadius: 6, ...shimmerStyle }} />
            </div>
            {Array.from({ length: tableRows }).map((_, i) => (
              <TableRowSkeleton key={i} />
            ))}
            <div style={{ padding: '16px', display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ width: 140, height: 28, borderRadius: 6, ...shimmerStyle }} />
              <div style={{ width: 200, height: 28, borderRadius: 6, ...shimmerStyle }} />
            </div>
          </Space>
        </Card>
      )}
    </div>
  </>
);
