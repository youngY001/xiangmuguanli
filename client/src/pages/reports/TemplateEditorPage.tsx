import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, Button, Popconfirm, Space, Typography, Input, Divider, Spin } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { toast } from 'sonner';
import { templateService } from '@/services/templates';
import { extractDataWithDefault } from '@/utils/apiHelpers';

const { Text } = Typography;

interface TemplateItem { id: string; name: string; content: string; type: string; }

const TemplateEditorPage = () => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['templates'],
    queryFn: () => templateService.list(),
    staleTime: 60000,
    gcTime: 300000,
  });

  const templates: TemplateItem[] = extractDataWithDefault(data, [] as TemplateItem[]);
  const selected = templates.find((t) => t.id === selectedId);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: '编辑模板内容...支持 {{projectName}} {{dateRange}} {{completionRate}} 等变量' }),
    ],
    content: selected?.content ? (() => { try { return JSON.parse(selected.content).body || ''; } catch { return selected.content || ''; } })() : '',
    editable: !!selectedId,
  });

  useEffect(() => {
    if (editor && selected) {
      try {
        const parsed = JSON.parse(selected.content);
        editor.commands.setContent(parsed.body || parsed || '');
      } catch {
        editor.commands.setContent(selected.content || '');
      }
    }
  }, [selectedId, selected, editor]);

  const createMutation = useMutation({
    mutationFn: () => templateService.create({ name: newName || '新模板', type: 'weekly', content: '{}' }),
    onSuccess: (res: any) => { toast.success('模板创建成功'); setSelectedId(res.data.data.id); setNewName(''); queryClient.invalidateQueries({ queryKey: ['templates'] }); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => templateService.delete(id),
    onSuccess: () => {
      toast.success('模板已删除');
      if (selectedId === selectedId) setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ['templates'] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const content = JSON.stringify({ body: editor?.getHTML() || '' });
      return templateService.update(selectedId!, { content });
    },
    onSuccess: () => toast.success('保存成功'),
    onError: () => toast.error('保存失败'),
  });

  return (
    <div style={{ padding: 24, display: 'flex', gap: 24, height: 'calc(100vh - 112px)' }}>
      <Card title="模板列表" style={{ width: 280 }} extra={
        <Space>
          <Input size="small" placeholder="模板名称" value={newName} onChange={(e) => setNewName(e.target.value)} style={{ width: 100 }} />
          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => createMutation.mutate()}>新建</Button>
        </Space>
      }>
        <Spin spinning={isLoading}>
          {templates.length === 0 ? (
            <div style={{ color: '#999', textAlign: 'center', padding: 20 }}>暂无模板</div>
          ) : (
            templates.map((item: any) => (
              <div
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                style={{
                  cursor: 'pointer',
                  background: selectedId === item.id ? '#e6f7ff' : 'transparent',
                  padding: '8px 12px',
                  borderRadius: 4,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                <Text strong={selectedId === item.id}>{item.name}</Text>
                <Popconfirm title="确定删除?" onConfirm={() => deleteMutation.mutate(item.id)}>
                  <DeleteOutlined style={{ color: '#ff4d4f', cursor: 'pointer' }} />
                </Popconfirm>
              </div>
            ))
          )}
        </Spin>
      </Card>

      <Card title={selected?.name || '选择模板编辑'} style={{ flex: 1 }}
        extra={selectedId && <Button type="primary" onClick={() => saveMutation.mutate()}>保存</Button>}
      >
        {!selectedId ? (
          <div style={{ color: '#999', textAlign: 'center', padding: 60 }}>请从左侧选择一个模板开始编辑</div>
        ) : (
          <>
            <div style={{ border: '1px solid #d9d9d9', borderRadius: 6, padding: 16, marginBottom: 12, minHeight: 300 }}>
              <EditorContent editor={editor} />
            </div>
            <Divider />
            <Text type="secondary">
              可用变量：<code>{'{{projectName}}'}</code> <code>{'{{dateRange}}'}</code> <code>{'{{completionRate}}'}</code>{' '}
              <code>{'{{totalTasks}}'}</code> <code>{'{{completedTasks}}'}</code> <code>{'{{overdueTasks}}'}</code>
            </Text>
          </>
        )}
      </Card>
    </div>
  );
};

export default TemplateEditorPage;