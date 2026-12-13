import { CanActivate, ExecutionContext, Injectable, NotFoundException } from '@nestjs/common';
import type { Owner, Store } from '@prisma/client';
import { PrismaService } from './prisma.service.js';

// 경로 storeId 가 로그인 사장님 매장인지 확인. SessionGuard 뒤에 사용
// 없는 매장·남의 매장 모두 404 (존재 여부 노출 방지)
@Injectable()
export class StoreOwnerGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{
      owner?: Owner;
      params: Record<string, string | undefined>;
      store?: Store;
    }>();
    const storeId = req.params.storeId;
    const store =
      storeId && req.owner
        ? await this.prisma.store.findFirst({ where: { id: storeId, ownerId: req.owner.id } })
        : null;
    if (!store) throw new NotFoundException('매장을 찾을 수 없어요');
    req.store = store;
    return true;
  }
}
