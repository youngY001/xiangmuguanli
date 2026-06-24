import { type FC, useEffect, useRef } from 'react';
import { App, Form, Input, DatePicker, Select, InputNumber, Alert, Typography, Space, Button } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import AnimatedModal from '@/components/common/AnimatedModal';
import { useFormModal } from '@/hooks/useFormModal';
import { useFormDraft } from '@/hooks/useFormDraft';

const { TextArea } = Input;
const { Text } = Typography;

interface StatusOption {
  value: string;
  label: string;
  desc?: string;
}

const STATUS_OPTIONS: StatusOption[] = [
  { value: 'pending', label: '待开始', desc: '尚未启动的里程碑' },
  { value: 'in_progress', label: '进行中', desc: '正在执行中的里程碑' },
  { value: 'completed', label: '已完成', desc: '已完成的里程碑' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: '低', desc: '不紧急，可延后处理', color: '#52c41a' },
  { value: 'medium', label: '中', desc: '正常优先级', color: '#faad14' },
  { value: 'high', label: '高', desc: '需要优先处理', color: '#ff4d4f' },
];

const DEFAULT_TAGS = ['里程碑', '版本', '上线', '评审', '测试', '部署'];

interface MilestoneFormValues {
  name: string;
  description?: string;
  dueDate: Dayjs | null;
  status?: string;
  progress?: number;
  priority?: string;
  tags?: string[];
}

interface Props {
  open: boolean;
  editingMilestone: {
    id?: string;
    name: string;
    description?: string;
    dueDate: string | null;
    status: string;
    progress?: number;
    priority?: string;
    tags?: string[];
  } | null;
  confirmLoading: boolean;
  serverError?: string | null;
  onOk: (values: MilestoneFormValues) => void;
  onCancel: () => void;
}

const MilestoneFormModal: FC<Props> = ({
  open,
  editingMilestone,
  confirmLoading,
  serverError = null,
  onOk,
  onCancel,
}) => {
  const [form] = Form.useForm<MilestoneFormValues>();
  const { modal } = App.useApp();
  const draft = useFormDraft({
    draftKey: 'milestone-form',
    form,
    enabled: open,
  });
  const nameInputRef = useRef<HTMLInputElement>(null);
  const isEdit = !!editingMilestone?.id;

  // 使用通用弹窗 Hook - 统一快捷键和脏检测
  const { handleValuesChange, handleCancel, shortcutHint } = useFormModal({
    modal,
    form,
    open,
    isEdit,
    onSubmit: async () => {
      try {
        const values = await form.validateFields();
        onOk(values);
        draft.clearDraft();
      } catch {
        const errorFields = form.getFieldsError();
        const firstError = errorFields.find((f) => f.errors.length > 0);
        if (firstError) {
          const fieldEl = document.querySelector(
            `#${firstError.name.join('_')}, [id*="${firstError.name.join('_')}"]`,
          );
          if (fieldEl instanceof HTMLElement) {
            fieldEl.focus?.();
          }
        }
      }
    },
    onClose: onCancel,
  });

  useEffect(() => {
    if (open) {
      if (editingMilestone) {
        form.setFieldsValue({
          name: editingMilestone.name,
          description: editingMilestone.description || '',
          dueDate: editingMilestone.dueDate ? dayjs(editingMilestone.dueDate) : null,
          status: editingMilestone.status,
          progress: editingMilestone.progress ?? 0,
          priority: editingMilestone.priority || 'medium',
          tags: editingMilestone.tags || [],
        });
      } else {
        form.resetFields();
        form.setFieldsValue({ priority: 'medium', tags: [] });
      }
      setTimeout(() => {
        nameInputRef.current?.focus();
      }, 100);
    }
  }, [open, editingMilestone, form]);

  const validateNotWhitespace = (_: unknown, value: string) => {
    if (value && value.trim().length === 0) {
      return Promise.reject(new Error('名称不能为纯空白字符'));
    }
    return Promise.resolve();
  };

  const handleCancelWithDraft = () => {
    draft.saveNow();
    handleCancel();
  };

  const statusValue = Form.useWatch('status', form);

  return (
    <AnimatedModal
      title={isEdit ? '编辑里程碑' : '创建里程碑'}
      open={open}
      onOk={async () => {
        try {
          const values = await form.validateFields();
          onOk(values);
          draft.clearDraft();
        } catch {
          const errorFields = form.getFieldsError();
          const firstError = errorFields.find((f) => f.errors.length > 0);
          if (firstError) {
            const fieldEl = document.querySelector(
              `#${firstError.name.join('_')}, [id*="${firstError.name.join('_')}"]`,
            );
            if (fieldEl instanceof HTMLElement) {
              fieldEl.focus?.();
            }
          }
        }
      }}
      onCancel={handleCancelWithDraft}
      confirmLoading={confirmLoading}
      okText={isEdit ? '保存' : '创建'}
      cancelText="取消"
      width={560}
      destroyOnHidden
      mask={{ closable: false }}
      keyboard
    >
      {serverError && (
        <Alert
          title={serverError}
          type="error"
          showIcon
          closable
          style={{ marginBottom: 16 }}
          aria-live="assertive"
        />
      )}

      {draft.showRestore && (
        <Alert
          title="检测到未完成的草稿"
          description="您之前编辑的内容已自动保存"
          type="info"
          showIcon
          action={
            <Space size="small">
              <Button size="small" type="primary" onClick={draft.restoreDraft}>恢复</Button>
              <Button size="small" onClick={draft.discardDraft}>丢弃</Button>
            </Space>
          }
          style={{ marginBottom: 16 }}
        />
      )}

      <Form form={form} layout="vertical" style={{ marginTop: serverError ? 0 : 16 }} onValuesChange={handleValuesChange}>
        <Form.Item
          name="name"
          label="里程碑名称"
          rules={[
            { required: true, message: '请输入里程碑名称' },
            { max: 100, message: '名称不能超过100个字符' },
            { validator: validateNotWhitespace },
          ]}
          tooltip="里程碑名称应简洁明了，便于团队理解"
        >
          <Input
            ref={nameInputRef}
            placeholder="例如：V1.0 上线、需求评审完成"
            maxLength={100}
            showCount
            autoComplete="off"
          />
        </Form.Item>

        <Form.Item
          name="description"
          label="描述"
          rules={[{ max: 500, message: '描述不能超过500个字符' }]}
          tooltip="可选，补充里程碑的详细说明"
        >
          <TextArea
            rows={3}
            placeholder="里程碑描述（可选）"
            maxLength={500}
            showCount
          />
        </Form.Item>

        <Form.Item
          name="dueDate"
          label="截止日期"
          tooltip="里程碑的目标完成日期，到期后里程碑会标记为过期"
        >
          <DatePicker
            style={{ width: '100%' }}
            placeholder="选择截止日期"
            disabledDate={(current) => current && current < dayjs().startOf('day')}
            inputReadOnly
          />
        </Form.Item>

        {/* 优先级 & 标签 - 创建和编辑都可设置 */}
        <Form.Item
          name="priority"
          label="优先级"
          tooltip="设置里程碑的优先级别，帮助团队安排工作重点"
        >
          <Select
            options={PRIORITY_OPTIONS.map((opt) => ({
              value: opt.value,
              label: (
                <span>
                  <span
                    style={{
                      display: 'inline-block',
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: opt.color,
                      marginRight: 8,
                    }}
                  />
                  {opt.label}
                  <span style={{ color: '#8c8c8c', fontSize: 12, marginLeft: 8 }}>
                    — {opt.desc}
                  </span>
                </span>
              ),
            }))}
          />
        </Form.Item>

        <Form.Item
          name="tags"
          label="标签"
          tooltip="为里程碑添加标签，方便分类筛选和搜索"
        >
          <Select
            mode="tags"
            placeholder="输入标签后按回车添加（可选）"
            tokenSeparators={[',', '、']}
            maxCount={10}
            options={DEFAULT_TAGS.map((t) => ({ value: t, label: t }))}
          />
        </Form.Item>

        {isEdit && (
          <>
            <Form.Item
              name="status"
              label="状态"
              tooltip="切换里程碑当前状态。标记为已完成会自动记录实际完成日期"
            >
              <Select
                options={STATUS_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: (
                    <span>
                      {opt.label}
                      {opt.desc && (
                        <span style={{ color: '#8c8c8c', fontSize: 12, marginLeft: 8 }}>
                          — {opt.desc}
                        </span>
                      )}
                    </span>
                  ),
                }))}
              />
            </Form.Item>
            {statusValue === 'completed' && (
              <Alert
                title="提示：将里程碑标记为已完成会自动记录实际完成日期"
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
              />
            )}
            <Form.Item
              name="progress"
              label="进度 (%)"
              rules={[
                { type: 'number' as const, min: 0, max: 100, message: '进度范围为 0-100' },
              ]}
              tooltip="手动调整里程碑完成进度百分比"
            >
              <Space.Compact style={{ width: '100%' }}>
                <InputNumber
                  min={0}
                  max={100}
                  style={{ width: '100%' }}
                  placeholder="0-100"
                  keyboard
                />
                <Button disabled style={{ color: '#999' }}>%</Button>
              </Space.Compact>
            </Form.Item>
          </>
        )}

        <div
          style={{
            textAlign: 'right',
            marginTop: -8,
            marginBottom: -8,
          }}
        >
          {shortcutHint && (
            <Text type="secondary" style={{ fontSize: 12 }} className="milestone-keyboard-hint">
              {shortcutHint}
            </Text>
          )}
        </div>
      </Form>
    </AnimatedModal>
  );
};

export default MilestoneFormModal;
export type { MilestoneFormValues };