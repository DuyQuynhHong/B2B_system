'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Eye, EyeOff, LoaderCircle } from 'lucide-react';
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
      username: '',
      fullName: '',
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
    <form className="auth-form" noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
      {apiError ? (
        <div className="auth-error" role="alert">
          <p className="font-medium">Không thể đăng ký</p>
          <p>{apiError.message}</p>
        </div>
      ) : null}

      <div className="auth-fields">
        <RegisterField
          error={errors.businessName?.message}
          id="businessName"
          label="Tên doanh nghiệp"
          placeholder="Tên chuỗi cửa hàng"
          register={register('businessName')}
        />
        <RegisterField
          error={errors.username?.message}
          id="username"
          label="Tên đăng nhập"
          placeholder="Tên đăng nhập quản lý"
          register={register('username')}
        />
        <RegisterField
          error={errors.fullName?.message}
          id="fullName"
          label="Họ và tên"
          placeholder="Nhập họ và tên"
          register={register('fullName')}
        />
        <RegisterField
          error={errors.phone?.message}
          id="phone"
          label="Số điện thoại"
          placeholder="Nhập số điện thoại"
          register={register('phone')}
          type="tel"
        />
        <RegisterField
          error={errors.email?.message}
          id="email"
          label="Email"
          placeholder="name@company.com"
          register={register('email')}
          type="email"
        />
        <div className="auth-field">
          <label htmlFor="password">
            Mật khẩu
            <RequiredMark />
          </label>
          <div className="relative">
            <Input
              aria-invalid={Boolean(errors.password)}
              className="pr-10"
              disabled={registerMutation.isPending}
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
          {errors.password ? <p>{errors.password.message}</p> : null}
        </div>
        <RegisterField
          error={errors.confirmPassword?.message}
          id="confirmPassword"
          label="Nhập lại mật khẩu"
          placeholder="Nhập lại mật khẩu"
          register={register('confirmPassword')}
          type="password"
        />
        <Button disabled={registerMutation.isPending} type="submit">
          {registerMutation.isPending ? (
            <>
              <LoaderCircle aria-hidden="true" className="mr-2 size-4 animate-spin" />
              Đang gửi mã xác minh...
            </>
          ) : (
            'Đăng ký'
          )}
        </Button>
      </div>

      <Link className="auth-back-link" href={appRoutes.login}>
        <ArrowLeft aria-hidden="true" />
        Quay lại đăng nhập
      </Link>
    </form>
  );
}

interface RegisterFieldProps {
  error?: string;
  id: string;
  label: string;
  placeholder: string;
  register: UseFormRegisterReturn;
  type?: string;
}

function RegisterField({
  error,
  id,
  label,
  placeholder,
  register,
  type = 'text',
}: RegisterFieldProps) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>
        {label}
        <RequiredMark />
      </label>
      <Input
        aria-invalid={Boolean(error)}
        id={id}
        placeholder={placeholder}
        type={type}
        {...register}
      />
      {error ? <p>{error}</p> : null}
    </div>
  );
}
