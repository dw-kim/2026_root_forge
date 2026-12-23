import { EQUIPMENT, SECTIONS } from '../data/equipment'
import { useApp } from '../store'

export function ProcessNav() {
  const { selectedId, product, select, goHome } = useApp()
  const busy = useApp((s) => s.snapshot.busy).split(',')

  return (
    <nav className="nav" aria-label="공정 목록">
      <header className="brand">
        <h1>RootForge</h1>
        <p>자동차 사출 부품 공장</p>
      </header>
      <button className="home" aria-pressed={!selectedId && !product} onClick={goHome}>공장 전체 보기</button>
      {SECTIONS.map((sec) => (
        <section key={sec.id} className="nav-section">
          <h2>{sec.title} <small>{sec.product}</small></h2>
          <ol>
            {EQUIPMENT.filter((e) => e.section === sec.id).map((e) => (
              <li key={e.id}>
                <button aria-pressed={selectedId === e.id} onClick={() => select(e.id)}>
                  <span>{e.name}</span>
                  {busy.includes(e.id) && <span className="busy">처리 중</span>}
                </button>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </nav>
  )
}
