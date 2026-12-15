// 재고 품목 API e2e (명세 05-1, REQ-INV-01-01~04, REQ-INV-02-01, REQ-INV-03-01)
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
const UID_A = 'items-e2e-owner-a';
const UID_B = 'items-e2e-owner-b';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const DUP_MESSAGE = '같은 이름의 품목이 있어요.';

describe('품목 API (e2e)', () => {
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
  const mkItem = (storeId: string, name: string, extra: Record<string, unknown> = {}) =>
    prisma.item.create({ data: { storeId, name, unit: '개', baseQty: 10, currentQty: 10, ...extra } });
  const post = (storeId: string, body: Record<string, unknown>) =>
    http().post(`/api/stores/${storeId}/items`).set('Cookie', cookieA).send(body);
  const patch = (storeId: string, id: string, body: Record<string, unknown>) =>
    http().patch(`/api/stores/${storeId}/items/${id}`).set('Cookie', cookieA).send(body);
  const list = async (storeId: string) =>
    (await http().get(`/api/stores/${storeId}/items`).set('Cookie', cookieA).expect(200)).body.items as {
      id: string;
      name: string;
      monthUsage: number;
    }[];
  const getPage = (storeId: string, query = '') =>
    http().get(`/api/stores/${storeId}/items${query}`).set('Cookie', cookieA);

  // 성공 기준 4
  describe('4. 인증·소유', () => {
    it('로그인 안 함: items API 전부 401, 변경 없음', async () => {
      const it1 = await mkItem(storeA, '대파');

      await http().get(`/api/stores/${storeA}/items`).expect(401);
      await http()
        .post(`/api/stores/${storeA}/items`)
        .send({ name: '새', unit: '개', baseQty: 1, currentQty: 1 })
        .expect(401);
      await http()
        .patch(`/api/stores/${storeA}/items/${it1.id}`)
        .send({ name: '변경', unit: '개', baseQty: 1, currentQty: 1, version: 1 })
        .expect(401);
      await http().delete(`/api/stores/${storeA}/items/${it1.id}`).expect(401);

      expect(await prisma.item.count({ where: { storeId: storeA } })).toBe(1);
      const saved = await prisma.item.findUnique({ where: { id: it1.id } });
      expect(saved?.name).toBe('대파');
      expect(saved?.hiddenAt).toBeNull();
    });

    it('남의 매장 storeId: GET·POST·PATCH·DELETE 전부 404, 생성·변경 없음', async () => {
      const other = await mkItem(storeB, '남의 품목');

      const g = await http().get(`/api/stores/${storeB}/items`).set('Cookie', cookieA).expect(404);
      expect(g.body.code).toBe('NOT_FOUND');
      await post(storeB, { name: '침입', unit: '개', baseQty: 1, currentQty: 1 }).expect(404);
      await patch(storeB, other.id, { name: '탈취', unit: '개', baseQty: 1, currentQty: 1, version: 1 }).expect(404);
      await http().delete(`/api/stores/${storeB}/items/${other.id}`).set('Cookie', cookieA).expect(404);

      expect(await prisma.item.count({ where: { storeId: storeB } })).toBe(1);
      const saved = await prisma.item.findUnique({ where: { id: other.id } });
      expect(saved?.name).toBe('남의 품목');
      expect(saved?.hiddenAt).toBeNull();
    });

    it('내 매장 URL 로 다른 매장 품목 PATCH·DELETE: 404, 변경 없음', async () => {
      const other = await mkItem(storeB, '남의 품목');

      await patch(storeA, other.id, { name: '탈취', unit: '개', baseQty: 1, currentQty: 1, version: 1 }).expect(404);
      await http().delete(`/api/stores/${storeA}/items/${other.id}`).set('Cookie', cookieA).expect(404);

      const saved = await prisma.item.findUnique({ where: { id: other.id } });
      expect(saved?.name).toBe('남의 품목');
      expect(saved?.hiddenAt).toBeNull();
    });

    it('없는 품목 id: PATCH·DELETE 404 NOT_FOUND', async () => {
      const p = await patch(storeA, MISSING_ID, { name: '없음', unit: '개', baseQty: 1, currentQty: 1, version: 1 }).expect(404);
      expect(p.body.code).toBe('NOT_FOUND');
      const d = await http().delete(`/api/stores/${storeA}/items/${MISSING_ID}`).set('Cookie', cookieA).expect(404);
      expect(d.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 5
  describe('5. POST', () => {
    it('201, ItemRow 모양, 이름·단위 공백 제거, version 1, StockLog 0건, monthUsage 0', async () => {
      const res = await post(storeA, { name: ' 대파 ', unit: ' 단 ', baseQty: 20, currentQty: 9 }).expect(201);

      expect(res.body).toEqual({
        id: expect.any(String),
        name: '대파',
        unit: '단',
        baseQty: 20,
        currentQty: 9,
        version: 1,
        needsPurchase: true,
        needQty: 11,
        monthUsage: 0,
      });
      const saved = await prisma.item.findUnique({ where: { id: res.body.id } });
      expect(saved?.storeId).toBe(storeA);
      expect(saved?.hiddenAt).toBeNull();
      expect(await prisma.stockLog.count({ where: { itemId: res.body.id } })).toBe(0);
    });

    it('단위 없이 생성: unit ""', async () => {
      const res = await post(storeA, { name: '쌀', baseQty: 1, currentQty: 1 }).expect(201);
      expect(res.body.unit).toBe('');
    });

    it.each<[string, number, number, boolean, number]>([
      ['기준 10, 남은 12', 10, 12, false, 0],
      ['기준 10, 남은 10 (같음)', 10, 10, false, 0],
      ['기준 20, 남은 9', 20, 9, true, 11],
    ])('상태 계산 %s', async (_label, baseQty, currentQty, needsPurchase, needQty) => {
      const res = await post(storeA, { name: '품목', unit: '개', baseQty, currentQty }).expect(201);
      expect(res.body.needsPurchase).toBe(needsPurchase);
      expect(res.body.needQty).toBe(needQty);
    });
  });

  // 성공 기준 6
  describe('6. 이름 중복', () => {
    const body = (name: string) => ({ name, unit: '개', baseQty: 10, currentQty: 10 });

    it('같은 이름 POST 409 CONFLICT + 문구, 생성 안 됨', async () => {
      await mkItem(storeA, '대파');
      const res = await post(storeA, body('대파')).expect(409);
      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(DUP_MESSAGE);
      expect(await prisma.item.count({ where: { storeId: storeA } })).toBe(1);
    });

    it('앞뒤 공백만 다른 이름 POST 도 409', async () => {
      await mkItem(storeA, '대파');
      const res = await post(storeA, body('  대파 ')).expect(409);
      expect(res.body.message).toBe(DUP_MESSAGE);
    });

    it('다른 매장 같은 이름 POST 201', async () => {
      await mkItem(storeB, '대파');
      await post(storeA, body('대파')).expect(201);
    });

    it('숨긴 품목 이름 POST 201', async () => {
      await mkItem(storeA, '대파', { hiddenAt: new Date() });
      await post(storeA, body('대파')).expect(201);
    });

    it('다른 품목 이름으로 PATCH 409, 값 안 바뀜', async () => {
      await mkItem(storeA, '대파');
      const target = await mkItem(storeA, '양파');

      const res = await patch(storeA, target.id, { ...body('대파'), version: 1 }).expect(409);

      expect(res.body.message).toBe(DUP_MESSAGE);
      const saved = await prisma.item.findUnique({ where: { id: target.id } });
      expect(saved?.name).toBe('양파');
      expect(saved?.version).toBe(1);
    });

    it('자기 이름 그대로 PATCH 200', async () => {
      const target = await mkItem(storeA, '대파');
      await patch(storeA, target.id, { ...body('대파'), baseQty: 30, version: 1 }).expect(200);
    });
  });

  // 성공 기준 7
  describe('7. PATCH 와 변화 기록', () => {
    const full = (extra: Record<string, unknown>) => ({
      name: '대파',
      unit: '단',
      baseQty: 10,
      currentQty: 12,
      version: 1,
      ...extra,
    });

    it('남은 수량 12 → 9: 200, version 2, StockLog 1건 delta -3, monthUsage 3', async () => {
      const it1 = await mkItem(storeA, '대파', { unit: '단', currentQty: 12 });

      const res = await patch(storeA, it1.id, full({ currentQty: 9 })).expect(200);

      expect(res.body).toEqual({
        id: it1.id,
        name: '대파',
        unit: '단',
        baseQty: 10,
        currentQty: 9,
        version: 2,
        needsPurchase: true,
        needQty: 1,
        monthUsage: 3,
      });
      const logs = await prisma.stockLog.findMany({ where: { itemId: it1.id } });
      expect(logs).toHaveLength(1);
      expect(logs[0].delta).toBe(-3);
      const saved = await prisma.item.findUnique({ where: { id: it1.id } });
      expect(saved?.currentQty).toBe(9);
      expect(saved?.version).toBe(2);
    });

    it('이름만 바꾸면 StockLog 증가 없음, version 2', async () => {
      const it1 = await mkItem(storeA, '대파', { unit: '단', currentQty: 12 });

      const res = await patch(storeA, it1.id, full({ name: '쪽파' })).expect(200);

      expect(res.body.name).toBe('쪽파');
      expect(res.body.version).toBe(2);
      expect(await prisma.stockLog.count({ where: { itemId: it1.id } })).toBe(0);
    });

    it('+5 증가: StockLog delta +5 기록, monthUsage 에는 안 들어감 (감소 3 + 증가 5 → 3)', async () => {
      const it1 = await mkItem(storeA, '대파', { unit: '단', currentQty: 12 });

      await patch(storeA, it1.id, full({ currentQty: 9 })).expect(200);
      const up = await patch(storeA, it1.id, full({ currentQty: 14, version: 2 })).expect(200);

      expect(up.body.monthUsage).toBe(3);
      const deltas = (await prisma.stockLog.findMany({ where: { itemId: it1.id } })).map((l) => l.delta).sort();
      expect(deltas).toEqual([-3, 5]);
      expect((await list(storeA))[0].monthUsage).toBe(3);
    });

    it('감소 두 번(-3, -2): monthUsage 합 5', async () => {
      const it1 = await mkItem(storeA, '대파', { unit: '단', currentQty: 12 });

      await patch(storeA, it1.id, full({ currentQty: 9 })).expect(200);
      const res = await patch(storeA, it1.id, full({ currentQty: 7, version: 2 })).expect(200);

      expect(res.body.monthUsage).toBe(5);
    });
  });

  // 성공 기준 8
  it('8. 지난달 createdAt StockLog 는 monthUsage 에서 빠짐', async () => {
    const it1 = await mkItem(storeA, '대파', { currentQty: 5 });
    const lastMonth = new Date(Date.now() - 35 * 24 * 3600 * 1000);
    await prisma.stockLog.create({ data: { itemId: it1.id, delta: -7, createdAt: lastMonth } });
    await prisma.stockLog.create({ data: { itemId: it1.id, delta: -2 } });

    const rows = await list(storeA);

    expect(rows).toHaveLength(1);
    expect(rows[0].monthUsage).toBe(2);
  });

  // 성공 기준 9
  describe('9. version·입력 검증', () => {
    it('옛 version: 409 CONFLICT + 문구, 값 안 바뀜, StockLog 안 생김', async () => {
      const it1 = await mkItem(storeA, '이전', { version: 2, currentQty: 10 });

      const res = await patch(storeA, it1.id, {
        name: '덮어쓰기',
        unit: '개',
        baseQty: 99,
        currentQty: 1,
        version: 1,
      }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(CONFLICT_MESSAGE);
      const saved = await prisma.item.findUnique({ where: { id: it1.id } });
      expect(saved?.name).toBe('이전');
      expect(saved?.baseQty).toBe(10);
      expect(saved?.currentQty).toBe(10);
      expect(saved?.version).toBe(2);
      expect(await prisma.stockLog.count({ where: { itemId: it1.id } })).toBe(0);
    });

    it('같은 version 으로 동시 2건: 성공 1, 409 1, version 2, StockLog 1건', async () => {
      const it1 = await mkItem(storeA, '동시', { currentQty: 10 });
      const send = (currentQty: number) =>
        patch(storeA, it1.id, { name: '동시', unit: '개', baseQty: 10, currentQty, version: 1 });

      const results = await Promise.all([send(8), send(6)]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const saved = await prisma.item.findUnique({ where: { id: it1.id } });
      expect(saved?.version).toBe(2);
      expect(await prisma.stockLog.count({ where: { itemId: it1.id } })).toBe(1);
    });

    it.each<[string, Record<string, unknown>]>([
      ['이름 빈 값', { name: '' }],
      ['이름 31자', { name: 'ㄱ'.repeat(31) }],
      ['단위 11자', { unit: 'a'.repeat(11) }],
      ['기준 재고 -1', { baseQty: -1 }],
      ['기준 재고 1.5', { baseQty: 1.5 }],
      ['기준 재고 1000001', { baseQty: 1000001 }],
      ['남은 수량 -1', { currentQty: -1 }],
      ['남은 수량 1.5', { currentQty: 1.5 }],
      ['남은 수량 문자열 "5"', { currentQty: '5' }],
      ['남은 수량 없음', { currentQty: undefined }],
    ])('POST·PATCH %s: 400 VALIDATION_FAILED, 생성·변경 없음', async (_label, override) => {
      const valid = { name: '대파', unit: '개', baseQty: 10, currentQty: 10 };
      const it1 = await mkItem(storeA, '원본');

      const created = await post(storeA, { ...valid, ...override }).expect(400);
      expect(created.body.code).toBe('VALIDATION_FAILED');
      expect(typeof created.body.message).toBe('string');
      expect(await prisma.item.count({ where: { storeId: storeA } })).toBe(1);

      const patched = await patch(storeA, it1.id, { ...valid, ...override, version: 1 }).expect(400);
      expect(patched.body.code).toBe('VALIDATION_FAILED');
      const saved = await prisma.item.findUnique({ where: { id: it1.id } });
      expect(saved?.name).toBe('원본');
      expect(saved?.version).toBe(1);
    });

    it.each<[string, unknown]>([
      ['문자열 "1"', '1'],
      ['없음', undefined],
      ['소수 1.5', 1.5],
    ])('PATCH version %s: 400, 변경 없음', async (_label, version) => {
      const it1 = await mkItem(storeA, '원본');

      await patch(storeA, it1.id, { name: '변경', unit: '개', baseQty: 10, currentQty: 10, version }).expect(400);

      const saved = await prisma.item.findUnique({ where: { id: it1.id } });
      expect(saved?.name).toBe('원본');
      expect(saved?.version).toBe(1);
    });
  });

  // 성공 기준 10
  describe('10. DELETE (숨김)', () => {
    it('204, GET 에서 빠짐, DB 행 남고 hiddenAt 있음, StockLog 남음', async () => {
      const it1 = await mkItem(storeA, '대파');
      await prisma.stockLog.create({ data: { itemId: it1.id, delta: -2 } });

      await http().delete(`/api/stores/${storeA}/items/${it1.id}`).set('Cookie', cookieA).expect(204);

      expect(await list(storeA)).toEqual([]);
      const saved = await prisma.item.findUnique({ where: { id: it1.id } });
      expect(saved).not.toBeNull();
      expect(saved?.hiddenAt).not.toBeNull();
      expect(await prisma.stockLog.count({ where: { itemId: it1.id } })).toBe(1);
    });

    it('숨긴 뒤 다시 DELETE·PATCH 404, hiddenAt 그대로', async () => {
      const hidden = new Date('2026-12-01T00:00:00Z');
      const it1 = await mkItem(storeA, '대파', { hiddenAt: hidden });

      const d = await http().delete(`/api/stores/${storeA}/items/${it1.id}`).set('Cookie', cookieA).expect(404);
      expect(d.body.code).toBe('NOT_FOUND');
      const p = await patch(storeA, it1.id, {
        name: '복구',
        unit: '개',
        baseQty: 1,
        currentQty: 1,
        version: 1,
      }).expect(404);
      expect(p.body.code).toBe('NOT_FOUND');

      const saved = await prisma.item.findUnique({ where: { id: it1.id } });
      expect(saved?.hiddenAt?.toISOString()).toBe(hidden.toISOString());
      expect(saved?.name).toBe('대파');
    });

    it('삭제 직후 같은 품목 다시 DELETE: 404', async () => {
      const it1 = await mkItem(storeA, '대파');
      await http().delete(`/api/stores/${storeA}/items/${it1.id}`).set('Cookie', cookieA).expect(204);
      await http().delete(`/api/stores/${storeA}/items/${it1.id}`).set('Cookie', cookieA).expect(404);
    });
  });

  // 성공 기준 11
  it('11. GET: 내 매장 품목만, 숨긴 품목 제외, 만든 순서(createdAt 오름차순)', async () => {
    const first = await mkItem(storeA, '첫째', { createdAt: new Date('2026-01-01T00:00:00Z') });
    const third = await mkItem(storeA, '셋째', { createdAt: new Date('2026-03-01T00:00:00Z') });
    const second = await mkItem(storeA, '둘째', { createdAt: new Date('2026-02-01T00:00:00Z') });
    await mkItem(storeA, '숨김', { hiddenAt: new Date() });
    await mkItem(storeB, '남의 품목');

    const rows = await list(storeA);

    expect(rows.map((r) => r.id)).toEqual([first.id, second.id, third.id]);
    expect(rows.some((r) => r.name === '남의 품목' || r.name === '숨김')).toBe(false);
  });

  // 05-3 필터·검색·페이지 (성공 기준 1~9)
  describe('05-3 GET 필터·검색·페이지', () => {
    type Page = { items: { id: string; name: string }[]; page: number; pageSize: number; total: number; counts: { all: number; need: number } };
    const mkQty = (storeId: string, name: string, baseQty: number, currentQty: number, extra: Record<string, unknown> = {}) =>
      mkItem(storeId, name, { baseQty, currentQty, ...extra });
    const names = (b: Page) => b.items.map((i) => i.name);
    const pad = (n: number) => String(n).padStart(2, '0');

    // 품목 12개, 구매 필요 5개(3·5·7·9·11번). 이름 "품목01"~"품목12", createdAt 순서 고정
    async function seed12(storeId: string) {
      for (let i = 1; i <= 12; i++) {
        const need = [3, 5, 7, 9, 11].includes(i);
        await mkQty(storeId, `품목${pad(i)}`, 10, need ? 1 : 10, { createdAt: new Date(Date.UTC(2026, 0, i)) });
      }
    }

    it('1. 기본: items 10개(1~10), page 1, pageSize 10, total 12, counts { all 12, need 5 }', async () => {
      await seed12(storeA);
      const res = await getPage(storeA).expect(200);
      expect(names(res.body)).toEqual(Array.from({ length: 10 }, (_, i) => `품목${pad(i + 1)}`));
      expect(res.body).toMatchObject({ page: 1, pageSize: 10, total: 12, counts: { all: 12, need: 5 } });
    });

    it('2. page=2 → 11~12, page=9 → page 2 로 맞춰 같은 2개', async () => {
      await seed12(storeA);
      const p2 = await getPage(storeA, '?page=2').expect(200);
      expect(names(p2.body)).toEqual(['품목11', '품목12']);
      expect(p2.body.page).toBe(2);
      const p9 = await getPage(storeA, '?page=9').expect(200);
      expect(names(p9.body)).toEqual(['품목11', '품목12']);
      expect(p9.body.page).toBe(2);
    });

    it('3. filter=need → 구매 필요 5개만, total 5, counts 그대로 12·5', async () => {
      await seed12(storeA);
      const res = await getPage(storeA, '?filter=need').expect(200);
      expect(names(res.body)).toEqual(['품목03', '품목05', '품목07', '품목09', '품목11']);
      expect(res.body.total).toBe(5);
      expect(res.body.counts).toEqual({ all: 12, need: 5 });
    });

    it('4. q: 부분 일치, 대소문자 무시("Kimchi" ← q=kim), 앞뒤 공백 무시, counts 는 검색 무관', async () => {
      await mkQty(storeA, '대파', 10, 10, { createdAt: new Date('2026-01-01T00:00:00Z') });
      await mkQty(storeA, '쪽파', 10, 10, { createdAt: new Date('2026-01-02T00:00:00Z') });
      await mkQty(storeA, '양배추', 10, 10, { createdAt: new Date('2026-01-03T00:00:00Z') });
      await mkQty(storeA, 'Kimchi', 10, 10, { createdAt: new Date('2026-01-04T00:00:00Z') });

      const pa = await getPage(storeA, `?q=${encodeURIComponent('파')}`).expect(200);
      expect(names(pa.body)).toEqual(['대파', '쪽파']);
      expect(pa.body.total).toBe(2);
      expect(pa.body.counts).toEqual({ all: 4, need: 0 });
      expect(names((await getPage(storeA, '?q=kim').expect(200)).body)).toEqual(['Kimchi']);
      expect(names((await getPage(storeA, '?q=KIM').expect(200)).body)).toEqual(['Kimchi']);
      expect(names((await getPage(storeA, `?q=${encodeURIComponent('  파 ')}`).expect(200)).body)).toEqual(['대파', '쪽파']);
    });

    it('5. filter=need&q 함께 적용', async () => {
      await mkQty(storeA, '대파', 10, 1, { createdAt: new Date('2026-01-01T00:00:00Z') });
      await mkQty(storeA, '쪽파', 10, 10, { createdAt: new Date('2026-01-02T00:00:00Z') });
      await mkQty(storeA, '양배추', 10, 1, { createdAt: new Date('2026-01-03T00:00:00Z') });

      const res = await getPage(storeA, `?filter=need&q=${encodeURIComponent('파')}`).expect(200);

      expect(names(res.body)).toEqual(['대파']);
      expect(res.body.total).toBe(1);
      expect(res.body.counts).toEqual({ all: 3, need: 2 });
    });

    it('6. 숨긴 품목·남의 매장 품목은 목록·total·counts 에서 제외', async () => {
      await mkQty(storeA, '내 품목', 10, 1);
      await mkQty(storeA, '숨김', 10, 1, { hiddenAt: new Date() });
      await mkQty(storeB, '남의 품목', 10, 1);

      const res = await getPage(storeA).expect(200);

      expect(names(res.body)).toEqual(['내 품목']);
      expect(res.body.total).toBe(1);
      expect(res.body.counts).toEqual({ all: 1, need: 1 });
    });

    it.each(['?filter=x', '?page=0', '?page=-1', '?page=1.5', '?page=abc'])('7. %s → 400', async (query) => {
      const res = await getPage(storeA, query).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });

    it('8. 품목 0개 → items [], total 0, page 1, counts 0·0', async () => {
      const res = await getPage(storeA).expect(200);
      expect(res.body).toEqual({ items: [], page: 1, pageSize: 10, total: 0, counts: { all: 0, need: 0 } });
    });

    it('9. ItemRow 모양 유지 (items 안 필드)', async () => {
      const it1 = await mkQty(storeA, '대파', 20, 9);
      const res = await getPage(storeA).expect(200);
      expect(res.body.items[0]).toEqual({
        id: it1.id,
        name: '대파',
        unit: '개',
        baseQty: 20,
        currentQty: 9,
        version: 1,
        needsPurchase: true,
        needQty: 11,
        monthUsage: 0,
      });
    });
  });
});
