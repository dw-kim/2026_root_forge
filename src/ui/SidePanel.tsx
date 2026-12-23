import { useEffect, useRef, useState } from 'react'
import { equipmentById, PRODUCT_NAME } from '../data/equipment'
import { STATIONS } from '../data/layout'
import type { Equipment } from '../data/types'
import { flow, type TrackedProduct, useApp } from '../store'
import { CycleCurve, Dashboard, Defects, Efficiency } from './Dashboard'
import { Overview } from './Overview'

/** 추적 중인 제품의 공정 이력 */
function Steps({ product }: { product: TrackedProduct }) {
  const stage = useApp((s) => s.snapshot.stage)
  const working = useApp((s) => s.snapshot.working)
  return (
    <section className="card">
      <h3>제품 공정 이력</h3>
      <ol className="steps">
        {STATIONS[product.line].map((s, i) => (
          <li key={s.id} data-done={i < stage || undefined} aria-current={i === stage ? 'step' : undefined}>
            <span>{equipmentById(s.id)?.name}</span>
            <span>{i < stage ? '완료' : i === stage ? (working ? '처리 중' : '다음') : ''}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function About({ equipment: e }: { equipment: Equipment }) {
  return (
    <section className="card about">
      <p>{e.summary}</p>
      <ul>{e.points.map((t) => <li key={t}>{t}</li>)}</ul>
      {e.specs && <dl>{e.specs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    </section>
  )
}

type Tab = '현황' | '사이클' | '불량' | '효율' | '이력' | '설명'

/** 화면 오른쪽에 항상 떠 있는 작은 현황판. 선택한 공정이나 추적 중인 제품의 공정에 따라 내용이 바뀐다. */
export function SidePanel() {
  const { selectedId, product, goHome } = useApp()
  const stage = useApp((s) => s.snapshot.stage)
  const working = useApp((s) => s.snapshot.working)
  const busy = useApp((s) => s.snapshot.busy).split(',')
  const [, tick] = useState(0)
  const [picked, setPicked] = useState<Tab>('현황')
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(timer)
  }, [])

  // 제품을 추적할 때는 지금 있거나 다음에 갈 공정을 보여 준다.
  const id = product ? (STATIONS[product.line][stage]?.id ?? 'ship') : selectedId
  const equipment = id ? equipmentById(id) : undefined
  // 화면의 숫자가 읽을 수 있는 속도로 바뀌도록 1초 단위로 끊는다.
  const t = Math.floor(flow.time)
  const tabs: Tab[] = ['현황']
  if (equipment?.kind === 'injection') tabs.push('사이클')
  if (equipment?.kind === 'inspection') tabs.push('불량')
  tabs.push('효율')
  if (product) tabs.push('이력')
  tabs.push('설명')
  // 보던 탭이 새 공정에 없으면 현황을 보여 준다.
  const tab = tabs.includes(picked) ? picked : '현황'

  useEffect(() => { panel.current?.scrollTo(0, 0) }, [selectedId, product, tab])

  return (
    <aside className="side" ref={panel} aria-label="공정 현황">
      <header>
        <p>{equipment ? equipment.process : '공장 전체'}</p>
        <h2>{equipment ? equipment.name : '생산 현황'}</h2>
        {equipment && <button className="close" onClick={goHome} aria-label="공장 전체 현황으로 돌아가기">✕</button>}
        {product && <p className="tracking">{PRODUCT_NAME[product.line]} {product.id}번 추적 중, {working ? '처리 중' : '이동 중'}</p>}
        {!product && equipment && equipment.dwell > 0 && <p>{busy.includes(equipment.id) ? '제품 처리 중' : '제품 대기'}</p>}
      </header>
      {equipment ? (
        <>
          <div className="tabs" role="group" aria-label="볼 내용 선택">
            {tabs.map((name) => <button key={name} aria-pressed={name === tab} onClick={() => setPicked(name)}>{name}</button>)}
          </div>
          {tab === '현황' && <Dashboard equipment={equipment} t={t} />}
          {tab === '사이클' && <CycleCurve equipment={equipment} />}
          {tab === '불량' && <Defects />}
          {tab === '효율' && <Efficiency equipment={equipment} t={t} />}
          {tab === '이력' && product && <Steps product={product} />}
          {tab === '설명' && <About equipment={equipment} />}
        </>
      ) : (
        <>
          <Overview t={t} />
          <p className="empty">공정을 클릭하면 그 공정의 데이터로 바뀝니다.</p>
        </>
      )}
    </aside>
  )
}
