import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pixelsToAscii, pixelsToBraille, pixelsToEmoji, pixelsToPhrase, PRESETS } from './ascii.js'

const px = (...rgba) => new Uint8ClampedArray(rgba)

test('흰색은 첫 문자, 검은색은 마지막 문자', () => {
  const d = px(255, 255, 255, 255, 0, 0, 0, 255)
  assert.equal(pixelsToAscii(d, 2, 1, ' .#', false, false).text, ' #\n')
})

test('반전하면 반대로', () => {
  const d = px(255, 255, 255, 255, 0, 0, 0, 255)
  assert.equal(pixelsToAscii(d, 2, 1, ' .#', true, false).text, '# \n')
})

test('투명 픽셀은 배경 취급', () => {
  assert.equal(pixelsToAscii(px(0, 0, 0, 0), 1, 1, ' .#', false, false).text, ' \n')
})

test('컬러 모드는 < 를 이스케이프', () => {
  const { html } = pixelsToAscii(px(0, 0, 0, 255), 1, 1, '<', false, true)
  assert.match(html, /&lt;/)
})

test('점자: 2x4 전부 검정이면 ⣿, 전부 흰색이면 공백 아닌 ⠄', () => {
  const black = new Uint8ClampedArray(2 * 4 * 4).fill(0).map((v, i) => (i % 4 === 3 ? 255 : 0))
  const white = new Uint8ClampedArray(2 * 4 * 4).fill(255)
  assert.equal(pixelsToBraille(black, 2, 4, false), '⣿\n')
  assert.equal(pixelsToBraille(white, 2, 4, false), '⠄\n')
})

test('점자: 왼쪽 위 점 하나만', () => {
  const d = new Uint8ClampedArray(2 * 4 * 4).fill(255)
  d[0] = d[1] = d[2] = 0
  assert.equal(pixelsToBraille(d, 2, 4, false), '⠁\n')
})

test('점자: 흰 배경 위 연한 회색 선(축소된 가는 선)도 점이 찍힘', () => {
  const d = new Uint8ClampedArray(2 * 4 * 4).fill(255)
  for (const p of [0, 2, 4, 6]) d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = 200 // 왼쪽 열만 회색
  assert.equal(pixelsToBraille(d, 2, 4, false), '⡇\n')
})

test('이모지: 빨강→🟥, 흰색/투명→⬜', () => {
  assert.equal(pixelsToEmoji(px(220, 50, 50, 255, 255, 255, 255, 255, 0, 0, 0, 0), 3, 1), '🟥⬜⬜\n')
})

test('문장: 검정 2칸+흰 1칸', () => {
  assert.equal(pixelsToPhrase(px(0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255), 3, 1, 'ab', false), 'ab \n')
})

test('문장: 한글이면 빈칸은 전각 공백, 프리셋 한글은 전각 공백으로 시작', () => {
  assert.equal(pixelsToPhrase(px(255, 255, 255, 255), 1, 1, '가', false), '　\n')
  assert.equal(PRESETS['한글'][0], '　')
})
