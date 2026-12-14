// 스케줄표 대시보드, 하루 스케줄 API e2e (명세 04-3 기준 1~6, REQ-SCH-04-01~04)
// 사장님 2명과 Session 을 DB 에 직접 생성, 실제 PostgreSQL 사용
// 기대값은 손 계산 상수. 2026-12 달력: 12/1 화요일, 월 31일
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/auth/google/callback';
process.env.WEB_ORIGIN = 'http://localhost:5173';

import { randomBytes } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';
import { PrismaService } from './../src/common/prisma.service.js';

const PROVIDER = 'GOOGLE' as const;
const UID_A = 'schedule-dashboard-e2e-owner-a';
const UID_B = 'schedule-dashboard-e2e-owner-b';

// 2026-12-16(수) 01:00 KST
const NOW = new Date('2026-12-15T16:00:00Z');
const MON = 1;
const TUE = 2;
const WED = 3;
const THU = 4;
const SAT = 6;
const WEEK_DATES = [
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  '2026-12-18',
  '2026-12-19',
  '2026-12-20',
];

const d = (s: string) => new Date(`${s}T00:00:00Z`);

type WeekCard = { date: string; staffNames: string[]; workerCount: number; noteCount: number };

describe('스케줄표 대시보드 API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerA: string;
  let ownerB: string;
  let cookieA: string;
  let storeA: string;
  let storeB: string;

  async function createOwnerWithSession(providerUserId: string) {
    const owner = await prisma.owner.create({
      data: { provider: PROVIDER, providerUserId, name: providerUserId },
    });
    const sid = randomBytes(32).toString('hex');
    await prisma.session.create({
      data: { id: sid, ownerId: owner.id, expiresAt: new Date(Date.now() + 24 * 3600 * 1000 * 365) },
    });
    return { ownerId: owner.id, cookie: `sid=${sid}` };
  }

  async function cleanup() {
    await prisma.owner.deleteMany({
      where: { provider: PROVIDER, providerUserId: { in: [UID_A, UID_B] } },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await cleanup();
    ({ ownerId: ownerA, cookie: cookieA } = await createOwnerWithSession(UID_A));
    ({ ownerId: ownerB } = await createOwnerWithSession(UID_B));
  });

  beforeEach(async () => {
    await prisma.store.deleteMany({ where: { ownerId: { in: [ownerA, ownerB] } } });
    storeA = (await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장' } })).id;
    storeB = (await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } })).id;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const dashboardUrl = (storeId: string) => `/api/stores/${storeId}/schedule/dashboard`;
  const dayUrl = (storeId: string, date: string) => `/api/stores/${storeId}/schedule/days/${date}`;
  const dashboard = (storeId: string) => http().get(dashboardUrl(storeId)).set('Cookie', cookieA);
  const day = (storeId: string, date: string) => http().get(dayUrl(storeId, date)).set('Cookie', cookieA);

  const mkStaff = (storeId: string, name: string, wage: number, extra: Record<string, unknown> = {}) =>
    prisma.staff.create({ data: { storeId, name, hourlyWage: wage, ...extra } });
  const mkShift = (staffId: string, weekday: number, startMinute: number, endMinute: number) =>
    prisma.shift.create({
      data: { staffId, weekday, startMinute, endMinute, effectiveFrom: d('2026-12-01'), effectiveTo: null },
    });
  const mkChange = (
    staffId: string,
    workDate: string,
    extra: { minutesDelta?: number; isAbsence?: boolean; memo?: string | null } = {},
  ) =>
    prisma.workChange.create({
      data: { staffId, workDate: d(workDate), minutesDelta: extra.minutesDelta ?? 0, ...extra },
    });

  // 김민지: 월·수 10~15시(주 10시간) 시급 10,500 / 이서준: 화·수·토 15~22시(주 21시간) 시급 11,000
  async function twoStaff() {
    const a = await mkStaff(storeA, '김민지', 10500);
    await mkShift(a.id, MON, 600, 900);
    await mkShift(a.id, WED, 600, 900);
    const b = await mkStaff(storeA, '이서준', 11000);
    await mkShift(b.id, TUE, 900, 1320);
    await mkShift(b.id, WED, 900, 1320);
    await mkShift(b.id, SAT, 900, 1320);
    return { a, b };
  }

  // 기준 1
  describe('1. 인증·소유·형식', () => {
    it('로그인 안 함: dashboard·days 401', async () => {
      await http().get(dashboardUrl(storeA)).expect(401);
      await http().get(dayUrl(storeA, '2026-12-16')).expect(401);
    });

    it('남의 매장 storeId: dashboard·days 404 NOT_FOUND', async () => {
      await mkStaff(storeB, '남의 직원', 10000);

      const g = await dashboard(storeB).expect(404);
      expect(g.body.code).toBe('NOT_FOUND');
      const dd = await day(storeB, '2026-12-16').expect(404);
      expect(dd.body.code).toBe('NOT_FOUND');
    });

    it.each(['2026-02-30', '2026-1-5', 'abc', '20261216'])('days/%s: 400', async (date) => {
      await day(storeA, date).expect(400);
    });
  });

  // 기준 2
  describe('2. 주간 인건비, 이번 주 7칸', () => {
    it('today, weekLaborCost 336,000, week 12/14~12/20, 수요일 2명', async () => {
      await twoStaff();

      const res = await dashboard(storeA).expect(200);

      // 김민지 10시간 × 10,500 = 105,000 / 이서준 21시간 × 11,000 = 231,000
      expect(res.body.today).toBe('2026-12-16');
      expect(res.body.weekLaborCost).toBe(336000);
      expect(res.body.week).toHaveLength(7);
      expect(res.body.week.map((w: WeekCard) => w.date)).toEqual(WEEK_DATES);
      expect(res.body.week).toEqual([
        { date: '2026-12-14', staffNames: ['김민지'], workerCount: 1, noteCount: 0 },
        { date: '2026-12-15', staffNames: ['이서준'], workerCount: 1, noteCount: 0 },
        { date: '2026-12-16', staffNames: ['김민지', '이서준'], workerCount: 2, noteCount: 0 },
        { date: '2026-12-17', staffNames: [], workerCount: 0, noteCount: 0 },
        { date: '2026-12-18', staffNames: [], workerCount: 0, noteCount: 0 },
        { date: '2026-12-19', staffNames: ['이서준'], workerCount: 1, noteCount: 0 },
        { date: '2026-12-20', staffNames: [], workerCount: 0, noteCount: 0 },
      ]);
    });

    it('특이사항 없을 때 이번 달 급여: 김민지 9일 2,700분 472,500 / 이서준 14일 5,880분 1,078,000', async () => {
      const { a, b } = await twoStaff();

      const res = await dashboard(storeA).expect(200);

      // 12월 요일 수: 월 4, 화 5, 수 5, 토 4
      expect(res.body.payroll.month).toBe('2026-12');
      expect(res.body.payroll.staff).toEqual([
        {
          staffId: a.id,
          name: '김민지',
          hourlyWage: 10500,
          workDays: 9,
          scheduledMinutes: 2700,
          changeMinutes: 0,
          totalMinutes: 2700,
          pay: 472500,
        },
        {
          staffId: b.id,
          name: '이서준',
          hourlyWage: 11000,
          workDays: 14,
          scheduledMinutes: 5880,
          changeMinutes: 0,
          totalMinutes: 5880,
          pay: 1078000,
        },
      ]);
      expect(res.body.payroll.total).toEqual({
        scheduledMinutes: 8580,
        changeMinutes: 0,
        totalMinutes: 8580,
        pay: 1550500,
      });
      expect(res.body.monthLaborCost).toBe(1550500);
      expect(res.body.monthMinutes).toBe(8580);
    });
  });

  // 기준 3
  describe('3. 특이사항 반영', () => {
    it('12/15 결근(이서준), 12/14 +90분(김민지): noteCount, 직원별 changeMinutes·totalMinutes·pay, monthLaborCost', async () => {
      const { a, b } = await twoStaff();
      await mkChange(b.id, '2026-12-15', { isAbsence: true });
      await mkChange(a.id, '2026-12-14', { minutesDelta: 90 });

      const res = await dashboard(storeA).expect(200);

      const week = res.body.week as WeekCard[];
      expect(week.map((w) => w.noteCount)).toEqual([1, 1, 0, 0, 0, 0, 0]);
      // 결근 직원도 근무자 수에 포함
      expect(week[1]).toMatchObject({ staffNames: ['이서준'], workerCount: 1 });
      // 주간 예상 인건비는 정시 스케줄표 기준이라 그대로
      expect(res.body.weekLaborCost).toBe(336000);
      // 김민지: 2,700 + 90 = 2,790분 → 46.5시간 × 10,500 = 488,250
      // 이서준: 5,880 − 420 = 5,460분 → 91시간 × 11,000 = 1,001,000
      expect(res.body.payroll.staff).toEqual([
        {
          staffId: a.id,
          name: '김민지',
          hourlyWage: 10500,
          workDays: 9,
          scheduledMinutes: 2700,
          changeMinutes: 90,
          totalMinutes: 2790,
          pay: 488250,
        },
        {
          staffId: b.id,
          name: '이서준',
          hourlyWage: 11000,
          workDays: 13,
          scheduledMinutes: 5880,
          changeMinutes: -420,
          totalMinutes: 5460,
          pay: 1001000,
        },
      ]);
      expect(res.body.payroll.total).toEqual({
        scheduledMinutes: 8580,
        changeMinutes: -330,
        totalMinutes: 8250,
        pay: 1489250,
      });
      expect(res.body.monthLaborCost).toBe(res.body.payroll.total.pay);
      expect(res.body.monthLaborCost).toBe(1489250);
      expect(res.body.monthMinutes).toBe(8250);
    });
  });

  // 기준 4
  describe('4. 퇴사 직원', () => {
    it('endedOn 12/16: payroll 포함, 12/17 이후 week 카드에서 빠짐 / 11월 퇴사는 payroll 에 없음', async () => {
      const a = await mkStaff(storeA, '김민지', 10500);
      await mkShift(a.id, WED, 600, 900);
      const c = await mkStaff(storeA, '박퇴사', 10000, { endedOn: d('2026-12-16') });
      await mkShift(c.id, WED, 600, 720);
      await mkShift(c.id, THU, 600, 720);
      const old = await mkStaff(storeA, '작년퇴사', 10000, { endedOn: d('2026-11-30') });
      await mkShift(old.id, WED, 600, 720);

      const res = await dashboard(storeA).expect(200);

      const week = res.body.week as WeekCard[];
      // 12/16(퇴사일 당일)은 포함, 12/17 은 제외
      expect(week[2]).toMatchObject({ date: '2026-12-16', staffNames: ['김민지', '박퇴사'], workerCount: 2 });
      expect(week[3]).toMatchObject({ date: '2026-12-17', staffNames: [], workerCount: 0 });
      // 박퇴사: 수 12/2·9·16 + 목 12/3·10 = 5일, 2시간 × 5 = 600분 → 10시간 × 10,000 = 100,000
      // 김민지: 수 5일 1,500분 → 25시간 × 10,500 = 262,500
      expect(res.body.payroll.staff.map((s: { name: string }) => s.name)).toEqual(['김민지', '박퇴사']);
      expect(res.body.payroll.staff[1]).toEqual({
        staffId: c.id,
        name: '박퇴사',
        hourlyWage: 10000,
        workDays: 5,
        scheduledMinutes: 600,
        changeMinutes: 0,
        totalMinutes: 600,
        pay: 100000,
      });
      expect(res.body.payroll.total.pay).toBe(362500);
      expect(res.body.monthLaborCost).toBe(362500);
      expect(res.body.monthMinutes).toBe(2100);
    });
  });

  // 기준 5
  describe('5. days/:date', () => {
    it('결근 직원 isAbsent true, shifts 시작 순, notes 1건 minutes −420', async () => {
      // 김민지: 화 18~22시, 11~14시 (일부러 거꾸로 생성)
      const a = await mkStaff(storeA, '김민지', 10500);
      await mkShift(a.id, TUE, 1080, 1320);
      await mkShift(a.id, TUE, 660, 840);
      const b = await mkStaff(storeA, '이서준', 11000);
      await mkShift(b.id, TUE, 900, 1320);
      const absent = await mkChange(b.id, '2026-12-15', { isAbsence: true, memo: '병가' });

      const res = await day(storeA, '2026-12-15').expect(200);

      expect(res.body.date).toBe('2026-12-15');
      expect(res.body.workers).toEqual([
        {
          staffId: a.id,
          name: '김민지',
          shifts: [
            { startMinute: 660, endMinute: 840 },
            { startMinute: 1080, endMinute: 1320 },
          ],
          isAbsent: false,
        },
        {
          staffId: b.id,
          name: '이서준',
          shifts: [{ startMinute: 900, endMinute: 1320 }],
          isAbsent: true,
        },
      ]);
      expect(res.body.notes).toHaveLength(1);
      expect(res.body.notes[0]).toMatchObject({
        id: absent.id,
        staffId: b.id,
        staffName: '이서준',
        workDate: '2026-12-15',
        isAbsence: true,
        memo: '병가',
        minutes: -420,
        amount: -77000,
      });
    });

    it('근무·특이사항 없는 날: workers·notes 빈 배열', async () => {
      await twoStaff();

      const res = await day(storeA, '2026-12-17').expect(200);

      expect(res.body).toEqual({ date: '2026-12-17', workers: [], notes: [] });
    });

    it('퇴사 다음 날은 workers 에서 빠지고 퇴사일 당일은 포함', async () => {
      const c = await mkStaff(storeA, '박퇴사', 10000, { endedOn: d('2026-12-16') });
      await mkShift(c.id, WED, 600, 720);
      await mkShift(c.id, THU, 600, 720);

      const onEnd = await day(storeA, '2026-12-16').expect(200);
      const after = await day(storeA, '2026-12-17').expect(200);

      expect(onEnd.body.workers.map((w: { name: string }) => w.name)).toEqual(['박퇴사']);
      expect(after.body.workers).toEqual([]);
    });
  });

  // 기준 6
  describe('6. 다른 매장 데이터 안 섞임', () => {
    it('남의 매장 직원·근무·특이사항은 dashboard·days 에 없음', async () => {
      const mine = await mkStaff(storeA, '김민지', 10500);
      await mkShift(mine.id, WED, 600, 900);
      const other = await mkStaff(storeB, '남의 직원', 20000);
      await mkShift(other.id, WED, 600, 1200);
      await mkChange(other.id, '2026-12-16', { minutesDelta: 60 });

      const res = await dashboard(storeA).expect(200);

      expect(res.body.week[2]).toEqual({ date: '2026-12-16', staffNames: ['김민지'], workerCount: 1, noteCount: 0 });
      expect(res.body.weekLaborCost).toBe(52500);
      expect(res.body.payroll.staff.map((s: { name: string }) => s.name)).toEqual(['김민지']);
      expect(res.body.payroll.total.changeMinutes).toBe(0);
      // 김민지 수요일 5일 1,500분 → 25시간 × 10,500 = 262,500
      expect(res.body.monthLaborCost).toBe(262500);

      const dd = await day(storeA, '2026-12-16').expect(200);
      expect(dd.body.workers.map((w: { name: string }) => w.name)).toEqual(['김민지']);
      expect(dd.body.notes).toEqual([]);
    });
  });
});
