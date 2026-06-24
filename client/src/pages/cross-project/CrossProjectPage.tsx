import { type FC, useState } from 'react';
import { Tabs } from 'antd';
import CrossProjectKanban from './CrossProjectKanban';
import CrossProjectGantt from './CrossProjectGantt';

const CrossProjectPage: FC = () => {
  const [activeTab, setActiveTab] = useState('kanban');

  return (
    <div style={{ padding: 0 }}>
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'kanban', label: '跨项目看板', children: <CrossProjectKanban /> },
          { key: 'gantt', label: '跨项目甘特图', children: <CrossProjectGantt /> },
        ]}
      />
    </div>
  );
};

export default CrossProjectPage;
