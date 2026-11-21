interface ErrorBlockProps {
  message: string;
}

export function ErrorBlock({ message }: ErrorBlockProps) {
  return (
    <div className="error-block" role="alert">
      {message}
    </div>
  );
}
