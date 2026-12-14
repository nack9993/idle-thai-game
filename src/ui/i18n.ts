export const th = {
  tabShop: 'ร้าน',
  tabStaff: 'พนักงาน',
  tabUpgrades: 'อัปเกรด',
  unlock: 'เปิดร้าน',
  levelUp: 'อัปเลเวล',
  perDish: 'ต่อจาน',
  hire: 'จ้าง',
  hired: 'จ้างแล้ว',
  chefFor: 'แม่ครัว',
  chefDesc: 'ทำอาหารให้อัตโนมัติ',
  waiter: 'เด็กเสิร์ฟ',
  waiterDesc: 'เสิร์ฟอาหารที่เสร็จแล้วให้อัตโนมัติ',
  manager: 'ผู้จัดการ',
  managerDesc: 'ร้านทำเงินต่อตอนคุณไม่อยู่ (สูงสุด 2 ชม.)',
  seats: 'ที่นั่ง',
  seatsDesc: 'ลูกค้ารอได้มากขึ้น +1',
  promo: 'ป้ายโปรโมต',
  promoDesc: 'ลูกค้ามาถี่ขึ้น +25%',
  tips: 'บริการดี',
  tipsDesc: 'ได้ทิปเพิ่ม +10%',
  maxed: 'เต็มแล้ว',
  prestige: 'ย้ายทำเล',
  prestigeTitle: 'ย้ายไป',
  prestigeBody: 'เงิน ร้าน และพนักงานจะเริ่มใหม่ แต่จะได้ดาวรีวิวถาวร',
  starsGain: 'ดาวที่จะได้',
  stars: 'ดาว',
  cancel: 'ยกเลิก',
  confirm: 'ย้ายเลย',
  offlineTitle: 'ระหว่างที่คุณไม่อยู่',
  offlineBody: 'ร้านทำเงินได้',
  collect: 'เก็บเงิน',
  tapHint: 'แตะเมนูบนรถเข็นเพื่อทำอาหาร แตะอีกครั้งเพื่อเสิร์ฟ',
  close: 'ปิด',
} as const

export type I18nKey = keyof typeof th

export const en: Record<I18nKey, string> = {
  tabShop: 'Shop',
  tabStaff: 'Staff',
  tabUpgrades: 'Upgrades',
  unlock: 'Open',
  levelUp: 'Level up',
  perDish: 'per dish',
  hire: 'Hire',
  hired: 'Hired',
  chefFor: 'Chef',
  chefDesc: 'Cooks automatically',
  waiter: 'Waiter',
  waiterDesc: 'Serves finished dishes automatically',
  manager: 'Manager',
  managerDesc: 'Earns while you are away (up to 2 h)',
  seats: 'Seats',
  seatsDesc: 'One more waiting customer',
  promo: 'Promo sign',
  promoDesc: 'Customers come 25% more often',
  tips: 'Good service',
  tipsDesc: '+10% tips',
  maxed: 'Maxed',
  prestige: 'Move',
  prestigeTitle: 'Move to',
  prestigeBody: 'Cash, stalls and staff reset, but you keep review stars forever',
  starsGain: 'Stars gained',
  stars: 'stars',
  cancel: 'Cancel',
  confirm: 'Move now',
  offlineTitle: 'While you were away',
  offlineBody: 'Your shop earned',
  collect: 'Collect',
  tapHint: 'Tap a dish on the cart to cook, tap again to serve',
  close: 'Close',
}

let current: 'th' | 'en' = 'th'

export function setLang(lang: 'th' | 'en'): void {
  current = lang
}

export function t(key: I18nKey, lang: 'th' | 'en' = current): string {
  return lang === 'th' ? th[key] : en[key]
}
