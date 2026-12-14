// 주간 요약 계산 순수 함수 단위 테스트 (명세 03-3 기준 1~3, REQ-SCH-01-06~08)
// 입력: shifts {staffId, weekday(0=일~6=토), startMinute, endMinute}[], staff {id, hourlyWage}[] (순서 유지)
// 출력: cells[7][12] (월~일 × 10~21시 인원), staff[] {staffId, weeklyMinutes, weeklyPay, cells: boolean[7][12]}, totalMinutes, totalPay
import { summarizeWeek } from './weekly-summary.js';

const MON = 1;
const SUN = 0;
const H = (h: number) => h * 60;
// cells 행 인덱스: 월=0 ... 일=6, 열 인덱스: 10시=0 ... 21시=11
const col = (hour: number) => hour - 10;

const one = (staffId: string, weekday: number, start: number, end: number) => ({
  staffId,
  weekday,
  startMinute: start,
  endMinute: end,
});

// 해당 요일 행에서 인원이 있는 시각 목록
const hoursOf = (row: number[]) => row.flatMap((n, i) => (n > 0 ? [i + 10] : []));

describe('summarizeWeek', () => {
  describe('1. 시간 칸 경계', () => {
    const staff = [{ id: 'a', hourlyWage: 10000 }];

    it('월 11~14시 → 월요일 11·12·13시 칸 1명, 나머지 0', () => {
      const r = summarizeWeek([one('a', MON, H(11), H(14))], staff);
      expect(r.cells).toHaveLength(7);
      expect(r.cells.every((row) => row.length === 12)).toBe(true);
      expect(hoursOf(r.cells[0])).toEqual([11, 12, 13]);
      expect(r.cells[0][col(11)]).toBe(1);
      for (let i = 1; i < 7; i++) expect(r.cells[i].every((n) => n === 0)).toBe(true);
    });

    it('일요일은 마지막 행(인덱스 6)', () => {
      const r = summarizeWeek([one('a', SUN, H(10), H(11))], staff);
      expect(hoursOf(r.cells[6])).toEqual([10]);
      expect(r.cells[0].every((n) => n === 0)).toBe(true);
    });

    it('10:30~15시 → 10~14시 칸 포함', () => {
      const r = summarizeWeek([one('a', MON, H(10) + 30, H(15))], staff);
      expect(hoursOf(r.cells[0])).toEqual([10, 11, 12, 13, 14]);
    });

    it('9~11시 → 10시 칸만, 분은 2시간 전부 포함', () => {
      const r = summarizeWeek([one('a', MON, H(9), H(11))], staff);
      expect(hoursOf(r.cells[0])).toEqual([10]);
      expect(r.staff[0].weeklyMinutes).toBe(120);
    });

    it('22~23시 → 표에 없음, 분·주급에는 포함', () => {
      const r = summarizeWeek([one('a', MON, H(22), H(23))], staff);
      expect(r.cells.every((row) => row.every((n) => n === 0))).toBe(true);
      expect(r.staff[0].cells.every((row) => row.every((v) => v === false))).toBe(true);
      expect(r.staff[0].weeklyMinutes).toBe(60);
      expect(r.staff[0].weeklyPay).toBe(10000);
    });

    it('끝 시각 21:30 → 21시 칸 포함, 끝 22:00 → 21시 칸 포함·22시 칸 없음', () => {
      const r = summarizeWeek([one('a', MON, H(20), H(21) + 30)], staff);
      expect(hoursOf(r.cells[0])).toEqual([20, 21]);
    });

    it('직원 cells 는 근무 칸만 true', () => {
      const r = summarizeWeek([one('a', MON, H(11), H(13))], staff);
      expect(r.staff[0].cells[0][col(11)]).toBe(true);
      expect(r.staff[0].cells[0][col(12)]).toBe(true);
      expect(r.staff[0].cells[0][col(13)]).toBe(false);
      expect(r.staff[0].cells[0][col(10)]).toBe(false);
    });
  });

  describe('2. 인원 수는 서로 다른 직원 수', () => {
    it('같은 직원 월 10~12시와 11~13시 겹침 가정 → 11시 칸 1명', () => {
      const r = summarizeWeek(
        [one('a', MON, H(10), H(12)), one('a', MON, H(11), H(13))],
        [{ id: 'a', hourlyWage: 10000 }],
      );
      expect(r.cells[0][col(10)]).toBe(1);
      expect(r.cells[0][col(11)]).toBe(1);
      expect(r.cells[0][col(12)]).toBe(1);
    });

    it('두 직원 같은 칸 → 2명, 겹치지 않는 칸은 1명', () => {
      const r = summarizeWeek(
        [one('a', MON, H(11), H(14)), one('b', MON, H(13), H(15))],
        [
          { id: 'a', hourlyWage: 10000 },
          { id: 'b', hourlyWage: 10000 },
        ],
      );
      expect(r.cells[0][col(11)]).toBe(1);
      expect(r.cells[0][col(12)]).toBe(1);
      expect(r.cells[0][col(13)]).toBe(2);
      expect(r.cells[0][col(14)]).toBe(1);
    });
  });

  describe('3. 시간·주급·합계', () => {
    it('시급 10,500 × 25시간 = 262,500원, 1500분', () => {
      const r = summarizeWeek(
        [one('a', 1, H(10), H(15)), one('a', 2, H(10), H(15)), one('a', 3, H(10), H(15)), one('a', 4, H(10), H(15)), one('a', 5, H(10), H(15))],
        [{ id: 'a', hourlyWage: 10500 }],
      );
      expect(r.staff[0].weeklyMinutes).toBe(1500);
      expect(r.staff[0].weeklyPay).toBe(262500);
    });

    it('시급 10,333 × 30분 = 5,166원 (원 미만 버림)', () => {
      const r = summarizeWeek([one('a', MON, H(10), H(10) + 30)], [{ id: 'a', hourlyWage: 10333 }]);
      expect(r.staff[0].weeklyMinutes).toBe(30);
      expect(r.staff[0].weeklyPay).toBe(5166);
    });

    it('합계 = 직원별 합, 직원 순서 유지, 근무 없는 직원은 0분·0원·전부 false', () => {
      const r = summarizeWeek(
        [one('b', MON, H(10), H(12)), one('a', MON, H(10), H(11))],
        [
          { id: 'a', hourlyWage: 10500 },
          { id: 'b', hourlyWage: 10333 },
          { id: 'c', hourlyWage: 9000 },
        ],
      );
      expect(r.staff.map((s) => s.staffId)).toEqual(['a', 'b', 'c']);
      expect(r.staff[0]).toMatchObject({ weeklyMinutes: 60, weeklyPay: 10500 });
      expect(r.staff[1]).toMatchObject({ weeklyMinutes: 120, weeklyPay: 20666 });
      expect(r.staff[2]).toMatchObject({ weeklyMinutes: 0, weeklyPay: 0 });
      expect(r.staff[2].cells).toHaveLength(7);
      expect(r.staff[2].cells.every((row) => row.length === 12 && row.every((v) => v === false))).toBe(true);
      expect(r.totalMinutes).toBe(180);
      expect(r.totalPay).toBe(10500 + 20666);
    });

    it('직원·근무 없음 → 빈 staff, 합계 0, cells 7×12 전부 0', () => {
      const r = summarizeWeek([], []);
      expect(r.staff).toEqual([]);
      expect(r.totalMinutes).toBe(0);
      expect(r.totalPay).toBe(0);
      expect(r.cells).toHaveLength(7);
      expect(r.cells.every((row) => row.length === 12 && row.every((n) => n === 0))).toBe(true);
    });
  });
});
