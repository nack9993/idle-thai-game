/** Longest shop name, in characters (Thai vowel and tone marks count): what fits the roof sign. */
export const SHOP_NAME_MAX = 20

/** Trims, collapses spaces, drops control characters and caps the length. */
export function cleanShopName(raw: string): string {
  const flat = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()
  return Array.from(flat).slice(0, SHOP_NAME_MAX).join('').trim()
}

/** Printed on the roof sign until the player names the shop, in the language of the game. */
export const DEFAULT_SHOP_NAMES = { th: 'อร่อยริมทาง', en: 'Tasty Street Eats' }

export const shopNameOrDefault = (name: string, lang: keyof typeof DEFAULT_SHOP_NAMES): string => name || DEFAULT_SHOP_NAMES[lang]
