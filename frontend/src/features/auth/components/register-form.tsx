'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/api-error';
import { appRoutes } from '@/lib/routes';

import { register as requestRegistrationOtp, verifyRegistrationOtp } from '../auth.api';
import { LoginOtpForm } from './login-otp-form';
import { useRegisterMutation } from '../auth.queries';
import { registerSchema, type RegisterInput } from '../auth.schema';

export function RegisterForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const registerMutation = useRegisterMutation();
  const [challengeId, setChallengeId] = useState<string>();
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<RegisterInput>({
    defaultValues: {
      businessName: '',
      firstName: '',
      lastName: '',
      phone: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
    resolver: zodResolver(registerSchema),
  });
  const apiError = registerMutation.error instanceof ApiError ? registerMutation.error : null;

  const onSubmit = (input: RegisterInput) => {
    registerMutation.mutate(input, {
      onSuccess: (challenge) => setChallengeId(challenge.challengeId),
    });
  };

  const registration = registerMutation.variables;

  if (challengeId && registration) {
    return (
      <LoginOtpForm
        challengeId={challengeId}
        email={registration.email}
        onBack={() => {
          setChallengeId(undefined);
          registerMutation.reset();
        }}
        onResend={async () => {
          const challenge = await requestRegistrationOtp(registration);

          setChallengeId(challenge.challengeId);
        }}
        onVerify={(code) => verifyRegistrationOtp(challengeId, code, registration)}
        onSuccess={() => {
          const parameters = new URLSearchParams(window.location.search);
          const plan = parameters.get('plan');
          const cycle = parameters.get('cycle');

          if ((plan === 'plus' || plan === 'pro') && (cycle === 'monthly' || cycle === 'yearly')) {
            router.replace(`/account/billing?plan=${plan}&cycle=${cycle}`);

            return;
          }

          router.replace(appRoutes.dashboard);
        }}
        purpose="registration"
      />
    );
  }

  return (
    <form
      className="auth-form"
      method="post"
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      {apiError ? (
        <div className="auth-error" role="alert">
          <p className="font-medium">Không thể đăng ký</p>
          <p>{apiError.message}</p>
        </div>
      ) : null}

      <fieldset className="grid min-w-0 gap-3" disabled={registerMutation.isPending}>
        <legend className="mb-3 w-full border-b border-border pb-2 text-sm font-semibold">
          Thông tin cá nhân
        </legend>
        <div className="grid grid-cols-2 gap-3">
          <RegisterField
            autoComplete="family-name"
            error={errors.firstName?.message}
            id="firstName"
            label="Họ"
            placeholder="Nguyễn"
            register={register('firstName')}
          />
          <RegisterField
            autoComplete="given-name"
            error={errors.lastName?.message}
            id="lastName"
            label="Tên"
            placeholder="Văn A"
            register={register('lastName')}
          />
        </div>
        <RegisterField
          autoComplete="tel-national"
          error={errors.phone?.message}
          id="phone"
          label="Số điện thoại đăng nhập"
          placeholder="0912345678"
          register={register('phone')}
          type="tel"
        />
        <RegisterField
          autoComplete="email"
          error={errors.email?.message}
          id="email"
          label="Email nhận mã xác minh"
          placeholder="ten@congty.vn"
          register={register('email')}
          type="email"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="auth-field min-w-0">
            <label htmlFor="password">
              Mật khẩu
              <RequiredMark />
            </label>
            <div className="relative">
              <Input
                aria-describedby={errors.password ? 'password-error' : undefined}
                aria-invalid={Boolean(errors.password)}
                autoComplete="new-password"
                className="pr-10"
                id="password"
                placeholder="Tối thiểu 12 ký tự"
                type={showPassword ? 'text' : 'password'}
                {...register('password')}
              />
              <button
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="auth-password-toggle"
                onClick={() => setShowPassword((current) => !current)}
                type="button"
              >
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </button>
            </div>
            {errors.password ? <p id="password-error">{errors.password.message}</p> : null}
          </div>
          <RegisterField
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            id="confirmPassword"
            label="Xác nhận mật khẩu"
            placeholder="Nhập lại mật khẩu"
            register={register('confirmPassword')}
            type="password"
          />
        </div>
      </fieldset>

      <fieldset className="grid min-w-0 gap-3" disabled={registerMutation.isPending}>
        <legend className="mb-3 w-full border-b border-border pb-2 text-sm font-semibold">
          Thông tin cửa hàng / doanh nghiệp
        </legend>
        <RegisterField
          autoComplete="organization"
          error={errors.businessName?.message}
          id="businessName"
          label="Tên cửa hàng"
          placeholder="iKiot Store"
          register={register('businessName')}
        />
      </fieldset>

      <div className="grid gap-4">
        <Button disabled={registerMutation.isPending} type="submit">
          {registerMutation.isPending ? (
            <>
              <LoaderCircle aria-hidden="true" className="mr-2 size-4 animate-spin" />
              Đang gửi mã xác minh...
            </>
          ) : (
            'Tiếp tục & nhận mã OTP'
          )}
        </Button>
        <p className="auth-switch">
          Đã có tài khoản? <Link href={appRoutes.login}>Đăng nhập ngay</Link>
        </p>
      </div>
    </form>
  );
}

interface RegisterFieldProps {
  autoComplete: string;
  error?: string;
  id: string;
  label: string;
  placeholder: string;
  register: UseFormRegisterReturn;
  type?: string;
}

function RegisterField({
  autoComplete,
  error,
  id,
  label,
  placeholder,
  register,
  type = 'text',
}: RegisterFieldProps) {
  return (
    <div className="auth-field min-w-0">
      <label htmlFor={id}>
        {label}
        <RequiredMark />
      </label>
      <Input
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={Boolean(error)}
        autoComplete={autoComplete}
        id={id}
        placeholder={placeholder}
        type={type}
        {...register}
      />
      {error ? <p id={`${id}-error`}>{error}</p> : null}
    </div>
  );
}
