'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

import { useAddressMutation, useContactMutation, usePositionsQuery } from '../crm.queries';
import {
  addressSchema,
  contactSchema,
  type AddressInput,
  type AddressPayload,
  type ContactInput,
  type ContactPayload,
} from '../crm.schema';
import type { CustomerAddress, CustomerContact } from '../crm.types';
import { FormField } from './form-field';
import { MutationError } from './mutation-error';

export function ContactForm({
  customerId,
  contact,
  onClose,
}: {
  customerId: string;
  contact?: CustomerContact | null;
  onClose: () => void;
}) {
  const mutation = useContactMutation(customerId);
  const positionsQuery = usePositionsQuery({ page: 1, limit: 100 });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ContactInput, unknown, ContactPayload>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: contact?.name ?? '',
      phone: contact?.phone ?? '',
      email: contact?.email ?? '',
      positionId: contact?.position?.id ?? '',
      isPrimary: contact?.isPrimary ?? false,
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) =>
        void handleSubmit((input) =>
          mutation.mutate({ id: contact?.id, input }, { onSuccess: onClose }),
        )(event)
      }
    >
      <MutationError error={mutation.error} />
      <FormField id="contact-name" label="Họ và tên" required error={errors.name?.message}>
        <Input id="contact-name" {...register('name')} />
      </FormField>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <FormField id="contact-phone" label="Số điện thoại" error={errors.phone?.message}>
          <Input id="contact-phone" {...register('phone')} />
        </FormField>
        <FormField id="contact-email" label="Email" error={errors.email?.message}>
          <Input id="contact-email" type="email" {...register('email')} />
        </FormField>
      </div>
      <FormField id="contact-position" label="Chức vụ">
        <Select id="contact-position" {...register('positionId')}>
          <option value="">Chưa có chức vụ</option>
          {positionsQuery.data?.data.map((position) => (
            <option key={position.id} value={position.id}>
              {position.name}
            </option>
          ))}
        </Select>
      </FormField>
      <label className="flex items-center gap-3 text-sm text-foreground">
        <input
          className="size-4 rounded border-border-strong"
          type="checkbox"
          {...register('isPrimary')}
        />
        Đặt làm người liên hệ chính
      </label>
      <FormActions isPending={mutation.isPending} onCancel={onClose} />
    </form>
  );
}

export function AddressForm({
  customerId,
  address,
  onClose,
}: {
  customerId: string;
  address?: CustomerAddress | null;
  onClose: () => void;
}) {
  const mutation = useAddressMutation(customerId);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AddressInput, unknown, AddressPayload>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      address: address?.address ?? '',
      province: address?.province ?? '',
      district: address?.district ?? '',
      ward: address?.ward ?? '',
      isDefault: address?.isDefault ?? false,
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) =>
        void handleSubmit((input) =>
          mutation.mutate({ id: address?.id, input }, { onSuccess: onClose }),
        )(event)
      }
    >
      <MutationError error={mutation.error} />
      <FormField id="address" label="Địa chỉ" required error={errors.address?.message}>
        <Textarea id="address" {...register('address')} />
      </FormField>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <FormField id="province" label="Tỉnh / Thành phố" error={errors.province?.message}>
          <Input id="province" {...register('province')} />
        </FormField>
        <FormField id="district" label="Quận / Huyện" error={errors.district?.message}>
          <Input id="district" {...register('district')} />
        </FormField>
      </div>
      <FormField id="ward" label="Phường / Xã" error={errors.ward?.message}>
        <Input id="ward" {...register('ward')} />
      </FormField>
      <label className="flex items-center gap-3 text-sm text-foreground">
        <input
          className="size-4 rounded border-border-strong"
          type="checkbox"
          {...register('isDefault')}
        />
        Đặt làm địa chỉ mặc định
      </label>
      <FormActions isPending={mutation.isPending} onCancel={onClose} />
    </form>
  );
}

function FormActions({ isPending, onCancel }: { isPending: boolean; onCancel: () => void }) {
  return (
    <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
      <Button
        className="border border-border-strong bg-surface text-foreground hover:bg-surface-hover sm:w-auto"
        disabled={isPending}
        onClick={onCancel}
      >
        Hủy
      </Button>
      <Button className="sm:w-auto" disabled={isPending} type="submit">
        {isPending ? (
          <>
            <LoaderCircle className="mr-2 size-4 animate-spin motion-reduce:animate-none" />
            Đang lưu...
          </>
        ) : (
          'Lưu'
        )}
      </Button>
    </div>
  );
}
