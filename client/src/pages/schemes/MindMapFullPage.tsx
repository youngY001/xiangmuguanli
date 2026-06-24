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

interface MindMapItem {
  id: string;
  name: string;
  description?: string;
  content: string;
  layout: string;
  theme: string;
  updatedAt: string;
}

interface SchemeBasic {
  id: string;
  title: string;
  status: string;
}

const MindMapEditor = lazy(() => import('./MindMapEditor'));

const MindMapFullPage: FC = () => {
  const { message } = App.useApp();
  const { schemeId, mindmapId } = useParams<{ schemeId: string; mindmapId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [lastSavedData, setLastSavedData] = useState<{ content: string; layout: string; theme: string } | null>(null);

  const fromReqId = searchParams.get('fromReq');
  const paramReadOnly = searchParams.get('readonly') === 'true';

  /* ---------- 查询方案信息 ---------- */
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

  /* ---------- 查询思维导图数据 ---------- */
  const { data: mindmap, isLoading: mmLoading } = useQuery({
    queryKey: ['mindmap', schemeId, mindmapId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<MindMapItem>>(`/api/schemes/${schemeId}/mindmaps/${mindmapId}`);
      return res.data.data;
    },
    enabled: !!schemeId && !!mindmapId,
  });

  /* ---------- 保存变更 ---------- */
  const saveMutation = useMutation({
    mutationFn: async (data: { content: string; layout: string; theme: string }) => {
      const res = await api.put(`/api/schemes/${schemeId}/mindmaps/${mindmapId}`, data);
      return res.data.data;
    },
    onSuccess: (savedData) => {
      message.success('思维导图已保存');
      setHasUnsaved(false);
      /* 使用 setQueryData 局部更新缓存，避免整个 query 重新拉取导致组件重渲染 */
      if (savedData && schemeId && mindmapId) {
        queryClient.setQueryData(['mindmap', schemeId, mindmapId], (old: MindMapItem | undefined) => {
          if (!old) return old;
          return { ...old, ...savedData, updatedAt: savedData.updatedAt || new Date().toISOString() };
        });
      }
      /* 只失效方案下的思维导图列表（用于方案详情页卡片显示） */
      queryClient.invalidateQueries({ queryKey: ['scheme-mindmaps', schemeId] });
    },
    onError: () => {
      message.error('保存失败');
    },
  });

  /* ---------- 保存回调 ---------- */
  const handleSave = useCallback(
    (data: { content: string; layout: string; theme: string }) => {
      setLastSavedData(data);
      setHasUnsaved(false);
      saveMutation.mutate(data);
    },
    [saveMutation],
  );

  /* ---------- 返回方案详情 ---------- */
  const handleBack = useCallback(() => {
    navigate(`/schemes/${schemeId}`);
  }, [navigate, schemeId]);

  /* ---------- 离开页面提示 ---------- */
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasUnsaved) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsaved]);

  const isLoading = schemeLoading || mmLoading;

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
      {/* ====== 顶部工具栏 ====== */}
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
            {mindmap?.name || '思维导图'}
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
                if (lastSavedData) {
                  saveMutation.mutate(lastSavedData);
                }
              }}
              loading={saveMutation.isPending}
            >
              保存
            </Button>
          )}
        </Space>
      </div>

      {/* ====== 编辑器区域 ====== */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
        }}
      >
        {isLoading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
            <Spin size="large" />
          </div>
        ) : mindmap ? (
          <Suspense
            fallback={
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Spin size="large" />
              </div>
            }
          >
            <MindMapEditor
              content={mindmap.content || '# 新建思维导图\n'}
              layout={mindmap.layout || 'tree'}
              theme={mindmap.theme || 'default'}
              onSave={handleSave}
              readOnly={readOnly}
            />
          </Suspense>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
            <Text style={{ color: '#78716c' }}>思维导图不存在或已被删除</Text>
          </div>
        )}
      </div>
    </div>
  );
};

export default MindMapFullPage;
