// 고정비 요청·응답 타입 (REQ-SAL-02-06~09). 발생 금액·인건비는 서버 계산
export type CostCycle = 'MONTHLY' | 'WEEKLY' | 'DAILY';

// dueDay: 매월 1~31, 매주 0(일)~6(토), 매일 null
export type FixedCostInput = { name: string; amount: number; cycle: CostCycle; dueDay: number | null };

export type FixedCostUpdateInput = FixedCostInput & { version: number };

export type FixedCostRow = {
  id: string;
  name: string;
  amount: number;
  cycle: CostCycle;
  dueDay: number | null;
  version: number;
};
