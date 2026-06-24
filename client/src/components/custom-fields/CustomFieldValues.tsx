import { type FC, useState, useEffect, useCallback } from 'react';
import { Form, Input, InputNumber, Select, DatePicker, Switch, Spin, Typography } from 'antd';
import dayjs from 'dayjs';
import type { CustomField } from '@/services/customFields';
import { customFieldService } from '@/services/customFields';

const { Text } = Typography;

interface CustomFieldValuesProps {
  projectId: string;
  entityId?: string;
  entityType?: string;
  form?: FormInstance;
}

import type { FormInstance } from 'antd';

const CustomFieldValues: FC<CustomFieldValuesProps> = ({
  projectId,
  entityId,
  entityType = 'task',
  form: _externalForm,
}) => {
  const [fields, setFields] = useState<CustomField[]>([]);
  const [loading, setLoading] = useState(false);
  const [existingValues, setExistingValues] = useState<Record<string, string>>({});

  const fetchFields = useCallback(async () => {
    setLoading(true);
    try {
      const res = await customFieldService.list(projectId);
      const filtered = res.data.data.filter((f) => f.entityType === entityType);
      setFields(filtered);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [projectId, entityType]);

  const fetchValues = useCallback(async () => {
    if (!entityId || fields.length === 0) return;
    try {
      const res = await fetch(`/api/entities/${entityId}/custom-values`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      const data = await res.json();
      if (data.success && data.data) {
        const valMap: Record<string, string> = {};
        data.data.forEach((v: { fieldId: string; value: string | null }) => {
          if (v.value !== null && v.value !== undefined) {
            valMap[v.fieldId] = v.value;
          }
        });
        setExistingValues(valMap);
      }
    } catch {
      // silent
    }
  }, [entityId, fields.length]);

  useEffect(() => {
    if (projectId) fetchFields();
  }, [projectId, fetchFields]);

  useEffect(() => {
    fetchValues();
  }, [fetchValues]);

  if (loading) return <Spin size="small" />;
  if (fields.length === 0) return null;

  const renderField = (field: CustomField) => {
    const fieldName = `custom_${field.key}`;
    const existingVal = existingValues[field.id];

    switch (field.fieldType) {
      case 'number':
        return (
          <Form.Item
            key={field.id}
            name={fieldName}
            label={field.name}
            rules={[{ required: field.required, message: `请输入${field.name}` }]}
            initialValue={existingVal ? Number(existingVal) : undefined}
          >
            <InputNumber style={{ width: '100%' }} placeholder={`请输入${field.name}`} />
          </Form.Item>
        );

      case 'select': {
        const options = field.options
          ? field.options.split('\n').filter(Boolean).map((opt) => ({ label: opt.trim(), value: opt.trim() }))
          : [];
        return (
          <Form.Item
            key={field.id}
            name={fieldName}
            label={field.name}
            rules={[{ required: field.required, message: `请选择${field.name}` }]}
            initialValue={existingVal || undefined}
          >
            <Select placeholder={`请选择${field.name}`} allowClear options={options} />
          </Form.Item>
        );
      }

      case 'date':
        return (
          <Form.Item
            key={field.id}
            name={fieldName}
            label={field.name}
            rules={[{ required: field.required, message: `请选择${field.name}` }]}
            initialValue={existingVal ? dayjs(existingVal) : undefined}
          >
            <DatePicker style={{ width: '100%' }} placeholder={`请选择${field.name}`} />
          </Form.Item>
        );

      case 'checkbox':
        return (
          <Form.Item
            key={field.id}
            name={fieldName}
            label={field.name}
            valuePropName="checked"
            initialValue={existingVal === 'true'}
          >
            <Switch />
          </Form.Item>
        );

      default:
        return (
          <Form.Item
            key={field.id}
            name={fieldName}
            label={field.name}
            rules={[{ required: field.required, message: `请输入${field.name}` }]}
            initialValue={existingVal || undefined}
          >
            <Input placeholder={`请输入${field.name}`} />
          </Form.Item>
        );
    }
  };

  return (
    <div>
      <Text type="secondary" style={{ fontSize: 12, display: 'block', margin: '4px 0 16px 0' }}>
        自定义字段
      </Text>
      <div className="task-form-grid">
        {fields.map(renderField)}
      </div>
    </div>
  );
};

export default CustomFieldValues;
