// 마지막 글자에 받침이 있으면 "을", 없거나 한글이 아니면 "를"
export function eulReul(word: string): '을' | '를' {
  const code = word.charCodeAt(word.length - 1)
  const isHangul = code >= 0xac00 && code <= 0xd7a3
  return isHangul && (code - 0xac00) % 28 !== 0 ? '을' : '를'
}
