// 주간 요약 API e2e (명세 03-3 기준 4~7, REQ-SCH-01-06~08)
// GET /api/stores/:storeId/shifts/summary, 실제 PostgreSQL 사용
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
const UID_A = 'shifts-summary-e2e-owner-a';
const UID_B = 'shifts-summary-e2e-owner-b';

// 2026-12-16(수) 01:00 KST
const NOW = new Date('2026-12-15T16:00:00Z');
const NEXT_MONDAY = '2026-12-21';

// weekday: 0=일, 1=월 ... 6=토
const SUN = 0;
const MON = 1;
const TUE = 2;
const WED = 3;
const THU = 4;
const FRI = 5;
const H = (h: number) => h * 60;

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('주간 요약 API (e2e)', () => {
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
  const mkStaff = (storeId: string, name: string, hourlyWage: number, extra: Record<string, unknown> = {}) =>
    prisma.staff.create({ data: { storeId, name, hourlyWage, ...extra } });
  const mkShift = (
    staffId: string,
    weekday: number,
    startMinute: number,
    endMinute: number,
    effectiveFrom = '2026-12-01',
    effectiveTo: string | null = null,
  ) =>
    prisma.shift.create({
      data: {
        staffId,
        weekday,
        startMinute,
        endMinute,
        effectiveFrom: d(effectiveFrom),
        effectiveTo: effectiveTo ? d(effectiveTo) : null,
      },
    });
  const getSummary = (storeId: string) =>
    http().get(`/api/stores/${storeId}/shifts/summary`).set('Cookie', cookieA);

  // 행(요일 인덱스 월=0..일=6), 열(시각-10) 기준으로 true 인 칸 목록 "행:시각"
  const trueCells = (cells: boolean[][]) =>
    cells.flatMap((row, r) => row.flatMap((v, c) => (v ? [`${r}:${c + 10}`] : [])));

  // 성공 기준 4
  describe('4. 인증·소유', () => {
    it('로그인 안 함: 401', async () => {
      await http().get(`/api/stores/${storeA}/shifts/summary`).expect(401);
    });

    it('남의 매장 storeId: 404 NOT_FOUND', async () => {
      const s = await mkStaff(storeB, '남의 직원', 10000);
      await mkShift(s.id, MON, H(10), H(12));

      const res = await getSummary(storeB).expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 5
  it('5. 직원 2명·근무 여러 줄: cells·staff·total 이 기대값, 근무 없는 직원은 0분·0원·전부 false', async () => {
    const a = await mkStaff(storeA, '김민지', 10500);
    const b = await mkStaff(storeA, '이서준', 10333);
    const c = await mkStaff(storeA, '근무없음', 9000);
    // 김민지: 월 11~14시(180), 수 10~15시(300) = 480분 → 84,000원
    await mkShift(a.id, MON, H(11), H(14));
    await mkShift(a.id, WED, H(10), H(15));
    // 이서준: 월 12~15시(180), 일 21:00~22:30(90, 표에는 21시만) = 270분 → 46,498원 (46,498.5 버림)
    await mkShift(b.id, MON, H(12), H(15));
    await mkShift(b.id, SUN, H(21), H(22) + 30);

    const res = await getSummary(storeA).expect(200);
    const body = res.body;

    expect(body.cells).toHaveLength(7);
    expect(body.cells.every((row: number[]) => row.length === 12)).toBe(true);
    // 월(0): 10시 0, 11시 1, 12시 2, 13시 2, 14시 1, 이후 0
    expect(body.cells[0]).toEqual([0, 1, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0]);
    // 화(1) 0, 수(2): 10~14시 1명
    expect(body.cells[1]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(body.cells[2]).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
    // 일(6): 21시 1명, 22시 이후는 표에 없음
    expect(body.cells[6]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);

    expect(body.staff).toHaveLength(3);
    expect(body.staff.map((s: { staffId: string }) => s.staffId)).toEqual([a.id, b.id, c.id]);
    expect(body.staff[0]).toMatchObject({ staffId: a.id, weeklyMinutes: 480, weeklyPay: 84000 });
    expect(trueCells(body.staff[0].cells)).toEqual([
      '0:11', '0:12', '0:13',
      '2:10', '2:11', '2:12', '2:13', '2:14',
    ]);
    expect(body.staff[1]).toMatchObject({ staffId: b.id, weeklyMinutes: 270, weeklyPay: 46498 });
    expect(trueCells(body.staff[1].cells)).toEqual(['0:12', '0:13', '0:14', '6:21']);
    expect(body.staff[2]).toMatchObject({ staffId: c.id, weeklyMinutes: 0, weeklyPay: 0 });
    expect(body.staff[2].cells).toHaveLength(7);
    expect(body.staff[2].cells.every((row: boolean[]) => row.length === 12 && row.every((v) => v === false))).toBe(true);

    expect(body.totalMinutes).toBe(750);
    expect(body.totalPay).toBe(84000 + 46498);
  });

  it('5-2. 직원 없음: 200, staff 빈 배열, 합계 0, cells 7×12 전부 0', async () => {
    const res = await getSummary(storeA).expect(200);
    expect(res.body.staff).toEqual([]);
    expect(res.body.totalMinutes).toBe(0);
    expect(res.body.totalPay).toBe(0);
    expect(res.body.cells).toHaveLength(7);
    expect(res.body.cells.every((row: number[]) => row.length === 12 && row.every((n) => n === 0))).toBe(true);
  });

  // 성공 기준 6
  it('6. 지운 근무(effectiveTo)·삭제된 직원 근무 제외, 다음 주 시작 근무는 포함', async () => {
    const a = await mkStaff(storeA, '김민지', 10000);
    const gone = await mkStaff(storeA, '퇴사', 10000, { endedOn: d('2026-12-01') });
    await mkShift(a.id, MON, H(10), H(12)); // 포함 120분
    await mkShift(a.id, THU, H(10), H(15), '2026-12-01', '2026-12-10'); // 지운 근무, 제외
    await mkShift(a.id, TUE, H(20), H(21), NEXT_MONDAY); // 앞으로 시작, 포함 60분
    await mkShift(gone.id, FRI, H(10), H(15)); // 삭제된 직원, 제외

    const res = await getSummary(storeA).expect(200);
    const body = res.body;

    expect(body.staff).toHaveLength(1);
    expect(body.staff[0]).toMatchObject({ staffId: a.id, weeklyMinutes: 180, weeklyPay: 30000 });
    expect(body.cells[0]).toEqual([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(body.cells[1]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
    expect(body.cells[3].every((n: number) => n === 0)).toBe(true); // 목
    expect(body.cells[4].every((n: number) => n === 0)).toBe(true); // 금
    expect(body.totalMinutes).toBe(180);
    expect(body.totalPay).toBe(30000);
  });

  // 성공 기준 7
  it('7. 다른 매장 근무·직원이 섞이지 않음', async () => {
    const a = await mkStaff(storeA, '김민지', 10000);
    const other = await mkStaff(storeB, '남의 직원', 20000);
    await mkShift(a.id, MON, H(10), H(11));
    await mkShift(other.id, MON, H(10), H(15));

    const res = await getSummary(storeA).expect(200);

    expect(res.body.staff).toHaveLength(1);
    expect(res.body.staff[0].staffId).toBe(a.id);
    expect(res.body.cells[0]).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(res.body.totalMinutes).toBe(60);
    expect(res.body.totalPay).toBe(10000);
  });
});
