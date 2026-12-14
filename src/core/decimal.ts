import Decimal from 'break_infinity.js'

export { Decimal }
export const D = (x: number | string | Decimal): Decimal => new Decimal(x)
