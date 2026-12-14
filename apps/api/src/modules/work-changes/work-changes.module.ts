import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { WorkChangesController } from './work-changes.controller.js';
import { WorkChangesService } from './work-changes.service.js';

@Module({
  imports: [AuthModule],
  controllers: [WorkChangesController],
  providers: [WorkChangesService],
  exports: [WorkChangesService],
})
export class WorkChangesModule {}
