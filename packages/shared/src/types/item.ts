// 재고 품목 요청·응답 타입 (REQ-INV-01-01~04, REQ-INV-02-01)
export type ItemInput = { name: string; unit: string; baseQty: number; currentQty: number };

export type ItemUpdateInput = ItemInput & { version: number };

// 상태(needsPurchase, needQty)와 이번 달 사용량은 서버 계산 값
export type ItemRow = {
  id: string;
  name: string;
  unit: string;
  baseQty: number;
  currentQty: number;
  version: number;
  needsPurchase: boolean;
  needQty: number;
  monthUsage: number;
};
