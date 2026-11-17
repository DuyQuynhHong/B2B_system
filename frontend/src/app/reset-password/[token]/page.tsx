import { AuthForm } from '@/components/auth-form';

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return <AuthForm mode="reset" token={token} />;
}
