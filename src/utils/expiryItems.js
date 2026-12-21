// The training, check and document items a pilot can add to the Roster tool's Expiry tab (from the airline's
// "Training and Other Expiry Dates" list). `icon` names a drawing in ExpiryIcon.jsx. Pure.
export const EXPIRY_ITEMS = [
  { code: 'MED_OD', name: 'Medical', icon: 'medical' },
  { code: 'LPC_OD', name: 'Licence Prof Check', icon: 'licence' },
  { code: 'IR_OD', name: 'Instrument Rating', icon: 'instrument' },
  { code: 'OPC_OD', name: 'Operator Prof Check', icon: 'check' },
  { code: 'LC737', name: 'Line Check B737', icon: 'check' },
  { code: 'DIL', name: 'DIL Rated', icon: 'check' },
  { code: 'L737', name: 'Landing Qual B737', icon: 'landing' },
  { code: 'T737', name: 'Takeoff Qual B737', icon: 'takeoff' },
  { code: 'AR_OD', name: 'RNP AR', icon: 'approach' },
  { code: 'RNP_OD', name: 'RNP4, 10, A, APCH', icon: 'approach' },
  { code: 'LV2_OD', name: 'LVO CAT 2', icon: 'approach' },
  { code: 'PRM_OD', name: 'ILS PRM', icon: 'approach' },
  { code: 'GRF_OD', name: 'GRF', icon: 'approach' },
  { code: 'EDT_OD', name: 'EDTO', icon: 'edto' },
  { code: 'RVT_OD', name: 'RVSM, TCAS', icon: 'altitude' },
  { code: 'UPT_OD', name: 'UPRT', icon: 'upset' },
  { code: 'RPF_OD', name: 'RHS (PF)', icon: 'seat' },
  { code: 'RPM_OD', name: 'RHS (PM)', icon: 'seat' },
  { code: 'RFL_OD', name: 'Refuelling', icon: 'fuel' },
  { code: 'CRM', name: 'Crew Resource Mgmt', icon: 'crm' },
  { code: 'DG', name: 'Dangerous Goods', icon: 'hazard' },
  { code: 'SMS_OD', name: 'SMS', icon: 'shieldcheck' },
  { code: 'AVS_OD', name: 'AVSEC', icon: 'shield' },
  { code: 'SEP', name: 'SEP', icon: 'sep' },
  { code: 'DOOR', name: 'Door Drill', icon: 'door' },
  { code: 'FWD_OD', name: 'Fire & Wet Drill', icon: 'fire' },
  { code: 'ELP6', name: 'ELP Level 6', icon: 'elp' },
  { code: 'PASS', name: 'Passport', icon: 'passport' },
  { code: 'STFID', name: 'Staff ID', icon: 'id' },
  { code: 'MAHB', name: 'Airport Pass', icon: 'pass' },
]

export const OTHER = 'other'

const byCode = Object.fromEntries(EXPIRY_ITEMS.map(i => [i.code, i]))
const byName = Object.fromEntries(EXPIRY_ITEMS.map(i => [i.name.toLowerCase(), i]))

// For an entry typed by hand before the picker existed: a few plain words.
const WORDS = [
  [/medical/i, 'medical'], [/passport/i, 'passport'], [/licen[cs]e/i, 'licence'], [/instrument/i, 'instrument'],
  [/line check|proficiency|\bchec?k\b/i, 'check'], [/fire|wet drill/i, 'fire'], [/dangerous|\bdg\b/i, 'hazard'], [/\bcrm\b|resource/i, 'crm'],
  [/avsec|security/i, 'shield'], [/\bsms\b|safety management/i, 'shieldcheck'], [/door/i, 'door'], [/\bid\b|identity|staff/i, 'id'], [/pass\b/i, 'pass'],
  [/edto|etops/i, 'edto'], [/rnp|rvsm|ils|lvo|approach/i, 'approach'],
]

/** The drawing name for a saved entry: its picked item, else its name or a plain word in it, else 'generic'. */
export function iconFor(entry) {
  const picked = byCode[entry.item]
  if (picked) return picked.icon
  const exact = byName[String(entry.text).trim().toLowerCase()]
  if (exact) return exact.icon
  return WORDS.find(([re]) => re.test(entry.text))?.[1] ?? 'generic'
}

