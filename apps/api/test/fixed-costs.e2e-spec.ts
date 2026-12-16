// 고정비 API e2e (명세 06-2 기준 7~11, REQ-SAL-02-06~09)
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
const UID_A = 'fixed-costs-e2e-owner-a';
const UID_B = 'fixed-costs-e2e-owner-b';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';

// 서버와 같은 기준의 오늘(Asia/Seoul)
const seoulTodayIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  );
const addDays = (iso: string, delta: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
};
const iso = (v: Date | null | undefined) => (v ? v.toISOString().slice(0, 10) : null);

type Row = { id: string; name: string; amount: number; cycle: string; dueDay: number | null; version: number };

describe('고정비 API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerA: string;
  let ownerB: string;
  let cookieA: string;
  let storeA: string;
  let storeB: string;
  let today: string;
  let yesterday: string;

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
    yesterday = addDays(today, -1);
    await prisma.store.deleteMany({ where: { ownerId: { in: [ownerA, ownerB] } } });
    storeA = (await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장' } })).id;
    storeB = (await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } })).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const url = (storeId: string) => `/api/stores/${storeId}/fixed-costs`;
  const list = async (storeId: string) => (await http().get(url(storeId)).set('Cookie', cookieA).expect(200)).body as Row[];
  const post = (storeId: string, body: Record<string, unknown>) =>
    http().post(url(storeId)).set('Cookie', cookieA).send(body);
  const patch = (storeId: string, id: string, body: Record<string, unknown>) =>
    http().patch(`${url(storeId)}/${id}`).set('Cookie', cookieA).send(body);
  const del = (storeId: string, id: string) => http().delete(`${url(storeId)}/${id}`).set('Cookie', cookieA);
  const monthly = (name: string, extra: Record<string, unknown> = {}) => ({
    name,
    amount: 2200000,
    cycle: 'MONTHLY',
    dueDay: 25,
    ...extra,
  });
  const mk = (storeId: string, name: string, extra: Record<string, unknown> = {}) =>
    prisma.fixedCost.create({
      data: { storeId, name, amount: 1000, cycle: 'DAILY', dueDay: null, startOn: new Date(`${today}T00:00:00Z`), ...extra },
    });
  const makePast = (id: string, startOn = '2026-01-01') =>
    prisma.fixedCost.update({ where: { id }, data: { startOn: new Date(`${startOn}T00:00:00Z`) } });

  // 성공 기준 7
  describe('7. 인증·소유', () => {
    it('7: 로그인 안 함: GET·POST·PATCH·DELETE 전부 401, 변경 없음', async () => {
      const c = await mk(storeA, '월세');

      await http().get(url(storeA)).expect(401);
      await http().post(url(storeA)).send(monthly('새')).expect(401);
      await http().patch(`${url(storeA)}/${c.id}`).send({ ...monthly('변경'), version: 1 }).expect(401);
      await http().delete(`${url(storeA)}/${c.id}`).expect(401);

      expect(await prisma.fixedCost.count({ where: { storeId: storeA } })).toBe(1);
      const saved = await prisma.fixedCost.findUnique({ where: { id: c.id } });
      expect(saved?.name).toBe('월세');
      expect(saved?.endOn).toBeNull();
    });

    it('7: 남의 매장 storeId: GET·POST·PATCH·DELETE 전부 404, 생성·변경 없음', async () => {
      const other = await mk(storeB, '남의 고정비');

      const g = await http().get(url(storeB)).set('Cookie', cookieA).expect(404);
      expect(g.body.code).toBe('NOT_FOUND');
      await post(storeB, monthly('침입')).expect(404);
      await patch(storeB, other.id, { ...monthly('탈취'), version: 1 }).expect(404);
      await del(storeB, other.id).expect(404);

      expect(await prisma.fixedCost.count({ where: { storeId: storeB } })).toBe(1);
      const saved = await prisma.fixedCost.findUnique({ where: { id: other.id } });
      expect(saved?.name).toBe('남의 고정비');
      expect(saved?.endOn).toBeNull();
    });

    it('7: 내 매장 URL 로 다른 매장 줄 PATCH·DELETE: 404, 변경 없음', async () => {
      const other = await mk(storeB, '남의 고정비');

      await patch(storeA, other.id, { ...monthly('탈취'), version: 1 }).expect(404);
      await del(storeA, other.id).expect(404);

      const saved = await prisma.fixedCost.findUnique({ where: { id: other.id } });
      expect(saved?.name).toBe('남의 고정비');
      expect(saved?.endOn).toBeNull();
    });

    it('7: 없는 줄 id: PATCH·DELETE 404 NOT_FOUND', async () => {
      const p = await patch(storeA, MISSING_ID, { ...monthly('없음'), version: 1 }).expect(404);
      expect(p.body.code).toBe('NOT_FOUND');
      const d = await del(storeA, MISSING_ID).expect(404);
      expect(d.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 8
  describe('8. POST·GET', () => {
    it('8: POST 201, FixedCostRow 모양, 이름 공백 제거, DB startOn = 오늘(서울)·endOn 없음', async () => {
      const res = await post(storeA, monthly(' 월세 ')).expect(201);

      expect(res.body).toEqual({ id: expect.any(String), name: '월세', amount: 2200000, cycle: 'MONTHLY', dueDay: 25, version: 1 });
      const saved = await prisma.fixedCost.findUnique({ where: { id: res.body.id } });
      expect(saved?.storeId).toBe(storeA);
      expect(iso(saved?.startOn)).toBe(today);
      expect(saved?.endOn).toBeNull();
    });

    it('8: 주기별 POST: WEEKLY dueDay 1, DAILY dueDay null', async () => {
      const w = await post(storeA, { name: '발주', amount: 300000, cycle: 'WEEKLY', dueDay: 1 }).expect(201);
      expect(w.body).toMatchObject({ cycle: 'WEEKLY', dueDay: 1 });
      const dly = await post(storeA, { name: '배달 대행', amount: 35000, cycle: 'DAILY', dueDay: null }).expect(201);
      expect(dly.body).toMatchObject({ cycle: 'DAILY', dueDay: null });
    });

    it('8: GET: endOn 없는 줄만, 만든 순서(createdAt 오름차순), 남의 매장 줄 제외', async () => {
      const second = await mk(storeA, '둘째', { createdAt: new Date('2026-02-01T00:00:00Z') });
      const first = await mk(storeA, '첫째', { createdAt: new Date('2026-01-01T00:00:00Z') });
      const third = await mk(storeA, '셋째', { createdAt: new Date('2026-03-01T00:00:00Z') });
      await mk(storeA, '끝난 줄', { endOn: new Date(`${yesterday}T00:00:00Z`) });
      await mk(storeB, '남의 줄');

      const rows = await list(storeA);

      expect(rows.map((r) => r.id)).toEqual([first.id, second.id, third.id]);
    });

    it('8: GET 줄 모양에 인건비 줄 없음, 고정비 0개면 []', async () => {
      expect(await list(storeA)).toEqual([]);
    });
  });

  // 성공 기준 9
  describe('9. PATCH 수정', () => {
    it('9: 오늘 만든 줄 → 같은 id, version + 1, 값 바뀜, 줄 수 그대로', async () => {
      const created = (await post(storeA, monthly('월세')).expect(201)).body as Row;

      const res = await patch(storeA, created.id, { name: ' 월세 ', amount: 2500000, cycle: 'MONTHLY', dueDay: 1, version: 1 }).expect(200);

      expect(res.body).toEqual({ id: created.id, name: '월세', amount: 2500000, cycle: 'MONTHLY', dueDay: 1, version: 2 });
      expect(await prisma.fixedCost.count({ where: { storeId: storeA } })).toBe(1);
      const saved = await prisma.fixedCost.findUnique({ where: { id: created.id } });
      expect(saved?.amount).toBe(2500000);
      expect(saved?.endOn).toBeNull();
    });

    it('9: startOn 이 지난 줄 → 옛 줄 endOn 어제, 새 줄 startOn 오늘·version 1·같은 createdAt, GET 같은 자리에 새 id', async () => {
      const a = (await post(storeA, monthly('가')).expect(201)).body as Row;
      const b = (await post(storeA, monthly('나')).expect(201)).body as Row;
      const c = (await post(storeA, monthly('다')).expect(201)).body as Row;
      await makePast(b.id);
      const before = await prisma.fixedCost.findUnique({ where: { id: b.id } });

      const res = await patch(storeA, b.id, { name: '나', amount: 3000000, cycle: 'WEEKLY', dueDay: 3, version: 1 }).expect(200);

      expect(res.body).toEqual({ id: expect.any(String), name: '나', amount: 3000000, cycle: 'WEEKLY', dueDay: 3, version: 1 });
      expect(res.body.id).not.toBe(b.id);
      const old = await prisma.fixedCost.findUnique({ where: { id: b.id } });
      expect(iso(old?.endOn)).toBe(yesterday);
      expect(old?.amount).toBe(2200000);
      expect(iso(old?.startOn)).toBe('2026-01-01');
      const fresh = await prisma.fixedCost.findUnique({ where: { id: res.body.id } });
      expect(iso(fresh?.startOn)).toBe(today);
      expect(fresh?.endOn).toBeNull();
      expect(fresh?.storeId).toBe(storeA);
      expect(fresh?.createdAt.toISOString()).toBe(before?.createdAt.toISOString());
      expect((await list(storeA)).map((r) => r.id)).toEqual([a.id, res.body.id, c.id]);
    });

    it('9: 지난 줄 수정 뒤 옛 id 로 PATCH·DELETE → 404 (끝난 줄)', async () => {
      const a = (await post(storeA, monthly('가')).expect(201)).body as Row;
      await makePast(a.id);
      await patch(storeA, a.id, { ...monthly('가'), amount: 1, version: 1 }).expect(200);

      await patch(storeA, a.id, { ...monthly('가'), amount: 2, version: 1 }).expect(404);
      await del(storeA, a.id).expect(404);
    });
  });

  // 성공 기준 10
  describe('10. version·입력 검증·끝난 줄', () => {
    it('10: 옛 version: 409 CONFLICT + 문구, 값 안 바뀜, 새 줄 안 생김', async () => {
      const c = await mk(storeA, '이전', { version: 2 });
      await makePast(c.id);

      const res = await patch(storeA, c.id, { name: '덮어쓰기', amount: 99, cycle: 'DAILY', dueDay: null, version: 1 }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(CONFLICT_MESSAGE);
      const saved = await prisma.fixedCost.findUnique({ where: { id: c.id } });
      expect(saved?.name).toBe('이전');
      expect(saved?.amount).toBe(1000);
      expect(saved?.version).toBe(2);
      expect(saved?.endOn).toBeNull();
      expect(await prisma.fixedCost.count({ where: { storeId: storeA } })).toBe(1);
    });

    it('10: 같은 version 으로 동시 2건(오늘 만든 줄): 성공 1, 409 1', async () => {
      const c = (await post(storeA, monthly('동시')).expect(201)).body as Row;
      const send = (amount: number) => patch(storeA, c.id, { ...monthly('동시'), amount, version: 1 });

      const results = await Promise.all([send(1), send(2)]);

      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(1);
    });

    it.each<[string, Record<string, unknown>]>([
      ['이름 빈 값', { name: '' }],
      ['이름 공백만', { name: '   ' }],
      ['이름 31자', { name: 'ㄱ'.repeat(31) }],
      ['금액 -1', { amount: -1 }],
      ['금액 1.5', { amount: 1.5 }],
      ['금액 100000001', { amount: 100_000_001 }],
      ['금액 문자열', { amount: '5' }],
      ['주기 YEARLY', { cycle: 'YEARLY' }],
      ['MONTHLY 발생일 0', { dueDay: 0 }],
      ['MONTHLY 발생일 32', { dueDay: 32 }],
      ['MONTHLY 발생일 null', { dueDay: null }],
      ['WEEKLY 발생일 7', { cycle: 'WEEKLY', dueDay: 7 }],
      ['DAILY 발생일 3', { cycle: 'DAILY', dueDay: 3 }],
    ])('10: POST·PATCH %s: 400 VALIDATION_FAILED, 생성·변경 없음', async (_label, override) => {
      const c = await mk(storeA, '원본');

      const created = await post(storeA, { ...monthly('새'), ...override }).expect(400);
      expect(created.body.code).toBe('VALIDATION_FAILED');
      expect(typeof created.body.message).toBe('string');
      expect(await prisma.fixedCost.count({ where: { storeId: storeA } })).toBe(1);

      const patched = await patch(storeA, c.id, { ...monthly('변경'), ...override, version: 1 }).expect(400);
      expect(patched.body.code).toBe('VALIDATION_FAILED');
      const saved = await prisma.fixedCost.findUnique({ where: { id: c.id } });
      expect(saved?.name).toBe('원본');
      expect(saved?.version).toBe(1);
    });

    it.each<[string, unknown]>([
      ['문자열 "1"', '1'],
      ['없음', undefined],
      ['소수 1.5', 1.5],
    ])('10: PATCH version %s: 400, 변경 없음', async (_label, version) => {
      const c = await mk(storeA, '원본');
      await patch(storeA, c.id, { ...monthly('변경'), version }).expect(400);
      const saved = await prisma.fixedCost.findUnique({ where: { id: c.id } });
      expect(saved?.name).toBe('원본');
      expect(saved?.version).toBe(1);
    });

    it('10: 끝난 줄(endOn 있음) PATCH 404, 값 그대로', async () => {
      const c = await mk(storeA, '끝남', { endOn: new Date(`${yesterday}T00:00:00Z`) });

      const res = await patch(storeA, c.id, { ...monthly('복구'), version: 1 }).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      const saved = await prisma.fixedCost.findUnique({ where: { id: c.id } });
      expect(saved?.name).toBe('끝남');
      expect(iso(saved?.endOn)).toBe(yesterday);
    });
  });

  // 성공 기준 11
  describe('11. DELETE (endOn 기록)', () => {
    it('11: 어제 이전에 만든 줄 삭제: 204, GET 에서 빠짐, DB 행 남고 endOn = 오늘', async () => {
      const a = await mk(storeA, '월세');
      const b = await mk(storeA, '발주');
      await makePast(a.id);

      await del(storeA, a.id).expect(204);

      expect((await list(storeA)).map((r) => r.id)).toEqual([b.id]);
      const saved = await prisma.fixedCost.findUnique({ where: { id: a.id } });
      expect(saved).not.toBeNull();
      expect(iso(saved?.endOn)).toBe(today);
    });

    it('11: 오늘 만든 줄(startOn = 오늘) 삭제: 204, GET 에서 빠짐, DB 행 남고 endOn = 어제', async () => {
      const a = await mk(storeA, '월세');
      const b = await mk(storeA, '발주');

      await del(storeA, a.id).expect(204);

      expect((await list(storeA)).map((r) => r.id)).toEqual([b.id]);
      const saved = await prisma.fixedCost.findUnique({ where: { id: a.id } });
      expect(saved).not.toBeNull();
      expect(iso(saved?.endOn)).toBe(yesterday);
      expect(iso(saved?.startOn)).toBe(today);
    });

    it('11: 오늘 만든 매일 고정비 1,000 삭제 → 오늘 finance days 지출·월 손익·홈 오늘 순수익에 안 잡힘', async () => {
      const c = (await post(storeA, { name: '잘못 넣음', amount: 1000, cycle: 'DAILY', dueDay: null }).expect(201)).body as Row;
      const dayOf = async () =>
        (await http().get(`/api/stores/${storeA}/finance/days/${today}`).set('Cookie', cookieA).expect(200)).body as {
          summary: { expenseTotal: number; net: number };
        };
      const overviewOf = async () =>
        (await http().get(`/api/stores/${storeA}/finance/overview`).set('Cookie', cookieA).expect(200)).body as {
          thisMonth: { expenseTotal: number };
        };
      expect((await dayOf()).summary.expenseTotal).toBe(1000);
      expect((await overviewOf()).thisMonth.expenseTotal).toBe(1000);

      await del(storeA, c.id).expect(204);

      expect((await dayOf()).summary).toMatchObject({ expenseTotal: 0, net: 0 });
      expect((await overviewOf()).thisMonth.expenseTotal).toBe(0);
      const home = (await http().get(`/api/stores/${storeA}/home`).set('Cookie', cookieA).expect(200)).body as {
        today: { net: number };
        thisMonth: { expenseTotal: number };
      };
      expect(home.today.net).toBe(0);
      expect(home.thisMonth.expenseTotal).toBe(0);
    });

    it('11: 어제 이전에 만든 매일 고정비 1,000 삭제 → 오늘 지출 1,000 은 남음, 내일부터 0', async () => {
      const c = (await post(storeA, { name: '오래된', amount: 1000, cycle: 'DAILY', dueDay: null }).expect(201)).body as Row;
      await makePast(c.id);

      await del(storeA, c.id).expect(204);

      const day = (await http().get(`/api/stores/${storeA}/finance/days/${today}`).set('Cookie', cookieA).expect(200)).body as {
        summary: { expenseTotal: number };
      };
      expect(day.summary.expenseTotal).toBe(1000);
    });

    it('11: 다시 DELETE·PATCH 404, endOn 그대로', async () => {
      const c = await mk(storeA, '월세', { endOn: new Date(`${yesterday}T00:00:00Z`) });

      const d = await del(storeA, c.id).expect(404);
      expect(d.body.code).toBe('NOT_FOUND');
      await patch(storeA, c.id, { ...monthly('복구'), version: 1 }).expect(404);

      expect(iso((await prisma.fixedCost.findUnique({ where: { id: c.id } }))?.endOn)).toBe(yesterday);
    });

    it('11: 삭제 직후 같은 줄 다시 DELETE 404', async () => {
      const c = await mk(storeA, '월세');
      await del(storeA, c.id).expect(204);
      await del(storeA, c.id).expect(404);
    });
  });
});
