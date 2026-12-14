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
  Query,
  UseGuards,
} from '@nestjs/common';
import type { Store } from '@prisma/client';
import { validateWorkChangeInput } from '@gagenote/shared';
import type { WorkChangeInput, WorkChangeItem } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { WorkChangesService } from './work-changes.service.js';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

// 입력 검사 실패 시 400 (첫 오류 message)
function parseInput(body: unknown): WorkChangeInput {
  const result = validateWorkChangeInput(body);
  if (!result.ok) throw new BadRequestException(result.errors[0].message);
  return result.value;
}

function parseUpdate(body: unknown): { input: WorkChangeInput; version: number } {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const input = parseInput(raw);
  const version = raw.version;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new BadRequestException('version 이 올바르지 않아요.');
  }
  return { input, version };
}

@Controller('stores/:storeId/work-changes')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class WorkChangesController {
  constructor(private readonly workChanges: WorkChangesService) {}

  @Get()
  list(@CurrentStore() store: Store, @Query('month') month: unknown): Promise<WorkChangeItem[]> {
    if (typeof month !== 'string' || !MONTH_PATTERN.test(month)) {
      throw new BadRequestException('month 는 YYYY-MM 형식이어야 해요.');
    }
    return this.workChanges.list(store.id, month);
  }

  @Post()
  create(@CurrentStore() store: Store, @Body() body: unknown): Promise<WorkChangeItem> {
    return this.workChanges.create(store.id, parseInput(body));
  }

  @Patch(':id')
  update(
    @CurrentStore() store: Store,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<WorkChangeItem> {
    const { input, version } = parseUpdate(body);
    return this.workChanges.update(store.id, id, input, version);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentStore() store: Store, @Param('id') id: string): Promise<void> {
    await this.workChanges.remove(store.id, id);
  }
}
