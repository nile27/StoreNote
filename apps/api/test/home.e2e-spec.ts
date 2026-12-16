// 홈 요약 API e2e (명세 07-2 기준 1~7, REQ-HOM-01-01)
// 사장님 2명과 Session 을 DB 에 직접 생성, 실제 PostgreSQL 사용. 오늘은 서버와 같은 서울 날짜
// 가정한 응답: GET /api/stores/:storeId/home → HomeSummary (명세 설계 결정 그대로)
import { randomBytes } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';
import { PrismaService } from './../src/common/prisma.service.js';

const PROVIDER = 'GOOGLE' as const;
const UID_A = 'home-e2e-owner-a';
const UID_B = 'home-e2e-owner-b';

const pad = (n: number) => String(n).padStart(2, '0');
const d0 = (iso: string) => new Date(`${iso}T00:00:00Z`);
const seoulTodayIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  );
const addDays = (iso: string, delta: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
};
const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
};

type Summary = { salesTotal: number; expenseTotal: number; net: number };
type ScheduleItem = { id: string; title: string; repeat: string; startDate: string; date: string; done: boolean; version: number };
type Home = {
  date: string;
  thisMonth: Summary;
  months: { month: string; label: string; net: number; barRatio: number }[];
  today: { net: number };
  purchase: { count: number; items: { id: string; name: string; unit: string; needQty: number }[] };
  todayWorkers: { staffId: string; name: string; shifts: { startMinute: number; endMinute: number }[] }[];
  upcoming: ScheduleItem[];
};

describe('홈 요약 API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerA: string;
  let ownerB: string;
  let cookieA: string;
  let storeA: string;
  let storeB: string;
  let today: string;
  let thisMonth: string;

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
    today = seoulTodayIso();
    thisMonth = today.slice(0, 7);
    await prisma.store.deleteMany({ where: { ownerId: { in: [ownerA, ownerB] } } });
    storeA = (await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장' } })).id;
    storeB = (await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } })).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const authed = (path: string) => http().get(path).set('Cookie', cookieA);
  const home = async (storeId = storeA) => (await authed(`/api/stores/${storeId}/home`).expect(200)).body as Home;

  const mkSale = (storeId: string, iso: string, channelName: string, amount: number) =>
    prisma.dailySale.create({ data: { storeId, saleDate: d0(iso), channelName, amount } });
  const mkExpense = (storeId: string, iso: string, name: string, amount: number) =>
    prisma.expense.create({ data: { storeId, expenseDate: d0(iso), name, amount } });
  const mkItem = (storeId: string, name: string, unit: string, baseQty: number, currentQty: number, extra: Record<string, unknown> = {}) =>
    prisma.item.create({ data: { storeId, name, unit, baseQty, currentQty, ...extra } });
  const mkSchedule = (storeId: string, title: string, startDate: string, repeat = 'ONCE') =>
    prisma.schedule.create({ data: { storeId, title, startDate: d0(startDate), repeat: repeat as 'ONCE' } });
  // 오늘 요일 근무 (효력 2020-01-01 부터)
  async function mkWorker(storeId: string, name: string, startMinute: number, endMinute: number, wage = 10000) {
    const staff = await prisma.staff.create({ data: { storeId, name, hourlyWage: wage } });
    await prisma.shift.create({
      data: { staffId: staff.id, weekday: d0(today).getUTCDay(), startMinute, endMinute, effectiveFrom: d0('2020-01-01') },
    });
    return staff;
  }

  // 성공 기준 1
  describe('1. 인증·소유', () => {
    it('1: 로그인 안 함: 401', async () => {
      await http().get(`/api/stores/${storeA}/home`).expect(401);
    });

    it('1: 남의 매장 storeId: 404 NOT_FOUND (내 매장은 200)', async () => {
      await home(storeA);
      const res = await authed(`/api/stores/${storeB}/home`).expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 2
  it('2: 데이터 없는 새 매장: thisMonth 0·0·0, months 6개 net 0·barRatio 0, today.net 0, purchase 0, todayWorkers [], upcoming []', async () => {
    const r = await home();

    expect(r.date).toBe(today);
    expect(r.thisMonth).toMatchObject({ net: 0, salesTotal: 0, expenseTotal: 0 });
    expect(r.months).toHaveLength(6);
    for (const m of r.months) {
      expect(m.net).toBe(0);
      expect(m.barRatio).toBe(0);
    }
    expect(r.today.net).toBe(0);
    expect(r.purchase).toEqual({ count: 0, items: [] });
    expect(r.todayWorkers).toEqual([]);
    expect(r.upcoming).toEqual([]);
  });

  // 성공 기준 3
  it('3: 오늘 매출 100,000·지출 30,000 + 고정비·직원 근무 → today·thisMonth 가 finance days·overview 와 같음', async () => {
    await mkSale(storeA, today, '매장', 100000);
    await mkExpense(storeA, today, '포장재', 30000);
    // 오늘이 발생일인 월 고정비 100,000, 오늘 근무 4시간 × 10,000 = 인건비 40,000
    await prisma.fixedCost.create({
      data: { storeId: storeA, name: '월세', amount: 100000, cycle: 'MONTHLY', dueDay: Number(today.slice(8)), startOn: d0('2020-01-01') },
    });
    await mkWorker(storeA, '김민지', 600, 840);

    const day = (await authed(`/api/stores/${storeA}/finance/days/${today}`).expect(200)).body as { summary: Summary };
    const overview = (await authed(`/api/stores/${storeA}/finance/overview`).expect(200)).body as {
      thisMonth: Summary;
    };

    // 고정비·인건비가 실제로 들어간 상태인지 확인 (30,000 + 100,000 + 40,000)
    expect(day.summary.expenseTotal).toBeGreaterThanOrEqual(170000);
    const r = await home();
    expect(r.today.net).toBe(day.summary.net);
    expect(r.thisMonth).toMatchObject({
      net: overview.thisMonth.net,
      salesTotal: overview.thisMonth.salesTotal,
      expenseTotal: overview.thisMonth.expenseTotal,
    });
    expect(r.months[5].net).toBe(overview.thisMonth.net);
  });

  // 성공 기준 4
  describe('4. months', () => {
    it('4: 6개, 마지막이 이번 달, 오래된 달 → 이번 달 순서, month "YYYY-MM"·label "N월"', async () => {
      const r = await home();

      expect(r.months.map((m) => m.month)).toEqual([-5, -4, -3, -2, -1, 0].map((n) => shiftMonth(thisMonth, n)));
      expect(r.months.map((m) => m.label)).toEqual(
        [-5, -4, -3, -2, -1, 0].map((n) => `${Number(shiftMonth(thisMonth, n).slice(5))}월`),
      );
    });

    it('4: 이번 달 net 최대면 이번 달 barRatio 1, 다른 달은 |net| ÷ 최대 |net| (소수 그대로), 음수 달도 |net| 기준', async () => {
      await mkSale(storeA, today, '매장', 1000000);
      await mkSale(storeA, `${shiftMonth(thisMonth, -1)}-01`, '매장', 300000);
      await mkSale(storeA, `${shiftMonth(thisMonth, -2)}-01`, '매장', 100000);
      await mkExpense(storeA, `${shiftMonth(thisMonth, -3)}-01`, '적자', 50000);

      const r = await home();
      const by = (n: number) => r.months[5 + n];

      expect(by(0).net).toBe(1000000);
      expect(by(0).barRatio).toBe(1);
      expect(by(-1).net).toBe(300000);
      expect(by(-1).barRatio).toBeCloseTo(0.3, 10);
      expect(by(-2).barRatio).toBeCloseTo(0.1, 10);
      expect(by(-3).net).toBe(-50000);
      expect(by(-3).barRatio).toBeCloseTo(0.05, 10);
      expect(by(-4).barRatio).toBe(0);
      expect(by(-5).barRatio).toBe(0);
    });

    it('4: 적자만 있는 달이 있으면 그 달 barRatio 1 (지난달 -50,000, 나머지 0)', async () => {
      await mkExpense(storeA, `${shiftMonth(thisMonth, -1)}-01`, '적자', 50000);
      const r = await home();
      expect(r.months[4].net).toBe(-50000);
      expect(r.months.map((m) => m.barRatio)).toEqual([0, 0, 0, 0, 1, 0]);
    });

    it('4: 이번 달 -500,000 이 가장 크면 이번 달 barRatio 1, 지난달 +100,000 은 0.2', async () => {
      await mkExpense(storeA, today, '큰 지출', 500000);
      await mkSale(storeA, `${shiftMonth(thisMonth, -1)}-01`, '매장', 100000);
      const r = await home();
      expect(r.months[5].net).toBe(-500000);
      expect(r.months[5].barRatio).toBe(1);
      expect(r.months[4].barRatio).toBeCloseTo(0.2, 10);
    });

    it('4: 6개월 모두 net 0 이면 barRatio 모두 0', async () => {
      const r = await home();
      expect(r.months.map((m) => m.barRatio)).toEqual([0, 0, 0, 0, 0, 0]);
    });
  });

  // 성공 기준 5
  it('5: 구매 필요 2개 → count 2, items 의 needQty·unit 이 purchase-list 와 같음, 숨긴 품목 제외', async () => {
    await mkItem(storeA, '깍두기', 'kg', 20, 6, { createdAt: new Date('2026-01-01T00:00:00Z') });
    await mkItem(storeA, '포장 용기', '개', 200, 20, { createdAt: new Date('2026-01-02T00:00:00Z') });
    await mkItem(storeA, '충분', 'kg', 10, 10);
    await mkItem(storeA, '숨김', 'kg', 20, 1, { hiddenAt: new Date() });

    const list = (await authed(`/api/stores/${storeA}/items/purchase-list`).expect(200)).body as {
      id: string;
      name: string;
      unit: string;
      needQty: number;
    }[];
    const r = await home();

    expect(r.purchase.count).toBe(2);
    expect(r.purchase.items).toEqual(list.map((i) => ({ id: i.id, name: i.name, unit: i.unit, needQty: i.needQty })));
    expect(r.purchase.items.map((i) => [i.name, i.unit, i.needQty])).toEqual([
      ['깍두기', 'kg', 14],
      ['포장 용기', '개', 180],
    ]);
  });

  it('5: 구매 필요가 4개여도 목록 전체 (개수 제한 없음)', async () => {
    for (const n of ['가', '나', '다', '라']) await mkItem(storeA, n, '개', 10, 0);
    const r = await home();
    expect(r.purchase.count).toBe(4);
    expect(r.purchase.items).toHaveLength(4);
  });

  // 성공 기준 6
  it('6: 오늘 근무 2명 + 결근 1명 → todayWorkers 2명, 결근자 제외, 생성 순, shifts 모양', async () => {
    const a = await mkWorker(storeA, '김민지', 600, 900);
    await mkWorker(storeA, '결근자', 600, 900);
    const c = await mkWorker(storeA, '박준호', 1080, 1320);
    const absent = await prisma.staff.findFirstOrThrow({ where: { storeId: storeA, name: '결근자' } });
    await prisma.workChange.create({ data: { staffId: absent.id, workDate: d0(today), minutesDelta: 0, isAbsence: true } });

    const r = await home();

    expect(r.todayWorkers).toEqual([
      { staffId: a.id, name: '김민지', shifts: [{ startMinute: 600, endMinute: 900 }] },
      { staffId: c.id, name: '박준호', shifts: [{ startMinute: 1080, endMinute: 1320 }] },
    ]);
  });

  // 성공 기준 7
  it('7: 일정 5개 → upcoming 3개, today → thisWeek → later 순서, 완료된 오늘 줄 포함', async () => {
    await mkSchedule(storeA, '60일 뒤', addDays(today, 60));
    await mkSchedule(storeA, '40일 뒤', addDays(today, 40));
    const t1 = await mkSchedule(storeA, '오늘 일정', today);
    const t2 = await mkSchedule(storeA, '오늘 완료', today);
    const tm = await mkSchedule(storeA, '내일 일정', addDays(today, 1));
    await prisma.scheduleDone.create({ data: { scheduleId: t2.id, occurrenceDate: d0(today) } });

    const list = (await authed(`/api/stores/${storeA}/schedules`).expect(200)).body as {
      today: ScheduleItem[];
      thisWeek: ScheduleItem[];
      later: ScheduleItem[];
    };
    const r = await home();

    expect(r.upcoming).toHaveLength(3);
    expect(r.upcoming.map((i) => i.id)).toEqual([t1.id, t2.id, tm.id]);
    expect(r.upcoming[1].done).toBe(true);
    expect(r.upcoming).toEqual([...list.today, ...list.thisWeek, ...list.later].slice(0, 3));
  });

  it('7: 일정이 3개 미만이면 있는 만큼, 지난 한 번 일정은 안 나옴', async () => {
    await mkSchedule(storeA, '지난', addDays(today, -3));
    const a = await mkSchedule(storeA, '오늘', today);
    const r = await home();
    expect(r.upcoming.map((i) => i.id)).toEqual([a.id]);
  });
});
