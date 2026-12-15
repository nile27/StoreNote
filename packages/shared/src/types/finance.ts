// 일별 입력 요청·응답 타입 (REQ-SAL-01-01~05). 합계·순수익은 서버 계산 값
export type SaleInput = { saleDate: string; channelName: string; amount: number };
export type SaleUpdateInput = { channelName: string; amount: number; version: number };

export type ExpenseInput = { expenseDate: string; name: string; amount: number };
export type ExpenseUpdateInput = { name: string; amount: number; version: number };

export type SaleRow = { id: string; channelName: string; amount: number; version: number };
export type ExpenseRow = { id: string; name: string; amount: number; version: number };

export type DaySummary = { salesTotal: number; expenseTotal: number; net: number };

// 지출 구성 (6-3 지출 내역·비율용). summary.expenseTotal = 세 값의 합
export type ExpenseParts = { other: number; fixedCost: number; labor: number };

export type FinanceDay = {
  date: string;
  sales: SaleRow[];
  expenses: ExpenseRow[];
  summary: DaySummary;
  expenseParts: ExpenseParts;
};
