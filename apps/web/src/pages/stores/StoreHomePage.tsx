import { useParams } from 'react-router'
import { useStore } from '../../hooks/useStores'

// 매장 홈 자리 표시. 본문은 7-2 에서 구현
export function StoreHomePage() {
  const { storeId = '' } = useParams()
  const { data: store } = useStore(storeId)
  return (
    <main className="px-16 py-8">
      <h1 className="text-title font-bold text-ink">{store?.name}</h1>
    </main>
  )
}
