// Presentation-only discovery metadata. Never use this registry to grant entitlements.
// Planned products are deliberately excluded from public navigation.
const entries = [
  { id: 'daily-practice', label: 'KINDELORA Daily Practice', href: '/daily-practice.html', group: 'wellbeing', visibility: 'discoverable' },
  { id: 'wellbeing', label: 'Wellbeing Hub', href: '/wellbeing-start.html', group: 'wellbeing', visibility: 'discoverable' },
  { id: 'reflect', label: 'KINDELORA REFLECT', href: '/wellbeing/reflect.html', group: 'wellbeing', visibility: 'discoverable' },
  { id: 'seren', label: 'SEREN', href: '/seren-sample.html', group: 'wellbeing', visibility: 'discoverable' },
  { id: 'affirmations', label: 'Affirmations', href: '/affirmation-library.html', group: 'inspiration', visibility: 'discoverable' },
  { id: 'monday', label: 'Motivational Monday', href: '/motivational-monday.html', group: 'inspiration', visibility: 'discoverable' },
  { id: 'kindness', label: 'Kindness Studio', href: '/kindness-studio.html', group: 'kindness', visibility: 'discoverable' },
  { id: 'plus', label: 'KINDELORA PLUS', href: '/discover-plus.html', group: 'membership', visibility: 'discoverable' },
  { id: 'vision', label: 'VISION', group: 'wellbeing', visibility: 'planned' },
  { id: 'wisdom', label: 'WISDOM', group: 'wellbeing', visibility: 'planned' },
  { id: 'perspective', label: 'PERSPECTIVE', group: 'wellbeing', visibility: 'planned' },
  { id: 'journeys', label: 'JOURNEYS', group: 'wellbeing', visibility: 'planned' },
  { id: 'rituals', label: 'RITUALS', group: 'wellbeing', visibility: 'planned' },
];
export const discoveryProducts = Object.freeze(entries.filter(entry => entry.visibility === 'discoverable').map(entry => Object.freeze({...entry})));
export function productsForGroup(group) {
  return discoveryProducts.filter(entry => entry.group === group);
}
