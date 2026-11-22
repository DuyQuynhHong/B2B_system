'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle, Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { MutationError } from '@/features/crm/components/mutation-error';

import { useCreatePromotionMutation } from '../promotions.queries';
import {
  promotionPayload,
  promotionSchema,
  type PromotionFormValue,
  type PromotionInput,
} from '../promotions.schema';
import type { PromotionOption } from '../promotions.types';

interface PromotionFormProps {
  branches: PromotionOption[];
  categories: PromotionOption[];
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
  categoryId: '',
  startDate: '',
  endDate: '',
  allowStacking: false,
  usageLimit: '',
  perCustomerLimit: '',
};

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
        {required ? <span aria-hidden="true">*</span> : null}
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

function MoneyInput({
  id,
  suffix,
  ...props
}: React.ComponentProps<typeof Input> & { suffix: string }) {
  return (
    <div className="promotion-money-input">
      <Input id={id} inputMode="decimal" {...props} />
      <span aria-hidden="true">{suffix}</span>
    </div>
  );
}

export function PromotionForm({ branches, categories, onCancel, onSaved }: PromotionFormProps) {
  const mutation = useCreatePromotionMutation();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<PromotionInput, unknown, PromotionFormValue>({
    resolver: zodResolver(promotionSchema),
    defaultValues,
  });
  const discountType = watch('discountType');
  const allBranches = watch('allBranches');
  const scope = watch('scope');

  const submit = handleSubmit(async (value) => {
    await mutation.mutateAsync(promotionPayload(value));
    onSaved();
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
          <Field id="promotion-type" label="Loại giảm giá" error={errors.discountType?.message}>
            <Select id="promotion-type" {...register('discountType')}>
              <option value="PERCENTAGE">Giảm theo %</option>
              <option value="FIXED_AMOUNT">Giảm theo số tiền</option>
            </Select>
          </Field>
          <Field
            id="promotion-value"
            label={discountType === 'PERCENTAGE' ? 'Giá trị giảm (%)' : 'Giá trị giảm (VND)'}
            error={errors.discountValue?.message}
          >
            <MoneyInput
              aria-describedby={errors.discountValue ? 'promotion-value-error' : undefined}
              id="promotion-value"
              min="0"
              step="0.01"
              suffix={discountType === 'PERCENTAGE' ? '%' : 'đ'}
              type="number"
              {...register('discountValue')}
            />
          </Field>
        </div>

        {discountType === 'PERCENTAGE' ? (
          <Field
            id="promotion-maximum"
            label="Mức giảm tối đa (VND, để trống nếu không giới hạn)"
            error={errors.maxDiscountAmount?.message}
          >
            <MoneyInput
              aria-describedby={errors.maxDiscountAmount ? 'promotion-maximum-error' : undefined}
              id="promotion-maximum"
              min="0"
              placeholder="Không giới hạn"
              suffix="đ"
              type="number"
              {...register('maxDiscountAmount')}
            />
          </Field>
        ) : null}

        <div className="promotion-form-grid">
          <Field
            id="promotion-minimum"
            label="Giá trị đơn tối thiểu (VND)"
            error={errors.minOrderAmount?.message}
          >
            <MoneyInput
              aria-describedby={errors.minOrderAmount ? 'promotion-minimum-error' : undefined}
              id="promotion-minimum"
              min="0"
              suffix="đ"
              type="number"
              {...register('minOrderAmount')}
            />
          </Field>
          <div className="promotion-field">
            <span className="promotion-field-label">Áp dụng cho chi nhánh</span>
            <label className="promotion-switch-row" htmlFor="promotion-all-branches">
              <span>{allBranches ? 'Toàn hệ thống' : 'Theo chi nhánh'}</span>
              <input id="promotion-all-branches" type="checkbox" {...register('allBranches')} />
              <span aria-hidden="true" className="promotion-switch" />
            </label>
          </div>
        </div>

        {!allBranches ? (
          <Field
            id="promotion-branches"
            label="Chi nhánh áp dụng"
            error={errors.branchIds?.message}
          >
            <div className="promotion-branch-options">
              {branches.map((branch) => (
                <label key={branch.id}>
                  <input type="checkbox" value={branch.id} {...register('branchIds')} />
                  <span>{branch.name}</span>
                </label>
              ))}
            </div>
          </Field>
        ) : null}

        <Field id="promotion-scope" label="Phạm vi áp dụng" error={errors.scope?.message}>
          <Select id="promotion-scope" {...register('scope')}>
            <option value="CATEGORY">Theo danh mục</option>
            <option value="ALL">Tất cả sản phẩm</option>
          </Select>
        </Field>

        {scope === 'CATEGORY' ? (
          <Field
            id="promotion-category"
            label="Danh mục áp dụng"
            error={errors.categoryId?.message}
          >
            <Select id="promotion-category" {...register('categoryId')}>
              <option value="">Chọn danh mục...</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        <div className="promotion-form-grid">
          <Field id="promotion-start" label="Ngày bắt đầu" error={errors.startDate?.message}>
            <Input id="promotion-start" type="date" {...register('startDate')} />
          </Field>
          <Field id="promotion-end" label="Ngày kết thúc" error={errors.endDate?.message}>
            <Input id="promotion-end" type="date" {...register('endDate')} />
          </Field>
        </div>

        <label className="promotion-switch-row promotion-stacking" htmlFor="promotion-stacking">
          <span>Cho phép cộng dồn</span>
          <input id="promotion-stacking" type="checkbox" {...register('allowStacking')} />
          <span aria-hidden="true" className="promotion-switch" />
        </label>

        <div className="promotion-form-grid">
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
          ) : (
            <Plus aria-hidden="true" />
          )}
          Thêm khuyến mãi
        </Button>
      </div>
    </form>
  );
}
