import { useEffect, useState } from 'react'
import { getHealth } from './api/health.api'
import { TopNav } from './components/common/TopNav'

// 1단계 뼈대: 상단 메뉴 + API 연결 확인. 라우터는 라이브러리 결정 후 추가
function App() {
  const [status, setStatus] = useState('확인 중')

  useEffect(() => {
    getHealth()
      .then((res) => setStatus(res.ok ? 'API 연결 성공' : 'API 응답 이상'))
      .catch(() => setStatus('API 연결 실패'))
  }, [])

  return (
    <>
      <TopNav />
      <main style={{ padding: 24 }}>{status}</main>
    </>
  )
}

export default App
