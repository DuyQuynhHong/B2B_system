import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

@Injectable()
export class RequestContext {
  private readonly storage = new AsyncLocalStorage<{ requestId: string }>();

  run(callback: () => void) {
    const requestId = randomUUID();

    this.storage.run({ requestId }, callback);

    return requestId;
  }

  get requestId() {
    return this.storage.getStore()?.requestId ?? randomUUID();
  }
}
