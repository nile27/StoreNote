// CMP-01 상단 메뉴. 디자인 캔버스 "00 공통 컴포넌트" TopNav 보드 기준 (뼈대 단계: 메뉴만)
const MENUS = ['홈', '스케줄표', '재고', '손익', '일정']

export function TopNav() {
  return (
    <header style={{ display: 'flex', gap: 24, alignItems: 'center', padding: '12px 24px', borderBottom: '1px solid #e5e5e5' }}>
      <strong>가게노트</strong>
      <nav style={{ display: 'flex', gap: 16 }}>
        {MENUS.map((menu) => (
          <span key={menu}>{menu}</span>
        ))}
      </nav>
    </header>
  )
}
