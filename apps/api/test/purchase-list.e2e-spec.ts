// 구매 필요 목록 API e2e (명세 05-2, REQ-INV-03-02~04)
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
const UID_A = 'purchase-e2e-owner-a';
const UID_B = 'purchase-e2e-owner-b';

describe('구매 필요 목록 API (e2e)', () => {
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
  const mkItem = (storeId: string, name: string, baseQty: number, currentQty: number, extra: Record<string, unknown> = {}) =>
    prisma.item.create({ data: { storeId, name, unit: 'kg', baseQty, currentQty, ...extra } });
  const getList = (storeId: string) =>
    http().get(`/api/stores/${storeId}/items/purchase-list`).set('Cookie', cookieA);

  // 성공 기준 1
  describe('1. 인증·소유', () => {
    it('로그인 안 함: 401', async () => {
      await mkItem(storeA, '대파', 20, 9);
      await http().get(`/api/stores/${storeA}/items/purchase-list`).expect(401);
    });

    it('남의 매장 storeId: 404 NOT_FOUND', async () => {
      await mkItem(storeB, '남의 품목', 20, 9);
      const res = await getList(storeB).expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 2
  it('2. 구매 필요만, 만든 순서, needQty 11·5, 필드 { id, name, unit, currentQty, baseQty, needQty }', async () => {
    const a = await mkItem(storeA, '가', 20, 9, { createdAt: new Date('2026-01-01T00:00:00Z') });
    await mkItem(storeA, '나', 10, 12, { createdAt: new Date('2026-01-02T00:00:00Z') });
    await mkItem(storeA, '다', 10, 10, { createdAt: new Date('2026-01-03T00:00:00Z') });
    const d = await mkItem(storeA, '라', 5, 0, { createdAt: new Date('2026-01-04T00:00:00Z') });

    const res = await getList(storeA).expect(200);

    expect(res.body).toEqual([
      { id: a.id, name: '가', unit: 'kg', currentQty: 9, baseQty: 20, needQty: 11 },
      { id: d.id, name: '라', unit: 'kg', currentQty: 0, baseQty: 5, needQty: 5 },
    ]);
  });

  // 성공 기준 3
  it('3. 숨긴 품목·남의 매장 품목 제외', async () => {
    const mine = await mkItem(storeA, '내 품목', 20, 9);
    await mkItem(storeA, '숨김', 20, 9, { hiddenAt: new Date() });
    await mkItem(storeB, '남의 품목', 20, 9);

    const res = await getList(storeA).expect(200);

    expect(res.body.map((r: { id: string }) => r.id)).toEqual([mine.id]);
  });

  // 성공 기준 4
  it('4. PATCH 로 남은 수량을 기준 이상으로 바꾸면 목록에서 빠짐', async () => {
    const it1 = await mkItem(storeA, '대파', 20, 9);
    await mkItem(storeA, '양파', 20, 9);
    expect((await getList(storeA).expect(200)).body).toHaveLength(2);

    await http()
      .patch(`/api/stores/${storeA}/items/${it1.id}`)
      .set('Cookie', cookieA)
      .send({ name: '대파', unit: 'kg', baseQty: 20, currentQty: 20, version: 1 })
      .expect(200);

    const res = await getList(storeA).expect(200);
    expect(res.body.map((r: { name: string }) => r.name)).toEqual(['양파']);
  });

  // 성공 기준 5
  it('5. 구매 필요 없음: 200 빈 배열', async () => {
    await mkItem(storeA, '넉넉', 10, 12);
    await mkItem(storeA, '딱 맞음', 10, 10);

    const res = await getList(storeA).expect(200);

    expect(res.body).toEqual([]);
  });
});
