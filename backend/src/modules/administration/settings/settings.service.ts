import { Injectable } from '@nestjs/common';
import { conflict } from '../../../common/http-errors.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { invalid, validate } from '../../retail/retail.validation.js';
import * as Dto from './settings.dto.js';

@Injectable()
export class SettingsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
  ) {}

  getInventorySettings(principal: Principal) {
    return this.transactions.run(principal, {}, { write: false }, async (context, transaction) => {
      const { principal } = context;
      const fields = ['allowNegativeStock', 'defaultWarehouseId'];
      const settings = await transaction.businessSetting.findUniqueOrThrow({
        where: { businessId: principal.businessId },
      });

      return Object.fromEntries(
        fields.map((field) => [field, (settings as unknown as Row)[field]]),
      );
    });
  }

  updateInventorySettings(principal: Principal, body: Dto.UpdateInventorySettingsDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: {
          action: 'settings.updateInventorySettings',
          resource: 'BusinessSetting',
          model: 'BusinessSetting',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const fields = ['allowNegativeStock', 'defaultWarehouseId'];
        const data = validate('BusinessSetting', body, fields);

        if (!Object.keys(data).length) {
          invalid('Provide at least one setting');
        }

        if (data.currency) {
          if (!/^[A-Z]{3}$/.test(String(data.currency))) {
            invalid('currency must be an uppercase three-letter code');
          }

          const orders = await transaction.order.count({
            where: { businessId: principal.businessId },
          });
          const purchases = await transaction.purchase.count({
            where: { businessId: principal.businessId },
          });
          const current = await transaction.businessSetting.findUniqueOrThrow({
            where: { businessId: principal.businessId },
          });

          if ((orders || purchases) && current.currency !== data.currency) {
            throw conflict(
              'CURRENCY_HAS_HISTORY',
              'Currency cannot change after trading history exists',
            );
          }
        }

        if (data.timezone && data.timezone !== 'Asia/Ho_Chi_Minh') {
          invalid('This release uses Asia/Ho_Chi_Minh for business dates');
        }

        if (data.allowNegativeStock === false) {
          const negatives = await transaction.inventory.count({
            where: { businessId: principal.businessId, quantity: { lt: 0 } },
          });

          if (negatives) {
            throw conflict(
              'NEGATIVE_STOCK_EXISTS',
              'Resolve negative stock before disabling this setting',
            );
          }
        }

        await this.core.references('BusinessSetting', data, principal, transaction);

        return this.core
          .model('BusinessSetting', transaction)
          .update({ where: { businessId: principal.businessId }, data });
      },
    );
  }

  getBusinessSettings(principal: Principal) {
    return this.transactions.run(principal, {}, { write: false }, async (context, transaction) => {
      const { principal } = context;
      const allFields = [
        'defaultTaxRate',
        'allowNegativeStock',
        'invoicePrefix',
        'orderPrefix',
        'currency',
        'timezone',
        'defaultWarehouseId',
      ];
      const fields = allFields;
      const settings = await transaction.businessSetting.findUniqueOrThrow({
        where: { businessId: principal.businessId },
      });

      return Object.fromEntries(
        fields.map((field) => [field, (settings as unknown as Row)[field]]),
      );
    });
  }

  updateBusinessSettings(principal: Principal, body: Dto.UpdateBusinessSettingsDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: {
          action: 'settings.updateBusinessSettings',
          resource: 'BusinessSetting',
          model: 'BusinessSetting',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const allFields = [
          'defaultTaxRate',
          'allowNegativeStock',
          'invoicePrefix',
          'orderPrefix',
          'currency',
          'timezone',
          'defaultWarehouseId',
        ];
        const fields = allFields;
        const data = validate('BusinessSetting', body, fields);

        if (!Object.keys(data).length) {
          invalid('Provide at least one setting');
        }

        if (data.currency) {
          if (!/^[A-Z]{3}$/.test(String(data.currency))) {
            invalid('currency must be an uppercase three-letter code');
          }

          const orders = await transaction.order.count({
            where: { businessId: principal.businessId },
          });
          const purchases = await transaction.purchase.count({
            where: { businessId: principal.businessId },
          });
          const current = await transaction.businessSetting.findUniqueOrThrow({
            where: { businessId: principal.businessId },
          });

          if ((orders || purchases) && current.currency !== data.currency) {
            throw conflict(
              'CURRENCY_HAS_HISTORY',
              'Currency cannot change after trading history exists',
            );
          }
        }

        if (data.timezone && data.timezone !== 'Asia/Ho_Chi_Minh') {
          invalid('This release uses Asia/Ho_Chi_Minh for business dates');
        }

        if (data.allowNegativeStock === false) {
          const negatives = await transaction.inventory.count({
            where: { businessId: principal.businessId, quantity: { lt: 0 } },
          });

          if (negatives) {
            throw conflict(
              'NEGATIVE_STOCK_EXISTS',
              'Resolve negative stock before disabling this setting',
            );
          }
        }

        await this.core.references('BusinessSetting', data, principal, transaction);

        return this.core
          .model('BusinessSetting', transaction)
          .update({ where: { businessId: principal.businessId }, data });
      },
    );
  }

  getOrderSettings(principal: Principal) {
    return this.transactions.run(principal, {}, { write: false }, async (context, transaction) => {
      const { principal } = context;
      const fields = ['orderPrefix', 'invoicePrefix', 'defaultWarehouseId'];
      const settings = await transaction.businessSetting.findUniqueOrThrow({
        where: { businessId: principal.businessId },
      });

      return Object.fromEntries(
        fields.map((field) => [field, (settings as unknown as Row)[field]]),
      );
    });
  }

  updateOrderSettings(principal: Principal, body: Dto.UpdateOrderSettingsDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: {
          action: 'settings.updateOrderSettings',
          resource: 'BusinessSetting',
          model: 'BusinessSetting',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const fields = ['orderPrefix', 'invoicePrefix', 'defaultWarehouseId'];
        const data = validate('BusinessSetting', body, fields);

        if (!Object.keys(data).length) {
          invalid('Provide at least one setting');
        }

        if (data.currency) {
          if (!/^[A-Z]{3}$/.test(String(data.currency))) {
            invalid('currency must be an uppercase three-letter code');
          }

          const orders = await transaction.order.count({
            where: { businessId: principal.businessId },
          });
          const purchases = await transaction.purchase.count({
            where: { businessId: principal.businessId },
          });
          const current = await transaction.businessSetting.findUniqueOrThrow({
            where: { businessId: principal.businessId },
          });

          if ((orders || purchases) && current.currency !== data.currency) {
            throw conflict(
              'CURRENCY_HAS_HISTORY',
              'Currency cannot change after trading history exists',
            );
          }
        }

        if (data.timezone && data.timezone !== 'Asia/Ho_Chi_Minh') {
          invalid('This release uses Asia/Ho_Chi_Minh for business dates');
        }

        if (data.allowNegativeStock === false) {
          const negatives = await transaction.inventory.count({
            where: { businessId: principal.businessId, quantity: { lt: 0 } },
          });

          if (negatives) {
            throw conflict(
              'NEGATIVE_STOCK_EXISTS',
              'Resolve negative stock before disabling this setting',
            );
          }
        }

        await this.core.references('BusinessSetting', data, principal, transaction);

        return this.core
          .model('BusinessSetting', transaction)
          .update({ where: { businessId: principal.businessId }, data });
      },
    );
  }

  getTaxSettings(principal: Principal) {
    return this.transactions.run(principal, {}, { write: false }, async (context, transaction) => {
      const { principal } = context;
      const fields = ['defaultTaxRate'];
      const settings = await transaction.businessSetting.findUniqueOrThrow({
        where: { businessId: principal.businessId },
      });

      return Object.fromEntries(
        fields.map((field) => [field, (settings as unknown as Row)[field]]),
      );
    });
  }

  updateTaxSettings(principal: Principal, body: Dto.UpdateTaxSettingsDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: {
          action: 'settings.updateTaxSettings',
          resource: 'BusinessSetting',
          model: 'BusinessSetting',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const fields = ['defaultTaxRate'];
        const data = validate('BusinessSetting', body, fields);

        if (!Object.keys(data).length) {
          invalid('Provide at least one setting');
        }

        if (data.currency) {
          if (!/^[A-Z]{3}$/.test(String(data.currency))) {
            invalid('currency must be an uppercase three-letter code');
          }

          const orders = await transaction.order.count({
            where: { businessId: principal.businessId },
          });
          const purchases = await transaction.purchase.count({
            where: { businessId: principal.businessId },
          });
          const current = await transaction.businessSetting.findUniqueOrThrow({
            where: { businessId: principal.businessId },
          });

          if ((orders || purchases) && current.currency !== data.currency) {
            throw conflict(
              'CURRENCY_HAS_HISTORY',
              'Currency cannot change after trading history exists',
            );
          }
        }

        if (data.timezone && data.timezone !== 'Asia/Ho_Chi_Minh') {
          invalid('This release uses Asia/Ho_Chi_Minh for business dates');
        }

        if (data.allowNegativeStock === false) {
          const negatives = await transaction.inventory.count({
            where: { businessId: principal.businessId, quantity: { lt: 0 } },
          });

          if (negatives) {
            throw conflict(
              'NEGATIVE_STOCK_EXISTS',
              'Resolve negative stock before disabling this setting',
            );
          }
        }

        await this.core.references('BusinessSetting', data, principal, transaction);

        return this.core
          .model('BusinessSetting', transaction)
          .update({ where: { businessId: principal.businessId }, data });
      },
    );
  }
}
