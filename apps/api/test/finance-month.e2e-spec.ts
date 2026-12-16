// 월별 손익 API e2e (명세 06-3 기준 7~12, REQ-SAL-02-01~05)
// 사장님 2명과 Session 을 DB 에 직접 생성, 실제 PostgreSQL 사용. 지난달 데이터는 DB 로 날짜 지정
import { randomBytes } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';
import { PrismaService } from './../src/common/prisma.service.js';

const PROVIDER = 'GOOGLE' as const;
const UID_A = 'finance-month-e2e-owner-a';
const UID_B = 'finance-month-e2e-owner-b';

const pad = (n: number) => String(n).padStart(2, '0');
const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
const seoulTodayIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  );
const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
};
const daysIn = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const mondayOf = (iso: string) => {
  const t = date(iso);
  const off = (t.getUTCDay() + 6) % 7;
  return new Date(t.getTime() - off * 86400000).toISOString().slice(0, 10);
};

type MonthDay = { date: string; channelAmounts: number[]; salesTotal: number; expenseTotal: number; net: number };
type MonthWeek = {
  index: number;
  from: string;
  to: string;
  channelAmounts: number[];
  salesTotal: number;
  expenseTotal: number;
  net: number;
  hasData: boolean;
  inProgress: boolean;
};
type MonthBody = {
  month: string;
  channels: string[];
  days: MonthDay[];
  weeks: MonthWeek[];
  total: { channelAmounts: number[]; salesTotal: number; expenseTotal: number; net: number };
};
type Overview = {
  salesTotal: number;
  expenseTotal: number;
  net: number;
  channels: { name: string; amount: number; ratio: number | null }[];
  parts: { fixedCost: number; labor: number; other: number; net: number };
  partRatios: { fixedCost: number | null; labor: number | null; other: number | null; net: number | null };
  fixedCostNames: string[];
};

describe('월별 손익 API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerA: string;
  let ownerB: string;
  let cookieA: string;
  let storeA: string;
  let storeB: string;
  let today: string;
  let thisMonth: string;
  let LM: string; // 지난달 YYYY-MM
  let NM: string; // 다음 달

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
    LM = shiftMonth(thisMonth, -1);
    NM = shiftMonth(thisMonth, 1);
    await prisma.store.deleteMany({ where: { ownerId: { in: [ownerA, ownerB] } } });
    storeA = (await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장' } })).id;
    storeB = (await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } })).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const base = (storeId: string) => `/api/stores/${storeId}/finance`;
  const get = (path: string, storeId = storeA) => http().get(`${base(storeId)}${path}`).set('Cookie', cookieA);
  const month = async (m: string, storeId = storeA) => (await get(`/months/${m}`, storeId).expect(200)).body as MonthBody;
  const d = (m: string, day: number) => `${m}-${pad(day)}`;

  const mkSale = (storeId: string, iso: string, channelName: string, amount: number) =>
    prisma.dailySale.create({ data: { storeId, saleDate: date(iso), channelName, amount } });
  const mkExpense = (storeId: string, iso: string, name: string, amount: number) =>
    prisma.expense.create({ data: { storeId, expenseDate: date(iso), name, amount } });
  // 그날만 근무 +240분(4시간): 직원 1명, 시급 10,000원 → 그날 인건비 40,000
  async function mkLabor(storeId: string, iso: string) {
    const staff = await prisma.staff.create({ data: { storeId, name: '김민지', hourlyWage: 10000 } });
    await prisma.workChange.create({ data: { staffId: staff.id, workDate: date(iso), minutesDelta: 240 } });
  }
  const mkCost = (storeId: string, name: string, amount: number, extra: Record<string, unknown> = {}) =>
    prisma.fixedCost.create({
      data: { storeId, name, amount, cycle: 'MONTHLY', dueDay: 5, startOn: date('2020-01-01'), ...extra },
    });

  // 지난달 표본
  //   1일: 매장 600,000 + 배민 400,000, 포장재 20,000 → 매출 1,000,000 지출 20,000 순수익 980,000
  //   2일: 매장 100,000 → 100,000 / 0 / 100,000
  //   5일: 월세(MONTHLY 5일) 100,000 → 0 / 100,000 / -100,000
  //  10일: 쿠팡이츠 50,000, 세제 5,000, 행주 3,000 → 50,000 / 8,000 / 42,000
  //  15일: 인건비 40,000 → 0 / 40,000 / -40,000
  async function seedLastMonth(storeId: string) {
    await mkSale(storeId, d(LM, 1), '매장', 600000);
    await mkSale(storeId, d(LM, 1), '배민', 400000);
    await mkSale(storeId, d(LM, 2), '매장', 100000);
    await mkSale(storeId, d(LM, 10), '쿠팡이츠', 50000);
    await mkExpense(storeId, d(LM, 1), '포장재', 20000);
    await mkExpense(storeId, d(LM, 10), '세제', 5000);
    await mkExpense(storeId, d(LM, 10), '행주', 3000);
    await mkCost(storeId, '월세', 100000);
    await mkLabor(storeId, d(LM, 15));
  }

  // 성공 기준 7
  describe('7. 인증·소유·월 형식', () => {
    const paths = (m: string) => [`/overview`, `/months/${m}`, `/months/${m}/expenses`, `/months/${m}/export`];

    it('7: 로그인 안 함: 네 경로 전부 401', async () => {
      for (const p of paths(LM)) await http().get(`${base(storeA)}${p}`).expect(401);
    });

    it('7: 남의 매장 storeId: 네 경로 전부 404', async () => {
      await mkSale(storeB, d(LM, 1), '남의 채널', 1000);
      for (const p of paths(LM)) {
        const res = await get(p, storeB).expect(404);
        expect(res.body.code).toBe('NOT_FOUND');
      }
    });

    it.each(['2026-13', '2026-1', 'abc', '2026-00', '202612'])('7: :month "%s" → 400 (months·expenses·export)', async (m) => {
      for (const p of [`/months/${m}`, `/months/${m}/expenses`, `/months/${m}/export`]) {
        const res = await get(p).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
    });
  });

  // 월 범위: 연도 2000~2099 밖은 400
  describe('7-1. 월 연도 범위', () => {
    it.each(['0001-01', '1999-12', '2100-01'])('7-1: :month "%s" → 400 (months·expenses·export)', async (m) => {
      for (const p of [`/months/${m}`, `/months/${m}/expenses`, `/months/${m}/export`]) {
        const res = await get(p).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
    });

    it('7-1: :month "2000-01"·"2099-12" 은 200 (months·expenses·export)', async () => {
      for (const m of ['2000-01', '2099-12']) {
        for (const p of [`/months/${m}`, `/months/${m}/expenses`, `/months/${m}/export`]) {
          await get(p).expect(200);
        }
      }
    });
  });

  // 성공 기준 8
  describe('8. months', () => {
    it('8: 지난달 날짜별 값, 채널 순서, 값 있는 날만, 날짜 순', async () => {
      await seedLastMonth(storeA);

      const body = await month(LM);

      expect(body.month).toBe(LM);
      expect(body.channels).toEqual(['매장', '배민', '쿠팡이츠']);
      expect(body.days).toEqual([
        { date: d(LM, 1), channelAmounts: [600000, 400000, 0], salesTotal: 1000000, expenseTotal: 20000, net: 980000 },
        { date: d(LM, 2), channelAmounts: [100000, 0, 0], salesTotal: 100000, expenseTotal: 0, net: 100000 },
        { date: d(LM, 5), channelAmounts: [0, 0, 0], salesTotal: 0, expenseTotal: 100000, net: -100000 },
        { date: d(LM, 10), channelAmounts: [0, 0, 50000], salesTotal: 50000, expenseTotal: 8000, net: 42000 },
        { date: d(LM, 15), channelAmounts: [0, 0, 0], salesTotal: 0, expenseTotal: 40000, net: -40000 },
      ]);
    });

    it('8: total = 날짜 합, 주 소계 = 그 주 날짜 합 (월~일, 그 달에 걸친 부분)', async () => {
      await seedLastMonth(storeA);

      const body = await month(LM);

      expect(body.total).toEqual({
        channelAmounts: [700000, 400000, 50000],
        salesTotal: 1150000,
        expenseTotal: 168000,
        net: 982000,
      });
      // 기대 주 구간은 테스트에서 월~일 규칙으로 계산
      const last = daysIn(LM);
      const starts = new Set<string>([d(LM, 1)]);
      for (let day = 1; day <= last; day++) {
        const iso = d(LM, day);
        if (mondayOf(iso) === iso) starts.add(iso);
      }
      const ordered = [...starts].sort();
      expect(body.weeks).toHaveLength(ordered.length);
      body.weeks.forEach((w, i) => {
        const from = ordered[i];
        const to = i + 1 < ordered.length ? new Date(date(ordered[i + 1]).getTime() - 86400000).toISOString().slice(0, 10) : d(LM, last);
        expect([w.index, w.from, w.to]).toEqual([i + 1, from, to]);
        const inWeek = body.days.filter((x) => x.date >= from && x.date <= to);
        expect(w.salesTotal).toBe(inWeek.reduce((s, x) => s + x.salesTotal, 0));
        expect(w.expenseTotal).toBe(inWeek.reduce((s, x) => s + x.expenseTotal, 0));
        expect(w.net).toBe(inWeek.reduce((s, x) => s + x.net, 0));
        expect(w.hasData).toBe(inWeek.length > 0);
        expect(w.inProgress).toBe(false);
      });
      expect(body.weeks.reduce((s, w) => s + w.net, 0)).toBe(body.total.net);
    });

    it('8: 값이 없는 달(다음 달): days 빈 배열, total 0', async () => {
      await mkSale(storeA, d(NM, 3), '미래', 1000);

      const body = await month(NM);

      expect(body.days).toEqual([]);
      expect(body.total).toMatchObject({ salesTotal: 0, expenseTotal: 0, net: 0 });
      expect(body.weeks.every((w) => !w.hasData)).toBe(true);
    });

    it('8: 이번 달은 오늘까지만: 오늘 값은 들어가고 다음 달 값은 없음, 오늘이 든 주 inProgress', async () => {
      await mkSale(storeA, today, '매장', 70000);

      const body = await month(thisMonth);

      expect(body.days.map((x) => x.date)).toEqual([today]);
      expect(body.days[0]).toMatchObject({ salesTotal: 70000, expenseTotal: 0, net: 70000 });
      const progress = body.weeks.filter((w) => w.inProgress);
      expect(progress).toHaveLength(1);
      expect(progress[0].from <= today && today <= progress[0].to).toBe(true);
    });
  });

  // 성공 기준 9
  describe('9. overview', () => {
    it('9: 이번 달 매출·지출·순수익, 채널 비율, parts·partRatios, fixedCostNames, 지난달 비율, lastMonthLabel', async () => {
      // 이번 달 (오늘 하루): 매출 매장 800,000 + 배민 200,000, 기타 지출 50,000, 고정비 DAILY 1,000(오늘 시작), 인건비 40,000
      await mkSale(storeA, today, '매장', 800000);
      await mkSale(storeA, today, '배민', 200000);
      await mkExpense(storeA, today, '재료', 50000);
      await mkCost(storeA, '배달 대행', 1000, { cycle: 'DAILY', dueDay: null, startOn: date(today) });
      await mkLabor(storeA, today);
      // 지난달: 매장 300,000 + 배민 100,000, 기타 지출 80,000
      await mkSale(storeA, d(LM, 3), '매장', 300000);
      await mkSale(storeA, d(LM, 3), '배민', 100000);
      await mkExpense(storeA, d(LM, 3), '재료', 80000);

      const body = (await get('/overview').expect(200)).body as {
        thisMonth: Overview;
        lastMonth: Overview;
        lastMonthLabel: string;
      };

      expect(body.lastMonthLabel).toBe(`${Number(LM.slice(5))}월`);
      expect(body.thisMonth).toEqual({
        salesTotal: 1000000,
        expenseTotal: 91000,
        net: 909000,
        channels: [
          { name: '매장', amount: 800000, ratio: 80 },
          { name: '배민', amount: 200000, ratio: 20 },
        ],
        parts: { fixedCost: 1000, labor: 40000, other: 50000, net: 909000 },
        partRatios: { fixedCost: 0.1, labor: 4, other: 5, net: 90.9 },
        fixedCostNames: ['배달 대행'],
      });
      expect(body.lastMonth).toEqual({
        salesTotal: 400000,
        expenseTotal: 80000,
        net: 320000,
        channels: [
          { name: '매장', amount: 300000, ratio: 75 },
          { name: '배민', amount: 100000, ratio: 25 },
        ],
        parts: { fixedCost: 0, labor: 0, other: 80000, net: 320000 },
        partRatios: { fixedCost: 0, labor: 0, other: 20, net: 80 },
        fixedCostNames: [],
      });
    });

    it('9: 매출 0 이면 비율 null, 채널 없음', async () => {
      await mkExpense(storeA, today, '재료', 5000);

      const body = (await get('/overview').expect(200)).body as { thisMonth: Overview; lastMonth: Overview };

      expect(body.thisMonth).toMatchObject({ salesTotal: 0, expenseTotal: 5000, net: -5000, channels: [] });
      expect(body.thisMonth.partRatios).toEqual({ fixedCost: null, labor: null, other: null, net: null });
      expect(body.lastMonth.salesTotal).toBe(0);
      expect(body.lastMonth.partRatios.net).toBeNull();
    });

    it('9: fixedCostNames 는 만든 순서, 그 기간에 한 번이라도 잡힌 고정비만', async () => {
      await mkCost(storeA, '둘째', 1000, { cycle: 'DAILY', dueDay: null, startOn: date(today), createdAt: new Date('2026-02-01T00:00:00Z') });
      await mkCost(storeA, '첫째', 1000, { cycle: 'DAILY', dueDay: null, startOn: date(today), createdAt: new Date('2026-01-01T00:00:00Z') });
      await mkCost(storeA, '내일부터', 1000, { cycle: 'DAILY', dueDay: null, startOn: date(shiftMonth(today.slice(0, 7), 1) + '-01') });

      const body = (await get('/overview').expect(200)).body as { thisMonth: Overview };

      expect(body.thisMonth.fixedCostNames).toEqual(['첫째', '둘째']);
    });
  });

  // 성공 기준 10
  describe('10. expenses', () => {
    it('10: 그 달 기타 지출만 최근 날짜부터(같은 날은 나중에 만든 것 먼저), 합계 네 값', async () => {
      await seedLastMonth(storeA);
      await mkExpense(storeA, d(NM, 2), '미래 지출', 999); // 다른 달: 제외
      await mkExpense(storeA, d(shiftMonth(LM, -1), 28), '전전달', 999); // 다른 달: 제외

      const body = (await get(`/months/${LM}/expenses`).expect(200)).body as {
        items: { id: string; date: string; name: string; amount: number }[];
        otherTotal: number;
        fixedCostTotal: number;
        laborTotal: number;
        expenseTotal: number;
      };

      expect(body.items.map(({ date: dt, name, amount }) => ({ date: dt, name, amount }))).toEqual([
        { date: d(LM, 10), name: '행주', amount: 3000 },
        { date: d(LM, 10), name: '세제', amount: 5000 },
        { date: d(LM, 1), name: '포장재', amount: 20000 },
      ]);
      expect(body.items.every((i) => typeof i.id === 'string')).toBe(true);
      expect(body).toMatchObject({ otherTotal: 28000, fixedCostTotal: 100000, laborTotal: 40000, expenseTotal: 168000 });
      expect(body.otherTotal + body.fixedCostTotal + body.laborTotal).toBe(body.expenseTotal);
    });

    it('10: 값 없는 달: items 빈 배열, 합계 0', async () => {
      const body = (await get(`/months/${NM}/expenses`).expect(200)).body;
      expect(body).toEqual({ items: [], otherTotal: 0, fixedCostTotal: 0, laborTotal: 0, expenseTotal: 0 });
    });
  });

  // 성공 기준 11
  describe('11. export', () => {
    it('11: text/csv utf-8, BOM, filename 에 월, 줄 수 = 머리 + 날짜 줄 + 소계 줄 + 합계', async () => {
      await seedLastMonth(storeA);
      const monthBody = await month(LM);

      const res = await get(`/months/${LM}/export`).expect(200);

      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.headers['content-type']).toMatch(/charset=utf-8/i);
      const disposition = decodeURIComponent(res.headers['content-disposition'] as string);
      expect(disposition).toContain('attachment');
      expect(disposition).toContain(`손익-${LM}.csv`);
      const text: string = res.text;
      expect(text.charCodeAt(0)).toBe(0xfeff);
      const lines = text.replace('﻿', '').split(/\r?\n/).filter((l) => l !== '');
      const subtotalLines = monthBody.weeks.filter((w) => w.hasData).length;
      expect(lines).toHaveLength(1 + monthBody.days.length + subtotalLines + 1);
      expect(lines[0]).toBe('날짜,매장,배민,쿠팡이츠,매출 합,지출,순수익');
      expect(lines).toContain(`${d(LM, 1)},600000,400000,0,1000000,20000,980000`);
      expect(lines).toContain(`${d(LM, 5)},0,0,0,0,100000,-100000`);
      expect(lines[lines.length - 1]).toBe('합계,700000,400000,50000,1150000,168000,982000');
      expect(lines.filter((l) => /^\d+주차 소계/.test(l))).toHaveLength(subtotalLines);
    });

    it('11: 쉼표 든 채널 이름은 따옴표로 감쌈', async () => {
      await mkSale(storeA, d(LM, 1), '배민, 본점', 1000);

      const res = await get(`/months/${LM}/export`).expect(200);

      expect(res.text.replace('﻿', '').split(/\r?\n/)[0]).toBe('날짜,"배민, 본점",매출 합,지출,순수익');
    });
  });

  // 성공 기준 12
  describe('12. 다른 매장 데이터 안 섞임', () => {
    it('12: 남의 매장 매출·지출·고정비·인건비는 months·overview·expenses·export 에 안 들어옴', async () => {
      await seedLastMonth(storeA);
      const before = await month(LM);
      await seedLastMonth(storeB);
      await mkSale(storeB, today, '남의 채널', 9999999);
      await mkCost(storeB, '남의 고정비', 77777, { cycle: 'DAILY', dueDay: null });

      expect(await month(LM)).toEqual(before);
      const ov = (await get('/overview').expect(200)).body as { thisMonth: Overview; lastMonth: Overview };
      expect(ov.thisMonth.salesTotal).toBe(0);
      expect(ov.thisMonth.fixedCostNames).not.toContain('남의 고정비');
      expect(ov.lastMonth.channels.map((c) => c.name)).toEqual(['매장', '배민', '쿠팡이츠']);
      const ex = (await get(`/months/${LM}/expenses`).expect(200)).body as { items: unknown[]; expenseTotal: number };
      expect(ex.items).toHaveLength(3);
      expect(ex.expenseTotal).toBe(168000);
      const csv = (await get(`/months/${LM}/export`).expect(200)).text as string;
      expect(csv).not.toContain('남의 채널');
    });
  });
});
