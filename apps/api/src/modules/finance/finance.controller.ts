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
import {
  isRealDate,
  validateExpenseInput,
  validateExpenseUpdateInput,
  validateSaleInput,
  validateSaleUpdateInput,
} from '@gagenote/shared';
import type { ExpenseRow, FinanceDay, SaleRow, ValidationResult } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { FinanceService } from './finance.service.js';

// 입력 검사 실패 시 400 (첫 오류 message)
function ensure<T>(result: ValidationResult<T>): T {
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

@Controller('stores/:storeId')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('finance/days/:date')
  getDay(@CurrentStore() store: Store, @Param('date') date: string): Promise<FinanceDay> {
    if (!isRealDate(date)) throw new BadRequestException('날짜를 골라 주세요.');
    return this.finance.getDay(store.id, date);
  }

  @Post('sales')
  createSale(@CurrentStore() store: Store, @Body() body: unknown): Promise<SaleRow> {
    return this.finance.createSale(store.id, ensure(validateSaleInput(body)));
  }

  @Patch('sales/:id')
  updateSale(@CurrentStore() store: Store, @Param('id') id: string, @Body() body: unknown): Promise<SaleRow> {
    return this.finance.updateSale(store.id, id, ensure(validateSaleUpdateInput(body)), parseVersion(body));
  }

  @Delete('sales/:id')
  @HttpCode(204)
  async removeSale(@CurrentStore() store: Store, @Param('id') id: string): Promise<void> {
    await this.finance.removeSale(store.id, id);
  }

  @Post('expenses')
  createExpense(@CurrentStore() store: Store, @Body() body: unknown): Promise<ExpenseRow> {
    return this.finance.createExpense(store.id, ensure(validateExpenseInput(body)));
  }

  @Patch('expenses/:id')
  updateExpense(@CurrentStore() store: Store, @Param('id') id: string, @Body() body: unknown): Promise<ExpenseRow> {
    return this.finance.updateExpense(store.id, id, ensure(validateExpenseUpdateInput(body)), parseVersion(body));
  }

  @Delete('expenses/:id')
  @HttpCode(204)
  async removeExpense(@CurrentStore() store: Store, @Param('id') id: string): Promise<void> {
    await this.finance.removeExpense(store.id, id);
  }
}
