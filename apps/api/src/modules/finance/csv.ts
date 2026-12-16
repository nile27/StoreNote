import type { FinanceMonth } from '@gagenote/shared';

const BOM = '﻿';

// 문자열 칸이 = + - @ 탭 CR 로 시작하면 앞에 ' 를 붙여 엑셀 수식으로 실행되지 않게 함 (숫자 칸은 그대로)
// 쉼표·따옴표·줄바꿈이 든 칸은 따옴표로 감쌈
const cell = (v: string | number) => {
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (cells: (string | number)[]) => cells.map(cell).join(',');

// 월별 손익 CSV (UTF-8 BOM). 날짜 줄, 주가 끝나는 곳에 소계, 마지막 합계
export function toCsv(month: FinanceMonth): string {
  const rows: string[] = [line(['날짜', ...month.channels, '매출 합', '지출', '순수익'])];
  for (const d of month.days) {
    rows.push(line([d.date, ...d.channelAmounts, d.salesTotal, d.expenseTotal, d.net]));
    const week = month.weeks.find((w) => w.hasData && w.from <= d.date && d.date <= w.to);
    const isLastOfWeek = !month.days.some((x) => x.date > d.date && week && x.date <= week.to);
    if (week && isLastOfWeek) {
      rows.push(line([`${week.index}주차 소계`, ...week.channelAmounts, week.salesTotal, week.expenseTotal, week.net]));
    }
  }
  const t = month.total;
  rows.push(line(['합계', ...t.channelAmounts, t.salesTotal, t.expenseTotal, t.net]));
  return `${BOM}${rows.join('\n')}\n`;
}
