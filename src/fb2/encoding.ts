export interface DecodedXml {
  text: string
  encoding: string
}

/**
 * Decodes FB2 bytes to a string using the WHATWG encoding chain:
 * BOM sniff → XML declaration → UTF-8 (fatal) → windows-1251 → UTF-8 (lossy).
 */
export function decodeXml(bytes: Uint8Array): DecodedXml {
  // UTF-8 BOM
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: decode(bytes.subarray(3), 'utf-8', 'utf-8'), encoding: 'utf-8 (BOM)' }
  }
  // UTF-16 BOMs
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: decode(bytes.subarray(2), 'utf-16le', 'utf-16le'), encoding: 'utf-16le (BOM)' }
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: decode(bytes.subarray(2), 'utf-16be', 'utf-16be'), encoding: 'utf-16be (BOM)' }
  }
  // XML declaration encoding="..."
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 300))
  const declared = /encoding\s*=\s*["']([^"']+)["']/i.exec(head)?.[1]
  if (declared) {
    try {
      const text = new TextDecoder(declared, { fatal: true }).decode(bytes)
      return { text, encoding: declared }
    } catch {
      // fall through to heuristics; declaration may name an unsupported label
    }
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' }
  } catch {
    // very likely cp1251 — dominant legacy encoding for FB2
  }
  try {
    const text = new TextDecoder('windows-1251', { fatal: true }).decode(bytes)
    return { text, encoding: 'windows-1251' }
  } catch {
    return { text: decode(bytes, 'utf-8', 'utf-8'), encoding: 'utf-8 (lossy)' }
  }
}

function decode(bytes: Uint8Array, label: string, fallback: string): string {
  try {
    return new TextDecoder(label, { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder(fallback).decode(bytes)
  }
}