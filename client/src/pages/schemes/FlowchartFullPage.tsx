import { useState, useCallback, useEffect, lazy, Suspense, type FC } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Space, Spin, Typography, App } from 'antd';
import {
  ArrowLeftOutlined,
  SaveOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';

const { Text } = Typography;

interface FlowchartItem {
  id: string;
  name: string;
  description?: string;
  nodesData?: string;
  edgesData?: string;
  updatedAt: string;
}

interface SchemeBasic {
  id: string;
  title: string;
  status: string;
}

const FlowchartEditor = lazy(() => import('./FlowchartEditor'));

const FlowchartFullPage: FC = () => {
  const { message } = App.useApp();
  const { schemeId, flowchartId } = useParams<{ schemeId: string; flowchartId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [lastSavedNodes, setLastSavedNodes] = useState('');
  const [lastSavedEdges, setLastSavedEdges] = useState('');

  const fromReqId = searchParams.get('fromReq');
  const paramReadOnly = searchParams.get('readonly') === 'true';

  const { data: scheme, isLoading: schemeLoading } = useQuery({
    queryKey: ['scheme', schemeId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<SchemeBasic>>(`/api/schemes/${schemeId}`);
      return res.data.data;
    },
    enabled: !!schemeId,
  });

  // 只读条件：URL参数指定 或 方案已通过
  const readOnly = paramReadOnly || scheme?.status === 'approved';

  const { data: flowchart, isLoading: fcLoading } = useQuery({
    queryKey: ['flowchart', schemeId, flowchartId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<FlowchartItem[]>>(`/api/schemes/${schemeId}/flowcharts`);
      const list = res.data.data || [];
      return list.find((f) => f.id === flowchartId) || null;
    },
    enabled: !!schemeId && !!flowchartId,
  });

  const saveMutation = useMutation({
    mutationFn: async (data: { nodesData: string; edgesData: string }) => {
      const res = await api.put(`/api/schemes/${schemeId}/flowcharts/${flowchartId}`, data);
      return res.data.data;
    },
    onSuccess: (savedData) => {
      message.success('流程图已保存');
      setHasUnsaved(false);
      /* 使用 setQueryData 局部更新缓存，避免整个 query 重新拉取导致编辑器重置 */
      if (savedData && schemeId && flowchartId) {
        queryClient.setQueryData(['flowchart', schemeId, flowchartId], (old: FlowchartItem | null | undefined) => {
          if (!old) return old;
          return { ...old, ...savedData, updatedAt: savedData.updatedAt || new Date().toISOString() };
        });
      }
      /* 只失效方案下的流程图列表（用于方案详情页卡片显示） */
      queryClient.invalidateQueries({ queryKey: ['scheme-flowcharts', schemeId] });
    },
    onError: () => {
      message.error('保存失败');
    },
  });

  const handleSave = useCallback(
    (nodes: string, edges: string) => {
      setLastSavedNodes(nodes);
      setLastSavedEdges(edges);
      setHasUnsaved(false);
      saveMutation.mutate({ nodesData: nodes, edgesData: edges });
    },
    [saveMutation],
  );

  const handleBack = useCallback(() => {
    navigate(`/schemes/${schemeId}`);
  }, [navigate, schemeId]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasUnsaved) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsaved]);

  const isLoading = schemeLoading || fcLoading;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: '#0c0a09',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          height: 48,
          background: 'linear-gradient(135deg, #0c0a09, #1c1917)',
          borderBottom: '1px solid #334155',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 16px',
          flexShrink: 0,
        }}
      >
        <Space>
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={handleBack}
            style={{ color: '#a8a29e' }}
          >
            返回方案
          </Button>
          <div style={{ width: 1, height: 24, background: '#334155' }} />
          {fromReqId && (
            <>
              <Button
                type="text"
                icon={<RollbackOutlined />}
                onClick={() => navigate(-1)}
                style={{ color: '#22d3ee', fontSize: 13 }}
              >
                返回需求
              </Button>
              <div style={{ width: 1, height: 24, background: '#334155' }} />
            </>
          )}
          <Text style={{ color: '#e2e8f0', fontWeight: 600, fontSize: 15 }}>
            {flowchart?.name || '流程图'}
          </Text>
          {scheme && (
            <Text style={{ color: '#78716c', fontSize: 12 }}>
              ({scheme.title})
            </Text>
          )}
          {hasUnsaved && (
            <Text style={{ color: '#d97706', fontSize: 12 }}>● 未保存</Text>
          )}
        </Space>
        <Space size={8}>
          {!readOnly && (
            <Button
              type="primary"
              size="small"
              icon={<SaveOutlined />}
              onClick={() => {
                if (lastSavedNodes && lastSavedEdges) {
                  saveMutation.mutate({ nodesData: lastSavedNodes, edgesData: lastSavedEdges });
                }
              }}
              loading={saveMutation.isPending}
            >
              保存
            </Button>
          )}
        </Space>
      </div>
      <div style={{ flex: 1 }}>
        {isLoading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
            <Spin size="large" />
          </div>
        ) : flowchart ? (
          <Suspense
            fallback={
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Spin size="large" />
              </div>
            }
          >
            <FlowchartEditor
              nodesData={flowchart.nodesData || '[]'}
              edgesData={flowchart.edgesData || '[]'}
              onSave={handleSave}
              readOnly={readOnly}
            />
          </Suspense>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
            <Text style={{ color: '#78716c' }}>流程图不存在或已被删除</Text>
          </div>
        )}
      </div>
    </div>
  );
};

export default FlowchartFullPage;
