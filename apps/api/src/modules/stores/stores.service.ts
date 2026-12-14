import { Injectable, NotFoundException } from '@nestjs/common';
import type { Store } from '@prisma/client';
import type { StoreDetail, StoreSummary } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { todayInSeoul } from '../../common/today.js';

type StoreInputValue = { name: string; category: string | null };

export const toDetail = (s: Store): StoreDetail => ({ id: s.id, name: s.name, category: s.category });

@Injectable()
export class StoresService {
  constructor(private readonly prisma: PrismaService) {}

  // 내 매장 목록, 만든 순서
  async list(ownerId: string): Promise<StoreSummary[]> {
    const stores = await this.prisma.store.findMany({ where: { ownerId }, orderBy: { createdAt: 'asc' } });
    return Promise.all(stores.map((s) => this.summarize(s)));
  }

  async create(ownerId: string, input: StoreInputValue): Promise<StoreSummary> {
    const store = await this.prisma.store.create({ data: { ownerId, ...input } });
    return this.summarize(store);
  }

  // 가드 통과 뒤 다른 요청이 먼저 지운 경우 404 (id + ownerId 조건 일괄 처리)
  async update(ownerId: string, storeId: string, input: StoreInputValue): Promise<StoreDetail> {
    const { count } = await this.prisma.store.updateMany({ where: { id: storeId, ownerId }, data: input });
    if (count === 0) throw new NotFoundException();
    return { id: storeId, ...input };
  }

  async remove(ownerId: string, storeId: string): Promise<void> {
    const { count } = await this.prisma.store.deleteMany({ where: { id: storeId, ownerId } });
    if (count === 0) throw new NotFoundException();
  }

  // 오늘 근무 직원 수, 구매 필요 품목 수 (서버 계산)
  private async summarize(store: Store): Promise<StoreSummary> {
    const today = todayInSeoul();
    const [todayStaffCount, items] = await Promise.all([
      this.prisma.staff.count({
        where: {
          storeId: store.id,
          OR: [{ endedOn: null }, { endedOn: { gte: today } }],
          shifts: {
            some: {
              weekday: today.getUTCDay(),
              effectiveFrom: { lte: today },
              OR: [{ effectiveTo: null }, { effectiveTo: { gt: today } }],
            },
          },
          workChanges: { none: { workDate: today, isAbsence: true } },
        },
      }),
      this.prisma.item.findMany({
        where: { storeId: store.id, hiddenAt: null },
        select: { baseQty: true, currentQty: true },
      }),
    ]);
    const purchaseNeededCount = items.filter((i) => i.currentQty < i.baseQty).length;
    return { ...toDetail(store), todayStaffCount, purchaseNeededCount };
  }
}
