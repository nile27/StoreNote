import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Owner } from '@prisma/client';

// SessionGuard 가 넣어 둔 로그인 사장님
export const CurrentOwner = createParamDecorator((_data: unknown, ctx: ExecutionContext): Owner => {
  return ctx.switchToHttp().getRequest<{ owner: Owner }>().owner;
});
