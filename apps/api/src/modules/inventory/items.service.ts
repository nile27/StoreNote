import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Item, Prisma } from '@prisma/client';
import type { ItemFilter, ItemInput, ItemPage, ItemRow, PurchaseItem } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { monthUsage, seoulMonthRange } from './stock.js';

const VERSION_CONFLICT_MESSAGE =
  '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const DUPLICATE_MESSAGE = '같은 이름의 품목이 있어요.';
const NOT_FOUND_MESSAGE = '품목을 찾을 수 없어요';

type Tx = Prisma.TransactionClient;

// 사야 할 양. 품목 표와 구매 필요 목록이 같이 사용
const needQtyOf = (item: Item) => Math.max(0, item.baseQty - item.currentQty);

// 구매 필요 판정(currentQty < baseQty)의 코드 쪽 한 곳. DB 조건은 ItemsService.needWhere
const needsPurchaseOf = (item: Item) => item.currentQty < item.baseQty;

const PAGE_SIZE = 10;

// 상태·필요 수량은 서버 계산
const toRow = (item: Item, usage: number): ItemRow => ({
  id: item.id,
  name: item.name,
  unit: item.unit,
  baseQty: item.baseQty,
  currentQty: item.currentQty,
  version: item.version,
  needsPurchase: needsPurchaseOf(item),
  needQty: needQtyOf(item),
  monthUsage: usage,
});

@Injectable()
export class ItemsService {
  constructor(private readonly prisma: PrismaService) {}

  // 구매 필요 판정의 DB 조건 한 곳. need 필터, counts.need, 구매 필요 목록이 공유
  private needWhere(): Prisma.ItemWhereInput {
    return { currentQty: { lt: this.prisma.item.fields.baseQty } };
  }

  // 숨기지 않은 품목을 필터·검색 적용해 한 페이지씩, 만든 순서. page 초과 시 마지막 페이지로 맞춤
  async list(storeId: string, filter: ItemFilter, q: string, page: number): Promise<ItemPage> {
    const base: Prisma.ItemWhereInput = { storeId, hiddenAt: null };
    const where: Prisma.ItemWhereInput = {
      ...base,
      ...(filter === 'need' ? this.needWhere() : {}),
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
    };
    const [total, all, need] = await Promise.all([
      this.prisma.item.count({ where }),
      this.prisma.item.count({ where: base }),
      this.prisma.item.count({ where: { ...base, ...this.needWhere() } }),
    ]);
    const actualPage = Math.min(page, Math.max(1, Math.ceil(total / PAGE_SIZE)));
    const items = await this.prisma.item.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      skip: (actualPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    });
    const usage = await this.usageByItem(
      this.prisma,
      items.map((i) => i.id),
    );
    return {
      items: items.map((i) => toRow(i, usage.get(i.id) ?? 0)),
      page: actualPage,
      pageSize: PAGE_SIZE,
      total,
      counts: { all, need },
    };
  }

  // 숨기지 않은 품목 중 남은 수량이 기준 미만인 것, 만든 순서
  async purchaseList(storeId: string): Promise<PurchaseItem[]> {
    const items = await this.prisma.item.findMany({
      where: { storeId, hiddenAt: null, ...this.needWhere() },
      orderBy: { createdAt: 'asc' },
    });
    return items.map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      currentQty: i.currentQty,
      baseQty: i.baseQty,
      needQty: needQtyOf(i),
    }));
  }

  // 생성은 StockLog 없음
  async create(storeId: string, input: ItemInput): Promise<ItemRow> {
    return this.prisma.$transaction(async (tx) => {
      await this.assertNameFree(tx, storeId, input.name);
      return toRow(await tx.item.create({ data: { storeId, ...input } }), 0);
    });
  }

  // 읽기 → 비교 → 쓰기를 한 트랜잭션에서. 남은 수량이 바뀌면 StockLog 한 줄
  async update(
    storeId: string,
    itemId: string,
    input: ItemInput,
    version: number,
  ): Promise<ItemRow> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.item.findFirst({
        where: { id: itemId, storeId, hiddenAt: null },
      });
      if (!current) throw new NotFoundException(NOT_FOUND_MESSAGE);
      if (current.version !== version)
        throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      await this.assertNameFree(tx, storeId, input.name, itemId);

      // 동시 요청은 version 조건으로 한 건만 통과, 경합 중 숨김 처리된 품목은 수정 안 됨(409)
      const { count } = await tx.item.updateMany({
        where: { id: itemId, storeId, hiddenAt: null, version },
        data: { ...input, version: { increment: 1 } },
      });
      if (count === 0) throw new ConflictException(VERSION_CONFLICT_MESSAGE);

      const delta = input.currentQty - current.currentQty;
      if (delta !== 0) await tx.stockLog.create({ data: { itemId, delta } });

      const saved = await tx.item.findUniqueOrThrow({ where: { id: itemId } });
      const usage = await this.usageByItem(tx, [itemId]);
      return toRow(saved, usage.get(itemId) ?? 0);
    });
  }

  // 행·StockLog 는 남기고 hiddenAt 만 기록
  async remove(storeId: string, itemId: string): Promise<void> {
    const { count } = await this.prisma.item.updateMany({
      where: { id: itemId, storeId, hiddenAt: null },
      data: { hiddenAt: new Date() },
    });
    if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }

  // 숨기지 않은 품목끼리 같은 이름 불가 (자기 자신 제외)
  private async assertNameFree(
    tx: Tx,
    storeId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const dup = await tx.item.findFirst({
      where: {
        storeId,
        hiddenAt: null,
        name,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (dup) throw new ConflictException(DUPLICATE_MESSAGE);
  }

  // 이번 달(서울) 감소 기록 합. 품목 id → 사용량
  private async usageByItem(
    db: Tx | PrismaService,
    itemIds: string[],
  ): Promise<Map<string, number>> {
    const { from, to } = seoulMonthRange();
    const logs = await db.stockLog.findMany({
      where: {
        itemId: { in: itemIds },
        delta: { lt: 0 },
        createdAt: { gte: from, lt: to },
      },
      select: { itemId: true, delta: true },
    });
    const byItem = new Map<string, number[]>();
    for (const l of logs)
      byItem.set(l.itemId, [...(byItem.get(l.itemId) ?? []), l.delta]);
    return new Map([...byItem].map(([id, deltas]) => [id, monthUsage(deltas)]));
  }
}
