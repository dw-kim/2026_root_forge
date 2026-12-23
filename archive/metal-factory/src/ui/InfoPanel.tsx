import { equipmentById } from '../data/equipment'
import { useApp } from '../store'

export function InfoPanel() {
  const { selectedId, goHome } = useApp()
  const busy = useApp((s) => s.snapshot.busy).split(',')
  const e = selectedId ? equipmentById(selectedId) : undefined
  if (!e) return null

  return (
    <aside className="info" aria-live="polite">
      <button className="close" onClick={goHome} aria-label="닫고 전체 보기로 돌아가기">✕</button>
      <p className="process">{e.process} 공정</p>
      <h2>{e.name}</h2>
      <p>{e.summary}</p>
      <ul>{e.points.map((t) => <li key={t}>{t}</li>)}</ul>
      {e.dwell > 0 && (
        <dl>
          <div><dt>상태</dt><dd>{busy.includes(e.id) ? '제품 처리 중' : '제품 대기'}</dd></div>
          <div><dt>처리 시간</dt><dd>{e.dwell}초</dd></div>
        </dl>
      )}
    </aside>
  )
}
