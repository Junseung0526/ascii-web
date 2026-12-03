import { useEffect, useRef, useState } from 'react'
import { elementToAscii, elementToBraille, PRESETS } from './ascii.js'
import { startEffect } from './effects.js'
import { textToCanvas, cardCanvas, encodeGif, download } from './exporters.js'

const SLIDERS = [['cols', '가로 글자 수', 8, 300], ['fs', '글자 크기', 4, 16], ['contrast', '대비', 50, 250]]
const TOGGLES = [['invert', '반전'], ['color', '컬러'], ['dark', '다크 배경'], ['mic', '소리 반응']]
const MODES = [['ascii', '아스키'], ['emoji', '이모지 모자이크'], ['phrase', '숨은 문장']]
const EFFECTS = [['none', '없음'], ['matrix', '매트릭스 비'], ['scatter', '마우스로 부수기']]
const KEYS = { o: 'open', w: 'cam', c: 'copy', k: 'kakao', s: 'save', p: 'png', r: 'card', g: 'gif', ' ': 'play' }
const GIF_FRAMES = 30, GIF_DELAY = 100 // 3초

// GIF 용량 줄이기: 프레임 폭 최대 480px (카톡 전송용)
function shrink(src, max = 480) {
  const k = Math.min(1, max / src.width), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(src.width * k))
  c.height = Math.max(1, Math.round(src.height * k))
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height)
  return c
}

const seg = new Intl.Segmenter() // 미러링 시 결합 문자·ZWJ 이모지가 쪼개지지 않게
const size = ({ el, kind }) => (kind === 'image' ? [el.naturalWidth, el.naturalHeight] : [el.videoWidth, el.videoHeight])

function release(m) {
  if (!m) return
  m.el.pause?.()
  if (m.url) URL.revokeObjectURL(m.url)
  m.stream?.getTracks().forEach((t) => t.stop())
}

export default function App() {
  const [opt, setOpt] = useState({
    cols: 140, fs: 8, contrast: 120, chars: PRESETS['기본'], invert: false, color: false, dark: false,
    mic: false, mode: 'ascii', phrase: '생일축하해', effect: 'none', name: '',
  })
  const [media, setMedia] = useState(null) // { el, kind, url?, stream? }
  const [msg, setMsg] = useState('')
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const outRef = useRef(null)
  const fxRef = useRef(null)
  const fileRef = useRef(null)
  const textRef = useRef('')
  const volRef = useRef(0)
  const cvRef = useRef(null)
  cvRef.current ||= document.createElement('canvas')

  const use = (next, name) => { setMedia((prev) => { release(prev); return next }); setMsg(name) }

  function load(file) {
    if (!file) return
    const kind = file.type.split('/')[0]
    if (kind !== 'image' && kind !== 'video') return setMsg('이미지나 영상 파일만 됩니다')
    const url = URL.createObjectURL(file)
    const el = document.createElement(kind === 'image' ? 'img' : 'video')
    el.onerror = () => setMsg(kind === 'image' ? '이미지를 읽지 못했습니다' : '이 영상 형식은 브라우저가 못 읽습니다')
    if (kind === 'image') el.onload = () => use({ el, kind, url }, file.name)
    else {
      Object.assign(el, { muted: true, loop: true, playsInline: true })
      el.onloadeddata = () => { el.play().catch(() => {}); use({ el, kind, url }, file.name) }
    }
    el.src = url
  }

  async function cam() {
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true })
      const el = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream })
      await el.play()
      use({ el, kind: 'video', stream, mirror: true }, '웹캠')
    } catch { stream?.getTracks().forEach((t) => t.stop()); setMsg('카메라를 쓸 수 없습니다 (권한 확인)') }
  }

  // 소리 반응: 마이크 음량(0~1)을 volRef에 계속 기록
  useEffect(() => {
    if (!opt.mic) return
    let stream, ctx, raf, off = false
    navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => {
      if (off) return s.getTracks().forEach((t) => t.stop())
      stream = s
      ctx = new AudioContext()
      const an = ctx.createAnalyser()
      an.fftSize = 512
      ctx.createMediaStreamSource(s).connect(an)
      const buf = new Uint8Array(an.fftSize)
      const tick = () => {
        an.getByteTimeDomainData(buf)
        let sum = 0
        for (const v of buf) sum += ((v - 128) / 128) ** 2
        volRef.current = Math.min(1, Math.sqrt(sum / buf.length) * 4)
        raf = requestAnimationFrame(tick)
      }
      tick()
    }, () => { setMsg('마이크를 쓸 수 없습니다 (권한 확인)'); setOpt((o) => ({ ...o, mic: false })) })
    return () => { off = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close(); volRef.current = 0 }
  }, [opt.mic])

  // 설정이나 파일이 바뀌면 다시 그림. 영상·소리 반응은 매 프레임.
  // 출력은 DOM에 직접 씀: 프레임마다 수만 개 span을 React state로 돌리면 너무 느림
  useEffect(() => {
    if (!media) return
    const { el, kind } = media
    const draw = () => {
      const [w, h] = size(media)
      if (!w || !h) return // 오디오만 있는 영상, 웹캠 첫 프레임 등
      const o = opt.mic ? { ...opt, contrast: opt.contrast * (1 + volRef.current * 2) } : opt
      const r = elementToAscii(el, w, h, o, cvRef.current)
      const text = media.mirror ? r.text.split('\n').map((l) => [...seg.segment(l)].map((s) => s.segment).reverse().join('')).join('\n') : r.text
      textRef.current = text
      if (opt.color && r.html && !media.mirror) outRef.current.innerHTML = r.html
      else outRef.current.textContent = text
    }
    draw() // 일시정지 중에 설정을 바꿔도 바로 반영
    if (kind === 'image' && !opt.mic) return
    let raf
    const tick = () => { if (opt.mic || !el.paused) draw(); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [media, opt])

  // 캔버스 효과 (매트릭스, 부수기)
  useEffect(() => {
    if (!media || opt.effect === 'none') return
    return startEffect(fxRef.current, () => textRef.current, opt.effect, { fontSize: Math.max(opt.fs, 8), dark: opt.effect === 'matrix' || opt.dark })
  }, [media, opt.effect, opt.fs, opt.dark])

  const act = {
    open: () => fileRef.current.click(),
    cam,
    play: () => { const v = media?.kind === 'video' && media.el; if (v) v.paused ? v.play() : v.pause() },
    copy: () => textRef.current && navigator.clipboard.writeText(textRef.current).then(() => setMsg('복사했습니다'), () => setMsg('복사 실패')),
    kakao: () => {
      if (!media) return
      const [w, h] = size(media)
      navigator.clipboard.writeText(elementToBraille(media.el, w, h, opt, document.createElement('canvas')))
        .then(() => setMsg('카톡용(점자)으로 복사했습니다'), () => setMsg('복사 실패'))
    },
    save: () => textRef.current && download(new Blob([textRef.current], { type: 'text/plain' }), 'ascii.txt'),
    png: () => textRef.current && textToCanvas(textRef.current.trimEnd(), { dark: opt.dark }).toBlob((b) => download(b, 'ascii.png')),
    card: () => textRef.current && cardCanvas(textRef.current.trimEnd(), { name: opt.name }).toBlob((b) => download(b, 'ascii-card.png')),
    // 영상·웹캠·효과는 움직이는 동안 3초를 찍고, 정지 이미지는 GIF로 만들 게 없음
    gif: async () => {
      if (!media || busy) return
      const fx = opt.effect !== 'none'
      if (!fx && (media.kind === 'image' || media.el.paused)) return setMsg('GIF는 재생 중인 영상·웹캠이나 효과를 켰을 때 됩니다')
      setBusy(true)
      try {
      const frames = []
      for (let i = 0; i < GIF_FRAMES; i++) {
        setMsg(`GIF 녹화 중 ${i + 1}/${GIF_FRAMES}`)
        if (fx && !fxRef.current) throw new Error('효과가 꺼졌습니다')
        frames.push(shrink(fx ? fxRef.current : textToCanvas(textRef.current.trimEnd(), { dark: opt.dark, fontSize: 10 })))
        await new Promise((r) => setTimeout(r, GIF_DELAY))
      }
      setMsg('GIF 만드는 중…')
      download(await encodeGif(frames, GIF_DELAY), 'ascii.gif')
      setMsg('GIF 저장했습니다 (카톡 움짤로 보내기 OK)')
      } catch (e) { setMsg(`GIF 만들기 실패: ${e.message}`) }
      finally { setBusy(false) }
    },
  }

  // 단축키, 드래그앤드롭, 붙여넣기 (창 전체)
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.matches('input, select') || e.metaKey || e.ctrlKey) return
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
  const fx = media && opt.effect !== 'none'

  return (
    <div className={`app${opt.dark ? ' dark' : ''}`}>
      <main>
        {!media && (
          <div id="drop" className={over ? 'on' : ''} tabIndex={0} role="button" onClick={act.open}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && act.open()}>
            이미지나 영상을 끌어다 놓거나<br />클릭해서 고르세요<br /><br />(붙여넣기 ⌘V, 웹캠 W도 됩니다)
          </div>
        )}
        <pre id="out" ref={outRef} style={{ fontSize: opt.fs, display: fx ? 'none' : undefined }} />
        {fx && <canvas id="fx" ref={fxRef} />}
      </main>
      <aside>
        <h1>ASCII 변환기 <span>image · video</span></h1>
        <hr />
        <button onClick={act.open}>파일 열기 <kbd>O</kbd></button>
        <button onClick={act.cam}>웹캠 거울 <kbd>W</kbd></button>
        <button onClick={act.play}>재생 / 일시정지 <kbd>Space</kbd></button>
        <hr />
        <label>변환 방식
          <select value={opt.mode} onChange={(e) => set('mode', e.target.value)}>
            {MODES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
        {opt.mode === 'phrase' && (
          <label>숨길 문장 <input type="text" value={opt.phrase} onChange={(e) => set('phrase', e.target.value)} /></label>
        )}
        {opt.mode === 'ascii' && (<>
          <label>프리셋
            <select value={Object.keys(PRESETS).find((k) => PRESETS[k] === opt.chars) ?? ''} onChange={(e) => set('chars', PRESETS[e.target.value])}>
              <option value="" disabled>직접 입력</option>
              {Object.keys(PRESETS).map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          <label>문자 세트 <input type="text" spellCheck={false} value={opt.chars} onChange={(e) => set('chars', e.target.value)} /></label>
        </>)}
        <label>효과
          <select value={opt.effect} onChange={(e) => set('effect', e.target.value)}>
            {EFFECTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
        {SLIDERS.map(([k, name, min, max]) => (
          <label key={k}>{name}
            <input type="range" min={min} max={max} value={opt[k]} onChange={(e) => set(k, +e.target.value)} />
            <output>{opt[k]}</output>
          </label>
        ))}
        {TOGGLES.map(([k, name]) => (
          <label key={k}>{name} <input type="checkbox" checked={opt[k]} onChange={(e) => set(k, e.target.checked)} /></label>
        ))}
        <hr />
        <button onClick={act.copy}>텍스트 복사 <kbd>C</kbd></button>
        <button onClick={act.kakao}>카톡용 복사 (점자) <kbd>K</kbd></button>
        <button onClick={act.save}>.txt 저장 <kbd>S</kbd></button>
        <button onClick={act.png}>PNG 저장 <kbd>P</kbd></button>
        <button onClick={act.gif} disabled={busy}>GIF 움짤 저장 <kbd>G</kbd></button>
        <label>카드 이름 <input type="text" value={opt.name} placeholder="이름" onChange={(e) => set('name', e.target.value)} /></label>
        <button onClick={act.card}>프사 카드 저장 <kbd>R</kbd></button>
        <hr />
        <div id="msg">{msg}</div>
        <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={(e) => load(e.target.files[0])} />
      </aside>
    </div>
  )
}
