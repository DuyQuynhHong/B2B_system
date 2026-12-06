'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, ChevronsUpDown, LoaderCircle, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { SearchList } from '@/components/ui/search-list';
import { MoneyInput } from '@/components/ui/money-input';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { MutationError } from '@/features/crm/components/mutation-error';

import { useCreatePromotionMutation, useUpdatePromotionMutation } from '../promotions.queries';
import {
  promotionPayload,
  promotionSchema,
  type PromotionFormValue,
  type PromotionInput,
} from '../promotions.schema';
import type { PromotionDetail, PromotionOption } from '../promotions.types';

interface PromotionFormProps {
  branches: PromotionOption[];
  fixedBranch?: PromotionOption;
  categories: PromotionOption[];
  products: PromotionOption[];
  promotion?: PromotionDetail;
  onCancel: () => void;
  onSaved: () => void;
}

const defaultValues: PromotionInput = {
  name: '',
  description: '',
  discountType: 'PERCENTAGE',
  discountValue: '0',
  maxDiscountAmount: '',
  minOrderAmount: '0',
  allBranches: true,
  branchIds: [],
  scope: 'CATEGORY',
  categoryIds: [],
  productIds: [],
  startDate: '',
  endDate: '',
  allowStacking: false,
  usageLimit: '',
  perCustomerLimit: '',
};

const calendarDate = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function initialValues(promotion: PromotionDetail): PromotionInput {
  return {
    name: promotion.name,
    description: promotion.description ?? '',
    discountType: promotion.discountType,
    discountValue: promotion.discountValue,
    maxDiscountAmount: promotion.maxDiscountAmount ?? '',
    minOrderAmount: promotion.minOrderAmount,
    allBranches: promotion.branchIds.length === 0,
    branchIds: promotion.branchIds,
    scope: promotion.scope,
    categoryIds: promotion.categoryIds,
    productIds: promotion.productIds,
    startDate: calendarDate.format(new Date(promotion.startAt)),
    endDate: calendarDate.format(new Date(promotion.endAt)),
    allowStacking: promotion.allowStacking,
    usageLimit: String(promotion.usageLimit ?? ''),
    perCustomerLimit: String(promotion.perCustomerLimit ?? ''),
  };
}

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}

function Field({ id, label, error, required = false, children }: FieldProps) {
  return (
    <div className="promotion-field">
      <label htmlFor={id}>
        {label}
        {required ? <RequiredMark /> : null}
      </label>
      {children}
      {error ? (
        <p className="promotion-field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function PromotionPicker({
  id,
  options,
  selected,
  placeholder,
  searchLabel,
  selectAll,
  onChange,
}: {
  id: string;
  options: PromotionOption[];
  selected: string[];
  placeholder: string;
  searchLabel: string;
  selectAll?: boolean;
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const selectedOptions = options.filter((option) => selected.includes(option.id));
  const results = options.filter(({ name }) =>
    name.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')),
  );
  const resultIds = results.map(({ id }) => id);
  const allSelected = resultIds.length > 0 && resultIds.every((id) => selected.includes(id));

  function toggle(ids: string[], checked: boolean) {
    onChange(
      checked ? [...new Set([...selected, ...ids])] : selected.filter((id) => !ids.includes(id)),
    );
  }

  return (
    <div className="promotion-picker">
      <div className="promotion-picker-trigger">
        {selectedOptions.map(({ id: optionId, name }) => (
          <button
            aria-label={`Bỏ chọn ${name}`}
            className="promotion-picker-chip"
            key={optionId}
            onClick={() => toggle([optionId], false)}
            type="button"
          >
            <span>{name}</span>
            <X aria-hidden size={13} />
          </button>
        ))}
        <button
          aria-controls={`${id}-options`}
          aria-expanded={open}
          className="promotion-picker-toggle"
          id={id}
          onClick={() => setOpen(!open)}
          type="button"
        >
          {selectedOptions.length ? (
            <span className="sr-only">{placeholder}</span>
          ) : (
            <span>{placeholder}</span>
          )}
          <ChevronsUpDown aria-hidden size={15} />
        </button>
      </div>
      <div className="promotion-picker-menu" hidden={!open} id={`${id}-options`}>
        <SearchList
          ariaLabel={searchLabel}
          header={
            selectAll && resultIds.length ? (
              <button className="btn" onClick={() => toggle(resultIds, !allSelected)} type="button">
                <Check aria-hidden="true" size={15} />
                {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
              </button>
            ) : undefined
          }
          isItemSelected={(option) => selected.includes(option.id)}
          items={results}
          multiple
          onChange={setSearch}
          onSelect={(option) => toggle([option.id], !selected.includes(option.id))}
          placeholder={searchLabel}
          renderItem={(option) => (
            <>
              <Check
                aria-hidden="true"
                className={
                  selected.includes(option.id) ? 'shrink-0 text-primary' : 'shrink-0 opacity-0'
                }
                size={15}
              />
              <span>{option.name}</span>
            </>
          )}
          showResults={open}
          value={search}
        />
      </div>
    </div>
  );
}

export function PromotionForm({
  branches,
  fixedBranch,
  categories,
  products,
  promotion,
  onCancel,
  onSaved,
}: PromotionFormProps) {
  const create = useCreatePromotionMutation();
  const update = useUpdatePromotionMutation();
  const mutation = promotion ? update : create;
  const formValues = promotion ? initialValues(promotion) : defaultValues;
  const initial = fixedBranch
    ? { ...formValues, allBranches: false, branchIds: [fixedBranch.id] }
    : formValues;
  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<PromotionInput, unknown, PromotionFormValue>({
    resolver: zodResolver(promotionSchema),
    defaultValues: initial,
  });
  const discountType = watch('discountType');
  const allBranches = watch('allBranches');
  const scope = watch('scope');

  const submit = handleSubmit((value) => {
    const input = promotionPayload(value);

    if (promotion) {
      if (value.startDate === initial.startDate) {
        input.startAt = promotion.startAt;
      }

      if (value.endDate === initial.endDate) {
        input.endAt = promotion.endAt;
      }

      update.mutate({ id: promotion.id, input }, { onSuccess: onSaved });
    } else {
      create.mutate(input, { onSuccess: onSaved });
    }
  });

  return (
    <form className="promotion-form" onSubmit={(event) => void submit(event)}>
      <div className="promotion-form-fields">
        <Field id="promotion-name" label="Tên chương trình" error={errors.name?.message} required>
          <Input
            aria-describedby={errors.name ? 'promotion-name-error' : undefined}
            id="promotion-name"
            placeholder="VD: Giảm giá mùa hè"
            {...register('name')}
          />
        </Field>

        <Field id="promotion-description" label="Mô tả" error={errors.description?.message}>
          <Textarea
            aria-describedby={errors.description ? 'promotion-description-error' : undefined}
            id="promotion-description"
            placeholder="Nhập mô tả chương trình"
            {...register('description')}
          />
        </Field>

        <div className="promotion-form-grid">
          <Field
            id="promotion-type"
            label="Loại giảm giá"
            error={errors.discountType?.message}
            required
          >
            <Select id="promotion-type" {...register('discountType')}>
              <option value="PERCENTAGE">Giảm theo %</option>
              <option value="FIXED_AMOUNT">Giảm theo số tiền</option>
            </Select>
          </Field>
          <Field
            id="promotion-value"
            label={discountType === 'PERCENTAGE' ? 'Giá trị giảm (%)' : 'Giá trị giảm (VND)'}
            error={errors.discountValue?.message}
            required
          >
            <Controller
              name="discountValue"
              control={control}
              render={({ field }) => (
                <div className="promotion-money-input">
                  <MoneyInput
                    className="input"
                    id="promotion-value"
                    name={field.name}
                    ref={field.ref}
                    value={field.value ?? ''}
                    onBlur={field.onBlur}
                    onValueChange={field.onChange}
                    grouping={discountType !== 'PERCENTAGE'}
                  />
                  <span aria-hidden="true">{discountType === 'PERCENTAGE' ? '%' : 'đ'}</span>
                </div>
              )}
            />
          </Field>
        </div>

        {discountType === 'PERCENTAGE' ? (
          <Field
            id="promotion-maximum"
            label="Mức giảm tối đa (VND, để trống nếu không giới hạn)"
            error={errors.maxDiscountAmount?.message}
          >
            <Controller
              name="maxDiscountAmount"
              control={control}
              render={({ field }) => (
                <div className="promotion-money-input">
                  <MoneyInput
                    className="input"
                    id="promotion-maximum"
                    name={field.name}
                    ref={field.ref}
                    value={field.value ?? ''}
                    onBlur={field.onBlur}
                    onValueChange={field.onChange}
                    placeholder="Không giới hạn"
                  />
                  <span aria-hidden="true">đ</span>
                </div>
              )}
            />
          </Field>
        ) : null}

        <div className="promotion-form-grid">
          <Field
            id="promotion-minimum"
            label="Giá trị đơn tối thiểu (VND)"
            error={errors.minOrderAmount?.message}
          >
            <Controller
              name="minOrderAmount"
              control={control}
              render={({ field }) => (
                <div className="promotion-money-input">
                  <MoneyInput
                    className="input"
                    id="promotion-minimum"
                    name={field.name}
                    ref={field.ref}
                    value={field.value ?? ''}
                    onBlur={field.onBlur}
                    onValueChange={field.onChange}
                  />
                  <span aria-hidden="true">đ</span>
                </div>
              )}
            />
          </Field>
          <div className="promotion-field">
            <span className="promotion-field-label">Áp dụng cho chi nhánh</span>
            {fixedBranch ? (
              <Select aria-label="Chi nhánh áp dụng" disabled value={fixedBranch.id}>
                <option value={fixedBranch.id}>{fixedBranch.name}</option>
              </Select>
            ) : (
              <label className="promotion-switch-row" htmlFor="promotion-all-branches">
                <span>{allBranches ? 'Toàn hệ thống' : 'Theo chi nhánh'}</span>
                <input id="promotion-all-branches" type="checkbox" {...register('allBranches')} />
                <span aria-hidden="true" className="promotion-switch" />
              </label>
            )}
          </div>
        </div>

        {!fixedBranch && !allBranches ? (
          <Field
            id="promotion-branches"
            label="Chi nhánh áp dụng"
            error={errors.branchIds?.message}
            required
          >
            <PromotionPicker
              id="promotion-branches"
              options={branches}
              selected={watch('branchIds')}
              placeholder="Chọn chi nhánh…"
              searchLabel="Tìm chi nhánh…"
              onChange={(ids) => setValue('branchIds', ids, { shouldValidate: true })}
            />
          </Field>
        ) : null}

        <Field id="promotion-scope" label="Phạm vi áp dụng" error={errors.scope?.message} required>
          <Select id="promotion-scope" {...register('scope')}>
            <option value="CATEGORY">Theo danh mục</option>
            <option value="PRODUCT">Theo sản phẩm</option>
            {promotion?.scope === 'ALL' ? <option value="ALL">Tất cả sản phẩm</option> : null}
          </Select>
        </Field>

        {scope !== 'ALL' ? (
          <Field
            id="promotion-targets"
            label={scope === 'CATEGORY' ? 'Danh mục áp dụng' : 'Sản phẩm áp dụng'}
            error={scope === 'CATEGORY' ? errors.categoryIds?.message : errors.productIds?.message}
            required
          >
            <PromotionPicker
              key={scope}
              id="promotion-targets"
              options={scope === 'CATEGORY' ? categories : products}
              selected={watch(scope === 'CATEGORY' ? 'categoryIds' : 'productIds')}
              placeholder={scope === 'CATEGORY' ? 'Chọn danh mục…' : 'Chọn sản phẩm…'}
              searchLabel={scope === 'CATEGORY' ? 'Tìm danh mục…' : 'Tìm sản phẩm…'}
              selectAll
              onChange={(ids) =>
                setValue(scope === 'CATEGORY' ? 'categoryIds' : 'productIds', ids, {
                  shouldValidate: true,
                })
              }
            />
          </Field>
        ) : null}

        <div className="promotion-form-grid">
          <Field
            id="promotion-start"
            label="Ngày bắt đầu"
            error={errors.startDate?.message}
            required
          >
            <Input id="promotion-start" type="date" {...register('startDate')} />
          </Field>
          <Field id="promotion-end" label="Ngày kết thúc" error={errors.endDate?.message} required>
            <Input id="promotion-end" type="date" {...register('endDate')} />
          </Field>
        </div>

        <label className="promotion-switch-row promotion-stacking" htmlFor="promotion-stacking">
          <span>Cho phép cộng dồn</span>
          <input id="promotion-stacking" type="checkbox" {...register('allowStacking')} />
          <span aria-hidden="true" className="promotion-switch" />
        </label>

        <div className="promotion-form-grid promotion-limit-grid">
          <Field
            id="promotion-usage-limit"
            label="Giới hạn lượt dùng (để trống nếu không giới hạn)"
            error={errors.usageLimit?.message}
          >
            <Input
              id="promotion-usage-limit"
              min="1"
              placeholder="Không giới hạn"
              type="number"
              {...register('usageLimit')}
            />
          </Field>
          <Field
            id="promotion-customer-limit"
            label="Giới hạn lượt dùng / khách hàng"
            error={errors.perCustomerLimit?.message}
          >
            <Input
              id="promotion-customer-limit"
              min="1"
              placeholder="Không giới hạn"
              type="number"
              {...register('perCustomerLimit')}
            />
          </Field>
        </div>

        <MutationError error={mutation.error} />
      </div>

      <div className="promotion-modal-footer">
        <Button
          className="promotion-cancel-button"
          disabled={mutation.isPending}
          onClick={onCancel}
        >
          Hủy
        </Button>
        <Button className="promotion-submit-button" disabled={mutation.isPending} type="submit">
          {mutation.isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : !promotion ? (
            <Plus aria-hidden="true" />
          ) : null}
          {promotion ? 'Lưu thay đổi' : 'Thêm khuyến mãi'}
        </Button>
      </div>
    </form>
  );
}
