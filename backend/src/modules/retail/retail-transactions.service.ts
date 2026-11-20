import { Injectable } from '@nestjs/common';
import { forbidden } from '../../common/http-errors.js';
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
  constructor(private readonly core: RetailCore) {}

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
        if (entitled && options.feature) {
          const plan = await this.core.entitlement(principal, transaction);

          if (!Array.isArray(plan.featureCodes) || !plan.featureCodes.includes(options.feature)) {
            throw forbidden(
              'FEATURE_NOT_INCLUDED',
              `Your subscription does not include ${options.feature}`,
            );
          }
        }

        return action(input, transaction);
      },
      entitled,
      options.platform ? 'retail:platform' : principal.businessId,
    );
  }
}
