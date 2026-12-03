import { useEffect, useRef, useState } from 'react'
import { elementToAscii, elementToBraille } from './ascii.js'

const SLIDERS = [['cols', '가로 글자 수', 40, 300], ['fs', '글자 크기', 4, 16], ['contrast', '대비', 50, 250]]
const TOGGLES = [['invert', '반전'], ['color', '컬러'], ['dark', '다크 배경']]
const KEYS = { o: 'open', c: 'copy', k: 'kakao', s: 'save', p: 'png', ' ': 'play' }

function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

export default function App() {
  const [opt, setOpt] = useState({ cols: 140, fs: 8, contrast: 120, chars: ' .:-=+*#%@', invert: false, color: false, dark: false })
  const [media, setMedia] = useState(null) // { el, kind, url }
  const [msg, setMsg] = useState('')
  const [over, setOver] = useState(false)
  const outRef = useRef(null)
  const fileRef = useRef(null)
  const textRef = useRef('')
  const cvRef = useRef(null)
  cvRef.current ||= document.createElement('canvas')

  function load(file) {
    if (!file) return
    const kind = file.type.split('/')[0]
    if (kind !== 'image' && kind !== 'video') return setMsg('이미지나 영상 파일만 됩니다')
    const url = URL.createObjectURL(file)
    const el = document.createElement(kind === 'image' ? 'img' : 'video')
    el.onerror = () => setMsg(kind === 'image' ? '이미지를 읽지 못했습니다' : '이 영상 형식은 브라우저가 못 읽습니다')
    const ready = () => {
      setMedia((prev) => {
        if (prev) { prev.el.pause?.(); URL.revokeObjectURL(prev.url) }
        return { el, kind, url }
      })
      setMsg(file.name)
    }
    if (kind === 'image') el.onload = ready
    else {
      Object.assign(el, { muted: true, loop: true, playsInline: true })
      el.onloadeddata = () => { el.play().catch(() => {}); ready() }
    }
    el.src = url
  }

  // 설정이나 파일이 바뀌면 다시 그림. 영상은 매 프레임.
  // 출력은 DOM에 직접 씀: 프레임마다 수만 개 span을 React state로 돌리면 너무 느림
  useEffect(() => {
    if (!media) return
    const { el, kind } = media
    const draw = () => {
      const w = kind === 'image' ? el.naturalWidth : el.videoWidth
      const h = kind === 'image' ? el.naturalHeight : el.videoHeight
      const r = elementToAscii(el, w, h, opt, cvRef.current)
      textRef.current = r.text
      if (opt.color) outRef.current.innerHTML = r.html
      else outRef.current.textContent = r.text
    }
    draw() // 일시정지 중에 설정을 바꿔도 바로 반영
    if (kind === 'image') return
    let raf
    const tick = () => { if (!el.paused) draw(); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [media, opt])

  const act = {
    open: () => fileRef.current.click(),
    play: () => { const v = media?.kind === 'video' && media.el; if (v) v.paused ? v.play() : v.pause() },
    copy: () => textRef.current && navigator.clipboard.writeText(textRef.current).then(() => setMsg('복사했습니다'), () => setMsg('복사 실패')),
    kakao: () => {
      if (!media) return
      const { el, kind } = media
      const w = kind === 'image' ? el.naturalWidth : el.videoWidth
      const h = kind === 'image' ? el.naturalHeight : el.videoHeight
      navigator.clipboard.writeText(elementToBraille(el, w, h, opt, document.createElement('canvas')))
        .then(() => setMsg('카톡용(점자)으로 복사했습니다'), () => setMsg('복사 실패'))
    },
    save: () => textRef.current && download(new Blob([textRef.current], { type: 'text/plain' }), 'ascii.txt'),
    png: () => {
      if (!textRef.current) return
      const lines = textRef.current.trimEnd().split('\n'), fs = 14
      const c = document.createElement('canvas'), g = c.getContext('2d')
      const font = `${fs}px Menlo,monospace`
      g.font = font
      c.width = Math.ceil(g.measureText('M').width * lines[0].length) + 20
      c.height = fs * lines.length + 20
      g.fillStyle = opt.dark ? '#111' : '#fff'
      g.fillRect(0, 0, c.width, c.height)
      g.font = font
      g.textBaseline = 'top'
      g.fillStyle = opt.dark ? '#eee' : '#111'
      lines.forEach((l, i) => g.fillText(l, 10, 10 + i * fs))
      c.toBlob((b) => download(b, 'ascii.png'))
    },
  }

  // 단축키, 드래그앤드롭, 붙여넣기 (창 전체)
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.matches('input') || e.metaKey || e.ctrlKey) return
      const k = KEYS[e.key.toLowerCase()]
      if (k) { e.preventDefault(); act[k]() }
    }
    const onOver = (e) => { e.preventDefault(); setOver(true) }
    const onLeave = () => setOver(false)
    const onDrop = (e) => { e.preventDefault(); setOver(false); load(e.dataTransfer.files[0]) }
    const onPaste = (e) => load([...e.clipboardData.files][0])
    const ev = { keydown: onKey, dragover: onOver, dragleave: onLeave, drop: onDrop, paste: onPaste }
    for (const k in ev) addEventListener(k, ev[k])
    return () => { for (const k in ev) removeEventListener(k, ev[k]) }
  })

  const set = (k, v) => setOpt((o) => ({ ...o, [k]: v }))

  return (
    <div className={`app${opt.dark ? ' dark' : ''}`}>
      <main>
        {!media && (
          <div id="drop" className={over ? 'on' : ''} tabIndex={0} role="button" onClick={act.open}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && act.open()}>
            이미지나 영상을 끌어다 놓거나<br />클릭해서 고르세요<br /><br />(붙여넣기 ⌘V도 됩니다)
          </div>
        )}
        <pre id="out" ref={outRef} style={{ fontSize: opt.fs }} />
      </main>
      <aside>
        <h1>ASCII 변환기 <span>image · video</span></h1>
        <hr />
        <button onClick={act.open}>파일 열기 <kbd>O</kbd></button>
        <button onClick={act.play}>재생 / 일시정지 <kbd>Space</kbd></button>
        <hr />
        {SLIDERS.map(([k, name, min, max]) => (
          <label key={k}>{name}
            <input type="range" min={min} max={max} value={opt[k]} onChange={(e) => set(k, +e.target.value)} />
            <output>{opt[k]}</output>
          </label>
        ))}
        <label>문자 세트 <input type="text" spellCheck={false} value={opt.chars} onChange={(e) => set('chars', e.target.value)} /></label>
        {TOGGLES.map(([k, name]) => (
          <label key={k}>{name} <input type="checkbox" checked={opt[k]} onChange={(e) => set(k, e.target.checked)} /></label>
        ))}
        <hr />
        <button onClick={act.copy}>텍스트 복사 <kbd>C</kbd></button>
        <button onClick={act.kakao}>카톡용 복사 (점자) <kbd>K</kbd></button>
        <button onClick={act.save}>.txt 저장 <kbd>S</kbd></button>
        <button onClick={act.png}>PNG 저장 <kbd>P</kbd></button>
        <hr />
        <div id="msg">{msg}</div>
        <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={(e) => load(e.target.files[0])} />
      </aside>
    </div>
  )
}
