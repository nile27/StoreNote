import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { FixedCost } from '@prisma/client';
import type { FixedCostInput, FixedCostRow } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { todayInSeoul } from '../../common/today.js';

const VERSION_CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const NOT_FOUND_MESSAGE = '고정비를 찾을 수 없어요';
const DAY_MS = 24 * 60 * 60 * 1000;

const toRow = (c: FixedCost): FixedCostRow => ({
  id: c.id,
  name: c.name,
  amount: c.amount,
  cycle: c.cycle,
  dueDay: c.dueDay,
  version: c.version,
});

@Injectable()
export class FixedCostsService {
  constructor(private readonly prisma: PrismaService) {}

  // 끝나지 않은 줄, 만든 순서
  async list(storeId: string): Promise<FixedCostRow[]> {
    const costs = await this.prisma.fixedCost.findMany({
      where: { storeId, endOn: null },
      orderBy: { createdAt: 'asc' },
    });
    return costs.map(toRow);
  }

  async create(storeId: string, input: FixedCostInput): Promise<FixedCostRow> {
    return toRow(await this.prisma.fixedCost.create({ data: { storeId, ...input, startOn: todayInSeoul() } }));
  }

  // 오늘 만든 줄은 그대로 수정, 이전 줄은 어제로 닫고 새 줄 생성 (지난 지출 유지). 한 트랜잭션
  async update(storeId: string, id: string, input: FixedCostInput, version: number): Promise<FixedCostRow> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.fixedCost.findFirst({ where: { id, storeId, endOn: null } });
      if (!current) throw new NotFoundException(NOT_FOUND_MESSAGE);
      if (current.version !== version) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      const today = todayInSeoul();

      if (current.startOn.getTime() >= today.getTime()) {
        const { count } = await tx.fixedCost.updateMany({
          where: { id, storeId, endOn: null, version },
          data: { ...input, version: { increment: 1 } },
        });
        if (count === 0) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
        return toRow(await tx.fixedCost.findUniqueOrThrow({ where: { id } }));
      }

      const { count } = await tx.fixedCost.updateMany({
        where: { id, storeId, endOn: null, version },
        data: { endOn: new Date(today.getTime() - DAY_MS) },
      });
      if (count === 0) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      return toRow(
        await tx.fixedCost.create({ data: { storeId, ...input, startOn: today, createdAt: current.createdAt } }),
      );
    });
  }

  // 오늘 만든 줄(startOn ≥ 오늘)은 endOn = 어제 (잘못 넣은 오늘 지출 제거),
  // 이전에 만든 줄은 endOn = 오늘 (오늘 발생분까지 남음)
  async remove(storeId: string, id: string): Promise<void> {
    const today = todayInSeoul();
    const created = await this.prisma.fixedCost.updateMany({
      where: { id, storeId, endOn: null, startOn: { gte: today } },
      data: { endOn: new Date(today.getTime() - DAY_MS) },
    });
    if (created.count > 0) return;
    const { count } = await this.prisma.fixedCost.updateMany({
      where: { id, storeId, endOn: null },
      data: { endOn: today },
    });
    if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }
}
