// 직원 요청·응답 타입 (REQ-SCH-01-01~03)
export type StaffItem = { id: string; name: string; hourlyWage: number; version: number };

export type StaffInput = { name: string; hourlyWage: number };

export type StaffUpdateInput = StaffInput & { version: number };
