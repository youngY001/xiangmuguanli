import { useState, useCallback, useRef, useEffect, useMemo, memo, useSyncExternalStore, type FC } from 'react';
import ELK from 'elkjs/lib/elk.bundled.js';
import {
  ReactFlow,
  ReactFlowProvider,
  Controls,
  MiniMap,
  Background,
  Handle,
  Position,
  NodeResizer,
  applyNodeChanges,
  applyEdgeChanges,
  reconnectEdge,
  useReactFlow,
  useOnSelectionChange,
  type Node,
  type Edge,
  type Connection,
  type NodeTypes,
  type EdgeTypes,
  type NodeProps,
  type NodeChange,
  type EdgeChange,
  type ReconnectEdge,
  BackgroundVariant,
  MarkerType,
  ConnectionLineType,
  useStore,
  useStoreApi,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Button, Space, Input, ColorPicker, Typography, Tooltip, Divider, Tag,
  Dropdown, Modal, Select, App,
} from 'antd';
import type { MenuProps } from 'antd';
import type { InputRef } from 'antd';
import {
  PlayCircleOutlined,
  PlusOutlined,
  ClearOutlined,
  SaveOutlined,
  DeleteOutlined,
  FileTextOutlined,
  DatabaseOutlined,
  QuestionCircleOutlined,
  CheckCircleOutlined,
  UndoOutlined,
  RedoOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
  ExpandOutlined,
  TeamOutlined,
  BranchesOutlined,
  CommentOutlined,
  AimOutlined,
  ThunderboltOutlined,
  EditOutlined,
  ClockCircleOutlined,
  HddOutlined,
  CopyOutlined,
  ScissorOutlined,
  SnippetsOutlined,
  AlignLeftOutlined,
  AlignCenterOutlined,
  AlignRightOutlined,
  VerticalAlignTopOutlined,
  VerticalAlignMiddleOutlined,
  VerticalAlignBottomOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  CameraOutlined,
  FileImageOutlined,
  KeyOutlined,
  SwapOutlined,
  BorderTopOutlined,
  BorderBottomOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  SelectOutlined,
  LockOutlined,
  UnlockOutlined,
  SearchOutlined,
  PrinterOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
  AppstoreOutlined,
  UpOutlined,
  DownOutlined,
  FileMarkdownOutlined,
  BgColorsOutlined,
  CodeOutlined,
  SafetyCertificateOutlined,
  ApartmentOutlined,
  EyeOutlined,
  GroupOutlined,
  CompressOutlined,
  MailOutlined,
  RobotOutlined,
  PauseOutlined,
  StepForwardOutlined,
  StepBackwardOutlined,
  CloseOutlined,
  ExclamationCircleOutlined,
  CheckOutlined,
} from '@ant-design/icons';
import { toPng, toSvg } from 'html-to-image';

const { Text } = Typography;

/* ==================== 类型定义 ==================== */

interface FlowchartEditorProps {
  nodesData: string;
  edgesData: string;
  onSave: (nodes: string, edges: string) => void;
  readOnly?: boolean;
}

interface SwimlaneLane {
  id: string;
  label: string;
  color: string;
}

interface CustomNodeData {
  label: string;
  nodeType: string;
  color?: string;
  description?: string;
  locked?: boolean;
  swimlaneLabel?: string;
  swimlaneDirection?: 'horizontal' | 'vertical';
  lanes?: SwimlaneLane[];
  width?: number;
  height?: number;
  [key: string]: unknown;
}

/* ==================== 常量配置 ==================== */

const DEFAULT_COLORS: Record<string, string> = {
  startEnd: '#22c55e',
  process: '#0891b2',
  decision: '#f97316',
  data: '#9333ea',
  document: '#06b6d4',
  subProcess: '#6366f1',
  annotation: '#78716c',
  swimlane: '#334155',
  connector: '#eab308',
  preparation: '#14b8a6',
  manualInput: '#f43f5e',
  delay: '#a855f7',
  storedData: '#0ea5e9',
  timerEvent: '#f59e0b',
  errorEvent: '#ef4444',
  messageEvent: '#3b82f6',
  parallelGateway: '#8b5cf6',
};

const NODE_TYPE_LABELS: Record<string, string> = {
  startEnd: '终止符',
  process: '处理',
  decision: '判断',
  data: '输入/输出',
  document: '文档',
  subProcess: '预定义处理',
  annotation: '注释',
  swimlane: '泳道',
  connector: '连接符',
  preparation: '准备',
  manualInput: '手动输入',
  delay: '延迟',
  storedData: '存储数据',
  timerEvent: '定时器事件',
  errorEvent: '错误事件',
  messageEvent: '消息事件',
  parallelGateway: '并行网关',
};

const NODE_TYPE_ICONS: Record<string, React.ReactNode> = {
  startEnd: <PlayCircleOutlined />,
  process: <PlusOutlined />,
  decision: <QuestionCircleOutlined />,
  data: <DatabaseOutlined />,
  document: <FileTextOutlined />,
  subProcess: <BranchesOutlined />,
  annotation: <CommentOutlined />,
  swimlane: <TeamOutlined />,
  connector: <AimOutlined />,
  preparation: <ThunderboltOutlined />,
  manualInput: <EditOutlined />,
  delay: <ClockCircleOutlined />,
  storedData: <HddOutlined />,
  timerEvent: <ClockCircleOutlined />,
  errorEvent: <ThunderboltOutlined />,
  messageEvent: <MailOutlined />,
  parallelGateway: <PlusOutlined />,
};

const SWIMLANE_COLORS = ['#0891b2', '#22c55e', '#f97316', '#9333ea', '#ef4444', '#06b6d4'];

/* SVG 形状预览图标（16x16） */
const SHAPE_PREVIEW: Record<string, React.ReactNode> = {
  startEnd: <svg width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="3" width="14" height="10" rx="5" fill="none" stroke="#22c55e" strokeWidth="1.5" /></svg>,
  process: <svg width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="3" width="14" height="10" rx="2" fill="none" stroke="#0891b2" strokeWidth="1.5" /></svg>,
  decision: <svg width="16" height="16" viewBox="0 0 16 16"><polygon points="8,1 15,8 8,15 1,8" fill="none" stroke="#f97316" strokeWidth="1.5" /></svg>,
  data: <svg width="16" height="16" viewBox="0 0 16 16"><polygon points="3,3 15,3 13,13 1,13" fill="none" stroke="#9333ea" strokeWidth="1.5" /></svg>,
  document: <svg width="16" height="16" viewBox="0 0 16 16"><path d="M1,3 L15,3 L15,11 Q11,14 8,11 Q5,8 1,11 Z" fill="none" stroke="#06b6d4" strokeWidth="1.5" /></svg>,
  subProcess: <svg width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="3" width="14" height="10" rx="2" fill="none" stroke="#6366f1" strokeWidth="1.5" /><line x1="4" y1="3" x2="4" y2="13" stroke="#6366f1" strokeWidth="1" /><line x1="5" y1="3" x2="5" y2="13" stroke="#6366f1" strokeWidth="1" /></svg>,
  annotation: <svg width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="3" width="14" height="10" rx="1" fill="none" stroke="#78716c" strokeWidth="1.5" strokeDasharray="3 2" /></svg>,
  connector: <svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="none" stroke="#eab308" strokeWidth="1.5" /></svg>,
  preparation: <svg width="16" height="16" viewBox="0 0 16 16"><polygon points="4,3 12,3 16,8 12,13 4,13 0,8" fill="none" stroke="#14b8a6" strokeWidth="1.5" /></svg>,
  manualInput: <svg width="16" height="16" viewBox="0 0 16 16"><polygon points="1,5 15,3 15,13 1,13" fill="none" stroke="#f43f5e" strokeWidth="1.5" /></svg>,
  delay: <svg width="16" height="16" viewBox="0 0 16 16"><path d="M1,3 L10,3 Q15,3 15,8 Q15,13 10,13 L1,13 Z" fill="none" stroke="#a855f7" strokeWidth="1.5" /></svg>,
  storedData: <svg width="16" height="16" viewBox="0 0 16 16"><path d="M1,4 Q8,1 15,4 Q8,7 1,4 Z" fill="none" stroke="#0ea5e9" strokeWidth="1.2" /><path d="M1,4 L1,12 Q8,15 15,12 L15,4" fill="none" stroke="#0ea5e9" strokeWidth="1.2" /></svg>,
  timerEvent: <svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="none" stroke="#f59e0b" strokeWidth="1.5" /><line x1="8" y1="5" x2="8" y2="8" stroke="#f59e0b" strokeWidth="1.2" /><line x1="8" y1="8" x2="11" y2="8" stroke="#f59e0b" strokeWidth="1.2" /></svg>,
  errorEvent: <svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="none" stroke="#ef4444" strokeWidth="1.5" /><line x1="5" y1="5" x2="11" y2="11" stroke="#ef4444" strokeWidth="1.5" /><line x1="11" y1="5" x2="5" y2="11" stroke="#ef4444" strokeWidth="1.5" /></svg>,
  messageEvent: <svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="none" stroke="#3b82f6" strokeWidth="1.5" /><path d="M5,6 L11,6 L11,10 L5,10 Z" fill="none" stroke="#3b82f6" strokeWidth="1" /><polyline points="5,6 8,8.5 11,6" fill="none" stroke="#3b82f6" strokeWidth="1" /></svg>,
  parallelGateway: <svg width="16" height="16" viewBox="0 0 16 16"><polygon points="8,1 15,8 8,15 1,8" fill="none" stroke="#8b5cf6" strokeWidth="1.5" /><line x1="5" y1="8" x2="11" y2="8" stroke="#8b5cf6" strokeWidth="1.5" /><line x1="8" y1="5" x2="8" y2="11" stroke="#8b5cf6" strokeWidth="1.5" /></svg>,
  swimlane: <svg width="16" height="16" viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" rx="1" fill="none" stroke="#334155" strokeWidth="1.5" /><line x1="1" y1="5" x2="15" y2="5" stroke="#334155" strokeWidth="1" /></svg>,
};

/* 图形面板分类 */
const SHAPE_CATEGORIES = [
  {
    title: '基本形状',
    items: [
      { type: 'startEnd', label: '开始/结束', extraData: { label: '开始' } },
      { type: 'process', label: '处理' },
      { type: 'decision', label: '判断' },
      { type: 'data', label: '输入/输出' },
    ],
  },
  {
    title: '扩展形状',
    items: [
      { type: 'document', label: '文档' },
      { type: 'subProcess', label: '预定义处理' },
      { type: 'preparation', label: '准备' },
      { type: 'manualInput', label: '手动输入' },
      { type: 'delay', label: '延迟' },
      { type: 'storedData', label: '存储数据' },
    ],
  },
  {
    title: '辅助元素',
    items: [
      { type: 'connector', label: '连接符' },
      { type: 'annotation', label: '注释' },
      { type: 'swimlane', label: '泳道' },
    ],
  },
  {
    title: 'BPMN 事件',
    items: [
      { type: 'timerEvent', label: '定时器事件' },
      { type: 'errorEvent', label: '错误事件' },
      { type: 'messageEvent', label: '消息事件' },
    ],
  },
  {
    title: 'BPMN 网关',
    items: [
      { type: 'parallelGateway', label: '并行网关' },
    ],
  },
];

/* ==================== 流程图模板库 ==================== */

interface FlowchartTemplate {
  key: string;
  name: string;
  description: string;
  nodes: Node[];
  edges: Edge[];
}

const FLOWCHART_TEMPLATES: FlowchartTemplate[] = [
  {
    key: 'basic',
    name: '基本流程图',
    description: '开始→处理→判断→处理→结束，最基础的流程图模板',
    nodes: [
      { id: 't_node_0', type: 'startEnd', position: { x: 300, y: 50 }, data: { label: '开始', nodeType: 'startEnd', color: '#22c55e' } },
      { id: 't_node_1', type: 'process', position: { x: 280, y: 170 }, data: { label: '处理步骤', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_2', type: 'decision', position: { x: 280, y: 310 }, data: { label: '是否通过?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_3', type: 'process', position: { x: 280, y: 470 }, data: { label: '执行操作', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_4', type: 'process', position: { x: 520, y: 310 }, data: { label: '返回修改', nodeType: 'process', color: '#9333ea' } },
      { id: 't_node_5', type: 'startEnd', position: { x: 300, y: 590 }, data: { label: '结束', nodeType: 'startEnd', color: '#ef4444' } },
    ],
    edges: [
      { id: 't_edge_0', source: 't_node_0', target: 't_node_1', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_1', source: 't_node_1', target: 't_node_2', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_2', source: 't_node_2', target: 't_node_3', type: 'smoothstep', label: '是', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_3', source: 't_node_2', target: 't_node_4', type: 'smoothstep', label: '否', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_4', source: 't_node_4', target: 't_node_1', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_5', source: 't_node_3', target: 't_node_5', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
    ],
  },
  {
    key: 'approval',
    name: '审批流程',
    description: '提交→部门审批→领导审批→通过/驳回，适用于OA审批场景',
    nodes: [
      { id: 't_node_0', type: 'startEnd', position: { x: 300, y: 50 }, data: { label: '提交申请', nodeType: 'startEnd', color: '#22c55e' } },
      { id: 't_node_1', type: 'process', position: { x: 280, y: 170 }, data: { label: '填写申请表', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_2', type: 'process', position: { x: 280, y: 290 }, data: { label: '部门主管审批', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_3', type: 'decision', position: { x: 280, y: 420 }, data: { label: '部门是否同意?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_4', type: 'process', position: { x: 280, y: 580 }, data: { label: '领导审批', nodeType: 'process', color: '#6366f1' } },
      { id: 't_node_5', type: 'decision', position: { x: 280, y: 720 }, data: { label: '领导是否同意?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_6', type: 'startEnd', position: { x: 280, y: 880 }, data: { label: '审批通过', nodeType: 'startEnd', color: '#22c55e' } },
      { id: 't_node_7', type: 'process', position: { x: 540, y: 420 }, data: { label: '驳回修改', nodeType: 'process', color: '#ef4444' } },
      { id: 't_node_8', type: 'startEnd', position: { x: 540, y: 720 }, data: { label: '审批驳回', nodeType: 'startEnd', color: '#ef4444' } },
    ],
    edges: [
      { id: 't_edge_0', source: 't_node_0', target: 't_node_1', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_1', source: 't_node_1', target: 't_node_2', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_2', source: 't_node_2', target: 't_node_3', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_3', source: 't_node_3', target: 't_node_4', type: 'smoothstep', label: '同意', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_4', source: 't_node_3', target: 't_node_7', type: 'smoothstep', label: '驳回', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_5', source: 't_node_7', target: 't_node_1', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_6', source: 't_node_4', target: 't_node_5', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_7', source: 't_node_5', target: 't_node_6', type: 'smoothstep', label: '同意', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_8', source: 't_node_5', target: 't_node_8', type: 'smoothstep', label: '驳回', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
    ],
  },
  {
    key: 'dev',
    name: '项目开发流程',
    description: '需求→设计→开发→测试→上线，适用于软件项目开发场景',
    nodes: [
      { id: 't_node_0', type: 'startEnd', position: { x: 300, y: 50 }, data: { label: '项目启动', nodeType: 'startEnd', color: '#22c55e' } },
      { id: 't_node_1', type: 'process', position: { x: 280, y: 170 }, data: { label: '需求分析', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_2', type: 'document', position: { x: 280, y: 290 }, data: { label: '需求文档', nodeType: 'document', color: '#06b6d4' } },
      { id: 't_node_3', type: 'process', position: { x: 280, y: 420 }, data: { label: 'UI/UX设计', nodeType: 'process', color: '#9333ea' } },
      { id: 't_node_4', type: 'decision', position: { x: 280, y: 560 }, data: { label: '设计评审?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_5', type: 'process', position: { x: 280, y: 720 }, data: { label: '编码开发', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_6', type: 'process', position: { x: 280, y: 840 }, data: { label: '测试验证', nodeType: 'process', color: '#14b8a6' } },
      { id: 't_node_7', type: 'decision', position: { x: 280, y: 980 }, data: { label: '测试通过?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_8', type: 'startEnd', position: { x: 280, y: 1140 }, data: { label: '上线部署', nodeType: 'startEnd', color: '#22c55e' } },
      { id: 't_node_9', type: 'process', position: { x: 540, y: 560 }, data: { label: '修改设计', nodeType: 'process', color: '#ef4444' } },
      { id: 't_node_10', type: 'process', position: { x: 540, y: 980 }, data: { label: '修复缺陷', nodeType: 'process', color: '#ef4444' } },
    ],
    edges: [
      { id: 't_edge_0', source: 't_node_0', target: 't_node_1', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_1', source: 't_node_1', target: 't_node_2', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_2', source: 't_node_2', target: 't_node_3', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_3', source: 't_node_3', target: 't_node_4', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_4', source: 't_node_4', target: 't_node_5', type: 'smoothstep', label: '通过', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_5', source: 't_node_4', target: 't_node_9', type: 'smoothstep', label: '不通过', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_6', source: 't_node_9', target: 't_node_3', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_7', source: 't_node_5', target: 't_node_6', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_8', source: 't_node_6', target: 't_node_7', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_9', source: 't_node_7', target: 't_node_8', type: 'smoothstep', label: '通过', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_10', source: 't_node_7', target: 't_node_10', type: 'smoothstep', label: '不通过', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_11', source: 't_node_10', target: 't_node_5', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
    ],
  },
  {
    key: 'issue',
    name: '问题处理流程',
    description: '发现问题→分析→判断→解决→验证→关闭，适用于问题跟踪场景',
    nodes: [
      { id: 't_node_0', type: 'startEnd', position: { x: 300, y: 50 }, data: { label: '发现问题', nodeType: 'startEnd', color: '#ef4444' } },
      { id: 't_node_1', type: 'process', position: { x: 280, y: 170 }, data: { label: '问题记录', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_2', type: 'process', position: { x: 280, y: 290 }, data: { label: '原因分析', nodeType: 'process', color: '#9333ea' } },
      { id: 't_node_3', type: 'decision', position: { x: 280, y: 420 }, data: { label: '能否解决?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_4', type: 'process', position: { x: 280, y: 580 }, data: { label: '实施解决方案', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_5', type: 'process', position: { x: 280, y: 700 }, data: { label: '验证结果', nodeType: 'process', color: '#14b8a6' } },
      { id: 't_node_6', type: 'decision', position: { x: 280, y: 840 }, data: { label: '验证通过?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_7', type: 'startEnd', position: { x: 280, y: 1000 }, data: { label: '关闭问题', nodeType: 'startEnd', color: '#22c55e' } },
      { id: 't_node_8', type: 'process', position: { x: 540, y: 420 }, data: { label: '升级处理', nodeType: 'process', color: '#6366f1' } },
    ],
    edges: [
      { id: 't_edge_0', source: 't_node_0', target: 't_node_1', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_1', source: 't_node_1', target: 't_node_2', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_2', source: 't_node_2', target: 't_node_3', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_3', source: 't_node_3', target: 't_node_4', type: 'smoothstep', label: '能', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_4', source: 't_node_3', target: 't_node_8', type: 'smoothstep', label: '不能', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_5', source: 't_node_8', target: 't_node_4', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_6', source: 't_node_4', target: 't_node_5', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_7', source: 't_node_5', target: 't_node_6', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_8', source: 't_node_6', target: 't_node_7', type: 'smoothstep', label: '通过', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_9', source: 't_node_6', target: 't_node_4', type: 'smoothstep', label: '不通过', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
    ],
  },
  {
    key: 'procurement',
    name: '采购流程',
    description: '申请→审批→询价→合同→验收→付款，适用于采购管理场景',
    nodes: [
      { id: 't_node_0', type: 'startEnd', position: { x: 300, y: 50 }, data: { label: '采购申请', nodeType: 'startEnd', color: '#22c55e' } },
      { id: 't_node_1', type: 'process', position: { x: 280, y: 170 }, data: { label: '填写采购单', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_2', type: 'decision', position: { x: 280, y: 310 }, data: { label: '审批通过?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_3', type: 'process', position: { x: 280, y: 470 }, data: { label: '询价比价', nodeType: 'process', color: '#9333ea' } },
      { id: 't_node_4', type: 'document', position: { x: 280, y: 590 }, data: { label: '签订合同', nodeType: 'document', color: '#06b6d4' } },
      { id: 't_node_5', type: 'process', position: { x: 280, y: 710 }, data: { label: '验收货物', nodeType: 'process', color: '#14b8a6' } },
      { id: 't_node_6', type: 'decision', position: { x: 280, y: 850 }, data: { label: '验收合格?', nodeType: 'decision', color: '#f97316' } },
      { id: 't_node_7', type: 'process', position: { x: 280, y: 1010 }, data: { label: '付款结算', nodeType: 'process', color: '#0891b2' } },
      { id: 't_node_8', type: 'startEnd', position: { x: 280, y: 1130 }, data: { label: '流程结束', nodeType: 'startEnd', color: '#22c55e' } },
      { id: 't_node_9', type: 'startEnd', position: { x: 540, y: 310 }, data: { label: '审批驳回', nodeType: 'startEnd', color: '#ef4444' } },
      { id: 't_node_10', type: 'process', position: { x: 540, y: 850 }, data: { label: '退货/换货', nodeType: 'process', color: '#ef4444' } },
    ],
    edges: [
      { id: 't_edge_0', source: 't_node_0', target: 't_node_1', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_1', source: 't_node_1', target: 't_node_2', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_2', source: 't_node_2', target: 't_node_3', type: 'smoothstep', label: '通过', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_3', source: 't_node_2', target: 't_node_9', type: 'smoothstep', label: '驳回', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_4', source: 't_node_3', target: 't_node_4', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_5', source: 't_node_4', target: 't_node_5', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_6', source: 't_node_5', target: 't_node_6', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_7', source: 't_node_6', target: 't_node_7', type: 'smoothstep', label: '合格', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_8', source: 't_node_6', target: 't_node_10', type: 'smoothstep', label: '不合格', sourceHandle: 'right', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 }, labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 }, labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 } },
      { id: 't_edge_9', source: 't_node_10', target: 't_node_5', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
      { id: 't_edge_10', source: 't_node_7', target: 't_node_8', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' }, style: { stroke: '#a8a29e', strokeWidth: 2 } },
    ],
  },
];

/* ==================== 性能优化：提取常量样式 ==================== */
const NODE_RESIZER_HANDLE_STYLE = { width: 8, height: 8, borderRadius: 2 } as const;
const commonHandleStyle = { width: 10, height: 10, borderRadius: 5, border: '2px solid' } as const;
const STOP_PROPAGATION = (e: React.MouseEvent) => e.stopPropagation();

/* ==================== 工具函数 ==================== */

const glowShadow = (color: string) =>
  `0 0 12px ${color}40, 0 4px 16px ${color}25, 0 2px 6px rgba(0,0,0,0.15)`;

const gradientBg = (color: string) =>
  `linear-gradient(135deg, ${color}18, ${color}08)`;

const clipPathFillBg = `linear-gradient(135deg, #1c1917, #0c0a09)`;

/* ==================== 弹窗统一样式 ==================== */

const MODAL_STYLES = {
  header: {
    background: 'linear-gradient(135deg, #1c1917, #0c0a09)',
    borderBottom: '1px solid #334155',
    color: '#fdeded',
    fontSize: 15,
    fontWeight: 600,
  },
  body: {
    background: '#0c0a09',
    padding: '20px 24px',
  },
  content: {
    background: '#1c1c1c',
    border: '1px solid #334155',
    borderRadius: 12,
    boxShadow: '0 24px 80px rgba(0,0,0,0.5), 0 0 1px rgba(255,255,255,0.1)',
  },
  mask: {
    background: 'rgba(0, 0, 0, 0.6)',
    backdropFilter: 'blur(4px)',
  },
} as const;

const MODAL_LABEL_STYLE: React.CSSProperties = {
  display: 'block',
  marginBottom: 8,
  color: '#a8a29e',
  fontSize: 13,
};

const MODAL_INPUT_STYLE: React.CSSProperties = {
  background: '#1c1917',
  border: '1px solid #334155',
  borderRadius: 8,
  color: '#e7e5e4',
};

function parseJsonSafely(json: string): unknown[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/* ==================== 可编辑节点包装器 ==================== */

interface EditableNodeWrapperProps {
  children: React.ReactNode;
  nodeId: string;
  data: CustomNodeData;
  selected: boolean;
  color: string;
  readOnly?: boolean;
}

const EditableNodeWrapper = memo(function EditableNodeWrapper({ children, nodeId, data, selected: _selected, color, readOnly }: EditableNodeWrapperProps) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(data.label);
  const inputRef = useRef<HTMLInputElement>(null);
  const reactFlowInstance = useReactFlow();

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  useEffect(() => {
    setEditValue(data.label);
  }, [data.label]);

  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    if (readOnly) return;
    e.stopPropagation();
    setEditing(true);
    setEditValue(data.label);
  }, [readOnly, data.label]);

  const handleSave = useCallback(() => {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== data.label) {
      reactFlowInstance.setNodes((nds) =>
        nds.map((n) => n.id === nodeId ? { ...n, data: { ...n.data, label: trimmed } } : n)
      );
    }
    setEditing(false);
  }, [reactFlowInstance, nodeId, editValue, data.label]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      setEditValue(data.label);
      setEditing(false);
    }
  }, [handleSave, data.label]);

  const nodeStyle: React.CSSProperties = {
    position: 'relative',
    cursor: readOnly ? 'default' : 'grab',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    touchAction: 'none',
  };

  if (editing) {
    return (
      <div
        onDoubleClick={handleDoubleClick}
        style={{
          outline: `2px solid ${color}`,
          outlineOffset: 2,
          borderRadius: 4,
          position: 'relative',
        }}
      >
        {children}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10,
            padding: '4px 8px',
          }}
          onClick={STOP_PROPAGATION}
        >
          <input
            ref={inputRef}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={handleSave}
            onKeyDown={handleKeyDown}
            style={{
              background: 'rgba(28, 25, 23, 0.95)',
              border: `1.5px solid ${color}`,
              borderRadius: 4,
              color: '#e2e8f0',
              fontSize: 14,
              fontWeight: 600,
              padding: '4px 8px',
              width: '100%',
              maxWidth: '90%',
              textAlign: 'center',
              outline: 'none',
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <Tooltip
      title={data.description ? <span style={{ fontSize: 12 }}>{data.description}</span> : undefined}
      placement="top"
      styles={{ root: { maxWidth: 300 } }}
    >
      <div
        onDoubleClick={handleDoubleClick}
        style={nodeStyle}
      >
        {children}
        {/* 锁定图标 */}
        {data.locked && (
          <div style={{
            position: 'absolute', top: -8, left: -8, zIndex: 20,
            width: 20, height: 20, borderRadius: '50%',
            background: '#f97316', display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
          }}>
            <LockOutlined style={{ fontSize: 10, color: '#fff' }} />
          </div>
        )}
        {/* 描述/备注图标 */}
        {data.description && (
          <div style={{
            position: 'absolute', top: -8, right: -8, zIndex: 20,
            width: 20, height: 20, borderRadius: '50%',
            background: '#06b6d4', display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
          }}>
            <FileMarkdownOutlined style={{ fontSize: 10, color: '#fff' }} />
          </div>
        )}
      </div>
    </Tooltip>
  );
});

/* ==================== 节点组件 ==================== */

/* 自定义边组件：使用 ELK 返回的折点绘制正交化路径，支持控制点拖拽 */
const BendPointEdge = memo(function BendPointEdge(props: any) {
  const {
    id, sourceX, sourceY, targetX, targetY,
    style = {}, markerEnd, data, label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius,
    selected,
  } = props;

  const { setEdges } = useReactFlow();

  // ELK 的 absPoints 是相对 root 原点的绝对坐标
  // React Flow 的 SVG 也是相对 root 的，所以直接使用 absPoints，无需转换
  const absPoints: { x: number; y: number }[] | null = data?.absPoints;

  // 控制点拖拽状态
  const [draggingPoint, setDraggingPoint] = useState<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; pointIndex: number } | null>(null);

  // 当前路径点（支持拖拽修改）
  const [currentPoints, setCurrentPoints] = useState<{ x: number; y: number }[] | null>(null);

  // 同步absPoints到currentPoints
  useEffect(() => {
    if (absPoints && absPoints.length >= 2) {
      setCurrentPoints(absPoints);
    }
  }, [absPoints]);

  // 计算路径
  const getPath = (points: { x: number; y: number }[] | null): string => {
    if (points && points.length >= 2) {
      return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
    }
    return `M${sourceX},${sourceY} L${targetX},${targetY}`;
  };

  const path = getPath(currentPoints);

  // 处理控制点拖拽开始
  const handlePointMouseDown = (e: React.MouseEvent, pointIndex: number) => {
    e.stopPropagation();
    e.preventDefault();
    setDraggingPoint(pointIndex);
    dragStartRef.current = { x: e.clientX, y: e.clientY, pointIndex };
  };

  // 处理控制点拖拽
  useEffect(() => {
    if (draggingPoint === null || !currentPoints) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!dragStartRef.current || !currentPoints) return;

      // 获取SVG元素的缩放信息
      const svgElement = document.querySelector('.react-flow__renderer');
      if (!svgElement) return;

      const transform = window.getComputedStyle(svgElement).transform;
      let scale = 1;
      if (transform && transform !== 'none') {
        const match = transform.match(/matrix\(([^,]+),/);
        if (match) scale = parseFloat(match[1]);
      }

      const dx = (e.clientX - dragStartRef.current.x) / scale;
      const dy = (e.clientY - dragStartRef.current.y) / scale;

      const newPoints = [...currentPoints];
      const pointIndex = dragStartRef.current.pointIndex;
      const originalPoint = absPoints?.[pointIndex] || currentPoints[pointIndex];
      
      if (originalPoint) {
        newPoints[pointIndex] = {
          x: originalPoint.x + dx,
          y: originalPoint.y + dy,
        };
        setCurrentPoints(newPoints);
      }
    };

    const handleMouseUp = () => {
      if (draggingPoint !== null && currentPoints) {
        // 更新边数据
        setEdges((eds) =>
          eds.map((edge) => {
            if (edge.id === id) {
              return {
                ...edge,
                data: { ...edge.data, absPoints: currentPoints },
              };
            }
            return edge;
          })
        );
      }
      setDraggingPoint(null);
      dragStartRef.current = null;
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingPoint, currentPoints, absPoints, id, setEdges]);

  // 计算控制点位置（在路径的中间点）
  const getControlPointPositions = () => {
    if (!currentPoints || currentPoints.length < 2) return [];
    
    const points: { x: number; y: number; index: number }[] = [];
    
    // 在每个拐点处添加控制点（跳过起点和终点）
    for (let i = 1; i < currentPoints.length - 1; i++) {
      points.push({
        x: currentPoints[i].x,
        y: currentPoints[i].y,
        index: i,
      });
    }
    
    // 如果只有起点和终点，在中点添加控制点
    if (currentPoints.length === 2) {
      const midX = (currentPoints[0].x + currentPoints[1].x) / 2;
      const midY = (currentPoints[0].y + currentPoints[1].y) / 2;
      points.push({ x: midX, y: midY, index: 1 });
    }
    
    return points;
  };

  const controlPoints = getControlPointPositions();

  // 标签位置：取整条路径的 1/3 处（更靠近源节点，避开目标节点和箭头）
  let labelX: number;
  let labelY: number;
  if (currentPoints && currentPoints.length >= 2) {
    const totalSegments = currentPoints.length - 1;
    const targetSegmentFloat = totalSegments / 3; // 1/3 处
    const segIdx = Math.min(Math.floor(targetSegmentFloat), totalSegments - 1);
    const segT = targetSegmentFloat - segIdx;
    const p1 = currentPoints[segIdx];
    const p2 = currentPoints[segIdx + 1];
    labelX = p1.x + (p2.x - p1.x) * segT;
    labelY = p1.y + (p2.y - p1.y) * segT;
    // 垂直于路径方向上偏移 8px，避免压线
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    // 法线方向（水平路径法线为垂直方向）
    const nx = -dy / len;
    const ny = dx / len;
    labelX += nx * 8;
    labelY += ny * 8;
  } else {
    labelX = (sourceX + targetX) / 2;
    labelY = (sourceY + targetY) / 2;
  }

  return (
    <>
      {/* 可点击的透明路径区域 */}
      <path
        id={`${id}-interaction`}
        style={{ stroke: 'transparent', strokeWidth: 20, fill: 'none', cursor: 'pointer' }}
        d={path}
      />
      {/* 实际显示的路径 */}
      <path
        id={id}
        style={{
          ...style,
          strokeWidth: selected ? 3 : style.strokeWidth || 2,
          stroke: selected ? '#22d3ee' : style.stroke,
        }}
        className="react-flow__edge-path"
        d={path}
        markerEnd={markerEnd}
      />
      {/* 控制点 */}
      {controlPoints.map((point) => (
        <circle
          key={point.index}
          cx={point.x}
          cy={point.y}
          r={6}
          fill={draggingPoint === point.index ? '#22d3ee' : '#78716c'}
          stroke="#1c1917"
          strokeWidth={2}
          style={{
            cursor: 'grab',
            opacity: selected || draggingPoint === point.index ? 1 : 0,
            transition: 'opacity 0.2s',
          }}
          onMouseDown={(e) => handlePointMouseDown(e, point.index)}
        />
      ))}
      {/* 标签 */}
      {label && (
        <g transform={`translate(${labelX}, ${labelY})`}>
          <rect
            style={labelBgStyle}
            x={(labelBgPadding?.[0] ?? 4) * -1}
            y={(labelBgPadding?.[1] ?? 4) * -1}
            width={(typeof label === 'string' ? label.length * 7 : 50) + (labelBgPadding?.[0] ?? 4) * 2}
            height={20}
            rx={labelBgBorderRadius ?? 4}
            ry={labelBgBorderRadius ?? 4}
          />
          <text style={labelStyle} textAnchor="middle" dominantBaseline="middle" y={10}>
            {label}
          </text>
        </g>
      )}
    </>
  );
});

const StartEndNode = memo(function StartEndNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.startEnd;
  const w = d.width || 160;
  const h = d.height || 56;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          background: gradientBg(color),
          border: `2px solid ${color}`,
          borderRadius: 28,
          padding: '10px 28px',
          width: w,
          height: h,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          textAlign: 'center',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={100} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

const ProcessNode = memo(function ProcessNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.process;
  const w = d.width || 180;
  const h = d.height || 64;
  const isGroup = d.isGroup;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          background: isGroup ? `${gradientBg(color)}88` : gradientBg(color),
          border: isGroup ? `3px dashed ${color}` : `2px solid ${color}`,
          borderRadius: 10,
          padding: '12px 24px',
          width: w,
          height: h,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          textAlign: 'center',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={80} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

const DecisionNode = memo(function DecisionNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.decision;
  const w = d.width || 160;
  const h = d.height || 100;
  const diamondClip = 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)';
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div style={{ position: 'relative', width: w, height: h }}>
        <NodeResizer color={color} isVisible={selected} minWidth={100} minHeight={64} maxWidth={400} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <div style={{ position: 'absolute', inset: 0, background: color, clipPath: diamondClip }} />
        <div style={{ position: 'absolute', inset: 2, background: clipPathFillBg, clipPath: diamondClip, display: 'flex', alignItems: 'center', justifyContent: 'center' }} />
        <div style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', filter: selected ? `drop-shadow(0 0 10px ${color}50)` : 'none', transition: 'filter 0.3s' }}>
          <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
          <Text style={{ color, fontWeight: 600, fontSize: 13, userSelect: 'none', pointerEvents: 'none', textAlign: 'center', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxWidth: w * 0.45 }}>{d.label}</Text>
          <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
        </div>
      </div>
    </EditableNodeWrapper>
  );
});

const DataNode = memo(function DataNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.data;
  const w = d.width || 180;
  const h = d.height || 64;
  const parallelogramClip = 'polygon(10% 0%, 100% 0%, 90% 100%, 0% 100%)';
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div style={{ position: 'relative', width: w, height: h }}>
        <NodeResizer color={color} isVisible={selected} minWidth={80} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <div style={{ position: 'absolute', inset: 0, background: color, clipPath: parallelogramClip }} />
        <div style={{ position: 'absolute', inset: 2, background: clipPathFillBg, clipPath: parallelogramClip, display: 'flex', alignItems: 'center', justifyContent: 'center' }} />
        <div style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', filter: selected ? `drop-shadow(0 0 10px ${color}50)` : 'none', transition: 'filter 0.3s' }}>
          <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
          <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none', whiteSpace: 'pre-wrap', wordBreak: 'break-word', textAlign: 'center', padding: '0 24px' }}>{d.label}</Text>
          <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
        </div>
      </div>
    </EditableNodeWrapper>
  );
});

const DocumentNode = memo(function DocumentNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.document;
  const w = d.width || 180;
  const h = d.height || 72;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          background: gradientBg(color),
          border: `2px solid ${color}`,
          borderRadius: '10px 10px 0 0',
          padding: '12px 24px',
          width: w,
          height: h,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          position: 'relative',
          overflow: 'hidden',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          textAlign: 'center',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={80} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 14, background: `linear-gradient(135deg, ${color}30, ${color}10)`, borderTop: `1.5px solid ${color}50`, clipPath: 'polygon(0 0, 25% 100%, 50% 30%, 75% 100%, 100% 0)' }} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none', position: 'relative', zIndex: 1 }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

const SubProcessNode = memo(function SubProcessNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.subProcess;
  const w = d.width || 200;
  const h = d.height || 72;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          background: gradientBg(color),
          border: `2px solid ${color}`,
          borderRadius: 10,
          padding: '12px 24px',
          width: w,
          height: h,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          position: 'relative',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          textAlign: 'center',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={80} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <div style={{ position: 'absolute', left: 10, top: 8, bottom: 8, width: 2, background: `${color}60`, borderRadius: 1 }} />
        <div style={{ position: 'absolute', left: 16, top: 8, bottom: 8, width: 2, background: `${color}60`, borderRadius: 1 }} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none', marginLeft: 8 }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

const AnnotationNode = memo(function AnnotationNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.annotation;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          background: `${color}08`,
          border: `1.5px dashed ${color}80`,
          borderRadius: 6,
          padding: '8px 16px',
          minWidth: 120,
          maxWidth: 240,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? `0 0 8px ${color}30` : 'none',
          transition: 'box-shadow 0.3s',
        }}
      >
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <Text style={{ color: `${color}cc`, fontSize: 12, fontStyle: 'italic', userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

/* 对齐线事件存储：独立于主组件，overlay 通过 useSyncExternalStore 订阅 */
const alignmentStore = (() => {
  let listeners: Array<() => void> = [];
  let version = 0;
  return {
    subscribe: (cb: () => void) => {
      listeners = [...listeners, cb];
      return () => { listeners = listeners.filter((l) => l !== cb); };
    },
    getSnapshot: () => version,
    notify: () => { version++; listeners.forEach((l) => l()); },
    reset: () => { version++; listeners.forEach((l) => l()); },
  };
})();

/* 轻量对齐辅助线 overlay：独立渲染，不触发主组件重渲染 */
const AlignmentLinesOverlay = memo(function AlignmentLinesOverlay({
  alignmentLinesRef,
}: {
  alignmentLinesRef: React.MutableRefObject<{ horizontal: number[]; vertical: number[] }>;
}) {
  useSyncExternalStore(alignmentStore.subscribe, alignmentStore.getSnapshot);
  const lines = alignmentLinesRef.current;
  if (lines.horizontal.length === 0 && lines.vertical.length === 0) return null;
  return (
    <>
      {lines.horizontal.map((y, i) => (
        <div key={`h-${i}`} className="alignment-line alignment-line-h" style={{ top: y }} />
      ))}
      {lines.vertical.map((x, i) => (
        <div key={`v-${i}`} className="alignment-line alignment-line-v" style={{ left: x }} />
      ))}
    </>
  );
});

const SwimlaneNode = memo(function SwimlaneNode({ data, selected }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.swimlane;
  const lanes = d.lanes || [];
  const direction = d.swimlaneDirection || 'horizontal';
  const isH = direction === 'horizontal';

  const hs = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);

  const lc = lanes.length || 1;

  return (
    <div style={{
      background: `${color}0a`,
      border: `2px solid ${color}`,
      borderRadius: 8,
      minWidth: isH ? 600 : 200,
      minHeight: isH ? (lc > 1 ? lc * 80 + 38 : 200) : 200,
      position: 'relative',
      boxShadow: selected ? `0 0 12px ${color}40` : 'none',
      display: 'flex',
      flexDirection: isH ? 'column' : 'row',
      overflow: 'hidden',
    }}>
      <Handle type="target" position={Position.Top} id="top" style={hs.top} />
      <Handle type="target" position={Position.Left} id="left" style={hs.left} />
      <Handle type="target" position={Position.Bottom} id="bottom" style={hs.bottom} />
      <Handle type="target" position={Position.Right} id="right" style={hs.right} />

      {/* 标题栏 */}
      <div style={{
        [isH ? 'height' : 'width']: 32,
        background: `${color}20`,
        borderBottom: isH ? `2px solid ${color}50` : 'none',
        borderRight: isH ? 'none' : `2px solid ${color}50`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        writingMode: isH ? 'vertical-rl' : 'horizontal-tb',
        textOrientation: 'mixed',
        flexShrink: 0,
      }}>
        <span style={{ color: `${color}cc`, fontWeight: 700, fontSize: 11, userSelect: 'none', pointerEvents: 'none' }}>
          {d.swimlaneLabel || d.label}
        </span>
      </div>

      {/* 内容区 */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: isH ? 'column' : 'row',
        position: 'relative',
      }}>
        {lanes.length > 0 ? lanes.map((lane, idx) => {
          const lc = lane.color || color;
          return (
            <div key={lane.id} style={{
              flex: 1,
              [isH ? 'borderBottom' : 'borderRight']: idx < lanes.length - 1 ? `1px dashed ${lc}35` : 'none',
              position: 'relative',
            }}>
              {/* 行/列标签 */}
              <div style={{
                [isH ? 'width' : 'height']: 24,
                [isH ? 'height' : 'width']: '100%',
                position: 'absolute',
                [isH ? 'left' : 'top']: 0,
                [isH ? 'top' : 'left']: 0,
                background: `${lc}10`,
                [isH ? 'borderRight' : 'borderBottom']: `1px solid ${lc}25`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                writingMode: isH ? 'vertical-rl' : 'horizontal-tb',
                textOrientation: 'mixed',
              }}>
                <span style={{ color: `${lc}99`, fontSize: 9, fontWeight: 600, userSelect: 'none', pointerEvents: 'none' }}>
                  {lane.label}
                </span>
              </div>
            </div>
          );
        }) : <div style={{ flex: 1 }} />}
      </div>

      <Handle type="source" position={Position.Top} id="top" style={hs.top} />
      <Handle type="source" position={Position.Left} id="left" style={hs.left} />
      <Handle type="source" position={Position.Bottom} id="bottom" style={hs.bottom} />
      <Handle type="source" position={Position.Right} id="right" style={hs.right} />
    </div>
  );
});

const ConnectorNode = memo(function ConnectorNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.connector;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          width: 52,
          height: 52,
          borderRadius: '50%',
          background: gradientBg(color),
          border: `2.5px solid ${color}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          position: 'relative',
        }}
      >
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <Text style={{ color, fontWeight: 700, fontSize: 13, userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

const PreparationNode = memo(function PreparationNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.preparation;
  const w = d.width || 180;
  const h = d.height || 64;
  const hexClip = 'polygon(12% 0%, 88% 0%, 100% 50%, 88% 100%, 12% 100%, 0% 50%)';
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div style={{ position: 'relative', width: w, height: h }}>
        <NodeResizer color={color} isVisible={selected} minWidth={100} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <div style={{ position: 'absolute', inset: 0, background: color, clipPath: hexClip }} />
        <div style={{ position: 'absolute', inset: 2, background: clipPathFillBg, clipPath: hexClip, display: 'flex', alignItems: 'center', justifyContent: 'center' }} />
        <div style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', filter: selected ? `drop-shadow(0 0 10px ${color}50)` : 'none', transition: 'filter 0.3s' }}>
          <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
          <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none', whiteSpace: 'pre-wrap', wordBreak: 'break-word', textAlign: 'center', padding: '0 28px' }}>{d.label}</Text>
          <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
        </div>
      </div>
    </EditableNodeWrapper>
  );
});

const ManualInputNode = memo(function ManualInputNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.manualInput;
  const w = d.width || 180;
  const h = d.height || 64;
  const trapClip = 'polygon(8% 0%, 100% 0%, 92% 100%, 0% 100%)';
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div style={{ position: 'relative', width: w, height: h }}>
        <NodeResizer color={color} isVisible={selected} minWidth={80} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <div style={{ position: 'absolute', inset: 0, background: color, clipPath: trapClip }} />
        <div style={{ position: 'absolute', inset: 2, background: clipPathFillBg, clipPath: trapClip, display: 'flex', alignItems: 'center', justifyContent: 'center' }} />
        <div style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', filter: selected ? `drop-shadow(0 0 10px ${color}50)` : 'none', transition: 'filter 0.3s' }}>
          <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
          <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none', whiteSpace: 'pre-wrap', wordBreak: 'break-word', textAlign: 'center', padding: '0 20px' }}>{d.label}</Text>
          <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
        </div>
      </div>
    </EditableNodeWrapper>
  );
});

const DelayNode = memo(function DelayNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.delay;
  const w = d.width || 180;
  const h = d.height || 64;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          background: gradientBg(color),
          border: `2px solid ${color}`,
          borderRadius: `${h / 2}px 10px 10px ${h / 2}px`,
          padding: '12px 24px',
          width: w,
          height: h,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          textAlign: 'center',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={80} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

const StoredDataNode = memo(function StoredDataNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.storedData;
  const w = d.width || 180;
  const h = d.height || 64;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          background: gradientBg(color),
          border: `2px solid ${color}`,
          borderRadius: `10px ${h / 2}px ${h / 2}px 10px`,
          padding: '12px 24px',
          width: w,
          height: h,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          textAlign: 'center',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={80} minHeight={40} maxWidth={600} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <Text style={{ color, fontWeight: 600, fontSize: 14, userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

/* ==================== BPMN 事件节点 ==================== */

// 定时器事件节点 - 圆形+时钟图标
const TimerEventNode = memo(function TimerEventNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.timerEvent;
  const w = d.width || 90;
  const h = d.height || 90;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          width: w, height: h, borderRadius: '50%',
          border: `3px solid ${color}`, background: gradientBg(color),
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          position: 'relative',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={60} minHeight={60} maxWidth={200} maxHeight={200} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <ClockCircleOutlined style={{ color, fontSize: 20, marginBottom: 2 }} />
        <Text style={{ color: `${color}cc`, fontSize: 10, textAlign: 'center', lineHeight: 1.2, maxWidth: w - 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

// 错误事件节点 - 圆形+闪电图标
const ErrorEventNode = memo(function ErrorEventNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.errorEvent;
  const w = d.width || 90;
  const h = d.height || 90;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          width: w, height: h, borderRadius: '50%',
          border: `3px solid ${color}`, background: gradientBg(color),
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          position: 'relative',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={60} minHeight={60} maxWidth={200} maxHeight={200} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <ThunderboltOutlined style={{ color, fontSize: 20, marginBottom: 2 }} />
        <Text style={{ color: `${color}cc`, fontSize: 10, textAlign: 'center', lineHeight: 1.2, maxWidth: w - 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

// 消息事件节点 - 圆形+信封图标
const MessageEventNode = memo(function MessageEventNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.messageEvent;
  const w = d.width || 90;
  const h = d.height || 90;
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div
        style={{
          width: w, height: h, borderRadius: '50%',
          border: `3px solid ${color}`, background: gradientBg(color),
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          boxShadow: selected ? glowShadow(color) : `0 2px 8px ${color}20`,
          transition: 'box-shadow 0.3s',
          position: 'relative',
        }}
      >
        <NodeResizer color={color} isVisible={selected} minWidth={60} minHeight={60} maxWidth={200} maxHeight={200} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
        <MailOutlined style={{ color, fontSize: 20, marginBottom: 2 }} />
        <Text style={{ color: `${color}cc`, fontSize: 10, textAlign: 'center', lineHeight: 1.2, maxWidth: w - 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
        <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
        <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
        <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
        <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
      </div>
    </EditableNodeWrapper>
  );
});

// 并行网关节点 - 菱形+加号
const ParallelGatewayNode = memo(function ParallelGatewayNode({ data, selected, id }: NodeProps) {
  const d = data as unknown as CustomNodeData;
  const color = d.color || DEFAULT_COLORS.parallelGateway;
  const w = d.width || 100;
  const h = d.height || 100;
  const diamondClip = 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)';
  const handleStyles = useMemo(() => ({
    top: { ...commonHandleStyle, borderColor: color, background: color, top: -4 },
    left: { ...commonHandleStyle, borderColor: color, background: color, left: -4 },
    bottom: { ...commonHandleStyle, borderColor: color, background: color, bottom: -4 },
    right: { ...commonHandleStyle, borderColor: color, background: color, right: -4 },
  }), [color]);
  return (
    <EditableNodeWrapper nodeId={id} data={d} selected={!!selected} color={color}>
      <div style={{ position: 'relative', width: w, height: h }}>
        <NodeResizer color={color} isVisible={selected} minWidth={64} minHeight={64} maxWidth={300} maxHeight={300} handleStyle={NODE_RESIZER_HANDLE_STYLE} />
        <div style={{ position: 'absolute', inset: 0, background: color, clipPath: diamondClip }} />
        <div style={{ position: 'absolute', inset: 3, background: clipPathFillBg, clipPath: diamondClip, display: 'flex', alignItems: 'center', justifyContent: 'center' }} />
        <div style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', filter: selected ? `drop-shadow(0 0 10px ${color}50)` : 'none', transition: 'filter 0.3s' }}>
          <Handle type="target" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="target" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="target" position={Position.Right} id="right" style={handleStyles.right} />
          <PlusOutlined style={{ color, fontSize: 24, fontWeight: 700 }} />
          <Text style={{ color: `${color}cc`, fontSize: 10, textAlign: 'center', maxWidth: w * 0.35, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none' }}>{d.label}</Text>
          <Handle type="source" position={Position.Top} id="top" style={handleStyles.top} />
          <Handle type="source" position={Position.Left} id="left" style={handleStyles.left} />
          <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyles.bottom} />
          <Handle type="source" position={Position.Right} id="right" style={handleStyles.right} />
        </div>
      </div>
    </EditableNodeWrapper>
  );
});

/* ==================== 对齐辅助线工具函数 ==================== */

function getAlignmentLines(nodes: Node[], dragNodeId: string, threshold = 5): { horizontal: number[]; vertical: number[] } {
  const dragNode = nodes.find((n) => n.id === dragNodeId);
  if (!dragNode) return { horizontal: [], vertical: [] };

  const dw = (dragNode.data as CustomNodeData).width || 180;
  const dh = (dragNode.data as CustomNodeData).height || 64;
  const dragCenterX = dragNode.position.x + dw / 2;
  const dragCenterY = dragNode.position.y + dh / 2;
  const dragLeft = dragNode.position.x;
  const dragRight = dragNode.position.x + dw;
  const dragTop = dragNode.position.y;
  const dragBottom = dragNode.position.y + dh;

  const horizontal: number[] = [];
  const vertical: number[] = [];

  for (const node of nodes) {
    if (node.id === dragNodeId) continue;
    const nw = (node.data as CustomNodeData).width || 180;
    const nh = (node.data as CustomNodeData).height || 64;
    const centerX = node.position.x + nw / 2;
    const centerY = node.position.y + nh / 2;
    const left = node.position.x;
    const right = node.position.x + nw;
    const top = node.position.y;
    const bottom = node.position.y + nh;

    // 垂直对齐线
    if (Math.abs(dragCenterX - centerX) < threshold) vertical.push(centerX);
    if (Math.abs(dragLeft - left) < threshold) vertical.push(left);
    if (Math.abs(dragRight - right) < threshold) vertical.push(right);

    // 水平对齐线
    if (Math.abs(dragCenterY - centerY) < threshold) horizontal.push(centerY);
    if (Math.abs(dragTop - top) < threshold) horizontal.push(top);
    if (Math.abs(dragBottom - bottom) < threshold) horizontal.push(bottom);
  }

  return { horizontal, vertical };
}

/* ==================== 主编辑器组件 ==================== */

const FlowchartEditorInner: FC<FlowchartEditorProps> = ({
  nodesData,
  edgesData,
  onSave,
  readOnly = false,
}) => {
  const reactFlow = useReactFlow();
  const rfStore = useStoreApi();
  const flowWrapperRef = useRef<HTMLDivElement>(null);
  const { message } = App.useApp();

  const [nodes, setNodes] = useState<Node[]>(() => parseJsonSafely(nodesData) as Node[]);
  const [edges, setEdges] = useState<Edge[]>(() => parseJsonSafely(edgesData) as Edge[]);

  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null);

  /* 全局颜色与动画控制 */
  const [globalNodeColor, setGlobalNodeColor] = useState<string>('#0891b2');
  const [globalEdgeColor, setGlobalEdgeColor] = useState<string>('#a8a29e');
  const [globalAnimate, setGlobalAnimate] = useState<boolean>(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [_historyStack, setHistoryStack] = useState<{ nodes: Node[]; edges: Edge[] }[]>([]);
  const historyRef = useRef<{ stack: { nodes: Node[]; edges: Edge[] }[]; index: number }>({ stack: [], index: -1 });
  const [, forceUpdate] = useState(0);
  const nodeIdCounter = useRef(0);

  /* 左侧面板折叠状态 */
  const [shapePanelCollapsed, setShapePanelCollapsed] = useState(false);
  const [shapeSearchText, setShapeSearchText] = useState('');

  /* 多选节点 */
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);

  /* 复制粘贴 */
  const clipboardRef = useRef<{ nodes: Node[]; edges: Edge[] }>({ nodes: [], edges: [] });

  /* 缩放百分比 */
  const [zoomLevel, setZoomLevel] = useState(100);

  /* 快捷键帮助面板 */
  const [shortcutHelpVisible, setShortcutHelpVisible] = useState(false);

  /* 模板选择面板 */
  const [templateModalVisible, setTemplateModalVisible] = useState(false);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState<string | null>(null);

  /* 搜索功能 */
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [searchCurrentIndex, setSearchCurrentIndex] = useState(-1);
  const searchInputRef = useRef<InputRef>(null);

  /* 全屏/演示模式 */
  const [fullscreenMode, setFullscreenMode] = useState(false);

  /* 演示模式增强（分步引导 + 聚光灯） */
  const [presentationMode, setPresentationMode] = useState(false);
  const [presentationStep, setPresentationStep] = useState(0);
  const [presentationAutoPlay, setPresentationAutoPlay] = useState(false);
  const [presentationSteps, setPresentationSteps] = useState<string[]>([]);
  const [presentationSpeed, setPresentationSpeed] = useState<1 | 2 | 3 | 4 | 5>(3); // 1=最慢 5=最快

  /* 自动保存指示器 */
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'unsaved' | 'saving'>('saved');
  const [lastSaveTime, setLastSaveTime] = useState<Date | null>(null);
  const lastSavedNodesRef = useRef<string>('');
  const lastSavedEdgesRef = useRef<string>('');
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  useEffect(() => { nodesRef.current = nodes; }, [nodes]);
  useEffect(() => { edgesRef.current = edges; }, [edges]);

  /* 初始挂载时执行 fitView（替代 ReactFlow 的 fitView prop 避免渲染期间状态更新） */
  const initialFitDoneRef = useRef(false);
  useEffect(() => {
    if (!initialFitDoneRef.current) {
      initialFitDoneRef.current = true;
      // 延迟执行确保 DOM 已就绪
      const timer = setTimeout(() => {
        reactFlow.fitView({ padding: 0.1, duration: 0 });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [reactFlow]);

  /* 画布背景自定义 */
  const [backgroundType, setBackgroundType] = useState<'dots' | 'lines' | 'solid' | 'none'>('dots');
  const [backgroundColor, setBackgroundColor] = useState('#1c1917');
  const [gridSize, setGridSize] = useState<10 | 15 | 20 | 30>(20);

  /* 对齐辅助线 */
  const alignmentLinesRef = useRef<{ horizontal: number[]; vertical: number[] }>({ horizontal: [], vertical: [] });
  const dragNodeIdRef = useRef<string | null>(null);
  const spaceHeldRef = useRef(false);
  const _shiftDragRef = useRef(false);
  const dragStartPosRef = useRef<{ x: number; y: number } | null>(null);

  /* 折叠/展开：隐藏的节点ID集合 */
  const [hiddenNodeIds, setHiddenNodeIds] = useState<Set<string>>(new Set());

  /* 分组编辑模式：当前正在编辑的组ID */
  const [groupEditMode, setGroupEditMode] = useState<string | null>(null);

  /* 右键菜单 */
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    type: 'node' | 'edge' | 'canvas';
    targetId?: string;
  } | null>(null);

  /* Mermaid 转换 */
  const [mermaidModalVisible, setMermaidModalVisible] = useState(false);
  const [mermaidText, setMermaidText] = useState('');

  /* AI 生成流程图 */
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [aiDescription, setAiDescription] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);

  /* 流程图校验 */
  const [validateResultVisible, setValidateResultVisible] = useState(false);
  const [validateResults, setValidateResults] = useState<Array<{ type: 'error' | 'warning'; message: string; nodeId?: string }>>([]);

  /* ---- 初始化节点ID计数器 ---- */
  useEffect(() => {
    const maxId = nodes.reduce((max, n) => {
      const num = parseInt(n.id.replace(/\D/g, ''), 10);
      return isNaN(num) ? max : Math.max(max, num);
    }, 0);
    nodeIdCounter.current = maxId + 1;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- 初始化默认节点 ---- */
  useEffect(() => {
    const parsedNodes = parseJsonSafely(nodesData) as Node[];
    const parsedEdges = parseJsonSafely(edgesData) as Edge[];
    if (parsedNodes.length === 0 && parsedEdges.length === 0 && !readOnly) {
      const startNode: Node = {
        id: 'node_0', type: 'startEnd', position: { x: 300, y: 50 },
        data: { label: '开始', nodeType: 'startEnd', color: DEFAULT_COLORS.startEnd },
      };
      const endNode: Node = {
        id: 'node_1', type: 'startEnd', position: { x: 300, y: 250 },
        data: { label: '结束', nodeType: 'startEnd', color: '#ef4444' },
      };
      const initialEdge: Edge = {
        id: 'edge_0', source: 'node_0', target: 'node_1', type: 'smoothstep',
        markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' },
        style: { stroke: '#a8a29e', strokeWidth: 2 },
      };
      setNodes([startNode, endNode]);
      setEdges([initialEdge]);
      nodeIdCounter.current = 2;
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- 节点类型注册 ---- */
  const nodeTypes: NodeTypes = useMemo(
    () => ({
      startEnd: StartEndNode,
      process: ProcessNode,
      decision: DecisionNode,
      data: DataNode,
      document: DocumentNode,
      subProcess: SubProcessNode,
      annotation: AnnotationNode,
      swimlane: SwimlaneNode,
      connector: ConnectorNode,
      preparation: PreparationNode,
      manualInput: ManualInputNode,
      delay: DelayNode,
      storedData: StoredDataNode,
      timerEvent: TimerEventNode,
      errorEvent: ErrorEventNode,
      messageEvent: MessageEventNode,
      parallelGateway: ParallelGatewayNode,
    }),
    [],
  );

  const edgeTypes: EdgeTypes = useMemo(
    () => ({
      bendPoint: BendPointEdge,
    }),
    [],
  );

  /* ---- 监听选择变化 ---- */
  useOnSelectionChange({
    onChange: ({ nodes: selNodes }) => {
      setSelectedNodeIds(selNodes.map((n) => n.id));
    },
  });

  /* ---- 监听缩放变化 ---- */
  const zoom = useStore((s) => s.transform[2]);
  const zoomLevelRef = useRef(100);
  useEffect(() => {
    const newLevel = Math.round(zoom * 100);
    if (Math.abs(newLevel - zoomLevelRef.current) >= 1) {
      zoomLevelRef.current = newLevel;
      setZoomLevel(newLevel);
    }
  }, [zoom]);

  /* ==================== 历史记录（撤销/重做） ==================== */

  const pushHistory = useCallback(() => {
    const snapshot = { nodes: JSON.parse(JSON.stringify(nodes)), edges: JSON.parse(JSON.stringify(edges)) };
    historyRef.current.stack = historyRef.current.stack.slice(0, historyRef.current.index + 1);
    historyRef.current.stack.push(snapshot);
    if (historyRef.current.stack.length > 50) historyRef.current.stack.shift();
    historyRef.current.index = historyRef.current.stack.length - 1;
    setHistoryStack([...historyRef.current.stack]);
  }, [nodes, edges]);

  const undo = useCallback(() => {
    if (historyRef.current.index < 0) return;
    const state = historyRef.current.stack[historyRef.current.index];
    if (state) {
      setNodes(state.nodes);
      setEdges(state.edges);
      historyRef.current.index = Math.max(-1, historyRef.current.index - 1);
      forceUpdate((n) => n + 1);
    }
  }, []);

  const redo = useCallback(() => {
    if (historyRef.current.index >= historyRef.current.stack.length - 1) return;
    const state = historyRef.current.stack[historyRef.current.index + 1];
    if (state) {
      setNodes(state.nodes);
      setEdges(state.edges);
      historyRef.current.index = historyRef.current.index + 1;
      forceUpdate((n) => n + 1);
    }
  }, []);

  const canUndo = historyRef.current.index >= 0;
  const canRedo = historyRef.current.index < historyRef.current.stack.length - 1;

  /* ==================== 折叠/展开功能 ==================== */

  /** BFS 获取节点的所有下游节点ID */
  const getDownstreamNodeIds = useCallback((nodeId: string): string[] => {
    const downstreamIds: string[] = [];
    const visited = new Set<string>();
    const queue = [nodeId];
    visited.add(nodeId);
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const outEdges = edges.filter((e) => e.source === currentId);
      for (const edge of outEdges) {
        if (!visited.has(edge.target)) {
          visited.add(edge.target);
          downstreamIds.push(edge.target);
          queue.push(edge.target);
        }
      }
    }
    return downstreamIds;
  }, [edges]);

  /** 切换节点的折叠/展开状态 */
  const toggleCollapse = useCallback((nodeId: string) => {
    if (readOnly) return;
    pushHistory();
    const targetNode = nodes.find((n) => n.id === nodeId);
    if (!targetNode) return;
    const nodeData = targetNode.data as CustomNodeData;
    const isCurrentlyCollapsed = nodeData.collapsed;
    const downstreamIds = getDownstreamNodeIds(nodeId);

    // 切换 collapsed 状态
    setNodes((nds) =>
      nds.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, collapsed: !isCurrentlyCollapsed } } : n
      )
    );

    if (!isCurrentlyCollapsed) {
      // 折叠：隐藏所有下游节点
      setHiddenNodeIds((prev) => {
        const next = new Set(prev);
        downstreamIds.forEach((id) => next.add(id));
        return next;
      });
    } else {
      // 展开：从隐藏集合中移除下游节点（但保留其他折叠节点隐藏的节点）
      // 需要检查这些下游节点是否还被其他折叠节点隐藏
      const otherCollapsedNodeIds = nodes
        .filter((n) => n.id !== nodeId && (n.data as CustomNodeData).collapsed)
        .map((n) => n.id);
      const otherHiddenIds = new Set<string>();
      for (const cid of otherCollapsedNodeIds) {
        getDownstreamNodeIds(cid).forEach((id) => otherHiddenIds.add(id));
      }
      setHiddenNodeIds((prev) => {
        const next = new Set(prev);
        downstreamIds.forEach((id) => {
          if (!otherHiddenIds.has(id)) {
            next.delete(id);
          }
        });
        return next;
      });
    }
  }, [readOnly, pushHistory, nodes, setNodes, getDownstreamNodeIds]);

  /** 检查节点是否有出边（即是否有子节点可折叠） */
  const hasOutEdges = useCallback((nodeId: string): boolean => {
    return edges.some((e) => e.source === nodeId);
  }, [edges]);

  /* ==================== 分组/取消分组功能 ==================== */

  /** 将选中的多个节点组合成一个组 */
  const groupSelectedNodes = useCallback(() => {
    if (readOnly || selectedNodeIds.length < 2) return;
    pushHistory();

    const selNodes = nodes.filter((n) => selectedNodeIds.includes(n.id));
    if (selNodes.length < 2) return;

    // 计算外接矩形
    const minX = Math.min(...selNodes.map((n) => n.position.x));
    const minY = Math.min(...selNodes.map((n) => n.position.y));
    const maxX = Math.max(...selNodes.map((n) => n.position.x + ((n.data as CustomNodeData).width || 180)));
    const maxY = Math.max(...selNodes.map((n) => n.position.y + ((n.data as CustomNodeData).height || 64)));
    const padding = 40;

    const groupId = `group_${nodeIdCounter.current++}`;
    const childIds = selNodes.map((n) => n.id);

    // 创建组节点
    const groupNode: Node = {
      id: groupId,
      type: 'process',
      position: { x: minX - padding, y: minY - padding },
      data: {
        label: `组 (${childIds.length}个节点)`,
        nodeType: 'process',
        color: '#6366f1',
        isGroup: true,
        groupChildIds: childIds,
        width: maxX - minX + padding * 2,
        height: maxY - minY + padding * 2,
      },
    };

    // 隐藏子节点
    setHiddenNodeIds((prev) => {
      const next = new Set(prev);
      childIds.forEach((id) => next.add(id));
      return next;
    });

    // 将组内子节点的入边/出边重新连接到组节点
    setEdges((eds) => {
      const newEdges: Edge[] = [];
      const childIdSet = new Set(childIds);

      for (const edge of eds) {
        const sourceInGroup = childIdSet.has(edge.source);
        const targetInGroup = childIdSet.has(edge.target);

        if (sourceInGroup && targetInGroup) {
          // 组内边：保留但不显示（因为子节点隐藏了，边也会被过滤）
          newEdges.push(edge);
        } else if (sourceInGroup && !targetInGroup) {
          // 从组内出发到组外：改为从组节点出发
          newEdges.push({
            ...edge,
            id: `groupedge_${edge.id}`,
            source: groupId,
          });
        } else if (!sourceInGroup && targetInGroup) {
          // 从组外到组内：改为到组节点
          newEdges.push({
            ...edge,
            id: `groupedge_${edge.id}`,
            target: groupId,
          });
        } else {
          // 与组无关的边
          newEdges.push(edge);
        }
      }
      return newEdges;
    });

    // 添加组节点
    setNodes((nds) => [...nds, groupNode]);
    setSelectedNodeIds([groupId]);
    message.success('已创建节点组');
  }, [readOnly, selectedNodeIds, nodes, edges, pushHistory, setNodes, setEdges, message]);

  /** 取消组合 */
  const ungroupNode = useCallback((groupId: string) => {
    if (readOnly) return;
    pushHistory();

    const groupNode = nodes.find((n) => n.id === groupId);
    if (!groupNode) return;
    const groupData = groupNode.data as CustomNodeData;
    if (!groupData.isGroup || !groupData.groupChildIds) return;

    const childIds = groupData.groupChildIds as string[];

    // 恢复子节点显示
    setHiddenNodeIds((prev) => {
      const next = new Set(prev);
      childIds.forEach((id: string) => next.delete(id));
      return next;
    });

    // 恢复边的连接（将组节点的边还原为子节点的边）
    setEdges((eds) => {
      return eds
        .filter((e) => {
          // 移除组节点相关的边
          return e.source !== groupId && e.target !== groupId;
        })
        // 注意：原始的组内边在创建组时被保留了，所以它们仍然存在
        // 但连接到组节点的边需要被移除，原始边无法完美还原
        ;
    });

    // 删除组节点
    setNodes((nds) => nds.filter((n) => n.id !== groupId));

    // 退出组编辑模式
    if (groupEditMode === groupId) {
      setGroupEditMode(null);
    }

    setSelectedNodeIds(childIds);
    message.success('已取消组合');
  }, [readOnly, nodes, pushHistory, setNodes, setEdges, groupEditMode, message]);

  /** 进入组编辑模式 */
  const enterGroupEditMode = useCallback((groupId: string) => {
    const groupNode = nodes.find((n) => n.id === groupId);
    if (!groupNode) return;
    const groupData = groupNode.data as CustomNodeData;
    if (!groupData.isGroup || !groupData.groupChildIds) return;

    // 临时显示子节点
    setHiddenNodeIds((prev) => {
      const next = new Set(prev);
      (groupData.groupChildIds as string[]).forEach((id) => next.delete(id));
      return next;
    });

    setGroupEditMode(groupId);
    message.info('已进入组编辑模式，双击画布空白处退出');
  }, [nodes, message]);

  /* 使用 ref 存储回调，避免注入到 data 时导致 memo 失效 */
  const toggleCollapseRef = useRef(toggleCollapse);
  const hasOutEdgesRef = useRef(hasOutEdges);
  const enterGroupEditModeRef = useRef(enterGroupEditMode);
  toggleCollapseRef.current = toggleCollapse;
  hasOutEdgesRef.current = hasOutEdges;
  enterGroupEditModeRef.current = enterGroupEditMode;

  /** 退出组编辑模式 */
  const exitGroupEditMode = useCallback(() => {
    if (!groupEditMode) return;
    const groupNode = nodes.find((n) => n.id === groupEditMode);
    if (!groupNode) {
      setGroupEditMode(null);
      return;
    }
    const groupData = groupNode.data as CustomNodeData;
    if (groupData.isGroup && groupData.groupChildIds) {
      // 重新隐藏子节点
      setHiddenNodeIds((prev) => {
        const next = new Set(prev);
        (groupData.groupChildIds as string[]).forEach((id) => next.add(id));
        return next;
      });
    }
    setGroupEditMode(null);
  }, [groupEditMode, nodes]);

  /* ==================== 节点/边变更处理 ==================== */

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const hasDrag = changes.some((c) => c.type === 'position' && c.dragging);
      if (hasDrag) {
        isDraggingRef.current = true;
        const posChange = changes.find((c) => c.type === 'position' && c.dragging);
        if (posChange && posChange.type === 'position') {
          dragNodeIdRef.current = posChange.id;
        }
      }
      // 始终更新 React 状态（React Flow v12 受控模式要求 nodes prop 同步）
      setNodes((nds) => {
        const updated = applyNodeChanges(changes, nds);
        if (!hasDrag) {
          for (const change of changes) {
            if (change.type === 'position' && change.id) {
              const node = nds.find((n) => n.id === change.id);
              if (node && (node.data as CustomNodeData).locked) {
                change.position = node.position;
              }
            }
            if (change.type === 'dimensions' && change.dimensions) {
              const idx = updated.findIndex((n) => n.id === change.id);
              if (idx !== -1) {
                updated[idx] = {
                  ...updated[idx],
                  data: { ...updated[idx].data, width: change.dimensions.width, height: change.dimensions.height },
                };
              }
            }
          }
        }
        nodesRef.current = updated;
        return updated;
      });
    },
    [setNodes],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      setEdges((eds) => applyEdgeChanges(changes, eds));
    },
    [],
  );

  /* ---- 拖拽状态标记：拖拽期间跳过 processedNodes 重算 ---- */
  const isDraggingRef = useRef(false);

  /* ---- 拖动节点时更新对齐辅助线 ---- */
  const lastAlignTimeRef = useRef(0);
  const onNodeDrag = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (readOnly) return;
      isDraggingRef.current = true;
      if (!dragStartPosRef.current || dragNodeIdRef.current !== node.id) {
        dragStartPosRef.current = { x: node.position.x, y: node.position.y };
        dragNodeIdRef.current = node.id;
      }
      // 节流：每 120ms 最多计算一次对齐线，且只更新 ref 不触发重渲染
      const now = Date.now();
      if (now - lastAlignTimeRef.current < 120) return;
      lastAlignTimeRef.current = now;
      const lines = getAlignmentLines(nodesRef.current, node.id);
      alignmentLinesRef.current = lines;
      alignmentStore.notify();
    },
    [readOnly],
  );

  const onNodeDragStop = useCallback(
    (evt: React.MouseEvent, node: Node) => {
      // 从 React Flow 内部 store 读取最新位置（拖拽期间 store 已自动更新）
      const storeNodes = rfStore.getState().nodes;
      const draggedStoreNode = storeNodes.find((n: Node) => n.id === node.id);
      const finalPosition = draggedStoreNode ? { ...draggedStoreNode.position } : { ...node.position };

      // Shift+拖拽：复制节点到新位置，原节点回到起始位置
      if (evt.shiftKey && !readOnly) {
        const nodeData = node.data as CustomNodeData;
        if (!nodeData.locked) {
          const originalPos = dragStartPosRef.current;
          const newNodeId = `n_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
          const newNode: Node = {
            ...node,
            id: newNodeId,
            position: finalPosition,
            data: { ...nodeData },
          };
          pushHistory();
          const updated = storeNodes.map((n: Node) =>
            n.id === node.id && originalPos ? { ...n, position: originalPos } : n
          );
          setNodes([...updated, newNode]);
          nodesRef.current = [...updated, newNode];
        }
      } else {
        let newX = finalPosition.x;
        let newY = finalPosition.y;

        if (!readOnly && (alignmentLinesRef.current.horizontal.length > 0 || alignmentLinesRef.current.vertical.length > 0)) {
          const dw = (node.data as CustomNodeData).width || 180;
          const dh = (node.data as CustomNodeData).height || 64;
          const threshold = 5;

          for (const n of storeNodes) {
            if (n.id === node.id) continue;
            const nw = (n.data as CustomNodeData).width || 180;
            const nh = (n.data as CustomNodeData).height || 64;

            if (Math.abs(finalPosition.x + dw / 2 - (n.position.x + nw / 2)) < threshold) {
              newX = n.position.x + nw / 2 - dw / 2;
            }
            if (Math.abs(finalPosition.x - n.position.x) < threshold) {
              newX = n.position.x;
            }
            if (Math.abs(finalPosition.y + dh / 2 - (n.position.y + nh / 2)) < threshold) {
              newY = n.position.y + nh / 2 - dh / 2;
            }
            if (Math.abs(finalPosition.y - n.position.y) < threshold) {
              newY = n.position.y;
            }
          }
        }

        // 一次性同步到 React 状态
        const newNodes = storeNodes.map((n: Node) =>
          n.id === node.id ? { ...n, position: { x: newX, y: newY } } : n
        );
        setNodes(newNodes);
        nodesRef.current = newNodes;
      }

      alignmentLinesRef.current = { horizontal: [], vertical: [] };
      alignmentStore.reset();
      isDraggingRef.current = false;
      dragNodeIdRef.current = null;
      dragStartPosRef.current = null;
      // 同步最终位置到 React 状态（拖拽期间绕过了 setNodes）
      setNodes(nodesRef.current);
      pushHistory();
    },
    [readOnly, pushHistory, rfStore],
  );

  /* ==================== 连接处理 ==================== */

  const isValidConnection = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return false;
      if (connection.source === connection.target) return false;
      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);
      if (!sourceNode || !targetNode) return false;
      if (sourceNode.type === 'annotation' || targetNode.type === 'annotation') return false;
      // 循环检测：从 target 出发，沿现有边能否到达 source？
      // 若能到达，则添加 source→target 会形成循环，应阻止
      const visited = new Set<string>();
      const stack = [connection.target];
      let foundCycle = false;
      while (stack.length > 0 && !foundCycle) {
        const cur = stack.pop()!;
        if (cur === connection.source) {
          foundCycle = true;
          break;
        }
        if (visited.has(cur)) continue;
        visited.add(cur);
        const outgoing = edges.filter((e) => e.source === cur);
        for (const e of outgoing) {
          stack.push(e.target);
        }
      }
      return !foundCycle;
    },
    [nodes, edges],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (readOnly) return;
      if (!isValidConnection(connection)) return;
      pushHistory();
      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);
      
      // 自动选择端点
      let sourceHandle = connection.sourceHandle;
      let targetHandle = connection.targetHandle;
      
      if (sourceNode && targetNode && sourceNode.type === 'decision') {
        // 决策节点：根据标签决定端点
        const label = connection.sourceHandle === 'left' ? '否' : '是';
        sourceHandle = connection.sourceHandle;
        targetHandle = connection.targetHandle;
      }
      
      const edgeId = `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
      const newEdge: Edge = {
        id: edgeId, source: connection.source!, target: connection.target!,
        sourceHandle: sourceHandle ?? undefined,
        targetHandle: targetHandle ?? undefined,
        type: 'smoothstep' as const, label: sourceNode?.type === 'decision' ? (connection.sourceHandle === 'left' ? '否' : '是') : '',
        markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' },
        style: { stroke: '#a8a29e', strokeWidth: 2 },
        labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 },
        labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 },
        animated: false,
      };
      setEdges((eds) => [...eds, newEdge]);
    },
    [readOnly, nodes, pushHistory, isValidConnection],
  );

  /* ==================== 连线端点重连 ==================== */

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      if (readOnly) return;
      pushHistory();
      setEdges((eds) => reconnectEdge(oldEdge, newConnection, eds));
    },
    [readOnly, pushHistory],
  );

  /* ==================== 删除处理 ==================== */

  const onNodesDelete = useCallback(
    (deletedNodes: Node[]) => {
      if (readOnly) return;
      pushHistory();
      const deletedIds = new Set(deletedNodes.map((n) => n.id));
      const inheritable = ['markerEnd', 'style', 'label', 'animated', 'labelBgStyle', 'labelStyle', 'type'];
      const newEdges: Edge[] = [];
      edges.forEach((e) => {
        if (!deletedIds.has(e.source) && !deletedIds.has(e.target)) return;
        if (deletedIds.has(e.source) && deletedIds.has(e.target)) return;
        if (deletedIds.has(e.source)) {
          const incomingEdges = edges.filter((ie) => ie.target === e.source && !deletedIds.has(ie.source));
          incomingEdges.forEach((ie) => {
            const merged: Record<string, unknown> = { id: `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`, source: ie.source, target: e.target, targetHandle: e.targetHandle ?? undefined, type: 'smoothstep' };
            inheritable.forEach((k) => { const sourceVal = (ie as Record<string, unknown>)[k] ?? (e as Record<string, unknown>)[k]; if (sourceVal !== undefined) merged[k] = sourceVal; });
            newEdges.push(merged as unknown as Edge);
          });
          return;
        }
        if (deletedIds.has(e.target)) {
          const outgoingEdges = edges.filter((oe) => oe.source === e.target && !deletedIds.has(oe.target));
          outgoingEdges.forEach((oe) => {
            const merged: Record<string, unknown> = { id: `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`, source: e.source, target: oe.target, sourceHandle: e.sourceHandle ?? undefined, type: 'smoothstep' };
            inheritable.forEach((k) => { const sourceVal = (e as Record<string, unknown>)[k] ?? (oe as Record<string, unknown>)[k]; if (sourceVal !== undefined) merged[k] = sourceVal; });
            newEdges.push(merged as unknown as Edge);
          });
          return;
        }
        newEdges.push(e);
      });
      const keptEdges = edges.filter((e) => !deletedIds.has(e.source) && !deletedIds.has(e.target));
      setEdges([...keptEdges, ...newEdges]);
      if (selectedNode && deletedIds.has(selectedNode.id)) {
        setSelectedNode(null);
        setDrawerOpen(false);
      }
    },
    [readOnly, pushHistory, edges, selectedNode],
  );

  const onEdgesDelete = useCallback(
    (deletedEdges: Edge[]) => {
      if (readOnly) return;
      pushHistory();
      const deletedIds = new Set(deletedEdges.map((e) => e.id));
      setEdges((eds) => eds.filter((e) => !deletedIds.has(e.id)));
      if (selectedEdge && deletedIds.has(selectedEdge.id)) {
        setSelectedEdge(null);
        setDrawerOpen(false);
      }
    },
    [readOnly, pushHistory, selectedEdge],
  );

  /* ==================== 点击处理 ==================== */

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (readOnly) return;
      setSelectedNode(node);
      setSelectedEdge(null);
      setDrawerOpen(true);
    },
    [readOnly],
  );

  const onEdgeClick = useCallback(
    (_: React.MouseEvent, edge: Edge) => {
      if (readOnly) return;
      setSelectedEdge(edge);
      setSelectedNode(null);
      setDrawerOpen(true);
    },
    [readOnly],
  );

  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
    setSelectedEdge(null);
    setDrawerOpen(false);
    setContextMenu(null);
    // 退出组编辑模式
    if (groupEditMode) {
      exitGroupEditMode();
    }
  }, [groupEditMode, exitGroupEditMode]);

  /* ==================== 添加节点 ==================== */

  const addNode = useCallback(
    (type: string, extraData?: Record<string, unknown>) => {
      if (readOnly) return;
      pushHistory();
      const id = `node_${nodeIdCounter.current++}`;
      const existingPositions = nodes.map((n) => ({ x: n.position.x, y: n.position.y }));
      let x = 250;
      let y = 50;
      while (existingPositions.some((p) => Math.abs(p.x - x) < 80 && Math.abs(p.y - y) < 60)) {
        y += 100;
        if (y > 800) { y = 50; x += 200; }
      }
      let label = NODE_TYPE_LABELS[type] || '节点';
      if (type === 'startEnd') label = '开始';
      if (type === 'connector') label = 'A';
      const newNode: Node = { id, type, position: { x, y }, data: { label, nodeType: type, color: DEFAULT_COLORS[type], ...extraData } };
      if (type === 'swimlane') {
        const defaultLanes: SwimlaneLane[] = [
          { id: 'lane_1', label: '部门A', color: SWIMLANE_COLORS[0] },
          { id: 'lane_2', label: '部门B', color: SWIMLANE_COLORS[1] },
        ];
        newNode.style = { width: 600, height: 246 };
        newNode.data.label = '泳道';
        newNode.data.swimlaneLabel = '流程阶段';
        newNode.data.swimlaneDirection = 'horizontal';
        newNode.data.lanes = defaultLanes;
      }
      if (type === 'annotation') { newNode.data.label = '注释说明'; }
      setNodes((nds) => [...nds, newNode]);
    },
    [readOnly, nodes, pushHistory],
  );

  /* ==================== 在连线上插入节点 ==================== */

  const insertNodeOnEdge = useCallback(
    (nodeType: string) => {
      if (readOnly || !selectedEdge) return;
      pushHistory();
      const targetEdge = edges.find((e) => e.id === selectedEdge.id);
      if (!targetEdge) return;
      const sourceNode = nodes.find((n) => n.id === targetEdge.source);
      const targetNode = nodes.find((n) => n.id === targetEdge.target);
      if (!sourceNode || !targetNode) return;
      const midX = (sourceNode.position.x + targetNode.position.x) / 2;
      const midY = (sourceNode.position.y + targetNode.position.y) / 2;
      const newId = `node_${nodeIdCounter.current++}`;
      let label = NODE_TYPE_LABELS[nodeType] || '节点';
      if (nodeType === 'startEnd') label = '处理';
      const newNode: Node = {
        id: newId, type: nodeType, position: { x: midX, y: midY },
        data: { label, nodeType, color: DEFAULT_COLORS[nodeType] },
      };
      const edge1: Edge = {
        id: `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        source: targetEdge.source, target: newId,
        sourceHandle: targetEdge.sourceHandle ?? undefined, type: 'smoothstep',
        markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' },
        style: { stroke: '#a8a29e', strokeWidth: 2 },
        labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 },
        labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 },
      };
      const edge2: Edge = {
        id: `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        source: newId, target: targetEdge.target,
        targetHandle: targetEdge.targetHandle ?? undefined, type: 'smoothstep',
        markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' },
        style: { stroke: '#a8a29e', strokeWidth: 2 },
        labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 },
        labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 },
      };
      setNodes((nds) => [...nds, newNode]);
      setEdges((eds) => [...eds.filter((e) => e.id !== targetEdge.id), edge1, edge2]);
      setSelectedEdge(null);
      setDrawerOpen(false);
    },
    [readOnly, selectedEdge, edges, nodes, pushHistory],
  );

  /* ==================== 节点属性更新 ==================== */

  const updateNodeLabel = useCallback(
    (label: string) => {
      if (!selectedNode) return;
      setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, label } } : n)));
      setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, label } } : null));
    },
    [selectedNode],
  );

  const updateNodeColor = useCallback(
    (color: string) => {
      if (!selectedNode) return;
      setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, color } } : n)));
      setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, color } } : null));
    },
    [selectedNode],
  );

  const updateSwimlaneLabel = useCallback(
    (swimlaneLabel: string) => {
      if (!selectedNode) return;
      setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, swimlaneLabel } } : n)));
      setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, swimlaneLabel } } : null));
    },
    [selectedNode],
  );

  const updateSwimlaneDirection = useCallback(
    (swimlaneDirection: 'horizontal' | 'vertical') => {
      if (!selectedNode) return;
      const curLanes = ((selectedNode.data as CustomNodeData).lanes || []) as SwimlaneLane[];
      // 切换方向时自动调整泳道尺寸
      const newWidth = swimlaneDirection === 'horizontal' ? 600 : 120 + curLanes.length * 80 + 80;
      const newHeight = swimlaneDirection === 'horizontal' ? (curLanes.length > 1 ? curLanes.length * 100 + 46 : 240) : 200;
      setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? {
        ...n,
        style: { ...n.style, width: newWidth, height: newHeight },
        data: { ...n.data, swimlaneDirection },
      } : n)));
      setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, swimlaneDirection }, style: { ...prev.style, width: newWidth, height: newHeight } } : null));
    },
    [selectedNode],
  );

  const addSwimlaneLane = useCallback(() => {
    if (!selectedNode) return;
    const d = selectedNode.data as unknown as CustomNodeData;
    const curLanes = d.lanes || [];
    const colorIdx = curLanes.length % SWIMLANE_COLORS.length;
    const newLane: SwimlaneLane = {
      id: `lane_${Date.now()}`,
      label: `泳道${curLanes.length + 1}`,
      color: SWIMLANE_COLORS[colorIdx],
    };
    const newLanes = [...curLanes, newLane];
    const dir = d.swimlaneDirection || 'horizontal';
    const newWidth = dir === 'horizontal' ? 600 : 120 + newLanes.length * 80 + 80;
    const newHeight = dir === 'horizontal' ? (newLanes.length > 1 ? newLanes.length * 100 + 46 : 240) : 200;
    setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? {
      ...n,
      style: { ...n.style, width: newWidth, height: newHeight },
      data: { ...n.data, lanes: newLanes },
    } : n)));
    setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, lanes: newLanes }, style: { ...prev.style, width: newWidth, height: newHeight } } : null));
  }, [selectedNode]);

  const removeSwimlaneLane = useCallback((laneId: string) => {
    if (!selectedNode) return;
    const d = selectedNode.data as unknown as CustomNodeData;
    const curLanes = (d.lanes || []) as SwimlaneLane[];
    const newLanes = curLanes.filter((l) => l.id !== laneId);
    const dir = d.swimlaneDirection || 'horizontal';
    const newWidth = dir === 'horizontal' ? 600 : 120 + newLanes.length * 80 + 80;
    const newHeight = dir === 'horizontal' ? (newLanes.length > 1 ? newLanes.length * 100 + 46 : 240) : 200;
    setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? {
      ...n,
      style: { ...n.style, width: newWidth, height: newHeight },
      data: { ...n.data, lanes: newLanes },
    } : n)));
    setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, lanes: newLanes }, style: { ...prev.style, width: newWidth, height: newHeight } } : null));
  }, [selectedNode]);

  const updateSwimlaneLane = useCallback((laneId: string, field: 'label' | 'color', value: string) => {
    if (!selectedNode) return;
    const d = selectedNode.data as unknown as CustomNodeData;
    const curLanes = (d.lanes || []) as SwimlaneLane[];
    const newLanes = curLanes.map((l) => l.id === laneId ? { ...l, [field]: value } : l);
    setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, lanes: newLanes } } : n)));
    setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, lanes: newLanes } } : null));
  }, [selectedNode]);

  const updateNodeSize = useCallback(
    (key: 'width' | 'height', value: number) => {
      if (!selectedNode || value <= 0) return;
      const clamped = Math.max(40, Math.min(600, value));
      setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, [key]: clamped } } : n)));
      setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, [key]: clamped } } : null));
    },
    [selectedNode],
  );

  /* 锁定/解锁节点 */
  const toggleNodeLock = useCallback(
    (nodeId: string) => {
      if (readOnly) return;
      pushHistory();
      setNodes((nds) => nds.map((n) => {
        if (n.id !== nodeId) return n;
        const isLocked = !((n.data as CustomNodeData).locked);
        return { ...n, data: { ...n.data, locked: isLocked } };
      }));
      // 更新选中的节点
      setSelectedNode((prev) => {
        if (!prev || prev.id !== nodeId) return prev;
        const isLocked = !((prev.data as CustomNodeData).locked);
        return { ...prev, data: { ...prev.data, locked: isLocked } };
      });
    },
    [readOnly, pushHistory],
  );

  /* 更新节点描述 */
  const updateNodeDescription = useCallback(
    (description: string) => {
      if (!selectedNode) return;
      setNodes((nds) => nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, description } } : n)));
      setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, description } } : null));
    },
    [selectedNode],
  );

  /* ==================== 边属性更新 ==================== */

  const updateEdgeLabel = useCallback(
    (label: string) => {
      if (!selectedEdge) return;
      setEdges((eds) => eds.map((e) => (e.id === selectedEdge.id ? { ...e, label } : e)));
      setSelectedEdge((prev) => (prev ? { ...prev, label } : null));
    },
    [selectedEdge],
  );

  const updateEdgeColor = useCallback(
    (color: string) => {
      if (!selectedEdge) return;
      const newStyle = { ...(selectedEdge.style as React.CSSProperties || {}), stroke: color };
      const newMarkerEnd = selectedEdge.markerEnd
        ? { ...(typeof selectedEdge.markerEnd === 'object' ? selectedEdge.markerEnd as Record<string, unknown> : {}), color }
        : { type: MarkerType.ArrowClosed as string, color };
      setEdges((eds) => eds.map((e) => e.id === selectedEdge.id ? { ...e, style: newStyle, markerEnd: newMarkerEnd as Edge['markerEnd'] } : e));
      setSelectedEdge((prev) => prev ? { ...prev, style: newStyle, markerEnd: newMarkerEnd as Edge['markerEnd'] } : null);
    },
    [selectedEdge],
  );

  const updateEdgeArrowType = useCallback(
    (arrowType: string) => {
      if (!selectedEdge) return;
      const currentColor = (selectedEdge.style as React.CSSProperties)?.stroke || '#a8a29e';
      let newMarkerEnd: Edge['markerEnd'];
      if (arrowType === 'none') {
        newMarkerEnd = undefined;
      } else {
        const markerType = arrowType === 'open' ? MarkerType.Arrow
          : arrowType === 'circle' ? MarkerType.ArrowClosed
          : MarkerType.ArrowClosed;
        newMarkerEnd = { type: markerType, width: 20, height: 20, color: currentColor } as Edge['markerEnd'];
      }
      setEdges((eds) => eds.map((e) => e.id === selectedEdge.id ? { ...e, markerEnd: newMarkerEnd } : e));
      setSelectedEdge((prev) => prev ? { ...prev, markerEnd: newMarkerEnd } : null);
    },
    [selectedEdge],
  );

  const updateEdgeLineType = useCallback(
    (lineType: string) => {
      if (!selectedEdge) return;
      const currentStroke = (selectedEdge.style as React.CSSProperties)?.stroke || '#a8a29e';
      const strokeDasharray = lineType === 'dashed' ? '8 4' : lineType === 'dotted' ? '3 3' : undefined;
      const newStyle = { ...(selectedEdge.style as React.CSSProperties), stroke: currentStroke, strokeDasharray };
      setEdges((eds) => eds.map((e) => e.id === selectedEdge.id ? { ...e, style: newStyle } : e));
      setSelectedEdge((prev) => prev ? { ...prev, style: newStyle } : null);
    },
    [selectedEdge],
  );

  const toggleEdgeAnimated = useCallback(
    () => {
      if (!selectedEdge) return;
      setEdges((eds) => eds.map((e) => (e.id === selectedEdge.id ? { ...e, animated: !e.animated } : e)));
      setSelectedEdge((prev) => (prev ? { ...prev, animated: !prev.animated } : null));
    },
    [selectedEdge],
  );

  /* 连线类型切换（贝塞尔/直线/折线） */
  const updateEdgePathType = useCallback(
    (pathType: string) => {
      if (!selectedEdge) return;
      setEdges((eds) => eds.map((e) => (e.id === selectedEdge.id ? { ...e, type: pathType } : e)));
      setSelectedEdge((prev) => prev ? { ...prev, type: pathType } : null);
    },
    [selectedEdge],
  );

  /* 一键设置所有边的连线类型 */
  const setAllEdgesType = useCallback(
    (pathType: 'default' | 'straight' | 'step') => {
      if (readOnly || edges.length === 0) return;
      pushHistory();
      setEdges((eds) => eds.map((e) => ({ ...e, type: pathType })));
      setSaveStatus('unsaved');
      message.success(
        pathType === 'step' ? `已全部设置为折线（${edges.length} 条）` :
        pathType === 'straight' ? `已全部设置为直线（${edges.length} 条）` :
        `已全部设置为贝塞尔曲线（${edges.length} 条）`
      );
    },
    [readOnly, edges, pushHistory, message],
  );

  /* ==================== 保存/清空/自动布局 ==================== */

  const handleSave = useCallback(() => {
    const currentNodes = JSON.stringify(nodes);
    const currentEdges = JSON.stringify(edges);
    /* 防抖：内容未变化时跳过保存 */
    if (currentNodes === lastSavedNodesRef.current && currentEdges === lastSavedEdgesRef.current) {
      setSaveStatus('saved');
      return;
    }
    onSave(currentNodes, currentEdges);
    setSaveStatus('saved');
    setLastSaveTime(new Date());
    lastSavedNodesRef.current = currentNodes;
    lastSavedEdgesRef.current = currentEdges;
    lastSaveTimeRef.current = Date.now();
  }, [nodes, edges, onSave]);

  const handleClear = useCallback(() => {
    if (readOnly) return;
    pushHistory();
    const startNode: Node = {
      id: 'node_0', type: 'startEnd', position: { x: 300, y: 50 },
      data: { label: '开始', nodeType: 'startEnd', color: DEFAULT_COLORS.startEnd },
    };
    const endNode: Node = {
      id: 'node_1', type: 'startEnd', position: { x: 300, y: 250 },
      data: { label: '结束', nodeType: 'startEnd', color: '#ef4444' },
    };
    const initialEdge: Edge = {
      id: 'edge_0', source: 'node_0', target: 'node_1', type: 'smoothstep',
      markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' },
      style: { stroke: '#a8a29e', strokeWidth: 2 },
    };
    setNodes([startNode, endNode]);
    setEdges([initialEdge]);
    nodeIdCounter.current = 2;
    setSelectedNode(null);
    setSelectedEdge(null);
    setDrawerOpen(false);
  }, [readOnly, pushHistory]);

  /* ==================== 缩放 ==================== */

  const handleZoomIn = useCallback(() => { reactFlow.zoomIn({ duration: 300 }); }, [reactFlow]);
  const handleZoomOut = useCallback(() => { reactFlow.zoomOut({ duration: 300 }); }, [reactFlow]);
  const handleFitView = useCallback(() => { reactFlow.fitView({ padding: 0.2, duration: 300 }); }, [reactFlow]);
  const handleResetZoom = useCallback(() => { reactFlow.zoomTo(1, { duration: 300 }); }, [reactFlow]);

  /* ==================== 模板应用 ==================== */

  const applyTemplate = useCallback(
    (templateKey: string) => {
      if (readOnly) return;
      const template = FLOWCHART_TEMPLATES.find((t) => t.key === templateKey);
      if (!template) return;
      pushHistory();
      // 重新生成ID避免冲突
      const idMap: Record<string, string> = {};
      const newNodes = template.nodes.map((n) => {
        const newId = `node_${nodeIdCounter.current++}`;
        idMap[n.id] = newId;
        return { ...n, id: newId, data: { ...n.data } };
      });
      const newEdges = template.edges.map((e) => ({
        ...e,
        id: `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        source: idMap[e.source] || e.source,
        target: idMap[e.target] || e.target,
      }));
      setNodes(newNodes);
      setEdges(newEdges);
      setTemplateModalVisible(false);
      setSaveStatus('unsaved');
      message.success(`已应用模板：${template.name}`);
    },
    [readOnly, pushHistory],
  );

  /* ==================== 自动布局（ELK） ==================== */

  const getNodeSize = useCallback((node: Node): { w: number; h: number } => {
    const d = node.data as CustomNodeData;
    if (typeof d.width === 'number' && typeof d.height === 'number') {
      return { w: d.width, h: d.height };
    }
    const type = d?.nodeType || node.type || 'process';
    if (type === 'swimlane') return { w: 600, h: 246 };
    if (type === 'decision') return { w: 160, h: 100 };
    if (type === 'parallelGateway') return { w: 100, h: 100 };
    if (type === 'timerEvent' || type === 'errorEvent' || type === 'messageEvent') return { w: 90, h: 90 };
    if (type === 'data') return { w: 180, h: 64 };
    if (type === 'document') return { w: 180, h: 72 };
    if (type === 'subProcess') return { w: 200, h: 72 };
    if (type === 'startEnd') return { w: 160, h: 56 };
    if (type === 'connector') return { w: 52, h: 52 };
    if (type === 'annotation') return { w: 140, h: 50 };
    return { w: 180, h: 64 };
  }, []);

  const elkInstanceRef = useRef<InstanceType<typeof ELK> | null>(null);
  const _getElk = useCallback(() => {
    if (!elkInstanceRef.current) {
      elkInstanceRef.current = new ELK();
    }
    return elkInstanceRef.current;
  }, []);

  const autoLayout = useCallback(
    async (direction: 'TB' | 'LR' = 'TB') => {
      if (readOnly) return;
      if (nodes.length === 0) {
        message.info('当前画布没有节点');
        return;
      }
      pushHistory();

      // 语义标签库：用于判断边的类型（正向/反向/异常）
      const POSITIVE_LABELS = ['通过', '是', '同意', '能', '合格', '成功', '正确', '真', 'yes', 'ok', 'true', 'pass'];
      const NEGATIVE_LABELS = ['不通过', '否', '拒绝', '失败', 'no', 'false', 'reject', 'fail', '不能', '无法', '未通过'];

      const isEdgePositive = (e: Edge): boolean => {
        const label = String(e.label || '').toLowerCase();
        const isNeg = NEGATIVE_LABELS.some((l) => label.includes(l)) || label.startsWith('不');
        return !isNeg && POSITIVE_LABELS.some((l) => label.includes(l));
      };

      const isEdgeNegative = (e: Edge): boolean => {
        const label = String(e.label || '').toLowerCase();
        return NEGATIVE_LABELS.some((l) => label.includes(l)) || label.startsWith('不');
      };

      // ====== 步骤 1：构建邻接表，确定起点 ======
      const outEdges = new Map<string, Edge[]>();
      const inEdges = new Map<string, Edge[]>();
      edges.forEach((e) => {
        if (!outEdges.has(e.source)) outEdges.set(e.source, []);
        outEdges.get(e.source)!.push(e);
        if (!inEdges.has(e.target)) inEdges.set(e.target, []);
        inEdges.get(e.target)!.push(e);
      });
      const inDegree = new Map<string, number>();
      nodes.forEach((n) => inDegree.set(n.id, 0));
      edges.forEach((e) => inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1));

      const startNode = nodes.find(
        (n) => n.data?.nodeType === 'startEnd' && /开始|start|begin|启动/i.test(String(n.data?.label || '')),
      ) || nodes.find((n) => (inDegree.get(n.id) || 0) === 0) || nodes[0];
      const startId = startNode.id;

      // ====== 步骤 2：识别主流程（沿 positive 边找最长路径） ======
      let mainPath: string[] = [];
      const visitedDfs = new Set<string>();
      function dfs(nodeId: string, path: string[]) {
        if (path.length > mainPath.length) mainPath = [...path];
        const outs = [...(outEdges.get(nodeId) || [])];
        outs.sort((a, b) => Number(isEdgePositive(b)) - Number(isEdgePositive(a)));
        for (const edge of outs) {
          if (!visitedDfs.has(edge.target)) {
            visitedDfs.add(edge.target);
            dfs(edge.target, [...path, edge.target]);
            visitedDfs.delete(edge.target);
          }
        }
      }
      visitedDfs.add(startId);
      dfs(startId, [startId]);
      const mainFlowSet = new Set(mainPath);

      // ====== 步骤 3：计算每个节点的 layer（拓扑深度） ======
      // 主流程节点: layer = 在主路径中的索引
      // 其他节点: layer = 源节点的 layer + 1（沿最短路径）
      // 回退边（target 在源之前）: 忽略，不计入 layer 计算
      const layer = new Map<string, number>();
      mainPath.forEach((id, idx) => layer.set(id, idx));

      // BFS 从主流程节点开始扩散，给其他节点分配 layer
      // 优化：决策节点的"是"和"否"分支应该在不同层，避免重合
      const bfsQueue: { id: string; l: number }[] = [];
      mainPath.forEach((id, idx) => bfsQueue.push({ id, l: idx }));
      const visitedBfs = new Set(mainPath);

      while (bfsQueue.length > 0) {
        const { id, l } = bfsQueue.shift()!;
        const outs = outEdges.get(id) || [];
        const sourceNode = nodes.find((n) => n.id === id);
        const sourceIsDecision = sourceNode?.data?.nodeType === 'decision';
        
        // 收集该源节点的所有未访问的出边目标
        const childTargets = outs.filter((e) => !visitedBfs.has(e.target));
        
        // 如果是决策节点且有多个分支，让 negative 和 positive 分支都在下一层
        // negative 放左侧，positive 放右侧，避免重合和线段重叠
        if (sourceIsDecision && childTargets.length > 1) {
          // 找出 negative 和 positive 边
          const negEdges = childTargets.filter((e) => isEdgeNegative(e));
          const posEdges = childTargets.filter((e) => isEdgePositive(e));
          const otherEdges = childTargets.filter((e) => !isEdgeNegative(e) && !isEdgePositive(e));
          
          // negative 分支放在下一层（l + 1），放左侧
          negEdges.forEach((e) => {
            const childLayer = l + 1;
            if (!layer.has(e.target) || layer.get(e.target)! > childLayer) {
              layer.set(e.target, childLayer);
            }
            visitedBfs.add(e.target);
            bfsQueue.push({ id: e.target, l: childLayer });
          });
          
          // positive 分支也放在下一层（l + 1），放右侧
          posEdges.forEach((e) => {
            const childLayer = l + 1;
            if (!layer.has(e.target) || layer.get(e.target)! > childLayer) {
              layer.set(e.target, childLayer);
            }
            visitedBfs.add(e.target);
            bfsQueue.push({ id: e.target, l: childLayer });
          });
          
          // 其他边放在下一层
          otherEdges.forEach((e) => {
            const childLayer = l + 1;
            if (!layer.has(e.target) || layer.get(e.target)! > childLayer) {
              layer.set(e.target, childLayer);
            }
            visitedBfs.add(e.target);
            bfsQueue.push({ id: e.target, l: childLayer });
          });
        } else {
          // 非决策节点或只有一个分支：所有子节点都在下一层
          outs.forEach((e) => {
            if (!visitedBfs.has(e.target)) {
              const childLayer = l + 1;
              if (!layer.has(e.target) || layer.get(e.target)! > childLayer) {
                layer.set(e.target, childLayer);
              }
              visitedBfs.add(e.target);
              bfsQueue.push({ id: e.target, l: childLayer });
            }
          });
        }
      }
      // 未被访问的节点（不连通的部分）: 放到末尾
      nodes.forEach((n) => {
        if (!layer.has(n.id)) {
          layer.set(n.id, mainPath.length + 1);
        }
      });

      // ====== 步骤 4：确定每个分支节点的 "归属层" 和 "方向" ======
      // 归属层: 它从主流程的哪一层分支出来
      // 方向: 放在左侧（negative）还是右侧（其他）
      type Placement = { side: 'center' | 'left' | 'right'; sideOffset: number; sameLayer: boolean };
      const placement = new Map<string, Placement>();
      mainPath.forEach((id) => placement.set(id, { side: 'center', sideOffset: 0, sameLayer: true }));

      // 计算每个非主流程节点的归属
      // 先处理直接连接到主流程的节点，再传播到后续节点
      const processed = new Set<string>();
      mainPath.forEach((id) => processed.add(id));

      // 第一轮：直接连接到主流程的节点
      nodes.forEach((n) => {
        if (mainFlowSet.has(n.id)) return;
        const incomingToNode = inEdges.get(n.id) || [];
        const branchEdge = incomingToNode.find((e) => mainFlowSet.has(e.source));
        if (branchEdge) {
          const side = isEdgeNegative(branchEdge) ? 'left' : 'right';
          placement.set(n.id, { side, sideOffset: 1, sameLayer: false });
          processed.add(n.id);
        }
      });

      // 第二轮+：传播到后续节点（继承父节点的方向）
      let changed = true;
      while (changed) {
        changed = false;
        nodes.forEach((n) => {
          if (processed.has(n.id)) return;
          const incomingToNode = inEdges.get(n.id) || [];
          const parentEdge = incomingToNode.find((e) => processed.has(e.source));
          if (parentEdge) {
            const parentSide = placement.get(parentEdge.source)?.side || 'left';
            placement.set(n.id, { side: parentSide, sideOffset: 1, sameLayer: false });
            processed.add(n.id);
            changed = true;
          }
        });
      }

      // 兜底：未处理的节点默认左侧
      nodes.forEach((n) => {
        if (!placement.has(n.id)) {
          placement.set(n.id, { side: 'left', sideOffset: 1, sameLayer: false });
        }
      });

      // ====== 步骤 5：计算节点位置 ======
      const isVertical = direction === 'TB';
      const LAYER_STEP = isVertical ? 260 : 320;
      // 增大横向间距，避免分支节点重叠
      const SIDE_OFFSET = isVertical ? 420 : 280;
      const CENTER_MAIN = 0;

      const nodesByLayer = new Map<number, typeof nodes>();
      nodes.forEach((n) => {
        const l = layer.get(n.id)!;
        if (!nodesByLayer.has(l)) nodesByLayer.set(l, [] as typeof nodes);
        nodesByLayer.get(l)!.push(n);
      });

      const sortedLayers = [...nodesByLayer.keys()].sort((a, b) => a - b);
      const layerIndexToMain = new Map<number, number>();
      sortedLayers.forEach((l, i) => {
        layerIndexToMain.set(l, CENTER_MAIN + i * LAYER_STEP + LAYER_STEP / 2);
      });

      const positionMap = new Map<string, { x: number; y: number }>();
      nodesByLayer.forEach((layerNodes, l) => {
        const mainCoord = layerIndexToMain.get(l)!;
        const mainNode = layerNodes.find((n) => mainFlowSet.has(n.id));
        const others = layerNodes.filter((n) => !mainFlowSet.has(n.id));

        // 主流程节点放中心轴
        if (mainNode) {
          if (isVertical) {
            positionMap.set(mainNode.id, { x: CENTER_MAIN, y: mainCoord });
          } else {
            positionMap.set(mainNode.id, { x: mainCoord, y: CENTER_MAIN });
          }
        }

        // 分支节点：negative 放一侧，其他放另一侧
        const leftNodes = others.filter((n) => placement.get(n.id)?.side === 'left');
        const rightNodes = others.filter((n) => placement.get(n.id)?.side !== 'left');

        leftNodes.forEach((n, i) => {
          const offset = -SIDE_OFFSET * (1 + i * 0.5);
          if (isVertical) {
            positionMap.set(n.id, { x: CENTER_MAIN + offset, y: mainCoord });
          } else {
            positionMap.set(n.id, { x: mainCoord, y: CENTER_MAIN + offset });
          }
        });
        rightNodes.forEach((n, i) => {
          const offset = SIDE_OFFSET * (1 + i * 0.5);
          if (isVertical) {
            positionMap.set(n.id, { x: CENTER_MAIN + offset, y: mainCoord });
          } else {
            positionMap.set(n.id, { x: mainCoord, y: CENTER_MAIN + offset });
          }
        });
      });

      // 处理: 有些节点被放到相邻 layer，但可能与该层主流程节点 x 位置冲突
      // 检查每个节点在最终 x/y 是否与同层主流程节点冲突（同一 x 范围）
      // 如果冲突，再往外推

      // 现在把位置转成 React Flow 的 position（左上角），并加上全局偏移
      const GLOBAL_OFFSET = 200; // 让整个图从 (200, 100) 开始，避免贴边
      const finalNodes = nodes.map((n) => {
        const { w, h } = getNodeSize(n);
        const pos = positionMap.get(n.id) || { x: 400, y: 100 };
        return {
          ...n,
          position: {
            x: pos.x - w / 2 + GLOBAL_OFFSET,
            y: pos.y - h / 2 + GLOBAL_OFFSET,
          },
        };
      });

      // ====== 步骤 6：计算边的 sourcePosition / targetPosition ======
      // 基于最终节点位置 + 边语义
      const nodeFinalCenter = new Map<string, { x: number; y: number }>();
      finalNodes.forEach((n) => {
        const { w, h } = getNodeSize(n);
        nodeFinalCenter.set(n.id, { x: n.position.x + w / 2, y: n.position.y + h / 2 });
      });

      const finalEdges = edges.map((e) => {
        const src = nodeFinalCenter.get(e.source);
        const tgt = nodeFinalCenter.get(e.target);
        if (!src || !tgt) {
          return { ...e, type: 'smoothstep' as const, style: { ...e.style, strokeWidth: 2 } };
        }

        const label = String(e.label || '').toLowerCase();
        const isNeg = NEGATIVE_LABELS.some((l) => label.includes(l)) || label.startsWith('不');
        const isPos = !isNeg && POSITIVE_LABELS.some((l) => label.includes(l));

        // 计算相对位置
        const dx = tgt.x - src.x;
        const dy = tgt.y - src.y;
        const targetBelow = dy > 30;
        const targetAbove = dy < -30;
        const sameLevel = !targetBelow && !targetAbove;
        const targetLeft = dx < -30;
        const targetRight = dx > 30;

        let sourcePosition: Position;
        let targetPosition: Position;
        let sourceHandle: string;
        let targetHandle: string;

        if (direction === 'TB') {
          // ===== 纵向布局下的边路由 =====
          const sourceOnMain = mainFlowSet.has(e.source);
          const targetOnMain = mainFlowSet.has(e.target);
          const sourceIsDecision = nodes.find((n) => n.id === e.source)?.data?.nodeType === 'decision';

          // 规则 0: 决策节点的分支优先处理（避免被规则1抢先）
          if (sourceIsDecision && isNeg) {
            // negative 分支从左侧出
            sourcePosition = Position.Left;
            sourceHandle = 'left';
            if (targetBelow) {
              targetPosition = Position.Top;
              targetHandle = 'top';
            } else if (targetAbove) {
              targetPosition = Position.Left;
              targetHandle = 'left';
            } else {
              targetPosition = Position.Right;
              targetHandle = 'right';
            }
          }
          else if (sourceIsDecision && isPos) {
            // positive 分支从右侧出
            sourcePosition = Position.Right;
            sourceHandle = 'right';
            if (targetBelow) {
              targetPosition = Position.Top;
              targetHandle = 'top';
            } else if (targetAbove) {
              targetPosition = Position.Right;
              targetHandle = 'right';
            } else {
              targetPosition = Position.Left;
              targetHandle = 'left';
            }
          }
          // 规则 1: 主流程边 (正向向下): Bottom → Top
          else if (sourceOnMain && targetOnMain && targetBelow) {
            sourcePosition = Position.Bottom;
            targetPosition = Position.Top;
            sourceHandle = 'bottom';
            targetHandle = 'top';
          }
          // 规则 3: 正向边 (含 "通过" 标签): Bottom → Top
          else if (isPos && targetBelow) {
            sourcePosition = Position.Bottom;
            targetPosition = Position.Top;
            sourceHandle = 'bottom';
            targetHandle = 'top';
          }
          // 规则 4: 回退边 (目标在源上方): 根据源节点所在的侧绕行
          // 源节点在右侧就走右侧，在左侧就走左侧，中心线上默认走左侧
          // 这样避免回退线穿过主流程卡片
          else if (targetAbove) {
            const sourceOffsetFromCenter = src.x - GLOBAL_OFFSET;
            const sourceOnRight = sourceOffsetFromCenter > 80;
            const side = sourceOnRight ? 'right' : 'left';
            sourcePosition = sourceOnRight ? Position.Right : Position.Left;
            targetPosition = sourceOnRight ? Position.Right : Position.Left;
            sourceHandle = side;
            targetHandle = side;
          }
          // 规则 5: 目标在下方但不在主流程 (侧边分支向下):
          else if (targetBelow) {
            if (targetLeft) {
              sourcePosition = Position.Left;
              targetPosition = Position.Top;
              sourceHandle = 'left';
              targetHandle = 'top';
            } else if (targetRight) {
              sourcePosition = Position.Right;
              targetPosition = Position.Top;
              sourceHandle = 'right';
              targetHandle = 'top';
            } else {
              // 近似垂直: 正常向下
              sourcePosition = Position.Bottom;
              targetPosition = Position.Top;
              sourceHandle = 'bottom';
              targetHandle = 'top';
            }
          }
          // 规则 6: 同一层水平连接
          else if (sameLevel) {
            if (targetLeft) {
              sourcePosition = Position.Left;
              targetPosition = Position.Right;
              sourceHandle = 'left';
              targetHandle = 'right';
            } else {
              sourcePosition = Position.Right;
              targetPosition = Position.Left;
              sourceHandle = 'right';
              targetHandle = 'left';
            }
          }
          // 默认兜底
          else {
            sourcePosition = Position.Bottom;
            targetPosition = Position.Top;
            sourceHandle = 'bottom';
            targetHandle = 'top';
          }
        } else {
          // ===== 横向布局下的边路由 (LR) =====
          const sourceOnMain = mainFlowSet.has(e.source);
          const targetOnMain = mainFlowSet.has(e.target);
          const sourceIsDecision = nodes.find((n) => n.id === e.source)?.data?.nodeType === 'decision';

          // 规则 1: 主流程正向边: Right → Left
          if (sourceOnMain && targetOnMain && targetRight) {
            sourcePosition = Position.Right;
            targetPosition = Position.Left;
            sourceHandle = 'right';
            targetHandle = 'left';
          }
          // 规则 2: 决策节点的 negative 分支: 从上/下侧出
          else if (sourceIsDecision && isNeg) {
            const targetClearBelow = dy > 180;
            sourcePosition = targetClearBelow ? Position.Bottom : Position.Top;
            sourceHandle = targetClearBelow ? 'bottom' : 'top';
            if (targetRight) {
              targetPosition = Position.Left;
              targetHandle = 'left';
            } else if (targetLeft) {
              targetPosition = Position.Left;
              targetHandle = 'left';
            } else {
              targetPosition = dy > 0 ? Position.Top : Position.Bottom;
              targetHandle = targetPosition === Position.Top ? 'top' : 'bottom';
            }
          }
          // 规则 3: 正向边 (含 "通过"): Right → Left
          else if (isPos && targetRight) {
            sourcePosition = Position.Right;
            targetPosition = Position.Left;
            sourceHandle = 'right';
            targetHandle = 'left';
          }
          // 规则 4: 回退边 (目标在源左侧): 沿上/下侧绕行
          else if (targetLeft) {
            const sourceOffsetFromCenter = src.y - GLOBAL_OFFSET;
            const sourceBelow = sourceOffsetFromCenter > 80;
            const side = sourceBelow ? 'bottom' : 'top';
            sourcePosition = sourceBelow ? Position.Bottom : Position.Top;
            targetPosition = sourceBelow ? Position.Bottom : Position.Top;
            sourceHandle = side;
            targetHandle = side;
          }
          // 规则 5: 目标在右侧但不在主流程
          else if (targetRight) {
            if (targetAbove) {
              sourcePosition = Position.Top;
              targetPosition = Position.Left;
              sourceHandle = 'top';
              targetHandle = 'left';
            } else if (targetBelow) {
              sourcePosition = Position.Bottom;
              targetPosition = Position.Left;
              sourceHandle = 'bottom';
              targetHandle = 'left';
            } else {
              sourcePosition = Position.Right;
              targetPosition = Position.Left;
              sourceHandle = 'right';
              targetHandle = 'left';
            }
          }
          // 规则 6: 同一竖列的连接
          else if (sameLevel) {
            if (targetAbove) {
              sourcePosition = Position.Top;
              targetPosition = Position.Bottom;
              sourceHandle = 'top';
              targetHandle = 'bottom';
            } else {
              sourcePosition = Position.Bottom;
              targetPosition = Position.Top;
              sourceHandle = 'bottom';
              targetHandle = 'top';
            }
          }
          // 默认
          else {
            sourcePosition = Position.Right;
            targetPosition = Position.Left;
            sourceHandle = 'right';
            targetHandle = 'left';
          }
        }

        const _isSimpleVertical = (
          (sourcePosition === Position.Bottom && targetPosition === Position.Top) ||
          (sourcePosition === Position.Top && targetPosition === Position.Bottom)
        );
        const _isSimpleHorizontal = (
          (sourcePosition === Position.Right && targetPosition === Position.Left) ||
          (sourcePosition === Position.Left && targetPosition === Position.Right)
        );

        return {
          ...e,
          type: 'smoothstep' as const,
          sourcePosition,
          targetPosition,
          sourceHandle,
          targetHandle,
          style: { ...e.style, strokeWidth: 2, borderRadius: 20 },
        };
      });

      // ====== 应用最终布局 ======
      setNodes(finalNodes);
      setEdges(finalEdges);
      setSaveStatus('unsaved');
      message.success(direction === 'TB' ? '已自动排列（纵向）' : '已自动排列（横向）');

      setTimeout(() => {
        reactFlow.fitView({ padding: 0.2, duration: 400 });
      }, 50);
    },
    [nodes, edges, readOnly, pushHistory, setNodes, setEdges, reactFlow, message],
  );

  /* ==================== 搜索节点 ==================== */

  const performSearch = useCallback(
    (text: string) => {
      setSearchText(text);
      if (!text.trim()) {
        setSearchResults([]);
        setSearchCurrentIndex(-1);
        return;
      }
      const keyword = text.toLowerCase();
      const matched = nodes.filter((n) => {
        const data = n.data as CustomNodeData;
        return data.label?.toLowerCase().includes(keyword) ||
               data.description?.toLowerCase().includes(keyword);
      }).map((n) => n.id);
      setSearchResults(matched);
      setSearchCurrentIndex(matched.length > 0 ? 0 : -1);
    },
    [nodes],
  );

  const navigateSearch = useCallback(
    (direction: 'next' | 'prev') => {
      if (searchResults.length === 0) return;
      let newIndex: number;
      if (direction === 'next') {
        newIndex = (searchCurrentIndex + 1) % searchResults.length;
      } else {
        newIndex = (searchCurrentIndex - 1 + searchResults.length) % searchResults.length;
      }
      setSearchCurrentIndex(newIndex);
      // 居中显示匹配节点
      const targetId = searchResults[newIndex];
      const targetNode = nodes.find((n) => n.id === targetId);
      if (targetNode) {
        reactFlow.fitView({ nodes: [targetNode], padding: 0.5, duration: 300 });
      }
    },
    [searchResults, searchCurrentIndex, nodes, reactFlow],
  );

  /* ==================== 打印功能 ==================== */

  const handlePrint = useCallback(() => {
    // 先适应画布大小
    reactFlow.fitView({ padding: 0.1, duration: 0 });
    setTimeout(() => {
      window.print();
    }, 300);
  }, [reactFlow]);

  /* ==================== 全屏/演示模式 ==================== */

  const toggleFullscreen = useCallback(() => {
    setFullscreenMode((prev) => !prev);
  }, []);

  /* ==================== 演示模式增强（分步引导 + 聚光灯） ==================== */

  /** 演示模式：聚焦到指定节点，使用 fitView 实现平滑过渡 */
  const focusPresentationNode = useCallback((nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;
    // 使用 fitView 聚焦当前节点，padding 确保节点周围有足够空间
    reactFlow.fitView({
      nodes: [{ id: nodeId }],
      padding: 0.8,
      duration: 600,
      maxZoom: 1.5,
    });
  }, [nodes, reactFlow]);

  const startPresentation = useCallback(() => {
    if (nodes.length === 0) {
      message.warning('画布中没有节点，无法启动演示模式');
      return;
    }

    // 使用 DFS 拓扑排序，优先走"是/通过/能"等正向标签的边
    const POSITIVE_LABELS = ['是', '通过', '同意', '能', '合格', '成功', '正确', '真', 'yes', 'ok', 'true', 'pass'];
    const visited = new Set<string>();
    const steps: string[] = [];

    // 找到开始节点
    const startNodes = nodes.filter(n => {
      const d = n.data as CustomNodeData;
      return d.nodeType === 'startEnd' && (d.label?.includes('开始') || !edges.some(e => e.target === n.id));
    });

    const startId = startNodes.length > 0 ? startNodes[0].id : (nodes.length > 0 ? nodes[0].id : '');

    // DFS 排序：优先走正向标签边
    const dfs = (nodeId: string) => {
      if (visited.has(nodeId)) return;
      visited.add(nodeId);
      steps.push(nodeId);

      // 获取当前节点的出边，按标签排序：正向标签优先
      const outEdges = edges
        .filter(e => e.source === nodeId)
        .sort((a, b) => {
          const labelA = (String(a.label || '')).toLowerCase();
          const labelB = (String(b.label || '')).toLowerCase();
          const aPositive = POSITIVE_LABELS.some(l => labelA.includes(l));
          const bPositive = POSITIVE_LABELS.some(l => labelB.includes(l));
          if (aPositive && !bPositive) return -1;
          if (!aPositive && bPositive) return 1;
          return 0;
        });

      for (const edge of outEdges) {
        if (!visited.has(edge.target)) {
          dfs(edge.target);
        }
      }
    };

    if (startId) dfs(startId);

    // 添加未访问的节点（孤立节点）
    nodes.forEach(n => {
      if (!visited.has(n.id)) steps.push(n.id);
    });

    setPresentationSteps(steps);
    setPresentationStep(0);
    setPresentationMode(true);
    setPresentationAutoPlay(false);

    // 聚焦第一个节点
    if (steps.length > 0) {
      setTimeout(() => focusPresentationNode(steps[0]), 100);
    }
  }, [nodes, edges, focusPresentationNode, message]);

  const nextPresentationStep = useCallback(() => {
    setPresentationStep(prev => {
      const next = Math.min(prev + 1, presentationSteps.length - 1);
      if (next !== prev) {
        focusPresentationNode(presentationSteps[next]);
      }
      return next;
    });
  }, [presentationSteps, focusPresentationNode]);

  const prevPresentationStep = useCallback(() => {
    setPresentationStep(prev => {
      const next = Math.max(prev - 1, 0);
      if (next !== prev) {
        focusPresentationNode(presentationSteps[next]);
      }
      return next;
    });
  }, [presentationSteps, focusPresentationNode]);

  const stopPresentation = useCallback(() => {
    setPresentationMode(false);
    setPresentationStep(0);
    setPresentationAutoPlay(false);
    reactFlow.fitView({ padding: 0.15, duration: 600 });
  }, [reactFlow]);

  /** 自动播放速度映射：1→4s, 2→3s, 3→2s, 4→1.5s, 5→1s */
  const presentationIntervalMs = useMemo(() => {
    const map: Record<number, number> = { 1: 4000, 2: 3000, 3: 2000, 4: 1500, 5: 1000 };
    return map[presentationSpeed] || 2000;
  }, [presentationSpeed]);

  /* 自动播放定时器 */
  useEffect(() => {
    if (!presentationAutoPlay || !presentationMode) return;
    const timer = setInterval(() => {
      setPresentationStep(prev => {
        if (prev >= presentationSteps.length - 1) {
          setPresentationAutoPlay(false);
          return prev;
        }
        const next = prev + 1;
        focusPresentationNode(presentationSteps[next]);
        return next;
      });
    }, presentationIntervalMs);
    return () => clearInterval(timer);
  }, [presentationAutoPlay, presentationMode, presentationSteps, presentationIntervalMs, focusPresentationNode]);

  /* ==================== 自动保存 ==================== */

  /* 使用 ref 保存 onSave，避免 useEffect 频繁重启 */
  const onSaveRef = useRef(onSave);
  useEffect(() => { onSaveRef.current = onSave; }, [onSave]);

  /* 防抖：记录上次保存时间，至少间隔 5 秒 */
  const lastSaveTimeRef = useRef<number>(0);

  useEffect(() => {
    if (readOnly || !autoSaveEnabled) return;
    const timer = setInterval(() => {
      const now = Date.now();
      if (now - lastSaveTimeRef.current < 5000) return;
      const currentNodes = JSON.stringify(nodesRef.current);
      const currentEdges = JSON.stringify(edgesRef.current);
      if (currentNodes !== lastSavedNodesRef.current || currentEdges !== lastSavedEdgesRef.current) {
        setSaveStatus('saving');
        onSaveRef.current(currentNodes, currentEdges);
        lastSavedNodesRef.current = currentNodes;
        lastSavedEdgesRef.current = currentEdges;
        lastSaveTimeRef.current = now;
        setSaveStatus('saved');
        setLastSaveTime(new Date());
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [readOnly, autoSaveEnabled]);

  /* 监听内容变化标记为未保存 */
  const prevNodesRef = useRef(nodes);
  const prevEdgesRef = useRef(edges);
  useEffect(() => {
    if (readOnly) return;
    if (prevNodesRef.current !== nodes || prevEdgesRef.current !== edges) {
      if (lastSavedNodesRef.current) {
        setSaveStatus('unsaved');
      }
      prevNodesRef.current = nodes;
      prevEdgesRef.current = edges;
    }
  }, [nodes, edges, readOnly]);

  /* ==================== 拖拽添加节点 ==================== */

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      if (readOnly) return;
      event.preventDefault();
      const nodeType = event.dataTransfer.getData('application/reactflow');
      if (!nodeType) return;
      pushHistory();
      const position = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      const id = `node_${nodeIdCounter.current++}`;
      let label = NODE_TYPE_LABELS[nodeType] || '节点';
      if (nodeType === 'startEnd') label = '开始';
      if (nodeType === 'connector') label = 'A';
      const newNode: Node = {
        id, type: nodeType, position,
        data: { label, nodeType, color: DEFAULT_COLORS[nodeType] },
      };
      if (nodeType === 'swimlane') {
        const defaultLanes: SwimlaneLane[] = [
          { id: 'lane_1', label: '部门A', color: SWIMLANE_COLORS[0] },
          { id: 'lane_2', label: '部门B', color: SWIMLANE_COLORS[1] },
        ];
        newNode.style = { width: 600, height: 246 };
        newNode.data.label = '泳道';
        newNode.data.swimlaneLabel = '流程阶段';
        newNode.data.swimlaneDirection = 'horizontal';
        newNode.data.lanes = defaultLanes;
      }
      if (nodeType === 'annotation') { newNode.data.label = '注释说明'; }
      setNodes((nds) => [...nds, newNode]);
    },
    [readOnly, reactFlow, pushHistory],
  );

  /* ==================== 复制粘贴 ==================== */

  const copySelectedNodes = useCallback(() => {
    if (selectedNodeIds.length === 0) return;
    const selNodes = nodes.filter((n) => selectedNodeIds.includes(n.id));
    const selEdges = edges.filter((e) =>
      selectedNodeIds.includes(e.source) && selectedNodeIds.includes(e.target)
    );
    clipboardRef.current = { nodes: JSON.parse(JSON.stringify(selNodes)), edges: JSON.parse(JSON.stringify(selEdges)) };
  }, [selectedNodeIds, nodes, edges]);

  const pasteNodes = useCallback(() => {
    if (readOnly || clipboardRef.current.nodes.length === 0) return;
    pushHistory();
    const offset = 20;
    const idMap: Record<string, string> = {};
    const newNodes = clipboardRef.current.nodes.map((n) => {
      const newId = `node_${nodeIdCounter.current++}`;
      idMap[n.id] = newId;
      return {
        ...n,
        id: newId,
        position: { x: n.position.x + offset, y: n.position.y + offset },
        data: { ...n.data },
        selected: false,
      };
    });
    const newEdges = clipboardRef.current.edges
      .filter((e) => idMap[e.source] && idMap[e.target])
      .map((e) => ({
        ...e,
        id: `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        source: idMap[e.source],
        target: idMap[e.target],
        selected: false,
      }));
    setNodes((nds) => [...nds, ...newNodes]);
    setEdges((eds) => [...eds, ...newEdges]);
  }, [readOnly, pushHistory]);

  const cutSelectedNodes = useCallback(() => {
    if (readOnly || selectedNodeIds.length === 0) return;
    copySelectedNodes();
    pushHistory();
    const ids = new Set(selectedNodeIds);
    setNodes((nds) => nds.filter((n) => !ids.has(n.id)));
    setEdges((eds) => eds.filter((e) => !ids.has(e.source) && !ids.has(e.target)));
  }, [readOnly, selectedNodeIds, copySelectedNodes, pushHistory]);

  const duplicateSelectedNodes = useCallback(() => {
    if (readOnly || selectedNodeIds.length === 0) return;
    copySelectedNodes();
    pasteNodes();
  }, [readOnly, selectedNodeIds, copySelectedNodes, pasteNodes]);

  /* ==================== 多选对齐/分布 ==================== */

  /** 获取节点的精确尺寸（优先使用 measured，其次使用 getNodeSize 估算） */
  const getNodeDimensions = useCallback((node: Node): { w: number; h: number } => {
    // React Flow 会在节点渲染后设置 measured 属性
    if (node.measured?.width && node.measured?.height) {
      return { w: node.measured.width, h: node.measured.height };
    }
    // 回退到 getNodeSize 估算
    return getNodeSize(node);
  }, [getNodeSize]);

  /** 对齐后检测并消除重叠：沿对齐方向的反方向微调 */
  const resolveOverlaps = useCallback(
    (positions: Map<string, { x: number; y: number }>, direction: 'horizontal' | 'vertical') => {
      const MIN_GAP = 20; // 节点间最小间距
      const entries = Array.from(positions.entries());

      if (direction === 'horizontal') {
        // 按 x 排序，检测水平重叠
        entries.sort((a, b) => a[1].x - b[1].x);
        for (let i = 1; i < entries.length; i++) {
          const prevNode = nodes.find(n => n.id === entries[i - 1][0]);
          const currNode = nodes.find(n => n.id === entries[i][0]);
          if (!prevNode || !currNode) continue;
          const prevW = getNodeDimensions(prevNode).w;
          const prevRight = entries[i - 1][1].x + prevW;
          const currLeft = entries[i][1].x;
          if (currLeft < prevRight + MIN_GAP) {
            const shift = prevRight + MIN_GAP - currLeft;
            entries[i][1].x += shift;
          }
        }
      } else {
        // 按 y 排序，检测垂直重叠
        entries.sort((a, b) => a[1].y - b[1].y);
        for (let i = 1; i < entries.length; i++) {
          const prevNode = nodes.find(n => n.id === entries[i - 1][0]);
          const currNode = nodes.find(n => n.id === entries[i][0]);
          if (!prevNode || !currNode) continue;
          const prevH = getNodeDimensions(prevNode).h;
          const prevBottom = entries[i - 1][1].y + prevH;
          const currTop = entries[i][1].y;
          if (currTop < prevBottom + MIN_GAP) {
            const shift = prevBottom + MIN_GAP - currTop;
            entries[i][1].y += shift;
          }
        }
      }

      // 更新 positions Map
      entries.forEach(([id, pos]) => positions.set(id, pos));
    },
    [nodes, getNodeDimensions],
  );

  /** 对齐到网格 */
  const snapToGrid = useCallback(
    (positions: Map<string, { x: number; y: number }>) => {
      positions.forEach((pos, id) => {
        pos.x = Math.round(pos.x / gridSize) * gridSize;
        pos.y = Math.round(pos.y / gridSize) * gridSize;
        positions.set(id, pos);
      });
    },
    [gridSize],
  );

  const alignNodes = useCallback(
    (direction: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom') => {
      if (readOnly || selectedNodeIds.length < 2) return;
      pushHistory();
      const selNodes = nodes.filter((n) => selectedNodeIds.includes(n.id));
      if (selNodes.length < 2) return;

      // 计算每个节点的精确尺寸
      const nodeSizes = new Map<string, { w: number; h: number }>();
      selNodes.forEach(n => nodeSizes.set(n.id, getNodeDimensions(n)));

      // 计算新位置
      const newPositions = new Map<string, { x: number; y: number }>();
      selNodes.forEach(n => newPositions.set(n.id, { x: n.position.x, y: n.position.y }));

      switch (direction) {
        case 'left': {
          const minX = Math.min(...selNodes.map(n => n.position.x));
          selNodes.forEach(n => newPositions.set(n.id, { ...newPositions.get(n.id)!, x: minX }));
          break;
        }
        case 'centerH': {
          const avgCenterX = selNodes.reduce((s, n) => {
            const { w } = nodeSizes.get(n.id)!;
            return s + n.position.x + w / 2;
          }, 0) / selNodes.length;
          selNodes.forEach(n => {
            const { w } = nodeSizes.get(n.id)!;
            newPositions.set(n.id, { ...newPositions.get(n.id)!, x: avgCenterX - w / 2 });
          });
          break;
        }
        case 'right': {
          const maxRight = Math.max(...selNodes.map(n => {
            const { w } = nodeSizes.get(n.id)!;
            return n.position.x + w;
          }));
          selNodes.forEach(n => {
            const { w } = nodeSizes.get(n.id)!;
            newPositions.set(n.id, { ...newPositions.get(n.id)!, x: maxRight - w });
          });
          break;
        }
        case 'top': {
          const minY = Math.min(...selNodes.map(n => n.position.y));
          selNodes.forEach(n => newPositions.set(n.id, { ...newPositions.get(n.id)!, y: minY }));
          break;
        }
        case 'centerV': {
          const avgCenterY = selNodes.reduce((s, n) => {
            const { h } = nodeSizes.get(n.id)!;
            return s + n.position.y + h / 2;
          }, 0) / selNodes.length;
          selNodes.forEach(n => {
            const { h } = nodeSizes.get(n.id)!;
            newPositions.set(n.id, { ...newPositions.get(n.id)!, y: avgCenterY - h / 2 });
          });
          break;
        }
        case 'bottom': {
          const maxBottom = Math.max(...selNodes.map(n => {
            const { h } = nodeSizes.get(n.id)!;
            return n.position.y + h;
          }));
          selNodes.forEach(n => {
            const { h } = nodeSizes.get(n.id)!;
            newPositions.set(n.id, { ...newPositions.get(n.id)!, y: maxBottom - h });
          });
          break;
        }
      }

      // 检测并消除重叠
      const overlapDirection = (direction === 'left' || direction === 'centerH' || direction === 'right') ? 'horizontal' : 'vertical';
      resolveOverlaps(newPositions, overlapDirection);

      // 对齐到网格
      snapToGrid(newPositions);

      setNodes((nds) => {
        return nds.map((n) => {
          const newPos = newPositions.get(n.id);
          if (!newPos) return n;
          return { ...n, position: { x: newPos.x, y: newPos.y } };
        });
      });

      message.success('对齐完成');
    },
    [readOnly, selectedNodeIds, nodes, pushHistory, getNodeDimensions, resolveOverlaps, snapToGrid, message],
  );

  const distributeNodes = useCallback(
    (direction: 'horizontal' | 'vertical') => {
      if (readOnly || selectedNodeIds.length < 3) return;
      pushHistory();
      const selNodes = nodes.filter((n) => selectedNodeIds.includes(n.id));
      if (selNodes.length < 3) return;

      // 计算每个节点的精确尺寸
      const nodeSizes = new Map<string, { w: number; h: number }>();
      selNodes.forEach(n => nodeSizes.set(n.id, getNodeDimensions(n)));

      // 按方向排序
      const sorted = [...selNodes].sort((a, b) =>
        direction === 'horizontal' ? a.position.x - b.position.x : a.position.y - b.position.y
      );

      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const firstSize = nodeSizes.get(first.id)!;
      const lastSize = nodeSizes.get(last.id)!;

      // 计算总跨度和总节点尺寸
      const totalSpan = direction === 'horizontal'
        ? (last.position.x + lastSize.w) - first.position.x
        : (last.position.y + lastSize.h) - first.position.y;
      const totalSize = sorted.reduce((s, n) => {
        const { w, h } = nodeSizes.get(n.id)!;
        return s + (direction === 'horizontal' ? w : h);
      }, 0);

      // 如果总尺寸超过总跨度，均匀分布可能导致重叠，此时使用等间距
      const gap = Math.max(20, (totalSpan - totalSize) / (sorted.length - 1));

      const newPositions = new Map<string, { x: number; y: number }>();
      let currentPos = direction === 'horizontal' ? first.position.x : first.position.y;

      sorted.forEach((n) => {
        const { w, h } = nodeSizes.get(n.id)!;
        if (direction === 'horizontal') {
          newPositions.set(n.id, { x: currentPos, y: n.position.y });
          currentPos += w + gap;
        } else {
          newPositions.set(n.id, { x: n.position.x, y: currentPos });
          currentPos += h + gap;
        }
      });

      // 对齐到网格
      snapToGrid(newPositions);

      setNodes((nds) => {
        return nds.map((n) => {
          const newPos = newPositions.get(n.id);
          if (!newPos) return n;
          return { ...n, position: { x: newPos.x, y: newPos.y } };
        });
      });

      message.success('均匀分布完成');
    },
    [readOnly, selectedNodeIds, nodes, pushHistory, getNodeDimensions, snapToGrid, message],
  );

  /* ==================== 替换形状 ==================== */

  const replaceNodeShape = useCallback(
    (nodeId: string, newType: string) => {
      if (readOnly) return;
      pushHistory();
      setNodes((nds) => nds.map((n) => {
        if (n.id !== nodeId) return n;
        return {
          ...n,
          type: newType,
          data: {
            ...n.data,
            nodeType: newType,
            color: (n.data as CustomNodeData).color || DEFAULT_COLORS[newType],
          },
        };
      }));
    },
    [readOnly, pushHistory],
  );

  /* ==================== 导出图片 ==================== */

  const handleExportPng = useCallback(async () => {
    const el = document.querySelector('.react-flow') as HTMLElement;
    if (!el) return;
    try {
      const dataUrl = await toPng(el, {
        backgroundColor: '#0c0a09',
        quality: 1,
        pixelRatio: 2,
        filter: (node: Element) => {
          // 排除跨域样式表链接，避免 SecurityError
          if (node.tagName === 'LINK' && (node as HTMLLinkElement).href?.includes('fonts.googleapis')) {
            return false;
          }
          return true;
        },
      });
      const link = document.createElement('a');
      link.download = `flowchart_${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('导出PNG失败:', err);
    }
  }, []);

  const handleExportSvg = useCallback(async () => {
    const el = document.querySelector('.react-flow') as HTMLElement;
    if (!el) return;
    try {
      const dataUrl = await toSvg(el, {
        backgroundColor: '#0c0a09',
        filter: (node: Element) => {
          if (node.tagName === 'LINK' && (node as HTMLLinkElement).href?.includes('fonts.googleapis')) {
            return false;
          }
          return true;
        },
      });
      const link = document.createElement('a');
      link.download = `flowchart_${Date.now()}.svg`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('导出SVG失败:', err);
    }
  }, []);

  /* ==================== 导出 PDF ==================== */

  const handleExportPdf = useCallback(async () => {
    const el = document.querySelector('.react-flow') as HTMLElement;
    if (!el) return;
    try {
      const dataUrl = await toPng(el, {
        backgroundColor: '#0c0a09',
        quality: 0.95,
        pixelRatio: 2,
        filter: (node: Element) => {
          if (node.tagName === 'LINK' && (node as HTMLLinkElement).href?.includes('fonts.googleapis')) {
            return false;
          }
          return true;
        },
      });
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [el.offsetWidth, el.offsetHeight] });
      pdf.addImage(dataUrl, 'PNG', 0, 0, el.offsetWidth, el.offsetHeight);
      pdf.save('flowchart.pdf');
    } catch (err) {
      console.error('导出PDF失败:', err);
      message.error('导出 PDF 失败');
    }
  }, [message]);

  /* ==================== Mermaid 文本 ↔ 流程图转换 ==================== */

  // nodeType 到 Mermaid 形状映射
  const nodeTypeToMermaidShape = useCallback((nodeType: string, id: string, label: string): string => {
    const safeLabel = label.replace(/[[\]{}()<>/\\|]/g, ' ');
    switch (nodeType) {
      case 'startEnd': return `${id}((${safeLabel}))`;
      case 'process': return `${id}[${safeLabel}]`;
      case 'decision': return `${id}{${safeLabel}}`;
      case 'data': return `${id}[${safeLabel}]`;
      case 'document': return `${id}[${safeLabel}]`;
      case 'timerEvent': return `${id}((${safeLabel}))`;
      case 'errorEvent': return `${id}((${safeLabel}))`;
      case 'messageEvent': return `${id}((${safeLabel}))`;
      case 'parallelGateway': return `${id}{${safeLabel}}`;
      default: return `${id}[${safeLabel}]`;
    }
  }, []);

  // 导出为 Mermaid 文本
  const exportToMermaid = useCallback(() => {
    const lines: string[] = ['flowchart TD'];
    // 节点声明
    nodes.forEach((n) => {
      const data = n.data as CustomNodeData;
      const nodeType = data.nodeType || 'process';
      const label = data.label || n.id;
      lines.push(`    ${nodeTypeToMermaidShape(nodeType, n.id, label)}`);
    });
    // 边
    edges.forEach((e) => {
      const label = typeof e.label === 'string' ? e.label : '';
      if (label) {
        lines.push(`    ${e.source} -->|${label}| ${e.target}`);
      } else {
        lines.push(`    ${e.source} --> ${e.target}`);
      }
    });
    return lines.join('\n');
  }, [nodes, edges, nodeTypeToMermaidShape]);

  // 从 Mermaid 文本导入
  const importFromMermaid = useCallback((text: string) => {
    const newNodes: Node[] = [];
    const newEdges: Edge[] = [];
    const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('%%'));

    // 跳过 flowchart 声明行
    let startIdx = 0;
    if (lines.length > 0 && /^flowchart\s+(TD|TB|LR|RL|BT)/i.test(lines[0])) {
      startIdx = 1;
    }

    const nodeIdMap = new Map<string, string>(); // mermaid id -> uuid
    let nodeCounter = 0;

    // 正则匹配节点声明和边
    // 节点形状: A[text], A{text}, A((text)), A[(text)], A([text]), A[[text]], A[(text)], A>text]
    const nodeShapeRegex = /^([a-zA-Z0-9_]+)\s*(?:\[\[([^\]]*)\]\]|\[\/([^\]]*)\/\]|\[\(([^\\]\]*)\)\]|\(\(([^)]*)\)\)|\{([^}]*)\}|\[([^\]]*)\]|<([^>]*)>)$/;
    // 边: A --> B, A -->|label| B, A --- B, A --> B, A -.-> B, A ==> B
    const edgeRegex = /^([a-zA-Z0-9_]+)\s*(-->|---|-\.->|==>)\s*(?:\|([^|]*)\|\s*)?([a-zA-Z0-9_]+)$/;

    // 先收集所有节点 ID 和标签
    const declaredNodes = new Map<string, { label: string; nodeType: string }>();

    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i];

      // 尝试匹配边
      const edgeMatch = line.match(edgeRegex);
      if (edgeMatch) {
        const [, sourceId, , label, targetId] = edgeMatch;
        // 确保源和目标节点存在
        for (const nid of [sourceId, targetId]) {
          if (!declaredNodes.has(nid)) {
            declaredNodes.set(nid, { label: nid, nodeType: 'process' });
          }
        }
        const sourceUuid = nodeIdMap.get(sourceId) || `mermaid_${nodeCounter++}`;
        const targetUuid = nodeIdMap.get(targetId) || `mermaid_${nodeCounter++}`;
        nodeIdMap.set(sourceId, sourceUuid);
        nodeIdMap.set(targetId, targetUuid);

        newEdges.push({
          id: `e-${sourceUuid}-${targetUuid}-${Date.now()}`,
          source: sourceUuid,
          target: targetUuid,
          type: 'smoothstep',
          markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' },
          style: { stroke: '#a8a29e', strokeWidth: 2 },
          labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 },
          labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 },
          ...(label ? { label } : {}),
        });
        continue;
      }

      // 尝试匹配节点声明（带形状）
      const shapeMatch = line.match(nodeShapeRegex);
      if (shapeMatch) {
        const nodeId = shapeMatch[1];
        // 确定标签和类型
        let label = nodeId;
        let nodeType = 'process';
        if (shapeMatch[2] !== undefined) {
          // A[[text]] - subroutine
          label = shapeMatch[2]; nodeType = 'subProcess';
        } else if (shapeMatch[3] !== undefined) {
          // A[/text/] - parallelogram
          label = shapeMatch[3]; nodeType = 'data';
        } else if (shapeMatch[4] !== undefined) {
          // A[(text)] - database/cylinder
          label = shapeMatch[4]; nodeType = 'data';
        } else if (shapeMatch[5] !== undefined) {
          // A((text)) - circle
          label = shapeMatch[5]; nodeType = 'startEnd';
        } else if (shapeMatch[6] !== undefined) {
          // A{text} - rhombus/decision
          label = shapeMatch[6]; nodeType = 'decision';
        } else if (shapeMatch[7] !== undefined) {
          // A[text] - rectangle
          label = shapeMatch[7]; nodeType = 'process';
        } else if (shapeMatch[8] !== undefined) {
          // A>text] - asymmetric
          label = shapeMatch[8]; nodeType = 'process';
        }
        declaredNodes.set(nodeId, { label, nodeType });
        continue;
      }

      // 尝试匹配简单边（无形状节点声明，如 A --> B）
      const simpleEdgeMatch = line.match(/^([a-zA-Z0-9_]+)\s*(-->|---|-\.->|==>)\s*(?:\|([^|]*)\|\s*)?([a-zA-Z0-9_]+)$/);
      if (simpleEdgeMatch) {
        const [, sourceId, , _label, targetId] = simpleEdgeMatch;
        for (const nid of [sourceId, targetId]) {
          if (!declaredNodes.has(nid)) {
            declaredNodes.set(nid, { label: nid, nodeType: 'process' });
          }
        }
      }
    }

    // 生成节点
    let counter = 0;
    declaredNodes.forEach((info, mermaidId) => {
      const uuid = `mermaid_${counter++}`;
      nodeIdMap.set(mermaidId, uuid);
      const color = DEFAULT_COLORS[info.nodeType] || '#0891b2';
      newNodes.push({
        id: uuid,
        type: info.nodeType,
        position: { x: 100 + (counter % 5) * 220, y: 100 + Math.floor(counter / 5) * 120 },
        data: {
          label: info.label,
          nodeType: info.nodeType,
          color,
        },
      });
    });

    // 更新边中的 ID
    newEdges.forEach((e) => {
      e.source = nodeIdMap.get(e.source) || e.source;
      e.target = nodeIdMap.get(e.target) || e.target;
    });

    return { newNodes, newEdges };
  }, []);

  // 打开 Mermaid Modal 并导出当前内容
  const handleOpenMermaidModal = useCallback(() => {
    const text = exportToMermaid();
    setMermaidText(text);
    setMermaidModalVisible(true);
  }, [exportToMermaid]);

  // 从 Mermaid 导入到画布
  const handleImportMermaid = useCallback(() => {
    if (!mermaidText.trim()) {
      message.warning('请输入 Mermaid 文本');
      return;
    }
    try {
      const { newNodes, newEdges } = importFromMermaid(mermaidText);
      if (newNodes.length === 0) {
        message.warning('未解析到有效节点，请检查 Mermaid 语法');
        return;
      }
      pushHistory();
      setNodes(newNodes);
      setEdges(newEdges);
      setMermaidModalVisible(false);
      message.success(`成功导入 ${newNodes.length} 个节点和 ${newEdges.length} 条边`);
      // 自动布局
      setTimeout(() => autoLayout('TB'), 100);
    } catch (err) {
      console.error('Mermaid 导入失败:', err);
      message.error('Mermaid 语法解析失败，请检查格式');
    }
  }, [mermaidText, importFromMermaid, pushHistory, setNodes, setEdges, message, autoLayout]);

  /* ==================== AI 生成流程图 ==================== */

  const handleAiGenerate = useCallback(async () => {
    if (!aiDescription.trim()) {
      message.warning('请输入流程描述');
      return;
    }
    setAiGenerating(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/schemes/ai-generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ description: aiDescription }),
      });
      const result = await response.json();
      if (result.success && result.data) {
        pushHistory();
        setNodes(result.data.nodes);
        setEdges(result.data.edges);
        setAiModalVisible(false);
        setAiDescription('');
        message.success('AI 流程图生成成功');
        setTimeout(() => reactFlow.fitView({ padding: 0.15, duration: 400 }), 100);
      } else {
        message.error(result.error?.message || '生成失败');
      }
    } catch {
      message.error('AI 生成请求失败');
    } finally {
      setAiGenerating(false);
    }
  }, [aiDescription, pushHistory, setNodes, setEdges, reactFlow, message]);

  /* ==================== 流程图校验 ==================== */

  const validateFlowchart = useCallback(() => {
    const results: Array<{ type: 'error' | 'warning'; message: string; nodeId?: string }> = [];

    // 1. 孤立节点
    nodes.forEach((n) => {
      const data = n.data as CustomNodeData;
      if (data.nodeType === 'startEnd') return; // 跳过开始/结束节点
      if (data.nodeType === 'annotation') return; // 跳过注释
      const hasEdge = edges.some((e) => e.source === n.id || e.target === n.id);
      if (!hasEdge) {
        results.push({ type: 'warning', message: `节点"${data.label || n.id}"没有连接任何边`, nodeId: n.id });
      }
    });

    // 2. 未闭合流程
    const hasStart = nodes.some((n) => {
      const data = n.data as CustomNodeData;
      return data.nodeType === 'startEnd' && data.label?.includes('开始');
    });
    const hasEnd = nodes.some((n) => {
      const data = n.data as CustomNodeData;
      return data.nodeType === 'startEnd' && (data.label?.includes('结束') || data.label?.includes('驳回'));
    });
    if (nodes.length > 0 && !hasStart) {
      results.push({ type: 'warning', message: '流程图缺少"开始"节点' });
    }
    if (nodes.length > 0 && !hasEnd) {
      results.push({ type: 'warning', message: '流程图缺少"结束"节点' });
    }

    // 3. 空标签
    nodes.forEach((n) => {
      const data = n.data as CustomNodeData;
      if (!data.label?.trim()) {
        results.push({ type: 'error', message: '存在空标签节点', nodeId: n.id });
      }
    });

    // 4. 循环检测：检测是否存在纯循环（无分支出口）
    const adjacency = new Map<string, string[]>();
    nodes.forEach((n) => adjacency.set(n.id, []));
    edges.forEach((e) => {
      const list = adjacency.get(e.source);
      if (list) list.push(e.target);
    });

    const visited = new Set<string>();
    const recStack = new Set<string>();
    const cycleNodes = new Set<string>();

    const dfs = (nodeId: string, path: string[]): boolean => {
      visited.add(nodeId);
      recStack.add(nodeId);
      const neighbors = adjacency.get(nodeId) || [];
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          if (dfs(neighbor, [...path, neighbor])) return true;
        } else if (recStack.has(neighbor)) {
          // 找到循环，检查是否有分支出口
          const cycleStartIdx = path.indexOf(neighbor);
          if (cycleStartIdx !== -1) {
            const cyclePath = path.slice(cycleStartIdx);
            // 检查循环路径上的节点是否有其他出边（不在循环内的）
            let hasExit = false;
            for (const cn of cyclePath) {
              const cnNeighbors = adjacency.get(cn) || [];
              for (const nn of cnNeighbors) {
                if (!cyclePath.includes(nn) && nn !== neighbor) {
                  hasExit = true;
                  break;
                }
              }
              if (hasExit) break;
            }
            if (!hasExit) {
              cyclePath.forEach((cn) => cycleNodes.add(cn));
              return true;
            }
          }
        }
      }
      recStack.delete(nodeId);
      return false;
    };

    nodes.forEach((n) => {
      if (!visited.has(n.id)) {
        dfs(n.id, [n.id]);
      }
    });

    if (cycleNodes.size > 0) {
      const cycleLabels = nodes
        .filter((n) => cycleNodes.has(n.id))
        .map((n) => (n.data as CustomNodeData).label || n.id);
      results.push({ type: 'error', message: `检测到纯循环（无分支出口）：${cycleLabels.join(' → ')}` });
    }

    setValidateResults(results);
    setValidateResultVisible(true);
  }, [nodes, edges]);

  /* ==================== 全局颜色/动画控制 ==================== */

  const applyGlobalNodeColor = useCallback(
    (color: string) => {
      if (readOnly) return;
      pushHistory();
      setNodes((nds) => nds.map((n) => ({ ...n, data: { ...n.data, color } })));
      setSaveStatus('unsaved');
    },
    [readOnly, pushHistory],
  );

  const applyGlobalEdgeColor = useCallback(
    (color: string) => {
      if (readOnly || edges.length === 0) return;
      pushHistory();
      setEdges((eds) => eds.map((e) => {
        const newStyle = { ...(e.style as React.CSSProperties || {}), stroke: color };
        const newMarkerEnd = e.markerEnd
          ? { ...(typeof e.markerEnd === 'object' ? e.markerEnd : { type: MarkerType.ArrowClosed }), color }
          : { type: MarkerType.ArrowClosed, width: 20, height: 20, color };
        return { ...e, style: newStyle, markerEnd: newMarkerEnd };
      }));
      setSaveStatus('unsaved');
    },
    [readOnly, edges, pushHistory],
  );

  const toggleAllEdgesAnimated = useCallback(
    () => {
      if (readOnly || edges.length === 0) return;
      pushHistory();
      const newVal = !globalAnimate;
      setEdges((eds) => eds.map((e) => ({ ...e, animated: newVal })));
      setGlobalAnimate(newVal);
      setSaveStatus('unsaved');
    },
    [readOnly, edges, globalAnimate, pushHistory],
  );

  /* ==================== 置顶/置底 ==================== */

  const bringToFront = useCallback(
    (nodeId: string) => {
      setNodes((nds) => {
        const idx = nds.findIndex((n) => n.id === nodeId);
        if (idx === -1) return nds;
        const node = nds[idx];
        return [...nds.slice(0, idx), ...nds.slice(idx + 1), node];
      });
    },
    [],
  );

  const sendToBack = useCallback(
    (nodeId: string) => {
      setNodes((nds) => {
        const idx = nds.findIndex((n) => n.id === nodeId);
        if (idx === -1) return nds;
        const node = nds[idx];
        return [node, ...nds.slice(0, idx), ...nds.slice(idx + 1)];
      });
    },
    [],
  );

  /* ==================== 全选 ==================== */

  const selectAll = useCallback(() => {
    reactFlow.fitView({ padding: 0.2, duration: 300 });
    // 选中所有节点
    setNodes((nds) => nds.map((n) => ({ ...n, selected: true })));
  }, [reactFlow]);

  /* ==================== 右键菜单 ==================== */

  const onNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: Node) => {
      if (readOnly) return;
      event.preventDefault();
      setContextMenu({ x: event.clientX, y: event.clientY, type: 'node', targetId: node.id });
    },
    [readOnly],
  );

  const onEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: Edge) => {
      if (readOnly) return;
      event.preventDefault();
      setContextMenu({ x: event.clientX, y: event.clientY, type: 'edge', targetId: edge.id });
    },
    [readOnly],
  );

  const onPaneContextMenu = useCallback(
    (event: React.MouseEvent | MouseEvent) => {
      if (readOnly) return;
      event.preventDefault();
      setContextMenu({ x: (event as React.MouseEvent).clientX, y: (event as React.MouseEvent).clientY, type: 'canvas' });
    },
    [readOnly],
  );

  /* 构建替换形状子菜单 */
  const getReplaceShapeMenuItems = useCallback((nodeId: string): MenuProps['items'] => {
    return Object.entries(NODE_TYPE_LABELS)
      .filter(([key]) => key !== 'swimlane' && key !== 'annotation')
      .map(([key, label]) => ({
        key: `replace_${key}`,
        label: label,
        icon: NODE_TYPE_ICONS[key],
        onClick: () => replaceNodeShape(nodeId, key),
      }));
  }, [replaceNodeShape]);

  /* 节点右键菜单项 */
  const nodeContextMenuItems = useMemo((): MenuProps['items'] => {
    if (!contextMenu || contextMenu.type !== 'node') return [];
    const nodeId = contextMenu.targetId!;
    const targetNode = nodes.find((n) => n.id === nodeId);
    const isLocked = targetNode ? (targetNode.data as CustomNodeData).locked : false;
    const nodeData = targetNode ? (targetNode.data as CustomNodeData) : null;
    const isCollapsed = nodeData?.collapsed;
    const isGroup = nodeData?.isGroup;
    const hasChildren = edges.some((e) => e.source === nodeId);
    return [
      { key: 'copy', label: '复制', icon: <CopyOutlined />, onClick: () => { copySelectedNodes(); setContextMenu(null); } },
      { key: 'cut', label: '剪切', icon: <ScissorOutlined />, onClick: () => { cutSelectedNodes(); setContextMenu(null); } },
      { key: 'duplicate', label: '快速复制', icon: <SnippetsOutlined />, onClick: () => { duplicateSelectedNodes(); setContextMenu(null); } },
      { type: 'divider' },
      { key: 'lock', label: isLocked ? '解锁节点' : '锁定节点', icon: isLocked ? <UnlockOutlined /> : <LockOutlined />, onClick: () => { toggleNodeLock(nodeId); setContextMenu(null); } },
      { type: 'divider' },
      // 折叠/展开
      hasChildren && !isGroup ? { key: 'collapse', label: isCollapsed ? '展开子节点' : '折叠子节点', icon: isCollapsed ? <ExpandOutlined /> : <CompressOutlined />, onClick: () => { toggleCollapse(nodeId); setContextMenu(null); } } : null,
      // 组节点操作
      isGroup ? { key: 'ungroup', label: '取消组合', icon: <GroupOutlined />, onClick: () => { ungroupNode(nodeId); setContextMenu(null); } } : null,
      isGroup ? { key: 'enterGroup', label: '进入组编辑', icon: <EditOutlined />, onClick: () => { enterGroupEditMode(nodeId); setContextMenu(null); } } : null,
      // 多选时组合
      selectedNodeIds.length >= 2 && !isGroup ? { key: 'group', label: '组合节点', icon: <GroupOutlined />, onClick: () => { groupSelectedNodes(); setContextMenu(null); } } : null,
      (hasChildren || isGroup || selectedNodeIds.length >= 2) ? { type: 'divider' as const } : null,
      { key: 'delete', label: '删除', icon: <DeleteOutlined />, danger: true, disabled: isLocked, onClick: () => {
        pushHistory();
        setNodes((nds) => nds.filter((n) => n.id !== nodeId));
        setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
        setContextMenu(null);
        if (selectedNode?.id === nodeId) { setSelectedNode(null); setDrawerOpen(false); }
      }},
      { type: 'divider' },
      { key: 'replaceShape', label: '替换形状', icon: <SwapOutlined />, children: getReplaceShapeMenuItems(nodeId) },
      { type: 'divider' },
      { key: 'bringToFront', label: '置于顶层', icon: <ArrowUpOutlined />, onClick: () => { bringToFront(nodeId); setContextMenu(null); } },
      { key: 'sendToBack', label: '置于底层', icon: <ArrowDownOutlined />, onClick: () => { sendToBack(nodeId); setContextMenu(null); } },
      { type: 'divider' },
      { key: 'editProps', label: '编辑属性', icon: <EditOutlined />, onClick: () => {
        const node = nodes.find((n) => n.id === nodeId);
        if (node) { setSelectedNode(node); setSelectedEdge(null); setDrawerOpen(true); }
        setContextMenu(null);
      }},
    ].filter(Boolean) as MenuProps['items'];
  }, [contextMenu, copySelectedNodes, cutSelectedNodes, duplicateSelectedNodes, pushHistory, getReplaceShapeMenuItems, bringToFront, sendToBack, nodes, selectedNode, toggleNodeLock, edges, toggleCollapse, ungroupNode, enterGroupEditMode, groupSelectedNodes, selectedNodeIds]);

  /* 边右键菜单项 */
  const edgeContextMenuItems = useMemo((): MenuProps['items'] => {
    if (!contextMenu || contextMenu.type !== 'edge') return [];
    const edgeId = contextMenu.targetId!;
    return [
      { key: 'delete', label: '删除', icon: <DeleteOutlined />, danger: true, onClick: () => {
        pushHistory();
        setEdges((eds) => eds.filter((e) => e.id !== edgeId));
        setContextMenu(null);
        if (selectedEdge?.id === edgeId) { setSelectedEdge(null); setDrawerOpen(false); }
      }},
      { type: 'divider' },
      { key: 'editLabel', label: '编辑标签', icon: <EditOutlined />, onClick: () => {
        const edge = edges.find((e) => e.id === edgeId);
        if (edge) { setSelectedEdge(edge); setSelectedNode(null); setDrawerOpen(true); }
        setContextMenu(null);
      }},
      { type: 'divider' },
      { key: 'solidLine', label: '实线', onClick: () => {
        const edge = edges.find((e) => e.id === edgeId);
        if (edge) {
          const newStyle = { ...(edge.style as React.CSSProperties || {}), strokeDasharray: undefined };
          setEdges((eds) => eds.map((e) => e.id === edgeId ? { ...e, style: newStyle } : e));
        }
        setContextMenu(null);
      }},
      { key: 'dashedLine', label: '虚线', onClick: () => {
        const edge = edges.find((e) => e.id === edgeId);
        if (edge) {
          const newStyle = { ...(edge.style as React.CSSProperties || {}), strokeDasharray: '8 4' };
          setEdges((eds) => eds.map((e) => e.id === edgeId ? { ...e, style: newStyle } : e));
        }
        setContextMenu(null);
      }},
      { key: 'dottedLine', label: '点线', onClick: () => {
        const edge = edges.find((e) => e.id === edgeId);
        if (edge) {
          const newStyle = { ...(edge.style as React.CSSProperties || {}), strokeDasharray: '3 3' };
          setEdges((eds) => eds.map((e) => e.id === edgeId ? { ...e, style: newStyle } : e));
        }
        setContextMenu(null);
      }},
    ];
  }, [contextMenu, pushHistory, edges, selectedEdge]);

  /* 画布右键菜单项 */
  const canvasContextMenuItems = useMemo((): MenuProps['items'] => {
    if (!contextMenu || contextMenu.type !== 'canvas') return [];
    return [
      { key: 'paste', label: '粘贴', icon: <SnippetsOutlined />, disabled: clipboardRef.current.nodes.length === 0, onClick: () => { pasteNodes(); setContextMenu(null); } },
      { key: 'selectAll', label: '全选', icon: <SelectOutlined />, onClick: () => { selectAll(); setContextMenu(null); } },
      { type: 'divider' },
      { key: 'fitView', label: '适应画布', icon: <ExpandOutlined />, onClick: () => { handleFitView(); setContextMenu(null); } },
    ];
  }, [contextMenu, pasteNodes, selectAll, handleFitView]);

  /* 获取当前右键菜单项 */
  const currentContextMenuItems = useMemo(() => {
    if (!contextMenu) return [];
    switch (contextMenu.type) {
      case 'node': return nodeContextMenuItems;
      case 'edge': return edgeContextMenuItems;
      case 'canvas': return canvasContextMenuItems;
      default: return [];
    }
  }, [contextMenu, nodeContextMenuItems, edgeContextMenuItems, canvasContextMenuItems]);

  /* ==================== 键盘快捷键 ==================== */

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (readOnly) return;
      // 如果正在编辑文本，不处理快捷键
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

      // Space 键按住/释放：切换画布拖拽模式
      if (e.key === ' ' && !presentationMode) {
        e.preventDefault();
        if (e.type === 'keydown' && !spaceHeldRef.current) {
          spaceHeldRef.current = true;
          document.body.style.cursor = 'grab';
        }
        return;
      }

      // F2：编辑选中节点文本
      if (e.key === 'F2') {
        e.preventDefault();
        if (selectedNode) {
          const nodeEl = document.querySelector(`.react-flow__node[data-id="${selectedNode.id}"]`);
          if (nodeEl) {
            const dblClickEvt = new MouseEvent('dblclick', { bubbles: true });
            nodeEl.dispatchEvent(dblClickEvt);
          }
        }
        return;
      }

      // 演示模式快捷键优先处理
      if (presentationMode) {
        if (e.key === 'Escape') {
          e.preventDefault();
          stopPresentation();
          return;
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          nextPresentationStep();
          return;
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          prevPresentationStep();
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        e.preventDefault();
        copySelectedNodes();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        e.preventDefault();
        pasteNodes();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'x') {
        e.preventDefault();
        cutSelectedNodes();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
        e.preventDefault();
        duplicateSelectedNodes();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        e.preventDefault();
        selectAll();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        setSearchVisible(true);
        setTimeout(() => searchInputRef.current?.focus(), 100);
      } else if (e.key === 'Escape') {
        if (fullscreenMode) {
          setFullscreenMode(false);
        } else if (searchVisible) {
          setSearchVisible(false);
          setSearchText('');
          setSearchResults([]);
          setSearchCurrentIndex(-1);
        }
      } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        setShortcutHelpVisible((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'L') {
        e.preventDefault();
        autoLayout('TB');
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'M') {
        e.preventDefault();
        handleOpenMermaidModal();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'G') {
        e.preventDefault();
        setAiModalVisible(true);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'V') {
        // Ctrl+Shift+V 用于校验，与粘贴不冲突（粘贴是 Ctrl+V）
        e.preventDefault();
        validateFlowchart();
      }
    };
    const keyUpHandler = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        spaceHeldRef.current = false;
        document.body.style.cursor = '';
      }
    };
    window.addEventListener('keydown', handler);
    window.addEventListener('keyup', keyUpHandler);
    return () => {
      window.removeEventListener('keydown', handler);
      window.removeEventListener('keyup', keyUpHandler);
    };
  }, [readOnly, handleSave, undo, redo, copySelectedNodes, pasteNodes, cutSelectedNodes, duplicateSelectedNodes, selectAll, fullscreenMode, searchVisible, autoLayout, handleOpenMermaidModal, validateFlowchart, presentationMode, stopPresentation, nextPresentationStep, prevPresentationStep, selectedNode]);

  /* ==================== 其他回调 ==================== */

  const miniMapNodeColor = useCallback((node: Node) => {
    return (node.data as CustomNodeData)?.color || DEFAULT_COLORS[node.type || 'process'] || '#0891b2';
  }, []);

  const defaultEdgeOptions = useMemo(() => ({
    type: 'smoothstep' as const,
    markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#a8a29e' },
    style: { stroke: '#a8a29e', strokeWidth: 2, borderRadius: 8 },
    labelBgStyle: { fill: '#1c1917', fillOpacity: 0.95 },
    labelStyle: { fill: '#e2e8f0', fontSize: 12, fontWeight: 500 },
  }), []);

  /* 演示模式聚光灯效果 */
  const displayNodes = useMemo(() => {
    // 拖拽期间跳过 presentation mode 处理，直接返回 nodes
    if (isDraggingRef.current) return nodes;
    if (!presentationMode || presentationSteps.length === 0) return nodes;
    const currentId = presentationSteps[presentationStep];
    // 获取当前节点的直接相邻节点
    const neighborIds = new Set<string>();
    edges.forEach(e => {
      if (e.source === currentId) neighborIds.add(e.target);
      if (e.target === currentId) neighborIds.add(e.source);
    });

    return nodes.map(n => {
      if (n.id === currentId) {
        return {
          ...n,
          style: {
            ...n.style,
            opacity: 1,
            transition: 'opacity 0.4s ease, filter 0.4s ease',
            filter: 'drop-shadow(0 0 16px rgba(34, 211, 238, 0.7)) drop-shadow(0 0 32px rgba(34, 211, 238, 0.3))',
            zIndex: 10,
          },
        };
      } else if (neighborIds.has(n.id)) {
        return {
          ...n,
          style: {
            ...n.style,
            opacity: 0.4,
            transition: 'opacity 0.4s ease, filter 0.4s ease',
            filter: 'none',
            zIndex: 1,
          },
        };
      } else {
        return {
          ...n,
          style: {
            ...n.style,
            opacity: 0.12,
            transition: 'opacity 0.4s ease, filter 0.4s ease',
            filter: 'none',
            zIndex: 0,
          },
        };
      }
    });
  }, [nodes, edges, presentationMode, presentationStep, presentationSteps]);

  const displayEdges = useMemo(() => {
    // 拖拽期间跳过 presentation mode 处理，直接返回 edges
    if (isDraggingRef.current) return edges;
    if (!presentationMode || presentationSteps.length === 0) return edges;
    const currentId = presentationSteps[presentationStep];
    const prevId = presentationStep > 0 ? presentationSteps[presentationStep - 1] : null;

    return edges.map(e => {
      const isActive = e.source === currentId || (e.source === prevId && e.target === currentId);

      return {
        ...e,
        style: {
          ...(e.style || {}),
          opacity: isActive ? 1 : 0.08,
          transition: 'opacity 0.4s ease',
          strokeWidth: isActive ? 3 : 2,
        },
        animated: isActive,
      };
    });
  }, [edges, presentationMode, presentationStep, presentationSteps]);

  /* 搜索结果集合（Set 优化 includes 查询） */
  const searchResultSet = useMemo(() => new Set(searchResults), [searchResults]);

  /* 处理后的节点：过滤隐藏节点 + 搜索高亮 + 注入回调 */
  const processedNodes = useMemo(() => {
    // 拖拽期间跳过所有昂贵计算，直接返回 nodes
    if (isDraggingRef.current) {
      return displayNodes.filter((n) => !hiddenNodeIds.has(n.id));
    }
    return displayNodes
      .filter((n) => !hiddenNodeIds.has(n.id))
      .map((n) => {
        const isSearchHighlight = searchResultSet.has(n.id);
        const isSearchCurrent = searchResults.length > 0 && searchResults[searchCurrentIndex] === n.id;
        const isLocked = (n.data as CustomNodeData).locked;
        let className = '';
        if (isSearchCurrent) className = 'search-current';
        else if (isSearchHighlight) className = 'search-highlight';
        if (isLocked) className = `${className} node-locked`.trim();
        return {
          ...n,
          className: className || undefined,
          data: {
            ...n.data,
            _toggleCollapse: toggleCollapseRef.current,
            _hasOutEdges: hasOutEdgesRef.current,
            _enterGroupEditMode: enterGroupEditModeRef.current,
          },
        };
      });
  }, [displayNodes, hiddenNodeIds, searchResultSet, searchResults, searchCurrentIndex]);

  /* 处理后的边：过滤隐藏节点相关的边 */
  const processedEdges = useMemo(() => {
    // 拖拽期间跳过过滤，直接返回 edges
    if (isDraggingRef.current) {
      return displayEdges;
    }
    return displayEdges.filter((e) => !hiddenNodeIds.has(e.source) && !hiddenNodeIds.has(e.target));
  }, [displayEdges, hiddenNodeIds]);

  /* ReactFlow 画布背景样式 */
  const reactFlowStyle = useMemo(() => ({
    background: backgroundType === 'none' ? '#0c0a09' : backgroundColor,
  }), [backgroundType, backgroundColor]);

  const toolBtnStyle = (color: string, bgOpacity = '30') => ({
    background: `linear-gradient(135deg, ${color}${bgOpacity}, ${color}10)`,
    border: `1px solid ${color}60`,
    color,
  });
  const actionBtnStyle = { background: '#1c1917', border: '1px solid #334155', color: '#a8a29e' };

  /* ==================== 渲染 ==================== */

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <style>{`
        .react-flow svg { display: initial !important; max-width: none !important; }
        .react-flow__edges { display: block !important; overflow: visible !important; }
        .react-flow__handle { opacity: 0.7; transition: all 0.2s ease; }
        .react-flow__handle:hover { opacity: 1 !important; transform: scale(1.5) !important; box-shadow: 0 0 10px rgba(34, 211, 238, 0.8) !important; }
        .react-flow__handle.connecting { opacity: 1 !important; background: #22d3ee !important; }
        .react-flow__handle-valid { background: #22c55e !important; box-shadow: 0 0 10px rgba(34, 197, 94, 0.8) !important; }
        .react-flow__handle-invalid { background: #ef4444 !important; box-shadow: 0 0 10px rgba(239, 68, 68, 0.8) !important; }
        .react-flow__connection-line { stroke: #22d3ee !important; stroke-width: 2.5 !important; stroke-dasharray: 5 5 !important; }
        .react-flow__edge-path { stroke: #a8a29e; stroke-width: 2; transition: all 0.2s ease; }
        .react-flow__edge:hover .react-flow__edge-path { stroke: #22d3ee !important; stroke-width: 3 !important; filter: drop-shadow(0 0 4px rgba(34, 211, 238, 0.6)) !important; }
        .react-flow__edge.selected .react-flow__edge-path { stroke: #0891b2 !important; stroke-width: 3 !important; }
        .react-flow__node { cursor: grab; }
        .react-flow__node:active { cursor: grabbing; }
        .react-flow__node.dragging { cursor: grabbing !important; }
        /* 搜索高亮节点 */
        .react-flow__node.search-highlight { filter: drop-shadow(0 0 12px #22d3ee80) !important; }
        .react-flow__node.search-current { filter: drop-shadow(0 0 16px #22d3e0) drop-shadow(0 0 24px #22d3ee60) !important; }
        /* 锁定节点样式 */
        .react-flow__node.node-locked { cursor: not-allowed !important; }
        /* 长按进度环动画 */
        @keyframes longPressRing {
          0% { transform: scale(1); opacity: 0; }
          50% { opacity: 0.6; }
          100% { transform: scale(1.05); opacity: 0.8; }
        }
        /* 拖拽就绪脉冲动画 */
        @keyframes pulse {
          0%, 100% { opacity: 0.8; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(1.02); }
        }
        .react-flow__node.node-locked:active { cursor: not-allowed !important; }
        /* 对齐辅助线 */
        .alignment-line { position: absolute; pointer-events: none; z-index: 5; }
        .alignment-line-h { left: 0; right: 0; height: 1px; background: #22d3ee80; }
        .alignment-line-v { top: 0; bottom: 0; width: 1px; background: #22d3ee80; }
        /* 打印样式 */
        @media print {
          body * { visibility: hidden; }
          .react-flow, .react-flow * { visibility: visible; }
          .react-flow { position: absolute; left: 0; top: 0; width: 100% !important; height: 100% !important; }
          .flowchart-toolbar, .flowchart-shape-panel, .flowchart-search-bar,
          .flowchart-property-panel, .flowchart-zoom-indicator, .flowchart-context-menu,
          .flowchart-fullscreen-exit { display: none !important; }
        }
      `}</style>

      {/* ===== 顶部工具栏 ===== */}
      {!readOnly && !fullscreenMode && !presentationMode && (
        <div
          className="flowchart-toolbar"
          style={{
            padding: '6px 16px',
            background: 'linear-gradient(135deg, #0c0a09, #1c1917)',
            borderBottom: '1px solid #334155',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 6,
            flexShrink: 0,
          }}
        >
          <Space size={4} wrap>
            {/* 撤销/重做 */}
            <Tooltip title="撤销 (Ctrl+Z)"><Button size="small" icon={<UndoOutlined />} onClick={undo} disabled={!canUndo} style={actionBtnStyle} /></Tooltip>
            <Tooltip title="重做 (Ctrl+Y)"><Button size="small" icon={<RedoOutlined />} onClick={redo} disabled={!canRedo} style={actionBtnStyle} /></Tooltip>
            <Divider orientation="vertical" style={{ borderColor: '#334155', margin: '0 4px' }} />

            {/* 对齐下拉菜单 */}
            <Dropdown
              menu={{
                items: [
                  { key: 'left', label: '左对齐', icon: <AlignLeftOutlined />, disabled: selectedNodeIds.length < 2, onClick: () => alignNodes('left') },
                  { key: 'centerH', label: '水平居中', icon: <AlignCenterOutlined />, disabled: selectedNodeIds.length < 2, onClick: () => alignNodes('centerH') },
                  { key: 'right', label: '右对齐', icon: <AlignRightOutlined />, disabled: selectedNodeIds.length < 2, onClick: () => alignNodes('right') },
                  { key: 'top', label: '顶对齐', icon: <VerticalAlignTopOutlined />, disabled: selectedNodeIds.length < 2, onClick: () => alignNodes('top') },
                  { key: 'centerV', label: '垂直居中', icon: <VerticalAlignMiddleOutlined />, disabled: selectedNodeIds.length < 2, onClick: () => alignNodes('centerV') },
                  { key: 'bottom', label: '底对齐', icon: <VerticalAlignBottomOutlined />, disabled: selectedNodeIds.length < 2, onClick: () => alignNodes('bottom') },
                  { type: 'divider' },
                  { key: 'distH', label: '水平均匀分布', icon: <BorderTopOutlined />, disabled: selectedNodeIds.length < 3, onClick: () => distributeNodes('horizontal') },
                  { key: 'distV', label: '垂直均匀分布', icon: <BorderBottomOutlined />, disabled: selectedNodeIds.length < 3, onClick: () => distributeNodes('vertical') },
                  { type: 'divider' },
                  { key: 'snapGrid', label: '对齐到网格', icon: <AppstoreOutlined />, disabled: selectedNodeIds.length < 1, onClick: () => {
                    if (readOnly || selectedNodeIds.length < 1) return;
                    pushHistory();
                    setNodes((nds) => nds.map((n) => {
                      if (!selectedNodeIds.includes(n.id)) return n;
                      return { ...n, position: { x: Math.round(n.position.x / gridSize) * gridSize, y: Math.round(n.position.y / gridSize) * gridSize } };
                    }));
                    message.success('已对齐到网格');
                  }},
                ],
              }}
              trigger={['click']}
            >
              <Tooltip title="对齐/分布"><Button size="small" icon={<AlignLeftOutlined />} style={actionBtnStyle} /></Tooltip>
            </Dropdown>
            <Divider orientation="vertical" style={{ borderColor: '#334155', margin: '0 4px' }} />

            {/* 分组操作 */}
            <Tooltip title="组合节点"><Button size="small" icon={<GroupOutlined />} onClick={groupSelectedNodes} disabled={selectedNodeIds.length < 2} style={actionBtnStyle} /></Tooltip>
            <Divider orientation="vertical" style={{ borderColor: '#334155', margin: '0 4px' }} />

            {/* 缩放下拉菜单 */}
            <Dropdown
              menu={{
                items: [
                  { key: 'in', label: '放大', icon: <ZoomInOutlined />, onClick: handleZoomIn },
                  { key: 'out', label: '缩小', icon: <ZoomOutOutlined />, onClick: handleZoomOut },
                  { key: 'fit', label: '适应画布', icon: <ExpandOutlined />, onClick: handleFitView },
                  { key: 'reset', label: '重置缩放', icon: <CompressOutlined />, onClick: handleResetZoom },
                ],
              }}
              trigger={['click']}
            >
              <Tooltip title="缩放"><Button size="small" icon={<ZoomInOutlined />} style={actionBtnStyle} /></Tooltip>
            </Dropdown>
            <Divider orientation="vertical" style={{ borderColor: '#334155', margin: '0 4px' }} />

            {/* 全局颜色 + 动画控制 */}
            <Tooltip title="节点颜色">
              <ColorPicker
                value={globalNodeColor}
                onChange={(color) => {
                  const hex = color.toHexString();
                  setGlobalNodeColor(hex);
                  applyGlobalNodeColor(hex);
                }}
                size="small"
                showText={false}
                style={actionBtnStyle}
              />
            </Tooltip>
            <Tooltip title="连线颜色">
              <ColorPicker
                value={globalEdgeColor}
                onChange={(color) => {
                  const hex = color.toHexString();
                  setGlobalEdgeColor(hex);
                  applyGlobalEdgeColor(hex);
                }}
                size="small"
                showText={false}
                style={actionBtnStyle}
              />
            </Tooltip>
            <Tooltip title={globalAnimate ? '关闭流动动画' : '开启流动动画'}>
              <Button
                size="small"
                type={globalAnimate ? 'primary' : 'default'}
                icon={<PlayCircleOutlined />}
                onClick={toggleAllEdgesAnimated}
                style={actionBtnStyle}
              >
                流动
              </Button>
            </Tooltip>

            {/* 导出 */}
            <Dropdown
              menu={{
                items: [
                  { key: 'png', label: '导出 PNG', icon: <FileImageOutlined />, onClick: handleExportPng },
                  { key: 'svg', label: '导出 SVG', icon: <CameraOutlined />, onClick: handleExportSvg },
                  { key: 'pdf', label: '导出 PDF', icon: <FileTextOutlined />, onClick: handleExportPdf },
                ],
              }}
              trigger={['click']}
            >
              <Tooltip title="导出图片"><Button size="small" icon={<CameraOutlined />} style={actionBtnStyle} /></Tooltip>
            </Dropdown>
          </Space>
          <Space size={4}>
            {/* 模板 */}
            <Tooltip title="模板库"><Button size="small" icon={<AppstoreOutlined />} onClick={() => setTemplateModalVisible(true)} style={actionBtnStyle} /></Tooltip>
            {/* 搜索 */}
            <Tooltip title="搜索节点 (Ctrl+F)"><Button size="small" icon={<SearchOutlined />} onClick={() => { setSearchVisible(true); setTimeout(() => searchInputRef.current?.focus(), 100); }} style={actionBtnStyle} /></Tooltip>
            <Divider orientation="vertical" style={{ borderColor: '#334155', margin: '0 4px' }} />

            {/* 布局下拉菜单：TB布局、LR布局、连线类型 */}
            <Dropdown
              menu={{
                items: [
                  { key: 'tb', label: '纵向排列（从上到下）', icon: <ApartmentOutlined />, onClick: () => autoLayout('TB') },
                  { key: 'lr', label: '横向排列（从左到右）', icon: <ApartmentOutlined />, onClick: () => autoLayout('LR') },
                  { type: 'divider' },
                  { key: 'all-step', label: `全部折线（${edges.length}）`, onClick: () => setAllEdgesType('step') },
                  { key: 'all-straight', label: `全部直线（${edges.length}）`, onClick: () => setAllEdgesType('straight') },
                  { key: 'all-bezier', label: `全部贝塞尔曲线（${edges.length}）`, onClick: () => setAllEdgesType('default') },
                ],
              }}
              trigger={['click']}
            >
              <Tooltip title="布局/连线"><Button size="small" icon={<ApartmentOutlined />} style={actionBtnStyle} /></Tooltip>
            </Dropdown>
            {/* Mermaid 转换 */}
            <Tooltip title="Mermaid 转换"><Button size="small" icon={<CodeOutlined />} onClick={handleOpenMermaidModal} style={actionBtnStyle} /></Tooltip>
            {/* AI 生成 */}
            <Tooltip title="AI 生成流程图"><Button size="small" icon={<RobotOutlined />} onClick={() => setAiModalVisible(true)} style={actionBtnStyle} /></Tooltip>
            {/* 流程图校验 */}
            <Tooltip title="流程图校验"><Button size="small" icon={<SafetyCertificateOutlined />} onClick={validateFlowchart} style={actionBtnStyle} /></Tooltip>
            <Divider orientation="vertical" style={{ borderColor: '#334155', margin: '0 4px' }} />

            {/* 视图下拉菜单：背景类型、网格大小、背景颜色、打印、全屏、演示 */}
            <Dropdown
              menu={{
                items: [
                  { key: 'dots', label: '点阵背景', onClick: () => setBackgroundType('dots') },
                  { key: 'lines', label: '网格线背景', onClick: () => setBackgroundType('lines') },
                  { key: 'solid', label: '纯色背景', onClick: () => setBackgroundType('solid') },
                  { key: 'none', label: '无背景', onClick: () => setBackgroundType('none') },
                  { type: 'divider' },
                  { key: 'grid10', label: '网格 10px', onClick: () => setGridSize(10) },
                  { key: 'grid15', label: '网格 15px', onClick: () => setGridSize(15) },
                  { key: 'grid20', label: '网格 20px（默认）', onClick: () => setGridSize(20) },
                  { key: 'grid30', label: '网格 30px', onClick: () => setGridSize(30) },
                  { type: 'divider' },
                  { key: 'bgColor', label: '背景颜色', icon: <BgColorsOutlined />, onClick: () => { /* 触发颜色选择 */ } },
                  { type: 'divider' },
                  { key: 'print', label: '打印', icon: <PrinterOutlined />, onClick: handlePrint },
                  { key: 'fullscreen', label: '全屏查看', icon: <FullscreenOutlined />, onClick: toggleFullscreen },
                  { key: 'presentation', label: '演示模式', icon: <PlayCircleOutlined />, onClick: startPresentation },
                ],
              }}
              trigger={['click']}
            >
              <Tooltip title="视图"><Button size="small" icon={<EyeOutlined />} style={actionBtnStyle} /></Tooltip>
            </Dropdown>
            {/* 背景颜色选择（保留独立按钮） */}
            <Tooltip title="背景颜色">
              <ColorPicker
                value={backgroundColor}
                onChange={(_, hex) => setBackgroundColor(hex)}
                size="small"
              >
                <Button size="small" icon={<BgColorsOutlined />} style={actionBtnStyle} />
              </ColorPicker>
            </Tooltip>
            <Divider orientation="vertical" style={{ borderColor: '#334155', margin: '0 4px' }} />
            <Tooltip title="快捷键帮助 (?)"><Button size="small" icon={<KeyOutlined />} onClick={() => setShortcutHelpVisible(true)} style={actionBtnStyle} /></Tooltip>
            {/* 自动保存开关 + 状态指示 */}
            <Tooltip title={autoSaveEnabled ? '自动保存已开启（每60秒）' : '自动保存已关闭'}>
              <Button
                size="small"
                onClick={() => setAutoSaveEnabled(!autoSaveEnabled)}
                style={{
                  background: autoSaveEnabled ? '#22c55e15' : '#1c1917',
                  border: `1px solid ${autoSaveEnabled ? '#22c55e' : '#334155'}`,
                  color: autoSaveEnabled ? '#22c55e' : '#78716c',
                  fontSize: 11,
                  padding: '0 8px',
                  height: 24,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                {autoSaveEnabled ? '●' : '○'} 自动保存
                {autoSaveEnabled && saveStatus === 'saved' && lastSaveTime && (
                  <span style={{ opacity: 0.7, marginLeft: 4 }}>{lastSaveTime.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
                )}
                {autoSaveEnabled && saveStatus === 'unsaved' && <span style={{ color: '#f97316', marginLeft: 4 }}>未保存</span>}
                {autoSaveEnabled && saveStatus === 'saving' && <span style={{ color: '#a8a29e', marginLeft: 4 }}>保存中...</span>}
              </Button>
            </Tooltip>
            <Tooltip title="保存 (Ctrl+S)"><Button size="small" icon={<SaveOutlined />} onClick={handleSave} style={toolBtnStyle('#22c55e')} /></Tooltip>
            <Tooltip title="清空"><Button size="small" icon={<ClearOutlined />} onClick={handleClear} style={toolBtnStyle('#ef4444')} /></Tooltip>
          </Space>
        </div>
      )}

      {/* ===== 主内容区 ===== */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* ===== 左侧图形面板 ===== */}
        {!readOnly && !fullscreenMode && !presentationMode && (
          <div
            className="flowchart-shape-panel"
            style={{
              width: shapePanelCollapsed ? 40 : 200,
              background: 'linear-gradient(180deg, #0c0a09, #1c1917)',
              borderRight: '1px solid #334155',
              overflowY: 'auto',
              overflowX: 'hidden',
              transition: 'width 0.2s ease',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* 折叠按钮 */}
            <div
              style={{
                padding: '8px 4px',
                display: 'flex',
                justifyContent: shapePanelCollapsed ? 'center' : 'flex-end',
                borderBottom: '1px solid #334155',
              }}
            >
              <Button
                type="text"
                size="small"
                icon={shapePanelCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setShapePanelCollapsed(!shapePanelCollapsed)}
                style={{ color: '#a8a29e' }}
              />
            </div>

            {/* 图形列表 */}
            {!shapePanelCollapsed && (
              <div style={{ padding: '4px 8px', flex: 1 }}>
                {/* 搜索框 */}
                <Input
                  size="small"
                  placeholder="搜索图形..."
                  value={shapeSearchText}
                  onChange={(e) => setShapeSearchText(e.target.value)}
                  prefix={<SearchOutlined style={{ color: '#78716c', fontSize: 12 }} />}
                  allowClear
                  style={{
                    marginBottom: 8,
                    background: '#0c0a09',
                    border: '1px solid #334155',
                    color: '#e2e8f0',
                    fontSize: 12,
                    borderRadius: 6,
                  }}
                />
                {SHAPE_CATEGORIES.map((category) => {
                  const filteredItems = category.items.filter((item) =>
                    !shapeSearchText || item.label.toLowerCase().includes(shapeSearchText.toLowerCase())
                  );
                  if (filteredItems.length === 0) return null;
                  return (
                    <div key={category.title} style={{ marginBottom: 8 }}>
                      <Text style={{ color: '#78716c', fontSize: 11, fontWeight: 600, display: 'block', marginBottom: 4, paddingLeft: 4 }}>{category.title}</Text>
                      {filteredItems.map((item) => {
                        const color = DEFAULT_COLORS[item.type];
                        return (
                          <Button
                            key={item.type}
                            size="small"
                            onClick={() => addNode(item.type, item.extraData)}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('application/reactflow', item.type);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              justifyContent: 'flex-start',
                              marginBottom: 2,
                              background: `linear-gradient(135deg, ${color}15, ${color}08)`,
                              border: `1px solid ${color}30`,
                              color,
                              fontSize: 12,
                              height: 32,
                              borderRadius: 6,
                              cursor: 'grab',
                              gap: 6,
                            }}
                          >
                            {SHAPE_PREVIEW[item.type] && <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>{SHAPE_PREVIEW[item.type]}</span>}
                            {item.label}
                          </Button>
                        );
                      })}
                    </div>
                  );
                })}
                {/* 结束节点特殊处理 */}
                {(!shapeSearchText || '结束'.includes(shapeSearchText)) && (
                  <div style={{ marginBottom: 8 }}>
                    <Text style={{ color: '#78716c', fontSize: 11, fontWeight: 600, display: 'block', marginBottom: 4, paddingLeft: 4 }}>快捷</Text>
                    <Button
                      size="small"
                      onClick={() => addNode('startEnd', { label: '结束', color: '#ef4444' })}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/reactflow', 'startEnd');
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      style={{
                        width: '100%', textAlign: 'left', justifyContent: 'flex-start', marginBottom: 2,
                        background: 'linear-gradient(135deg, #ef444415, #ef444408)',
                        border: '1px solid #ef444430',
                        color: '#ef4444', fontSize: 12, height: 32, borderRadius: 6, gap: 6,
                      }}
                    >
                      {SHAPE_PREVIEW.startEnd && <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>{SHAPE_PREVIEW.startEnd}</span>}
                      结束
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* 折叠时只显示图标 */}
            {shapePanelCollapsed && (
              <div style={{ padding: '4px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                {SHAPE_CATEGORIES.flatMap((c) => c.items).map((item) => (
                  <Tooltip key={item.type} title={item.label} placement="right">
                    <Button
                      type="text"
                      size="small"
                      icon={NODE_TYPE_ICONS[item.type]}
                      onClick={() => addNode(item.type, item.extraData)}
                      style={{ color: DEFAULT_COLORS[item.type], width: 32, height: 32 }}
                    />
                  </Tooltip>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===== 画布区域 ===== */}
        <div style={{ flex: 1, position: 'relative', minWidth: 0 }} ref={flowWrapperRef}>
          {/* ===== 搜索栏 ===== */}
          {searchVisible && !readOnly && (
            <div
              className="flowchart-search-bar"
              style={{
                position: 'absolute',
                top: 12,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'linear-gradient(135deg, #1c1917ee, #0c0a09ee)',
                border: '1px solid #334155',
                borderRadius: 8,
                padding: '6px 12px',
                boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
              }}
            >
              <Input
                ref={searchInputRef}
                size="small"
                placeholder="搜索节点文本..."
                value={searchText}
                onChange={(e) => performSearch(e.target.value)}
                onPressEnter={() => navigateSearch('next')}
                style={{ width: 200, background: '#0c0a09', border: '1px solid #334155', color: '#e2e8f0' }}
                prefix={<SearchOutlined style={{ color: '#78716c' }} />}
              />
              {searchResults.length > 0 && (
                <Text style={{ color: '#a8a29e', fontSize: 12, whiteSpace: 'nowrap' }}>
                  {searchCurrentIndex + 1}/{searchResults.length}
                </Text>
              )}
              <Tooltip title="上一个">
                <Button size="small" icon={<UpOutlined />} onClick={() => navigateSearch('prev')} disabled={searchResults.length === 0} style={actionBtnStyle} />
              </Tooltip>
              <Tooltip title="下一个">
                <Button size="small" icon={<DownOutlined />} onClick={() => navigateSearch('next')} disabled={searchResults.length === 0} style={actionBtnStyle} />
              </Tooltip>
              <Tooltip title="关闭 (Esc)">
                <Button size="small" type="text" onClick={() => { setSearchVisible(false); setSearchText(''); setSearchResults([]); setSearchCurrentIndex(-1); }} style={{ color: '#78716c' }}>X</Button>
              </Tooltip>
            </div>
          )}

          <ReactFlow
            nodes={processedNodes}
            edges={processedEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onReconnect={onReconnect}
            isValidConnection={isValidConnection}
            onNodeClick={onNodeClick}
            onEdgeClick={onEdgeClick}
            onPaneClick={onPaneClick}
            onNodesDelete={onNodesDelete}
            onEdgesDelete={onEdgesDelete}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={onNodeDragStop}
            onNodeContextMenu={onNodeContextMenu}
            onEdgeContextMenu={onEdgeContextMenu}
            onPaneContextMenu={onPaneContextMenu}
            onDrop={onDrop}
            onDragOver={onDragOver}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            deleteKeyCode={readOnly ? null : 'Delete'}
            style={reactFlowStyle}
            defaultEdgeOptions={defaultEdgeOptions}
            proOptions={{ hideAttribution: true }}
            connectionLineStyle={{ stroke: '#22d3ee', strokeWidth: 2 }}
            connectionLineType={ConnectionLineType.SmoothStep}
            snapToGrid
            snapGrid={[gridSize, gridSize]}
            onlyRenderVisibleElements
            nodeDragThreshold={3}
            minZoom={0.1}
            maxZoom={2}
            nodesDraggable={!readOnly && !fullscreenMode && !presentationMode}
            nodesConnectable={!readOnly && !fullscreenMode && !presentationMode}
            elementsSelectable={!readOnly && !presentationMode}
            selectionOnDrag={!readOnly && !fullscreenMode && !presentationMode}
            multiSelectionKeyCode="Shift"
            panOnDrag={spaceHeldRef.current ? true : [1]}
            panOnScroll
          >
            <Controls
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                bottom: 'auto',
                left: 'auto',
                background: '#1c1917',
                border: '1px solid #334155',
                borderRadius: 8,
                boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                zIndex: 5,
                display: fullscreenMode || presentationMode ? 'none' : undefined,
              }}
            />
            <MiniMap
              nodeColor={miniMapNodeColor}
              style={{
                position: 'absolute',
                top: 12,
                left: 12,
                bottom: 'auto',
                right: 'auto',
                background: '#1c1917',
                border: '1px solid #334155',
                borderRadius: 8,
                boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                zIndex: 5,
                display: fullscreenMode || presentationMode ? 'none' : undefined,
              }}
              maskColor="rgba(12, 10, 9, 0.8)"
              zoomable
              pannable
            />
            {backgroundType !== 'none' && backgroundType !== 'solid' && (
              <Background
                variant={backgroundType === 'lines' ? BackgroundVariant.Lines : BackgroundVariant.Dots}
                gap={gridSize}
                size={1}
                color={backgroundColor}
              />
            )}

            {/* 对齐辅助线 - 轻量 overlay，从 ref 读取，不触发主组件重渲染 */}
            <AlignmentLinesOverlay alignmentLinesRef={alignmentLinesRef} />
          </ReactFlow>

          {/* ===== 组编辑模式提示 ===== */}
          {groupEditMode && (
            <div
              style={{
                position: 'absolute',
                top: 16,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 10,
                background: '#6366f1',
                color: '#fff',
                padding: '6px 16px',
                borderRadius: 20,
                fontSize: 13,
                fontWeight: 600,
                boxShadow: '0 2px 8px rgba(99, 102, 241, 0.4)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <GroupOutlined />
              <span>组编辑模式</span>
              <Button
                size="small"
                type="text"
                onClick={exitGroupEditMode}
                style={{ color: '#fff', fontSize: 12, padding: '0 8px' }}
              >
                退出
              </Button>
            </div>
          )}

          {/* ===== 缩放百分比显示 ===== */}
          <div
            className="flowchart-zoom-indicator"
            style={{
              position: 'absolute',
              right: 16,
              bottom: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              zIndex: 5,
            }}
          >
            {!fullscreenMode && (
              <Button
                size="small"
                onClick={handleResetZoom}
                style={{
                  background: '#1c1917ee',
                  border: '1px solid #334155',
                  color: zoomLevel === 100 ? '#22d3ee' : '#a8a29e',
                  fontSize: 12,
                  fontWeight: 600,
                  borderRadius: 6,
                  minWidth: 56,
                }}
              >
                {zoomLevel}%
              </Button>
            )}
          </div>

          {/* ===== 全屏模式退出按钮 ===== */}
          {fullscreenMode && (
            <div
              className="flowchart-fullscreen-exit"
              style={{
                position: 'absolute',
                top: 16,
                right: 16,
                zIndex: 10,
              }}
            >
              <Tooltip title="退出全屏 (Esc)">
                <Button
                  icon={<FullscreenExitOutlined />}
                  onClick={toggleFullscreen}
                  style={{
                    background: '#1c1917ee',
                    border: '1px solid #334155',
                    color: '#e2e8f0',
                    borderRadius: 8,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                  }}
                >
                  退出全屏
                </Button>
              </Tooltip>
            </div>
          )}

          {/* ===== 演示模式底部控制栏 ===== */}
          {presentationMode && (
            <div
              style={{
                position: 'absolute',
                bottom: 24,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 20,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 24px',
                background: 'rgba(12, 10, 9, 0.92)',
                backdropFilter: 'blur(12px)',
                border: '1px solid #334155',
                borderRadius: 16,
                boxShadow: '0 4px 24px rgba(0,0,0,0.5), 0 0 0 1px rgba(34, 211, 238, 0.1)',
              }}
            >
              {/* 步骤进度 */}
              <Text style={{ color: '#a8a29e', fontSize: 12, whiteSpace: 'nowrap', minWidth: 60, textAlign: 'center' }}>
                {presentationStep + 1} / {presentationSteps.length}
              </Text>

              {/* 进度条 */}
              <div style={{ width: 120, height: 4, background: '#334155', borderRadius: 2, overflow: 'hidden', flexShrink: 0 }}>
                <div style={{
                  width: `${((presentationStep + 1) / presentationSteps.length) * 100}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #0891b2, #22d3ee)',
                  borderRadius: 2,
                  transition: 'width 0.3s ease',
                }} />
              </div>

              <div style={{ width: 1, height: 24, background: '#334155', flexShrink: 0 }} />

              {/* 上一步 */}
              <Tooltip title="上一步 (←)">
                <Button
                  size="small"
                  type="text"
                  icon={<StepBackwardOutlined />}
                  onClick={prevPresentationStep}
                  disabled={presentationStep === 0}
                  style={{ color: presentationStep === 0 ? '#57534e' : '#e2e8f0', fontSize: 16 }}
                />
              </Tooltip>

              {/* 播放/暂停 */}
              <Tooltip title={presentationAutoPlay ? '暂停' : '自动播放'}>
                <Button
                  size="small"
                  type="text"
                  icon={presentationAutoPlay ? <PauseOutlined /> : <PlayCircleOutlined />}
                  onClick={() => setPresentationAutoPlay(prev => !prev)}
                  style={{ color: '#22d3ee', fontSize: 18 }}
                />
              </Tooltip>

              {/* 下一步 */}
              <Tooltip title="下一步 (→)">
                <Button
                  size="small"
                  type="text"
                  icon={<StepForwardOutlined />}
                  onClick={nextPresentationStep}
                  disabled={presentationStep >= presentationSteps.length - 1}
                  style={{ color: presentationStep >= presentationSteps.length - 1 ? '#57534e' : '#e2e8f0', fontSize: 16 }}
                />
              </Tooltip>

              <div style={{ width: 1, height: 24, background: '#334155', flexShrink: 0 }} />

              {/* 播放速度 */}
              <Select
                size="small"
                value={presentationSpeed}
                onChange={(v: 1 | 2 | 3 | 4 | 5) => setPresentationSpeed(v)}
                options={[
                  { value: 1, label: '0.5x' },
                  { value: 2, label: '0.75x' },
                  { value: 3, label: '1x' },
                  { value: 4, label: '1.5x' },
                  { value: 5, label: '2x' },
                ]}
                style={{ width: 72 }}
                popupMatchSelectWidth={false}
              />

              <div style={{ width: 1, height: 24, background: '#334155', flexShrink: 0 }} />

              {/* 当前节点名称 */}
              <Text style={{ color: '#22d3ee', fontSize: 12, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {(() => {
                  const currentNode = nodes.find(n => n.id === presentationSteps[presentationStep]);
                  return currentNode ? (currentNode.data as CustomNodeData).label || '未命名' : '';
                })()}
              </Text>

              <div style={{ width: 1, height: 24, background: '#334155', flexShrink: 0 }} />

              {/* 退出 */}
              <Tooltip title="退出演示 (Esc)">
                <Button
                  size="small"
                  type="text"
                  icon={<CloseOutlined />}
                  onClick={stopPresentation}
                  style={{ color: '#f87171', fontSize: 14 }}
                />
              </Tooltip>
            </div>
          )}

          {/* ===== 右键菜单 ===== */}
          {contextMenu && currentContextMenuItems.length > 0 && (
            <Dropdown
              menu={{ items: currentContextMenuItems }}
              open={!!contextMenu}
              onOpenChange={(open) => { if (!open) setContextMenu(null); }}
              trigger={['contextMenu']}
            >
              <div
                style={{
                  position: 'fixed',
                  left: contextMenu.x,
                  top: contextMenu.y,
                  width: 1,
                  height: 1,
                  zIndex: 9999,
                }}
              />
            </Dropdown>
          )}
        </div>

        {/* ===== 右侧属性面板（固定） ===== */}
        {drawerOpen && (selectedNode || selectedEdge) && (
          <div
            className="flowchart-property-panel"
            style={{
              width: 300,
              background: 'linear-gradient(180deg, #0c0a09, #1c1917)',
              borderLeft: '1px solid #334155',
              overflowY: 'auto',
              overflowX: 'hidden',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* 面板标题 */}
            <div style={{
              padding: '12px 16px',
              borderBottom: '1px solid #334155',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <Text style={{ color: '#e2e8f0', fontSize: 14, fontWeight: 600 }}>
                {selectedNode ? '节点属性' : selectedEdge ? '连线属性' : '属性'}
              </Text>
              <Button
                type="text"
                size="small"
                onClick={() => { setDrawerOpen(false); setSelectedNode(null); setSelectedEdge(null); }}
                style={{ color: '#78716c', fontSize: 16, width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                X
              </Button>
            </div>
            {/* 面板内容 */}
            <div style={{ padding: 16, flex: 1 }}>
        {selectedNode && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>节点类型</Text>
              <Tag color={DEFAULT_COLORS[selectedNode.type || 'process']}>{NODE_TYPE_LABELS[(selectedNode.data as CustomNodeData).nodeType] || '未知'}</Tag>
            </div>
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>标签文本</Text>
              <Input.TextArea
                value={(selectedNode.data as CustomNodeData).label}
                onChange={(e) => updateNodeLabel(e.target.value)}
                autoSize={{ minRows: 1, maxRows: 6 }}
                disabled={(selectedNode.data as CustomNodeData).locked}
                style={{ background: '#1c1917', border: '1px solid #334155', color: '#e2e8f0' }}
              />
            </div>
            {/* 节点描述/备注 */}
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>描述/备注</Text>
              <Input.TextArea
                value={(selectedNode.data as CustomNodeData).description || ''}
                onChange={(e) => updateNodeDescription(e.target.value)}
                placeholder="添加节点描述或备注信息..."
                autoSize={{ minRows: 2, maxRows: 6 }}
                disabled={(selectedNode.data as CustomNodeData).locked}
                style={{ background: '#1c1917', border: '1px solid #334155', color: '#e2e8f0' }}
              />
            </div>
            {/* 锁定/解锁 */}
            <div>
              <Button
                icon={(selectedNode.data as CustomNodeData).locked ? <LockOutlined /> : <UnlockOutlined />}
                onClick={() => toggleNodeLock(selectedNode.id)}
                style={{
                  width: '100%',
                  background: (selectedNode.data as CustomNodeData).locked ? '#f9731615' : '#1c1917',
                  border: `1px solid ${(selectedNode.data as CustomNodeData).locked ? '#f97316' : '#334155'}`,
                  color: (selectedNode.data as CustomNodeData).locked ? '#f97316' : '#a8a29e',
                  fontSize: 13,
                }}
              >
                {(selectedNode.data as CustomNodeData).locked ? '解锁节点' : '锁定节点'}
              </Button>
              <Text style={{ color: '#78716c', fontSize: 11, display: 'block', marginTop: 4 }}>
                {(selectedNode.data as CustomNodeData).locked ? '锁定后节点不可拖动、删除、编辑' : '锁定节点以防止误操作'}
              </Text>
            </div>
            {selectedNode.type !== 'annotation' && selectedNode.type !== 'swimlane' && selectedNode.type !== 'connector' && (
              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>宽度 (px)</Text>
                  <Input
                    type="number"
                    min={40}
                    max={600}
                    value={(selectedNode.data as CustomNodeData).width || ''}
                    onChange={(e) => { const v = parseInt(e.target.value, 10); if (!isNaN(v)) updateNodeSize('width', v); }}
                    style={{ background: '#1c1917', border: '1px solid #334155', color: '#e2e8f0' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>高度 (px)</Text>
                  <Input
                    type="number"
                    min={40}
                    max={600}
                    value={(selectedNode.data as CustomNodeData).height || ''}
                    onChange={(e) => { const v = parseInt(e.target.value, 10); if (!isNaN(v)) updateNodeSize('height', v); }}
                    style={{ background: '#1c1917', border: '1px solid #334155', color: '#e2e8f0' }}
                  />
                </div>
              </div>
            )}
            {selectedNode.type === 'swimlane' && (
              <>
                <div>
                  <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>泳道标题</Text>
                  <Input value={(selectedNode.data as CustomNodeData).swimlaneLabel || ''} onChange={(e) => updateSwimlaneLabel(e.target.value)} placeholder="如：产品部" style={{ background: '#1c1917', border: '1px solid #334155', color: '#e2e8f0' }} />
                </div>
                <div>
                  <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>泳道方向</Text>
                  <Space size={8}>
                    {([
                      { value: 'horizontal' as const, label: '水平' },
                      { value: 'vertical' as const, label: '垂直' },
                    ]).map((opt) => (
                      <Button
                        key={opt.value}
                        size="small"
                        onClick={() => updateSwimlaneDirection(opt.value)}
                        style={{
                          background: ((selectedNode.data as CustomNodeData).swimlaneDirection || 'horizontal') === opt.value ? `${DEFAULT_COLORS.swimlane}20` : '#1c1917',
                          border: `1px solid ${((selectedNode.data as CustomNodeData).swimlaneDirection || 'horizontal') === opt.value ? DEFAULT_COLORS.swimlane : '#334155'}`,
                          color: ((selectedNode.data as CustomNodeData).swimlaneDirection || 'horizontal') === opt.value ? '#e2e8f0' : '#a8a29e',
                          fontSize: 12,
                        }}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </Space>
                </div>
                <div>
                  <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>泳道颜色</Text>
                  <Space wrap>
                    {SWIMLANE_COLORS.map((c) => (
                      <div key={c} onClick={() => updateNodeColor(c)} style={{ width: 24, height: 24, borderRadius: 4, background: c, cursor: 'pointer', border: (selectedNode.data as CustomNodeData).color === c ? '2px solid #fff' : '2px solid transparent' }} />
                    ))}
                  </Space>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ color: '#a8a29e', fontSize: 12 }}>泳道列表</Text>
                    <Button size="small" icon={<PlusOutlined />} onClick={addSwimlaneLane} style={{ background: '#0891b215', border: '1px solid #0891b2', color: '#0891b2', fontSize: 11 }}>
                      添加泳道
                    </Button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {((selectedNode.data as CustomNodeData).lanes || []).map((lane: SwimlaneLane, idx: number) => (
                      <div key={lane.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', background: '#0c0a09', borderRadius: 6, border: '1px solid #334155' }}>
                        <div style={{ width: 14, height: 14, borderRadius: 3, background: lane.color, flexShrink: 0 }} />
                        <Input
                          value={lane.label}
                          onChange={(e) => updateSwimlaneLane(lane.id, 'label', e.target.value)}
                          size="small"
                          style={{ flex: 1, background: '#1c1917', border: '1px solid #334155', color: '#e2e8f0', fontSize: 12 }}
                        />
                        <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                          {SWIMLANE_COLORS.map((c) => (
                            <div
                              key={c}
                              onClick={() => updateSwimlaneLane(lane.id, 'color', c)}
                              style={{ width: 14, height: 14, borderRadius: 2, background: c, cursor: 'pointer', border: lane.color === c ? '2px solid #fff' : '1px solid #44403c' }}
                            />
                          ))}
                        </div>
                        <Button
                          size="small"
                          type="text"
                          icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                          onClick={() => removeSwimlaneLane(lane.id)}
                          disabled={((selectedNode.data as CustomNodeData).lanes || []).length <= 1}
                          style={{ color: '#ef4444', flexShrink: 0 }}
                        />
                      </div>
                    ))}
                  </div>
                  {((selectedNode.data as CustomNodeData).lanes || []).length === 0 && (
                    <Text style={{ color: '#78716c', fontSize: 11, display: 'block', textAlign: 'center', padding: 8 }}>点击&quot;添加泳道&quot;创建子泳道</Text>
                  )}
                </div>
              </>
            )}
            {selectedNode.type !== 'annotation' && selectedNode.type !== 'swimlane' && (
              <div>
                <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>颜色</Text>
                <ColorPicker value={(selectedNode.data as CustomNodeData).color || DEFAULT_COLORS[selectedNode.type || 'process']} onChange={(_, hex) => updateNodeColor(hex)} />
              </div>
            )}
            {/* 替换形状 */}
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 8 }}>替换形状</Text>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {Object.entries(NODE_TYPE_LABELS)
                  .filter(([key]) => key !== 'swimlane' && key !== 'annotation')
                  .map(([key, label]) => (
                    <Button
                      key={key}
                      size="small"
                      icon={NODE_TYPE_ICONS[key]}
                      onClick={() => replaceNodeShape(selectedNode.id, key)}
                      style={{
                        background: (selectedNode.data as CustomNodeData).nodeType === key ? `${DEFAULT_COLORS[key]}20` : '#1c1917',
                        border: `1px solid ${(selectedNode.data as CustomNodeData).nodeType === key ? DEFAULT_COLORS[key] : '#334155'}`,
                        color: (selectedNode.data as CustomNodeData).nodeType === key ? DEFAULT_COLORS[key] : '#a8a29e',
                        fontSize: 11,
                        borderRadius: 4,
                      }}
                    >
                      {label}
                    </Button>
                  ))}
              </div>
            </div>
            <Divider style={{ borderColor: '#334155', margin: '4px 0' }} />
            <Button danger icon={<DeleteOutlined />} disabled={(selectedNode.data as CustomNodeData).locked} onClick={() => {
              if ((selectedNode.data as CustomNodeData).locked) return;
              pushHistory();
              setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
              setEdges((eds) => eds.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id));
              setSelectedNode(null);
              setDrawerOpen(false);
            }} block>删除节点</Button>
          </div>
        )}
        {selectedEdge && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 4 }}>连线标签</Text>
              <Input value={(selectedEdge.label as string) || ''} onChange={(e) => updateEdgeLabel(e.target.value)} placeholder="如：是/否" style={{ background: '#1c1917', border: '1px solid #334155', color: '#e2e8f0' }} />
            </div>
            <Divider style={{ borderColor: '#334155', margin: '4px 0' }} />
            {/* 连线类型切换 */}
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 8 }}>连线类型</Text>
              <Space wrap size={4}>
                {[
                  { value: 'default', label: '贝塞尔曲线' },
                  { value: 'straight', label: '直线' },
                  { value: 'step', label: '折线' },
                ].map((item) => (
                  <Button
                    key={item.value}
                    size="small"
                    onClick={() => updateEdgePathType(item.value)}
                    style={{
                      background: selectedEdge.type === item.value ? '#0891b220' : '#1c1917',
                      border: `1px solid ${selectedEdge.type === item.value ? '#0891b2' : '#334155'}`,
                      color: '#e2e8f0',
                      fontSize: 12,
                    }}
                  >
                    {item.label}
                  </Button>
                ))}
              </Space>
            </div>
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 8 }}>连线颜色</Text>
              <ColorPicker
                value={(selectedEdge.style as React.CSSProperties)?.stroke || '#a8a29e'}
                onChange={(_, hex) => updateEdgeColor(hex)}
                presets={[{ label: '预设颜色', colors: ['#a8a29e', '#0891b2', '#22c55e', '#f97316', '#ef4444', '#9333ea', '#06b6d4', '#d97706'] }]}
              />
            </div>
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 8 }}>箭头类型</Text>
              <Space wrap size={4}>
                {(() => {
                  const me = selectedEdge.markerEnd as { type?: string } | undefined;
                  const currentArrow = !me ? 'none'
                    : me.type === MarkerType.ArrowClosed ? 'closed'
                    : me.type === MarkerType.Arrow ? 'open'
                    : 'closed';
                  return [
                    { value: 'closed', label: '实心' },
                    { value: 'open', label: '空心' },
                    { value: 'circle', label: '圆点' },
                    { value: 'none', label: '无' },
                  ].map((item) => (
                    <Button
                      key={item.value}
                      size="small"
                      onClick={() => updateEdgeArrowType(item.value)}
                      style={{
                        background: currentArrow === item.value ? '#0891b220' : '#1c1917',
                        border: `1px solid ${currentArrow === item.value ? '#0891b2' : '#334155'}`,
                        color: '#e2e8f0',
                        fontSize: 12,
                      }}
                    >
                      {item.label}
                    </Button>
                  ));
                })()}
              </Space>
            </div>
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 8 }}>线条样式</Text>
              <Space wrap size={4}>
                {[
                  { value: 'solid', label: '实线' },
                  { value: 'dashed', label: '虚线' },
                  { value: 'dotted', label: '点线' },
                ].map((item) => {
                  const dashArr = (selectedEdge.style as React.CSSProperties)?.strokeDasharray;
                  const currentVal = !dashArr ? 'solid' : dashArr === '3 3' ? 'dotted' : 'dashed';
                  return (
                    <Button
                      key={item.value}
                      size="small"
                      onClick={() => updateEdgeLineType(item.value)}
                      style={{
                        background: currentVal === item.value ? '#0891b220' : '#1c1917',
                        border: `1px solid ${currentVal === item.value ? '#0891b2' : '#334155'}`,
                        color: '#e2e8f0',
                        fontSize: 12,
                      }}
                    >
                      {item.label}
                    </Button>
                  );
                })}
              </Space>
            </div>
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 8 }}>动画</Text>
              <Button
                size="small"
                onClick={toggleEdgeAnimated}
                style={{
                  background: selectedEdge.animated ? '#0891b220' : '#1c1917',
                  border: `1px solid ${selectedEdge.animated ? '#0891b2' : '#334155'}`,
                  color: '#e2e8f0',
                  fontSize: 12,
                }}
              >
                {selectedEdge.animated ? '关闭动画' : '开启流动动画'}
              </Button>
            </div>
            <Divider style={{ borderColor: '#334155', margin: '4px 0' }} />
            <div>
              <Text style={{ color: '#a8a29e', fontSize: 12, display: 'block', marginBottom: 8 }}>在此连线中间插入节点</Text>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {[
                  { type: 'process', label: '处理', icon: <PlusOutlined />, color: '#0891b2' },
                  { type: 'decision', label: '判断', icon: <QuestionCircleOutlined />, color: '#f97316' },
                  { type: 'data', label: '输入/输出', icon: <DatabaseOutlined />, color: '#9333ea' },
                  { type: 'document', label: '文档', icon: <FileTextOutlined />, color: '#06b6d4' },
                  { type: 'subProcess', label: '预定义处理', icon: <BranchesOutlined />, color: '#6366f1' },
                  { type: 'preparation', label: '准备', icon: <ThunderboltOutlined />, color: '#14b8a6' },
                  { type: 'manualInput', label: '手动输入', icon: <EditOutlined />, color: '#f43f5e' },
                  { type: 'delay', label: '延迟', icon: <ClockCircleOutlined />, color: '#a855f7' },
                  { type: 'storedData', label: '存储数据', icon: <HddOutlined />, color: '#0ea5e9' },
                  { type: 'timerEvent', label: '定时器事件', icon: <ClockCircleOutlined />, color: '#f59e0b' },
                  { type: 'errorEvent', label: '错误事件', icon: <ThunderboltOutlined />, color: '#ef4444' },
                  { type: 'messageEvent', label: '消息事件', icon: <MailOutlined />, color: '#3b82f6' },
                  { type: 'parallelGateway', label: '并行网关', icon: <PlusOutlined />, color: '#8b5cf6' },
                ].map((item) => (
                  <Button
                    key={item.type}
                    size="small"
                    icon={item.icon}
                    onClick={() => insertNodeOnEdge(item.type)}
                    style={{
                      background: `linear-gradient(135deg, ${item.color}20, ${item.color}08)`,
                      border: `1px solid ${item.color}40`,
                      color: item.color,
                      textAlign: 'left',
                      justifyContent: 'flex-start',
                      height: 36,
                      fontSize: 13,
                      borderRadius: 6,
                    }}
                    block
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>
            <Divider style={{ borderColor: '#334155', margin: '4px 0' }} />
            <Button danger icon={<DeleteOutlined />} onClick={() => {
              pushHistory();
              setEdges((eds) => eds.filter((e) => e.id !== selectedEdge.id));
              setSelectedEdge(null);
              setDrawerOpen(false);
            }} block>删除连线</Button>
          </div>
        )}
            </div>
          </div>
        )}
      </div>

      {/* ===== AI 生成流程图弹窗 ===== */}
      {aiModalVisible && <Modal
        title="AI 生成流程图"
        open={aiModalVisible}
        onCancel={() => { setAiModalVisible(false); setAiDescription(''); }}
        onOk={handleAiGenerate}
        okText="生成流程图"
        okButtonProps={{ loading: aiGenerating }}
        styles={MODAL_STYLES}
        width={560}
      >
        <div style={{ marginBottom: 16 }}>
          <Text style={MODAL_LABEL_STYLE}>
            输入流程描述，使用 → 分隔步骤。支持条件判断（含&quot;是否&quot;/&quot;?&quot;的步骤自动识别为判断节点）。
          </Text>
        </div>
        <Input.TextArea
          value={aiDescription}
          onChange={(e) => setAiDescription(e.target.value)}
          placeholder="例如：用户注册流程：填写表单 → 验证邮箱 → 是否验证成功？ → 创建账户 → 发送欢迎邮件"
          rows={6}
          style={MODAL_INPUT_STYLE}
        />
      </Modal>}

      {/* ===== Mermaid 转换弹窗 ===== */}
      {mermaidModalVisible && <Modal
        title="Mermaid 文本转换"
        open={mermaidModalVisible}
        onCancel={() => setMermaidModalVisible(false)}
        footer={null}
        styles={MODAL_STYLES}
        width={680}
      >
        <div style={{ marginBottom: 16 }}>
          <Text style={MODAL_LABEL_STYLE}>
            支持 Mermaid flowchart 语法：A[矩形] → 处理节点，A&#123;菱形&#125; → 判断节点，A((圆形)) → 终止符节点，A --&gt; B / A --&gt;|标签| B → 连线
          </Text>
        </div>
        <Input.TextArea
          value={mermaidText}
          onChange={(e) => setMermaidText(e.target.value)}
          rows={14}
          placeholder={`flowchart TD\n    A[开始] --> B{判断}\n    B -->|是| C[处理]\n    B -->|否| D((结束))`}
          style={{
            ...MODAL_INPUT_STYLE,
            fontFamily: 'monospace',
            fontSize: 13,
            resize: 'vertical',
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <Button
            onClick={() => {
              const text = exportToMermaid();
              setMermaidText(text);
            }}
            style={{ background: '#1c1917', border: '1px solid #334155', color: '#a8a29e' }}
          >
            导出当前画布
          </Button>
          <Button
            type="primary"
            onClick={handleImportMermaid}
            style={{ background: '#0891b2', borderColor: '#0891b2' }}
          >
            导入到画布
          </Button>
        </div>
      </Modal>}

      {/* ===== 流程图校验结果弹窗 ===== */}
      {validateResultVisible && <Modal
        title="流程图校验结果"
        open={validateResultVisible}
        onCancel={() => setValidateResultVisible(false)}
        footer={null}
        styles={MODAL_STYLES}
        width={560}
      >
        {validateResults.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <CheckCircleOutlined style={{ fontSize: 56, color: '#22c55e', marginBottom: 16 }} />
            <div style={{ color: '#e2e8f0', fontSize: 18, fontWeight: 600, marginBottom: 8 }}>校验通过</div>
            <div style={{ color: '#78716c', fontSize: 13 }}>未发现任何问题</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {validateResults.map((result, _idx) => (
              <div
                key={_idx}
                onClick={() => {
                  if (result.nodeId) {
                    reactFlow.fitView({ nodes: [{ id: result.nodeId }], padding: 0.3, duration: 300 });
                    setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === result.nodeId })));
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 16px',
                  background: result.type === 'error' ? '#f9731610' : '#eab30810',
                  border: `1px solid ${result.type === 'error' ? '#f9731640' : '#eab30840'}`,
                  borderRadius: 8,
                  cursor: result.nodeId ? 'pointer' : 'default',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => {
                  if (result.nodeId) {
                    (e.currentTarget as HTMLDivElement).style.borderColor = result.type === 'error' ? '#f97316' : '#eab308';
                  }
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLDivElement).style.borderColor = result.type === 'error' ? '#f9731640' : '#eab30840';
                }}
              >
                {result.type === 'error' ? (
                  <span style={{ color: '#f97316', fontSize: 20, flexShrink: 0 }}>&#x26A0;</span>
                ) : (
                  <span style={{ color: '#eab308', fontSize: 20, flexShrink: 0 }}>&#x26A0;</span>
                )}
                <Text style={{ color: '#e2e8f0', fontSize: 13, flex: 1 }}>{result.message}</Text>
                {result.nodeId && (
                  <Text style={{ color: '#0891b2', fontSize: 11, flexShrink: 0 }}>点击定位</Text>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>}

      {/* ===== 快捷键帮助弹窗 ===== */}
      {shortcutHelpVisible && <Modal
        title="快捷键帮助"
        open={shortcutHelpVisible}
        onCancel={() => setShortcutHelpVisible(false)}
        footer={null}
        styles={MODAL_STYLES}
        width={480}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {[
            ['Ctrl+S', '保存'],
            ['Ctrl+Z', '撤销'],
            ['Ctrl+Y / Ctrl+Shift+Z', '重做'],
            ['Ctrl+C', '复制'],
            ['Ctrl+V', '粘贴'],
            ['Ctrl+X', '剪切'],
            ['Ctrl+D', '快速复制'],
            ['Ctrl+A', '全选'],
            ['Ctrl+F', '搜索节点'],
            ['Ctrl+Shift+L', '自动布局（纵向）'],
            ['Ctrl+Shift+M', 'Mermaid 转换'],
            ['Ctrl+Shift+G', 'AI 生成流程图'],
            ['Ctrl+Shift+V', '流程图校验'],
            ['Delete', '删除选中'],
            ['双击节点', '编辑文本'],
            ['F2', '编辑选中节点文本'],
            ['右键', '上下文菜单'],
            ['Shift+点击', '多选节点'],
            ['Shift+拖拽节点', '快速复制节点'],
            ['空格（按住）', '拖拽画布'],
            ['Esc', '退出全屏/关闭搜索/退出演示'],
            ['?', '快捷键帮助'],
            ['←/→', '演示模式：上一步/下一步'],
          ].map(([key, desc]) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0' }}>
              <Tag style={{ background: '#1c1917', border: '1px solid #334155', color: '#22d3ee', fontFamily: 'monospace', margin: 0, fontSize: 12 }}>{key}</Tag>
              <Text style={{ color: '#a8a29e', fontSize: 12 }}>{desc}</Text>
            </div>
          ))}
        </div>
      </Modal>}

      {/* ===== 模板选择弹窗 ===== */}
      {templateModalVisible && <Modal
        title="流程图模板库"
        open={templateModalVisible}
        onCancel={() => { setTemplateModalVisible(false); setSelectedTemplateKey(null); }}
        rootClassName="template-modal"
        footer={selectedTemplateKey ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: '#f97316', fontSize: 13 }}>
              <ExclamationCircleOutlined style={{ marginRight: 6 }} />
              将替换当前画布内容
            </Text>
            <Space>
              <Button onClick={() => setSelectedTemplateKey(null)}>取消</Button>
              <Button
                type="primary"
                danger
                onClick={() => {
                  if (selectedTemplateKey) {
                    applyTemplate(selectedTemplateKey);
                    setSelectedTemplateKey(null);
                  }
                }}
              >
                确认应用
              </Button>
            </Space>
          </div>
        ) : null}
        styles={{
          ...MODAL_STYLES,
          body: { ...MODAL_STYLES.body, maxHeight: '65vh', overflowY: 'auto' },
        }}
        width={640}
      >
        <style>{`
          .template-modal .ant-modal-container {
            background-color: #1c1c1c !important;
          }
          .template-modal .ant-modal-title {
            color: #fdeded !important;
          }
          .template-modal .ant-modal-close {
            color: #fdeded !important;
          }
          .template-modal .ant-modal-close:hover {
            color: #ffffff !important;
            background-color: rgba(255, 255, 255, 0.08) !important;
          }
        `}</style>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {FLOWCHART_TEMPLATES.map((template) => {
            const isSelected = selectedTemplateKey === template.key;
            return (
              <div
                key={template.key}
                onClick={() => setSelectedTemplateKey(isSelected ? null : template.key)}
                style={{
                  background: isSelected
                    ? 'linear-gradient(135deg, #0891b215, #0c0a09)'
                    : 'linear-gradient(135deg, #1c1917, #0c0a09)',
                  border: isSelected ? '2px solid #0891b2' : '1px solid #334155',
                  borderRadius: 10,
                  padding: 18,
                  cursor: 'pointer',
                  transition: 'all 0.25s ease',
                  boxShadow: isSelected ? '0 0 20px #0891b230' : 'none',
                  position: 'relative',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    (e.currentTarget as HTMLDivElement).style.borderColor = '#0891b2';
                    (e.currentTarget as HTMLDivElement).style.boxShadow = '0 0 16px #0891b230';
                    (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    (e.currentTarget as HTMLDivElement).style.borderColor = '#334155';
                    (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
                    (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
                  }
                }}
              >
                {isSelected && (
                  <div style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    background: '#0891b2',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <CheckOutlined style={{ color: '#fff', fontSize: 12 }} />
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <AppstoreOutlined style={{ color: '#0891b2', fontSize: 20 }} />
                  <Text style={{ color: '#e2e8f0', fontSize: 15, fontWeight: 600 }}>{template.name}</Text>
                </div>
                <Text style={{ color: '#78716c', fontSize: 12, lineHeight: 1.5 }}>{template.description}</Text>
                <div style={{ marginTop: 12, display: 'flex', gap: 6 }}>
                  <Tag style={{ background: '#0891b215', border: '1px solid #0891b230', color: '#0891b2', fontSize: 11, margin: 0 }}>
                    {template.nodes.length} 个节点
                  </Tag>
                  <Tag style={{ background: '#f9731615', border: '1px solid #f9731630', color: '#f97316', fontSize: 11, margin: 0 }}>
                    {template.edges.length} 条连线
                  </Tag>
                </div>
              </div>
            );
          })}
        </div>
      </Modal>}

    </div>
  );
};

const FlowchartEditor: FC<FlowchartEditorProps> = (props) => (
  <ReactFlowProvider>
    <FlowchartEditorInner {...props} />
  </ReactFlowProvider>
);

export default FlowchartEditor;
