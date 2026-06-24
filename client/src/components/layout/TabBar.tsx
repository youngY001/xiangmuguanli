import { type FC, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Tabs, Dropdown, type MenuProps } from 'antd';
import useTabStore from '@/stores/tabStore';

const TabBar: FC = () => {
  const { tabs, activeKey, removeTab, setActiveKey, removeOtherTabs, removeRightTabs, removeAllTabs } = useTabStore();
  const navigate = useNavigate();
  const [_contextMenuTabKey, setContextMenuTabKey] = useState<string | null>(null);

  const handleChange = useCallback((key: string) => {
    setActiveKey(key);
    navigate(key);
  }, [navigate, setActiveKey]);

  const handleEdit = useCallback((key: any, action: 'add' | 'remove') => {
    if (action === 'remove' && typeof key === 'string') {
      const { activeKey: currentActive } = useTabStore.getState();
      const idx = useTabStore.getState().tabs.findIndex(t => t.key === key);
      removeTab(key);
      if (currentActive === key) {
        const newTabs = useTabStore.getState().tabs;
        const newKey = newTabs[Math.min(idx, newTabs.length - 1)]?.key || '/';
        navigate(newKey);
      }
    }
  }, [removeTab, navigate]);

  const getContextMenuItems = (tabKey: string): MenuProps['items'] => [
    { key: 'close', label: '关闭', disabled: tabKey === '/', onClick: () => handleEdit(tabKey, 'remove') },
    { key: 'closeOthers', label: '关闭其他', onClick: () => removeOtherTabs(tabKey) },
    { key: 'closeRight', label: '关闭右侧', onClick: () => removeRightTabs(tabKey) },
    { key: 'closeAll', label: '关闭所有', onClick: () => { removeAllTabs(); navigate('/'); } },
  ];

  const renderTabBar = (props: any, DefaultTabBar: any) => (
    <DefaultTabBar {...props}>
      {(node: any) => {
        const tabKey = node.key;
        return (
          <Dropdown
            key={tabKey}
            menu={{ items: getContextMenuItems(tabKey) }}
            trigger={['contextMenu']}
            onOpenChange={(open) => {
              if (open) setContextMenuTabKey(tabKey);
            }}
          >
            {node}
          </Dropdown>
        );
      }}
    </DefaultTabBar>
  );

  return (
    <div style={{
      background: 'var(--color-bg-container, #fff)',
      borderBottom: '1px solid var(--color-border, #f0f0f0)',
      padding: '0 16px',
    }}>
      <Tabs
        activeKey={activeKey}
        onChange={handleChange}
        type="editable-card"
        hideAdd
        onEdit={handleEdit}
        size="small"
        items={tabs.map(tab => ({
          key: tab.key,
          label: tab.title,
          closable: tab.closable,
        }))}
        style={{ marginBottom: 0 }}
        renderTabBar={renderTabBar}
      />
    </div>
  );
};

export default TabBar;
