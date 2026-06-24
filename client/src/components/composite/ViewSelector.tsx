import { type FC, useState } from 'react';
import { Select, Button, Modal, Input, Switch, Tooltip, Space } from 'antd';
import { SaveOutlined, ShareAltOutlined, DeleteOutlined, StarFilled } from '@ant-design/icons';
import { useSavedView } from '@/hooks/useSavedView';

interface ViewSelectorProps {
  entityType: string;
  projectId?: string;
  currentConfig: Record<string, unknown>;
  onApplyView: (config: Record<string, unknown>) => void;
}

const ViewSelector: FC<ViewSelectorProps> = ({ entityType, projectId, currentConfig, onApplyView }) => {
  const { views, activeView, saveView, deleteView, setActiveViewId } = useSavedView(entityType, projectId);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [viewName, setViewName] = useState('');
  const [isShared, setIsShared] = useState(false);

  const handleSave = () => {
    if (!viewName.trim()) return;
    saveView(viewName.trim(), currentConfig, isShared);
    setSaveModalOpen(false);
    setViewName('');
    setIsShared(false);
  };

  const handleSelect = (viewId: string) => {
    const view = views.find(v => v.id === viewId);
    if (view) {
      setActiveViewId(viewId);
      try {
        const config = JSON.parse(view.viewConfig);
        onApplyView(config);
      } catch {
        // viewConfig 格式异常时忽略，保留当前视图配置
        console.warn('解析视图配置失败，viewConfig 格式可能异常');
      }
    }
  };

  return (
    <>
      <Space size={4}>
        <Select
          value={activeView?.id}
          placeholder="选择视图"
          onChange={handleSelect}
          allowClear
          onClear={() => setActiveViewId(null)}
          style={{ minWidth: 160 }}
          options={views.map(v => ({
            value: v.id,
            label: (
              <span>
                {v.isDefault && <StarFilled style={{ color: '#faad14', marginRight: 4 }} />}
                {v.isShared && <ShareAltOutlined style={{ marginRight: 4 }} />}
                {v.name}
              </span>
            ),
          }))}
          popupRender={(menu) => (
            <div>
              {menu}
              {views.length > 0 && <div style={{ borderTop: '1px solid #f0f0f0', padding: '4px 8px' }}>
                {views.filter(v => v.userId === (views[0]?.userId)).map(v => (
                  <div
                    key={v.id}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 0' }}
                  >
                    <span style={{ fontSize: 12, color: '#8c8c8c' }}>{v.name}</span>
                    <Button
                      type="text"
                      size="small"
                      icon={<DeleteOutlined />}
                      danger
                      onClick={(e) => { e.stopPropagation(); deleteView(v.id); }}
                      style={{ minWidth: 20, height: 20, fontSize: 11 }}
                    />
                  </div>
                ))}
              </div>}
            </div>
          )}
        />
        <Tooltip title="保存当前筛选为视图">
          <Button icon={<SaveOutlined />} size="small" onClick={() => setSaveModalOpen(true)} />
        </Tooltip>
      </Space>

      <Modal
        title="保存视图"
        open={saveModalOpen}
        onOk={handleSave}
        onCancel={() => { setSaveModalOpen(false); setViewName(''); setIsShared(false); }}
        okButtonProps={{ disabled: !viewName.trim() }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '16px 0' }}>
          <Input placeholder="视图名称" value={viewName} onChange={e => setViewName(e.target.value)} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Switch checked={isShared} onChange={setIsShared} />
            <span>共享给团队成员</span>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default ViewSelector;
