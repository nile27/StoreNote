// 서버가 준 분·원을 표시 문구로만 바꿈 (계산 아님)
// 분 → "5시간", "2.5시간"
export const formatHours = (minutes: number) => `${Number((minutes / 60).toFixed(1))}시간`

// 금액 → "52,500원"
export const formatWon = (won: number) => `${won.toLocaleString('ko-KR')}원`
