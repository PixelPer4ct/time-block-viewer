const $ = selector => document.querySelector(selector)
function el(parent, tag, text = '', cls = '') {
  const node = document.createElement(tag)
  node.className = cls
  node.textContent = text
  parent.append(node)
  return node
}
const clock = (t, exact = false) => new Date(t * 1000).toLocaleTimeString([], {
  hour:'numeric',minute:'2-digit',second:exact ? '2-digit' : undefined
})
function duration(t) {
  const units = [Math.floor(t/3600), Math.floor(t/60)%60, t%60]
  return units.map((v,i) => v ? v + ['h','m','s'][i] : '').filter(Boolean).join(' ') || '0s'
}
function site(raw) {
  try {
    const url = new URL(raw)
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url
  } catch {}
}
function group(rows, label) {
  const map = new Map()
  for (const row of rows) {
    const name = label(row)
    if (!map.has(name)) map.set(name,{name,seconds:0,items:[]})
    const item = map.get(name)
    item.seconds += row.app === 'Idle' ? row.end-row.start : row.active
    item.items.push(row)
  }
  return [...map.values()].sort((a,b) => b.seconds-a.seconds)
}
export function render(rows) {
  if (!rows.length) throw Error()
  rows.sort((a,b) => a.start-b.start)
  const start = rows[0].start, end = rows.reduce((n,r)=>Math.max(n,r.end), start)
  const apps = group(rows, r=>r.app)
  const active = rows.reduce((n,r)=>n+r.active,0)
  const palette = new Map(apps.map((a,i)=>[a.name, a.name==='Idle' ? 'gray' : 'c'+i%7]))
  $('h1').textContent = new Date(start*1000).toLocaleDateString([], {weekday:'short', month:'short',day:'numeric',year:'numeric'})
  $('#status').textContent = clock(start,true)+' – '+clock(end,true)
  const root = $('#timeline')
  root.replaceChildren()
  const hero = el(root,'section','','hero')
  el(hero,'small','ACTIVE TIME')
  el(hero,'strong',duration(active))
  el(hero,'p',duration(end-start)+' elapsed · '+duration(Math.max(0,end-start-active))+' inactive')
  const strip = el(hero,'div','','strip')
  strip.setAttribute('aria-hidden','true')
  // Position each visit by time, leaving untracked gaps visible.
  for (const row of rows) {
    const mark = el(strip,'i','',palette.get(row.app))
    mark.style.left = (row.start-start)*100/Math.max(1,end-start)+'%'
    mark.style.width = (row.end-row.start)*100/Math.max(1,end-start)+'%'
  }
  const ends = el(hero,'div','','line')
  el(ends,'span',clock(start))
  el(ends,'span',clock(end))
  const breakdown = el(root,'section','','card')
  const head = el(breakdown,'div','','line')
  el(head,'h2','Time by app')
  const hint = el(head,'small','Tap to filter')
  const reset = el(head,'button','Show all','link')
  reset.hidden = true
  let filter = null
  const buttons = new Map()
  for (const app of apps) {
    const btn = el(breakdown,'button','','app '+palette.get(app.name))
    btn.setAttribute('aria-pressed','false')
    el(btn,'i','','dot')
    const label = el(btn,'span',app.name)
    const bar = el(label,'i','','bar')
    bar.style.width = Math.min(100,100*app.seconds/Math.max(1,end-start))+'%'
    el(btn,'b',duration(app.seconds))
    btn.onclick = () => select(filter === app.name ? null : app.name)
    btn.hidden = buttons.size >= 5
    buttons.set(app.name,btn)
  }
  if (apps.length > 5) {
    const more = el(breakdown,'button','Show all '+apps.length+' apps','link')
    more.onclick = () => {
      for (const btn of buttons.values()) btn.hidden = false
      more.hidden = true
    }
  }
  function select(name) {
    hint.hidden = !!name
    filter = name
    reset.hidden = !filter
    for (const [app,button] of buttons) button.setAttribute('aria-pressed',String(app===filter))
    draw()
  }
  reset.onclick = () => select(null)
  const activity = el(root,'section','','activity')
  const tabs = el(activity,'div','','tabs')
  const timeline = el(tabs,'button','Timeline'), tasks = el(tabs,'button','By task')
  let grouped = false
  timeline.onclick = () => { grouped=false; draw() }
  tasks.onclick = () => { grouped=true; draw() }
  const search = el(activity,'input')
  search.type = 'search'
  search.placeholder = 'Search apps, titles or websites'
  search.setAttribute('aria-label', search.placeholder)
  search.autocomplete = 'off'
  search.spellcheck = false
  search.oninput = draw
  const count = el(activity,'p','','count')
  count.setAttribute('role','status')
  const list = el(activity,'div','','list')
  function draw() {
    timeline.setAttribute('aria-pressed',String(!grouped))
    tasks.setAttribute('aria-pressed',String(grouped))
    const term = search.value.trim().toLowerCase()
    const visible = rows.filter(r=>(!filter || filter===r.app) &&
      [r.app,r.title,r.category,r.url].join(' ').toLowerCase().includes(term))
    const entries = grouped ? group(visible,r=>JSON.stringify([r.app,r.title,r.url])) :
      visible.map(r=>({seconds:r.app==='Idle'?r.end-r.start:r.active,items:[r]}))
    const noun = grouped ? 'task' : 'visit'
    count.textContent = (filter ? filter+' · ' : '') + entries.length+' '+noun+(entries.length===1?'':'s')+
      ' · '+duration(visible.reduce((sum,r)=>sum+r.active,0))+' active'
    list.replaceChildren()
    if (!entries.length) el(list,'p','No matches. Clear search or select another app.')
    for (const {seconds,items} of entries) {
      const r = items[0], url = site(r.url)
      const panel = el(list,'details','',palette.get(r.app))
      const summary = el(panel,'summary')
      const line = el(summary,'div','','line')
      el(line,'i','','dot')
      el(line,'b',r.app)
      el(line,'span',duration(seconds))
      if (r.app !== 'Idle') el(summary,'div',r.title || url?.hostname || r.category || 'Untitled','title')
      const visits = items.length+' visit'+(items.length===1?'':'s')
      el(summary,'small',(grouped?visits:clock(r.start,true))+(url?' · '+url.hostname:''))
      if (r.category) el(panel,'p',r.category)
      if (url) {
        const link = el(panel,'a','Open '+url.hostname+' ↗')
        link.href = url.href
        link.rel = 'noreferrer noopener'
        link.target = '_blank'
      }
      for (const visit of items) {
        const range = clock(visit.start,true)+' – '+clock(visit.end,true)
        el(panel,'p',range+(r.app==='Idle'?'':' · '+duration(visit.active)+' active'),'range')
      }
    }
  }
  draw()
}
