import { hasFlag } from 'country-flag-icons'

// A country's two-letter code (for its flag), from the name airports.json uses.
// Names airports.json spells differently from the browser's list. Safari calls CN "China mainland".
const ALIASES = {
  China: 'CN', 'Hong Kong': 'HK', Macau: 'MO', Myanmar: 'MM', Turkey: 'TR', 'Czech Republic': 'CZ',
  "Côte d'Ivoire": 'CI', 'Republic of the Congo': 'CG', 'Democratic Republic of the Congo': 'CD',
  'Saint Helena, Ascension and Tristan da Cunha': 'SH', 'São Tomé and Principe': 'ST', 'Western Sahara (disputed territory)': 'EH',
  'Saint Pierre and Miquelon': 'PM', 'United States Minor Outlying Islands': 'UM', 'Saint Vincent and the Grenadines': 'VC',
}

let codes = null
function codeByName() {
  const names = new Intl.DisplayNames(['en'], { type: 'region' })
  const out = {}
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b)
    // flag codes only: dead ones (DD, VD) share a name with a living country
    if (hasFlag(code)) out[names.of(code).replace(/&/g, 'and').replace(/^St\. /, 'Saint ')] ??= code
  }
  return { ...out, ...ALIASES }
}

export function codeOf(country) {
  codes ??= codeByName()
  return codes[country]
}
