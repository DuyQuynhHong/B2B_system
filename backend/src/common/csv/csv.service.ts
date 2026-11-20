import { Injectable } from '@nestjs/common';
import { badRequest } from '../http-errors.js';

@Injectable()
export class CsvService {
  parse(buffer: Buffer): Record<string, string>[] {
    if (buffer.length > 5 * 1024 * 1024) {
      throw badRequest('VALIDATION_ERROR', 'Import file exceeds 5 MB');
    }

    const input = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;

    for (let index = 0; index < input.length; index += 1) {
      const char = input[index]!;

      if (char === '"') {
        if (quoted && input[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (!quoted && (char === ',' || char === '\n')) {
        row.push(field.replace(/\r$/, ''));
        field = '';

        if (char === '\n') {
          rows.push(row);
          row = [];
        }
      } else {
        field += char;
      }
    }

    if (quoted) {
      throw badRequest('VALIDATION_ERROR', 'Unterminated CSV quoted field');
    }

    if (field || row.length) {
      rows.push([...row, field.replace(/\r$/, '')]);
    }

    const headers = rows.shift();

    if (!headers || new Set(headers).size !== headers.length) {
      throw badRequest('VALIDATION_ERROR', 'CSV requires unique column headers');
    }

    return rows
      .filter((values) => values.some(Boolean))
      .map((values) => {
        if (values.length !== headers.length) {
          throw badRequest('VALIDATION_ERROR', 'CSV row length differs from its header');
        }

        // The width check above guarantees a value for each header.
        return Object.fromEntries(headers.map((header, index) => [header, values[index]!]));
      });
  }
}
