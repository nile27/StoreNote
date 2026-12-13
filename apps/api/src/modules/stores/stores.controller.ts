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
import type { Owner, Store } from '@prisma/client';
import { validateStoreInput } from '@gagenote/shared';
import type { StoreDetail, StoreSummary } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { CurrentOwner } from '../auth/current-owner.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { StoresService, toDetail } from './stores.service.js';

// 입력 검사 실패 시 400 (첫 오류 message)
function parseInput(body: unknown): { name: string; category: string | null } {
  const result = validateStoreInput(body);
  if (!result.ok) throw new BadRequestException(result.errors[0].message);
  return result.value;
}

@Controller('stores')
@UseGuards(SessionGuard)
export class StoresController {
  constructor(private readonly stores: StoresService) {}

  @Get()
  list(@CurrentOwner() owner: Owner): Promise<StoreSummary[]> {
    return this.stores.list(owner.id);
  }

  @Post()
  create(@CurrentOwner() owner: Owner, @Body() body: unknown): Promise<StoreSummary> {
    return this.stores.create(owner.id, parseInput(body));
  }

  @Get(':storeId')
  @UseGuards(StoreOwnerGuard)
  get(@CurrentStore() store: Store): StoreDetail {
    return toDetail(store);
  }

  @Patch(':storeId')
  @UseGuards(StoreOwnerGuard)
  update(
    @CurrentOwner() owner: Owner,
    @Param('storeId') storeId: string,
    @Body() body: unknown,
  ): Promise<StoreDetail> {
    return this.stores.update(owner.id, storeId, parseInput(body));
  }

  @Delete(':storeId')
  @HttpCode(204)
  @UseGuards(StoreOwnerGuard)
  async remove(@CurrentOwner() owner: Owner, @Param('storeId') storeId: string): Promise<void> {
    await this.stores.remove(owner.id, storeId);
  }
}
