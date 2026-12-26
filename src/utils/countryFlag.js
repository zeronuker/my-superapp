// A country's two-letter code (for its flag), from the name airports.json uses.
const ALIASES = { 'Hong Kong': 'HK', Macau: 'MO', Myanmar: 'MM', Turkey: 'TR', 'Czech Republic': 'CZ' }

let codes = null
function codeByName() {
  const names = new Intl.DisplayNames(['en'], { type: 'region' })
  const out = {}
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b)
    const name = names.of(code)
    if (name && name !== code) out[name] ??= code
  }
  return { ...out, ...ALIASES }
}

export function codeOf(country) {
  codes ??= codeByName()
  return codes[country]
}
