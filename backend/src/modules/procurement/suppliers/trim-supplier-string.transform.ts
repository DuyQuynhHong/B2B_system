export const trimSupplierString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
