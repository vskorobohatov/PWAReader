import { unzipSync, gunzipSync } from 'fflate'
import { ParseError } from './errors'

export const MAX_UNPACKED_BYTES = 60 * 1024 * 1024

function isZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b
}

/**
 * Detects the container (raw XML, gzip, or ZIP) and returns the FB2 XML bytes.
 * Throws ParseError on corrupt or oversize archives (zip-bomb guard).
 */
export function unpackContainer(bytes: Uint8Array): Uint8Array {
  if (isZip(bytes)) {
    let total = 0
    let entries: Record<string, Uint8Array>
    try {
      entries = unzipSync(bytes, {
        filter: (file) => {
          if (file.name.endsWith('/')) return false
          total += file.originalSize
          if (total > MAX_UNPACKED_BYTES) return false
          return true
        },
      })
    } catch {
      throw new ParseError('Could not open archive — the file appears to be corrupt.')
    }
    const names = Object.keys(entries)
    if (names.length === 0) throw new ParseError('Archive contains no files.')
    const main =
      names.find((n) => /\.fb2$/i.test(n)) ??
      names.find((n) => /\.xml$/i.test(n)) ??
      names[0]
    return entries[main]
  }
  if (isGzip(bytes)) {
    try {
      return gunzipSync(bytes)
    } catch {
      throw new ParseError('Could not decompress the file — it appears to be corrupt.')
    }
  }
  return bytes
}