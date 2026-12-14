import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Staff } from '@prisma/client';
import type { StaffItem } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { todayInSeoul } from '../../common/today.js';

type StaffInputValue = { name: string; hourlyWage: number };

const CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';

const toItem = (s: Staff): StaffItem => ({ id: s.id, name: s.name, hourlyWage: s.hourlyWage, version: s.version });

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  // 퇴사 처리(endedOn)한 직원 제외, 만든 순서
  async list(storeId: string): Promise<StaffItem[]> {
    const rows = await this.prisma.staff.findMany({
      where: { storeId, endedOn: null },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toItem);
  }

  async create(storeId: string, input: StaffInputValue): Promise<StaffItem> {
    return toItem(await this.prisma.staff.create({ data: { storeId, ...input } }));
  }

  // version 조건 일괄 수정. 0건이면 존재 확인 후 404 또는 409
  async update(storeId: string, staffId: string, input: StaffInputValue, version: number): Promise<StaffItem> {
    const { count } = await this.prisma.staff.updateMany({
      where: { id: staffId, storeId, endedOn: null, version },
      data: { ...input, version: { increment: 1 } },
    });
    if (count === 0) {
      const exists = await this.prisma.staff.findFirst({ where: { id: staffId, storeId, endedOn: null } });
      if (!exists) throw new NotFoundException('직원을 찾을 수 없어요');
      throw new ConflictException(CONFLICT_MESSAGE);
    }
    return { id: staffId, ...input, version: version + 1 };
  }

  // 행·근무 기록은 남기고 endedOn 만 기록
  async remove(storeId: string, staffId: string): Promise<void> {
    const { count } = await this.prisma.staff.updateMany({
      where: { id: staffId, storeId, endedOn: null },
      data: { endedOn: todayInSeoul() },
    });
    if (count === 0) throw new NotFoundException('직원을 찾을 수 없어요');
  }
}
