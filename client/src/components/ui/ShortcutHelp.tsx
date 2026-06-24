import { type FC } from 'react';
import { Modal, Typography, Space, Tag, Divider, Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useState, useMemo } from 'react';

const { Title, Text, Paragraph } = Typography;

interface ShortcutHelpProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  description: string;
  category?: string;
}

const shortcutGroups: { title: string; icon: string; items: ShortcutItem[] }[] = [
  {
    title: '全局操作',
    icon: '⚡',
    items: [
      { keys: ['Ctrl', 'K'], description: '打开命令面板', category: '搜索' },
      { keys: ['Ctrl', 'N'], description: '快速创建任务', category: '创建' },
      { keys: ['Ctrl', 'Shift', 'N'], description: '快速创建需求', category: '创建' },
      { keys: ['Ctrl', 'R'], description: '刷新当前页面数据', category: '操作' },
      { keys: ['Ctrl', '/'], description: '显示快捷键帮助', category: '帮助' },
      { keys: ['Ctrl', 'B'], description: '返回上一页', category: '导航' },
      { keys: ['Ctrl', '\\'], description: '切换侧边栏折叠', category: '界面' },
      { keys: ['Ctrl', '.'], description: '切换命令面板', category: '界面' },
      { keys: ['Esc'], description: '关闭当前弹窗', category: '操作' },
    ],
  },
  {
    title: '仪表盘视图',
    icon: '📊',
    items: [
      { keys: ['Ctrl', '1'], description: '切换到个人视图' },
      { keys: ['Ctrl', '2'], description: '切换到组合视图' },
      { keys: ['Ctrl', '3'], description: '切换到自定义视图' },
    ],
  },
  {
    title: 'G 导航（按 G 后再按对应键）',
    icon: '🧭',
    items: [
      { keys: ['G', 'D'], description: '仪表盘' },
      { keys: ['G', 'T'], description: '任务看板' },
      { keys: ['G', 'P'], description: '项目列表' },
      { keys: ['G', 'R'], description: '需求管理' },
      { keys: ['G', 'S'], description: 'Sprint 管理' },
      { keys: ['G', 'C'], description: '日程' },
      { keys: ['G', 'N'], description: '通知中心' },
      { keys: ['G', 'A'], description: '数据分析' },
      { keys: ['G', 'W'], description: 'Wiki 文档' },
      { keys: ['G', 'B'], description: '缺陷管理' },
      { keys: ['G', 'E'], description: 'Epic 管理' },
      { keys: ['G', 'M'], description: '里程碑' },
      { keys: ['G', 'F'], description: '文件管理' },
      { keys: ['G', 'L'], description: '日报汇报' },
      { keys: ['G', 'O'], description: '审批中心' },
      { keys: ['G', 'K'], description: '方案管理' },
      { keys: ['G', 'Z'], description: '禅道迁移' },
    ],
  },
  {
    title: '搜索与导航',
    icon: '🔍',
    items: [
      { keys: ['Ctrl', 'Shift', 'F'], description: '聚焦当前页面搜索框' },
      { keys: ['Tab'], description: '在表单字段间切换' },
    ],
  },
];

const ShortcutHelp: FC<ShortcutHelpProps> = ({ open, onClose }) => {
  const [search, setSearch] = useState('');

  const filteredGroups = useMemo(() => {
    if (!search.trim()) return shortcutGroups;
    const q = search.toLowerCase().trim();
    return shortcutGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.description.toLowerCase().includes(q) ||
            item.keys.some((k) => k.toLowerCase().includes(q)) ||
            (item.category && item.category.toLowerCase().includes(q)),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [search]);

  return (
    <Modal
      title={null}
      open={open}
      onCancel={onClose}
      footer={null}
      width={600}
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      <div style={{ padding: '20px 24px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <span style={{ fontSize: 22 }}>⌨️</span>
          <Title level={4} style={{ margin: 0 }}>键盘快捷键</Title>
        </div>
        <Input
          prefix={<SearchOutlined style={{ color: '#8c8c8c' }} />}
          placeholder="搜索快捷键..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
          style={{ marginBottom: 16 }}
        />
      </div>

      <div style={{ padding: '0 24px 24px', maxHeight: 480, overflowY: 'auto' }}>
        {filteredGroups.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 0' }}>
            <Text type="secondary">没有匹配的快捷键</Text>
          </div>
        ) : (
          filteredGroups.map((group, idx) => (
            <div key={group.title} style={{ marginBottom: idx < filteredGroups.length - 1 ? 20 : 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <span style={{ fontSize: 14 }}>{group.icon}</span>
                <Text strong style={{ fontSize: 13, color: '#595959' }}>{group.title}</Text>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px' }}>
                {group.items.map((item) => (
                  <div
                    key={item.description}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '4px 8px',
                      borderRadius: 6,
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f5f5'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <Text style={{ fontSize: 13, flex: 1, minWidth: 0 }} ellipsis>
                      {item.description}
                    </Text>
                    <Space size={2} style={{ flexShrink: 0, marginLeft: 8 }}>
                      {item.keys.map((key, keyIdx) => (
                        <span key={keyIdx}>
                          <Tag
                            className="bg-subtle"
                            style={{
                              fontFamily: 'monospace',
                              fontSize: 11,
                              padding: '0 5px',
                              lineHeight: '18px',
                              border: '1px solid #d9d9d9',
                              borderRadius: 4,
                              margin: 0,
                            }}
                          >
                            {key}
                          </Tag>
                          {keyIdx < item.keys.length - 1 && (
                            <Text type="secondary" style={{ margin: '0 1px', fontSize: 10 }}>
                              +
                            </Text>
                          )}
                        </span>
                      ))}
                    </Space>
                  </div>
                ))}
              </div>
              {idx < filteredGroups.length - 1 && <Divider style={{ marginTop: 12, marginRight: 0, marginBottom: 12, marginLeft: 0 }} />}
            </div>
          ))
        )}
      </div>

      <div style={{ padding: '0 24px 16px' }}>
        <Divider style={{ marginTop: 0, marginRight: 0, marginBottom: 12, marginLeft: 0 }} />
        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
          💡 Mac 用户使用 Cmd 代替 Ctrl。G 导航需在 1.5 秒内连续按键，且仅在非输入状态下生效。
        </Paragraph>
      </div>
    </Modal>
  );
};

export default ShortcutHelp;
