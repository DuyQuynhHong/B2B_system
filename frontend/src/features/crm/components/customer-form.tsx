'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

import { toCustomerFormValues, toCustomerUpdatePayload } from '../crm.mapper';
import {
  useCreateCustomerMutation,
  useGroupsQuery,
  useUpdateCustomerMutation,
} from '../crm.queries';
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
  const groupsQuery = useGroupsQuery({ page: 1, limit: 100 });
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
    <form className="space-y-5" noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
      <MutationError error={mutation.error} />

      <div className="grid gap-x-4 sm:grid-cols-2">
        <FormField error={errors.code?.message} id="code" label="Mã khách hàng" required>
          <Input
            aria-describedby="code-error"
            aria-invalid={Boolean(errors.code)}
            disabled={Boolean(customer) || mutation.isPending}
            id="code"
            {...register('code')}
          />
        </FormField>
        <FormField error={errors.taxCode?.message} id="taxCode" label="Mã số thuế">
          <Input
            aria-describedby="taxCode-error"
            aria-invalid={Boolean(errors.taxCode)}
            disabled={mutation.isPending}
            id="taxCode"
            {...register('taxCode')}
          />
        </FormField>
      </div>

      <FormField error={errors.name?.message} id="name" label="Tên khách hàng" required>
        <Input
          aria-describedby="name-error"
          aria-invalid={Boolean(errors.name)}
          disabled={mutation.isPending}
          id="name"
          {...register('name')}
        />
      </FormField>

      <div className="grid gap-x-4 sm:grid-cols-2">
        <FormField error={errors.email?.message} id="email" label="Email">
          <Input
            aria-describedby="email-error"
            aria-invalid={Boolean(errors.email)}
            disabled={mutation.isPending}
            id="email"
            type="email"
            {...register('email')}
          />
        </FormField>
        <FormField error={errors.phone?.message} id="phone" label="Số điện thoại">
          <Input
            aria-describedby="phone-error"
            aria-invalid={Boolean(errors.phone)}
            disabled={mutation.isPending}
            id="phone"
            {...register('phone')}
          />
        </FormField>
      </div>

      <FormField id="customerGroupId" label="Nhóm khách hàng">
        <Select disabled={mutation.isPending} id="customerGroupId" {...register('customerGroupId')}>
          <option value="">Chưa phân nhóm</option>
          {groupsQuery.data?.data.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </Select>
      </FormField>

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
        <Button
          className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 sm:w-auto"
          disabled={mutation.isPending}
          onClick={onCancel}
        >
          Hủy
        </Button>
        <Button className="sm:w-auto" disabled={mutation.isPending} type="submit">
          {mutation.isPending ? (
            <>
              <LoaderCircle className="mr-2 size-4 animate-spin motion-reduce:animate-none" />
              Đang lưu...
            </>
          ) : customer ? (
            'Lưu thay đổi'
          ) : (
            'Tạo khách hàng'
          )}
        </Button>
      </div>
    </form>
  );
}
