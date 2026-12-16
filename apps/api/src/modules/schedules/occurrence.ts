import type { ScheduleItem } from '@gagenote/shared';

// 일정 회차 계산 (순수 함수). 날짜는 전부 'YYYY-MM-DD', today 주입
type Repeat = 'ONCE' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
type ScheduleLike = { startDate: string; repeat: Repeat };

export type UpcomingInput = ScheduleLike & {
  id: string;
  title: string;
  version: number;
  createdAt: string;
  doneDates: string[];
};

export type Upcoming = {
  counts: { today: number; thisWeek: number };
  today: ScheduleItem[];
  thisWeek: ScheduleItem[];
  later: ScheduleItem[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
};
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const toDays = (iso: string) => {
  const { y, m, d } = parse(iso);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};
const fromDays = (days: number) => new Date(days * DAY_MS).toISOString().slice(0, 10);
const lastDayOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// 그 달·그 해에 날짜가 없으면 말일 (매월 31일, 평년 2월 29일)
const clampedIso = (y: number, m: number, d: number) => toIso(y, m, Math.min(d, lastDayOf(y, m)));

// 오늘 포함 첫 회차, 없으면 null
export function nextOccurrence(schedule: ScheduleLike, today: string): string | null {
  const { startDate, repeat } = schedule;
  if (today <= startDate) return startDate;
  if (repeat === 'ONCE') return null;

  const t = parse(today);
  const s = parse(startDate);

  if (repeat === 'WEEKLY') {
    const diff = toDays(today) - toDays(startDate);
    return fromDays(toDays(startDate) + Math.ceil(diff / 7) * 7);
  }

  if (repeat === 'MONTHLY') {
    const thisMonth = clampedIso(t.y, t.m, s.d);
    if (thisMonth >= today) return thisMonth;
    return t.m === 12 ? clampedIso(t.y + 1, 1, s.d) : clampedIso(t.y, t.m + 1, s.d);
  }

  const thisYear = clampedIso(t.y, s.m, s.d);
  return thisYear >= today ? thisYear : clampedIso(t.y + 1, s.m, s.d);
}

// 그 날짜가 일정의 회차인지 (완료 체크 검사용)
export function isOccurrence(schedule: ScheduleLike, date: string): boolean {
  return nextOccurrence(schedule, date) === date;
}

// 이번 주(월~일)의 일요일
function sundayOf(today: string): string {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  return fromDays(toDays(today) + ((7 - dow) % 7));
}

// 일정마다 다음 회차 하나로 오늘·이번 주(내일~일요일)·이후 묶음, 개수는 미완료만
export function groupUpcoming(items: UpcomingInput[], today: string): Upcoming {
  const sunday = sundayOf(today);
  const rows: { item: ScheduleItem; createdAt: string }[] = [];

  for (const s of items) {
    const date = nextOccurrence(s, today);
    if (date === null) continue;
    rows.push({
      createdAt: s.createdAt,
      item: {
        id: s.id,
        title: s.title,
        repeat: s.repeat,
        startDate: s.startDate,
        date,
        done: s.doneDates.includes(date),
        version: s.version,
      },
    });
  }

  rows.sort((a, b) => a.item.date.localeCompare(b.item.date) || a.createdAt.localeCompare(b.createdAt));
  const list = rows.map((r) => r.item);

  const todayList = list.filter((i) => i.date === today);
  const thisWeek = list.filter((i) => i.date > today && i.date <= sunday);
  const later = list.filter((i) => i.date > sunday);
  const undone = (arr: ScheduleItem[]) => arr.filter((i) => !i.done).length;

  return {
    counts: { today: undone(todayList), thisWeek: undone(todayList) + undone(thisWeek) },
    today: todayList,
    thisWeek,
    later,
  };
}
