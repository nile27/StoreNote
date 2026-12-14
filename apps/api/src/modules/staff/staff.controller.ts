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
import { validateStaffInput } from '@gagenote/shared';
import type { StaffItem } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { StaffService } from './staff.service.js';

// 입력 검사 실패 시 400 (첫 오류 message)
function parseInput(body: unknown): { name: string; hourlyWage: number } {
  const result = validateStaffInput(body);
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

@Controller('stores/:storeId/staff')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(@CurrentStore() store: Store): Promise<StaffItem[]> {
    return this.staff.list(store.id);
  }

  @Post()
  create(@CurrentStore() store: Store, @Body() body: unknown): Promise<StaffItem> {
    return this.staff.create(store.id, parseInput(body));
  }

  @Patch(':staffId')
  update(
    @CurrentStore() store: Store,
    @Param('staffId') staffId: string,
    @Body() body: unknown,
  ): Promise<StaffItem> {
    return this.staff.update(store.id, staffId, parseInput(body), parseVersion(body));
  }

  @Delete(':staffId')
  @HttpCode(204)
  async remove(@CurrentStore() store: Store, @Param('staffId') staffId: string): Promise<void> {
    await this.staff.remove(store.id, staffId);
  }
}
