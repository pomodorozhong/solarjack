import {joinRoom} from 'trystero'
import './style.css'
import {clamp, randomPlayer, type Player} from './lib/player'

// A globally unique app ID keeps our rooms apart from other Trystero apps
// that share the same public Nostr relays.
const APP_ID = 'trystero-prototype-6f3a91'
const SPEED = 4
const RADIUS = 14

const roomId = decodeURIComponent(location.hash.slice(1)) || 'lobby'
if (!location.hash) {
  history.replaceState(null, '', `#${roomId}`)
}
// Editing the #room part of the URL doesn't reload the page, so do it here.
window.addEventListener('hashchange', () => location.reload())

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = $<HTMLCanvasElement>('field')
const ctx = canvas.getContext('2d')!
const statusEl = $('status')
const playersEl = $<HTMLUListElement>('players')
const chatLog = $<HTMLUListElement>('chat-log')
const chatForm = $<HTMLFormElement>('chat-form')
const chatInput = $<HTMLInputElement>('chat-input')
$('room-name').textContent = roomId

// identity: 'none' gives every tab its own user, so you can test with two
// tabs on one machine. Drop it to keep the same user across reloads.
const room = joinRoom({appId: APP_ID, identity: 'none'}, roomId)

// Each player owns one synced slot; Trystero sends it to everyone, including
// people who join later.
const initial = randomPlayer(canvas.width, canvas.height)
const players = room.makeUserState<Player>('player', initial)
// The initial value is only a local default; set() publishes it to the room.
void players.set(initial)
const chat = room.makeAction<string>('chat')

const me = () => players.get()
// get(userId) falls back to the default for unknown users, so check first.
const playerOf = (userId: string) => (players.has(userId) ? players.get(userId) : undefined)

// --- Status and player list ------------------------------------------------

const updateStatus = () => {
  const count = Object.keys(room.getPeers()).length
  statusEl.textContent =
    count === 0 ? 'Looking for peers…' : `${count} peer${count === 1 ? '' : 's'} connected`
}

const renderPlayers = () => {
  playersEl.replaceChildren(
    ...Object.entries(players.getAll()).map(([userId, p]) => {
      const li = document.createElement('li')
      li.className = 'flex items-center gap-2'
      const dot = document.createElement('span')
      dot.className = 'inline-block size-3 rounded-full'
      dot.style.background = p.color
      const isMe = players.getMeta(userId)?.self
      li.append(dot, `${p.name}${isMe ? ' (you)' : ''}`)
      return li
    }),
  )
}

room.onPeerJoin(({userId}) => {
  updateStatus()
  logChat('system', `${playerOf(userId)?.name ?? 'A player'} joined`)
})
room.onPeerLeave(() => updateStatus())
players.onChange(() => renderPlayers(), {replay: true})

// --- Chat ------------------------------------------------------------------

function logChat(from: string, text: string, color = '#94a3b8') {
  const li = document.createElement('li')
  const who = document.createElement('span')
  who.className = 'font-semibold'
  who.style.color = color
  who.textContent = from === 'system' ? '' : `${from}: `
  const body = document.createElement('span')
  body.textContent = text
  if (from === 'system') body.className = 'italic text-slate-500'
  li.append(who, body)
  chatLog.append(li)
  chatLog.scrollTop = chatLog.scrollHeight
}

chat.onMessage((text, {userId}) => {
  const p = playerOf(userId)
  logChat(p?.name ?? 'Unknown', text, p?.color)
})

chatForm.addEventListener('submit', event => {
  event.preventDefault()
  const text = chatInput.value.trim().slice(0, 300)
  if (!text) return
  chatInput.value = ''
  void chat.send(text)
  logChat(me().name, text, me().color)
})

// --- Movement --------------------------------------------------------------

const held = new Set<string>()
let target: {x: number; y: number} | null = null

window.addEventListener('keydown', event => {
  if (event.target === chatInput) return
  held.add(event.key.toLowerCase())
  if (event.key.startsWith('Arrow')) event.preventDefault()
})
window.addEventListener('keyup', event => held.delete(event.key.toLowerCase()))
window.addEventListener('blur', () => held.clear())

canvas.addEventListener('pointerdown', event => {
  const rect = canvas.getBoundingClientRect()
  target = {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  }
})

const step = () => {
  let dx = 0
  let dy = 0
  if (held.has('arrowleft') || held.has('a')) dx -= 1
  if (held.has('arrowright') || held.has('d')) dx += 1
  if (held.has('arrowup') || held.has('w')) dy -= 1
  if (held.has('arrowdown') || held.has('s')) dy += 1

  const {x, y} = me()
  if (dx || dy) {
    target = null
  } else if (target) {
    const distance = Math.hypot(target.x - x, target.y - y)
    if (distance < SPEED) {
      target = null
    } else {
      dx = (target.x - x) / distance
      dy = (target.y - y) / distance
    }
  }
  if (!dx && !dy) return

  const length = Math.hypot(dx, dy)
  void players.set(prev => ({
    ...prev,
    x: Math.round(clamp(prev.x + (dx / length) * SPEED, RADIUS, canvas.width - RADIUS)),
    y: Math.round(clamp(prev.y + (dy / length) * SPEED, RADIUS, canvas.height - RADIUS)),
  }))
}

// --- Drawing ---------------------------------------------------------------

const draw = () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  for (const [userId, p] of Object.entries(players.getAll())) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, RADIUS, 0, Math.PI * 2)
    ctx.fillStyle = p.color
    ctx.fill()
    if (players.getMeta(userId)?.self) {
      ctx.lineWidth = 3
      ctx.strokeStyle = '#f8fafc'
      ctx.stroke()
    }
    ctx.fillStyle = '#e2e8f0'
    ctx.font = '12px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(p.name, p.x, p.y - RADIUS - 6)
  }
}

const loop = () => {
  step()
  draw()
  requestAnimationFrame(loop)
}

room.onError(error => console.error('Trystero error', error))
renderPlayers()
updateStatus()
loop()
