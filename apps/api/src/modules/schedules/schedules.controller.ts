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
  Put,
  UseGuards,
} from '@nestjs/common';
import type { Store } from '@prisma/client';
import { validateScheduleInput } from '@gagenote/shared';
import type { ScheduleInput, ScheduleList, ScheduleRow } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { SchedulesService } from './schedules.service.js';

// 입력 검사 실패 시 400 (첫 오류 message)
function parseInput(body: unknown): ScheduleInput {
  const result = validateScheduleInput(body);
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

@Controller('stores/:storeId/schedules')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  @Get()
  list(@CurrentStore() store: Store): Promise<ScheduleList> {
    return this.schedules.list(store.id);
  }

  @Post()
  create(@CurrentStore() store: Store, @Body() body: unknown): Promise<ScheduleRow> {
    return this.schedules.create(store.id, parseInput(body));
  }

  @Patch(':id')
  update(@CurrentStore() store: Store, @Param('id') id: string, @Body() body: unknown): Promise<ScheduleRow> {
    return this.schedules.update(store.id, id, parseInput(body), parseVersion(body));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentStore() store: Store, @Param('id') id: string): Promise<void> {
    await this.schedules.remove(store.id, id);
  }

  @Put(':id/done/:date')
  @HttpCode(204)
  async markDone(@CurrentStore() store: Store, @Param('id') id: string, @Param('date') date: string): Promise<void> {
    await this.schedules.markDone(store.id, id, date);
  }

  @Delete(':id/done/:date')
  @HttpCode(204)
  async unmarkDone(@CurrentStore() store: Store, @Param('id') id: string, @Param('date') date: string): Promise<void> {
    await this.schedules.unmarkDone(store.id, id, date);
  }
}
