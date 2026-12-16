// toCsv 단위 테스트 (명세 06-3 성공 기준 6). 입력은 buildMonth 결과(months 응답 모양)
import { toCsv } from './csv.js';

type Month = Parameters<typeof toCsv>[0];

const week = (index: number, from: string, to: string, hasData: boolean, v: number[] = [0, 0, 0, 0, 0]): Month['weeks'][number] => ({
  index,
  from,
  to,
  channelAmounts: [v[0], v[1]],
  salesTotal: v[2],
  expenseTotal: v[3],
  net: v[4],
  hasData,
  inProgress: false,
});

const MONTH: Month = {
  month: '2026-12',
  channels: ['매장', '배민'],
  days: [
    { date: '2026-12-01', channelAmounts: [612000, 380000], salesTotal: 992000, expenseTotal: 120000, net: 872000 },
    { date: '2026-12-02', channelAmounts: [100000, 0], salesTotal: 100000, expenseTotal: 40000, net: 60000 },
    { date: '2026-12-10', channelAmounts: [0, 50000], salesTotal: 50000, expenseTotal: 5000, net: 45000 },
  ],
  weeks: [
    week(1, '2026-12-01', '2026-12-06', true, [712000, 380000, 1092000, 160000, 932000]),
    week(2, '2026-12-07', '2026-12-13', true, [0, 50000, 50000, 5000, 45000]),
    week(3, '2026-12-14', '2026-12-20', false),
    week(4, '2026-12-21', '2026-12-27', false),
    week(5, '2026-12-28', '2026-12-31', false),
  ],
  total: { channelAmounts: [712000, 430000], salesTotal: 1142000, expenseTotal: 165000, net: 977000 },
};

const BOM = '﻿';
const lines = (csv: string) => csv.replace(BOM, '').split(/\r?\n/).filter((l) => l !== '');

describe('toCsv', () => {
  it('6: 본문 맨 앞 UTF-8 BOM', () => {
    expect(toCsv(MONTH).startsWith(BOM)).toBe(true);
  });

  it('6: 머리 줄 "날짜,{채널…},매출 합,지출,순수익"', () => {
    expect(lines(toCsv(MONTH))[0]).toBe('날짜,매장,배민,매출 합,지출,순수익');
  });

  it('6: 날짜 줄·주 소계 줄·합계 줄 (쉼표 없는 정수, 값 없는 주는 소계 없음)', () => {
    expect(lines(toCsv(MONTH))).toEqual([
      '날짜,매장,배민,매출 합,지출,순수익',
      '2026-12-01,612000,380000,992000,120000,872000',
      '2026-12-02,100000,0,100000,40000,60000',
      '1주차 소계,712000,380000,1092000,160000,932000',
      '2026-12-10,0,50000,50000,5000,45000',
      '2주차 소계,0,50000,50000,5000,45000',
      '합계,712000,430000,1142000,165000,977000',
    ]);
  });

  it('6: 줄 수 = 머리 1 + 날짜 줄 + 소계 줄 + 합계 1', () => {
    expect(lines(toCsv(MONTH))).toHaveLength(1 + 3 + 2 + 1);
  });

  it('6: 쉼표·따옴표가 든 채널 이름은 따옴표로 감쌈 (따옴표는 두 번)', () => {
    const csv = toCsv({ ...MONTH, channels: ['배민, 본점', 'a"b'] });
    expect(lines(csv)[0]).toBe('날짜,"배민, 본점","a""b",매출 합,지출,순수익');
  });

  it('6: 채널 이름이 = + - @ 탭 CR 로 시작하면 앞에 \' 를 붙임 (수식 인젝션 방지)', () => {
    for (const name of ['=SUM(A1)', '+1', '-1', '@cmd', '\tx', '\rx']) {
      const header = toCsv({ ...MONTH, channels: [name, '배민'] }).replace(BOM, '').split('\n')[0];
      expect(header.startsWith(`날짜,'${name}`) || header.startsWith(`날짜,"'${name}`)).toBe(true);
    }
    expect(lines(toCsv({ ...MONTH, channels: ['=SUM(A1)', '배민'] }))[0]).toBe("날짜,'=SUM(A1),배민,매출 합,지출,순수익");
  });

  it('6: 위험 문자로 시작하고 쉼표·따옴표도 있으면 \' 와 따옴표 감싸기 함께', () => {
    expect(lines(toCsv({ ...MONTH, channels: ['=A,"B"', '배민'] }))[0]).toBe(`날짜,"'=A,""B""",배민,매출 합,지출,순수익`);
  });

  it('6: 위험 문자로 시작하지 않는 이름·날짜·소계·합계 라벨·음수 숫자는 그대로', () => {
    const out = lines(
      toCsv({
        ...MONTH,
        days: [{ date: '2026-12-03', channelAmounts: [0, 0], salesTotal: 0, expenseTotal: 5000, net: -5000 }],
        weeks: [week(1, '2026-12-01', '2026-12-06', true, [0, 0, 0, 5000, -5000])],
        total: { channelAmounts: [0, 0], salesTotal: 0, expenseTotal: 5000, net: -5000 },
      }),
    );
    expect(out).toEqual([
      '날짜,매장,배민,매출 합,지출,순수익',
      '2026-12-03,0,0,0,5000,-5000',
      '1주차 소계,0,0,0,5000,-5000',
      '합계,0,0,0,5000,-5000',
    ]);
  });

  it('6: 음수 순수익은 −가 아닌 ASCII "-" 정수', () => {
    const csv = toCsv({
      ...MONTH,
      days: [{ date: '2026-12-03', channelAmounts: [0, 0], salesTotal: 0, expenseTotal: 5000, net: -5000 }],
      weeks: [week(1, '2026-12-01', '2026-12-06', true, [0, 0, 0, 5000, -5000])],
      total: { channelAmounts: [0, 0], salesTotal: 0, expenseTotal: 5000, net: -5000 },
    });
    expect(lines(csv)).toContain('2026-12-03,0,0,0,5000,-5000');
  });

  it('6: 값 없는 달 → 머리 줄과 합계 0 줄만', () => {
    const csv = toCsv({
      month: '2027-01',
      channels: [],
      days: [],
      weeks: [week(1, '2027-01-01', '2027-01-03', false)],
      total: { channelAmounts: [], salesTotal: 0, expenseTotal: 0, net: 0 },
    });
    expect(lines(csv)).toEqual(['날짜,매출 합,지출,순수익', '합계,0,0,0']);
  });
});
