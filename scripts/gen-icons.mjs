// Generates PWA icons (PNG) without external deps.
// Draws an open-book mark on a warm ink gradient.
import zlib from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'public', 'icons')
fs.mkdirSync(outDir, { recursive: true })

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(size, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1)
    raw[rowStart] = 0 // filter none
    rgba.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4)
  }
  const idat = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function drawIcon(size, { safeZone = 1 } = {}) {
  const buf = Buffer.alloc(size * size * 4)
  const s = size * safeZone
  const off = (size - s) / 2
  // palette
  const bgTop = [34, 29, 25]
  const bgBottom = [20, 16, 13]
  const page = [243, 234, 217]
  const accent = [217, 142, 61]

  // open book geometry (in scaled coords)
  const bookW = s * 0.62
  const bookH = s * 0.4
  const bx = (s - bookW) / 2
  const by = (s - bookH) / 2 + s * 0.02
  const spineW = s * 0.018
  const pageR = s * 0.02
  const lift = s * 0.035 // outer edge lift for open-book feel

  for (let y = 0; y < size; y++) {
    const t = y / (size - 1)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      let r = bgTop[0] + (bgBottom[0] - bgTop[0]) * t
      let g = bgTop[1] + (bgBottom[1] - bgTop[1]) * t
      let b = bgTop[2] + (bgBottom[2] - bgTop[2]) * t

      const px = x - off
      const py = y - off
      if (px >= 0 && py >= 0 && px < s && py < s) {
        // page polygons: left and right of spine, top edge slopes up toward spine
        const inSpine = Math.abs(px - s / 2) < spineW
        if (inSpine && py > by - lift && py < by + bookH + spineW) {
          r = accent[0]; g = accent[1]; b = accent[2]
        } else {
          const left = px < s / 2
          const dx = left ? s / 2 - px : px - s / 2
          const pageTop = by - lift + (dx / (bookW / 2)) * lift * 2 * 0.5
          const pageBottom = by + bookH - (dx / (bookW / 2)) * lift * 0.5
          const inX = dx > spineW && dx < bookW / 2
          // rounded-ish corners
          const nearCornerY =
            py < pageTop + pageR || py > pageBottom - pageR
          const cornerCut =
            nearCornerY &&
            (dx < spineW + pageR || dx > bookW / 2 - pageR)
          if (inX && py > pageTop && py < pageBottom && !cornerCut) {
            // subtle page shading near spine
            const shade = 1 - Math.min(1, (bookW / 2 - dx) / (bookW * 0.5)) * 0.06
            r = page[0] * shade; g = page[1] * shade; b = page[2] * shade
            // page lines on right page
            if (!left && dx > s * 0.08) {
              const lineGap = s * 0.045
              const ly = (py - pageTop) % lineGap
              if (ly < s * 0.008 && py > pageTop + s * 0.05 && py < pageBottom - s * 0.05) {
                r *= 0.82; g *= 0.82; b *= 0.82
              }
            }
          }
        }
      }
      buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = 255
    }
  }
  return encodePng(size, buf)
}

fs.writeFileSync(path.join(outDir, 'icon-192.png'), drawIcon(192))
fs.writeFileSync(path.join(outDir, 'icon-512.png'), drawIcon(512))
fs.writeFileSync(path.join(outDir, 'icon-512-maskable.png'), drawIcon(512, { safeZone: 0.72 }))
console.log('icons written to public/icons')