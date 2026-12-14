// 서버가 준 분·원을 표시 문구로만 바꿈 (계산 아님)
// 분 → "5시간", "2.5시간"
export const formatHours = (minutes: number) => `${Number((minutes / 60).toFixed(1))}시간`

// 부호 붙은 시간. 0 → "0시간", 60분 미만 "+30분", 이상 "+1.5시간". 마이너스는 U+2212
export function formatSignedHours(minutes: number) {
  if (minutes === 0) return '0시간'
  const sign = minutes > 0 ? '+' : '−'
  const abs = Math.abs(minutes)
  return abs < 60 ? `${sign}${abs}분` : `${sign}${formatHours(abs)}`
}

// 부호 붙은 금액 "+15,750원", "−42,000원"
export function formatSignedWon(won: number) {
  if (won === 0) return '0원'
  return `${won > 0 ? '+' : '−'}${Math.abs(won).toLocaleString('ko-KR')}원`
}

// 금액 → "52,500원"
export const formatWon = (won: number) => `${won.toLocaleString('ko-KR')}원`
