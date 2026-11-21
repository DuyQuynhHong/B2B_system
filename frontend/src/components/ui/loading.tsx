interface LoadingProps {
  label?: string;
}

export function Loading({ label = 'Đang tải...' }: LoadingProps) {
  return (
    <div className="loading-block" role="status">
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
      />
      <span>{label}</span>
    </div>
  );
}
