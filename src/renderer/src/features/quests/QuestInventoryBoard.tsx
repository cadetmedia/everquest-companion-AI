import { useEffect, useMemo, useState, type JSX, type ReactNode } from 'react'
import { FRESH_MS, rankInventory, tiers, type Holding, type Link, type Marks, type Ranked, type inventoryQuestIndex } from '../../../../shared/quests/questInventory'
import { INVENTORY_EXPORT_COMMAND } from '../../../../shared/outputs/heldExport'
import type { QuestProgressState } from '../../../../shared/quests/types'
import './questInventory.css'

interface Props {
  holdings: Holding[]
  index: ReturnType<typeof inventoryQuestIndex>
  marks: Record<string, Marks>
  progress: Pick<QuestProgressState, 'pins' | 'plan'>
  ready: boolean
  level?: number
  at?: number
  loading: boolean
  action?: ReactNode
  openQuest: (page: string) => void
  openItem: (name: string) => void
  state: Readonly<Record<string, unknown>>
  patch: (patch: Record<string, unknown>) => void
}

function date(at: number): string {
  return new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function Use({ use: u, open }: { use: Link; open: Props['openQuest'] }): JSX.Element {
  const meta = [u.via && 'Via ' + u.via, u.reward && 'Reward', u.level && 'Min level ' + u.level, u.zone,
    u.later ? (u.era ?? '') + ' · later era' : u.uncertain ? 'Details incomplete' : u.era].filter(Boolean)
  return <div className="qi-use">
    {u.page ? <button onClick={() => open(u.page!)}>{u.title}</button> : <span>{u.title}</span>}
    <small>{meta.join(' · ')}</small>
  </div>
}

function InventoryRow({ row, p }: { row: Ranked; p: Props }): JSX.Element {
  const u = row.uses[0]
  return <tr data-priority={row.tier}>
    <td><strong className="qi-badge">{row.tier}</strong><small>{row.reason}</small></td>
    <td><button onClick={() => p.openItem(row.base)}>{row.name}</button>
      <small>{row.count ? row.count + ' in export' : 'Previously seen only'}{row.flagged && ' · Quest tag'}</small></td>
    <td>{row.locations.map((l,i) => <div className="qi-place" key={i}>
      {l.place} × {l.count}
      {l.older !== undefined ? <small className="qi-old">Earlier · {date(l.older)}</small> : <small>{l.slot}</small>}
    </div>)}</td>
    <td>{u ? <Use use={u} open={p.openQuest} /> : 'No linked guide'}
      {row.uses.length > 1 && <details><summary>{row.uses.length - 1} more</summary>
        {row.uses.slice(1).map(v => <Use key={v.title} use={v} open={p.openQuest} />)}
      </details>}</td>
    <td className="qi-advice">{row.advice}</td>
  </tr>
}

export function QuestInventoryBoard(p: Props): JSX.Element {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  const [copied, setCopied] = useState('')
  const fresh = !!p.at && p.at <= now + 60000 && now - p.at < FRESH_MS
  const rows = useMemo(() => rankInventory(p.holdings, p.index, p.marks, {
    progress: p.progress, level: p.level, fresh, ready: p.ready && !p.loading
  }), [p.holdings, p.index, p.marks, p.progress, p.level, fresh, p.ready, p.loading])
  const places = [...new Set(p.holdings.flatMap(h => h.locations.map(l => l.place)))].sort()
  const read = (k: string) => typeof p.state[k] === 'string' ? String(p.state[k]) : ''
  const search = read('qiSearch')
  const place = places.includes(read('qiPlace')) ? read('qiPlace') : ''
  const tier = tiers.find(t => t === read('qiTier')) ?? ''
  const flag = p.state.qiFlag === true
  const needle = search.trim().toLowerCase()
  const list = rows.filter(r => (!flag || r.flagged) && (!place || r.locations.some(l => l.place === place)) &&
    (!needle || [r.name, r.reason, ...r.uses.flatMap(u => [u.title, u.zone, u.era, u.via]),
      ...r.locations.flatMap(l => [l.place, l.slot])].join(' ').toLowerCase().includes(needle)))
  const filtered = list.filter(r => !tier || r.tier === tier)
  const listed = new Set(rows.map(r => r.name))
  const unknown = p.holdings.filter(h => !Object.prototype.hasOwnProperty.call(p.marks,h.base) && !listed.has(h.name))
  const earlier = rows.filter(r => r.locations.some(l => l.older !== undefined)).length
  const missing = ['Bank', 'Dragon’s Hoard', 'Tradeskill Depot'].filter(s => !p.holdings.some(h => h.locations.some(l => l.place === s && l.older === undefined)))
  const copy = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(INVENTORY_EXPORT_COMMAND); setCopied('Copied') }
    catch { setCopied('Select and copy the command above') }
  }
  return <div className="qi" data-testid="quest-inventory">
    <div className="qi-row"><h2>Quest items</h2><span>{p.level ? 'Level ' + p.level : 'Level unknown'} · {p.at ? 'Exported ' + date(p.at) : 'No dated export'}</span></div>
    <div className="qi-refresh">
      <div><strong>{fresh ? 'Refresh after moving or turning in items' : 'Create a fresh character export'}</strong>
        <p>Open your Bank, Dragon’s Hoard and Tradeskill Depot in game. Run <code>{INVENTORY_EXPORT_COMMAND}</code> on this character. Repeat with any missing storage open.</p>
        {!fresh && <small className="qi-old">Cleanup suggestions require an export less than 24 hours old.</small>}
      </div>
      <div className="qi-tools"><button onClick={() => void copy()}>Copy command</button>{p.action}<small role="status">{copied}</small></div>
    </div>
    {p.loading ? <p role="status">Checking inventory and quest tags…</p> : <>
      {!!p.holdings.length && <>
        {!p.ready && <p className="qi-old">Waiting for matching inventory and quest records. Reload the export if this message persists.</p>}
        {!p.level && <p>Level unknown. Low-level cleanup is paused until your level is known.</p>}
        {!!missing.length && <p>No current items reported for {missing.join(', ')}. These locations may be empty or missing from the export.</p>}
        {!!earlier && <p className="qi-old">{earlier} {earlier === 1 ? 'item has' : 'items have'} older locations. Earlier copies may have moved and are excluded from totals.</p>}
        <div className="qi-row qi-filter">
          <input type="search" placeholder="Item, quest, zone or slot" aria-label="Search quest items" value={search} onChange={e => p.patch({ qiSearch: e.target.value })}/>
          <select value={place} aria-label="Storage" onChange={e => p.patch({ qiPlace: e.target.value })}><option value="">All locations</option>
            {places.map(s => <option key={s}>{s}</option>)}</select>
          <label><input type="checkbox" checked={flag} onChange={e => p.patch({ qiFlag: e.target.checked })}/> Explicit Quest tag only</label>
          <button onClick={() => p.patch({ qiSearch: '', qiPlace: '', qiTier: '', qiFlag: false })}>Reset filters</button>
        </div>
        <div className="qi-row qi-filter">{['', ...tiers].map(t => <button key={t} aria-pressed={t===tier} onClick={() => p.patch({ qiTier: t })}>
          {t || 'All'} <b>{list.filter(r => !t || t === r.tier).length}</b></button>)}</div>
      </>}
      <details className="qi-help"><summary>How priorities and cleanup suggestions work</summary>
        <p>The export lists items and slots. Companion checks its item database for Quest flags and also includes known quest ingredients, rewards and prerequisites. Use the checkbox to see only explicit flags.</p>
        <p>Epic quests take priority across all classes. Starred or planned quests, raid and Sky quests, and level 45+ quests are high priority. Levels 21–44 are useful. The most important known use wins.</p>
        <p>Consider deletion only for later-era uses or quests at level 20 or below that you outlevel by at least 20 levels. Check future plans, faction, trade value and other characters first. Quest information may be incomplete. Nothing is deleted here.</p>
      </details>
      {filtered.length ? <div className="qi-scroll"><table><thead><tr>
        <th>Priority</th><th>Item</th><th>Location</th><th>Quest use</th><th>Recommendation</th>
      </tr></thead><tbody>{filtered.map(r => <InventoryRow key={r.name} row={r} p={p}/>)}</tbody></table></div>
        : <p>{p.holdings.length ? 'No matching quest items.' : 'Waiting for inventory items from this character.'}</p>}
      {!!unknown.length && <details className="qi-help"><summary>{unknown.length} {unknown.length === 1 ? 'other item' : 'other items'} with no database match · verify in game</summary>
        {unknown.map(h => <p key={h.name}>{h.name} · {h.locations.map(l => l.place + ' × ' + l.count + (l.older !== undefined ? ' (earlier)' : ' ' + l.slot)).join(', ')}</p>)}
      </details>}
    </>}
  </div>
}
