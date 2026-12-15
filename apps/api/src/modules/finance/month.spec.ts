// buildMonth·ratio 단위 테스트 (명세 06-3 성공 기준 1~5). 오늘은 2026-12-15 로 고정 주입
//
// 가정한 모양 (implementer 는 이 모양을 따름)
//   buildMonth(input, today): MonthResult   (today: 'YYYY-MM-DD', 서울 오늘)
//   input = {
//     month: 'YYYY-MM',
//     sales: { date: 'YYYY-MM-DD'; channelName: string; amount: number }[],     // 그 달 매출 줄
//     expenses: { date: 'YYYY-MM-DD'; name: string; amount: number }[],        // 그 달 기타 지출 줄
//     fixedCostByDate: Record<string, number>,                                  // 날짜 → 그날 고정비 합
//     laborByDate: Record<string, number>,                                      // 날짜 → 그날 인건비
//   }
//   MonthResult = API months 응답 { month, channels, days, weeks, total } (명세 설계 결정 그대로)
//   오늘 이후 날짜의 줄·고정비·인건비는 input 에 있어도 buildMonth 가 무시
import { buildMonth, ratio } from './month.js';

const TODAY = '2026-12-15';

type Input = Parameters<typeof buildMonth>[0];
const base = (extra: Partial<Input> & { month: string }): Input => ({
  sales: [],
  expenses: [],
  fixedCostByDate: {},
  laborByDate: {},
  ...extra,
});

// 2026-12 표본: 매장 712,000 > 배민 430,000 > 쿠팡이츠 10,000
const DEC = base({
  month: '2026-12',
  sales: [
    { date: '2026-12-01', channelName: '매장', amount: 612000 },
    { date: '2026-12-01', channelName: '배민', amount: 380000 },
    { date: '2026-12-02', channelName: '매장', amount: 100000 },
    { date: '2026-12-10', channelName: '배민', amount: 50000 },
    { date: '2026-12-15', channelName: '쿠팡이츠', amount: 10000 },
    { date: '2026-12-16', channelName: '매장', amount: 999 }, // 오늘 이후: 무시
  ],
  expenses: [
    { date: '2026-12-01', name: '포장재', amount: 20000 },
    { date: '2026-12-10', name: '세제', amount: 5000 },
    { date: '2026-12-20', name: '미래', amount: 777 }, // 오늘 이후: 무시
  ],
  fixedCostByDate: { '2026-12-01': 100000, '2026-12-17': 5555 },
  laborByDate: { '2026-12-02': 40000, '2026-12-25': 40000 },
});

describe('buildMonth', () => {
  it('1: 2027-01 (다음 달 이후) → days 빈 배열, total 0', () => {
    const r = buildMonth(
      base({ month: '2027-01', sales: [{ date: '2027-01-05', channelName: '매장', amount: 1000 }] }),
      TODAY,
    );
    expect(r.month).toBe('2027-01');
    expect(r.days).toEqual([]);
    expect(r.total).toMatchObject({ salesTotal: 0, expenseTotal: 0, net: 0 });
    expect(r.weeks.every((w) => !w.hasData && !w.inProgress)).toBe(true);
  });

  it('1: 2026-11 (지난달) → 30일 전부 범위, 값 있는 날만 days (11-01·11-30 포함)', () => {
    const r = buildMonth(
      base({
        month: '2026-11',
        sales: [
          { date: '2026-11-01', channelName: '매장', amount: 1000 },
          { date: '2026-11-15', channelName: '매장', amount: 2000 },
          { date: '2026-11-30', channelName: '매장', amount: 3000 },
        ],
        expenses: [{ date: '2026-11-20', name: '재료', amount: 500 }],
      }),
      TODAY,
    );
    expect(r.days.map((d) => d.date)).toEqual(['2026-11-01', '2026-11-15', '2026-11-20', '2026-11-30']);
    expect(r.total.salesTotal).toBe(6000);
  });

  it('1: 2026-12 (이번 달, 오늘 12-15) → 12-16 이후 값은 days·total 에 없음', () => {
    const r = buildMonth(DEC, TODAY);
    expect(r.days.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-10', '2026-12-15']);
    expect(r.total.salesTotal).toBe(1152000);
    expect(r.total.expenseTotal).toBe(165000);
  });

  it('1: 값이 있는 날 = 매출·기타 지출·고정비·인건비 중 하나라도 0 이 아닌 날', () => {
    const r = buildMonth(
      base({
        month: '2026-12',
        fixedCostByDate: { '2026-12-03': 100 },
        laborByDate: { '2026-12-04': 200 },
        expenses: [{ date: '2026-12-05', name: '재료', amount: 300 }],
      }),
      TODAY,
    );
    expect(r.days.map((d) => d.date)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05']);
    expect(r.days[0]).toMatchObject({ salesTotal: 0, expenseTotal: 100, net: -100 });
  });

  it('1: 일별 값 = 매출 합, 지출 = 기타 + 고정비 + 인건비, 순수익 = 매출 − 지출', () => {
    const r = buildMonth(DEC, TODAY);
    expect(r.days[0]).toEqual({
      date: '2026-12-01',
      channelAmounts: [612000, 380000, 0],
      salesTotal: 992000,
      expenseTotal: 120000,
      net: 872000,
    });
    expect(r.days[1]).toEqual({
      date: '2026-12-02',
      channelAmounts: [100000, 0, 0],
      salesTotal: 100000,
      expenseTotal: 40000,
      net: 60000,
    });
  });

  it('2: 2026-12 주: 1주차 12-01(화)~12-06(일), 마지막 주 12-28~12-31, 총 5주', () => {
    const r = buildMonth(DEC, TODAY);
    expect(r.weeks).toHaveLength(5);
    expect(r.weeks.map((w) => w.index)).toEqual([1, 2, 3, 4, 5]);
    expect([r.weeks[0].from, r.weeks[0].to]).toEqual(['2026-12-01', '2026-12-06']);
    expect([r.weeks[1].from, r.weeks[1].to]).toEqual(['2026-12-07', '2026-12-13']);
    expect([r.weeks[2].from, r.weeks[2].to]).toEqual(['2026-12-14', '2026-12-20']);
    expect([r.weeks[4].from, r.weeks[4].to]).toEqual(['2026-12-28', '2026-12-31']);
  });

  it('2: 오늘이 든 주(3주차)만 inProgress, 값 없는 주는 hasData false', () => {
    const r = buildMonth(DEC, TODAY);
    expect(r.weeks.map((w) => w.inProgress)).toEqual([false, false, true, false, false]);
    expect(r.weeks.map((w) => w.hasData)).toEqual([true, true, true, false, false]);
    expect(r.weeks[3]).toMatchObject({ salesTotal: 0, expenseTotal: 0, net: 0 });
  });

  it('2: 2026-11 은 일요일 11-01 이 1주차 한 칸, 마지막 11-30 한 칸 (6주)', () => {
    const r = buildMonth(base({ month: '2026-11' }), TODAY);
    expect(r.weeks).toHaveLength(6);
    expect([r.weeks[0].from, r.weeks[0].to]).toEqual(['2026-11-01', '2026-11-01']);
    expect([r.weeks[5].from, r.weeks[5].to]).toEqual(['2026-11-30', '2026-11-30']);
  });

  it('3: 채널 순서: 합 큰 순 (매장 > 배민 > 쿠팡이츠), 어떤 날 없는 채널은 0', () => {
    const r = buildMonth(DEC, TODAY);
    expect(r.channels).toEqual(['매장', '배민', '쿠팡이츠']);
    expect(r.days[2].channelAmounts).toEqual([0, 50000, 0]);
    expect(r.total.channelAmounts).toEqual([712000, 430000, 10000]);
  });

  it('3: 합이 같으면 이름 순', () => {
    const r = buildMonth(
      base({
        month: '2026-12',
        sales: [
          { date: '2026-12-01', channelName: '나채널', amount: 100 },
          { date: '2026-12-01', channelName: '가채널', amount: 100 },
          { date: '2026-12-02', channelName: '다채널', amount: 500 },
        ],
      }),
      TODAY,
    );
    expect(r.channels).toEqual(['다채널', '가채널', '나채널']);
  });

  it('3: 같은 채널 이름 여러 줄은 합쳐서 한 열', () => {
    const r = buildMonth(
      base({
        month: '2026-12',
        sales: [
          { date: '2026-12-01', channelName: '배민', amount: 100 },
          { date: '2026-12-01', channelName: '배민', amount: 200 },
        ],
      }),
      TODAY,
    );
    expect(r.channels).toEqual(['배민']);
    expect(r.days[0].channelAmounts).toEqual([300]);
  });

  it('4: days 합 = total, 주 합 = total', () => {
    const r = buildMonth(DEC, TODAY);
    const sum = (rows: { salesTotal: number; expenseTotal: number; net: number }[]) => ({
      salesTotal: rows.reduce((s, x) => s + x.salesTotal, 0),
      expenseTotal: rows.reduce((s, x) => s + x.expenseTotal, 0),
      net: rows.reduce((s, x) => s + x.net, 0),
    });
    expect(sum(r.days)).toEqual({ salesTotal: 1152000, expenseTotal: 165000, net: 987000 });
    expect(sum(r.weeks)).toEqual({ salesTotal: 1152000, expenseTotal: 165000, net: 987000 });
    expect(r.total).toEqual({
      channelAmounts: [712000, 430000, 10000],
      salesTotal: 1152000,
      expenseTotal: 165000,
      net: 987000,
    });
  });

  it('4: 주별 값: 1주차 매출 1,092,000·지출 160,000·순수익 932,000, 채널별 합', () => {
    const r = buildMonth(DEC, TODAY);
    expect(r.weeks[0]).toMatchObject({
      channelAmounts: [712000, 380000, 0],
      salesTotal: 1092000,
      expenseTotal: 160000,
      net: 932000,
    });
    expect(r.weeks[2]).toMatchObject({ salesTotal: 10000, expenseTotal: 0, net: 10000 });
  });

  it('4: 지출이 매출보다 큰 날 순수익 음수', () => {
    const r = buildMonth(base({ month: '2026-12', fixedCostByDate: { '2026-12-03': 5000 } }), TODAY);
    expect(r.days[0].net).toBe(-5000);
    expect(r.total.net).toBe(-5000);
  });
});

describe('ratio', () => {
  it('5: 1,765,000 / 9,424,000 → 18.7 (소수 첫째 자리 반올림)', () => {
    expect(ratio(1765000, 9424000)).toBe(18.7);
  });

  it('5: 매출 0 → null', () => {
    expect(ratio(100, 0)).toBeNull();
    expect(ratio(0, 0)).toBeNull();
  });

  it('5: 0 / 양수 → 0, 같은 값 → 100, 음수 부분 → 음수 비율', () => {
    expect(ratio(0, 1000)).toBe(0);
    expect(ratio(1000, 1000)).toBe(100);
    expect(ratio(-500, 1000)).toBe(-50);
    expect(ratio(1, 3)).toBe(33.3);
  });
});
