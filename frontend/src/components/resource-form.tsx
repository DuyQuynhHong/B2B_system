import { useId, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { useApiMutation, useLookup } from '@/hooks/use-api';
import { createEndpoint } from '@/lib/features';
import { mapEndpoint, mapFormDefaults, mapInitial, mapLabel, mapPayload } from '@/lib/mappers';
import { buildFormSchema } from '@/lib/schemas';
import type { DataRow, Feature, Field, FormDefinition, FormValues, Role } from '@/lib/types';
import { Dialog, ErrorBlock, Select } from './ui';

export function FieldEditor({
  field,
  value,
  onChange,
  values,
  role,
  error,
  id,
}: {
  field: Field;
  value: string;
  onChange: (value: string) => void;
  values: Record<string, string>;
  role: Role;
  error?: string;
  id: string;
}) {
  const lookup = useLookup(field, values, role);
  const [manual, setManual] = useState(false);
  const hasLookup = Boolean(field.lookup || field.fromItems);
  const options =
    field.options?.map((entry) => ({ value: entry, label: mapLabel(entry) })) ??
    (field.kind === 'boolean'
      ? [
          { value: 'false', label: 'Không' },
          { value: 'true', label: 'Có' },
        ]
      : lookup.options);
  const useSelect =
    field.kind === 'select' ||
    field.kind === 'boolean' ||
    (hasLookup && lookup.permitted && !manual);
  const describedBy = `${id}-help ${id}-error`;

  return (
    <div className="field">
      <label htmlFor={id}>
        {field.label}
        {field.required && <span className="text-danger"> *</span>}
      </label>
      {useSelect ? (
        <Select
          id={id}
          label={field.label}
          value={value}
          options={options}
          invalid={Boolean(error)}
          disabled={hasLookup && lookup.needsParent}
          placeholder={lookup.isLoading && hasLookup ? 'Đang tải…' : 'Chọn…'}
          onChange={onChange}
        />
      ) : field.kind === 'textarea' ? (
        <textarea
          id={id}
          className={`input min-h-24 ${error ? 'input-error' : ''}`}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={field.max}
        />
      ) : (
        <input
          id={id}
          className={`input ${error ? 'input-error' : ''}`}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          type={['email', 'password', 'date'].includes(field.kind ?? '') ? field.kind : 'text'}
          inputMode={
            ['decimal', 'quantity', 'percent'].includes(field.kind ?? '') ? 'decimal' : undefined
          }
          autoComplete={field.kind === 'password' ? 'new-password' : 'off'}
          maxLength={field.max}
        />
      )}
      <div id={`${id}-help`} className="field-hint">
        {field.hint}
        {hasLookup && lookup.needsParent && <span>Chọn chứng từ hoặc khách nguồn trước.</span>}
        {hasLookup && !lookup.permitted && (
          <span>
            Bạn chưa có quyền tra cứu danh sách này. Nhập UUID do người có quyền cung cấp.
          </span>
        )}
        {hasLookup && lookup.permitted && (
          <button type="button" className="text-link text-xs" onClick={() => setManual(!manual)}>
            {manual ? 'Chọn từ danh sách' : 'Nhập UUID trực tiếp'}
            {lookup.total > 100 && !manual ? ' (danh sách chỉ tải 100 bản ghi)' : ''}
          </button>
        )}
        {lookup.error && hasLookup && <ErrorBlock error={lookup.error} />}
      </div>
      <p id={`${id}-error`} role={error ? 'alert' : undefined} className="field-error">
        {error}
      </p>
    </div>
  );
}

export function ResourceForm({
  feature,
  endpoint,
  role,
  row,
  definition = feature.form,
  actionPath,
  method,
  title,
  onClose,
  onSaved,
  initialValues = {},
}: {
  feature: Feature;
  endpoint: string;
  role: Role;
  row?: DataRow;
  definition?: FormDefinition;
  actionPath?: string;
  method?: string;
  title: string;
  onClose: () => void;
  onSaved?: (result: unknown) => void;
  initialValues?: Record<string, string>;
}) {
  const formDefinition = definition ?? { fields: [] };
  const editing = Boolean(row && !actionPath);
  const defaults = mapFormDefaults(
    formDefinition,
    editing || (actionPath && formDefinition.items) ? (row ?? initialValues) : initialValues,
  );
  const form = useForm<FormValues>({
    resolver: zodResolver(buildFormSchema(formDefinition, editing)),
    defaultValues: defaults,
  });
  const lines = useFieldArray({ control: form.control, name: 'items' });
  const values = useWatch({ control: form.control, name: 'values' });
  const mutation = useApiMutation();
  const id = useId();
  const [localError, setLocalError] = useState<string>();
  const canEditItems = formDefinition.items && (!editing || formDefinition.editItems !== false);
  const hasChanges = !editing || form.formState.isDirty;

  async function submit(data: FormValues) {
    setLocalError(undefined);
    const payload = mapPayload(formDefinition, data, editing, form.formState.dirtyFields);
    const rowId = String(row?.id ?? '');
    const path = actionPath
      ? mapEndpoint(actionPath, { ...data.values, id: rowId, endpoint })
      : editing
        ? feature.singleton
          ? endpoint
          : `${endpoint}/${encodeURIComponent(rowId)}`
        : createEndpoint(feature, data.values, endpoint);

    if (editing && !Object.keys(payload).length) {
      setLocalError('Chưa có trường nào thay đổi.');

      return;
    }

    try {
      const result = await mutation.mutateAsync({
        path,
        method: method ?? (editing ? 'PATCH' : 'POST'),
        body: method === 'DELETE' ? undefined : payload,
      });

      onSaved?.(result.data);
      onClose();
    } catch {
      // The mutation retains the API error; the dialog stays open with entered values.
    }
  }

  function changeHeader(field: Field, value: string) {
    form.setValue(`values.${field.key}`, value, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });

    for (const dependent of formDefinition.fields.filter(
      (entry) => entry.dependsOn === field.key,
    )) {
      form.setValue(`values.${dependent.key}`, '', { shouldDirty: true });
    }

    if (formDefinition.items?.some((entry) => entry.dependsOn === field.key)) {
      lines.replace([]);
    }

    if (field.key === 'quotationId' && value && feature.key === 'sales-orders') {
      lines.replace([]);
    }
  }

  return (
    <Dialog title={title} onClose={onClose} busy={mutation.isPending} wide={Boolean(canEditItems)}>
      <form noValidate onSubmit={form.handleSubmit(submit)}>
        <div className="modal-body space-y-5">
          <div className="form-grid">
            {formDefinition.fields
              .filter((field) => !(editing && field.createOnly))
              .map((field) => (
                <Controller
                  key={field.key}
                  control={form.control}
                  name={`values.${field.key}`}
                  render={({ field: controlled, fieldState }) => (
                    <FieldEditor
                      field={field}
                      value={controlled.value ?? ''}
                      onChange={(value) => changeHeader(field, value)}
                      values={values}
                      role={role}
                      error={fieldState.error?.message}
                      id={`${id}-${field.key}`}
                    />
                  )}
                />
              ))}
          </div>
          {canEditItems && !(feature.key === 'sales-orders' && values.quotationId) && (
            <section className="line-editor">
              <div className="mb-4 flex items-center justify-between gap-4">
                <h3>
                  Dòng hàng <span className="text-muted">({lines.fields.length})</span>
                </h3>
                <button
                  type="button"
                  className="btn"
                  disabled={mutation.isPending || lines.fields.length >= 500}
                  onClick={() =>
                    lines.append({
                      values: Object.fromEntries(
                        (formDefinition.items ?? []).map((field) => [field.key, mapInitial(field)]),
                      ),
                    })
                  }
                >
                  <Plus className="size-4" />
                  Thêm dòng
                </button>
              </div>
              {editing && (
                <p className="mb-4 text-xs text-muted">
                  Sửa dòng hàng sẽ thay toàn bộ các dòng nháp. Tổng tiền được backend tính lại.
                </p>
              )}
              {!lines.fields.length && (
                <p className="py-5 text-center text-sm text-muted">
                  Chưa có dòng hàng. Bấm Thêm dòng để bắt đầu.
                </p>
              )}
              {lines.fields.map((line, index) => (
                <div className="line-editor-row" key={line.id}>
                  <div className="mb-3 flex items-center justify-between">
                    <strong className="text-sm font-medium">Dòng {index + 1}</strong>
                    <button
                      type="button"
                      className="icon-button text-danger"
                      aria-label={`Xóa dòng ${index + 1}`}
                      disabled={mutation.isPending}
                      onClick={() => lines.remove(index)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <div className="form-grid">
                    {formDefinition.items?.map((field) => (
                      <Controller
                        key={field.key}
                        control={form.control}
                        name={`items.${index}.values.${field.key}`}
                        render={({ field: controlled, fieldState }) => (
                          <FieldEditor
                            field={field}
                            value={controlled.value ?? ''}
                            onChange={controlled.onChange}
                            values={values}
                            role={role}
                            error={fieldState.error?.message}
                            id={`${id}-${index}-${field.key}`}
                          />
                        )}
                      />
                    ))}
                  </div>
                </div>
              ))}
              {form.formState.errors.items?.root?.message && (
                <p className="field-error" role="alert">
                  {form.formState.errors.items.root.message}
                </p>
              )}
              {form.formState.errors.items?.message && (
                <p className="field-error" role="alert">
                  {form.formState.errors.items.message}
                </p>
              )}
            </section>
          )}
          {feature.key === 'sales-orders' && values.quotationId && (
            <p className="info-banner">
              Hàng hóa và giá sẽ được sao chép từ báo giá đã chấp nhận. Không gửi dòng hàng tự nhập.
            </p>
          )}
          {!formDefinition.fields.length && !formDefinition.items && (
            <p className="text-sm text-muted">
              Xác nhận thực hiện “{title}”? Dữ liệu và trạng thái sẽ được backend kiểm tra lại.
            </p>
          )}
          {localError && (
            <p className="field-error" role="alert">
              {localError}
            </p>
          )}
          {mutation.error && <ErrorBlock error={mutation.error} />}
        </div>
        <footer className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={mutation.isPending}>
            Hủy
          </button>
          <button
            className="btn btn-primary"
            type="submit"
            disabled={!hasChanges}
            aria-busy={mutation.isPending}
            aria-disabled={mutation.isPending}
            onClick={(event) => {
              if (mutation.isPending) {
                event.preventDefault();
              }
            }}
          >
            {mutation.isPending && <LoaderCircle className="size-4 animate-spin" />}Xác nhận
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
