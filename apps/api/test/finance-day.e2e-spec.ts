// 일별 입력 API e2e (명세 06-1, REQ-SAL-01-01~05)
// 사장님 2명과 Session 을 DB 에 직접 생성, 실제 PostgreSQL 사용
import { randomBytes } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';
import { PrismaService } from './../src/common/prisma.service.js';

const PROVIDER = 'GOOGLE' as const;
const UID_A = 'finance-day-e2e-owner-a';
const UID_B = 'finance-day-e2e-owner-b';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const DAY = '2026-12-10';
const OTHER_DAY = '2026-12-11';

type Row = { id: string; channelName?: string; name?: string; amount: number; version: number };
type Day = {
  date: string;
  sales: (Row & { channelName: string })[];
  expenses: (Row & { name: string })[];
  summary: { salesTotal: number; expenseTotal: number; net: number };
};

describe('일별 입력 API (e2e)', () => {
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
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const mkSale = (storeId: string, channelName: string, amount: number, extra: Record<string, unknown> = {}) =>
    prisma.dailySale.create({ data: { storeId, saleDate: date(DAY), channelName, amount, ...extra } });
  const mkExpense = (storeId: string, name: string, amount: number, extra: Record<string, unknown> = {}) =>
    prisma.expense.create({ data: { storeId, expenseDate: date(DAY), name, amount, ...extra } });

  const getDay = (storeId: string, d: string) =>
    http().get(`/api/stores/${storeId}/finance/days/${d}`).set('Cookie', cookieA);
  const day = async (storeId: string, d: string = DAY) => (await getDay(storeId, d).expect(200)).body as Day;
  const postSale = (storeId: string, body: Record<string, unknown>) =>
    http().post(`/api/stores/${storeId}/sales`).set('Cookie', cookieA).send(body);
  const patchSale = (storeId: string, id: string, body: Record<string, unknown>) =>
    http().patch(`/api/stores/${storeId}/sales/${id}`).set('Cookie', cookieA).send(body);
  const delSale = (storeId: string, id: string) =>
    http().delete(`/api/stores/${storeId}/sales/${id}`).set('Cookie', cookieA);
  const postExpense = (storeId: string, body: Record<string, unknown>) =>
    http().post(`/api/stores/${storeId}/expenses`).set('Cookie', cookieA).send(body);
  const patchExpense = (storeId: string, id: string, body: Record<string, unknown>) =>
    http().patch(`/api/stores/${storeId}/expenses/${id}`).set('Cookie', cookieA).send(body);
  const delExpense = (storeId: string, id: string) =>
    http().delete(`/api/stores/${storeId}/expenses/${id}`).set('Cookie', cookieA);

  // 성공 기준 3
  describe('3. 인증·소유', () => {
    it('3: 로그인 안 함: GET·POST·PATCH·DELETE 전부 401, 변경 없음', async () => {
      const s = await mkSale(storeA, '배민', 289000);
      const e = await mkExpense(storeA, '포장재', 9000);

      await http().get(`/api/stores/${storeA}/finance/days/${DAY}`).expect(401);
      await http().post(`/api/stores/${storeA}/sales`).send({ saleDate: DAY, channelName: '새', amount: 1 }).expect(401);
      await http().patch(`/api/stores/${storeA}/sales/${s.id}`).send({ channelName: '변경', amount: 1, version: 1 }).expect(401);
      await http().delete(`/api/stores/${storeA}/sales/${s.id}`).expect(401);
      await http().post(`/api/stores/${storeA}/expenses`).send({ expenseDate: DAY, name: '새', amount: 1 }).expect(401);
      await http().patch(`/api/stores/${storeA}/expenses/${e.id}`).send({ name: '변경', amount: 1, version: 1 }).expect(401);
      await http().delete(`/api/stores/${storeA}/expenses/${e.id}`).expect(401);

      expect(await prisma.dailySale.count({ where: { storeId: storeA } })).toBe(1);
      expect(await prisma.expense.count({ where: { storeId: storeA } })).toBe(1);
      expect((await prisma.dailySale.findUnique({ where: { id: s.id } }))?.channelName).toBe('배민');
      expect((await prisma.expense.findUnique({ where: { id: e.id } }))?.name).toBe('포장재');
    });

    it('3: 남의 매장 storeId: GET·POST·PATCH·DELETE 전부 404 (sales), 생성·변경 없음', async () => {
      const other = await mkSale(storeB, '남의 채널', 5000);

      const g = await getDay(storeB, DAY).expect(404);
      expect(g.body.code).toBe('NOT_FOUND');
      await postSale(storeB, { saleDate: DAY, channelName: '침입', amount: 1 }).expect(404);
      await patchSale(storeB, other.id, { channelName: '탈취', amount: 1, version: 1 }).expect(404);
      await delSale(storeB, other.id).expect(404);

      expect(await prisma.dailySale.count({ where: { storeId: storeB } })).toBe(1);
      const saved = await prisma.dailySale.findUnique({ where: { id: other.id } });
      expect(saved?.channelName).toBe('남의 채널');
      expect(saved?.amount).toBe(5000);
    });

    it('3: 남의 매장 storeId: POST·PATCH·DELETE 전부 404 (expenses), 생성·변경 없음', async () => {
      const other = await mkExpense(storeB, '남의 지출', 5000);

      await postExpense(storeB, { expenseDate: DAY, name: '침입', amount: 1 }).expect(404);
      await patchExpense(storeB, other.id, { name: '탈취', amount: 1, version: 1 }).expect(404);
      await delExpense(storeB, other.id).expect(404);

      expect(await prisma.expense.count({ where: { storeId: storeB } })).toBe(1);
      const saved = await prisma.expense.findUnique({ where: { id: other.id } });
      expect(saved?.name).toBe('남의 지출');
      expect(saved?.amount).toBe(5000);
    });

    it('3: 내 매장 URL 로 다른 매장 줄 PATCH·DELETE: 404, 변경 없음 (sales·expenses)', async () => {
      const s = await mkSale(storeB, '남의 채널', 5000);
      const e = await mkExpense(storeB, '남의 지출', 5000);

      await patchSale(storeA, s.id, { channelName: '탈취', amount: 1, version: 1 }).expect(404);
      await delSale(storeA, s.id).expect(404);
      await patchExpense(storeA, e.id, { name: '탈취', amount: 1, version: 1 }).expect(404);
      await delExpense(storeA, e.id).expect(404);

      expect((await prisma.dailySale.findUnique({ where: { id: s.id } }))?.channelName).toBe('남의 채널');
      expect((await prisma.expense.findUnique({ where: { id: e.id } }))?.name).toBe('남의 지출');
    });

    it('3: 없는 줄 id: PATCH·DELETE 404 NOT_FOUND (sales·expenses)', async () => {
      const ps = await patchSale(storeA, MISSING_ID, { channelName: '없음', amount: 1, version: 1 }).expect(404);
      expect(ps.body.code).toBe('NOT_FOUND');
      const ds = await delSale(storeA, MISSING_ID).expect(404);
      expect(ds.body.code).toBe('NOT_FOUND');
      await patchExpense(storeA, MISSING_ID, { name: '없음', amount: 1, version: 1 }).expect(404);
      await delExpense(storeA, MISSING_ID).expect(404);
    });
  });

  // 성공 기준 4
  describe('4. POST 와 GET 그날', () => {
    it('4: 매출 3건·지출 2건 POST → GET: 만든 순서, summary 1,038,000 / 24,500 / 1,013,500', async () => {
      const s1 = await postSale(storeA, { saleDate: DAY, channelName: '매장', amount: 648000 }).expect(201);
      await postSale(storeA, { saleDate: DAY, channelName: '배민', amount: 289000 }).expect(201);
      await postSale(storeA, { saleDate: DAY, channelName: '쿠팡이츠', amount: 101000 }).expect(201);
      await postExpense(storeA, { expenseDate: DAY, name: '포장재', amount: 9000 }).expect(201);
      await postExpense(storeA, { expenseDate: DAY, name: '세제', amount: 15500 }).expect(201);

      expect(s1.body).toEqual({ id: expect.any(String), channelName: '매장', amount: 648000, version: 1 });
      const body = await day(storeA);

      expect(body.date).toBe(DAY);
      expect(body.sales.map((r) => r.channelName)).toEqual(['매장', '배민', '쿠팡이츠']);
      expect(body.sales.map((r) => r.amount)).toEqual([648000, 289000, 101000]);
      expect(body.expenses.map((r) => r.name)).toEqual(['포장재', '세제']);
      expect(body.expenses.map((r) => r.amount)).toEqual([9000, 15500]);
      expect(body.sales[0]).toEqual({ id: s1.body.id, channelName: '매장', amount: 648000, version: 1 });
      expect(body.summary).toEqual({ salesTotal: 1038000, expenseTotal: 24500, net: 1013500 });
    });

    it('4: POST 201 은 DB 에 해당 매장·날짜로 저장, 이름 앞뒤 공백 제거', async () => {
      const res = await postExpense(storeA, { expenseDate: DAY, name: ' 포장재 ', amount: 9000 }).expect(201);
      expect(res.body).toEqual({ id: expect.any(String), name: '포장재', amount: 9000, version: 1 });
      const saved = await prisma.expense.findUnique({ where: { id: res.body.id } });
      expect(saved?.storeId).toBe(storeA);
      expect(saved?.expenseDate.toISOString().slice(0, 10)).toBe(DAY);
    });

    it('4: 다른 날 줄·다른 매장 줄은 안 섞임', async () => {
      await mkSale(storeA, '배민', 289000);
      await mkSale(storeA, '다른 날', 777000, { saleDate: date(OTHER_DAY) });
      await mkSale(storeB, '남의 매장', 555000);
      await mkExpense(storeA, '포장재', 9000);
      await mkExpense(storeA, '다른 날', 8000, { expenseDate: date(OTHER_DAY) });
      await mkExpense(storeB, '남의 매장', 4000);

      const body = await day(storeA);

      expect(body.sales.map((r) => r.channelName)).toEqual(['배민']);
      expect(body.expenses.map((r) => r.name)).toEqual(['포장재']);
      expect(body.summary).toEqual({ salesTotal: 289000, expenseTotal: 9000, net: 280000 });
      const other = await day(storeA, OTHER_DAY);
      expect(other.sales.map((r) => r.channelName)).toEqual(['다른 날']);
      expect(other.summary).toEqual({ salesTotal: 777000, expenseTotal: 8000, net: 769000 });
    });

    it('4: 줄 없는 날: 빈 배열, summary 0 / 0 / 0', async () => {
      const body = await day(storeA);
      expect(body).toEqual({
        date: DAY,
        sales: [],
        expenses: [],
        summary: { salesTotal: 0, expenseTotal: 0, net: 0 },
        expenseParts: { other: 0, fixedCost: 0, labor: 0 },
      });
    });

    it('4: 지출이 매출보다 크면 net 음수', async () => {
      await mkExpense(storeA, '재료', 5000);
      expect((await day(storeA)).summary).toEqual({ salesTotal: 0, expenseTotal: 5000, net: -5000 });
    });

    it('4: 줄 순서는 createdAt 오름차순 (새 줄이 맨 아래)', async () => {
      await mkSale(storeA, '셋째', 3, { createdAt: new Date('2026-03-01T00:00:00Z') });
      await mkSale(storeA, '첫째', 1, { createdAt: new Date('2026-01-01T00:00:00Z') });
      await mkSale(storeA, '둘째', 2, { createdAt: new Date('2026-02-01T00:00:00Z') });

      expect((await day(storeA)).sales.map((r) => r.channelName)).toEqual(['첫째', '둘째', '셋째']);
    });
  });

  // 성공 기준 5
  describe('5. PATCH', () => {
    it('5: 매출 금액 변경 → 200, version + 1, 날짜 그대로, summary 반영', async () => {
      const s = await mkSale(storeA, '배민', 289000);
      await mkSale(storeA, '매장', 100000);

      const res = await patchSale(storeA, s.id, { channelName: '배민', amount: 300000, version: 1 }).expect(200);

      expect(res.body).toEqual({ id: s.id, channelName: '배민', amount: 300000, version: 2 });
      const saved = await prisma.dailySale.findUnique({ where: { id: s.id } });
      expect(saved?.amount).toBe(300000);
      expect(saved?.version).toBe(2);
      expect(saved?.saleDate.toISOString().slice(0, 10)).toBe(DAY);
      expect((await day(storeA)).summary.salesTotal).toBe(400000);
    });

    it('5: 지출 이름·금액 변경 → 200, version + 1, summary 반영', async () => {
      const e = await mkExpense(storeA, '포장재', 9000);

      const res = await patchExpense(storeA, e.id, { name: ' 세제 ', amount: 12000, version: 1 }).expect(200);

      expect(res.body).toEqual({ id: e.id, name: '세제', amount: 12000, version: 2 });
      expect((await day(storeA)).summary).toEqual({ salesTotal: 0, expenseTotal: 12000, net: -12000 });
    });

    it('5: 옛 version: 409 CONFLICT + 문구, 값 그대로 (sales·expenses)', async () => {
      const s = await mkSale(storeA, '이전', 1000, { version: 2 });
      const e = await mkExpense(storeA, '이전', 1000, { version: 2 });

      const rs = await patchSale(storeA, s.id, { channelName: '덮어쓰기', amount: 99, version: 1 }).expect(409);
      expect(rs.body.code).toBe('CONFLICT');
      expect(rs.body.message).toBe(CONFLICT_MESSAGE);
      const re = await patchExpense(storeA, e.id, { name: '덮어쓰기', amount: 99, version: 1 }).expect(409);
      expect(re.body.message).toBe(CONFLICT_MESSAGE);

      const savedS = await prisma.dailySale.findUnique({ where: { id: s.id } });
      expect(savedS?.channelName).toBe('이전');
      expect(savedS?.amount).toBe(1000);
      expect(savedS?.version).toBe(2);
      const savedE = await prisma.expense.findUnique({ where: { id: e.id } });
      expect(savedE?.name).toBe('이전');
      expect(savedE?.amount).toBe(1000);
      expect(savedE?.version).toBe(2);
    });

    it('5: 같은 version 으로 동시 2건 (sales): 성공 1, 409 1, version 2', async () => {
      const s = await mkSale(storeA, '동시', 1000);
      const send = (amount: number) => patchSale(storeA, s.id, { channelName: '동시', amount, version: 1 });

      const results = await Promise.all([send(2000), send(3000)]);

      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(1);
      expect((await prisma.dailySale.findUnique({ where: { id: s.id } }))?.version).toBe(2);
    });

    it('5: 같은 version 으로 동시 2건 (expenses): 성공 1, 409 1, version 2', async () => {
      const e = await mkExpense(storeA, '동시', 1000);
      const send = (amount: number) => patchExpense(storeA, e.id, { name: '동시', amount, version: 1 });

      const results = await Promise.all([send(2000), send(3000)]);

      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(1);
      expect((await prisma.expense.findUnique({ where: { id: e.id } }))?.version).toBe(2);
    });

    it.each<[string, Record<string, unknown>]>([
      ['이름 빈 값', { name: '' }],
      ['이름 공백만', { name: '   ' }],
      ['이름 31자', { name: 'ㄱ'.repeat(31) }],
      ['금액 -1', { amount: -1 }],
      ['금액 1.5', { amount: 1.5 }],
      ['금액 100000001', { amount: 100_000_001 }],
      ['금액 문자열 "5"', { amount: '5' }],
      ['금액 없음', { amount: undefined }],
    ])('5: POST·PATCH %s: 400 VALIDATION_FAILED, 생성·변경 없음 (sales·expenses)', async (_label, override) => {
      const { name, ...amountOnly } = override as { name?: unknown };
      const nameOverride = name === undefined ? {} : { name };
      const saleOverride = name === undefined ? amountOnly : { channelName: name, ...amountOnly };
      const s = await mkSale(storeA, '원본', 1000);
      const e = await mkExpense(storeA, '원본', 1000);

      const cs = await postSale(storeA, { saleDate: DAY, channelName: '새', amount: 1, ...saleOverride }).expect(400);
      expect(cs.body.code).toBe('VALIDATION_FAILED');
      expect(typeof cs.body.message).toBe('string');
      const ce = await postExpense(storeA, { expenseDate: DAY, name: '새', amount: 1, ...override, ...nameOverride }).expect(400);
      expect(ce.body.code).toBe('VALIDATION_FAILED');
      expect(await prisma.dailySale.count({ where: { storeId: storeA } })).toBe(1);
      expect(await prisma.expense.count({ where: { storeId: storeA } })).toBe(1);

      const ps = await patchSale(storeA, s.id, { channelName: '변경', amount: 1, ...saleOverride, version: 1 }).expect(400);
      expect(ps.body.code).toBe('VALIDATION_FAILED');
      await patchExpense(storeA, e.id, { name: '변경', amount: 1, ...override, version: 1 }).expect(400);

      const savedS = await prisma.dailySale.findUnique({ where: { id: s.id } });
      expect(savedS?.channelName).toBe('원본');
      expect(savedS?.version).toBe(1);
      const savedE = await prisma.expense.findUnique({ where: { id: e.id } });
      expect(savedE?.name).toBe('원본');
      expect(savedE?.version).toBe(1);
    });

    it.each<[string, unknown]>([
      ['날짜 "2026-02-30"', '2026-02-30'],
      ['날짜 "abc"', 'abc'],
      ['날짜 없음', undefined],
    ])('5: POST %s: 400, 생성 없음 (sales·expenses)', async (_label, d) => {
      await postSale(storeA, { saleDate: d, channelName: '새', amount: 1 }).expect(400);
      await postExpense(storeA, { expenseDate: d, name: '새', amount: 1 }).expect(400);
      expect(await prisma.dailySale.count({ where: { storeId: storeA } })).toBe(0);
      expect(await prisma.expense.count({ where: { storeId: storeA } })).toBe(0);
    });

    it.each<[string, unknown]>([
      ['문자열 "1"', '1'],
      ['없음', undefined],
      ['소수 1.5', 1.5],
    ])('5: PATCH version %s: 400, 변경 없음', async (_label, version) => {
      const s = await mkSale(storeA, '원본', 1000);

      await patchSale(storeA, s.id, { channelName: '변경', amount: 1, version }).expect(400);

      const saved = await prisma.dailySale.findUnique({ where: { id: s.id } });
      expect(saved?.channelName).toBe('원본');
      expect(saved?.version).toBe(1);
    });

    it('5: 금액 0 은 허용 (POST·PATCH)', async () => {
      const s = await postSale(storeA, { saleDate: DAY, channelName: '무료', amount: 0 }).expect(201);
      await patchSale(storeA, s.body.id, { channelName: '무료', amount: 0, version: 1 }).expect(200);
    });
  });

  // 성공 기준 6
  describe('6. DELETE (실제 삭제)', () => {
    it('6: 매출 DELETE 204 → GET 에서 빠짐, DB 에 없음, summary 다시 계산', async () => {
      const s = await mkSale(storeA, '배민', 289000);
      await mkSale(storeA, '매장', 100000);

      await delSale(storeA, s.id).expect(204);

      const body = await day(storeA);
      expect(body.sales.map((r) => r.channelName)).toEqual(['매장']);
      expect(body.summary.salesTotal).toBe(100000);
      expect(await prisma.dailySale.findUnique({ where: { id: s.id } })).toBeNull();
    });

    it('6: 지출 DELETE 204 → GET 에서 빠짐, DB 에 없음, summary 다시 계산', async () => {
      const e = await mkExpense(storeA, '포장재', 9000);
      await mkExpense(storeA, '세제', 1000);

      await delExpense(storeA, e.id).expect(204);

      const body = await day(storeA);
      expect(body.expenses.map((r) => r.name)).toEqual(['세제']);
      expect(body.summary).toEqual({ salesTotal: 0, expenseTotal: 1000, net: -1000 });
      expect(await prisma.expense.findUnique({ where: { id: e.id } })).toBeNull();
    });

    it('6: 삭제 뒤 다시 DELETE·PATCH 404 NOT_FOUND (sales·expenses)', async () => {
      const s = await mkSale(storeA, '배민', 1000);
      const e = await mkExpense(storeA, '포장재', 1000);
      await delSale(storeA, s.id).expect(204);
      await delExpense(storeA, e.id).expect(204);

      const ds = await delSale(storeA, s.id).expect(404);
      expect(ds.body.code).toBe('NOT_FOUND');
      const ps = await patchSale(storeA, s.id, { channelName: '복구', amount: 1, version: 1 }).expect(404);
      expect(ps.body.code).toBe('NOT_FOUND');
      await delExpense(storeA, e.id).expect(404);
      await patchExpense(storeA, e.id, { name: '복구', amount: 1, version: 1 }).expect(404);
    });
  });

  // 성공 기준 7
  it.each(['2026-13-01', 'abc', '2026-02-30', '20261210'])('7: GET 날짜 "%s" → 400 VALIDATION_FAILED', async (d) => {
    const res = await getDay(storeA, d).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  // 성공 기준 8
  it('8: 같은 날 같은 채널 이름·같은 지출 이름 두 줄 201 (중복 검사 없음)', async () => {
    await postSale(storeA, { saleDate: DAY, channelName: '배민', amount: 1000 }).expect(201);
    await postSale(storeA, { saleDate: DAY, channelName: '배민', amount: 2000 }).expect(201);
    await postExpense(storeA, { expenseDate: DAY, name: '포장재', amount: 100 }).expect(201);
    await postExpense(storeA, { expenseDate: DAY, name: '포장재', amount: 200 }).expect(201);

    const body = await day(storeA);
    expect(body.sales.map((r) => r.channelName)).toEqual(['배민', '배민']);
    expect(body.expenses.map((r) => r.name)).toEqual(['포장재', '포장재']);
    expect(body.summary).toEqual({ salesTotal: 3000, expenseTotal: 300, net: 2700 });
  });

  // 06-2: 그날 지출에 고정비·인건비 포함 (성공 기준 12~14)
  describe('06-2. 고정비·인건비 포함', () => {
    type DayWithParts = Day & { expenseParts: { other: number; fixedCost: number; labor: number } };
    const seoulTodayIso = () =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
        new Date(),
      );
    const shiftDay = (iso: string, delta: number) => {
      const [y, m, dd] = iso.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, dd + delta)).toISOString().slice(0, 10);
    };
    const mkCost = (storeId: string, name: string, amount: number, extra: Record<string, unknown> = {}) =>
      prisma.fixedCost.create({
        data: { storeId, name, amount, cycle: 'DAILY', dueDay: null, startOn: date(seoulTodayIso()), ...extra },
      });
    const dayParts = async (storeId: string, d: string) =>
      (await getDay(storeId, d).expect(200)).body as DayWithParts;

    it('12: 오늘 DAILY 35,000 + 기타 지출 9,000 → expenseTotal 44,000, expenseParts { other 9000, fixedCost 35000, labor 0 }', async () => {
      const today = seoulTodayIso();
      await mkCost(storeA, '배달 대행', 35000);
      await mkExpense(storeA, '포장재', 9000, { expenseDate: date(today) });

      const body = await dayParts(storeA, today);

      expect(body.summary).toEqual({ salesTotal: 0, expenseTotal: 44000, net: -44000 });
      expect(body.expenseParts).toEqual({ other: 9000, fixedCost: 35000, labor: 0 });
      expect(body.expenses.map((r) => r.name)).toEqual(['포장재']);
    });

    it('12: 시작일 전 날짜에는 고정비 0', async () => {
      const today = seoulTodayIso();
      await mkCost(storeA, '배달 대행', 35000);

      const body = await dayParts(storeA, shiftDay(today, -1));

      expect(body.expenseParts).toEqual({ other: 0, fixedCost: 0, labor: 0 });
      expect(body.summary.expenseTotal).toBe(0);
    });

    it('12: 끝난 고정비(endOn 어제)는 오늘 0, 어제 잡힘. 남의 매장 고정비는 안 섞임', async () => {
      const today = seoulTodayIso();
      const yest = shiftDay(today, -1);
      await mkCost(storeA, '끝난 줄', 5000, { startOn: date('2026-01-01'), endOn: date(yest) });
      await mkCost(storeB, '남의 줄', 7000, { startOn: date('2026-01-01') });

      expect((await dayParts(storeA, today)).expenseParts.fixedCost).toBe(0);
      expect((await dayParts(storeA, yest)).expenseParts.fixedCost).toBe(5000);
    });

    it('12: MONTHLY·WEEKLY 는 발생일에만 잡힘 (2026-12-10 목)', async () => {
      await mkCost(storeA, '월세', 100000, { cycle: 'MONTHLY', dueDay: 10, startOn: date('2026-01-01') });
      await mkCost(storeA, '발주', 20000, { cycle: 'WEEKLY', dueDay: 4, startOn: date('2026-01-01') });
      await mkCost(storeA, '다른 날', 999, { cycle: 'MONTHLY', dueDay: 11, startOn: date('2026-01-01') });

      expect((await dayParts(storeA, DAY)).expenseParts.fixedCost).toBe(120000);
      expect((await dayParts(storeA, OTHER_DAY)).expenseParts.fixedCost).toBe(999);
    });

    it('13: 그날 요일 근무(시급 10,000원, 4시간) 직원 → labor 40,000, expenseTotal 에 포함. 근무 없는 날 0', async () => {
      // 2026-12-10 목요일(weekday 4), 10:00~14:00
      const staff = await prisma.staff.create({ data: { storeId: storeA, name: '김민지', hourlyWage: 10000 } });
      await prisma.shift.create({
        data: { staffId: staff.id, weekday: 4, startMinute: 600, endMinute: 840, effectiveFrom: date('2026-12-01'), effectiveTo: null },
      });
      await mkExpense(storeA, '포장재', 5000);

      const body = await dayParts(storeA, DAY);

      expect(body.expenseParts).toEqual({ other: 5000, fixedCost: 0, labor: 40000 });
      expect(body.summary).toEqual({ salesTotal: 0, expenseTotal: 45000, net: -45000 });
      const fri = await dayParts(storeA, OTHER_DAY);
      expect(fri.expenseParts.labor).toBe(0);
      expect(fri.summary.expenseTotal).toBe(0);
    });

    it('13: 고정비 + 인건비 + 기타 지출 + 매출 합산', async () => {
      const staff = await prisma.staff.create({ data: { storeId: storeA, name: '김민지', hourlyWage: 10000 } });
      await prisma.shift.create({
        data: { staffId: staff.id, weekday: 4, startMinute: 600, endMinute: 840, effectiveFrom: date('2026-12-01'), effectiveTo: null },
      });
      await mkCost(storeA, '월세', 100000, { cycle: 'MONTHLY', dueDay: 10, startOn: date('2026-01-01') });
      await mkExpense(storeA, '포장재', 5000);
      await mkSale(storeA, '매장', 300000);

      const body = await dayParts(storeA, DAY);

      expect(body.expenseParts).toEqual({ other: 5000, fixedCost: 100000, labor: 40000 });
      expect(body.summary).toEqual({ salesTotal: 300000, expenseTotal: 145000, net: 155000 });
    });

    it('14: 수정 후 지난 날짜 요약: 지난 startOn 줄 금액을 바꾸면 어제는 옛 금액, 오늘은 새 금액', async () => {
      const today = seoulTodayIso();
      const yest = shiftDay(today, -1);
      const cost = await mkCost(storeA, '배달 대행', 1000, { startOn: date('2026-01-01') });

      await http()
        .patch(`/api/stores/${storeA}/fixed-costs/${cost.id}`)
        .set('Cookie', cookieA)
        .send({ name: '배달 대행', amount: 2000, cycle: 'DAILY', dueDay: null, version: 1 })
        .expect(200);

      expect((await dayParts(storeA, yest)).expenseParts.fixedCost).toBe(1000);
      expect((await dayParts(storeA, today)).expenseParts.fixedCost).toBe(2000);
      expect((await dayParts(storeA, today)).summary.expenseTotal).toBe(2000);
    });
  });
});
