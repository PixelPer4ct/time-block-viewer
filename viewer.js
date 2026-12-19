import { openBlock, importKey } from './crypto.mjs'
const get = selector => document.querySelector(selector)
const id = location.hash.slice(1)
const status = get('#status'), form = get('form'), forget = get('#forget')
const clock = t => new Date(t * 1000).toLocaleTimeString([], {hour:'numeric', minute:'2-digit',second:'2-digit'})
const duration = s => Math.floor(s / 60) + 'm ' + s % 60 + 's'
function add(parent, tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  parent.append(node)
  return node
}
function render(rows) {
  if (!rows.length) throw Error()
  get('h1').textContent = new Date(rows[0].start * 1000).toLocaleDateString([], {month:'long',day:'numeric',year:'numeric'})
  status.textContent = clock(rows[0].start) + ' – ' + clock(rows.at(-1).end) + ' · ' +
    duration(rows.reduce((sum, row) => sum + row.active, 0)) + ' active'
  for (const row of rows) {
    const panel = add(get('#timeline'), 'details', '')
    const label = add(panel, 'summary', row.app)
    add(label, 'small', clock(row.start) + ' · ' + duration(row.app === 'Idle' ? row.end - row.start : row.active))
    add(panel, 'p', row.title || row.category || 'No title recorded')
    if (row.category) add(panel, 'small', row.category)
    try {
      const url = new URL(row.url)
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
        const link = add(panel, 'a', 'Open ' + url.hostname)
        link.href = url.href
        link.rel = 'noreferrer'
      }
    } catch {}
  }
}
window.addEventListener('hashchange', () => location.reload())
function storage(action, value) {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('time-block-viewer-v1',1)
    request.onerror = () => reject()
    request.onupgradeneeded = () => request.result.createObjectStore('pair')
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('pair','readwrite')
      const store = tx.objectStore('pair')
      const op = action === 'save' ? store.put(value,'device') :
        action === 'forget' ? store.delete('device') : store.get('device')
      tx.oncomplete = () => { db.close(); resolve(op.result) }
      tx.onabort = () => { db.close(); reject() }
    }
  })
}
async function unlock(pair, remember) {
  status.textContent = 'Loading activity…'
  const response = await fetch('https://akllvuwbqcrwdixiqwhy.supabase.co/rest/v1/mobile_blocks?select=payload&id=eq.' + id, {
    headers: {apikey:'sb_publishable_ZdWVHImrfAHOumS8AwgL7Q_6IruczQR','x-tt':pair.read},
    cache:'no-store',redirect:'error'
  })
  if (!response.ok) throw Error()
  const [record] = await response.json()
  const rows = await openBlock(pair.key,id,record.payload)
  form.hidden = true
  render(rows)
  if (remember) {
    try { await storage('save',pair); forget.hidden = false }
    catch { add(get('main'),'p','Browser could not remember this pairing.') }
  }
}
function retry() {
  status.textContent = 'Unable to open block. Check your connection, pairing code and latest Mac sync.'
  form.hidden = false
}
forget.onclick = async () => {
  try { await storage('forget'); location.reload() }
  catch { status.textContent = 'Clear website data to forget this browser.' }
}
form.onsubmit = async event => {
  event.preventDefault()
  form.hidden = true
  const [read,secret] = get('#code').value.trim().split('.')
  get('#code').value = ''
  try {
    if (!/^[a-f0-9]{64}$/.test(read)) throw Error()
    await unlock({read,key:await importKey(secret)},get('#remember').checked)
  } catch { retry() }
}
async function start() {
  const pair = await storage('load').catch(() => null)
  forget.hidden = !pair
  if (!/^tt[a-f0-9]{64}$/.test(id)) {
    status.textContent = 'Open a synced time block from Google Calendar.'
  } else if (pair) await unlock(pair,false)
  else {
    status.textContent = 'On your Mac, open Time Tracker → Settings → Copy pairing code. Paste it here.'
    form.hidden = false
  }
}
start().catch(retry)
