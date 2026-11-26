import { ConfigService } from '@nestjs/config';
import {
  type OnGatewayConnection,
  type OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { Server, Socket } from 'socket.io';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { SessionService } from '../../identity/session.service.js';
import type { Principal } from '../../retail/retail.types.js';

export function payosCheckoutFor(principal: Principal, orderId: string) {
  return {
    orderId,
    businessId: principal.businessId,
    orders: {
      createdBy: principal.userId,
      ...(principal.branchId ? { branchId: principal.branchId } : {}),
    },
  } satisfies Prisma.PosPayosCheckoutWhereInput;
}

@WebSocketGateway({
  path: '/api/v1/pos/payos/socket',
  addTrailingSlash: false,
  transports: ['websocket'],
})
export class PosPayosGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  private server?: Server;

  constructor(
    private readonly config: ConfigService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Server) {
    const frontendOrigin = new URL(this.config.getOrThrow<string>('FRONTEND_URL')).origin;

    server.use((socket, next) => {
      const { token, requestId } = socket.handshake.auth;

      if (
        socket.handshake.headers.origin !== frontendOrigin ||
        typeof token !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(token) ||
        typeof requestId !== 'string' ||
        !isUUID(requestId)
      ) {
        next(new Error('PAYOS_SOCKET_FORBIDDEN'));

        return;
      }

      void this.authorize(token, requestId).then(
        (allowed) => {
          if (!allowed) {
            next(new Error('PAYOS_SOCKET_FORBIDDEN'));

            return;
          }

          socket.data.requestId = requestId;
          next();
        },
        () => next(new Error('PAYOS_SOCKET_AUTH_FAILED')),
      );
    });
  }

  async handleConnection(socket: Socket) {
    const requestId = socket.data.requestId as string;

    await socket.join(`payos:${requestId}`);
    socket.emit('payos:watching', requestId);
  }

  changed(requestId: string) {
    this.server?.to(`payos:${requestId}`).emit('payos:changed', requestId);
  }

  private async authorize(token: string, requestId: string) {
    const principal = await this.sessions.authenticate(token);

    if (
      !['pos.write', 'pos.pay'].every((permission) => principal.permissions.includes(permission))
    ) {
      return false;
    }

    return Boolean(
      await this.prisma.posPayosCheckout.findFirst({
        where: payosCheckoutFor(principal, requestId),
        select: { orderId: true },
      }),
    );
  }
}
