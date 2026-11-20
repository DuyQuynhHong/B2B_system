import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';

const OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const dummySalt = Buffer.alloc(16, 1);
const dummyHash = `scrypt-v1$${dummySalt.toString('hex')}$${scryptSync(
  'not-an-account-password',
  dummySalt,
  64,
  OPTIONS,
).toString('hex')}`;

@Injectable()
export class PasswordService {
  private derive(password: string, salt: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      scrypt(password, salt, 64, OPTIONS, (error, key) => {
        if (error) {
          reject(error);
        } else {
          resolve(key);
        }
      });
    });
  }

  async hash(password: string) {
    const salt = randomBytes(16);
    const key = await this.derive(password, salt);

    return `scrypt-v1$${salt.toString('hex')}$${key.toString('hex')}`;
  }

  async verify(password: string, encoded: string | null) {
    const validEncoding =
      encoded !== null && /^scrypt-v1\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(encoded);
    const [, salt, key] = (validEncoding ? encoded : dummyHash).split('$');
    const actual = await this.derive(password, Buffer.from(salt!, 'hex'));
    const matches = timingSafeEqual(actual, Buffer.from(key!, 'hex'));

    return validEncoding && matches;
  }
}
