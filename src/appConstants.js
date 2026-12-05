import { CHANGELOG } from './changelog'
import { currentVersion } from '@brand/Changelog'

// Single source of truth: the displayed version is always the newest
// changelog entry, so it can never drift out of sync with the changelog.
export const APP_VERSION = currentVersion(CHANGELOG)

// Old swatch ids from before the palette was cut to elogbook's five — kept so previously
// saved/exported settings still resolve to a valid accent.
export const ACCENT_MIGRATION = {
  teal: 'gradient', green: 'emerald',
  mint: 'gradient', blue: 'gradient', cyan: 'gradient', amber: 'gold', coral: 'gold',
}
export const resolveAccentId = (id) => ACCENT_MIGRATION[id] || id || 'gradient'
