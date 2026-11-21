'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle, Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toCustomerFormValues, toCustomerUpdatePayload } from '../crm.mapper';
import { useCreateCustomerMutation, useUpdateCustomerMutation } from '../crm.queries';
import { customerSchema, type CustomerInput, type CustomerPayload } from '../crm.schema';
import type { Customer } from '../crm.types';
import { FormField } from './form-field';
import { MutationError } from './mutation-error';

interface CustomerFormProps {
  customer?: Customer | null;
  onCancel: () => void;
  onSuccess: (customer: Customer) => void;
}

export function CustomerForm({ customer, onCancel, onSuccess }: CustomerFormProps) {
  const createMutation = useCreateCustomerMutation();
  const updateMutation = useUpdateCustomerMutation(customer?.id ?? '');
  const mutation = customer ? updateMutation : createMutation;
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<CustomerInput, unknown, CustomerPayload>({
    defaultValues: toCustomerFormValues(customer),
    resolver: zodResolver(customerSchema),
  });
  const onSubmit = (input: CustomerPayload) => {
    if (customer) {
      updateMutation.mutate(toCustomerUpdatePayload(input), { onSuccess });

      return;
    }

    createMutation.mutate(input, { onSuccess });
  };

  return (
    <form
      className="customer-form"
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <MutationError error={mutation.error} />
      <fieldset disabled={mutation.isPending}>
        <FormField error={errors.name?.message} id="name" label="Họ và tên" required>
          <Input
            autoFocus
            aria-invalid={Boolean(errors.name)}
            aria-describedby="name-error"
            id="name"
            placeholder="Nhập họ và tên"
            {...register('name')}
          />
        </FormField>
        <div className="customer-form-pair">
          <FormField error={errors.code?.message} id="code" label="Mã khách hàng">
            <Input
              aria-describedby="code-error"
              aria-invalid={Boolean(errors.code)}
              disabled={Boolean(customer)}
              hidden={!Boolean(customer)}
              id="code"
              placeholder="Để trống để tự sinh mã"
              {...register('code')}
            />
          </FormField>
          <FormField error={errors.phone?.message} id="phone" label="Số điện thoại">
            <Input
              aria-describedby="phone-error"
              aria-invalid={Boolean(errors.phone)}
              id="phone"
              type="tel"
              placeholder="VD: 0901234567"
              {...register('phone')}
            />
          </FormField>
        </div>
        <FormField error={errors.email?.message} id="email" label="Email">
          <Input
            aria-describedby="email-error"
            aria-invalid={Boolean(errors.email)}
            id="email"
            type="email"
            placeholder="VD: khach@example.com"
            {...register('email')}
          />
        </FormField>
        <div className="customer-form-pair">
          <FormField error={errors.gender?.message} id="gender" label="Giới tính">
            <Select id="gender" {...register('gender')}>
              <option value="">Chưa xác định</option>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </Select>
          </FormField>
          <FormField error={errors.birthDate?.message} id="birthDate" label="Ngày sinh">
            <Input
              id="birthDate"
              type="date"
              aria-invalid={Boolean(errors.birthDate)}
              aria-describedby="birthDate-error"
              max={new Date().toLocaleDateString('en-CA')}
              {...register('birthDate')}
            />
          </FormField>
        </div>
        <FormField error={errors.address?.message} id="address" label="Địa chỉ">
          <Input
            aria-describedby="address-error"
            aria-invalid={Boolean(errors.address)}
            id="address"
            placeholder="Nhập địa chỉ"
            {...register('address')}
          />
        </FormField>
      </fieldset>
      <div className="customer-form-actions">
        <Button
          className="customer-button customer-button-secondary"
          disabled={mutation.isPending}
          onClick={onCancel}
        >
          Hủy
        </Button>
        <Button className="customer-button" disabled={mutation.isPending} type="submit">
          {mutation.isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : !customer ? (
            <Plus aria-hidden="true" />
          ) : null}
          {mutation.isPending ? 'Đang lưu...' : customer ? 'Lưu thay đổi' : 'Thêm khách hàng'}
        </Button>
      </div>
    </form>
  );
}
