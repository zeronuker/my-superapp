// A country's flag as an emoji, from the name airports.json uses (Windows shows the two letters instead).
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

export function flagOf(country) {
  codes ??= codeByName()
  const code = codes[country]
  return code ? String.fromCodePoint(...[...code].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) : '🏳️'
}
