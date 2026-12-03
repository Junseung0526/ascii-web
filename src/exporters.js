import { GIFEncoder, quantize, applyPalette } from 'gifenc'

const FONT = 'Menlo, monospace'

function measure(g, lines) {
  return Math.ceil(Math.max(1, ...lines.map((l) => g.measureText(l).width)))
}

export function textToCanvas(text, { dark = false, fontSize = 14, pad = 10 } = {}) {
  const lines = text.trimEnd().split('\n')
  const c = document.createElement('canvas'), g = c.getContext('2d')
  g.font = `${fontSize}px ${FONT}`
  c.width = measure(g, lines) + pad * 2 // 캔버스 크기 변경 시 font 초기화됨
  c.height = fontSize * lines.length + pad * 2
  g.fillStyle = dark ? '#111' : '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.font = `${fontSize}px ${FONT}`
  g.textBaseline = 'top'
  g.fillStyle = dark ? '#eee' : '#111'
  lines.forEach((l, i) => g.fillText(l, pad, pad + i * fontSize))
  return c
}

export function cardCanvas(text, { name = '', date = new Date() } = {}) {
  const lines = text.trimEnd().split('\n'), fs = 8, pad = 32
  const c = document.createElement('canvas'), g = c.getContext('2d')
  g.font = `${fs}px ${FONT}`
  const bodyW = measure(g, lines)
  const W = Math.max(bodyW, 260) + pad * 2
  const lh = 16
  const bodyH = fs * lines.length
  const H = pad + lh * 2 + bodyH + lh * 5 + 60 + lh * 3 + pad
  c.width = W
  c.height = H
  g.fillStyle = '#fafaf7'
  g.fillRect(0, 0, W, H)
  g.textBaseline = 'top'
  const dash = '- '.repeat(Math.floor((W - pad * 2) / g.measureText('- ').width)).trimEnd()
  let y = pad
  g.fillStyle = '#111'
  g.font = `bold 14px ${FONT}`
  g.textAlign = 'center'
  g.fillText('ASCII RECEIPT', W / 2, y)
  y += lh * 1.5
  g.font = `12px ${FONT}`
  g.fillText(dash, W / 2, y)
  y += lh * 1.2
  g.textAlign = 'left'
  g.font = `${fs}px ${FONT}`
  const x0 = Math.round((W - bodyW) / 2)
  lines.forEach((l, i) => g.fillText(l, x0, y + i * fs))
  y += bodyH + lh * 0.8
  g.font = `12px ${FONT}`
  g.textAlign = 'center'
  g.fillText(dash, W / 2, y)
  y += lh * 1.5
  const d = new Date(date)
  const ds = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  g.textAlign = 'left'
  g.fillText(`NAME  ${name}`, pad, y)
  g.textAlign = 'right'
  g.fillText(`DATE  ${ds}`, W - pad, y)
  y += lh * 2
  g.fillStyle = '#111'
  for (let x = pad; x < W - pad; ) {
    const w = 1 + Math.floor(Math.random() * 3)
    g.fillRect(x, y, w, 50)
    x += w + 1 + Math.floor(Math.random() * 3)
  }
  y += 50 + lh
  g.textAlign = 'center'
  g.fillStyle = '#ff5a4e'
  g.font = `9px ${FONT}`
  g.fillText('THANK YOU', W / 2, y)
  return c
}

export async function encodeGif(canvases, delayMs = 100) {
  const { width: w, height: h } = canvases[0]
  const tmp = document.createElement('canvas')
  tmp.width = w
  tmp.height = h
  const g = tmp.getContext('2d', { willReadFrequently: true })
  const enc = GIFEncoder()
  for (const cv of canvases) {
    g.clearRect(0, 0, w, h)
    g.drawImage(cv, 0, 0)
    const { data } = g.getImageData(0, 0, w, h)
    const palette = quantize(data, 256)
    enc.writeFrame(applyPalette(data, palette), w, h, { palette, delay: delayMs, repeat: 0 })
  }
  enc.finish()
  return new Blob([enc.bytes()], { type: 'image/gif' })
}

export function download(blob, name) {
  if (!blob) return // 캔버스가 너무 크면 toBlob이 null
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000) // 바로 해제하면 Safari에서 저장이 취소됨
}
