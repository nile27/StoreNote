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

// 월별 손익 (REQ-SAL-02-01~05). 금액·비율·소계는 모두 서버 계산 값
export type MonthDay = {
  date: string;
  channelAmounts: number[];
  salesTotal: number;
  expenseTotal: number;
  net: number;
};

export type MonthWeek = {
  index: number;
  from: string;
  to: string;
  channelAmounts: number[];
  salesTotal: number;
  expenseTotal: number;
  net: number;
  hasData: boolean;
  inProgress: boolean;
};

export type FinanceMonth = {
  month: string;
  channels: string[];
  days: MonthDay[];
  weeks: MonthWeek[];
  total: { channelAmounts: number[]; salesTotal: number; expenseTotal: number; net: number };
};

export type MonthParts = { fixedCost: number; labor: number; other: number; net: number };
export type MonthPartRatios = {
  fixedCost: number | null;
  labor: number | null;
  other: number | null;
  net: number | null;
};

export type MonthOverview = {
  salesTotal: number;
  expenseTotal: number;
  net: number;
  channels: { name: string; amount: number; ratio: number | null }[];
  parts: MonthParts;
  partRatios: MonthPartRatios;
  fixedCostNames: string[];
};

export type FinanceOverview = { thisMonth: MonthOverview; lastMonth: MonthOverview; lastMonthLabel: string };

export type MonthExpenseItem = { id: string; date: string; name: string; amount: number };

export type MonthExpenses = {
  items: MonthExpenseItem[];
  otherTotal: number;
  fixedCostTotal: number;
  laborTotal: number;
  expenseTotal: number;
};
