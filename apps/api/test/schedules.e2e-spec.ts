// 일정 API e2e (명세 07-1 기준 6~10, REQ-CAL-01-01~05)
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
const UID_A = 'schedules-e2e-owner-a';
const UID_B = 'schedules-e2e-owner-b';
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
// 월요일 시작 주의 일요일
const sundayOf = (iso: string) => {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0=일
  return addDays(iso, (7 - dow) % 7);
};
const d0 = (iso: string) => new Date(`${iso}T00:00:00Z`);

type Item = { id: string; title: string; repeat: string; startDate: string; date: string; done: boolean; version: number };
type Body = {
  counts: { today: number; thisWeek: number };
  today: Item[];
  thisWeek: Item[];
  later: Item[];
  hasAny: boolean;
};

describe('일정 API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerA: string;
  let ownerB: string;
  let cookieA: string;
  let storeA: string;
  let storeB: string;
  let today: string;
  let tomorrow: string;
  let sunday: string;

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
    tomorrow = addDays(today, 1);
    sunday = sundayOf(today);
    await prisma.store.deleteMany({ where: { ownerId: { in: [ownerA, ownerB] } } });
    storeA = (await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장' } })).id;
    storeB = (await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } })).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const url = (storeId: string) => `/api/stores/${storeId}/schedules`;
  const get = async (storeId = storeA) => (await http().get(url(storeId)).set('Cookie', cookieA).expect(200)).body as Body;
  const post = (storeId: string, body: Record<string, unknown>) =>
    http().post(url(storeId)).set('Cookie', cookieA).send(body);
  const patch = (storeId: string, id: string, body: Record<string, unknown>) =>
    http().patch(`${url(storeId)}/${id}`).set('Cookie', cookieA).send(body);
  const del = (storeId: string, id: string) => http().delete(`${url(storeId)}/${id}`).set('Cookie', cookieA);
  const putDone = (storeId: string, id: string, date: string) =>
    http().put(`${url(storeId)}/${id}/done/${date}`).set('Cookie', cookieA);
  const delDone = (storeId: string, id: string, date: string) =>
    http().delete(`${url(storeId)}/${id}/done/${date}`).set('Cookie', cookieA);
  const body = (title: string, startDate: string, repeat = 'ONCE') => ({ title, startDate, repeat });
  const mk = (storeId: string, title: string, startDate: string, repeat = 'ONCE') =>
    prisma.schedule.create({ data: { storeId, title, startDate: d0(startDate), repeat: repeat as 'ONCE' } });
  const doneCount = (scheduleId: string) => prisma.scheduleDone.count({ where: { scheduleId } });

  // 성공 기준 6
  describe('6. 인증·소유', () => {
    it('6: 로그인 안 함: GET·POST·PATCH·DELETE·PUT done 전부 401, 변경 없음', async () => {
      const s = await mk(storeA, '서류', today);

      await http().get(url(storeA)).expect(401);
      await http().post(url(storeA)).send(body('새', today)).expect(401);
      await http().patch(`${url(storeA)}/${s.id}`).send({ ...body('변경', today), version: 1 }).expect(401);
      await http().delete(`${url(storeA)}/${s.id}`).expect(401);
      await http().put(`${url(storeA)}/${s.id}/done/${today}`).expect(401);

      expect(await prisma.schedule.count({ where: { storeId: storeA } })).toBe(1);
      expect((await prisma.schedule.findUnique({ where: { id: s.id } }))?.title).toBe('서류');
      expect(await doneCount(s.id)).toBe(0);
    });

    it('6: 남의 매장 storeId: GET·POST·PATCH·DELETE·PUT done 전부 404, 생성·변경 없음', async () => {
      const other = await mk(storeB, '남의 일정', today);
      await get(storeA); // 대조: 내 매장은 200 (라우트 없음 404 와 구분)

      const g = await http().get(url(storeB)).set('Cookie', cookieA).expect(404);
      expect(g.body.code).toBe('NOT_FOUND');
      await post(storeB, body('침입', today)).expect(404);
      await patch(storeB, other.id, { ...body('탈취', today), version: 1 }).expect(404);
      await del(storeB, other.id).expect(404);
      await putDone(storeB, other.id, today).expect(404);
      await delDone(storeB, other.id, today).expect(404);

      expect(await prisma.schedule.count({ where: { storeId: storeB } })).toBe(1);
      expect((await prisma.schedule.findUnique({ where: { id: other.id } }))?.title).toBe('남의 일정');
      expect(await doneCount(other.id)).toBe(0);
    });

    it('6: 내 매장 URL 로 다른 매장 일정 PATCH·DELETE·PUT done: 404, 변경 없음', async () => {
      const other = await mk(storeB, '남의 일정', today);
      await get(storeA); // 대조: 내 매장은 200 (라우트 없음 404 와 구분)

      await patch(storeA, other.id, { ...body('탈취', today), version: 1 }).expect(404);
      await del(storeA, other.id).expect(404);
      await putDone(storeA, other.id, today).expect(404);

      expect((await prisma.schedule.findUnique({ where: { id: other.id } }))?.title).toBe('남의 일정');
      expect(await doneCount(other.id)).toBe(0);
    });

    it('6: 없는 일정 id: PATCH·DELETE·PUT done 404 NOT_FOUND', async () => {
      await get(storeA); // 대조: 내 매장은 200 (라우트 없음 404 와 구분)
      const p = await patch(storeA, MISSING_ID, { ...body('없음', today), version: 1 }).expect(404);
      expect(p.body.code).toBe('NOT_FOUND');
      expect((await del(storeA, MISSING_ID).expect(404)).body.code).toBe('NOT_FOUND');
      expect((await putDone(storeA, MISSING_ID, today).expect(404)).body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 7
  describe('7. POST·GET 묶음·개수', () => {
    it('7: 일정 0개: 빈 묶음, 개수 0, hasAny false', async () => {
      expect(await get()).toEqual({ counts: { today: 0, thisWeek: 0 }, today: [], thisWeek: [], later: [], hasAny: false });
    });

    it('7: POST 201, 모양 {id, title(공백 제거), repeat, startDate, version 1}, DB 저장', async () => {
      const res = await post(storeA, body(' 서류 제출 ', today, 'WEEKLY')).expect(201);

      expect(res.body).toMatchObject({ id: expect.any(String), title: '서류 제출', repeat: 'WEEKLY', startDate: today, version: 1 });
      const saved = await prisma.schedule.findUnique({ where: { id: res.body.id } });
      expect(saved?.storeId).toBe(storeA);
      expect(saved?.title).toBe('서류 제출');
      expect(saved?.startDate.toISOString().slice(0, 10)).toBe(today);
    });

    it('7: 오늘 한 번·내일 매주·다음 달 매월·지난 한 번 → 묶음·개수·hasAny', async () => {
      const onceToday = (await post(storeA, body('오늘 할 일', today)).expect(201)).body;
      const weeklyTomorrow = (await post(storeA, body('내일 매주', tomorrow, 'WEEKLY')).expect(201)).body;
      const monthlyLater = (await post(storeA, body('다음 달 매월', addDays(today, 40), 'MONTHLY')).expect(201)).body;
      await post(storeA, body('지난 일정', addDays(today, -3))).expect(201);

      const r = await get();

      // 내일이 일요일 다음(다음 주 월요일)이면 이후로 감
      const tomorrowInWeek = tomorrow <= sunday;
      expect(r.hasAny).toBe(true);
      expect(r.today.map((i) => i.id)).toEqual([onceToday.id]);
      expect(r.today[0]).toEqual({
        id: onceToday.id,
        title: '오늘 할 일',
        repeat: 'ONCE',
        startDate: today,
        date: today,
        done: false,
        version: 1,
      });
      expect(r.thisWeek.map((i) => i.id)).toEqual(tomorrowInWeek ? [weeklyTomorrow.id] : []);
      expect(r.later.map((i) => i.id)).toEqual(tomorrowInWeek ? [monthlyLater.id] : [weeklyTomorrow.id, monthlyLater.id]);
      expect(r.later.find((i) => i.id === monthlyLater.id)?.date).toBe(addDays(today, 40));
      expect(r.counts).toEqual({ today: 1, thisWeek: tomorrowInWeek ? 2 : 1 });
      const all = [...r.today, ...r.thisWeek, ...r.later];
      expect(all.map((i) => i.title)).not.toContain('지난 일정');
    });

    it('7: 지난 한 번 일정만 있으면 묶음은 비고 hasAny true', async () => {
      await post(storeA, body('지난 일정', addDays(today, -3))).expect(201);

      expect(await get()).toEqual({ counts: { today: 0, thisWeek: 0 }, today: [], thisWeek: [], later: [], hasAny: true });
    });

    it('7: 과거에 시작한 매주 일정은 다음 회차(오늘 이후 7일 안)로 나옴, 같은 날이면 만든 순', async () => {
      const a = await mk(storeA, '먼저', today);
      await prisma.schedule.update({ where: { id: a.id }, data: { createdAt: new Date('2026-01-01T00:00:00Z') } });
      const b = await mk(storeA, '나중', today);
      await prisma.schedule.update({ where: { id: b.id }, data: { createdAt: new Date('2026-02-01T00:00:00Z') } });
      const w = await mk(storeA, '매주', addDays(today, -14), 'WEEKLY');

      const r = await get();

      expect(r.today.map((i) => i.id)).toEqual([a.id, b.id, w.id]);
      expect(r.today.find((i) => i.id === w.id)).toMatchObject({ date: today, startDate: addDays(today, -14) });
    });

    it('7: 남의 매장 일정은 GET 에 안 섞임', async () => {
      await mk(storeB, '남의 일정', today);
      expect((await get()).hasAny).toBe(false);
    });

    it('7: POST 잘못된 입력(이름 빈 값·31자, 없는 날짜, 반복 DAILY) → 400 VALIDATION_FAILED, 생성 없음', async () => {
      for (const bad of [
        body('   ', today),
        body('ㄱ'.repeat(31), today),
        body('이름', '2026-02-30'),
        body('이름', today, 'DAILY'),
      ]) {
        const res = await post(storeA, bad).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
      expect(await prisma.schedule.count({ where: { storeId: storeA } })).toBe(0);
    });
  });

  // 성공 기준 8
  describe('8. 완료 체크', () => {
    it('8: PUT done 오늘 → 204, done true, 오늘 할 일·이번 주 개수 줄어듦, DB 한 줄', async () => {
      const s = await mk(storeA, '서류', today);
      const other = await mk(storeA, '다른', today);
      expect((await get()).counts).toEqual({ today: 2, thisWeek: 2 });

      await putDone(storeA, s.id, today).expect(204);

      const r = await get();
      expect(r.today.find((i) => i.id === s.id)?.done).toBe(true);
      expect(r.today.find((i) => i.id === other.id)?.done).toBe(false);
      expect(r.counts).toEqual({ today: 1, thisWeek: 1 });
      expect(await doneCount(s.id)).toBe(1);
    });

    it('8: 다시 PUT done → 204, DB 한 줄 그대로', async () => {
      const s = await mk(storeA, '서류', today);
      await putDone(storeA, s.id, today).expect(204);

      await putDone(storeA, s.id, today).expect(204);

      expect(await doneCount(s.id)).toBe(1);
      expect((await get()).counts.today).toBe(0);
    });

    it('8: DELETE done → 204, 되돌림(done false, 개수 복구), 완료 아니어도 204', async () => {
      const s = await mk(storeA, '서류', today);
      await putDone(storeA, s.id, today).expect(204);

      await delDone(storeA, s.id, today).expect(204);

      const r = await get();
      expect(r.today[0].done).toBe(false);
      expect(r.counts).toEqual({ today: 1, thisWeek: 1 });
      expect(await doneCount(s.id)).toBe(0);
      await delDone(storeA, s.id, today).expect(204);
    });

    it('8: 오늘 회차 완료한 매주 일정은 오늘 묶음에 done true 로 남음', async () => {
      const w = await mk(storeA, '매주', addDays(today, -14), 'WEEKLY');

      await putDone(storeA, w.id, today).expect(204);

      const r = await get();
      expect(r.today).toHaveLength(1);
      expect(r.today[0]).toMatchObject({ id: w.id, date: today, done: true });
      expect(r.counts).toEqual({ today: 0, thisWeek: 0 });
    });

    it('8: 회차 아닌 날짜(한 번 일정의 다른 날, 매주 일정의 6일 뒤, 시작 전 날짜) PUT → 400, 기록 없음', async () => {
      const once = await mk(storeA, '한 번', today);
      const weekly = await mk(storeA, '매주', addDays(today, 3), 'WEEKLY');

      await putDone(storeA, once.id, tomorrow).expect(400);
      await putDone(storeA, once.id, addDays(today, -1)).expect(400);
      await putDone(storeA, weekly.id, addDays(today, 4)).expect(400);
      await putDone(storeA, weekly.id, today).expect(400);

      expect(await doneCount(once.id)).toBe(0);
      expect(await doneCount(weekly.id)).toBe(0);
    });

    it('8: 날짜 형식 틀림("2026-02-30", "abc") PUT → 400', async () => {
      const s = await mk(storeA, '서류', today);
      await putDone(storeA, s.id, '2026-02-30').expect(400);
      await putDone(storeA, s.id, 'abc').expect(400);
      expect(await doneCount(s.id)).toBe(0);
    });

    it('8: 매주 일정의 미래 회차(7일 뒤)도 PUT 204', async () => {
      const weekly = await mk(storeA, '매주', today, 'WEEKLY');
      await putDone(storeA, weekly.id, addDays(today, 7)).expect(204);
      expect(await doneCount(weekly.id)).toBe(1);
    });
  });

  // 성공 기준 9
  describe('9. PATCH 수정', () => {
    it('9: PATCH → 200, 값 반영, version + 1, 같은 id, 줄 수 그대로', async () => {
      const created = (await post(storeA, body('서류', today)).expect(201)).body;

      const res = await patch(storeA, created.id, { title: ' 거래처 연락 ', startDate: tomorrow, repeat: 'MONTHLY', version: 1 }).expect(200);

      expect(res.body).toMatchObject({ id: created.id, title: '거래처 연락', repeat: 'MONTHLY', startDate: tomorrow, version: 2 });
      expect(await prisma.schedule.count({ where: { storeId: storeA } })).toBe(1);
      const saved = await prisma.schedule.findUnique({ where: { id: created.id } });
      expect(saved?.title).toBe('거래처 연락');
      expect(saved?.repeat).toBe('MONTHLY');
      expect(saved?.version).toBe(2);
    });

    it('9: PATCH 뒤 GET 에 새 값·새 version 반영', async () => {
      const created = (await post(storeA, body('서류', today)).expect(201)).body;
      await patch(storeA, created.id, { ...body('바뀐 이름', today), version: 1 }).expect(200);

      const r = await get();

      expect(r.today[0]).toMatchObject({ id: created.id, title: '바뀐 이름', version: 2 });
    });

    it('9: 수정해도 완료 기록은 그대로', async () => {
      const s = await mk(storeA, '서류', today);
      await putDone(storeA, s.id, today).expect(204);

      await patch(storeA, s.id, { ...body('이름 변경', today), version: 1 }).expect(200);

      expect(await doneCount(s.id)).toBe(1);
      expect((await get()).today[0]).toMatchObject({ title: '이름 변경', done: true });
    });

    it('9: 옛 version: 409 CONFLICT + 문구, 값 안 바뀜', async () => {
      const s = await mk(storeA, '이전', today);
      await prisma.schedule.update({ where: { id: s.id }, data: { version: 2 } });

      const res = await patch(storeA, s.id, { ...body('덮어쓰기', tomorrow, 'WEEKLY'), version: 1 }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(CONFLICT_MESSAGE);
      const saved = await prisma.schedule.findUnique({ where: { id: s.id } });
      expect(saved?.title).toBe('이전');
      expect(saved?.repeat).toBe('ONCE');
      expect(saved?.version).toBe(2);
    });

    it('9: 같은 version 으로 동시 2건: 성공 1, 409 1, version 2', async () => {
      const s = await mk(storeA, '동시', today);
      const send = (title: string) => patch(storeA, s.id, { ...body(title, today), version: 1 });

      const results = await Promise.all([send('가'), send('나')]);

      const codes = results.map((r) => r.status).sort();
      expect(codes).toEqual([200, 409]);
      expect((await prisma.schedule.findUnique({ where: { id: s.id } }))?.version).toBe(2);
    });

    it('9: 잘못된 입력(이름 빈 값·31자, 없는 날짜, 반복 DAILY) → 400 VALIDATION_FAILED, 값 안 바뀜', async () => {
      const s = await mk(storeA, '원본', today);
      for (const bad of [
        body('', today),
        body('ㄱ'.repeat(31), today),
        body('이름', '2026-02-30'),
        body('이름', today, 'DAILY'),
      ]) {
        const res = await patch(storeA, s.id, { ...bad, version: 1 }).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
      const saved = await prisma.schedule.findUnique({ where: { id: s.id } });
      expect(saved?.title).toBe('원본');
      expect(saved?.version).toBe(1);
    });

    it('7: POST 연도 범위 밖(0050-03-01, 1999-12-31, 2100-01-01) → 400 VALIDATION_FAILED, 생성 없음', async () => {
      for (const startDate of ['0050-03-01', '1999-12-31', '2100-01-01']) {
        const res = await post(storeA, body('이름', startDate)).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
      expect(await prisma.schedule.count({ where: { storeId: storeA } })).toBe(0);
    });

    it('9: PATCH 연도 범위 밖(0050-03-01, 2100-01-01) → 400, 값 안 바뀜·version 그대로', async () => {
      const s = await mk(storeA, '원본', today);
      for (const startDate of ['0050-03-01', '2100-01-01']) {
        const res = await patch(storeA, s.id, { ...body('이름', startDate), version: 1 }).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
      const saved = await prisma.schedule.findUnique({ where: { id: s.id } });
      expect(saved?.title).toBe('원본');
      expect(saved?.startDate.toISOString().slice(0, 10)).toBe(today);
      expect(saved?.version).toBe(1);
    });

    it('9: version 없음·숫자 아님 → 400', async () => {
      const s = await mk(storeA, '원본', today);
      await patch(storeA, s.id, body('이름', today)).expect(400);
      await patch(storeA, s.id, { ...body('이름', today), version: 'x' }).expect(400);
      expect((await prisma.schedule.findUnique({ where: { id: s.id } }))?.title).toBe('원본');
    });
  });

  // 성공 기준 10
  describe('10. DELETE', () => {
    it('10: DELETE → 204, GET 에서 빠짐, DB 에서 실제 삭제, 완료 기록도 없음', async () => {
      const s = await mk(storeA, '서류', today);
      const keep = await mk(storeA, '남길 일정', today);
      await putDone(storeA, s.id, today).expect(204);
      expect(await doneCount(s.id)).toBe(1);

      await del(storeA, s.id).expect(204);

      const r = await get();
      expect(r.today.map((i) => i.id)).toEqual([keep.id]);
      expect(await prisma.schedule.findUnique({ where: { id: s.id } })).toBeNull();
      expect(await doneCount(s.id)).toBe(0);
      expect(await prisma.scheduleDone.count({ where: { scheduleId: s.id } })).toBe(0);
    });

    it('10: 다시 DELETE → 404 NOT_FOUND', async () => {
      const s = await mk(storeA, '서류', today);
      await del(storeA, s.id).expect(204);

      const res = await del(storeA, s.id).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('10: 마지막 일정을 지우면 hasAny false', async () => {
      const s = await mk(storeA, '서류', today);
      await del(storeA, s.id).expect(204);
      expect((await get()).hasAny).toBe(false);
    });
  });
});
