import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import { useHistoryState } from '../../lib/useViewHistory'
import type { Epic, EpicRow } from '../../../../shared/quests/epicTracker'
import { questDoneBox } from '../../../../shared/quests/questNodeLog'
import { ticksFull } from '../../../../shared/quests/questProgressStore'
import type { QuestProgressState } from '../../../../shared/quests/types'
import './epics.css'

export interface BoardProps {
  epics: Epic[]
  mine: readonly string[]
  progress: QuestProgressState
  loading: boolean
  served: boolean
  setTick: (keys: readonly string[], value: boolean | null) => void
  pin: (page: string) => void
  guide: (page: string) => void
  mob: (name: string) => void
  zone: (name: string) => void
  item: (name: string) => void
  held: (name: string, have: number) => string
  tools: (e: Epic) => ReactNode
}

type Selection = 'All' | 'My classes' | 'Starred' | 'In progress' | 'Ready'
type Mode = 'Steps' | 'Targets' | 'Ready'

function Progress({ epic: e }: { epic: Epic }): JSX.Element {
  return <span className="ep-progress">
    <span>{e.finished ? 'Complete' : e.done + ' / ' + e.total + ' steps'}</span>
    <progress aria-label={e.name + ' progress'} max={e.total || 1} value={e.done} />
  </span>
}

function Star({ e, p }: { e: Epic; p: BoardProps }): JSX.Element {
  const on = p.progress.pins.includes(e.page)
  return <button className="ep-star" type="button" disabled={p.loading} aria-label={'Star ' + e.name}
    aria-pressed={on} title={on ? 'Remove from favorites' : 'Add to favorites'} onClick={() => p.pin(e.page)}>{on ? '★' : '☆'}</button>
}

function Place({ row: r, p }: { row: EpicRow; p: BoardProps }): JSX.Element {
  const npc = r.node.npc ?? r.node.from
  return <div className="ep-line ep-place">
    {npc && <button onClick={() => p.mob(npc)}>{npc}</button>}
    {r.zone && <button onClick={() => p.zone(r.zone)}>{r.zone}</button>}
    {r.loc && <span>/loc {r.loc}</span>}
    {r.node.quest && <button onClick={() => p.guide(r.node.quest!)}>Open prerequisite ↗</button>}
  </div>
}

function Supplies({ row: r, p }: { row: EpicRow; p: BoardProps }): JSX.Element | null {
  if (!r.supplies.length || r.done && r.node.why !== 'held') return null
  return <div className="ep-line ep-items">
    {r.supplies.map((s,i) => <button key={s.name + i} onClick={() => p.item(s.name)}
      title={p.held(s.name, s.have)} className={s.have >= s.need ? 'enough' : r.done ? 'spent' : ''}>
      {s.label} <b>{s.have} / {s.need}</b>
    </button>)}
  </div>
}

function Action({ row: r, p, expanded = false }: { row: EpicRow; p: BoardProps; expanded?: boolean }): JSX.Element {
  return <div className="ep-action">
    <strong>{r.action}</strong>
    <Place row={r} p={p} />
    <Supplies row={r} p={p} />
    {r.node.fetch && !r.done && <div className="ep-warning">Retrieve stored items before the exchange.</div>}
    {r.warn && <div className="ep-warning">{r.warn}</div>}
    {r.commands.length > 0 && <div className="ep-commands">{r.commands.map((c,i) => <code key={i}>/say {c}</code>)}</div>}
    {r.note && (expanded ? <div className="ep-note">{r.note}</div> : <details><summary>Instructions</summary><div className="ep-note">{r.note}</div></details>)}
    {r.drops.length > 0 && <details open={expanded && r.drops.length < 5}>
      <summary>Sources ({r.drops.length})</summary>
      {r.drops.map((d,i) => <div key={i} className="ep-line ep-place">
        <button onClick={() => p.mob(d.mob)}>{d.mob}</button>
        {d.zone && <button onClick={() => p.zone(d.zone)}>{d.zone}</button>}
        {d.uncertain && <span>Single source report</span>}
      </div>)}
    </details>}
  </div>
}

function Step({ row: r, p, next, finished }: { row: EpicRow; p: BoardProps; next: boolean; finished?: boolean }): JSX.Element {
  const box = questDoneBox(r.node, p.progress.ticks, { loading: p.loading, full: ticksFull(p.progress) })
  const inferred = finished && r.node.why === 'parent'
  const status = r.done ? r.node.why === 'held' ? 'Held' : r.node.why === 'parent' ? 'Inferred' : 'Done'
    : r.node.fetch ? 'Retrieve' : r.node.state === 'ready' && p.epics.some(e => e.ready.includes(r)) ? 'Ready' : next ? 'Next' : 'Open'
  return <div className="ep-step" data-done={r.done} data-next={next} data-testid="epic-step">
    {box ? <input type="checkbox" aria-label={'Done · ' + r.action} checked={inferred || box.checked} disabled={inferred || box.disabled}
      title={inferred ? 'Undo the final reward to edit earlier steps' : undefined}
      onChange={() => p.setTick(box.keys, box.next)} /> : <span />}
    <Action row={r} p={p} />
    <div className="ep-status">{status}{r.optional && <div>Optional</div>}
      {box && box.keys.some(k => p.progress.ticks[k] !== undefined) &&
        <button className="ep-link" title="Clear the manual override and use the log again" disabled={p.loading}
          onClick={() => p.setTick(box.keys, null)}>Use auto</button>}
    </div>
  </div>
}

function Targets({ list, p, select }: { list: Epic[]; p: BoardProps; select?: (e: Epic) => void }): JSX.Element {
  const [query, setQuery] = useHistoryState('epics', 'targetSearch', '')
  const [optional, setOptional] = useHistoryState('epics', 'optional', false)
  const targets = list.flatMap(e => e.finished ? [] : e.sections.flatMap(s => s.rows.flatMap(r => {
    if (r.done || r.optional && !optional) return []
    return r.drops.flatMap(d => {
      const supply = r.supplies.find(x => x.name === d.item)
      if (supply && supply.have >= supply.need) return []
      const item = supply?.label ?? d.item
      if (![d.zone, d.mob, item, e.name, s.title].join(' ').toLowerCase().includes(query.trim().toLowerCase())) return []
      return [{ e, d, item, supply, optional: r.optional }]
    })
  }))).sort((a,b) => a.d.zone.localeCompare(b.d.zone) || a.d.mob.localeCompare(b.d.mob))
  return <div className="ep-targets">
    <div className="ep-line ep-controls">
      <input type="search" placeholder="Find a zone, mob or drop" aria-label="Search targets" value={query} onChange={e => setQuery(e.target.value)} />
      <label><input type="checkbox" checked={optional} onChange={e => setOptional(e.target.checked)} /> Include optional</label>
    </div>
    <p>Missing drops and encounters by zone. Multiple mobs may drop the same item. Check Steps for combines, vendors and ground spawns.</p>
    {targets.length === 0 ? <p>No matching targets.</p> : <div className="ep-table"><table>
      <thead><tr><th>Zone</th><th>Mob</th><th>Drop</th><th>Have / need</th>{select && <th>Epic</th>}</tr></thead>
      <tbody>{targets.map(({e,d,item,supply,optional},i) => <tr key={i}>
        <td>{d.zone ? <button onClick={() => p.zone(d.zone)}>{d.zone}</button> : 'Unlisted'}</td>
        <td><button onClick={() => p.mob(d.mob)}>{d.mob}</button>{d.uncertain && <small>Single source report</small>}</td>
        <td>{supply ? <button onClick={() => p.item(supply.name)}>{item}</button> : item}{optional && <small>Optional</small>}</td>
        <td>{supply ? supply.have + ' / ' + supply.need : '—'}</td>
        {select && <td><button onClick={() => select(e)}>{e.name}</button></td>}
      </tr>)}</tbody>
    </table></div>}
  </div>
}

function Stages({ e, p }: { e: Epic; p: BoardProps }): JSX.Element {
  const [hide, setHide] = useHistoryState('epics', 'hide', false)
  const [open, setOpen] = useHistoryState<Record<string, boolean>>('epics', 'sections', {})
  const current = e.sections.findIndex(s => e.next && s.rows.includes(e.next))
  const [last, setLast] = useState('')
  const before = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (p.loading || !p.served) return
    const complete = new Set(e.sections.filter(s => s.total > 0 && s.total === s.done).map(s => s.rows[0].node.key))
    const newly = e.sections.find(s => complete.has(s.rows[0].node.key) && !before.current.has(s.rows[0].node.key))
    if (before.current.has('loaded') && newly) {
      setLast(newly.title + ' complete.')
      setOpen(prev => ({ ...prev, [current]: true }))
    } else if (complete.size < before.current.size - 1) setLast('')
    complete.add('loaded')
    before.current = complete
  }, [e, p.loading, p.served, current])
  useEffect(() => {
    if (!last) return
    const id = setTimeout(() => setLast(''), 8500)
    return () => clearTimeout(id)
  }, [last])
  return <>
    {last && <div className="ep-notice" data-testid="epic-transition">
      <button type="button" aria-label="Dismiss" onClick={() => setLast('')}>×</button>
      <b>{last}</b>
      <div>{e.finished ? 'Epic complete · ' + e.reward : 'Next · ' + (e.next?.action ?? '')}</div>
      {e.next?.zone && <div>{e.next.zone} {e.next.loc}</div>}
    </div>}
    <div className="ep-guide" role="status" aria-live="polite" data-testid="epic-next">
      {e.finished ? <strong>Epic complete · {e.reward}</strong> : e.next && <>
        <div className="ep-kicker">{last} Next · {e.next.part}</div>
        <Action row={e.next} p={p} expanded />
      </>}
    </div>
    {e.note && <p>{e.note}</p>}
    <div className="ep-line ep-controls">
      <label><input type="checkbox" checked={hide} onChange={ev => setHide(ev.target.checked)} /> Hide completed steps</label>
      <button onClick={() => setOpen(Object.fromEntries(e.sections.map((_,i) => [i, true])))}>Expand all</button>
      <button onClick={() => setOpen({})}>Show current section</button>
    </div>
    {e.sections.map((s,i) => {
      const rows = s.rows.filter(r => !hide || !r.done)
      if (!rows.length) return null
      const shown = open[i] ?? i === current
      return <section key={i} className="ep-section" data-active={i === current}>
        <button className="ep-heading" aria-expanded={shown} onClick={() => setOpen({ ...open, [i]: !shown })}>
          <span>{shown ? '▾' : '▸'} {i+1}</span><strong>{s.title}</strong>
          <span>{s.total === 0 ? 'Optional' : s.done === s.total ? '✓ Complete' : s.done + ' / ' + s.total}</span>
        </button>
        {shown && rows.map(r => <Step key={r.node.key} row={r} p={p} finished={e.finished} next={r === e.next} />)}
      </section>
    })}
  </>
}

function Detail({ e, p, back }: { e: Epic; p: BoardProps; back: () => void }): JSX.Element {
  const [mode, setMode] = useHistoryState<Mode>('epics', 'mode', 'Steps')
  return <>
    <button className="ep-link" onClick={back}>‹ All epics</button>
    <div className="ep-line ep-title"><Star e={e} p={p} /><div><h2>{e.name}</h2><div className="ep-reward">{e.reward}</div></div><Progress epic={e} /></div>
    <div className="ep-line ep-controls">
      {(['Steps', 'Targets', 'Ready'] as const).map(m => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}{m === 'Ready' ? ' (' + e.ready.length + ')' : ''}</button>)}
      <button onClick={() => p.guide(e.page)}>Full quest guide ↗</button>{p.tools(e)}
    </div>
    {mode === 'Steps' ? <Stages e={e} p={p} /> : mode === 'Targets' ? <Targets list={[e]} p={p} />
      : e.ready.length ? e.ready.map(r => <Step key={r.node.key} p={p} row={r} next={r === e.next} />) : <p>No ready actions. Check Steps for your next objective.</p>}
  </>
}

export function EpicBoard(p: BoardProps): JSX.Element {
  const [filter, setFilter] = useHistoryState<Selection>('epics', 'filter', 'All')
  const [search, setSearch] = useHistoryState('epics', 'query', '')
  const [targets, setTargets] = useHistoryState('epics', 'targets', false)
  const [active, setActive] = useHistoryState('epics', 'class', '')
  const selected = p.epics.find(e => e.code === active)
  const starred = (e: Epic) => p.progress.pins.includes(e.page)
  const list = p.epics.filter(e => {
    if (![e.reward,e.name,e.code].join(' ').toLowerCase().includes(search.trim().toLowerCase())) return false
    if (filter === 'Starred') return starred(e)
    if (filter === 'My classes') return p.mine.includes(e.code)
    if (filter === 'Ready') return e.ready.length > 0
    if (filter === 'In progress') return e.done > 0 && !e.finished
    return true
  }).sort((a,b) => Number(starred(b)) - Number(starred(a)) || Number(p.mine.includes(b.code)) - Number(p.mine.includes(a.code)))
  const top = useRef<HTMLDivElement>(null)
  const select = (e?: Epic) => {
    setActive(e?.code ?? '')
    top.current?.scrollIntoView({ block: 'start' })
  }
  return <div className="ep-board" ref={top} data-testid="epic-board">
    {ticksFull(p.progress) && <p className="ep-warning">The quest checklist is full. Clear older manual checks to save more.</p>}
    {selected ? <Detail key={selected.code} e={selected} p={p} back={() => select()} /> : <>
      <div className="ep-line ep-title"><h2>Epic 1.0</h2><span>{p.epics.filter(e => e.finished).length} of {p.epics.length} complete</span></div>
      <div className="ep-line ep-controls">
        <input type="search" aria-label="Search epics" placeholder="Class or reward" value={search} onChange={e => setSearch(e.target.value)} />
        {(['All','My classes','Starred','In progress','Ready'] as const).map(f => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
        <button aria-pressed={targets} onClick={() => setTargets(!targets)}>{targets ? 'Show epics' : 'Targets by zone'}</button>
      </div>
      {!list.length ? <p>No epics match. Try All or clear your search.</p> : targets ? <Targets p={p} list={list} select={select} /> :
        list.map(e => <div className="ep-index" key={e.code} data-testid={'epic-' + e.code}>
          <Star p={p} e={e} />
          <button className="ep-entry" onClick={() => select(e)}>
            <span><strong>{e.name}</strong><span className="ep-reward">{e.reward}</span></span>
            <Progress epic={e} />
            <span className="ep-preview">{e.finished ? 'Epic complete' : e.next?.action}<small>{e.next?.zone}</small></span>
            <span>›</span>
          </button>
        </div>)}
    </>}
  </div>
}
