import { Injectable } from '@nestjs/common';
import { PricingResolveService } from '../../pricing/resolve/pricing-resolve.service.js';
import { calculateSales } from './sales-calculation.js';
import type { PricedItemDto } from './sales.dto.js';
import type { SalesTx } from './sales-references.js';

@Injectable()
export class SalesPricingService {
  constructor(private readonly pricing: PricingResolveService) {}

  async calculate(
    tx: SalesTx,
    customerId: string,
    items: (PricedItemDto & { unitPrice?: string })[],
    effectiveOn: Date,
  ) {
    const resolved = await this.pricing.resolve({ customerId, items }, tx, effectiveOn);
    const byId = new Map(resolved.items.map((item) => [item.productId, item.finalUnitPrice]));

    // Pricing policies are reflected in unitPrice. Any explicit line discount is additional.
    return calculateSales(
      items.map((item) => ({
        ...item,
        unitPrice: item.unitPrice ?? byId.get(item.productId.toLowerCase())!,
      })),
    );
  }
}
