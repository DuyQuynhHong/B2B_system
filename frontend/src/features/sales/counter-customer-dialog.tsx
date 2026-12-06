import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { useCreateCustomerMutation } from '@/features/crm/crm.queries';
import { customerSchema } from '@/features/crm/crm.schema';
import type { Customer } from '@/features/crm/crm.types';

import styles from './counter-sale.module.css';

const genders = [
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'OTHER', label: 'Khác' },
];

export function CounterCustomerDialog({
  branchId,
  onClose,
  onCreated,
  onGuest,
}: {
  branchId: string;
  onClose: () => void;
  onCreated: (customer: Customer) => void;
  onGuest: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const createCustomer = useCreateCustomerMutation();
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    const element = dialog.current;

    element?.showModal();

    return () => element?.close();
  }, []);

  return (
    <dialog
      aria-labelledby={titleId}
      className={styles.customerDialog}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();

        if (!createCustomer.isPending) {
          onClose();
        }
      }}
      onKeyDown={(event) => {
        event.stopPropagation();

        if (event.key === 'Escape') {
          event.preventDefault();

          if (!createCustomer.isPending) {
            onClose();
          }
        }
      }}
      ref={dialog}
    >
      <header>
        <h2 id={titleId}>Thêm khách hàng mới</h2>
        <button
          aria-label="Đóng"
          className={styles.iconButton}
          disabled={createCustomer.isPending}
          onClick={onClose}
          type="button"
        >
          <X aria-hidden size={17} />
        </button>
      </header>
      <p className={styles.muted}>Nhập thông tin để lưu khách hàng và gán vào hóa đơn.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();

          if (createCustomer.isPending) {
            return;
          }

          const fields = new FormData(event.currentTarget);
          const phone = String(fields.get('phone') ?? '').trim();
          const result = customerSchema.safeParse({
            name: fields.get('name'),
            phone,
            address: fields.get('address'),
            gender: fields.get('gender'),
            code: '',
            email: '',
            birthDate: '',
          });

          if (!result.success) {
            setValidationError(
              result.error.issues[0]?.message ?? 'Thông tin khách hàng chưa hợp lệ.',
            );

            return;
          }

          if (!/^\d{9,15}$/.test(phone.replace(/[+ .()-]/g, ''))) {
            setValidationError('Số điện thoại phải chứa từ 9 đến 15 chữ số.');

            return;
          }

          setValidationError('');
          createCustomer.mutate(
            { ...result.data, homeBranchId: branchId },
            { onSuccess: onCreated },
          );
        }}
      >
        <fieldset disabled={createCustomer.isPending}>
          <label className={styles.field}>
            Họ và tên *
            <input
              autoComplete="name"
              className={styles.control}
              maxLength={250}
              name="name"
              placeholder="Nguyễn Văn A"
              required
            />
          </label>
          <label className={styles.field}>
            Số điện thoại *
            <input
              autoComplete="tel"
              className={styles.control}
              maxLength={30}
              name="phone"
              placeholder="090xxxxxxx"
              required
              type="tel"
            />
          </label>
          <label className={styles.field}>
            Địa chỉ
            <input
              autoComplete="street-address"
              className={styles.control}
              maxLength={200}
              name="address"
              placeholder="123 Đường ABC, Quận X, TP. HCM"
            />
          </label>
          <fieldset className={styles.genders}>
            <legend>Giới tính</legend>
            {genders.map(({ value, label }) => (
              <label key={value}>
                <input defaultChecked={value === 'MALE'} name="gender" type="radio" value={value} />
                {label}
              </label>
            ))}
          </fieldset>
        </fieldset>
        {validationError || createCustomer.isError ? (
          <p className={styles.customerError} role="alert">
            {validationError || createCustomer.error?.message}
          </p>
        ) : null}
        <footer>
          <button
            className={styles.control}
            disabled={createCustomer.isPending}
            onClick={onGuest}
            type="button"
          >
            Dùng khách vãng lai
          </button>
          <button className={styles.saveCustomer} disabled={createCustomer.isPending} type="submit">
            {createCustomer.isPending ? 'Đang lưu…' : 'Lưu khách hàng'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
