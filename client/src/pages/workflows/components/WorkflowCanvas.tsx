import React, { useMemo, useState, useCallback, useRef, useEffect, type FC } from 'react';
import { Tag, Typography } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { getStateLabel } from '../types';

const { Text } = Typography;

interface WorkflowState {
  id: string;
  name: string;
  color?: string;
  description?: string;
}

interface WorkflowTransition {
  id: string;
  fromStateId: string;
  toStateId: string;
  name?: string | null;
  roles?: string[];
}

interface WorkflowCanvasProps {
  states: WorkflowState[];
  transitions: WorkflowTransition[];
  onDeleteTransition?: (transitionId: string) => void;
  canEdit?: boolean;
}

// 节点布局常量
const NODE_WIDTH = 140;
const NODE_HEIGHT = 60;
const CANVAS_PADDING = 40;
const H_SPACING = 200;
const V_SPACING = 120;

// 拖拽阈值
const DRAG_THRESHOLD = 3;

/**
 * 工作流可视化画布
 * 核心优化：
 * - 拖拽过程中通过React状态实时更新节点位置（非松开时才更新）
 * - 使用requestAnimationFrame节流，保证60fps流畅拖拽
 * - 使用ref存储拖拽状态，避免闭包陈旧引用问题
 * - 拖拽期间禁止其他状态更新触发不必要的重渲染
 */
const WorkflowCanvas: FC<WorkflowCanvasProps> = ({
  states,
  transitions,
  onDeleteTransition,
  canEdit = true,
}) => {
  const [hoveredTransition, setHoveredTransition] = useState<string | null>(null);
  const [selectedTransition, setSelectedTransition] = useState<string | null>(null);

  // 节点位置状态 - 拖拽时实时更新此状态
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({});

  // SVG引用
  const svgRef = useRef<SVGSVGElement>(null);

  // 拖拽状态 - 全部用ref管理，避免闭包问题
  const dragInfoRef = useRef<{
    isDragging: boolean;
    nodeId: string | null;
    offsetX: number;
    offsetY: number;
    hasMoved: boolean;
    startClientX: number;
    startClientY: number;
    rafId: number | null;
  }>({
    isDragging: false,
    nodeId: null,
    offsetX: 0,
    offsetY: 0,
    hasMoved: false,
    startClientX: 0,
    startClientY: 0,
    rafId: null,
  });

  // 初始化节点位置
  useEffect(() => {
    const positions: Record<string, { x: number; y: number }> = {};
    const cols = Math.min(states.length, 4);
    states.forEach((state, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      positions[state.id] = {
        x: CANVAS_PADDING + col * H_SPACING + NODE_WIDTH / 2,
        y: CANVAS_PADDING + row * V_SPACING + NODE_HEIGHT / 2,
      };
    });
    setNodePositions(positions);
  }, [states]);

  // 计算画布总尺寸
  const canvasSize = useMemo(() => {
    if (states.length === 0) return { width: 400, height: 200 };
    const maxCol = Math.min(states.length, 4);
    const maxRow = Math.ceil(states.length / 4);
    return {
      width: CANVAS_PADDING * 2 + (maxCol - 1) * H_SPACING + NODE_WIDTH,
      height: CANVAS_PADDING * 2 + (maxRow - 1) * V_SPACING + NODE_HEIGHT,
    };
  }, [states]);

  // 生成箭头路径
  const getArrowPath = useCallback(
    (line: { startX: number; startY: number; endX: number; endY: number }) => {
      const dx = line.endX - line.startX;
      const dy = line.endY - line.startY;
      const midX = (line.startX + line.endX) / 2;
      const midY = (line.startY + line.endY) / 2;
      if (Math.abs(dx) > Math.abs(dy)) {
        return `M ${line.startX} ${line.startY} C ${midX} ${line.startY}, ${midX} ${line.endY}, ${line.endX} ${line.endY}`;
      }
      return `M ${line.startX} ${line.startY} C ${line.startX} ${midY}, ${line.endX} ${midY}, ${line.endX} ${line.endY}`;
    },
    [],
  );

  // 状态颜色映射
  const getNodeColor = (state: WorkflowState) => {
    if (state.color) return state.color;
    const name = state.name.toLowerCase();
    if (name.includes('todo') || name.includes('待办')) return '#8c8c8c';
    if (name.includes('progress') || name.includes('进行中')) return '#0891b2';
    if (name.includes('review') || name.includes('审核') || name.includes('评审')) return '#9333ea';
    if (name.includes('done') || name.includes('完成')) return '#52c41a';
    if (name.includes('reject') || name.includes('驳回')) return '#ff4d4f';
    if (name.includes('block') || name.includes('阻塞')) return '#fa8c16';
    return '#0891b2';
  };

  // 获取鼠标在SVG中的坐标
  const getSVGPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }, []);

  // ---- 拖拽核心逻辑 ----
  // 使用ref存储最新的nodePositions，供mousemove回调读取
  const nodePositionsRef = useRef(nodePositions);
  nodePositionsRef.current = nodePositions;

  // 使用ref存储事件处理器，确保addEventListener/removeEventListener引用匹配
  const onMouseMoveRef = useRef<(e: MouseEvent) => void>(() => {});
  const onMouseUpRef = useRef<() => void>(() => {});

  // 创建稳定的事件包装函数（引用永远不变，确保add/remove匹配）
  const stableMouseMove = useCallback((e: MouseEvent) => {
    onMouseMoveRef.current(e);
  }, []);

  const stableMouseUp = useCallback(() => {
    onMouseUpRef.current();
  }, []);

  // 更新mousemove处理器（每次渲染时更新ref，确保闭包中引用最新值）
  onMouseMoveRef.current = (e: MouseEvent) => {
    const drag = dragInfoRef.current;
    if (!drag.isDragging || !drag.nodeId) return;

    // 必须在rAF之前保存鼠标坐标，因为rAF回调执行时事件对象可能已失效
    const clientX = e.clientX;
    const clientY = e.clientY;

    // 检查拖拽阈值
    if (!drag.hasMoved) {
      const dx = clientX - drag.startClientX;
      const dy = clientY - drag.startClientY;
      if (Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD) return;
      drag.hasMoved = true;
    }

    // 使用rAF节流，确保每帧最多更新一次
    if (drag.rafId !== null) return;

    drag.rafId = requestAnimationFrame(() => {
      drag.rafId = null;
      if (!drag.isDragging || !drag.nodeId) return;

      const point = getSVGPoint(clientX, clientY);
      const newX = point.x - drag.offsetX;
      const newY = point.y - drag.offsetY;

      // 边界限制
      const boundedX = Math.max(NODE_WIDTH / 2, Math.min(canvasSize.width - NODE_WIDTH / 2, newX));
      const boundedY = Math.max(NODE_HEIGHT / 2, Math.min(canvasSize.height - NODE_HEIGHT / 2, newY));

      // 实时更新React状态 - 节点跟随鼠标移动
      setNodePositions((prev) => ({
        ...prev,
        [drag.nodeId!]: { x: boundedX, y: boundedY },
      }));
    });
  };

  // 更新mouseup处理器
  onMouseUpRef.current = () => {
    const drag = dragInfoRef.current;

    // 取消待执行的rAF
    if (drag.rafId !== null) {
      cancelAnimationFrame(drag.rafId);
      drag.rafId = null;
    }

    // 重置拖拽状态
    drag.isDragging = false;
    drag.nodeId = null;
    drag.hasMoved = false;

    // 移除全局事件监听（使用稳定的包装函数）
    document.removeEventListener('mousemove', stableMouseMove);
    document.removeEventListener('mouseup', stableMouseUp);
  };

  // 鼠标按下 - 开始拖拽
  const handleMouseDown = useCallback((e: React.MouseEvent, nodeId: string) => {
    // 只响应左键
    if (e.button !== 0) return;
    e.preventDefault();

    const point = getSVGPoint(e.clientX, e.clientY);
    const currentPos = nodePositionsRef.current[nodeId];
    if (!currentPos) return;

    const drag = dragInfoRef.current;
    drag.isDragging = true;
    drag.nodeId = nodeId;
    drag.offsetX = point.x - currentPos.x;
    drag.offsetY = point.y - currentPos.y;
    drag.hasMoved = false;
    drag.startClientX = e.clientX;
    drag.startClientY = e.clientY;

    // 添加全局事件监听（使用稳定包装函数，确保add/remove引用匹配）
    document.addEventListener('mousemove', stableMouseMove);
    document.addEventListener('mouseup', stableMouseUp);
  }, [getSVGPoint, stableMouseMove, stableMouseUp]);

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      const drag = dragInfoRef.current;
      if (drag.rafId !== null) {
        cancelAnimationFrame(drag.rafId);
      }
      document.removeEventListener('mousemove', stableMouseMove);
      document.removeEventListener('mouseup', stableMouseUp);
    };
  }, [stableMouseMove, stableMouseUp]);

  if (states.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 40, color: '#8c8c8c' }}>
        暂无状态节点，请先添加状态
      </div>
    );
  }

  // 计算过渡连线数据
  const transitionLines = transitions
    .map((t) => {
      const fromPos = nodePositions[t.fromStateId];
      const toPos = nodePositions[t.toStateId];
      if (!fromPos || !toPos) return null;

      const dx = toPos.x - fromPos.x;
      const dy = toPos.y - fromPos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist === 0) return null;

      const nx = dx / dist;
      const ny = dy / dist;

      const startX = fromPos.x + nx * (NODE_WIDTH / 2);
      const startY = fromPos.y + ny * (NODE_HEIGHT / 2);
      const endX = toPos.x - nx * (NODE_WIDTH / 2 + 10);
      const endY = toPos.y - ny * (NODE_HEIGHT / 2 + 10);

      return {
        id: t.id,
        fromStateId: t.fromStateId,
        toStateId: t.toStateId,
        name: t.name,
        roles: t.roles,
        startX,
        startY,
        endX,
        endY,
      };
    })
    .filter(Boolean) as Array<{
    id: string;
    fromStateId: string;
    toStateId: string;
    name?: string | null;
    roles?: string[];
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  }>;

  return (
    <div
      style={{
        overflow: 'auto',
        border: '1px solid #f0f0f0',
        borderRadius: 8,
        background: '#fafbfc',
        padding: 8,
        userSelect: 'none',
      }}
    >
      <svg
        ref={svgRef}
        width={canvasSize.width}
        height={canvasSize.height}
        style={{ display: 'block', minWidth: '100%' }}
      >
        <defs>
          <pattern id="grid" width={40} height={40} patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#f0f0f0" strokeWidth={0.5} />
          </pattern>
          <marker id="arrowhead" markerWidth={10} markerHeight={7} refX={10} refY={3.5} orient="auto">
            <polygon points="0 0, 10 3.5, 0 7" fill="#78716c" />
          </marker>
          <marker id="arrowhead-hover" markerWidth={10} markerHeight={7} refX={10} refY={3.5} orient="auto">
            <polygon points="0 0, 10 3.5, 0 7" fill="#0891b2" />
          </marker>
          <marker id="arrowhead-selected" markerWidth={10} markerHeight={7} refX={10} refY={3.5} orient="auto">
            <polygon points="0 0, 10 3.5, 0 7" fill="#ff4d4f" />
          </marker>
          <filter id="nodeShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx={0} dy={2} stdDeviation={4} floodColor="#00000020" />
          </filter>
          <filter id="nodeShadowHover" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx={0} dy={4} stdDeviation={8} floodColor="#0891b230" />
          </filter>
          <filter id="nodeShadowDragging" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx={0} dy={8} stdDeviation={12} floodColor="#0891b250" />
          </filter>
        </defs>

        <rect width="100%" height="100%" fill="url(#grid)" />

        {/* 过渡连线 */}
        {transitionLines.map((line) => {
          const isHovered = hoveredTransition === line.id;
          const isSelected = selectedTransition === line.id;
          const strokeColor = isSelected ? '#ff4d4f' : isHovered ? '#0891b2' : '#a8a29e';
          const markerEnd = isSelected
            ? 'url(#arrowhead-selected)'
            : isHovered
              ? 'url(#arrowhead-hover)'
              : 'url(#arrowhead)';
          const strokeWidth = isHovered || isSelected ? 2.5 : 1.5;

          return (
            <g key={line.id}>
              <path
                d={getArrowPath(line)}
                fill="none"
                stroke="transparent"
                strokeWidth={12}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredTransition(line.id)}
                onMouseLeave={() => setHoveredTransition(null)}
                onClick={() =>
                  setSelectedTransition((prev) => (prev === line.id ? null : line.id))
                }
              />
              <path
                d={getArrowPath(line)}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                markerEnd={markerEnd}
                style={{
                  cursor: 'pointer',
                  transition: 'stroke 0.2s, stroke-width 0.2s',
                }}
              />

              {(line.name || (line.roles && line.roles.length > 0)) && (
                <g
                  onMouseEnter={() => setHoveredTransition(line.id)}
                  onMouseLeave={() => setHoveredTransition(null)}
                >
                  <rect
                    x={(line.startX + line.endX) / 2 - 60}
                    y={(line.startY + line.endY) / 2 - 22}
                    width={120}
                    height={isHovered || isSelected ? 44 : 24}
                    rx={4}
                    fill="white"
                    stroke={isHovered ? '#0891b2' : '#e2e8f0'}
                    strokeWidth={1}
                  />
                  <text
                    x={(line.startX + line.endX) / 2}
                    y={(line.startY + line.endY) / 2 - 8}
                    textAnchor="middle"
                    fontSize={11}
                    fill={isHovered ? '#0891b2' : '#57534e'}
                    fontWeight={isHovered ? 500 : 400}
                  >
                    {line.name || ''}
                  </text>
                  {(isHovered || isSelected) && line.roles && line.roles.length > 0 && (
                    <text
                      x={(line.startX + line.endX) / 2}
                      y={(line.startY + line.endY) / 2 + 8}
                      textAnchor="middle"
                      fontSize={10}
                      fill="#8c8c8c"
                    >
                      {line.roles.join(', ')}
                    </text>
                  )}
                </g>
              )}

              {canEdit && (isHovered || isSelected) && onDeleteTransition && (
                <foreignObject
                  x={(line.startX + line.endX) / 2 - 12}
                  y={(line.startY + line.endY) / 2 + 5}
                  width={24}
                  height={24}
                >
                  <div
                    style={{
                      width: 24,
                      height: 24,
                      background: '#ff4d4f',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: '#fff',
                      fontSize: 12,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteTransition(line.id);
                    }}
                    title="删除此转换"
                  >
                    <DeleteOutlined />
                  </div>
                </foreignObject>
              )}
            </g>
          );
        })}

        {/* 状态节点 */}
        {states.map((state) => {
          const pos = nodePositions[state.id];
          if (!pos) return null;
          const color = getNodeColor(state);

          const inCount = transitions.filter((t) => t.toStateId === state.id).length;
          const outCount = transitions.filter((t) => t.fromStateId === state.id).length;
          const isDragging = dragInfoRef.current.isDragging && dragInfoRef.current.nodeId === state.id;

          return (
            <g
              key={state.id}
              data-node-id={state.id}
              filter={isDragging ? 'url(#nodeShadowDragging)' : 'url(#nodeShadow)'}
              style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
              onMouseDown={(e) => handleMouseDown(e, state.id)}
            >
              <rect
                x={pos.x - NODE_WIDTH / 2}
                y={pos.y - NODE_HEIGHT / 2}
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                rx={10}
                fill="white"
                stroke={color}
                strokeWidth={isDragging ? 3 : 2.5}
                style={{
                  transition: isDragging ? 'none' : 'all 0.2s',
                }}
              />

              <rect
                x={pos.x - NODE_WIDTH / 2}
                y={pos.y - NODE_HEIGHT / 2}
                width={NODE_WIDTH}
                height={4}
                rx={2}
                fill={color}
                style={{ pointerEvents: 'none' }}
              />

              <text
                x={pos.x}
                y={pos.y - 6}
                textAnchor="middle"
                fontSize={14}
                fontWeight={600}
                fill="#1c1917"
                style={{ pointerEvents: 'none' }}
              >
                {getStateLabel(state.name)}
              </text>

              <text
                x={pos.x}
                y={pos.y + 14}
                textAnchor="middle"
                fontSize={10}
                fill="#8c8c8c"
                style={{ pointerEvents: 'none' }}
              >
                {state.name}
              </text>

              {(inCount > 0 || outCount > 0) && (
                <g style={{ pointerEvents: 'none' }}>
                  <rect
                    x={pos.x + NODE_WIDTH / 2 - 30}
                    y={pos.y - NODE_HEIGHT / 2 - 10}
                    width={30}
                    height={16}
                    rx={8}
                    fill={color}
                    opacity={0.15}
                  />
                  <text
                    x={pos.x + NODE_WIDTH / 2 - 15}
                    y={pos.y - NODE_HEIGHT / 2 + 2}
                    textAnchor="middle"
                    fontSize={10}
                    fill={color}
                    fontWeight={500}
                  >
                    {inCount}+{outCount}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      <div
        style={{
          display: 'flex',
          gap: 16,
          padding: '8px 16px',
          borderTop: '1px solid #f0f0f0',
          flexWrap: 'wrap',
          marginTop: 8,
        }}
      >
        <Text type="secondary" style={{ fontSize: 12 }}>
          图例:
        </Text>
        {states.slice(0, 6).map((s) => (
          <Tag key={s.id} color={getNodeColor(s)} style={{ fontSize: 11, margin: 0 }}>
            {getStateLabel(s.name)}
          </Tag>
        ))}
        <Text type="secondary" style={{ fontSize: 12 }}>
          拖拽节点可调整位置，点击连线查看详情
        </Text>
      </div>
    </div>
  );
};

export default WorkflowCanvas;