export interface Resource {
  model: string;
  fields: string[];
  required: string[];
}

export const RESOURCES: Record<string, Resource> = {
  Role: {
    model: 'Role',
    fields: ['code', 'name', 'description'],
    required: ['name'],
  },
  User: {
    model: 'User',
    fields: [
      'username',
      'fullName',
      'firstName',
      'lastName',
      'email',
      'phone',
      'roleId',
      'branchId',
      'warehouseId',
      'hireDate',
      'dob',
      'address',
      'gender',
    ],
    required: ['username', 'fullName', 'firstName', 'lastName', 'roleId', 'hireDate'],
  },
  EmployeeSchedule: {
    model: 'EmployeeSchedule',
    fields: ['userId', 'branchId', 'workDate', 'startsAt', 'endsAt', 'status', 'note'],
    required: ['userId', 'branchId', 'workDate', 'startsAt', 'endsAt'],
  },
  Holiday: {
    model: 'Holiday',
    fields: ['name', 'holidayDate', 'description'],
    required: ['name', 'holidayDate'],
  },
  Branch: { model: 'Branch', fields: ['code', 'name', 'address', 'phone'], required: ['name'] },
  Warehouse: {
    model: 'Warehouse',
    fields: ['code', 'name', 'address', 'branchId'],
    required: ['name'],
  },
  ProductCategory: {
    model: 'ProductCategory',
    fields: ['name', 'description'],
    required: ['name'],
  },
  Brand: { model: 'Brand', fields: ['name', 'description'], required: ['name'] },
  Product: {
    model: 'Product',
    fields: [
      'code',
      'sku',
      'barcode',
      'name',
      'unit',
      'purchasePrice',
      'sellingPrice',
      'taxRate',
      'warrantyMonths',
      'description',
      'imageUrl',
      'categoryId',
      'brandId',
      'attributes',
    ],
    required: ['name', 'unit'],
  },
  Combo: {
    model: 'Combo',
    fields: ['code', 'name', 'sellingPrice', 'description', 'imageUrl'],
    required: ['name', 'sellingPrice'],
  },
  Supplier: {
    model: 'Supplier',
    fields: ['code', 'name', 'taxCode', 'phone', 'email', 'address'],
    required: ['name'],
  },
  Customer: {
    model: 'Customer',
    fields: ['code', 'name', 'phone', 'email', 'address', 'gender', 'birthDate'],
    required: ['name'],
  },
  Promotion: {
    model: 'Promotion',
    fields: [
      'code',
      'name',
      'discountType',
      'discountValue',
      'maxDiscountAmount',
      'minOrderAmount',
      'scope',
      'branchId',
      'categoryId',
      'allowStacking',
      'usageLimit',
      'perCustomerLimit',
      'startAt',
      'endAt',
      'description',
    ],
    required: ['name', 'discountType', 'discountValue', 'startAt', 'endAt'],
  },
};
