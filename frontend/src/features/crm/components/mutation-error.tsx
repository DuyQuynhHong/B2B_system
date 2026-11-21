import { ApiError } from '@/lib/api/api-error';

interface MutationErrorProps {
  error: Error | null;
}

export function MutationError({ error }: MutationErrorProps) {
  if (!error) {
    return null;
  }

  const message =
    error instanceof ApiError ? error.message : 'Không thể xử lý yêu cầu. Vui lòng thử lại.';

  return (
    <div
      className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
      role="alert"
    >
      <p className="font-medium">Yêu cầu chưa được lưu</p>
      <p className="mt-1 text-red-600">{message}</p>
      {error instanceof ApiError && error.details.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {error.details.map((detail, index) => (
            <li key={`${index}-${detail}`}>{detail}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
