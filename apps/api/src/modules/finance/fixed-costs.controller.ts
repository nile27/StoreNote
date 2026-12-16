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
import { validateFixedCostInput } from '@gagenote/shared';
import type { FixedCostInput, FixedCostRow } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { FixedCostsService } from './fixed-costs.service.js';

// 입력 검사 실패 시 400 (첫 오류 message)
function parseInput(body: unknown): FixedCostInput {
  const result = validateFixedCostInput(body);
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

@Controller('stores/:storeId/fixed-costs')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class FixedCostsController {
  constructor(private readonly costs: FixedCostsService) {}

  @Get()
  list(@CurrentStore() store: Store): Promise<FixedCostRow[]> {
    return this.costs.list(store.id);
  }

  @Post()
  create(@CurrentStore() store: Store, @Body() body: unknown): Promise<FixedCostRow> {
    return this.costs.create(store.id, parseInput(body));
  }

  @Patch(':id')
  update(@CurrentStore() store: Store, @Param('id') id: string, @Body() body: unknown): Promise<FixedCostRow> {
    return this.costs.update(store.id, id, parseInput(body), parseVersion(body));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentStore() store: Store, @Param('id') id: string): Promise<void> {
    await this.costs.remove(store.id, id);
  }
}
