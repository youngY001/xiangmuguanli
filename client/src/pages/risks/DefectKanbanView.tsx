import React, { useState, useMemo, useCallback, useRef, useEffect, type FC } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useDroppable } from '@dnd-kit/core';
import {
  Tag, Typography, Avatar, Space,
} from 'antd';
import {
  UserOutlined, ClockCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import './DefectKanbanView.css';

const { Text } = Typography;

// ============ 常量 ============

const SEVERITY_OPTIONS: Record<string, { label: string; color: string }> = {
  low: { label: '低', color: '#52c41a' },
  medium: { label: '中', color: '#faad14' },
  high: { label: '高', color: '#fa8c16' },
  critical: { label: '严重', color: '#ff4d4f' },
};

const STATUS_OPTIONS: Record<string, { label: string; color: string }> = {
  new: { label: '新建', color: '#0891b2' },
  confirmed: { label: '已确认', color: '#9333ea' },
  fixing: { label: '修复中', color: '#fa8c16' },
  fixed: { label: '已修复', color: '#52c41a' },
  verified: { label: '已验证', color: '#13c2c2' },
  closed: { label: '已关闭', color: '#8c8c8c' },
  reopened: { label: '重新打开', color: '#ff4d4f' },
};

const KANBAN_COLUMNS = ['new', 'confirmed', 'fixing', 'fixed', 'verified', 'closed'];

// ============ 类型 ============

interface DefectCardData {
  id: string;
  title: string;
  severity: string;
  status: string;
  assignedTo: { id: string; username: string; avatar: string | null } | null;
  createdAt: string;
  dueDate: string | null;
}

export interface DefectKanbanViewProps {
  defects: DefectCardData[];
  onUpdate: (defectId: string, data: Record<string, unknown>) => void;
  onEdit: (defect: DefectCardData) => void;
}

// ============ 辅助函数 ============

function getTargetColumnFromOver(
  over: { id: string | number; data?: { current?: { type?: string } } },
  columnOrder: Record<string, string[]>,
): string | null {
  const overData = over.data?.current as { type?: string } | undefined;

  if (overData?.type === 'column') {
    return String(over.id);
  }

  if (overData?.type === 'card') {
    const overIdStr = String(over.id);
    for (const [col, ids] of Object.entries(columnOrder)) {
      if ((ids as string[]).includes(overIdStr)) {
        return col;
      }
    }
  }

  return null;
}

// ============ 卡片内容 ============

const DefectCardContent = React.memo<{
  defect: DefectCardData;
}>(function DefectCardContent({ defect }) {
  const severityCfg = SEVERITY_OPTIONS[defect.severity] || { label: defect.severity, color: '#8c8c8c' };

  return (
    <>
      <div className="defect-kanban-card__header">
        <Text strong ellipsis={{ tooltip: defect.title }} style={{ flex: 1, fontSize: 13 }}>
          {defect.title}
        </Text>
        <Tag
          color={severityCfg.color}
          style={{ margin: 0, fontSize: 11, lineHeight: '18px', flexShrink: 0 }}
        >
          {severityCfg.label}
        </Tag>
      </div>

      <div className="defect-kanban-card__footer">
        <div className="defect-kanban-card__footer-left">
          {defect.assignedTo ? (
            <Space size={4}>
              <Avatar size={22} style={{ backgroundColor: '#0891b2', fontSize: 11 }}>
                {defect.assignedTo.username.charAt(0).toUpperCase()}
              </Avatar>
              <Text type="secondary" style={{ fontSize: 11 }}>
                {defect.assignedTo.username}
              </Text>
            </Space>
          ) : (
            <Text type="secondary" style={{ fontSize: 12 }}>
              <UserOutlined /> 未分配
            </Text>
          )}
        </div>
        <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
          <ClockCircleOutlined style={{ marginRight: 3 }} />
          {dayjs(defect.createdAt).format('MM-DD')}
        </Text>
      </div>
    </>
  );
});

// ============ 可排序卡片 ============

interface DefectKanbanCardProps {
  defect: DefectCardData;
  onEdit: (defect: DefectCardData) => void;
}

const DefectKanbanCard = React.memo<DefectKanbanCardProps>(function DefectKanbanCard({ defect, onEdit }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: defect.id,
    data: { type: 'card', defect },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    cursor: isDragging ? 'grabbing' : 'grab',
    zIndex: isDragging ? 999 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={style}
      className={`defect-kanban-card defect-kanban-card--severity-${defect.severity}`}
      onClick={(e) => {
        if (isDragging) return;
        e.stopPropagation();
        onEdit(defect);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!isDragging) onEdit(defect);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`缺陷: ${defect.title}`}
    >
      <DefectCardContent defect={defect} />
    </div>
  );
});

// ============ 看板列 ============

interface DefectKanbanColumnProps {
  status: string;
  defects: DefectCardData[];
  onEdit: (defect: DefectCardData) => void;
  collapsed: boolean;
  onToggleCollapse: (status: string) => void;
}

const DefectKanbanColumn = React.memo<DefectKanbanColumnProps>(function DefectKanbanColumn({
  status,
  defects,
  onEdit,
  collapsed,
  onToggleCollapse,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: 'column', status },
  });

  const config = STATUS_OPTIONS[status] || { color: '#8c8c8c', label: status };

  if (collapsed) {
    return (
      <div
        className="defect-kanban-column defect-kanban-column--collapsed"
        style={{ borderTopColor: config.color }}
      >
        <div className="defect-kanban-column__header" style={{ flexDirection: 'column', gap: 8 }}>
          <div className="defect-kanban-column__header-left">
            <span className="defect-kanban-column__dot" style={{ backgroundColor: config.color }} />
            <span className="defect-kanban-column__label">{config.label}</span>
            <span className="defect-kanban-column__count">{defects.length}</span>
          </div>
          <button
            type="button"
            onClick={() => onToggleCollapse(status)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10, color: '#8c8c8c', padding: '0 4px' }}
          >
            ▶
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      className={`defect-kanban-column ${isOver ? 'defect-kanban-column--over' : ''}`}
      style={{ borderTopColor: config.color }}
    >
      <div className="defect-kanban-column__header">
        <div className="defect-kanban-column__header-left">
          <button
            type="button"
            onClick={() => onToggleCollapse(status)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10, color: '#8c8c8c', padding: '0 4px', marginRight: -4 }}
            aria-label={`折叠 ${config.label} 列`}
          >
            ◀
          </button>
          <span className="defect-kanban-column__dot" style={{ backgroundColor: config.color }} />
          <span className="defect-kanban-column__label">{config.label}</span>
          <span className="defect-kanban-column__count">{defects.length}</span>
        </div>
      </div>

      <div className="defect-kanban-column__body">
        <SortableContext
          items={defects.map((d) => d.id)}
          strategy={verticalListSortingStrategy}
        >
          {defects.map((defect) => (
            <DefectKanbanCard
              key={defect.id}
              defect={defect}
              onEdit={onEdit}
            />
          ))}
        </SortableContext>

        {defects.length === 0 && (
          <div className="defect-kanban-column__empty">
            <Text type="secondary" style={{ fontSize: 13 }}>
              拖拽缺陷到此处
            </Text>
          </div>
        )}
      </div>
    </div>
  );
});

// ============ 主组件 ============

const DefectKanbanView: FC<DefectKanbanViewProps> = ({
  defects,
  onUpdate,
  onEdit,
}) => {
  const [activeDefect, setActiveDefect] = useState<DefectCardData | null>(null);
  const [collapsedColumns, setCollapsedColumns] = useState<Set<string>>(new Set());

  const buildColumnOrder = useCallback((defectList: DefectCardData[]): Record<string, string[]> => {
    const order: Record<string, string[]> = {};
    KANBAN_COLUMNS.forEach((col) => {
      order[col] = [];
    });
    defectList.forEach((d) => {
      if (order[d.status]) {
        order[d.status].push(d.id);
      } else {
        // 未知状态放入"新建"列
        const firstCol = KANBAN_COLUMNS[0];
        if (firstCol) {
          order[firstCol].push(d.id);
        }
      }
    });
    return order;
  }, []);

  const [columnOrder, setColumnOrder] = useState<Record<string, string[]>>(() =>
    buildColumnOrder(defects),
  );

  const columnOrderRef = useRef(columnOrder);
  columnOrderRef.current = columnOrder;

  useEffect(() => {
    const defectIds = new Set(defects.map((d) => d.id));
    const currentIds = new Set(Object.values(columnOrderRef.current).flat());
    if (
      defectIds.size !== currentIds.size ||
      [...defectIds].some((id) => !currentIds.has(id)) ||
      [...currentIds].some((id) => !defectIds.has(id))
    ) {
      setColumnOrder(buildColumnOrder(defects));
    }
  }, [defects, buildColumnOrder]);

  const defectMap = useMemo(() => {
    const map = new Map<string, DefectCardData>();
    defects.forEach((d) => map.set(d.id, d));
    return map;
  }, [defects]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
  );

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const defect = defectMap.get(event.active.id as string);
      if (defect) setActiveDefect(defect);
    },
    [defectMap],
  );

  const dragOverRafRef = useRef<number | null>(null);
  const pendingDragOverRef = useRef<DragOverEvent | null>(null);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    pendingDragOverRef.current = event;
    if (dragOverRafRef.current) return;

    dragOverRafRef.current = requestAnimationFrame(() => {
      dragOverRafRef.current = null;
      const evt = pendingDragOverRef.current;
      if (!evt) return;

      const { active, over } = evt;
      if (!over) return;

      const activeId = active.id as string;

      setColumnOrder((prev) => {
        let sourceCol: string | null = null;
        for (const [col, ids] of Object.entries(prev)) {
          if ((ids as string[]).includes(activeId)) {
            sourceCol = col;
            break;
          }
        }
        if (!sourceCol) return prev;

        const targetCol = getTargetColumnFromOver(over, prev);
        if (!targetCol || sourceCol === targetCol) return prev;

        const overData = over.data?.current as { type?: string } | undefined;

        const newOrder = { ...prev };
        newOrder[sourceCol] = [...prev[sourceCol]].filter((id) => id !== activeId);
        newOrder[targetCol] = [...prev[targetCol]];

        if (overData?.type === 'card') {
          const overIndex = prev[targetCol].indexOf(over.id as string);
          newOrder[targetCol].splice(
            overIndex >= 0 ? overIndex : newOrder[targetCol].length,
            0,
            activeId,
          );
        } else {
          newOrder[targetCol].push(activeId);
        }

        return newOrder;
      });
    });
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveDefect(null);

      if (!over) return;

      const activeId = active.id as string;
      const defect = defectMap.get(activeId);
      if (!defect) return;

      const currentOrder = columnOrderRef.current;
      const targetCol = getTargetColumnFromOver(over, currentOrder);

      if (!targetCol) return;

      if (defect.status !== targetCol) {
        onUpdate(activeId, { status: targetCol });
      }
    },
    [defectMap, onUpdate],
  );

  const handleDragCancel = useCallback(() => {
    setActiveDefect(null);
  }, []);

  const handleToggleCollapse = useCallback((status: string) => {
    setCollapsedColumns((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }, []);

  const columns = useMemo(() => {
    return KANBAN_COLUMNS.map((status) => {
      const ids = columnOrder[status] || [];
      const columnDefects = ids
        .map((id) => defectMap.get(id))
        .filter((d): d is DefectCardData => !!d);

      return { status, defects: columnDefects };
    });
  }, [columnOrder, defectMap]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="defect-kanban-board">
        {columns.map((col) => (
          <DefectKanbanColumn
            key={col.status}
            status={col.status}
            defects={col.defects}
            onEdit={onEdit}
            collapsed={collapsedColumns.has(col.status)}
            onToggleCollapse={handleToggleCollapse}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeDefect ? (
          <div className="defect-kanban-card defect-kanban-card--overlay">
            <DefectCardContent defect={activeDefect} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};

export default DefectKanbanView;
