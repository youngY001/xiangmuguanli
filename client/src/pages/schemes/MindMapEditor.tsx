import {
  useState,
  useCallback,
  useRef,
  useEffect,
  useMemo,
  useDeferredValue,
  type FC,
  type ChangeEvent,
  type MouseEvent,
  type KeyboardEvent,
} from 'react';
import { Markmap, Transformer, toMarkdown } from 'markmap-plus';
import { Button, Space, Select, Tooltip, Dropdown, Typography, App, Tag, Badge, Modal } from 'antd';
import type { MenuProps } from 'antd';
import {
  ZoomInOutlined,
  ZoomOutOutlined,
  ExpandOutlined,
  SaveOutlined,
  DownloadOutlined,
  FileImageOutlined,
  FileMarkdownOutlined,
  BgColorsOutlined,
  ApartmentOutlined,
  CheckCircleOutlined,
  EditOutlined,
  EyeOutlined,
  CompressOutlined,
  UnorderedListOutlined,
  NodeIndexOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
  UndoOutlined,
  RedoOutlined,
  FileTextOutlined,
  SearchOutlined,
  CloseOutlined,
  FolderOpenOutlined,
  QuestionCircleOutlined,
  SmileOutlined,
  CaretRightOutlined,
  CaretDownOutlined,
} from '@ant-design/icons';
import { toPng, toSvg } from 'html-to-image';

const { Text } = Typography;

/* ==================== 类型定义 ==================== */

interface MindMapEditorProps {
  content: string;
  layout: string;
  theme: string;
  onSave: (data: { content: string; layout: string; theme: string }) => void;
  readOnly?: boolean;
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
type ViewMode = 'split' | 'mindmap' | 'markdown';

/* ==================== 常量配置 ==================== */

const LAYOUT_OPTIONS = [
  { value: 'tree', label: '树形布局' },
  { value: 'radial', label: '径向布局' },
];

const THEME_OPTIONS = [
  { value: 'default', label: '默认' },
  { value: 'dark', label: '暗色' },
  { value: 'colorful', label: '多彩' },
  { value: 'custom', label: '自定义' },
];

const DEFAULT_CONTENT = '# 新建思维导图\n## 分支一\n### 子主题\n## 分支二\n### 子主题\n';

/* ==================== 模板数据 ==================== */

const TEMPLATE_LIST = [
  {
    key: 'project',
    label: '项目管理',
    content:
      '# 项目名称\n## 项目目标\n### 目标一\n### 目标二\n## 项目计划\n### 阶段一：需求分析\n### 阶段二：设计开发\n### 阶段三：测试上线\n## 团队分工\n### 前端开发\n### 后端开发\n### 测试\n## 风险评估\n### 技术风险\n### 进度风险\n',
  },
  {
    key: 'requirement',
    label: '需求分析',
    content:
      '# 需求分析\n## 业务背景\n### 行业现状\n### 用户痛点\n## 功能需求\n### 核心功能\n### 辅助功能\n## 非功能需求\n### 性能要求\n### 安全要求\n## 验收标准\n### 功能验收\n### 性能验收\n',
  },
  {
    key: 'meeting',
    label: '会议记录',
    content:
      '# 会议主题\n## 会议信息\n### 时间\n### 地点\n### 参会人员\n## 议题一\n### 讨论内容\n### 结论\n## 议题二\n### 讨论内容\n### 结论\n## 待办事项\n### 负责人A\n### 负责人B\n',
  },
  {
    key: 'reading',
    label: '读书笔记',
    content:
      '# 书名\n## 基本信息\n### 作者\n### 出版时间\n### 推荐指数\n## 核心观点\n### 观点一\n### 观点二\n## 精彩摘录\n### 摘录一\n### 摘录二\n## 个人感悟\n### 收获\n### 行动计划\n',
  },
  {
    key: 'swot',
    label: 'SWOT分析',
    content:
      '# SWOT分析\n## Strengths 优势\n### 优势一\n### 优势二\n## Weaknesses 劣势\n### 劣势一\n### 劣势二\n## Opportunities 机会\n### 机会一\n### 机会二\n## Threats 威胁\n### 威胁一\n### 威胁二\n',
  },
  {
    key: 'product',
    label: '产品设计',
    content:
      '# 产品设计\n## 产品定位\n### 目标用户\n### 核心价值\n## 功能架构\n### 模块一\n### 模块二\n## 用户体验\n### 交互设计\n### 视觉设计\n## 技术方案\n### 前端方案\n### 后端方案\n## 迭代计划\n### V1.0\n### V2.0\n',
  },
  {
    key: 'tech',
    label: '技术方案',
    content:
      '# 技术方案\n## 背景与目标\n### 业务背景\n### 技术目标\n## 方案设计\n### 架构设计\n### 数据库设计\n### 接口设计\n## 技术选型\n### 前端技术栈\n### 后端技术栈\n## 风险与对策\n### 性能风险\n### 兼容性风险\n## 排期计划\n### 开发阶段\n### 测试阶段\n',
  },
  {
    key: 'brainstorm',
    label: '头脑风暴',
    content:
      '# 头脑风暴主题\n## 方向一\n### 想法1\n### 想法2\n### 想法3\n## 方向二\n### 想法1\n### 想法2\n### 想法3\n## 可行性评估\n### 高可行性\n### 待验证\n## 行动计划\n### 立即执行\n### 后续跟进\n',
  },
];

/* ==================== 快捷键帮助数据 ==================== */

const SHORTCUT_HELP_ITEMS = [
  { keys: 'Ctrl + S', desc: '保存当前内容' },
  { keys: 'Ctrl + Z', desc: '撤销' },
  { keys: 'Ctrl + Y / Ctrl + Shift + Z', desc: '重做' },
  { keys: 'Ctrl + F', desc: '搜索' },
  { keys: 'Tab', desc: '升级当前节点（增加 #）' },
  { keys: 'Shift + Tab', desc: '降级当前节点（减少 #）' },
  { keys: 'Enter', desc: '建立同级节点' },
  { keys: 'Escape', desc: '关闭搜索 / 关闭弹窗' },
];

/* ==================== 优先级标记颜色映射 ==================== */

const PRIORITY_COLORS: Record<string, string> = {
  '!1': '#ef4444',
  '!2': '#f97316',
  '!3': '#3b82f6',
  '!4': '#9ca3af',
};

const DEBOUNCE_RENDER_MS = 300;
const DEBOUNCE_SAVE_MS = 2000;
const MIN_SPLIT_RATIO = 0.2;
const MAX_SPLIT_RATIO = 0.55;

/* ==================== 主题样式映射 ==================== */

const THEME_STYLES: Record<string, Record<string, string>> = {
  default: {
    '--markmap-node-color': '#0891b2',
    '--markmap-line-color': '#d6d3d1',
    '--markmap-bg-color': '#ffffff',
    '--markmap-node-text-color': '#1c1917',
  },
  dark: {
    '--markmap-node-color': '#22d3ee',
    '--markmap-line-color': '#57534e',
    '--markmap-bg-color': '#1c1917',
    '--markmap-node-text-color': '#e7e5e4',
  },
  colorful: {
    '--markmap-node-color': '#0891b2',
    '--markmap-line-color': '#d6d3d1',
    '--markmap-bg-color': '#ffffff',
    '--markmap-node-text-color': '#1c1917',
  },
};

/* ==================== 辅助函数 ==================== */

/** 统计 Markdown 大纲节点数量 */
function countNodes(markdown: string): number {
  if (!markdown.trim()) return 0;
  return markdown.split('\n').filter((line) => /^#{1,6}\s/.test(line.trim())).length;
}

/** 统计 Markdown 最大深度 */
function maxDepth(markdown: string): number {
  let depth = 0;
  markdown.split('\n').forEach((line) => {
    const match = line.match(/^(#{1,6})\s/);
    if (match) {
      depth = Math.max(depth, match[1].length);
    }
  });
  return depth;
}

/** 从 Markdown 提取大纲列表 */
function extractOutline(markdown: string): Array<{ level: number; text: string }> {
  const result: Array<{ level: number; text: string }> = [];
  markdown.split('\n').forEach((line) => {
    const match = line.match(/^(#{1,6})\s+(.+)/);
    if (match) {
      result.push({ level: match[1].length, text: match[2].trim() });
    }
  });
  return result;
}

/* ==================== 组件 ==================== */

const MindMapEditor: FC<MindMapEditorProps> = ({
  content: initialContent,
  layout: initialLayout,
  theme: initialTheme,
  onSave,
  readOnly = false,
}) => {
  const { message } = App.useApp();

  /* ---------- 状态 ---------- */
  const [content, setContent] = useState(initialContent || DEFAULT_CONTENT);
  const [layout, setLayout] = useState(initialLayout || 'tree');
  const [theme, setTheme] = useState(initialTheme || 'default');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [splitRatio, setSplitRatio] = useState(0.35);
  const [isDragging, setIsDragging] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [outlineVisible, setOutlineVisible] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  /* ---------- 搜索相关状态 ---------- */
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchText, setSearchText] = useState('');
  const deferredSearchText = useDeferredValue(searchText);

  /* ---------- 快捷键帮助 ---------- */
  const [helpVisible, setHelpVisible] = useState(false);

  /* ---------- 自定义主题 ---------- */
  const [customThemeVisible, setCustomThemeVisible] = useState(false);
  const [customThemeColors, setCustomThemeColors] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('mindmap-custom-theme');
      return saved ? JSON.parse(saved) : { ...THEME_STYLES.default };
    } catch {
      return { ...THEME_STYLES.default };
    }
  });

  /* ---------- emoji面板 ---------- */
  const [emojiPanelVisible, setEmojiPanelVisible] = useState(false);

  /* ---------- 历史记录 ---------- */
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const lastUndoContent = useRef(content);

  /* ---------- 引用 ---------- */
  const svgRef = useRef<SVGSVGElement>(null);
  const mmRef = useRef<Markmap | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const renderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInternalChange = useRef(false);
  const isUndoRedo = useRef(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  /* ---------- Transformer 实例 ---------- */
  const transformer = useMemo(() => new Transformer(), []);

  /* ---------- 统计数据 ---------- */
  const nodeCount = useMemo(() => countNodes(content), [content]);
  const depth = useMemo(() => maxDepth(content), [content]);
  const outline = useMemo(() => extractOutline(content), [content]);

  /* ---------- 搜索功能（需在 handleKeyDown 之前定义，避免 TDZ） ---------- */
  const searchInputRef = useRef<HTMLInputElement>(null);

  const openSearch = useCallback(() => {
    setSearchVisible(true);
    setTimeout(() => searchInputRef.current?.focus(), 100);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchVisible(false);
    setSearchText('');
  }, []);

  /* ---------- 防抖渲染思维导图 ---------- */
  const renderMindMap = useCallback(
    (markdown: string) => {
      if (!mmRef.current) return;
      try {
        const { root } = transformer.transform(markdown || DEFAULT_CONTENT);
        mmRef.current.setData(root).then(() => {
          mmRef.current?.fit();
        });
      } catch {
        /* 忽略解析错误 */
      }
    },
    [transformer],
  );

  const scheduleRender = useCallback(
    (markdown: string) => {
      if (renderTimerRef.current) clearTimeout(renderTimerRef.current);
      renderTimerRef.current = setTimeout(() => renderMindMap(markdown), DEBOUNCE_RENDER_MS);
    },
    [renderMindMap],
  );

  /* ---------- 防抖保存 ---------- */
  const lastSaveDataRef = useRef<string>('');
  const scheduleSave = useCallback(
    (data: { content: string; layout: string; theme: string }) => {
      /* 去重：如果与上次保存的数据相同（基于 JSON），跳过 */
      const dataKey = JSON.stringify(data);
      if (lastSaveDataRef.current === dataKey) return;
      lastSaveDataRef.current = dataKey;

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveStatus('idle');
      saveTimerRef.current = setTimeout(() => {
        setSaveStatus('saving');
        try {
          onSave(data);
          setSaveStatus('saved');
          setTimeout(() => setSaveStatus('idle'), 2000);
        } catch {
          setSaveStatus('error');
          message.error('保存失败');
        }
      }, DEBOUNCE_SAVE_MS);
    },
    [onSave, message],
  );

  /* ---------- 撤销/重做 ---------- */
  const pushUndo = useCallback(
    (newContent: string) => {
      if (isUndoRedo.current) return;
      if (newContent === lastUndoContent.current) return;
      setUndoStack((prev) => {
        const next = [...prev, lastUndoContent.current];
        return next.length > 50 ? next.slice(-50) : next;
      });
      setRedoStack([]);
      lastUndoContent.current = newContent;
    },
    [],
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    isUndoRedo.current = true;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, content]);
    lastUndoContent.current = prev;
    setContent(prev);
    scheduleRender(prev);
    scheduleSave({ content: prev, layout, theme });
    isUndoRedo.current = false;
  }, [undoStack, content, layout, theme, scheduleRender, scheduleSave]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    isUndoRedo.current = true;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, content]);
    lastUndoContent.current = next;
    setContent(next);
    scheduleRender(next);
    scheduleSave({ content: next, layout, theme });
    isUndoRedo.current = false;
  }, [redoStack, content, layout, theme, scheduleRender, scheduleSave]);

  /* ---------- Markdown 内容变更 ---------- */
  const handleContentChange = useCallback(
    (e: ChangeEvent<HTMLTextAreaElement>) => {
      const newContent = e.target.value;
      pushUndo(newContent);
      isInternalChange.current = true;
      setContent(newContent);
      scheduleRender(newContent);
      scheduleSave({ content: newContent, layout, theme });
    },
    [layout, theme, scheduleRender, scheduleSave, pushUndo],
  );

  /* ---------- 快捷键处理（思维导图工作流） ---------- */
  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      /* === 全局快捷键 === */

      /* Ctrl+S / Cmd+S 保存 */
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (!readOnly) {
          if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
          setSaveStatus('saving');
          try {
            onSave({ content, layout, theme });
            setSaveStatus('saved');
            message.success('已保存');
            setTimeout(() => setSaveStatus('idle'), 2000);
          } catch {
            setSaveStatus('error');
            message.error('保存失败');
          }
        }
        return;
      }

      /* Ctrl+Z 撤销 */
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }

      /* Ctrl+Shift+Z / Ctrl+Y 重做 */
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
        return;
      }

      /* Ctrl+F 搜索 */
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        openSearch();
        return;
      }

      /* Escape 关闭搜索 */
      if (e.key === 'Escape' && searchVisible) {
        e.preventDefault();
        closeSearch();
        return;
      }

      /* Ctrl+B 加粗 */
      if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
        /* 保留浏览器默认行为 */
        return;
      }

      /* === Tab 键：升/降级（建立下一级 / 上一级） === */
      if (e.key === 'Tab') {
        e.preventDefault();
        if (readOnly) return;

        /* 找到当前行的起始位置和结束位置 */
        const lineStart = content.lastIndexOf('\n', start - 1) + 1;
        const lineEndSearch = content.indexOf('\n', start);
        const lineEnd = lineEndSearch === -1 ? content.length : lineEndSearch;
        const currentLine = content.substring(lineStart, lineEnd);

        const headingMatch = currentLine.match(/^(#{1,6})\s/);

        if (e.shiftKey) {
          /* Shift+Tab：降级（减少 #） */
          if (headingMatch) {
            const newPrefix = '#'.repeat(headingMatch[1].length - 1);
            const newLine = newPrefix
              ? newPrefix + ' ' + currentLine.substring(headingMatch[1].length + 1)
              : currentLine.substring(headingMatch[1].length + 1);
            const newContent = content.substring(0, lineStart) + newLine + content.substring(lineEnd);
            const diff = newLine.length - currentLine.length;
            pushUndo(newContent);
            setContent(newContent);
            scheduleRender(newContent);
            scheduleSave({ content: newContent, layout, theme });
            requestAnimationFrame(() => {
              textarea.selectionStart = Math.max(lineStart, start + diff);
              textarea.selectionEnd = Math.max(lineStart, end + diff);
            });
          }
        } else {
          /* Tab：升级（增加 #） */
          if (headingMatch) {
            /* 当前已是标题，添加一个 # */
            if (headingMatch[1].length < 6) {
              const newPrefix = '#'.repeat(headingMatch[1].length + 1);
              const newLine = newPrefix + ' ' + currentLine.substring(headingMatch[1].length + 1);
              const newContent = content.substring(0, lineStart) + newLine + content.substring(lineEnd);
              const diff = newLine.length - currentLine.length;
              pushUndo(newContent);
              setContent(newContent);
              scheduleRender(newContent);
              scheduleSave({ content: newContent, layout, theme });
              requestAnimationFrame(() => {
                textarea.selectionStart = start + diff;
                textarea.selectionEnd = end + diff;
              });
            }
          } else {
            /* 当前不是标题（普通文本），将其转为一级标题 */
            const trimmedLine = currentLine.trim();
            if (trimmedLine) {
              const newLine = '# ' + currentLine;
              const newContent = content.substring(0, lineStart) + newLine + content.substring(lineEnd);
              const diff = newLine.length - currentLine.length;
              pushUndo(newContent);
              setContent(newContent);
              scheduleRender(newContent);
              scheduleSave({ content: newContent, layout, theme });
              requestAnimationFrame(() => {
                textarea.selectionStart = start + diff;
                textarea.selectionEnd = end + diff;
              });
            }
          }
        }
        return;
      }

      /* === Enter 键：建立同级（保持同级别） === */
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (readOnly) return;

        /* 找到当前行的标题级别 */
        const lineStart = content.lastIndexOf('\n', start - 1) + 1;
        const lineEndSearch = content.indexOf('\n', start);
        const lineEnd = lineEndSearch === -1 ? content.length : lineEndSearch;
        const currentLine = content.substring(lineStart, lineEnd);
        const headingMatch = currentLine.match(/^(#{1,6})\s/);

        if (headingMatch) {
          e.preventDefault();
          const prefix = headingMatch[1] + ' ';

          /* 如果当前行只有标题前缀（无内容），则降级或退出 */
          if (currentLine.trim() === prefix.trim()) {
            /* 当前行是空标题，删除该行 */
            const newContent =
              content.substring(0, lineStart) +
              (lineEnd < content.length ? content.substring(lineEnd + 1) : '');
            pushUndo(newContent);
            setContent(newContent);
            scheduleRender(newContent);
            scheduleSave({ content: newContent, layout, theme });
            requestAnimationFrame(() => {
              textarea.selectionStart = lineStart;
              textarea.selectionEnd = lineStart;
            });
            return;
          }

          /* 正常建立同级：在光标位置（或行末）插入新行+前缀 */
          /* 如果光标在行中间，将当前行截断 */
          const beforeCursor = content.substring(0, start);
          const afterCursor = content.substring(end);

          /* 确保 beforeCursor 末尾是行级内容（不是中间被截断的标题前缀） */
          const lastNewlineIdx = beforeCursor.lastIndexOf('\n');
          const currentSegment = beforeCursor.substring(lastNewlineIdx + 1);
          const segmentMatch = currentSegment.match(/^(#{1,6})\s(.*)$/);

          if (segmentMatch && segmentMatch[1] === headingMatch[1]) {
            /* 当前在同级标题中，按 Enter 建立同级 */
            const newContent = beforeCursor + '\n' + prefix + afterCursor;
            pushUndo(newContent);
            setContent(newContent);
            scheduleRender(newContent);
            scheduleSave({ content: newContent, layout, theme });
            requestAnimationFrame(() => {
              textarea.selectionStart = beforeCursor.length + 1 + prefix.length;
              textarea.selectionEnd = beforeCursor.length + 1 + prefix.length;
            });
            return;
          }

          /* 默认：在行末建立同级 */
          const newContent = content.substring(0, lineEnd) + '\n' + prefix + content.substring(lineEnd);
          pushUndo(newContent);
          setContent(newContent);
          scheduleRender(newContent);
          scheduleSave({ content: newContent, layout, theme });
          requestAnimationFrame(() => {
            const newCursorPos = lineEnd + 1 + prefix.length;
            textarea.selectionStart = newCursorPos;
            textarea.selectionEnd = newCursorPos;
          });
          return;
        }
        /* 非标题行，使用默认行为 */
      }
    },
    [content, layout, theme, readOnly, scheduleRender, scheduleSave, pushUndo, handleUndo, handleRedo, onSave, message, openSearch, closeSearch, searchVisible],
  );

  /* ---------- 布局切换 ---------- */
  const handleLayoutChange = useCallback(
    (newLayout: string) => {
      setLayout(newLayout);
      scheduleSave({ content, layout: newLayout, theme });
    },
    [content, theme, scheduleSave],
  );

  /* ---------- 主题切换 ---------- */
  const handleThemeChange = useCallback(
    (newTheme: string) => {
      if (newTheme === 'custom') {
        setCustomThemeVisible(true);
        return;
      }
      setTheme(newTheme);
      scheduleSave({ content, layout, theme: newTheme });
    },
    [content, layout, scheduleSave],
  );

  /* ---------- 手动保存 ---------- */
  const handleManualSave = useCallback(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveStatus('saving');
    try {
      onSave({ content, layout, theme });
      /* 手动保存时重置去重标记 */
      lastSaveDataRef.current = JSON.stringify({ content, layout, theme });
      setSaveStatus('saved');
      message.success('已保存');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch {
      setSaveStatus('error');
      message.error('保存失败');
    }
  }, [content, layout, theme, onSave, message]);

  /* ---------- 缩放控制 ---------- */
  const handleZoomIn = useCallback(() => {
    mmRef.current?.rescale(1.25);
  }, []);

  const handleZoomOut = useCallback(() => {
    mmRef.current?.rescale(0.8);
  }, []);

  /* ---------- SVG 容器尺寸引用 ---------- */
  const svgContainerRef = useRef<HTMLDivElement>(null);

  /* ---------- 更新 SVG 像素尺寸和 viewBox（修复 d3-zoom 坐标系错误）
   * - CSS width/height: 100% 确保 SVG 响应式填充容器
   * - width/height 属性: 像素值，供 d3-zoom 读取 baseVal 计算坐标系
   * - viewBox: 0 0 width height，定义内部坐标系，供 markmap fit() 计算
   *   viewBox 确保 markmap 在正确的坐标系中计算节点边界和居中
   * ---------- */
  const updateSvgSize = useCallback(() => {
    const svg = svgRef.current;
    const container = svgContainerRef.current;
    if (!svg || !container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      svg.setAttribute('width', String(rect.width));
      svg.setAttribute('height', String(rect.height));
      svg.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
    }
  }, []);

  /* ---------- 适应视图（先确保 SVG 有正确像素尺寸，再 fit） ---------- */
  const handleFit = useCallback(() => {
    updateSvgSize();
    requestAnimationFrame(() => {
      mmRef.current?.fit();
    });
  }, [updateSvgSize]);

  /* ---------- 全屏切换 ---------- */
  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  /* ---------- 导出 ---------- */
  const handleExportSvg = useCallback(async () => {
    if (!svgRef.current) return;
    try {
      const dataUrl = await toSvg(svgRef.current as unknown as HTMLElement, {
        quality: 1,
        filter: (node: Element) => {
          if (node.tagName === 'LINK' && (node as HTMLLinkElement).href?.includes('fonts.googleapis')) {
            return false;
          }
          return true;
        },
      });
      const link = document.createElement('a');
      link.download = 'mindmap.svg';
      link.href = dataUrl;
      link.click();
      message.success('SVG 已导出');
    } catch {
      message.error('导出 SVG 失败');
    }
  }, [message]);

  const handleExportPng = useCallback(async () => {
    if (!svgRef.current) return;
    try {
      const dataUrl = await toPng(svgRef.current as unknown as HTMLElement, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: theme === 'dark' ? '#1c1917' : '#ffffff',
        filter: (node: Element) => {
          if (node.tagName === 'LINK' && (node as HTMLLinkElement).href?.includes('fonts.googleapis')) {
            return false;
          }
          return true;
        },
      });
      const link = document.createElement('a');
      link.download = 'mindmap.png';
      link.href = dataUrl;
      link.click();
      message.success('PNG 已导出');
    } catch {
      message.error('导出 PNG 失败');
    }
  }, [theme, message]);

  /* ---------- 导出 Markdown ---------- */
  const handleExportMarkdown = useCallback(() => {
    try {
      const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = 'mindmap.md';
      link.href = url;
      link.click();
      URL.revokeObjectURL(url);
      message.success('Markdown 已导出');
    } catch {
      message.error('导出 Markdown 失败');
    }
  }, [content, message]);

  /* ---------- 导入文件 ---------- */
  const handleImportClick = useCallback(() => {
    importInputRef.current?.click();
  }, []);

  const handleImportFile = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.name.endsWith('.md')) {
        message.warning('仅支持导入 .md 文件');
        return;
      }
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        if (text !== undefined) {
          Modal.confirm({
            title: '导入确认',
            content: '导入将替换当前内容，是否继续？',
            okText: '确认导入',
            cancelText: '取消',
            onOk: () => {
              pushUndo(text);
              setContent(text);
              scheduleRender(text);
              scheduleSave({ content: text, layout, theme });
              message.success('导入成功');
            },
          });
        }
      };
      reader.readAsText(file);
      /* 清除 input 值，确保相同文件可重复导入 */
      e.target.value = '';
    },
    [layout, theme, scheduleRender, scheduleSave, pushUndo, message],
  );

  /* ---------- 导出菜单 ---------- */
  const exportMenuItems: MenuProps['items'] = [
    {
      key: 'svg',
      icon: <FileMarkdownOutlined />,
      label: '导出 SVG',
      onClick: handleExportSvg,
    },
    {
      key: 'png',
      icon: <FileImageOutlined />,
      label: '导出 PNG',
      onClick: handleExportPng,
    },
    {
      key: 'md',
      icon: <FileTextOutlined />,
      label: '导出 Markdown',
      onClick: handleExportMarkdown,
    },
  ];

  /* ---------- localStorage 草稿 key ---------- */
  const draftKey = useMemo(() => {
    const hash = window.location.hash || 'default';
    return `mindmap-draft-${hash}`;
  }, []);

  /* ---------- 组件挂载时恢复草稿 ---------- */
  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved && saved !== initialContent) {
        /* 仅在初始内容为空或默认内容时恢复草稿 */
        if (!initialContent || initialContent === DEFAULT_CONTENT) {
          setContent(saved);
          scheduleRender(saved);
        }
      }
    } catch {
      /* 忽略读取错误 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  /* ---------- 内容变化时保存草稿到 localStorage（防抖） ---------- */
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, content);
      } catch {
        /* 忽略写入错误 */
      }
    }, 1000);
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [content, draftKey]);

  /* ---------- 保存成功后清除草稿 ---------- */
  useEffect(() => {
    if (saveStatus === 'saved') {
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* 忽略清除错误 */
      }
    }
  }, [saveStatus, draftKey]);

  /* ---------- 全部展开 / 全部折叠 ---------- */
  const handleExpandAll = useCallback(() => {
    if (!mmRef.current) return;
    /* markmap 没有直接的 expandAll API，通过重新渲染实现 */
    scheduleRender(content);
    requestAnimationFrame(() => {
      mmRef.current?.fit();
    });
  }, [content, scheduleRender]);

  const handleCollapseAll = useCallback(() => {
    if (!mmRef.current) return;
    try {
      /* 只保留一级标题，折叠所有子节点 */
      const lines = content.split('\n');
      const collapsed = lines.filter((line) => {
        const match = line.match(/^(#{1,6})\s/);
        return !match || match[1].length === 1;
      }).join('\n');
      /* 临时设置折叠状态的渲染（不修改编辑器内容） */
      const { root } = transformer.transform(collapsed || DEFAULT_CONTENT);
      mmRef.current.setData(root).then(() => {
        mmRef.current?.fit();
      });
    } catch {
      /* 忽略错误 */
    }
  }, [content, transformer]);

  /* 搜索匹配的大纲项索引 */
  const searchMatchIndices = useMemo(() => {
    if (!deferredSearchText.trim()) return [];
    const lower = deferredSearchText.toLowerCase();
    return outline.reduce<number[]>((acc, item, idx) => {
      if (item.text.toLowerCase().includes(lower)) acc.push(idx);
      return acc;
    }, []);
  }, [outline, deferredSearchText]);

  /* ---------- 模板应用 ---------- */
  const handleApplyTemplate = useCallback(
    (templateContent: string) => {
      Modal.confirm({
        title: '应用模板',
        content: '应用模板将替换当前内容，是否继续？',
        okText: '确认',
        cancelText: '取消',
        onOk: () => {
          pushUndo(templateContent);
          setContent(templateContent);
          scheduleRender(templateContent);
          scheduleSave({ content: templateContent, layout, theme });
          message.success('模板已应用');
        },
      });
    },
    [layout, theme, scheduleRender, scheduleSave, pushUndo, message],
  );

  /* 模板菜单项 */
  const templateMenuItems: MenuProps['items'] = TEMPLATE_LIST.map((t) => ({
    key: t.key,
    label: t.label,
    onClick: () => handleApplyTemplate(t.content),
  }));

  /* ---------- 自定义主题保存 ---------- */
  const handleSaveCustomTheme = useCallback(() => {
    try {
      localStorage.setItem('mindmap-custom-theme', JSON.stringify(customThemeColors));
      setTheme('custom');
      scheduleSave({ content, layout, theme: 'custom' });
      setCustomThemeVisible(false);
      message.success('自定义主题已保存');
    } catch {
      message.error('保存自定义主题失败');
    }
  }, [customThemeColors, content, layout, scheduleSave, message]);

  /* ---------- emoji 插入 ---------- */
  const COMMON_EMOJIS = [
    '📌', '🎯', '⭐', '🔥', '💡', '✅', '❌', '⚠️',
    '📊', '📈', '🚀', '💪', '🎨', '📝', '🔧', '💰',
    '👥', '📅', '🏆', '❤️', '🔗', '📦', '🛡️', '🌟',
  ];

  const handleInsertEmoji = useCallback(
    (emoji: string) => {
      if (!editorRef.current || readOnly) return;
      const textarea = editorRef.current;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const newContent = content.substring(0, start) + emoji + ' ' + content.substring(end);
      pushUndo(newContent);
      setContent(newContent);
      scheduleRender(newContent);
      scheduleSave({ content: newContent, layout, theme });
      setEmojiPanelVisible(false);
      requestAnimationFrame(() => {
        textarea.selectionStart = start + emoji.length + 1;
        textarea.selectionEnd = start + emoji.length + 1;
        textarea.focus();
      });
    },
    [content, layout, theme, readOnly, scheduleRender, scheduleSave, pushUndo],
  );

  /* ---------- 初始化 Markmap ---------- */
  useEffect(() => {
    if (!svgRef.current) return;

    /* 先设置 SVG 显式尺寸，避免 d3-zoom 读取相对长度报错 */
    updateSvgSize();

    const mm = Markmap.create(svgRef.current, {
      autoFit: true,
      duration: 250,
      paddingX: 16,
      zoom: true,
      pan: true,
      /* 节点编辑回调：同步回 Markdown */
      onNodeEdit: () => {
        setTimeout(() => {
          if (!mmRef.current) return;
          try {
            const data = mmRef.current.getData(true);
            if (data) {
              const md = toMarkdown(data);
              if (md && md.trim() && md !== content) {
                isInternalChange.current = true;
                pushUndo(md);
                setContent(md);
                scheduleSave({ content: md, layout, theme });
              }
            }
          } catch {
            /* 忽略同步错误 */
          }
        }, 100);
      },
      /* 节点添加回调：同步回 Markdown */
      onNodeAdd: () => {
        setTimeout(() => {
          if (!mmRef.current) return;
          try {
            const data = mmRef.current.getData(true);
            if (data) {
              const md = toMarkdown(data);
              if (md && md.trim() && md !== content) {
                isInternalChange.current = true;
                pushUndo(md);
                setContent(md);
                scheduleSave({ content: md, layout, theme });
                /* 编辑后让 textarea 重新获得焦点 */
                requestAnimationFrame(() => {
                  editorRef.current?.focus();
                });
              }
            }
          } catch {
            /* 忽略同步错误 */
          }
        }, 100);
      },
    });

    mmRef.current = mm;

    try {
      const { root } = transformer.transform(content || DEFAULT_CONTENT);
      mm.setData(root).then(() => {
        /* 更新 SVG 尺寸后 fit（两帧延迟确保布局完成） */
        requestAnimationFrame(() => {
          updateSvgSize();
          requestAnimationFrame(() => {
            updateSvgSize();
            mm.fit();
          });
        });
      });
    } catch {
      /* 忽略首次解析错误 */
    }

    return () => {
      mm.destroy();
      mmRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- 外部内容同步 ---------- */
  useEffect(() => {
    if (isInternalChange.current) {
      isInternalChange.current = false;
      return;
    }
    if (initialContent !== undefined && initialContent !== content) {
      setContent(initialContent);
      renderMindMap(initialContent);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialContent]);

  /* ---------- 布局变更时切换 markmap 实例（只重建一次） ---------- */
  useEffect(() => {
    if (!svgRef.current) return;
    /* 销毁旧实例 */
    mmRef.current?.destroy();
    /* 设置 SVG 尺寸 */
    updateSvgSize();
    /* 创建新实例 */
    const mm = Markmap.create(svgRef.current, {
      autoFit: true,
      duration: 250,
      paddingX: 16,
      zoom: true,
      pan: true,
      onNodeEdit: () => {
        setTimeout(() => {
          if (!mmRef.current) return;
          try {
            const data = mmRef.current.getData(true);
            if (data) {
              const md = toMarkdown(data);
              if (md && md.trim() && md !== content) {
                isInternalChange.current = true;
                pushUndo(md);
                setContent(md);
                scheduleSave({ content: md, layout, theme });
              }
            }
          } catch {
            /* 忽略同步错误 */
          }
        }, 100);
      },
      onNodeAdd: () => {
        setTimeout(() => {
          if (!mmRef.current) return;
          try {
            const data = mmRef.current.getData(true);
            if (data) {
              const md = toMarkdown(data);
              if (md && md.trim() && md !== content) {
                isInternalChange.current = true;
                pushUndo(md);
                setContent(md);
                scheduleSave({ content: md, layout, theme });
                requestAnimationFrame(() => {
                  editorRef.current?.focus();
                });
              }
            }
          } catch {
            /* 忽略同步错误 */
          }
        }, 100);
      },
    });
    mmRef.current = mm;
    try {
      const { root } = transformer.transform(content || DEFAULT_CONTENT);
      mm.setData(root).then(() => mm.fit());
    } catch {
      /* 忽略解析错误 */
    }
    /* 注意：依赖中不包含 content，避免保存时频繁重建 */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, transformer, updateSvgSize, scheduleSave, pushUndo, theme]);

  /* ---------- 内容变更时仅重新渲染（不重建实例） ---------- */
  useEffect(() => {
    if (!mmRef.current) return;
    /* 如果是 markmap 内部触发的变更（onNodeEdit/onNodeAdd），markmap 已经渲染了新数据，无需重新 setData */
    if (isInternalChange.current) {
      isInternalChange.current = false;
      return;
    }
    scheduleRender(content);
  }, [content, scheduleRender]);

  /* ---------- 节点优先级标记：渲染后应用颜色 ---------- */
  useEffect(() => {
    if (!svgRef.current) return;
    /* 延迟执行，确保 markmap 已完成渲染 */
    const timer = setTimeout(() => {
      const svg = svgRef.current;
      if (!svg) return;
      /* 查找所有节点文本 */
      const textElements = svg.querySelectorAll('text');
      textElements.forEach((textEl) => {
        const text = textEl.textContent || '';
        /* 检查是否包含优先级标记 */
        for (const [marker, color] of Object.entries(PRIORITY_COLORS)) {
          if (text.includes(marker)) {
            /* 找到父级 g 元素并应用颜色 */
            const parentG = textEl.closest('g');
            if (parentG) {
              /* 给文本添加颜色 */
              textEl.style.fill = color;
              /* 给节点的 circle/rect 添加边框颜色 */
              const shapes = parentG.querySelectorAll('circle, rect, path');
              shapes.forEach((shape) => {
                (shape as HTMLElement).style.stroke = color;
              });
            }
            break;
          }
        }
      });
    }, DEBOUNCE_RENDER_MS + 100);
    return () => clearTimeout(timer);
  }, [content]);

  /* ---------- 清理定时器 ---------- */
  useEffect(() => {
    return () => {
      if (renderTimerRef.current) clearTimeout(renderTimerRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  /* ---------- 窗口resize时更新SVG尺寸 ---------- */
  useEffect(() => {
    const handleResize = () => {
      updateSvgSize();
      mmRef.current?.fit();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [updateSvgSize]);

  /* ---------- 容器尺寸变化时更新SVG尺寸（ResizeObserver 监听分屏拖拽等） ---------- */
  useEffect(() => {
    const container = svgContainerRef.current;
    if (!container) return;
    /* 强制设置一次（确保 markmap 初始化时 SVG 有正确尺寸） */
    updateSvgSize();
    /* 记录上一次尺寸，避免重复触发 */
    let lastWidth = 0;
    let lastHeight = 0;
    /* 使用 ResizeObserver 监听容器尺寸变化（窗口调整、分屏拖拽、布局切换等） */
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      /* 仅当尺寸真的变化时才处理（避免初始触发） */
      if (width > 0 && height > 0 && (width !== lastWidth || height !== lastHeight)) {
        lastWidth = width;
        lastHeight = height;
        updateSvgSize();
        /* 容器尺寸变化时，重新 fit 思维导图到新视口 */
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (mmRef.current) {
              mmRef.current.fit();
            }
          });
        });
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [updateSvgSize]);

  /* ---------- 分割线拖拽 ---------- */
  const handleMouseDown = useCallback((e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: globalThis.MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      const clamped = Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio));
      setSplitRatio(clamped);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  /* ---------- 保存状态文案 ---------- */
  const saveStatusText = useMemo(() => {
    switch (saveStatus) {
      case 'saving':
        return '保存中...';
      case 'saved':
        return '已保存';
      case 'error':
        return '保存失败';
      default:
        return '';
    }
  }, [saveStatus]);

  const saveStatusColor = useMemo(() => {
    switch (saveStatus) {
      case 'saving':
        return 'var(--color-warning)';
      case 'saved':
        return 'var(--color-success)';
      case 'error':
        return 'var(--color-danger)';
      default:
        return 'transparent';
    }
  }, [saveStatus]);

  /* ---------- 主题 CSS 变量 ---------- */
  const themeVars = theme === 'custom' ? customThemeColors : (THEME_STYLES[theme] || THEME_STYLES.default);
  const isDark = theme === 'dark';

  /* ---------- 编辑区是否可见 ---------- */
  const showEditor = viewMode === 'split' || viewMode === 'markdown';
  const showPreview = viewMode === 'split' || viewMode === 'mindmap';

  /* ==================== 渲染 ==================== */

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        height: 0,
        fontFamily: 'var(--font-sans)',
        background: themeVars['--markmap-bg-color'],
        color: themeVars['--markmap-node-text-color'],
        transition: 'background-color var(--duration-normal) var(--ease-out), color var(--duration-normal) var(--ease-out)',
        userSelect: isDragging ? 'none' : 'auto',
      }}
    >
      {/* ====== 工具栏 ====== */}
      <div
        style={{
          height: 44,
          minHeight: 44,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          borderBottom: `1px solid ${isDark ? '#334155' : 'var(--color-border)'}`,
          background: isDark ? '#292524' : 'var(--color-bg-container)',
          boxShadow: isDark ? 'none' : 'var(--shadow-1)',
          flexShrink: 0,
          zIndex: 10,
        }}
      >
        <Space size={4}>
          {/* 布局选择 */}
          <Select
            value={layout}
            onChange={handleLayoutChange}
            options={LAYOUT_OPTIONS}
            size="small"
            style={{ width: 110 }}
            suffixIcon={<ApartmentOutlined />}
            disabled={readOnly}
          />

          {/* 主题选择 */}
          <Select
            value={theme}
            onChange={handleThemeChange}
            options={THEME_OPTIONS}
            size="small"
            style={{ width: 90 }}
            suffixIcon={<BgColorsOutlined />}
          />

          {/* 模板 */}
          {!readOnly && (
            <Dropdown menu={{ items: templateMenuItems }} trigger={['click']}>
              <Button size="small" type="text" icon={<FileTextOutlined />} style={{ color: isDark ? '#a8a29e' : undefined }}>
                模板
              </Button>
            </Dropdown>
          )}

          <div style={{ width: 1, height: 20, background: isDark ? '#44403c' : 'var(--color-border)', margin: '0 4px' }} />

          {/* 视图模式切换 */}
          <Tooltip title="分屏模式">
            <Button
              size="small"
              type={viewMode === 'split' ? 'primary' : 'text'}
              icon={<EditOutlined />}
              onClick={() => setViewMode('split')}
              style={viewMode !== 'split' ? { color: isDark ? '#a8a29e' : undefined } : undefined}
            />
          </Tooltip>
          <Tooltip title="仅思维导图">
            <Button
              size="small"
              type={viewMode === 'mindmap' ? 'primary' : 'text'}
              icon={<ApartmentOutlined />}
              onClick={() => setViewMode('mindmap')}
              style={viewMode !== 'mindmap' ? { color: isDark ? '#a8a29e' : undefined } : undefined}
            />
          </Tooltip>
          <Tooltip title="仅编辑">
            <Button
              size="small"
              type={viewMode === 'markdown' ? 'primary' : 'text'}
              icon={<FileMarkdownOutlined />}
              onClick={() => setViewMode('markdown')}
              style={viewMode !== 'markdown' ? { color: isDark ? '#a8a29e' : undefined } : undefined}
            />
          </Tooltip>

          <div style={{ width: 1, height: 20, background: isDark ? '#44403c' : 'var(--color-border)', margin: '0 4px' }} />

          {/* 撤销/重做 */}
          {!readOnly && (
            <>
              <Tooltip title="撤销 (Ctrl+Z)">
                <Button
                  size="small"
                  type="text"
                  icon={<UndoOutlined />}
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  style={{ color: isDark ? '#a8a29e' : undefined }}
                />
              </Tooltip>
              <Tooltip title="重做 (Ctrl+Y)">
                <Button
                  size="small"
                  type="text"
                  icon={<RedoOutlined />}
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  style={{ color: isDark ? '#a8a29e' : undefined }}
                />
              </Tooltip>
              <div style={{ width: 1, height: 20, background: isDark ? '#44403c' : 'var(--color-border)', margin: '0 4px' }} />
            </>
          )}

          {/* 适应视图 */}
          <Tooltip title="适应视图">
            <Button size="small" type="text" icon={<ExpandOutlined />} onClick={handleFit} style={{ color: isDark ? '#a8a29e' : undefined }} />
          </Tooltip>

          {/* 缩放 */}
          <Tooltip title="放大">
            <Button size="small" type="text" icon={<ZoomInOutlined />} onClick={handleZoomIn} style={{ color: isDark ? '#a8a29e' : undefined }} />
          </Tooltip>
          <Tooltip title="缩小">
            <Button size="small" type="text" icon={<ZoomOutOutlined />} onClick={handleZoomOut} style={{ color: isDark ? '#a8a29e' : undefined }} />
          </Tooltip>

          {/* 全部展开 / 全部折叠 */}
          <Tooltip title="全部展开">
            <Button size="small" type="text" icon={<CaretRightOutlined />} onClick={handleExpandAll} style={{ color: isDark ? '#a8a29e' : undefined }} />
          </Tooltip>
          <Tooltip title="全部折叠">
            <Button size="small" type="text" icon={<CaretDownOutlined />} onClick={handleCollapseAll} style={{ color: isDark ? '#a8a29e' : undefined }} />
          </Tooltip>

          <div style={{ width: 1, height: 20, background: isDark ? '#44403c' : 'var(--color-border)', margin: '0 4px' }} />

          {/* 大纲 */}
          <Tooltip title="大纲视图">
            <Button
              size="small"
              type={outlineVisible ? 'primary' : 'text'}
              icon={<UnorderedListOutlined />}
              onClick={() => setOutlineVisible((v) => !v)}
              style={!outlineVisible ? { color: isDark ? '#a8a29e' : undefined } : undefined}
            />
          </Tooltip>

          {/* 搜索 */}
          <Tooltip title="搜索 (Ctrl+F)">
            <Button
              size="small"
              type={searchVisible ? 'primary' : 'text'}
              icon={<SearchOutlined />}
              onClick={openSearch}
              style={!searchVisible ? { color: isDark ? '#a8a29e' : undefined } : undefined}
            />
          </Tooltip>

          {/* emoji 面板 */}
          {!readOnly && (
            <Tooltip title="插入图标">
              <Dropdown
                open={emojiPanelVisible}
                onOpenChange={setEmojiPanelVisible}
                popupRender={() => (
                  <div
                    style={{
                      background: isDark ? '#292524' : '#fff',
                      border: `1px solid ${isDark ? '#44403c' : 'var(--color-border)'}`,
                      borderRadius: 'var(--radius-md)',
                      padding: 8,
                      display: 'grid',
                      gridTemplateColumns: 'repeat(8, 1fr)',
                      gap: 4,
                      width: 280,
                    }}
                  >
                    {COMMON_EMOJIS.map((emoji) => (
                      <Button
                        key={emoji}
                        size="small"
                        type="text"
                        onClick={() => handleInsertEmoji(emoji)}
                        style={{ fontSize: 18, height: 32, width: 32, padding: 0 }}
                      >
                        {emoji}
                      </Button>
                    ))}
                  </div>
                )}
                trigger={['click']}
              >
                <Button size="small" type="text" icon={<SmileOutlined />} style={{ color: isDark ? '#a8a29e' : undefined }} />
              </Dropdown>
            </Tooltip>
          )}

          {/* 导入 */}
          {!readOnly && (
            <Tooltip title="导入 Markdown">
              <Button size="small" type="text" icon={<FolderOpenOutlined />} onClick={handleImportClick} style={{ color: isDark ? '#a8a29e' : undefined }} />
            </Tooltip>
          )}

          {/* 导出 */}
          <Dropdown menu={{ items: exportMenuItems }} trigger={['click']}>
            <Button size="small" type="text" icon={<DownloadOutlined />} style={{ color: isDark ? '#a8a29e' : undefined }}>
              导出
            </Button>
          </Dropdown>

          {/* 全屏 */}
          <Tooltip title={isFullscreen ? '退出全屏' : '全屏'}>
            <Button
              size="small"
              type="text"
              icon={isFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              onClick={toggleFullscreen}
              style={{ color: isDark ? '#a8a29e' : undefined }}
            />
          </Tooltip>

          {/* 快捷键帮助 */}
          <Tooltip title="快捷键帮助">
            <Button
              size="small"
              type="text"
              icon={<QuestionCircleOutlined />}
              onClick={() => setHelpVisible(true)}
              style={{ color: isDark ? '#a8a29e' : undefined }}
            />
          </Tooltip>
        </Space>

        <Space size={8}>
          {/* 节点统计 */}
          <Space size={4} style={{ marginRight: 4 }}>
            <Tag
              style={{
                margin: 0,
                fontSize: 11,
                lineHeight: '18px',
                padding: '0 6px',
                background: isDark ? '#44403c' : 'var(--color-primary-bg)',
                color: isDark ? '#22d3ee' : 'var(--color-primary)',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              <NodeIndexOutlined style={{ marginRight: 3 }} />
              {nodeCount} 节点
            </Tag>
            <Tag
              style={{
                margin: 0,
                fontSize: 11,
                lineHeight: '18px',
                padding: '0 6px',
                background: isDark ? '#44403c' : 'var(--color-accent-bg)',
                color: isDark ? '#fbbf24' : 'var(--color-accent)',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              L{depth}
            </Tag>
          </Space>

          {/* 保存状态 */}
          {saveStatus !== 'idle' && (
            <Text
              style={{
                fontSize: 12,
                color: saveStatusColor,
                transition: 'color var(--duration-fast) var(--ease-out)',
              }}
            >
              {saveStatus === 'saved' && <CheckCircleOutlined style={{ marginRight: 4 }} />}
              {saveStatusText}
            </Text>
          )}

          {/* 保存按钮 */}
          {!readOnly && (
            <Button
              size="small"
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleManualSave}
              loading={saveStatus === 'saving'}
            >
              保存
            </Button>
          )}

          {/* 只读标识 */}
          {readOnly && (
            <Tooltip title="只读模式">
              <Badge status="default" text={<Text style={{ fontSize: 12, color: isDark ? '#78716c' : 'var(--color-text-tertiary)' }}>只读</Text>} />
            </Tooltip>
          )}
        </Space>
      </div>

      {/* ====== 搜索栏 ====== */}
      {searchVisible && (
        <div
          style={{
            height: 40,
            minHeight: 40,
            display: 'flex',
            alignItems: 'center',
            padding: '0 12px',
            gap: 8,
            borderBottom: `1px solid ${isDark ? '#334155' : 'var(--color-border)'}`,
            background: isDark ? '#1c1917' : 'var(--color-gray-50)',
            flexShrink: 0,
          }}
        >
          <SearchOutlined style={{ color: isDark ? '#78716c' : 'var(--color-text-tertiary)', fontSize: 13 }} />
          <input
            ref={searchInputRef}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="搜索大纲内容..."
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: isDark ? '#e7e5e4' : 'var(--color-text)',
              fontSize: 13,
              fontFamily: 'var(--font-sans)',
            }}
          />
          {deferredSearchText && (
            <Text style={{ fontSize: 11, color: isDark ? '#78716c' : 'var(--color-text-tertiary)', whiteSpace: 'nowrap' }}>
              {searchMatchIndices.length} 个匹配
            </Text>
          )}
          <Button
            size="small"
            type="text"
            icon={<CloseOutlined />}
            onClick={closeSearch}
            style={{ color: isDark ? '#a8a29e' : undefined, padding: '0 4px' }}
          />
        </div>
      )}

      {/* 隐藏的文件导入输入 */}
      <input
        ref={importInputRef}
        type="file"
        accept=".md"
        style={{ display: 'none' }}
        onChange={handleImportFile}
      />

      {/* ====== 主体区域 ====== */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Markdown 编辑区 */}
        {showEditor && (
          <div
            style={{
              width: viewMode === 'markdown' ? '100%' : `${splitRatio * 100}%`,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              borderRight: showPreview ? 'none' : 'none',
              background: isDark ? '#292524' : 'var(--color-bg-container)',
              transition: isDragging ? 'none' : 'width var(--duration-normal) var(--ease-out)',
            }}
          >
            {/* 编辑区标题 */}
            <div
              style={{
                height: 32,
                minHeight: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 12px',
                borderBottom: `1px solid ${isDark ? '#44403c' : 'var(--color-border)'}`,
                background: isDark ? '#1c1917' : 'var(--color-gray-50)',
              }}
            >
              <Space size={6}>
                <FileMarkdownOutlined style={{ color: isDark ? '#22d3ee' : 'var(--color-primary)' }} />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: isDark ? '#a8a29e' : 'var(--color-text-secondary)',
                  }}
                >
                  Markdown
                </Text>
                {!readOnly && (
                  <Text
                    style={{
                      fontSize: 11,
                      color: isDark ? '#57534e' : 'var(--color-text-quaternary)',
                    }}
                  >
                    Tab建立下一级 / Enter建立同级
                  </Text>
                )}
              </Space>
              {readOnly && (
                <Text style={{ fontSize: 11, color: isDark ? '#57534e' : 'var(--color-text-quaternary)' }}>
                  <EyeOutlined style={{ marginRight: 4 }} />
                  只读
                </Text>
              )}
            </div>

            {/* 文本编辑区 */}
            <textarea
              ref={editorRef}
              value={content}
              onChange={handleContentChange}
              onKeyDown={handleKeyDown}
              readOnly={readOnly}
              spellCheck={false}
              style={{
                flex: 1,
                padding: '12px 16px',
                border: 'none',
                outline: 'none',
                resize: 'none',
                fontFamily: 'var(--font-mono)',
                fontSize: 13,
                lineHeight: 1.75,
                color: isDark ? '#e7e5e4' : 'var(--color-text)',
                background: 'transparent',
                tabSize: 2,
                caretColor: isDark ? '#22d3ee' : 'var(--color-primary)',
                letterSpacing: '0.01em',
              }}
              placeholder="在此输入 Markdown 内容...&#10;&#10;使用 # 创建标题层级&#10;## 二级分支&#10;### 三级子主题"
            />
          </div>
        )}

        {/* 分割线 */}
        {showEditor && showPreview && (
          <div
            onMouseDown={handleMouseDown}
            style={{
              width: 6,
              cursor: 'col-resize',
              background: isDragging
                ? (isDark ? '#22d3ee' : 'var(--color-primary)')
                : (isDark ? '#44403c' : 'var(--color-border)'),
              transition: isDragging ? 'none' : 'background-color var(--duration-fast) var(--ease-out)',
              position: 'relative',
              zIndex: 5,
              flexShrink: 0,
            }}
          >
            {/* 拖拽指示条 */}
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: 2,
                height: 32,
                borderRadius: 1,
                background: isDragging
                  ? (isDark ? '#22d3ee' : 'var(--color-primary)')
                  : (isDark ? '#78716c' : 'var(--color-gray-400)'),
                transition: 'background-color var(--duration-fast) var(--ease-out), height var(--duration-fast) var(--ease-out)',
              }}
            />
          </div>
        )}

        {/* 思维导图预览区 */}
        {showPreview && (
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* 预览区标题 */}
            <div
              style={{
                height: 32,
                minHeight: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 12px',
                borderBottom: `1px solid ${isDark ? '#44403c' : 'var(--color-border)'}`,
                background: isDark ? '#1c1917' : 'var(--color-gray-50)',
              }}
            >
              <Space size={6}>
                <ApartmentOutlined style={{ color: isDark ? '#22d3ee' : 'var(--color-primary)' }} />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: isDark ? '#a8a29e' : 'var(--color-text-secondary)',
                  }}
                >
                  思维导图
                </Text>
              </Space>
              <Space size={4}>
                <Tooltip title="适应视图">
                  <CompressOutlined
                    onClick={handleFit}
                    style={{
                      fontSize: 13,
                      cursor: 'pointer',
                      color: isDark ? '#78716c' : 'var(--color-text-quaternary)',
                      transition: 'color var(--duration-fast)',
                    }}
                    onMouseEnter={(e) => { (e.currentTarget.style.color = isDark ? '#22d3ee' : 'var(--color-primary)'); }}
                    onMouseLeave={(e) => { (e.currentTarget.style.color = isDark ? '#78716c' : 'var(--color-text-quaternary)'); }}
                  />
                </Tooltip>
              </Space>
            </div>

            {/* SVG 渲染区 */}
            <div
              ref={svgContainerRef}
              style={{
                flex: 1,
                overflow: 'hidden',
                background: themeVars['--markmap-bg-color'],
                transition: 'background-color var(--duration-normal) var(--ease-out)',
                position: 'relative',
              }}
            >
              <svg
                ref={svgRef}
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'block',
                  ...(Object.fromEntries(
                    Object.entries(themeVars).map(([k, v]) => [k, v])
                  ) as React.CSSProperties),
                }}
              />

              {/* 空状态提示 */}
              {nodeCount === 0 && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                    pointerEvents: 'none',
                  }}
                >
                  <ApartmentOutlined style={{ fontSize: 48, color: isDark ? '#44403c' : 'var(--color-gray-300)' }} />
                  <Text style={{ fontSize: 14, color: isDark ? '#78716c' : 'var(--color-text-tertiary)' }}>
                    在左侧输入 Markdown 内容生成思维导图
                  </Text>
                  <Text style={{ fontSize: 12, color: isDark ? '#57534e' : 'var(--color-text-quaternary)' }}>
                    使用 # 号创建标题层级
                  </Text>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 大纲面板 */}
        {outlineVisible && (
          <div
            style={{
              width: 240,
              flexShrink: 0,
              borderLeft: `1px solid ${isDark ? '#44403c' : 'var(--color-border)'}`,
              background: isDark ? '#292524' : 'var(--color-bg-container)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: 32,
                minHeight: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 12px',
                borderBottom: `1px solid ${isDark ? '#44403c' : 'var(--color-border)'}`,
                background: isDark ? '#1c1917' : 'var(--color-gray-50)',
              }}
            >
              <Space size={6}>
                <UnorderedListOutlined style={{ color: isDark ? '#22d3ee' : 'var(--color-primary)' }} />
                <Text style={{ fontSize: 12, fontWeight: 500, color: isDark ? '#a8a29e' : 'var(--color-text-secondary)' }}>
                  大纲
                </Text>
              </Space>
              <Text style={{ fontSize: 11, color: isDark ? '#57534e' : 'var(--color-text-quaternary)' }}>
                {nodeCount} 项
              </Text>
            </div>
            <div
              style={{
                flex: 1,
                overflow: 'auto',
                padding: '8px 0',
              }}
            >
              {outline.length === 0 ? (
                <div style={{ padding: '16px 12px', textAlign: 'center' }}>
                  <Text style={{ fontSize: 12, color: isDark ? '#57534e' : 'var(--color-text-quaternary)' }}>
                    暂无大纲内容
                  </Text>
                </div>
              ) : (
                outline.map((item, idx) => {
                  const isMatch = deferredSearchText.trim() && searchMatchIndices.includes(idx);
                  return (
                    <div
                      key={idx}
                      style={{
                        padding: '4px 12px',
                        paddingLeft: 12 + (item.level - 1) * 16,
                        cursor: 'pointer',
                        transition: 'background-color var(--duration-fast)',
                        background: isMatch
                          ? (isDark ? 'rgba(34, 211, 238, 0.15)' : 'rgba(8, 145, 178, 0.12)')
                          : 'transparent',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = isDark ? '#44403c' : 'var(--color-primary-bg)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = isMatch
                          ? (isDark ? 'rgba(34, 211, 238, 0.15)' : 'rgba(8, 145, 178, 0.12)')
                          : 'transparent';
                      }}
                    >
                      <Text
                        style={{
                          fontSize: item.level === 1 ? 13 : 12,
                          fontWeight: item.level <= 2 ? 500 : 400,
                          color: item.level === 1
                            ? (isDark ? '#e7e5e4' : 'var(--color-text)')
                            : item.level === 2
                              ? (isDark ? '#a8a29e' : 'var(--color-text-secondary)')
                              : (isDark ? '#78716c' : 'var(--color-text-tertiary)'),
                          lineHeight: '22px',
                        }}
                        ellipsis
                      >
                        {item.text}
                      </Text>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* ====== 底部状态栏 ====== */}
      <div
        style={{
          height: 28,
          minHeight: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          borderTop: `1px solid ${isDark ? '#44403c' : 'var(--color-border)'}`,
          background: isDark ? '#1c1917' : 'var(--color-gray-50)',
          flexShrink: 0,
        }}
      >
        <Space size={12}>
          <Text style={{ fontSize: 11, color: isDark ? '#57534e' : 'var(--color-text-quaternary)' }}>
            {nodeCount} 个节点 / {depth} 层深度
          </Text>
          <Text style={{ fontSize: 11, color: isDark ? '#57534e' : 'var(--color-text-quaternary)' }}>
            {layout === 'tree' ? '树形' : '径向'}布局
          </Text>
        </Space>
        <Space size={12}>
          {!readOnly && (
            <Text style={{ fontSize: 11, color: isDark ? '#57534e' : 'var(--color-text-quaternary)' }}>
              Ctrl+S 保存
            </Text>
          )}
          <Text style={{ fontSize: 11, color: isDark ? '#57534e' : 'var(--color-text-quaternary)' }}>
            {viewMode === 'split' ? '分屏' : viewMode === 'mindmap' ? '导图' : '编辑'}模式
          </Text>
        </Space>
      </div>

      {/* ====== 自定义主题编辑器 Modal ====== */}
      <Modal
        title="自定义主题"
        open={customThemeVisible}
        onCancel={() => setCustomThemeVisible(false)}
        onOk={handleSaveCustomTheme}
        okText="保存并应用"
        cancelText="取消"
        width={400}
        styles={{
          body: { padding: '16px 0' },
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[
            { key: '--markmap-node-color', label: '节点颜色' },
            { key: '--markmap-line-color', label: '连线颜色' },
            { key: '--markmap-bg-color', label: '背景颜色' },
            { key: '--markmap-node-text-color', label: '文字颜色' },
          ].map(({ key, label }) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Text style={{ width: 80, fontSize: 13, flexShrink: 0 }}>{label}</Text>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                <input
                  type="color"
                  value={customThemeColors[key] || '#000000'}
                  onChange={(e) => setCustomThemeColors((prev) => ({ ...prev, [key]: e.target.value }))}
                  style={{ width: 32, height: 32, border: 'none', cursor: 'pointer', borderRadius: 4 }}
                />
                <input
                  type="text"
                  value={customThemeColors[key] || ''}
                  onChange={(e) => setCustomThemeColors((prev) => ({ ...prev, [key]: e.target.value }))}
                  style={{
                    flex: 1,
                    border: `1px solid ${isDark ? '#44403c' : 'var(--color-border)'}`,
                    borderRadius: 'var(--radius-sm)',
                    padding: '4px 8px',
                    fontSize: 12,
                    background: isDark ? '#1c1917' : '#fff',
                    color: isDark ? '#e7e5e4' : 'var(--color-text)',
                    outline: 'none',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* ====== 快捷键帮助 Modal ====== */}
      <Modal
        title="快捷键帮助"
        open={helpVisible}
        onCancel={() => setHelpVisible(false)}
        footer={null}
        width={420}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          {SHORTCUT_HELP_ITEMS.map((item, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 0',
                borderBottom: idx < SHORTCUT_HELP_ITEMS.length - 1 ? `1px solid ${isDark ? '#334155' : 'var(--color-border)'}` : 'none',
              }}
            >
              <Text style={{ fontSize: 13, color: isDark ? '#a8a29e' : 'var(--color-text-secondary)' }}>{item.desc}</Text>
              <Tag
                style={{
                  margin: 0,
                  fontSize: 12,
                  padding: '2px 8px',
                  background: isDark ? '#44403c' : 'var(--color-gray-100)',
                  color: isDark ? '#e7e5e4' : 'var(--color-text)',
                  border: `1px solid ${isDark ? '#57534e' : 'var(--color-border)'}`,
                  borderRadius: 'var(--radius-sm)',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                {item.keys}
              </Tag>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};

export default MindMapEditor;
