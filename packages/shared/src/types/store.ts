// 매장 요청·응답 타입 (REQ-STO-01)
export type StoreInput = { name: string; category?: string | null };

export type StoreDetail = { id: string; name: string; category: string | null };

export type StoreSummary = StoreDetail & {
  todayStaffCount: number;
  purchaseNeededCount: number;
};
