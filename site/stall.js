// The moving stall: a tour of the game that plays itself, and lets go when someone taps.
// The stalls are drawn live; the farm and the staffed shop are clips recorded from the game. Everything is placed in the game's own art pixels; the backdrops are
// 640 art pixels wide, captured from the game at 3 px each, with the cart in the middle.
{
const $ = (id) => document.getElementById(id)
const PLACES = [
  { th: 'ซอยหน้าบ้าน', en: 'Home Alley', map: 'soi', pay: 20, dishes: [['หมูปิ้ง', 'Grilled pork'], ['ส้มตำ', 'Papaya salad'], ['ผัดไทย', 'Pad thai'], ['ก๋วยเตี๋ยว', 'Noodle soup'], ['ชาไทย', 'Thai tea']] },
  { th: 'ตลาดนัด', en: 'Night Market', map: 'talad-nat', pay: 60, dishes: [['ลูกชิ้นปิ้ง', 'Grilled meatballs'], ['ไก่ทอด', 'Fried chicken'], ['หอยทอด', 'Oyster omelette'], ['โรตี', 'Roti'], ['น้ำแตงโมปั่น', 'Watermelon shake']] },
  { th: 'ตึกแถว', en: 'Shophouse', map: 'tuek-thaew', pay: 180, dishes: [['ข้าวมันไก่', 'Chicken rice'], ['ข้าวขาหมู', 'Braised pork leg'], ['กะเพรา', 'Holy basil stir-fry'], ['ต้มยำกุ้ง', 'Tom yum goong'], ['โอเลี้ยง', 'Oliang']] },
  { th: 'เยาวราช', en: 'Yaowarat', map: 'yaowarat', pay: 540, dishes: [['ขนมจีบ', 'Shumai'], ['เป็ดย่าง', 'Roast duck'], ['ก๋วยจั๊บ', 'Rolled noodle soup'], ['ข้าวหมูแดง', 'Red pork rice'], ['บัวลอย', 'Bua loy']] },
  { th: 'ห้าง', en: 'Mall', map: 'hang', pay: 1620, dishes: [['ข้าวซอย', 'Khao soi'], ['มัสมั่น', 'Massaman curry'], ['ปูผัดผงกะหรี่', 'Curry crab'], ['ข้าวเหนียวมะม่วง', 'Mango sticky rice'], ['ชาไทยปั่น', 'Thai tea frappe']] },
]
// What the tour shows, in order. A shot with a clip plays footage, the others sell food.
const SHOTS = [
  { at: 0, say: ['แตะเพื่อทำ แตะอีกทีเพื่อเสิร์ฟ', 'Tap to cook, tap again to serve'] },
  { clip: 'farm', th: 'ฟาร์มหลังร้าน', en: 'The farm', say: ['ปลูกผัก เลี้ยงสัตว์ ส่งเข้าครัว', 'Grow and raise your own ingredients'] },
  { at: 1, say: ['ย้ายทำเล ได้เมนูใหม่', 'Move somewhere new, get a new menu'] },
  { at: 2, say: ['แต่ละทำเลมีหน้าร้านของตัวเอง', 'Every place has its own shopfront'] },
  { at: 3, clip: 'night', say: ['จ้างลูกน้อง แล้วร้านขายเองได้', 'Hire a crew and the stall runs itself'] },
  { at: 4, say: ['ไปให้ถึงห้าง', 'Make it all the way to the mall'] },
]
const CLIP_SEC = 7.8, GOAL = 4, COOK = 1.15, FEET = 213, WIDE = [320, 290, 350, 260, 380], NARROW = [320, 295, 345, 270, 370]
const SLOT_X = (i) => 271 + i * 20
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches
const stage = $('stage'), cv = $('c'), g = cv.getContext('2d')
const lang = () => document.documentElement.lang
const name = (p) => p[lang()]
const baht = (n) => '฿' + n.toLocaleString('en-US')

const load = (f) => { const i = new Image(); i.src = `img/${f}`; return i }
const ready = (i) => i.complete && i.naturalWidth > 0
const art = { people: load('people.png'), rim: load('rim.png'), dishes: load('dishes.png'), order: load('order.png'), heart: load('heart.png'), hand: load('hand.png'), check: load('check.png'), cat: load('cat.png'), blink: load('catblink.png') }
const backs = PLACES.map(() => null)
const back = (i) => (backs[i] ??= load(`stage-${i}.webp`))
const clips = {}
/** A clip and the still that stands in for it while it loads, or where autoplay is blocked. */
function clip(id) {
  if (!clips[id]) {
    const v = document.createElement('video')
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.src = `img/${id}.mp4`
    v.className = 'clip'; v.tabIndex = -1; v.setAttribute('aria-hidden', 'true'); stage.append(v)
    clips[id] = { v, still: load(`${id}-still.webp`) }
  }
  return clips[id]
}
const footage = (k) => { const { v, still } = clip(SHOTS[k].clip); return v.readyState >= 2 && v.currentTime > 0 ? v : still }
const shotReady = (k) => SHOTS[k].clip ? ready(clip(SHOTS[k].clip).still) : ready(back(SHOTS[k].at))
const warm = (k) => { const s = SHOTS[k % SHOTS.length]; s.clip ? clip(s.clip) : back(s.at) }

let shot = 0, shotAt = 0, here = 0, cash = 0, sold = 0, doneAt = 0, t = 0, moving = false, paused = calm, seen = true
let handsOff = -9, hand = { x: 330, y: 165, from: null, to: null, t: 0 }, nextTip = 0
let queue = [], floats = [], flying = [], slots = [], rim = { x: 320, to: 320, anim: 'idle', until: 0 }, catLove = -9, nextGuest = 0, lastLook = -1
let SPOTS = WIDE, px = 3, dpr = 1, x0 = 0, y0 = 0

// ---- layout ----
const buttons = [0, 1, 2, 3, 4].map((i) => {
  const b = document.createElement('button')
  b.type = 'button'; b.className = 'slot'; b.id = `slot-${i}`
  b.addEventListener('click', () => { handsOff = t + 7; press(i) })
  stage.insertBefore(b, stage.querySelector('.top'))
  return b
})
function layout() {
  dpr = Math.min(3, window.devicePixelRatio || 1)
  const W = stage.clientWidth, H = innerHeight
  const want = W < 981 ? Math.min(W / 124, H / 205) : Math.min(H / 196, W / 270)
  px = Math.max(Math.ceil(W / 640 * dpr), Math.max(2 * dpr, Math.floor(want * dpr))) / dpr
  const h = W < 981 ? Math.round(Math.min(232 * px, Math.max(196 * px, H * 0.8))) : Math.round(Math.min(230 * px, Math.max(184 * px, H - 152)))
  SPOTS = W / px < 150 ? NARROW : WIDE
  queue.forEach((c) => { if (c.state === 'wait') c.x = SPOTS[c.spot] })
  stage.style.height = h + 'px'
  cv.width = Math.round(W * dpr); cv.height = Math.round(h * dpr)
  x0 = Math.round(320 * px * dpr - cv.width / 2) / (px * dpr)
  // Wide screens give the left side to the sign board, so the cart moves right of it.
  if (W >= 981) x0 -= Math.min(34, Math.max(0, (W / px - 200) / 5))
  x0 = Math.max(0, Math.min(640 - W / px, x0))
  y0 = Math.max(0, 230 - h / px)
  buttons.forEach((b, i) => Object.assign(b.style, { left: (SLOT_X(i) - 1 - x0) * px + 'px', top: (101 - y0) * px + 'px', width: 20 * px + 'px', height: 38 * px + 'px' }))
}

// ---- play ----
const pick = (n) => Math.floor(Math.random() * n)
function guest(spot, arrived) {
  lastLook = (lastLook + 1 + pick(7)) % 9
  const taken = queue.map((c) => c.dish)
  let dish = pick(5)
  if (taken.includes(dish)) dish = pick(5)
  const left = pick(2) === 0
  queue.push({ look: lastLook, dish, spot, x: arrived ? SPOTS[spot] : left ? x0 - 16 : x0 + stage.clientWidth / px + 16, state: arrived ? 'wait' : 'in', since: t, dir: left ? 1 : -1 })
}
function open(k) {
  shot = k; shotAt = t; hand.to = null; nextTip = t + 1.2
  if (k === 0) cash = 0
  const { at, clip: id } = SHOTS[k]
  for (const [name, { v }] of Object.entries(clips)) if (name !== id) v.pause()
  buttons.forEach((b) => { b.hidden = !!id })
  queue = []; flying = []; floats = []; slots = [0, 1, 2, 3, 4].map(() => ({ st: 'idle', t: 0, shake: -9 }))
  if (at !== undefined) { here = at; sold = 0 }
  if (id) { clip(id).v.currentTime = 0; roll() } else {
    rim = { x: 320, to: 320, anim: 'idle', until: 0 }
    for (let s = 0; s < 4; s++) guest(s, true)
    // The opening line-up is fixed so the first look is always a mixed crowd.
    ;[[2, 0], [7, 2], [8, 4], [4, 1]].forEach(([look, dish], n) => Object.assign(queue[n], { look: (look + at * 2) % 9, dish }))
    nextGuest = t + 2.5
  }
  warm(k + 1); words()
}
/** Footage runs only while its shot is on screen and the tour isn't paused. */
function roll() {
  const id = SHOTS[shot].clip
  if (!id) return
  const { v } = clip(id)
  if (seen && !paused) v.play().catch(() => {}); else v.pause()
}
function press(i) {
  if (moving || paused || SHOTS[shot].clip) return
  const s = slots[i]
  const who = queue.filter((c) => c.dish === i && c.state !== 'out' && !c.served).sort((a, b) => a.since - b.since)[0]
  if (s.st === 'idle') {
    if (!who) { s.shake = t; return }
    s.st = 'cook'; s.t = t; rim.to = Math.max(286, Math.min(354, SLOT_X(i) + 9)); rim.anim = 'cook'; rim.until = t + COOK + 0.2
  } else if (s.st === 'done') {
    if (!who) { s.shake = t; return }
    s.st = 'idle'; who.served = true
    rim.anim = 'serve'; rim.until = t + 0.6
    flying.push({ dish: i, from: SLOT_X(i) + 9, who, t })
  }
}
function pay(c) {
  const amount = PLACES[here].pay * (2 + c.dish)
  cash += amount; sold++
  c.state = 'happy'; c.since = t
  floats.push({ x: c.x, y: FEET - 52, t, text: '+' + baht(amount) })
  if (sold === GOAL) { doneAt = t; rim.anim = 'cheer'; rim.until = t + 2.4 }
  words()
}
function go(k) {
  if (moving) return
  moving = true; warm(k)
  const s = SHOTS[k]
  $('awningName').textContent = name(s.th ? s : PLACES[s.at])
  const swap = () => { open(k); moving = false; $('awning').classList.remove('down') }
  if (calm) return swap()
  $('awning').classList.add('down')
  const since = performance.now()
  const wait = () => shotReady(k) && performance.now() - since > 950 || performance.now() - since > 5000 ? swap() : setTimeout(wait, 60)
  wait()
}
/** Plays the stall: a hand glides to the next useful dish and taps it. */
function autopilot() {
  if (moving) return
  if (SHOTS[shot].clip) {
    if (here === 3 && t > nextTip) { cash += 42768; nextTip = t + 0.9; words() }
    if (t - shotAt > CLIP_SEC) go((shot + 1) % SHOTS.length)
    return
  }
  if (t < handsOff) { hand.to = null; return }
  if (sold >= GOAL) { hand.to = null; if (t - doneAt > 1.5) go((shot + 1) % SHOTS.length); return }
  if (hand.to !== null) {
    if (t - hand.t > 0.42) { press(hand.to); hand.x = SLOT_X(hand.to) + 9; hand.y = 131; hand.to = null; nextTip = t + 0.3 }
    return
  }
  if (t < nextTip) return
  const waiting = queue.filter((c) => c.state === 'wait' && !c.served)
  const want = waiting.find((c) => slots[c.dish].st === 'done') ?? waiting.find((c) => slots[c.dish].st === 'idle')
  if (want) { hand.from = { x: hand.x, y: hand.y }; hand.to = want.dish; hand.t = t }
}

// ---- words ----
function words() {
  const n = lang() === 'th' ? 0 : 1
  $('cash').textContent = baht(cash)
  $('hint').textContent = SHOTS[shot].say[n]
  $('pause').setAttribute('aria-label', paused ? ['เล่นต่อ', 'Play'][n] : ['หยุดภาพ', 'Pause'][n])
  $('pause').classList.toggle('off', paused)
  buttons.forEach((b, i) => b.setAttribute('aria-label', PLACES[here].dishes[i][n]))
  document.querySelectorAll('#stops button').forEach((b, i) => { b.querySelector('span').textContent = name(PLACES[i]); i === here ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current') })
  $('truck').style.left = 10 + 20 * Math.min(4, here + (here < 4 ? Math.min(1, sold / GOAL) * 0.78 : 0)) + '%'
}
$('pause').addEventListener('click', () => { paused = !paused; roll(); words() })
$('stops').innerHTML = PLACES.map((p) => `<li><button type="button"><img src="img/map-${p.map}.webp" alt=""><span></span></button></li>`).join('') + '<img class="truck" id="truck" src="img/map-truck.webp" alt="">'
document.querySelectorAll('#stops button').forEach((b, i) => b.addEventListener('click', () => { go(SHOTS.findIndex((s) => s.at === i)); stage.scrollIntoView({ block: 'nearest' }) }))

// ---- drawing ----
const u = () => px * dpr
const X = (x) => Math.round((x - x0) * u()), Y = (y) => Math.round((y - y0) * u())
function spr(img, sx, sy, sw, sh, x, y, k = 1, flip = false) {
  const w = Math.round(sw * k * u()), h = Math.round(sh * k * u())
  if (!flip) return g.drawImage(img, sx, sy, sw, sh, X(x), Y(y), w, h)
  g.save(); g.translate(X(x) + w, Y(y)); g.scale(-1, 1); g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h); g.restore()
}
const dish = (i, cx, cy, k = 0.5) => spr(art.dishes, i * 26, here * 23, 26, 23, cx - 13 * k, cy - 11.5 * k, k)
const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(X(x), Y(y), Math.round(w * u()), Math.round(h * u())) }

function update(dt) {
  autopilot()
  if (SHOTS[shot].clip) return
  slots.forEach((s) => { if (s.st === 'cook' && t - s.t >= COOK) { s.st = 'done'; s.t = t } })
  const gap = rim.to - rim.x
  if (Math.abs(gap) > 0.5) rim.x += Math.sign(gap) * Math.min(Math.abs(gap), 90 * dt)
  if (t > rim.until) rim.anim = 'idle'
  for (const c of queue) {
    if (c.state === 'in') { const d = SPOTS[c.spot] - c.x; c.dir = Math.sign(d) || 1; c.x += c.dir * Math.min(Math.abs(d), 52 * dt); if (Math.abs(d) < 0.5) { c.x = SPOTS[c.spot]; c.state = 'wait'; c.since = t } }
    if (c.state === 'happy' && t - c.since > 0.9) { c.state = 'out'; c.dir = c.x < 320 ? -1 : 1 }
    if (c.state === 'out') c.x += c.dir * 46 * dt
  }
  flying = flying.filter((f) => { if (t - f.t < 0.5) return true; pay(f.who); return false })
  queue = queue.filter((c) => c.state !== 'out' || (c.x > x0 - 24 && c.x < x0 + stage.clientWidth / px + 24))
  floats = floats.filter((f) => t - f.t < 1.3)
  const busy = queue.filter((c) => c.state === 'in' || c.state === 'wait')
  if (t > nextGuest && busy.length < 5 && !moving) {
    const free = [0, 1, 2, 3, 4].filter((s) => !queue.some((c) => c.spot === s && c.state !== 'out'))
    if (free.length) guest(free[0], false)
    nextGuest = t + (busy.length < 3 ? 0.8 : 2.4)
  }
}
/** The farm is wider than the screen: start on the chickens, then glide to the field. */
function camera() {
  if (SHOTS[shot].clip !== 'farm' || calm) return x0
  const start = Math.max(x0, Math.min(640 - cv.width / u(), 520 - cv.width / u() / 2))
  const k = Math.max(0, Math.min(1, (t - shotAt - 1.6) / 3.4))
  return start + (x0 - start) * k * k * (3 - 2 * k)
}
function draw() {
  g.imageSmoothingEnabled = false
  const b = SHOTS[shot].clip ? footage(shot) : back(here)
  if (b.tagName === 'VIDEO' || ready(b)) g.drawImage(b, camera() * 3, y0 * 3, cv.width / u() * 3, cv.height / u() * 3, 0, 0, cv.width, cv.height)
  else { g.fillStyle = '#988b7a'; g.fillRect(0, 0, cv.width, cv.height) }
  if (SHOTS[shot].clip || ![art.people, art.rim, art.dishes, art.order].every(ready)) return
  const row = { idle: 0, cook: 1, serve: 2, cheer: 3 }[rim.anim], fps = { idle: 3, cook: 6, serve: 8, cheer: 8 }[rim.anim]
  spr(art.rim, (Math.floor(t * fps) % 4) * 28, row * 28, 28, 26, Math.round(rim.x) - 14, 86)
  slots.forEach((s, i) => {
    const x = SLOT_X(i), jig = t - s.shake < 0.35 ? Math.sin(t * 60) * 0.8 : 0
    if (s.st === 'cook') {
      const k = Math.min(1, (t - s.t) / COOK)
      g.globalAlpha = 0.4 + 0.6 * k; dish(i, x + 9 + Math.sin(t * 40) * 0.3, 123); g.globalAlpha = 1
      box(x, 131, 18, 3, '#2a1712'); box(x + 1, 132, 16 * k, 1, '#ffbe2e')
    } else if (s.st === 'done') {
      const hop = calm ? 0 : Math.abs(Math.sin((t - s.t) * 5)) * 2.4
      dish(i, x + 9 + jig, 121 - hop, 0.68); spr(art.check, 0, 0, 7, 7, x + 12, 109)
    } else if (jig) dish(i, x + 9 + jig, 123)
  })
  const sheet = art.people
  // The cat naps by the tables and wakes up when petted.
  const love = t - catLove < 1.6
  spr(love || t % 5 < 0.2 ? art.blink : art.cat, 0, 0, 18, 17, 396, 178 - (love && !calm ? Math.abs(Math.sin(t * 9)) * 2 : 0))
  if (love) spr(art.heart, 0, 0, 18, 19, 397, 164, 0.75)
  for (const c of [...queue].sort((a, b) => (a.state === 'wait') - (b.state === 'wait'))) {
    const walk = c.state === 'in' || c.state === 'out', y = c.state === 'out' || c.state === 'in' ? FEET + 4 : FEET
    const hop = c.state === 'happy' && !calm ? Math.abs(Math.sin((t - c.since) * 10)) * 3 : 0
    g.fillStyle = 'rgba(42,23,18,.25)'; g.fillRect(X(c.x - 6), Y(y - 1), Math.round(12 * u()), Math.round(2 * u()))
    const col = walk ? Math.floor((t + c.look) * 10) % 8 : c.state === 'happy' ? 9 : 8
    spr(sheet, col * 48, c.look * 48, 48, 48, c.x - 24, y - 43 - hop, 1, walk && c.dir < 0)
    if (c.state === 'wait') {
      const bob = calm ? 0 : Math.sin(t * 3 + c.spot) * 0.6
      spr(art.order, 0, 0, 24, 24, c.x - 9, y - 53 + bob, 0.75); dish(c.dish, c.x, y - 45.5 + bob)
    }
    if (c.state === 'happy') spr(art.heart, 0, 0, 18, 19, c.x - 7, y - 50 - hop, 0.75)
  }
  for (const f of flying) {
    const k = Math.min(1, (t - f.t) / 0.5)
    dish(f.dish, f.from + (f.who.x - f.from) * k, 121 + (FEET - 30 - 121) * k - Math.sin(k * Math.PI) * 26, 0.68)
  }
  g.textAlign = 'center'; g.lineJoin = 'round'
  for (const f of floats) {
    const k = (t - f.t) / 1.3, y = f.y - 14 * Math.min(1, k * 1.6)
    g.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1
    g.font = `${Math.round(13 * u())}px "Jersey 10","Chakra Petch",monospace`; g.lineWidth = 2.4 * u(); g.strokeStyle = '#2a1712'; g.fillStyle = '#ffd65c'
    g.strokeText(f.text, X(f.x), Y(y)); g.fillText(f.text, X(f.x), Y(y)); g.globalAlpha = 1
  }
  if (t >= handsOff && sold < GOAL && !moving) {
    let { x, y } = hand
    const tap = t - (nextTip - 0.3) < 0.16 && hand.to === null && t > shotAt + 1.3
    if (hand.to !== null) {
      const k = Math.min(1, (t - hand.t) / 0.42), e = k * k * (3 - 2 * k)
      x = hand.from.x + (SLOT_X(hand.to) + 9 - hand.from.x) * e; y = hand.from.y + (131 - hand.from.y) * e + Math.sin(k * Math.PI) * 5
    }
    // Pointing up from below the counter, so it never covers Rim.
    g.save(); g.translate(X(x - 6.75), Y(y + 18 - (tap ? 4 : 0))); g.scale(1, -1)
    g.drawImage(art.hand, 0, 0, 9, 12, 0, 0, Math.round(13.5 * u()), Math.round(18 * u())); g.restore()
  }
}

// Tapping a customer works too: it does the next step of their dish.
cv.addEventListener('pointerup', (e) => {
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / px + x0, y = (e.clientY - r.top) / px + y0
  if (x > 392 && x < 418 && y > 170 && y < 200) { catLove = t; return }
  const c = queue.filter((q) => q.state === 'wait' && !q.served && Math.abs(q.x - x) < 13 && y > FEET - 56 && y < FEET + 6)[0]
  if (c) { handsOff = t + 7; press(c.dish) }
})

// ---- language ----
const set = (l) => { document.documentElement.lang = l; document.querySelectorAll('.top button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.l === l)); words() }
document.querySelectorAll('.top button').forEach((b) => b.addEventListener('click', () => { set(b.dataset.l); try { localStorage.setItem('lang', b.dataset.l) } catch {} }))

layout(); open(0)
let saved = null
try { saved = localStorage.getItem('lang') } catch {}
set(saved === 'th' || saved === 'en' ? saved : (navigator.language || '').startsWith('th') ? 'th' : 'en')
let width = innerWidth, tall = innerHeight
// Phones change only the height when the address bar hides; don't resize the scene for that.
addEventListener('resize', () => { if (innerWidth !== width || Math.abs(innerHeight - tall) > 140) { width = innerWidth; tall = innerHeight; layout() } })
let last = 0
const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; roll() })
watch.observe(stage)
const loop = (now) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now
  if (seen) { if (!paused) { t += dt; update(dt) } draw() }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
}
