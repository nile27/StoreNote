import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceController } from './finance.controller.js';
import { FixedCostsController } from './fixed-costs.controller.js';
import { FixedCostsService } from './fixed-costs.service.js';
import { FinanceService } from './finance.service.js';

@Module({
  imports: [AuthModule],
  controllers: [FinanceController, FixedCostsController],
  providers: [FinanceService, FixedCostsService],
})
export class FinanceModule {}
