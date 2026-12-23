// The training, check and document items a pilot can add to the Roster tool's Expiry tab (from the airline's
// "Training and Other Expiry Dates" list). `icon` names a drawing in ExpiryIcon.jsx. Pure.
export const EXPIRY_ITEMS = [
  { code: 'MED_OD', name: 'Medical', icon: 'medical' },
  { code: 'LPC_OD', name: 'Licence Proficiency Check', icon: 'licence' },
  { code: 'IR_OD', name: 'Instrument Rating', icon: 'instrument' },
  { code: 'OPC_OD', name: 'Operator Proficiency Check', icon: 'check' },
  { code: 'LC737', name: 'Line Check', icon: 'check' },
  { code: 'ELP6', name: 'English Language Proficiency', icon: 'elp' },
  { code: 'CRM', name: 'Crew Resource Management', icon: 'crm' },
  { code: 'DG', name: 'Dangerous Goods', icon: 'hazard' },
  { code: 'SMS_OD', name: 'Safety Management System', icon: 'shieldcheck' },
  { code: 'AVS_OD', name: 'Aviation Security', icon: 'shield' },
  { code: 'SEP', name: 'Safety and Emergency Procedures', icon: 'sep' },
  { code: 'DOOR', name: 'Door Drill', icon: 'door' },
  { code: 'FWD_OD', name: 'Fire and Wet Drill', icon: 'fire' },
  { code: 'PASS', name: 'Passport', icon: 'passport' },
  { code: 'STFID', name: 'Staff Identification Card', icon: 'id' },
  { code: 'MAHB', name: 'Airport Pass', icon: 'pass' },
]

export const OTHER = 'other'

// The add list's group titles, each with the first item under it (EXPIRY_ITEMS is in group order).
const GROUP_STARTS = { MED_OD: 'Licence and Checks', CRM: 'Ground and Safety', PASS: 'Documents' }
export const EXPIRY_OPTIONS = [
  ...EXPIRY_ITEMS.flatMap(i => [...(GROUP_STARTS[i.code] ? [{ heading: GROUP_STARTS[i.code] }] : []), { value: i.code, label: i.name }]),
  { value: OTHER, label: 'Others', style: { paddingLeft: 10 } }, // in no group, so not indented
]

/** What a saved entry is called: a picked item shows today's wording. */
export const qualName = e => EXPIRY_ITEMS.find(i => i.code === e.item)?.name ?? e.text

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

