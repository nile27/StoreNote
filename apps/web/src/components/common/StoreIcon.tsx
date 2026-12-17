interface StoreIconProps {
  size?: number
}

// 매장 아이콘 (SVG 직접 그림)
export function StoreIcon({ size = 20 }: StoreIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" className="text-primary">
      <path d="M4 3h16l1 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
      <path d="M5 12v9h14v-9" />
    </svg>
  )
}
