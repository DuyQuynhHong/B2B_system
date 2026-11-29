import type { StreamableFile } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import { ProductRecordResponse } from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  ProductRecordResponse as CreateProductResponse,
  ProductRecordResponse as GetProductResponse,
  InventoryRecordResponse as ListProductStockByWarehouseResponse,
  InventoryTransactionRecordResponse as ListProductStockHistoryResponse,
  ProductRecordResponse as LookupProductResponse,
  ProductRecordResponse as UpdateProductResponse,
  ProductRecordResponse as UpdateProductStatusResponse,
  ProductImageRecordResponse as UploadProductImageResponse,
} from '../../../common/responses/entities.response.js';

export {
  DeletedResponse as DeleteProductImageResponse,
  ProductStockResponse as GetProductStockResponse,
  ImportProductsResultResponse as ImportProductsResponse,
  BranchStockResponse as ListProductStockByBranchResponse,
} from '../../../common/responses/operations.response.js';

export class ListProductsResponse extends ProductRecordResponse {
  @ApiProperty({ type: 'string' })
  stock!: string;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  averageCost?: string | null;
}

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportProductsResponse = StreamableFile;

export type LookupProductOutput = PaginatedResponse<Entity.ProductRecordResponse>;

export type ImportProductsOutput = SuccessResponse<Contract.ImportProductsResultResponse>;

export type ExportProductsOutput = ExportProductsResponse;

export type ListProductsOutput = PaginatedResponse<ListProductsResponse>;

export type CreateProductOutput = SuccessResponse<Entity.ProductRecordResponse>;

export type ListProductStockByWarehouseOutput = PaginatedResponse<Entity.InventoryRecordResponse>;

export type ListProductStockByBranchOutput = SuccessResponse<Contract.BranchStockResponse[]>;

export type ListProductStockHistoryOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type UpdateProductStatusOutput = SuccessResponse<Entity.ProductRecordResponse>;

export type UploadProductImageOutput = SuccessResponse<Entity.ProductImageRecordResponse>;

export type GetProductStockOutput = SuccessResponse<Contract.ProductStockResponse>;

export type GetProductOutput = SuccessResponse<Entity.ProductRecordResponse>;

export type UpdateProductOutput = SuccessResponse<Entity.ProductRecordResponse>;

export type DeleteProductImageOutput = SuccessResponse<Contract.DeletedResponse>;
