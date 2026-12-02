// The service catalogue. `id` is what gets stored on a worker profile.
// `keywords` power free-text matching so a customer typing "dulhan" or
// "pankha" still finds the right trade.
export const CATEGORIES = [
  { id: 'ac-repair',      label: 'AC Repair',            icon: '❄️', keywords: ['air conditioner', 'split ac', 'window ac', 'cooling', 'gas refill'] },
  { id: 'cooler-repair',  label: 'Cooler Repair',        icon: '🌀', keywords: ['air cooler', 'desert cooler', 'water pump', 'cooler service'] },
  { id: 'fan-repair',     label: 'Fan Repair',           icon: '🪭', keywords: ['ceiling fan', 'table fan', 'exhaust fan', 'winding'] },
  { id: 'electrician',    label: 'Electrician',          icon: '⚡', keywords: ['wiring', 'switch', 'mcb', 'inverter', 'light fitting', 'short circuit'] },
  { id: 'plumber',        label: 'Plumber',              icon: '🚰', keywords: ['tap', 'leak', 'pipe', 'drainage', 'geyser', 'toilet', 'bathroom fitting'] },
  { id: 'carpenter',      label: 'Carpenter / Woodcraft', icon: '🪚', keywords: ['furniture', 'wardrobe', 'door', 'polish', 'modular kitchen', 'wood work'] },
  { id: 'bed-maker',      label: 'Bed & Mattress Maker', icon: '🛏️', keywords: ['cot', 'double bed', 'mattress', 'bed repair', 'sofa cum bed'] },
  { id: 'laptop-repair',  label: 'Laptop & Computer',    icon: '💻', keywords: ['laptop', 'desktop', 'screen replacement', 'battery', 'windows install', 'virus'] },
  { id: 'mobile-repair',  label: 'Mobile Repair',        icon: '📱', keywords: ['phone', 'screen', 'charging port', 'battery', 'water damage'] },
  { id: 'appliance-repair', label: 'Appliance Repair',   icon: '🔧', keywords: ['washing machine', 'fridge', 'microwave', 'geyser', 'mixer grinder', 'tv'] },
  { id: 'painter',        label: 'Painter',              icon: '🎨', keywords: ['wall paint', 'putty', 'distemper', 'spray paint', 'whitewash'] },
  { id: 'welder',         label: 'Welder & Fabrication', icon: '🔩', keywords: ['grill', 'gate', 'railing', 'steel', 'aluminium', 'iron work'] },
  { id: 'mason',          label: 'Mason / Civil Work',   icon: '🧱', keywords: ['brick', 'plaster', 'tiles', 'concrete', 'flooring', 'repair wall'] },
  { id: 'tailor',         label: 'Tailor & Alteration',  icon: '🧵', keywords: ['stitching', 'alteration', 'blouse', 'curtain', 'uniform'] },
  { id: 'locksmith',      label: 'Locksmith',            icon: '🔐', keywords: ['lock', 'key', 'duplicate key', 'door lock', 'safe'] },
  { id: 'cleaning',       label: 'Deep Cleaning',        icon: '🧽', keywords: ['house cleaning', 'sofa shampoo', 'kitchen', 'bathroom', 'pest'] },
  { id: 'pest-control',   label: 'Pest Control',         icon: '🐜', keywords: ['cockroach', 'termite', 'mosquito', 'rat', 'bed bug'] },
  { id: 'gardener',       label: 'Gardener & Landscaping', icon: '🌿', keywords: ['lawn', 'plant', 'tree cutting', 'mali'] },
  { id: 'cctv-network',   label: 'CCTV & Networking',    icon: '📷', keywords: ['camera', 'wifi', 'router', 'dvr', 'cable'] },
  { id: 'car-mechanic',   label: 'Vehicle Mechanic',     icon: '🚗', keywords: ['car', 'bike', 'servicing', 'battery', 'puncture'] },
  { id: 'tutor',          label: 'Tutor & Coaching',     icon: '📚', keywords: ['tuition', 'maths', 'science', 'english', 'home tutor'] },
  { id: 'beautician',     label: 'Beautician & Salon',   icon: '💇', keywords: ['haircut', 'facial', 'makeup', 'grooming', 'at home salon'] },
  { id: 'cook-catering',  label: 'Cook & Catering',      icon: '🍳', keywords: ['chef', 'tiffin', 'party catering', 'cook at home'] },
  { id: 'packers-movers', label: 'Packers & Movers',     icon: '📦', keywords: ['shifting', 'transport', 'loading', 'house shifting'] },
  { id: 'other',          label: 'Other Services',       icon: '🧰', keywords: ['general', 'misc', 'helper'] },
]

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]))

export function isCategory(id) {
  return BY_ID.has(id)
}

export function categoryLabel(id) {
  return BY_ID.get(id)?.label ?? id
}

/** Free-text match against category labels + keywords. Returns ids or null. */
export function categoriesMatching(text) {
  if (!text) return null
  const q = text.trim().toLowerCase()
  if (q.length < 2) return null
  const hits = []
  for (const c of CATEGORIES) {
    if (c.label.toLowerCase().includes(q) || c.keywords.some((k) => k.includes(q) || q.includes(k))) {
      hits.push(c.id)
    }
  }
  return hits.length ? hits : null
}
