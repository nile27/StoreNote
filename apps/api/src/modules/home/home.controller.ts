import { Controller, Get, UseGuards } from '@nestjs/common';
import type { Store } from '@prisma/client';
import type { HomeSummary } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { HomeService } from './home.service.js';

@Controller('stores/:storeId/home')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get()
  summary(@CurrentStore() store: Store): Promise<HomeSummary> {
    return this.home.summary(store.id);
  }
}
