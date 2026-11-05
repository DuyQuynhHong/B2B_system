import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PricingResolveDto } from './pricing-resolve.dto.js';
import { pricingResolveError } from './pricing-resolve.errors.js';
import { businessDate } from '../../../common/request-validation.js';

const Decimal = Prisma.Decimal.clone({ precision: 48, rounding: Prisma.Decimal.ROUND_HALF_UP });

type CalculationDecimal = InstanceType<typeof Decimal>;
const money = (value: Prisma.Decimal | CalculationDecimal | string | number) =>
  new Decimal(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

@Injectable()
export class PricingResolveService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(
    dto: PricingResolveDto,
    client: Prisma.TransactionClient = this.prisma,
    effectiveOn = businessDate(),
  ) {
    const items = dto.items.map((item) => ({
      productId: item.productId.toLowerCase(),
      quantity: new Decimal(item.quantity),
    }));
    const productIds = items.map((item) => item.productId);

    if (new Set(productIds).size !== productIds.length) {
      throw pricingResolveError('PRICING_DUPLICATE_PRODUCT');
    }

    const customer = await client.customers.findFirst({
      where: { id: dto.customerId, status: 'ACTIVE' },
      select: { id: true, customer_group_id: true },
    });

    if (!customer) {
      throw pricingResolveError('PRICING_CUSTOMER_NOT_FOUND');
    }

    const [products, priceLists, policies] = await Promise.all([
      client.products.findMany({
        where: { id: { in: productIds }, status: 'ACTIVE' },
        select: { id: true, base_price: true },
      }),
      client.price_lists.findMany({
        where: {
          status: 'ACTIVE',
          start_date: { lte: effectiveOn },
          OR: [
            { customer_id: customer.id },
            ...(customer.customer_group_id
              ? [{ customer_group_id: customer.customer_group_id }]
              : []),
            { customer_id: null, customer_group_id: null },
          ],
          AND: [{ OR: [{ end_date: null }, { end_date: { gte: effectiveOn } }] }],
        },
        select: {
          id: true,
          customer_id: true,
          customer_group_id: true,
          start_date: true,
          price_list_items: {
            where: { product_id: { in: productIds } },
            select: {
              product_id: true,
              price: true,
              min_quantity: true,
            },
          },
        },
      }),
      client.discount_policies.findMany({
        where: {
          status: 'ACTIVE',
          start_date: { lte: effectiveOn },
          AND: [
            { OR: [{ end_date: null }, { end_date: { gte: effectiveOn } }] },
            {
              OR: [
                { customer_group_id: null },
                ...(customer.customer_group_id
                  ? [{ customer_group_id: customer.customer_group_id }]
                  : []),
              ],
            },
            { OR: [{ product_id: null }, { product_id: { in: productIds } }] },
          ],
        },
        select: {
          id: true,
          discount_type: true,
          discount_value: true,
          min_quantity: true,
          max_quantity: true,
          customer_group_id: true,
          product_id: true,
          start_date: true,
        },
      }),
    ]);

    if (products.length !== productIds.length) {
      throw pricingResolveError('PRICING_PRODUCT_NOT_FOUND');
    }

    const productById = new Map(products.map((product) => [product.id, product]));

    return {
      customerId: customer.id,
      items: items.map((item) => {
        const product = productById.get(item.productId)!;
        const price = this.resolvePrice(
          priceLists,
          customer.id,
          customer.customer_group_id,
          item.productId,
          item.quantity,
        );
        const basePrice = money(product.base_price);
        const appliedPrice = price ? money(price.price) : basePrice;
        const policy = this.resolvePolicy(
          policies,
          customer.customer_group_id,
          item.productId,
          item.quantity,
        );
        const rawDiscount = !policy
          ? new Decimal(0)
          : policy.discount_type === 'PERCENTAGE'
            ? appliedPrice.mul(policy.discount_value).div(100)
            : new Decimal(policy.discount_value);
        const discountAmount = money(Decimal.min(appliedPrice, rawDiscount));

        return {
          productId: item.productId,
          quantity: item.quantity.toFixed(3),
          basePrice: basePrice.toFixed(4),
          appliedPrice: appliedPrice.toFixed(4),
          discountAmount: discountAmount.toFixed(4),
          finalUnitPrice: appliedPrice.minus(discountAmount).toFixed(4),
          priceListId: price?.priceListId ?? null,
          discountPolicyId: policy?.id ?? null,
        };
      }),
    };
  }

  private resolvePrice<
    T extends {
      id: string;
      customer_id: string | null;
      customer_group_id: string | null;
      start_date: Date;
      price_list_items: {
        product_id: string;
        price: Prisma.Decimal;
        min_quantity: Prisma.Decimal;
      }[];
    },
  >(
    lists: T[],
    customerId: string,
    groupId: string | null,
    productId: string,
    quantity: CalculationDecimal,
  ) {
    return lists
      .flatMap((list) =>
        list.price_list_items
          .filter(
            (item) => item.product_id === productId && new Decimal(item.min_quantity).lte(quantity),
          )
          .map((item) => ({
            priceListId: list.id,
            price: item.price,
            minQuantity: item.min_quantity,
            startDate: list.start_date,
            audience:
              list.customer_id === customerId
                ? 2
                : groupId && list.customer_group_id === groupId
                  ? 1
                  : 0,
          })),
      )
      .sort(
        (a, b) =>
          b.audience - a.audience ||
          new Decimal(b.minQuantity).comparedTo(a.minQuantity) ||
          b.startDate.getTime() - a.startDate.getTime() ||
          a.priceListId.localeCompare(b.priceListId),
      )[0];
  }

  private resolvePolicy<
    T extends {
      id: string;
      discount_type: string;
      discount_value: Prisma.Decimal;
      min_quantity: Prisma.Decimal | null;
      max_quantity: Prisma.Decimal | null;
      customer_group_id: string | null;
      product_id: string | null;
      start_date: Date;
    },
  >(policies: T[], groupId: string | null, productId: string, quantity: CalculationDecimal) {
    return policies
      .filter(
        (policy) =>
          (!policy.product_id || policy.product_id === productId) &&
          (!policy.customer_group_id || policy.customer_group_id === groupId) &&
          (!policy.min_quantity || new Decimal(policy.min_quantity).lte(quantity)) &&
          (!policy.max_quantity || new Decimal(policy.max_quantity).gte(quantity)),
      )
      .sort((a, b) => {
        const aSpecificity = Number(a.product_id !== null) + Number(a.customer_group_id !== null);
        const bSpecificity = Number(b.product_id !== null) + Number(b.customer_group_id !== null);

        return (
          bSpecificity - aSpecificity ||
          b.start_date.getTime() - a.start_date.getTime() ||
          a.id.localeCompare(b.id)
        );
      })[0];
  }
}
