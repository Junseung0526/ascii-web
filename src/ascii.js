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
// 빈 칸도 공백 대신 U+2800 이라 앞쪽 공백이 잘리지 않음.
export function pixelsToBraille(d, w, h, invert) {
  let text = ''
  for (let cy = 0; cy < h; cy += 4) {
    for (let cx = 0; cx < w; cx += 2) {
      let bits = 0
      for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) {
        if (cx + x >= w || cy + y >= h) continue
        const i = ((cy + y) * w + cx + x) * 4, a = d[i + 3] / 255
        const l = ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255) * a + (1 - a)
        if ((l < 0.5) !== invert) bits |= DOT[y][x]
      }
      text += String.fromCharCode(0x2800 + bits)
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
  const pw = cells * 2, ph = Math.max(4, Math.round((pw * h) / w))
  return pixelsToBraille(sample(el, w, h, pw, ph, opt.contrast, cv), pw, ph, opt.invert)
}
