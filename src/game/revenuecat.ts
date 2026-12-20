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
  // Simulates RevenueCat Purchases SDK API fetch
  await new Promise((r) => setTimeout(r, 220));
  return RC_OFFERINGS;
}

export async function purchaseRevenueCatPackage(
  packageId: string,
  currentSave: import('./types').SaveData,
  updateSave: (next: import('./types').SaveData) => void
): Promise<{ success: boolean; message: string }> {
  // Simulates RevenueCat purchase flow
  await new Promise((r) => setTimeout(r, 350));
  const item = RC_OFFERINGS.find((o) => o.id === packageId);
  if (!item) return { success: false, message: 'Package not found.' };

  const next = { ...currentSave };
  if (item.coins) {
    next.coins = (next.coins || 0) + item.coins;
  }
  if (item.isVip) {
    next.isVip = true;
    next.vipExpiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000; // 30 days
  }
  if (item.skinId && next.skins) {
    next.skins[item.skinId] = true;
    next.skin = item.skinId;
  }
  updateSave(next);
  return {
    success: true,
    message: `Successfully purchased ${item.title}! Entitlements synced via RevenueCat.`,
  };
}

export async function restoreRevenueCatPurchases(
  currentSave: import('./types').SaveData,
  updateSave: (next: import('./types').SaveData) => void
): Promise<{ success: boolean; message: string }> {
  await new Promise((r) => setTimeout(r, 400));
  // Checks entitlements
  const hasVip = currentSave.isVip || (currentSave.vipExpiresAt && currentSave.vipExpiresAt > Date.now());
  if (hasVip) {
    return { success: true, message: 'RevenueCat entitlements restored successfully.' };
  }
  return { success: false, message: 'No active subscription or purchases found to restore.' };
}
