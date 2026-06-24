/** ========================================
 *  MentionEditor - 提及编辑器
 *  支持 @提及用户的富文本编辑器
 * ======================================== */

import React, { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Mention from '@tiptap/extension-mention';
import { Avatar } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { ReactRenderer } from '@tiptap/react';
import tippy, { type Instance as TippyInstance } from 'tippy.js';
import type { SuggestionKeyDownProps } from '@tiptap/suggestion';
import 'tippy.js/dist/tippy.css';

interface MentionUser {
  id: string;
  username: string;
  avatar: string | null;
}

interface MentionEditorProps {
  value?: string;
  onChange?: (text: string) => void;
  placeholder?: string;
  style?: React.CSSProperties;
}

function extractPlainText(html: string): string {
  const div = document.createElement('div');
  div.innerHTML = html;
  div.querySelectorAll('[data-type="mention"]').forEach((el) => {
    const username = el.getAttribute('data-username') || '';
    const userId = el.getAttribute('data-id') || '';
    el.replaceWith(`@[${username}](${userId})`);
  });
  div.querySelectorAll('p').forEach((p) => {
    p.insertAdjacentText('beforeend', '\n');
  });
  div.querySelectorAll('br').forEach((br) => {
    br.replaceWith('\n');
  });
  return (div.textContent || '').replace(/\n+$/, '');
}

function escapeAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

interface MentionListProps {
  items: MentionUser[];
  command: (item: MentionUser) => void;
}

const MentionList: FC<MentionListProps> = ({ items, command }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);

  const selectItem = useCallback(
    (index: number) => {
      const item = items[index];
      if (item) {
        command(item);
      }
    },
    [items, command],
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [items]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev <= 0 ? items.length - 1 : prev - 1));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev >= items.length - 1 ? 0 : prev + 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        selectItem(selectedIndex);
      }
    };
    const container = document.querySelector('.mention-dropdown');
    if (container) {
      container.addEventListener('keydown', handleKeyDown as EventListener);
      return () => container.removeEventListener('keydown', handleKeyDown as EventListener);
    }
  }, [selectedIndex, selectItem, items]);

  if (items.length === 0) {
    return (
      <div className="mention-dropdown" style={{ padding: '8px 12px', color: '#999', fontSize: 13 }}>
        未找到用户
      </div>
    );
  }

  return (
    <div
      className="mention-dropdown"
      style={{
        background: '#fff',
        borderRadius: 6,
        boxShadow: '0 3px 12px rgba(0,0,0,0.12)',
        overflow: 'hidden',
        maxHeight: 240,
        overflowY: 'auto',
        minWidth: 180,
      }}
    >
      {items.map((item, index) => (
        <div
          key={item.id}
          className="mention-item"
          onClick={() => selectItem(index)}
          onMouseEnter={() => setSelectedIndex(index)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 12px',
            cursor: 'pointer',
            background: index === selectedIndex ? 'var(--color-bg-blue)' : 'transparent',
            transition: 'background 0.15s',
          }}
        >
          <Avatar size={28} src={item.avatar} icon={<UserOutlined />}>
            {item.username.charAt(0).toUpperCase()}
          </Avatar>
          <span style={{ fontSize: 14, color: '#333' }}>{item.username}</span>
        </div>
      ))}
    </div>
  );
};

let cachedUsers: MentionUser[] = [];
let fetchPromise: Promise<MentionUser[]> | null = null;

async function fetchUsers(): Promise<MentionUser[]> {
  if (cachedUsers.length > 0) return cachedUsers;
  if (fetchPromise) return fetchPromise;

  fetchPromise = (async () => {
    try {
      const { default: api } = await import('@/services/api');
      const res = await api.get<{ success: boolean; data: MentionUser[] }>('/api/users');
      cachedUsers = res.data.data || [];
      return cachedUsers;
    } catch {
      fetchPromise = null;
      return [];
    }
  })();

  return fetchPromise;
}

const MentionEditor: FC<MentionEditorProps> = ({
  value = '',
  onChange,
  placeholder = '请输入内容...',
  style,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const isInitialMount = useRef(true);

  const initialContent = useCallback((htmlValue: string) => {
    if (!htmlValue) return '';
    return htmlValue.replace(
      /@\[([^\]]+)\]\(([\w-]+)\)/g,
      (_match, username: string, userId: string) => {
        const safeUsername = escapeAttr(username);
        const safeUserId = escapeAttr(userId);
        return `<span data-type="mention" data-id="${safeUserId}" data-username="${safeUsername}" contenteditable="false" style="color: #0891b2; font-weight: 500; cursor: pointer;">@${safeUsername}</span>`;
      },
    );
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, codeBlock: false }),
      Placeholder.configure({ placeholder }),
      Mention.configure({
        HTMLAttributes: { style: 'color: #0891b2; font-weight: 500; cursor: pointer;' },
        renderLabel({ node }) {
          return `@${node.attrs.username || node.attrs.id}`;
        },
        suggestion: {
          char: '@',
          items: async ({ query }) => {
            const users = await fetchUsers();
            if (!query) return users.slice(0, 10);
            const searchQuery = query.toLowerCase();
            return users
              .filter((u) => u.username.toLowerCase().includes(searchQuery))
              .slice(0, 10);
          },
          render: () => {
            let component: ReactRenderer | null = null;
            let popup: TippyInstance[] | null = null;

            return {
              onStart: (props) => {
                component = new ReactRenderer(MentionList, {
                  props,
                  editor: props.editor,
                });
                if (!props.clientRect) return;
                popup = tippy('body', {
                  getReferenceClientRect: props.clientRect as () => DOMRect,
                  appendTo: () => document.body,
                  content: component.element,
                  showOnCreate: true,
                  interactive: true,
                  trigger: 'manual',
                  placement: 'bottom-start',
                  maxWidth: 'none',
                });
              },
              onUpdate(props) {
                if (component) component.updateProps(props);
                if (!props.clientRect) return;
                if (popup && popup.length > 0) {
                  popup[0].setProps({
                    getReferenceClientRect: props.clientRect as () => DOMRect,
                  });
                }
              },
              onKeyDown(props: SuggestionKeyDownProps) {
                if (props.event.key === 'Escape') {
                  if (popup && popup.length > 0) popup[0].hide();
                  return true;
                }
                return false;
              },
              onExit() {
                if (popup && popup.length > 0) popup[0].destroy();
                if (component) component.destroy();
              },
            };
          },
        },
      }),
    ],
    content: initialContent(value),
    onUpdate: ({ editor: currentEditor }) => {
      const html = currentEditor.getHTML();
      const text = extractPlainText(html);
      onChange?.(text);
    },
    editorProps: {
      attributes: { style: 'outline: none; min-height: 100px; padding: 0;' },
    },
  });

  useEffect(() => {
    if (editor && isInitialMount.current && value) {
      editor.commands.setContent(initialContent(value));
      isInitialMount.current = false;
    }
  }, [editor, value, initialContent]);

  if (!editor) {
    return <div style={{ ...style, minHeight: 100 }} />;
  }

  const toolbarButtons = [
    {
      key: 'bold', label: '粗体', icon: 'B',
      action: () => editor.chain().focus().toggleBold().run(),
      isActive: () => editor.isActive('bold'),
    },
    {
      key: 'italic', label: '斜体', icon: 'I',
      action: () => editor.chain().focus().toggleItalic().run(),
      isActive: () => editor.isActive('italic'),
    },
    {
      key: 'heading', label: '标题', icon: 'H',
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      isActive: () => editor.isActive('heading'),
    },
    {
      key: 'codeBlock', label: '代码块', icon: '</>',
      action: () => editor.chain().focus().toggleCodeBlock().run(),
      isActive: () => editor.isActive('codeBlock'),
    },
    {
      key: 'bulletList', label: '无序列表', icon: '--',
      action: () => editor.chain().focus().toggleBulletList().run(),
      isActive: () => editor.isActive('bulletList'),
    },
    {
      key: 'orderedList', label: '有序列表', icon: '1.',
      action: () => editor.chain().focus().toggleOrderedList().run(),
      isActive: () => editor.isActive('orderedList'),
    },
  ];

  return (
    <div
      ref={containerRef}
      className="mention-editor-wrapper"
      style={{ border: '1px solid #d9d9d9', borderRadius: 6, transition: 'border-color 0.2s', ...style }}
      onFocus={() => {
        if (containerRef.current) {
          containerRef.current.style.borderColor = '#4096ff';
          containerRef.current.style.boxShadow = '0 0 0 2px rgba(5, 145, 255, 0.1)';
        }
      }}
      onBlur={() => {
        if (containerRef.current) {
          containerRef.current.style.borderColor = '#d9d9d9';
          containerRef.current.style.boxShadow = 'none';
        }
      }}
    >
      <div
        className="mention-editor-toolbar bg-subtle"
        style={{
          display: 'flex', gap: 2, padding: '6px 8px',
          borderBottom: '1px solid #f0f0f0',
          borderRadius: '6px 6px 0 0',
        }}
      >
        {toolbarButtons.map((btn) => (
          <button
            key={btn.key}
            type="button"
            title={btn.label}
            onMouseDown={(e) => { e.preventDefault(); btn.action(); }}
            style={{
              width: 32, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: 'none', borderRadius: 4,
              background: btn.isActive() ? 'var(--color-bg-blue)' : 'transparent',
              color: btn.isActive() ? '#0891b2' : '#595959',
              cursor: 'pointer', fontSize: 13,
              fontWeight: btn.key === 'bold' ? 700 : 400,
              fontStyle: btn.key === 'italic' ? 'italic' : 'normal',
              transition: 'all 0.15s',
            }}
          >
            {btn.icon}
          </button>
        ))}
      </div>
      <EditorContent editor={editor} style={{ padding: '8px 12px', minHeight: 100 }} />
    </div>
  );
};

export default MentionEditor;
export { extractPlainText };
