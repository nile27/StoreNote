import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Store } from '@prisma/client';

// StoreOwnerGuard 가 넣어 둔 매장
export const CurrentStore = createParamDecorator((_data: unknown, ctx: ExecutionContext): Store => {
  return ctx.switchToHttp().getRequest<{ store: Store }>().store;
});
