// RGBA 픽셀 → 아스키 문자. 문자 세트는 앞쪽이 "비어 보이는" 문자.
export function pixelsToAscii(d, cols, rows, chars, invert, color) {
  chars ||= ' .#'
  let text = '', html = ''
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3] / 255
      // 투명한 픽셀은 배경(흰색)으로 취급
      let l = ((0.299 * r + 0.587 * g + 0.114 * b) / 255) * a + (1 - a)
      if (!invert) l = 1 - l
      const c = chars[Math.min(chars.length - 1, Math.floor(l * chars.length))]
      text += c
      if (color) html += `<span style="color:rgb(${r},${g},${b})">${c === '<' ? '&lt;' : c === '&' ? '&amp;' : c}</span>`
    }
    text += '\n'
    if (color) html += '\n'
  }
  return { text, html }
}

// 점자 한 칸 = 2x4 점. 점 위치별 비트 (유니코드 점자 배치)
const DOT = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]]

// 카톡 같은 비고정폭 글꼴에서도 줄이 안 어긋나도록 점자(U+2800~)로 변환.
// 빈 칸은 U+2800 대신 점 하나(⠄): 카톡이 U+2800을 공백으로 보고 줄바꿈·앞공백 삭제를 함
// Otsu: 밝기 분포를 두 덩어리로 가장 잘 나누는 기준값 (0~255)
export function otsu(lum) {
  const hist = new Array(256).fill(0)
  for (const v of lum) hist[v]++
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0, wB = 0, best = 0, t = 128
  for (let i = 0; i < 256; i++) {
    wB += hist[i]
    const wF = lum.length - wB
    if (!wB || !wF) continue
    sumB += i * hist[i]
    const diff = sumB / wB - (sum - sumB) / wF, v = wB * wF * diff * diff
    if (v > best) { best = v; t = i + 0.5 } // 경계값: i 이하가 어두운 쪽
  }
  return t
}

export function pixelsToBraille(d, w, h, invert) {
  // 축소하면 가는 선이 연한 회색이 되므로 고정 50% 대신 그림마다 기준값을 계산
  const lum = new Uint8Array(w * h)
  for (let p = 0; p < w * h; p++) {
    const i = p * 4, a = d[i + 3] / 255
    lum[p] = Math.round((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) * a + 255 * (1 - a))
  }
  const t = otsu(lum)
  let text = ''
  for (let cy = 0; cy < h; cy += 4) {
    for (let cx = 0; cx < w; cx += 2) {
      let bits = 0
      for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) {
        if (cx + x >= w || cy + y >= h) continue
        if ((lum[(cy + y) * w + cx + x] < t) !== invert) bits |= DOT[y][x]
      }
      text += bits ? String.fromCharCode(0x2800 + bits) : '⠄'
    }
    text += '\n'
  }
  return text
}

function sample(el, w, h, cols, rows, contrast, cv) {
  cv.width = cols
  cv.height = rows
  const cx = cv.getContext('2d', { willReadFrequently: true })
  cx.filter = `contrast(${contrast}%)`
  cx.drawImage(el, 0, 0, cols, rows)
  return cx.getImageData(0, 0, cols, rows).data
}

// 이미지/영상 요소를 캔버스로 축소해서 변환
export function elementToAscii(el, w, h, opt, cv) {
  const cols = opt.cols
  const rows = Math.max(1, Math.round((cols * h) / w * 0.5)) // 글자 칸이 세로로 약 2배라서 0.5
  return pixelsToAscii(sample(el, w, h, cols, rows, opt.contrast, cv), cols, rows, opt.chars, opt.invert !== opt.dark, opt.color)
}

// shortcut: 너비 30칸 고정(모바일 카톡 말풍선 기준 추정), 줄바꿈되면 슬라이더로 빼기
export function elementToBraille(el, w, h, opt, cv, cells = 30) {
  const pw = cells * 2, ph = Math.max(4, Math.round((pw * h) / w)), k = 4
  // 점 하나당 k×k로 크게 뽑은 뒤 가장 진한 픽셀을 씀: 평균내면 가는 선이 사라짐
  const big = sample(el, w, h, pw * k, ph * k, opt.contrast, cv)
  const pick = invert => (a, b) => (invert ? a > b : a < b)
  const darker = pick(opt.invert)
  const d = new Uint8ClampedArray(pw * ph * 4)
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    let best = -1, bl = 0
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const s = ((y * k + j) * pw * k + x * k + i) * 4, a = big[s + 3] / 255
      const l = (0.299 * big[s] + 0.587 * big[s + 1] + 0.114 * big[s + 2]) * a + 255 * (1 - a)
      if (best < 0 || darker(l, bl)) { best = s; bl = l }
    }
    d.set(big.subarray(best, best + 4), (y * pw + x) * 4)
  }
  return pixelsToBraille(d, pw, ph, opt.invert)
}
