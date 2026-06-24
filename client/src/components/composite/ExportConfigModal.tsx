import React, { useState, useCallback, useMemo } from 'react';
import { Modal, Checkbox, Button, Space, Typography, Radio, Tag, Divider } from 'antd';
import { DownloadOutlined, HolderOutlined, FileExcelOutlined, FileTextOutlined, CodeOutlined } from '@ant-design/icons';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const { Text } = Typography;

export interface ExportField {
  key: string;
  title: string;
  checked: boolean;
  group?: string;
}

export interface ExportConfigModalProps {
  open: boolean;
  onClose: () => void;
  onExport: (config: {
    format: 'csv' | 'excel' | 'json';
    fields: ExportField[];
    includeProjectHeader: boolean;
  }) => void;
  projectName?: string;
  totalCount: number;
  selectedCount: number;
  defaultFields: ExportField[];
}

const FORMAT_OPTIONS = [
  { value: 'excel' as const, label: 'Excel', icon: <FileExcelOutlined />, desc: '.xlsx 格式' },
  { value: 'csv' as const, label: 'CSV', icon: <FileTextOutlined />, desc: '.csv 格式' },
  { value: 'json' as const, label: 'JSON', icon: <CodeOutlined />, desc: '.json 格式' },
];

const SortableFieldItem: React.FC<{ field: ExportField; onToggle: (key: string) => void }> = ({ field, onToggle }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: field.key });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '8px 12px',
    borderRadius: 8,
    background: isDragging ? 'rgba(8, 145, 178, 0.06)' : field.checked ? 'rgba(8, 145, 178, 0.03)' : 'transparent',
    border: `1px solid ${isDragging ? 'rgba(8, 145, 178, 0.2)' : field.checked ? 'rgba(8, 145, 178, 0.1)' : 'transparent'}`,
    marginBottom: 4,
    cursor: 'default',
    opacity: field.checked ? 1 : 0.5,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <span
        {...attributes}
        {...listeners}
        style={{ cursor: 'grab', color: '#a8a29e', fontSize: 14, touchAction: 'none' }}
      >
        <HolderOutlined />
      </span>
      <Checkbox
        checked={field.checked}
        onChange={() => onToggle(field.key)}
        style={{ flexShrink: 0 }}
      />
      <Text style={{ flex: 1, fontSize: 13 }}>{field.title}</Text>
      {field.group && (
        <Tag style={{ fontSize: 11, borderRadius: 4, margin: 0 }}>{field.group}</Tag>
      )}
    </div>
  );
};

const ExportConfigModal: React.FC<ExportConfigModalProps> = ({
  open,
  onClose,
  onExport,
  projectName,
  totalCount,
  selectedCount,
  defaultFields,
}) => {
  const [format, setFormat] = useState<'csv' | 'excel' | 'json'>('excel');
  const [fields, setFields] = useState<ExportField[]>(defaultFields);
  const [includeProjectHeader, setIncludeProjectHeader] = useState(true);
  const [exportScope, setExportScope] = useState<'all' | 'selected'>('all');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const checkedCount = useMemo(() => fields.filter((f) => f.checked).length, [fields]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setFields((prev) => {
        const oldIndex = prev.findIndex((f) => f.key === active.id);
        const newIndex = prev.findIndex((f) => f.key === over.id);
        return arrayMove(prev, oldIndex, newIndex);
      });
    }
  }, []);

  const handleToggle = useCallback((key: string) => {
    setFields((prev) => prev.map((f) => (f.key === key ? { ...f, checked: !f.checked } : f)));
  }, []);

  const handleSelectAll = useCallback(() => {
    setFields((prev) => prev.map((f) => ({ ...f, checked: true })));
  }, []);

  const handleDeselectAll = useCallback(() => {
    setFields((prev) => prev.map((f) => ({ ...f, checked: false })));
  }, []);

  const handleReset = useCallback(() => {
    setFields(defaultFields);
  }, [defaultFields]);

  const handleExport = useCallback(() => {
    if (checkedCount === 0) return;
    onExport({
      format,
      fields: fields.filter((f) => f.checked),
      includeProjectHeader,
    });
  }, [format, fields, includeProjectHeader, checkedCount, onExport]);

  React.useEffect(() => {
    if (open) {
      setFields(defaultFields);
      setFormat('excel');
      setIncludeProjectHeader(true);
      setExportScope(selectedCount > 0 ? 'selected' : 'all');
    }
  }, [open, defaultFields, selectedCount]);

  const exportCount = exportScope === 'selected' ? selectedCount : totalCount;

  return (
    <Modal
      title={null}
      open={open}
      onCancel={onClose}
      width={560}
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
      footer={null}
    >
      <div style={{ padding: '20px 24px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: 'linear-gradient(135deg, #0891b2, #6366f1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <DownloadOutlined style={{ color: '#fff', fontSize: 18 }} />
          </div>
          <div>
            <Text strong style={{ fontSize: 16, display: 'block' }}>导出数据</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {projectName ? `${projectName} · ` : ''}共 {exportCount} 条记录
            </Text>
          </div>
        </div>

        {/* 导出格式 */}
        <div style={{ marginBottom: 20 }}>
          <Text strong style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>导出格式</Text>
          <Radio.Group value={format} onChange={(e) => setFormat(e.target.value)} style={{ display: 'flex', gap: 8 }}>
            {FORMAT_OPTIONS.map((opt) => (
              <Radio.Button key={opt.value} value={opt.value} style={{ borderRadius: 8, display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px' }}>
                {opt.icon} {opt.label}
              </Radio.Button>
            ))}
          </Radio.Group>
        </div>

        {/* 导出范围 */}
        {selectedCount > 0 && (
          <div style={{ marginBottom: 20 }}>
            <Text strong style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>导出范围</Text>
            <Radio.Group value={exportScope} onChange={(e) => setExportScope(e.target.value)}>
              <Radio value="all">全部数据 ({totalCount})</Radio>
              <Radio value="selected">仅选中 ({selectedCount})</Radio>
            </Radio.Group>
          </div>
        )}

        {/* 项目表头 */}
        <div style={{ marginBottom: 16 }}>
          <Checkbox checked={includeProjectHeader} onChange={(e) => setIncludeProjectHeader(e.target.checked)}>
            <Text style={{ fontSize: 13 }}>包含项目信息表头</Text>
          </Checkbox>
          <Text type="secondary" style={{ fontSize: 12, marginLeft: 24 }}>
            在导出文件顶部显示项目名称、导出时间、统计摘要
          </Text>
        </div>
      </div>

      <Divider style={{ marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0 }} />

      {/* 字段选择与排序 */}
      <div style={{ padding: '16px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Text strong style={{ fontSize: 13 }}>
            导出字段 <Text type="secondary">({checkedCount}/{fields.length})</Text>
          </Text>
          <Space size={4}>
            <Button type="link" size="small" onClick={handleSelectAll} disabled={checkedCount === fields.length}>
              全选
            </Button>
            <Button type="link" size="small" onClick={handleDeselectAll} disabled={checkedCount === 0}>
              全不选
            </Button>
            <Button type="link" size="small" onClick={handleReset}>
              重置
            </Button>
          </Space>
        </div>

        <div style={{ maxHeight: 320, overflowY: 'auto', paddingRight: 4 }}>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={fields.map((f) => f.key)} strategy={verticalListSortingStrategy}>
              {fields.map((field) => (
                <SortableFieldItem key={field.key} field={field} onToggle={handleToggle} />
              ))}
            </SortableContext>
          </DndContext>
        </div>

        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
          拖拽三横线图标调整字段顺序，勾选控制是否导出
        </Text>
      </div>

      <Divider style={{ marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0 }} />

      {/* 底部操作 */}
      <div style={{ padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          将导出 {checkedCount} 个字段 · {exportCount} 条记录
        </Text>
        <Space>
          <Button onClick={onClose}>取消</Button>
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            onClick={handleExport}
            disabled={checkedCount === 0 || exportCount === 0}
            style={{ borderRadius: 8 }}
          >
            导出
          </Button>
        </Space>
      </div>
    </Modal>
  );
};

export default ExportConfigModal;
