// Generates e2e fixture books in e2e-fixtures/.
// Run: node scripts/gen-fixtures.mjs
import zlib from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync, strToU8 } from 'fflate'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'e2e-fixtures')
fs.mkdirSync(outDir, { recursive: true })

// ---------- minimal PNG encoder ----------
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
function makePng(w, h, rgb, borderRgb) {
  const raw = Buffer.alloc(h * (w * 4 + 1))
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1)
    raw[row] = 0
    for (let x = 0; x < w; x++) {
      const i = row + 1 + x * 4
      const isBorder = x < 3 || y < 3 || x >= w - 3 || y >= h - 3
      const c = isBorder && borderRgb ? borderRgb : rgb
      raw[i] = c[0]
      raw[i + 1] = c[1]
      raw[i + 2] = c[2]
      raw[i + 3] = 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
const coverB64 = makePng(120, 160, [196, 128, 60], [90, 55, 25]).toString('base64')
const illB64 = makePng(80, 60, [120, 144, 160], [60, 70, 85]).toString('base64')

// ---------- cp1251 encoder (limited charset for fixtures) ----------
function toCp1251(str) {
  const out = []
  for (const ch of str) {
    const cp = ch.codePointAt(0)
    if (cp < 128) out.push(cp)
    else if (cp >= 0x410 && cp <= 0x42f) out.push(cp - 0x410 + 0xc0)
    else if (cp >= 0x430 && cp <= 0x44f) out.push(cp - 0x430 + 0xe0)
    else if (ch === 'Ё') out.push(0xa8)
    else if (ch === 'ё') out.push(0xb8)
    else if (ch === '«') out.push(0xab)
    else if (ch === '»') out.push(0xbb)
    else if (ch === '—') out.push(0x97)
    else if (ch === '“') out.push(0x93)
    else if (ch === '”') out.push(0x94)
    else if (ch === '№') out.push(0xb9)
    else throw new Error(`no cp1251 mapping for U+${cp.toString(16)}`)
  }
  return Uint8Array.from(out)
}

const filler = (n, seed) =>
  Array.from({ length: n }, (_, i) => {
    const words = [
      'the', 'quiet', 'hour', 'settled', 'over', 'the', 'small', 'town',
      'like', 'warm', 'dust', 'on', 'unfinished', 'letters', 'and', 'nobody',
      'thought', 'to', 'move', 'while', 'the', 'evening', 'lasted', 'and',
      'the', 'lamplight', 'stretched', 'its', 'amber', 'sentence', 'across',
      'the', 'floor', `(${seed}.${i})`,
    ]
    return `<p>${words.join(' ')}.</p>`
  }).join('\n      ')
// ---------- fixture 1: feature-rich UTF-8 book ----------
const quietHours = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
  <description>
    <title-info>
      <genre>fiction</genre>
      <genre>short_stories</genre>
      <author>
        <first>Ada</first>
        <middle-name>M</middle-name>
        <last-name>Meridian</last-name>
        <email>ada@example.com</email>
      </author>
      <author>
        <first>Bo</first>
        <last-name>Kristiansen</last-name>
      </author>
      <book-title>Quiet Hours</book-title>
      <annotation>An anthology of small moments, told slowly.</annotation>
      <annotation>The second annotation adds nothing but style.</annotation>
      <date value="2020-01-01">2020</date>
      <translator>Ivy Translator</translator>
      <publisher>Northwind Press</publisher>
      <isbn>978-1234567001</isbn>
      <keywords>silence, evening, rain</keywords>
    </title-info>
    <document-info>
      <author><first>Doc</first><last-name>Author</last-name></author>
      <date value="2020-06-01">2020-06-01</date>
      <program-used>Fixture generator</program-used>
    </document-info>
  </description>
  <body>
    <section id="cover">
      <image l:href="#cover_img"/>
    </section>
    <section id="ch1">
      <title><p>Chapter One: The Rain Room</p><subtitle>on patience</subtitle></title>
      <p>It rained for <strong>three days</strong>, and <em>nobody</em> minded. The kettle <i>whistled</i>, the <u>floorboards</u> settled, and the cat wrote small <strike>storms</strike> on the window. She used the term <code>meow()</code> exactly once, E=mc<sup>2</sup> style, while H<sub>2</sub>O stayed warm on the <big>old</big> <small>stove</small>.</p>
      <p>There is a note about rain<a l:href="#note1">1</a> here, and a link to <a l:href="#ch2">Chapter Two</a>, or to the <a l:href="https://example.com">outside world</a>.</p>
      <empty-line/>
      <poem>
        <epigraph><p>“Rain makes rooms smaller.”</p></epigraph>
        <stanza>
          <verse>the kettle sings</verse>
          <verse>a low brass <i>goodbye</i></verse>
        </stanza>
        <stanza>
          <verse>and the cat counts hours</verse>
          <verse>in <canvas row="1" column="2">soft decimal code</canvas></verse>
        </stanza>
        <text-author>Ada Meridian</text-author>
      </poem>
      <table>
        <tr><th><p>Hour</p></th><th><p>Mood</p></th></tr>
        <tr><td><p>Dusk</p></td><td><p>Amber</p></td></tr>
        <tr><td><p>Night</p></td><td><p>Indigo</p></td></tr>
      </table>
    </section>
    <section id="ch2">
      <title><p>Chapter Two: The Long Corridor</p></title>
      ${filler(24, 2)}
      <citation>
        <p>“We read to know we are not alone.”</p>
      </citation>
      <section id="ch2s1">
        <title><p>2.1 The Window</p></title>
        <p>The window gave back the rain in miniature, a smaller argument, better settled.</p>
      </section>
      <image l:href="#ill1" alt="A window at dusk"/>
      ${filler(12, 3)}
    </section>
    <section id="ch3">
      <title><p>Chapter Three: Morning</p></title>
      ${filler(10, 4)}
      <subtitle>and so the hours passed</subtitle>
    </section>
  </body>
  <body name="notes">
    <section id="note1">
      <title><p>About rain</p></title>
      <p>The rain was, technically, drizzle. The distinction mattered to nobody in the rain room.</p>
    </section>
  </body>
  <binary id="cover_img" content-type="image/png">${coverB64}</binary>
  <binary id="ill1" content-type="image/png">${illB64}</binary>
</FictionBook>
`
// ---------- fixture 2: minimal UTF-8 book ----------
const longVoyage = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
  <description>
    <title-info>
      <genre>adventure</genre>
      <author><first>Bo</first><last-name>Kristiansen</last-name></author>
      <book-title>The Long Voyage</book-title>
      <annotation>A very small sea story.</annotation>
    </title-info>
  </description>
  <body>
    <section id="c1">
      <title><p>Departure</p></title>
      <p>The harbor lights went out one by one, and the <em>Havanna</em> slipped into the dark.</p>
    </section>
    <section id="c2">
      <title><p>Open Water</p></title>
      ${filler(8, 5)}
    </section>
  </body>
</FictionBook>
`

// ---------- fixture 3: cp1251-encoded Russian book ----------
const cp1251Xml = `<?xml version="1.0" encoding="windows-1251"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
  <description>
    <title-info>
      <genre>Проза</genre>
      <author><first>Анна</first><last-name>Северная</last-name></author>
      <book-title>Тихие часы</book-title>
      <annotation>Короткий рассказ о вечернем свете.</annotation>
    </title-info>
  </description>
  <body>
    <section id="gl1">
      <title><p>Глава первая</p></title>
      <p>Вечер опускался на город slowly, and the lamps came on «one by one» — like quiet answers to an unasked question. Ёжик шёл по мостовой.</p>
      <p>№ 12. “Как тебе здесь?” — спросила она. И ответ № 2: «Тихо».</p>
    </section>
    <section id="gl2">
      <title><p>Глава вторая</p></title>
      <p>Ночь была тише, чем обещал день, and the river carried its indigo sentence onward.</p>
    </section>
  </body>
</FictionBook>
`

fs.writeFileSync(path.join(outDir, 'quiet-hours.fb2'), quietHours, 'utf-8')
fs.writeFileSync(path.join(outDir, 'long-voyage.fb2'), longVoyage, 'utf-8')
fs.writeFileSync(path.join(outDir, 'tihie-chasy.fb2'), toCp1251(cp1251Xml))
const zip = zipSync({ 'long-voyage.fb2': strToU8(longVoyage) })
fs.writeFileSync(path.join(outDir, 'voyage-zip.fb2.zip'), zip)
fs.writeFileSync(
  path.join(outDir, 'corrupt.fb2'),
  '<?xml version="1.0"?><FictionBook><description><title-info><book-title>Broken',
)

console.log('fixtures written:', fs.readdirSync(outDir).join(', '))