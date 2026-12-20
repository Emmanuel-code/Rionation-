export interface RCOfferingItem {
  id: string;
  title: string;
  price: string;
  desc: string;
  coins?: number;
  isVip?: boolean;
  skinId?: string;
  popular?: boolean;
}

export const RC_OFFERINGS: RCOfferingItem[] = [
  {
    id: 'rc_vip_pass',
    title: 'VIP Battle Pass',
    price: '$9.99 / mo',
    desc: 'Unlock 2× daily credit bounties, exclusive golden operator suits, zero ad delays, and VIP combat armor.',
    isVip: true,
    popular: true,
  },
  {
    id: 'rc_credits_1500',
    title: 'Mega Credit Stash',
    price: '$4.99',
    desc: 'Instant injection of +1,500 Armory Credits to unlock elite weapons and weapon skins.',
    coins: 1500,
  },
  {
    id: 'rc_credits_5000',
    title: 'Syndicate Vault',
    price: '$12.99',
    desc: 'Massive vault of +5,000 Armory Credits to instantly master all perk tech trees.',
    coins: 5000,
  },
  {
    id: 'rc_pro_bundle',
    title: 'Pro Operator Pack',
    price: '$14.99',
    desc: 'Unlocks all 4 elite suits, all weapon finish skins, +2,500 Credits, and VIP status.',
    coins: 2500,
    isVip: true,
    skinId: 'vanguard',
  },
];

export async function fetchRevenueCatOfferings(): Promise<RCOfferingItem[]> {
  // Preview catalogue only; no payment provider connected yet.
  await new Promise((r) => setTimeout(r, 220));
  return RC_OFFERINGS;
}

export async function purchaseRevenueCatPackage(
  packageId: string,
  _currentSave: import('./types').SaveData,
  _updateSave: (next: import('./types').SaveData) => void
): Promise<{ success: boolean; message: string }> {
  // Store is a preview only. No payment provider is connected, so never
  // grant VIP, credits, or skins here. Wire a real provider before enabling.
  void packageId;
  return { success: false, message: 'Store coming soon — no purchase was made and nothing was charged.' };
}

export async function restoreRevenueCatPurchases(
  _currentSave: import('./types').SaveData,
  _updateSave: (next: import('./types').SaveData) => void
): Promise<{ success: boolean; message: string }> {
  return { success: false, message: 'Restore coming soon — purchases are not live yet.' };
}
