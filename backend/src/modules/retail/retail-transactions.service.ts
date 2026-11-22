import { Injectable } from '@nestjs/common';
import { forbidden } from '../../common/http-errors.js';
import { AuditService } from '../audit/audit.service.js';
import { RetailCore } from './retail-core.service.js';
import type {
  OperationInput,
  OperationOptions,
  OperationRequest,
  Principal,
  Transaction,
} from './retail.types.js';
import { invalid, object, uuid } from './retail.validation.js';

@Injectable()
export class RetailTransactions {
  constructor(
    private readonly core: RetailCore,
    private readonly audit: AuditService,
  ) {}

  private snapshot(
    model: string,
    id: string | undefined,
    principal: Principal,
    transaction: Transaction,
  ) {
    const includes: Record<string, object> = {
      Role: { rolePermissions: { include: { permissions: true } } },
      Order: { orderItems: { include: { orderItemComponents: true } } },
      Purchase: { purchaseItems: true },
      SaleReturn: { returnItems: true },
      StockTransfer: { stockTransferItems: true },
      StockAdjustment: { stockAdjustmentItems: true },
      Combo: { comboItems: true },
      Product: { productImages: true },
    };

    return this.core.model(model, transaction).findFirst({
      where: {
        AND: [this.core.scope(model, principal), id ? { id } : {}],
      },
      ...(includes[model] ? { include: includes[model] } : {}),
    });
  }

  run<T>(
    principal: Principal,
    request: OperationRequest,
    options: OperationOptions,
    action: (input: OperationInput, transaction: Transaction) => Promise<T>,
  ) {
    const params = request.params ?? {};
    const query = { ...request.query };

    for (const [key, value] of Object.entries(params)) {
      uuid(value, key);
    }

    for (const [key, value] of Object.entries(query)) {
      if (
        !(typeof value === 'string' && value.length <= 200) &&
        !(typeof value === 'number' && Number.isSafeInteger(value))
      ) {
        invalid(`Invalid query parameter ${key}`);
      }
    }

    const input: OperationInput = {
      principal,
      params,
      query,
      body: object(request.body),
      file: request.file,
    };
    const entitled = options.write && !options.platform && options.requireSubscription !== false;

    return this.core.run(
      principal,
      async (transaction) => {
        if (entitled && options.feature && !this.core.subscriptionEnforcementDisabled()) {
          const plan = await this.core.entitlement(principal, transaction);

          if (!Array.isArray(plan.featureCodes) || !plan.featureCodes.includes(options.feature)) {
            throw forbidden(
              'FEATURE_NOT_INCLUDED',
              `Your subscription does not include ${options.feature}`,
            );
          }
        }

        const audit = options.audit;
        const id = params.id;
        const before =
          audit?.model && (id || audit.model === 'BusinessSetting')
            ? await this.snapshot(audit.model, id, principal, transaction)
            : undefined;
        const result = await action(input, transaction);

        if (options.write) {
          if (!audit) {
            throw new Error('Write operations must declare audit metadata');
          }

          const outcome =
            audit.resultKey && result && typeof result === 'object'
              ? (result as Record<string, unknown>)[audit.resultKey]
              : result;
          const resultId =
            outcome && typeof outcome === 'object' && 'id' in outcome
              ? String(outcome.id)
              : undefined;
          const resourceId = id ?? resultId;
          const after =
            audit.model && (resourceId || audit.model === 'BusinessSetting')
              ? await this.snapshot(audit.model, resourceId, principal, transaction)
              : result;

          await this.audit.record(transaction, principal, {
            action: audit.action,
            resource: audit.resource,
            resourceId,
            before,
            after,
            input: {
              ...input.body,
              ...(input.file
                ? {
                    file: {
                      name: input.file.originalname,
                      type: input.file.mimetype,
                      size: input.file.size,
                    },
                  }
                : {}),
            },
          });
        }

        return result;
      },
      entitled,
      options.platform ? 'retail:platform' : principal.businessId,
      options.write,
    );
  }
}
