export interface BusinessTypeOption {
  id: string;
  label: string;
}

export const BUSINESS_TYPES: BusinessTypeOption[] = [
  { id: 'retail-shop', label: 'Retail shop' },
  { id: 'supermarket', label: 'Supermarket' },
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'pharmacy', label: 'Pharmacy' },
  { id: 'wholesale', label: 'Wholesale' },
  { id: 'boutique', label: 'Boutique' },
  { id: 'salon-beauty', label: 'Salon & beauty' },
  { id: 'electronics', label: 'Electronics shop' },
  { id: 'hardware', label: 'Hardware store' },
  { id: 'other', label: 'Other business' },
];

const KNOWN_IDS = new Set(BUSINESS_TYPES.map(t => t.id));

/** Keep only known business-type ids, de-duplicated, order preserved. */
export function normalizeBusinessTypes(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string' || !KNOWN_IDS.has(item) || seen.has(item)) continue;
    seen.add(item);
    result.push(item);
  }
  return result;
}

export function businessTypeLabels(types: string[]): string[] {
  const labelById = new Map(BUSINESS_TYPES.map(t => [t.id, t.label]));
  return normalizeBusinessTypes(types).map(id => labelById.get(id) as string);
}

export interface QuickAction {
  label: string;
  href: string;
}

const ACTIONS_BY_TYPE: Record<string, QuickAction[]> = {
  'retail-shop': [
    { label: 'Sell (POS)', href: '/pos' },
    { label: 'Inventory', href: '/inventory' },
    { label: 'Sales history', href: '/sales' },
  ],
  supermarket: [
    { label: 'Sell (POS)', href: '/pos' },
    { label: 'Scan & sell', href: '/pos' },
    { label: 'Inventory', href: '/inventory' },
  ],
  restaurant: [
    { label: 'Tables & orders', href: '/restaurant' },
    { label: 'Sell (POS)', href: '/pos' },
    { label: 'Expenses', href: '/expenses' },
  ],
  pharmacy: [
    { label: 'Medicines (Inventory)', href: '/inventory' },
    { label: 'Sell (POS)', href: '/pos' },
    { label: 'Reports', href: '/reports' },
  ],
  wholesale: [
    { label: 'Customers', href: '/customers' },
    { label: 'Sales history', href: '/sales' },
    { label: 'Reports', href: '/reports' },
  ],
  boutique: [
    { label: 'Inventory', href: '/inventory' },
    { label: 'Customers', href: '/customers' },
    { label: 'Sell (POS)', href: '/pos' },
  ],
  'salon-beauty': [
    { label: 'Appointments', href: '/appointments' },
    { label: 'Customers', href: '/customers' },
    { label: 'Sell (POS)', href: '/pos' },
  ],
  electronics: [
    { label: 'Inventory', href: '/inventory' },
    { label: 'Sell (POS)', href: '/pos' },
    { label: 'Reports', href: '/reports' },
  ],
  hardware: [
    { label: 'Inventory', href: '/inventory' },
    { label: 'Sales history', href: '/sales' },
    { label: 'Expenses', href: '/expenses' },
  ],
};

const GENERIC_ACTIONS: QuickAction[] = [
  { label: 'Sell (POS)', href: '/pos' },
  { label: 'Inventory', href: '/inventory' },
  { label: 'Sales history', href: '/sales' },
];

/** Quick actions driven by the first selected business type. */
export function quickActionsFor(types: string[]): QuickAction[] {
  const normalized = normalizeBusinessTypes(types);
  for (const id of normalized) {
    const actions = ACTIONS_BY_TYPE[id];
    if (actions) return actions;
  }
  return GENERIC_ACTIONS;
}

/** The saved active business, if it is still one of the user's businesses. */
export function resolveActiveBusiness(saved: string | null, available: string[]): string | null {
  if (!saved) return null;
  return normalizeBusinessTypes(available).includes(saved) ? saved : null;
}
