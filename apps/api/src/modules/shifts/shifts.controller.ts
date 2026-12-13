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
import { validateShiftInput } from '@gagenote/shared';
import type { ShiftInput, ShiftItem, WeeklySummary } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { todayInSeoul } from '../../common/today.js';
import { SessionGuard } from '../auth/session.guard.js';
import { ShiftsService } from './shifts.service.js';

const todayText = () => todayInSeoul().toISOString().slice(0, 10);

// 입력 검사 실패 시 400 (첫 오류 message)
function parseInput(body: unknown): ShiftInput {
  const result = validateShiftInput(body, todayText());
  if (!result.ok) throw new BadRequestException(result.errors[0].message);
  return result.value;
}

// 수정은 요일 하나를 weekdays 로 바꿔 같은 함수로 검사
function parseUpdate(body: unknown): { input: ShiftInput; weekday: number; version: number } {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const input = parseInput({ ...raw, weekdays: [raw.weekday] });
  const version = raw.version;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new BadRequestException('version 이 올바르지 않아요.');
  }
  return { input, weekday: input.weekdays[0], version };
}

@Controller('stores/:storeId/shifts')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  @Get()
  list(@CurrentStore() store: Store): Promise<ShiftItem[]> {
    return this.shifts.list(store.id);
  }

  @Get('summary')
  summary(@CurrentStore() store: Store): Promise<WeeklySummary> {
    return this.shifts.summary(store.id);
  }

  @Post()
  create(@CurrentStore() store: Store, @Body() body: unknown): Promise<ShiftItem[]> {
    return this.shifts.create(store.id, parseInput(body));
  }

  @Patch(':shiftId')
  update(
    @CurrentStore() store: Store,
    @Param('shiftId') shiftId: string,
    @Body() body: unknown,
  ): Promise<ShiftItem> {
    const { input, weekday, version } = parseUpdate(body);
    return this.shifts.update(store.id, shiftId, input, weekday, version);
  }

  @Delete(':shiftId')
  @HttpCode(204)
  async remove(@CurrentStore() store: Store, @Param('shiftId') shiftId: string): Promise<void> {
    await this.shifts.remove(store.id, shiftId);
  }
}
