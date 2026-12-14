import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { Store } from '@prisma/client';
import { validateItemInput } from '@gagenote/shared';
import type { ItemInput, ItemRow, PurchaseItem } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { ItemsService } from './items.service.js';

// 입력 검사 실패 시 400 (첫 오류 message)
function parseInput(body: unknown): ItemInput {
  const result = validateItemInput(body);
  if (!result.ok) throw new BadRequestException(result.errors[0].message);
  return result.value;
}

function parseVersion(body: unknown): number {
  const version = (body as { version?: unknown } | null)?.version;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new BadRequestException('version 이 올바르지 않아요.');
  }
  return version;
}

@Controller('stores/:storeId/items')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class ItemsController {
  constructor(private readonly items: ItemsService) {}

  @Get()
  list(@CurrentStore() store: Store): Promise<ItemRow[]> {
    return this.items.list(store.id);
  }

  @Get('purchase-list')
  purchaseList(@CurrentStore() store: Store): Promise<PurchaseItem[]> {
    return this.items.purchaseList(store.id);
  }

  @Post()
  create(
    @CurrentStore() store: Store,
    @Body() body: unknown,
  ): Promise<ItemRow> {
    return this.items.create(store.id, parseInput(body));
  }

  @Patch(':itemId')
  update(
    @CurrentStore() store: Store,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ): Promise<ItemRow> {
    return this.items.update(
      store.id,
      itemId,
      parseInput(body),
      parseVersion(body),
    );
  }

  @Delete(':itemId')
  @HttpCode(204)
  async remove(
    @CurrentStore() store: Store,
    @Param('itemId') itemId: string,
  ): Promise<void> {
    await this.items.remove(store.id, itemId);
  }
}
