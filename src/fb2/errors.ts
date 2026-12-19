export class ParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParseError'
  }
}

export function parseErrorMessage(e: unknown): string {
  if (e instanceof ParseError) return e.message
  if (e instanceof Error) return e.message
  return String(e)
}