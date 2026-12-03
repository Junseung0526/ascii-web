const FONT = 'Menlo, monospace'
const RAIN = 'abcdefghijklmnopqrstuvwxyz0123456789@#$%&*+=<>ｱｲｳｴｵｶｷｸｹｺ'
const R = 80

export function startEffect(canvas, getText, kind, { fontSize = 10, dark = true } = {}) {
  const g = canvas.getContext('2d')
  const dpr = window.devicePixelRatio || 1
  let raf = 0, lines = [], cols = 0, rows = 0, cw = 0
  let drops = [], revealed = [], parts = []
  const mouse = { x: -1e4, y: -1e4 }
  const bg = dark ? '#111' : '#fff', fg = dark ? '#eee' : '#111'

  const onMove = (e) => {
    const r = canvas.getBoundingClientRect()
    mouse.x = ((e.clientX - r.left) * canvas.width) / dpr / r.width
    mouse.y = ((e.clientY - r.top) * canvas.height) / dpr / r.height
  }
  const onLeave = () => { mouse.x = mouse.y = -1e4 }
  if (kind === 'scatter') {
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerleave', onLeave)
  }

  // 반환: 그리드 크기가 바뀌었는지
  function sync() {
    lines = getText().trimEnd().split('\n').map((l) => [...l]) // 이모지(서로게이트) 한 글자 = 한 칸
    g.font = `${fontSize}px ${FONT}`
    const ncw = Math.max(g.measureText('M').width, ...[...new Set(lines[0])].slice(0, 20).map((c) => g.measureText(c).width))
    const nc = Math.max(1, ...lines.map((l) => l.length)), nr = lines.length
    if (nc === cols && nr === rows && ncw === cw) return false
    cols = nc; rows = nr; cw = ncw
    canvas.width = Math.ceil(cols * cw * dpr)
    canvas.height = Math.ceil(rows * fontSize * dpr)
    canvas.style.width = `${Math.ceil(cols * cw)}px`
    canvas.style.height = `${rows * fontSize}px`
    return true
  }
  const prep = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.font = `${fontSize}px ${FONT}`
    g.textBaseline = 'top'
  }
  const ch = (x, y) => lines[y]?.[x] ?? ' '

  function matrix(changed) {
    if (changed) {
      revealed = Array.from({ length: rows }, () => new Array(cols).fill(false))
      drops = Array.from({ length: cols }, () => ({ y: -Math.random() * rows, v: 0.2 + Math.random() * 0.6 }))
    }
    prep()
    g.fillStyle = 'rgba(0,0,0,0.15)'
    g.fillRect(0, 0, cols * cw, rows * fontSize)
    drops.forEach((d, x) => {
      const y = Math.floor(d.y)
      if (y >= 0 && y < rows) {
        g.fillStyle = '#3f3'
        g.fillText(RAIN[Math.floor(Math.random() * RAIN.length)], x * cw, y * fontSize)
        if (ch(x, y) !== ' ') revealed[y][x] = true
      }
      d.y += d.v
      if (d.y > rows + 5 + Math.random() * 20) { d.y = -Math.random() * 10; d.v = 0.2 + Math.random() * 0.6 }
    })
    g.fillStyle = '#9f9'
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) if (revealed[y][x] && ch(x, y) !== ' ') g.fillText(ch(x, y), x * cw, y * fontSize)
  }

  function scatter(changed) {
    if (changed) {
      parts = []
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++)
          if (ch(x, y) !== ' ') parts.push({ hx: x * cw, hy: y * fontSize, x: x * cw, y: y * fontSize, vx: 0, vy: 0, c: ch(x, y), gx: x, gy: y })
    } else parts.forEach((p) => (p.c = ch(p.gx, p.gy)))
    prep()
    g.fillStyle = bg
    g.fillRect(0, 0, cols * cw, rows * fontSize)
    for (const p of parts) {
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy)
      if (d < R && d > 0) {
        const f = (1 - d / R) * 3
        p.vx += (dx / d) * f
        p.vy += (dy / d) * f
      }
      p.vx = (p.vx + (p.hx - p.x) * 0.08) * 0.85
      p.vy = (p.vy + (p.hy - p.y) * 0.08) * 0.85
      p.x += p.vx
      p.y += p.vy
      g.fillStyle = Math.hypot(p.x - p.hx, p.y - p.hy) > 1.5 ? '#ff5a4e' : fg
      g.fillText(p.c, p.x, p.y)
    }
  }

  const draw = kind === 'matrix' ? matrix : scatter
  function frame() {
    draw(sync())
    raf = requestAnimationFrame(frame)
  }
  frame()

  return () => {
    cancelAnimationFrame(raf)
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerleave', onLeave)
  }
}
