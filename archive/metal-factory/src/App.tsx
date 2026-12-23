import { useEffect } from 'react'
import { FactoryScene } from './scene/FactoryScene'
import { useApp } from './store'
import { InfoPanel } from './ui/InfoPanel'
import { ProcessNav } from './ui/ProcessNav'
import { SimBar } from './ui/SimBar'

export default function App() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useApp.getState().goHome()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app">
      <ProcessNav />
      <main className="stage">
        <FactoryScene />
        <InfoPanel />
        <SimBar />
      </main>
    </div>
  )
}
