import { type ReactNode, useEffect, useState } from 'react'
import { MOLDING_PHASES, moldingPhase } from '../data/equipment'
import { CYCLE_SECONDS, DEFECTS, type Metric, metricsOf } from '../data/metrics'
import type { Equipment } from '../data/types'
import { cyclePressure, efficiency, hash, statusOf, valueAt } from '../sim/telemetry'
import { flow } from '../store'
import { LineChart } from './LineChart'

const WINDOW = 60
const format = (m: Metric, v: number) => v.toLocaleString('ko-KR', { minimumFractionDigits: m.digits, maximumFractionDigits: m.digits })
const ago = (x: number) => (x > -0.5 ? '지금' : `${Math.round(-x)}초 전`)
const limitsOf = (m: Metric) => [{ y: m.target + m.tol, name: '상한' }, { y: Math.max(m.target < 0 ? -Infinity : 0, m.target - m.tol), name: '하한' }]

export function StatusMark({ metric, value }: { metric: Metric; value: number }) {
  const ok = statusOf(metric, value) === 'good'
  return <span className="status" data-status={ok ? 'good' : 'warning'}><i aria-hidden>{ok ? '✓' : '!'}</i>{ok ? '정상' : '범위 이탈'}</span>
}

function Trend({ equipment, metric, t }: { equipment: Equipment; metric: Metric; t: number }) {
  const points = Array.from({ length: WINDOW + 1 }, (_, i) => ({ x: i - WINDOW, y: valueAt(equipment.id, metric, t + i - WINDOW) }))
  const ys = points.map((p) => p.y)
  const lo = Math.min(metric.target - metric.tol * 1.5, ...ys)
  const hi = Math.max(metric.target + metric.tol * 1.6, ...ys)
  return (
    <section className="card">
      <h3>{metric.name} 추이 <small>{metric.unit}, 최근 1분</small></h3>
      <LineChart
        label={`${metric.name} 최근 1분 추이`} points={points} unit={metric.unit} limits={limitsOf(metric)}
        xDomain={[-WINDOW, 0]} yDomain={[metric.target < 0 ? lo : Math.max(0, lo), hi]} xTicks={[-60, -40, -20, 0]}
        formatX={ago} formatY={(v) => format(metric, v)}
      />
    </section>
  )
}

/** 사출기: 한 사이클 동안의 압력 곡선. 지금 진행된 지점까지 진하게 그린다. */
export function CycleCurve({ equipment }: { equipment: Equipment }) {
  const [injection, holding] = metricsOf(equipment)
  const seconds = CYCLE_SECONDS[equipment.id]
  const progress = flow.active.get(equipment.id)
  const all = Array.from({ length: 101 }, (_, i) => ({ x: (i / 100) * seconds, y: cyclePressure(i / 100, injection.target, holding.target) }))
  const phase = progress === undefined ? -1 : moldingPhase(progress)
  const done = progress === undefined ? all.slice(0, 1) : all.filter((p) => p.x <= progress * seconds + 1e-6)
  return (
    <section className="card">
      <h3>사이클 압력 곡선 <small>bar, {CYCLE_SECONDS[equipment.id]}초 주기</small></h3>
      <LineChart
        label="사출 한 사이클의 압력 곡선" points={done} ghost={all} unit="bar"
        xDomain={[0, seconds]} yDomain={[0, injection.target * 1.15]} xTicks={[0, seconds / 2, seconds]}
        formatX={(x) => `${Math.round(x)}초`} formatY={(v) => Math.round(v).toLocaleString('ko-KR')}
      />
      <ol className="phases" aria-label="사출 성형 6단계">
        {MOLDING_PHASES.map((p, i) => <li key={p.name} aria-current={i === phase ? 'step' : undefined}>{p.name}</li>)}
      </ol>
      <p className="phase-detail">{MOLDING_PHASES[phase]?.detail ?? '다음 사이클을 기다리는 중입니다.'}</p>
    </section>
  )
}

const defectCounts = () => DEFECTS.map((name, i) => ({ name, count: Math.round(3 + hash(name, i) * 14 + flow.time / 240) }))
const inspectedCount = () => 48200 + Object.values(flow.shipped).reduce((a, b) => a + b)

/** 비전 검사: 불량 유형별 건수 */
export function Defects() {
  const rows = defectCounts().sort((a, b) => b.count - a.count)
  const total = rows.reduce((s, r) => s + r.count, 0)
  return (
    <section className="card">
      <h3>불량 유형 <small>건, 불량률 {Math.round((total / inspectedCount()) * 1e6).toLocaleString('ko-KR')} PPM</small></h3>
      <ul className="bars">
        {rows.map((r) => (
          <li key={r.name} title={`${r.name} ${r.count}건`}>
            <span>{r.name}</span><div><i style={{ width: `${(r.count / rows[0].count) * 100}%` }} /></div><b>{r.count}</b>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Efficiency({ equipment, t }: { equipment: Equipment; t: number }) {
  const e = efficiency(equipment.id, t)
  return (
    <section className="card oee">
      <h3>설비 종합 효율 <small>OEE</small></h3>
      <p className="hero">{e.oee.toFixed(1)}<small>%</small></p>
      <ul className="bars">
        {([['가동률', e.availability], ['성능', e.performance], ['양품률', e.quality]] as const).map(([name, v]) => (
          <li key={name}><span>{name}</span><div><i style={{ width: `${v}%` }} /></div><b>{v.toFixed(1)}%</b></li>
        ))}
      </ul>
    </section>
  )
}

function DataTable({ equipment, metrics, t }: { equipment: Equipment; metrics: Metric[]; t: number }) {
  const row = (name: string, cell: (m: Metric) => ReactNode) => (
    <tr key={name}><th>{name}</th>{metrics.map((m) => <td key={m.name}>{cell(m)}</td>)}</tr>
  )
  return (
    <table className="table">
      <thead><tr><th>항목</th>{metrics.map((m) => <th key={m.name}>{m.name}<small>{m.unit}</small></th>)}</tr></thead>
      <tbody>
        {row('상태', (m) => <StatusMark metric={m} value={valueAt(equipment.id, m, t)} />)}
        {row('상한', (m) => format(m, limitsOf(m)[0].y))}
        {row('하한', (m) => format(m, limitsOf(m)[1].y))}
        {[0, -10, -20, -30, -40, -50, -60].map((x) => row(ago(x), (m) => format(m, valueAt(equipment.id, m, t + x))))}
      </tbody>
    </table>
  )
}

/** 공정의 관리 항목과 추이. 공정이 바뀌면 관리 항목과 차트도 바뀐다. */
export function Dashboard({ equipment, t }: { equipment: Equipment; t: number }) {
  const [picked, setPicked] = useState(0)
  const [asTable, setAsTable] = useState(false)
  useEffect(() => setPicked(0), [equipment.id])

  const metrics = metricsOf(equipment)
  const metric = metrics[picked] ?? metrics[0]

  return (
    <>
      <section className="card">
        <h3>관리 항목 <button aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>표로 보기</button></h3>
        {asTable ? <DataTable equipment={equipment} metrics={metrics} t={t} /> : (
          <div className="tiles" role="group" aria-label="추이를 볼 항목 선택">
            {metrics.map((m, i) => {
              const v = valueAt(equipment.id, m, t)
              return (
                <button key={m.name} aria-pressed={m === metric} onClick={() => setPicked(i)}>
                  <span>{m.name}</span>
                  <b>{format(m, v)}<small>{m.unit}</small></b>
                  <StatusMark metric={m} value={v} />
                </button>
              )
            })}
          </div>
        )}
      </section>
      {!asTable && <Trend equipment={equipment} metric={metric} t={t} />}
    </>
  )
}
