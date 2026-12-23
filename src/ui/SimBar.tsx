import { LINES, PRODUCT_NAME } from '../data/equipment'
import { useApp } from '../store'

const clock = (t: number) =>
  `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`

export function SimBar() {
  const { paused, speed, snapshot, togglePaused, setSpeed } = useApp()
  return (
    <footer className="simbar">
      <div className="controls">
        <button className="play" onClick={togglePaused}>{paused ? '재생' : '일시정지'}</button>
        <div role="group" aria-label="재생 속도">
          {[1, 2, 4].map((n) => (
            <button key={n} aria-pressed={speed === n} onClick={() => setSpeed(n)}>{n}배속</button>
          ))}
        </div>
      </div>
      <dl>
        <div><dt>경과 시간</dt><dd>{clock(snapshot.time)}</dd></div>
        <div><dt>라인 위 제품</dt><dd>{snapshot.wip}개</dd></div>
        {LINES.map((l) => <div key={l}><dt>{PRODUCT_NAME[l]} 출하</dt><dd>{snapshot[l]}개</dd></div>)}
      </dl>
      <p>시뮬레이션 데이터</p>
    </footer>
  )
}
