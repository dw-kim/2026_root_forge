import { EQUIPMENT, LINES, PRODUCT_NAME } from '../data/equipment'
import { metricsOf } from '../data/metrics'
import { efficiency, statusOf, valueAt } from '../sim/telemetry'
import { useApp } from '../store'

const MAX_ALERTS = 3
const average = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length

/** 선택한 공정이 없을 때 보여 주는 공장 전체 현황 */
export function Overview({ t }: { t: number }) {
  const select = useApp((s) => s.select)
  const oee = (es: typeof EQUIPMENT) => average(es.map((e) => efficiency(e.id, t).oee))
  const alerts = EQUIPMENT.flatMap((e) => metricsOf(e)
    .filter((m) => statusOf(m, valueAt(e.id, m, t)) === 'warning').map((m) => ({ e, m })))

  return (
    <>
      <section className="card oee">
        <h3>공장 종합 효율 <small>OEE, 설비 {EQUIPMENT.length}대 평균</small></h3>
        <p className="hero">{oee(EQUIPMENT).toFixed(1)}<small>%</small></p>
        <ul className="bars">
          {LINES.map((l) => {
            const v = oee(EQUIPMENT.filter((e) => e.section === l))
            return <li key={l}><span>{PRODUCT_NAME[l]}</span><div><i style={{ width: `${v}%` }} /></div><b>{v.toFixed(1)}%</b></li>
          })}
        </ul>
      </section>
      <section className="card">
        <h3>관리 범위 이탈 <small>{alerts.length}건</small></h3>
        {alerts.length === 0 && <p className="empty">모든 공정이 관리 범위 안에 있습니다.</p>}
        <ul className="alerts">
          {alerts.slice(0, MAX_ALERTS).map(({ e, m }) => (
            <li key={e.id + m.name}>
              <button onClick={() => select(e.id)}>
                <span className="status" data-status="warning"><i aria-hidden>!</i></span>
                <span>{e.name}<small>{e.section in PRODUCT_NAME ? `${PRODUCT_NAME[e.section as keyof typeof PRODUCT_NAME]} 라인` : '공용'}</small></span>
                <span>{m.name}</span>
              </button>
            </li>
          ))}
        </ul>
        {alerts.length > MAX_ALERTS && <p className="empty">외 {alerts.length - MAX_ALERTS}건</p>}
      </section>
    </>
  )
}
