// 일정 회차·나누기 단위 테스트 (명세 07-1 성공 기준 1~4, REQ-CAL-01-02~05)
// 입력 모양 (날짜는 전부 'YYYY-MM-DD' 문자열, today 주입)
//   nextOccurrence(schedule: { startDate: string; repeat: 'ONCE'|'WEEKLY'|'MONTHLY'|'YEARLY' }, today: string): string | null
//     오늘 포함 첫 회차 날짜, 없으면 null
//   groupUpcoming(items: UpcomingInput[], today: string)
//     UpcomingInput = { id, title, repeat, startDate, version, createdAt: string(ISO 시각), doneDates: string[] }
//     → { counts: { today: number; thisWeek: number }, today: Item[], thisWeek: Item[], later: Item[] }
//     Item = { id, title, repeat, startDate, date, done, version }
// 기준 날짜: 2026-12-15 화요일 (주는 월~일: 12-14 월 ~ 12-20 일)
import { groupUpcoming, nextOccurrence } from './occurrence.js';

const TUE = '2026-12-15';
const SUN = '2026-12-20';

type Repeat = 'ONCE' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
const sch = (startDate: string, repeat: Repeat) => ({ startDate, repeat });

type In = Parameters<typeof groupUpcoming>[0][number];
let seq = 0;
const item = (extra: Partial<In> & Pick<In, 'startDate' | 'repeat'>): In => {
  seq += 1;
  return {
    id: `s${seq}`,
    title: `일정${seq}`,
    version: 1,
    createdAt: `2026-01-01T00:00:${String(seq % 60).padStart(2, '0')}.000Z`,
    doneDates: [],
    ...extra,
  } as In;
};
const ids = (list: { id: string }[]) => list.map((i) => i.id);

describe('nextOccurrence', () => {
  it('1: ONCE 오늘 → 오늘, 내일 → 내일, 어제 → null', () => {
    expect(nextOccurrence(sch('2026-12-15', 'ONCE'), TUE)).toBe('2026-12-15');
    expect(nextOccurrence(sch('2026-12-16', 'ONCE'), TUE)).toBe('2026-12-16');
    expect(nextOccurrence(sch('2026-12-14', 'ONCE'), TUE)).toBeNull();
  });

  it('1: WEEKLY 목요일 시작, 오늘(화) 기준 → 이번 주 목요일', () => {
    expect(nextOccurrence(sch('2026-12-10', 'WEEKLY'), TUE)).toBe('2026-12-17');
    expect(nextOccurrence(sch('2026-11-05', 'WEEKLY'), TUE)).toBe('2026-12-17');
  });

  it('1: WEEKLY 오늘이 회차면 오늘, 시작일이 미래면 시작일', () => {
    expect(nextOccurrence(sch('2026-12-08', 'WEEKLY'), TUE)).toBe('2026-12-15');
    expect(nextOccurrence(sch('2027-01-07', 'WEEKLY'), TUE)).toBe('2027-01-07');
  });

  it('1: MONTHLY 31일 시작 → 2027-02-28 (그 달에 그날이 없으면 말일)', () => {
    expect(nextOccurrence(sch('2026-12-31', 'MONTHLY'), '2027-02-01')).toBe('2027-02-28');
    expect(nextOccurrence(sch('2026-12-31', 'MONTHLY'), '2027-01-01')).toBe('2027-01-31');
    expect(nextOccurrence(sch('2026-12-31', 'MONTHLY'), '2027-03-01')).toBe('2027-03-31');
  });

  it('1: MONTHLY 윤년 2월 말일 29일, 같은 달 지난 날이면 다음 달', () => {
    expect(nextOccurrence(sch('2027-12-31', 'MONTHLY'), '2028-02-01')).toBe('2028-02-29');
    expect(nextOccurrence(sch('2026-12-10', 'MONTHLY'), TUE)).toBe('2027-01-10');
    expect(nextOccurrence(sch('2026-12-20', 'MONTHLY'), TUE)).toBe('2026-12-20');
  });

  it('1: YEARLY 2028-02-29 시작 → 2029-02-28 (평년 2월 28일)', () => {
    expect(nextOccurrence(sch('2028-02-29', 'YEARLY'), '2028-03-01')).toBe('2029-02-28');
    expect(nextOccurrence(sch('2028-02-29', 'YEARLY'), '2029-01-01')).toBe('2029-02-28');
    expect(nextOccurrence(sch('2028-02-29', 'YEARLY'), '2032-01-01')).toBe('2032-02-29');
  });

  it('1: YEARLY 같은 월·일, 오늘이면 오늘, 지났으면 내년', () => {
    expect(nextOccurrence(sch('2020-12-15', 'YEARLY'), TUE)).toBe('2026-12-15');
    expect(nextOccurrence(sch('2020-12-10', 'YEARLY'), TUE)).toBe('2027-12-10');
  });

  it('1: startDate 이전 회차는 없음 (미래 시작은 시작일이 첫 회차)', () => {
    expect(nextOccurrence(sch('2027-06-10', 'MONTHLY'), TUE)).toBe('2027-06-10');
    expect(nextOccurrence(sch('2027-06-10', 'YEARLY'), TUE)).toBe('2027-06-10');
  });
});

describe('groupUpcoming', () => {
  it('2: 오늘·이번 주(내일~일요일)·이후로 나눔', () => {
    const a = item({ startDate: '2026-12-15', repeat: 'ONCE' });
    const b = item({ startDate: '2026-12-16', repeat: 'ONCE' });
    const c = item({ startDate: SUN, repeat: 'ONCE' });
    const d = item({ startDate: '2026-12-21', repeat: 'ONCE' });
    const e = item({ startDate: '2027-01-08', repeat: 'ONCE' });

    const r = groupUpcoming([e, d, c, b, a], TUE);

    expect(ids(r.today)).toEqual([a.id]);
    expect(ids(r.thisWeek)).toEqual([b.id, c.id]);
    expect(ids(r.later)).toEqual([d.id, e.id]);
    expect(r.today[0]).toEqual({
      id: a.id,
      title: a.title,
      repeat: 'ONCE',
      startDate: '2026-12-15',
      date: '2026-12-15',
      done: false,
      version: 1,
    });
  });

  it('2: 지난 한 번 일정은 어디에도 안 나옴', () => {
    const past = item({ startDate: '2026-12-14', repeat: 'ONCE' });
    const r = groupUpcoming([past], TUE);
    expect(r.today).toEqual([]);
    expect(r.thisWeek).toEqual([]);
    expect(r.later).toEqual([]);
    expect(r.counts).toEqual({ today: 0, thisWeek: 0 });
  });

  it('2: 오늘이 일요일이면 이번 주 묶음 비어 있고 다음 날부터 이후', () => {
    const today = item({ startDate: SUN, repeat: 'ONCE' });
    const mon = item({ startDate: '2026-12-21', repeat: 'ONCE' });
    const r = groupUpcoming([today, mon], SUN);
    expect(ids(r.today)).toEqual([today.id]);
    expect(r.thisWeek).toEqual([]);
    expect(ids(r.later)).toEqual([mon.id]);
  });

  it('2: 일정마다 첫 회차 하나만 (매주 일정은 한 줄)', () => {
    const weekly = item({ startDate: '2026-12-10', repeat: 'WEEKLY' });
    const r = groupUpcoming([weekly], TUE);
    expect(r.today).toEqual([]);
    expect(r.thisWeek).toHaveLength(1);
    expect(r.thisWeek[0].date).toBe('2026-12-17');
    expect(r.later).toEqual([]);
  });

  it('2: 같은 묶음 안은 날짜 순, 같은 날이면 만든 순', () => {
    const late = item({ startDate: '2026-12-18', repeat: 'ONCE', createdAt: '2026-01-01T00:00:00.000Z' });
    const early = item({ startDate: '2026-12-17', repeat: 'ONCE', createdAt: '2026-06-01T00:00:00.000Z' });
    const sameFirst = item({ startDate: '2026-12-19', repeat: 'ONCE', createdAt: '2026-02-01T00:00:00.000Z' });
    const sameSecond = item({ startDate: '2026-12-19', repeat: 'ONCE', createdAt: '2026-03-01T00:00:00.000Z' });

    const r = groupUpcoming([sameSecond, late, sameFirst, early], TUE);

    expect(ids(r.thisWeek)).toEqual([early.id, late.id, sameFirst.id, sameSecond.id]);
  });

  it('3: 개수 = 오늘 회차 중 미완료 / 오늘~일요일 회차 중 미완료', () => {
    const t1 = item({ startDate: TUE, repeat: 'ONCE' });
    const t2 = item({ startDate: TUE, repeat: 'ONCE' });
    const w1 = item({ startDate: '2026-12-17', repeat: 'ONCE' });
    const w2 = item({ startDate: SUN, repeat: 'ONCE' });
    const l1 = item({ startDate: '2026-12-22', repeat: 'ONCE' });

    const r = groupUpcoming([t1, t2, w1, w2, l1], TUE);

    expect(r.counts).toEqual({ today: 2, thisWeek: 4 });
  });

  it('3: 완료한 오늘 회차는 오늘 할 일에서 빠지고, 이번 주는 오늘 포함 미완료만', () => {
    const t1 = item({ startDate: TUE, repeat: 'ONCE', doneDates: [TUE] });
    const t2 = item({ startDate: TUE, repeat: 'ONCE' });
    const w1 = item({ startDate: '2026-12-17', repeat: 'ONCE', doneDates: ['2026-12-17'] });
    const w2 = item({ startDate: '2026-12-18', repeat: 'ONCE' });

    const r = groupUpcoming([t1, t2, w1, w2], TUE);

    expect(r.counts).toEqual({ today: 1, thisWeek: 2 });
    expect(r.thisWeek.find((i) => i.id === w1.id)?.done).toBe(true);
  });

  it('3: 이번 주 개수는 오늘 미완료를 포함, 이후 묶음은 개수에 안 들어감', () => {
    const t = item({ startDate: TUE, repeat: 'ONCE' });
    const later = item({ startDate: '2027-01-01', repeat: 'ONCE' });
    const r = groupUpcoming([t, later], TUE);
    expect(r.counts).toEqual({ today: 1, thisWeek: 1 });
  });

  it('4: 오늘 회차를 완료한 매주 일정은 오늘 묶음에 done true 로 남음', () => {
    const weekly = item({ startDate: '2026-12-08', repeat: 'WEEKLY', doneDates: [TUE] });

    const r = groupUpcoming([weekly], TUE);

    expect(r.today).toHaveLength(1);
    expect(r.today[0]).toMatchObject({ id: weekly.id, date: TUE, done: true });
    expect(r.thisWeek).toEqual([]);
    expect(r.later).toEqual([]);
    expect(r.counts).toEqual({ today: 0, thisWeek: 0 });
  });

  it('4: 다음 날이 되면 같은 매주 일정은 다음 회차(7일 뒤) 미완료로 보임', () => {
    const weekly = item({ startDate: '2026-12-08', repeat: 'WEEKLY', doneDates: [TUE] });

    const r = groupUpcoming([weekly], '2026-12-16');

    expect(r.today).toEqual([]);
    expect(r.thisWeek).toEqual([]);
    expect(r.later).toHaveLength(1);
    expect(r.later[0]).toMatchObject({ date: '2026-12-22', done: false });
  });

  it('2: 일정 0개면 전부 빈 목록·개수 0', () => {
    expect(groupUpcoming([], TUE)).toEqual({ counts: { today: 0, thisWeek: 0 }, today: [], thisWeek: [], later: [] });
  });
});
