import { toLatinDigits } from './numbers';

// Egypt-only for v1 launch: hardcode the +20 country code. Revisit when
// expanding to MENA/global (will need a country picker).
export const EGYPT_COUNTRY_CODE = '+20';

/** Whatever way it's typed (010…, 10…, +20 10…, 0020 10…, Arabic digits) -> the 10 digits after the 0. */
function subscriberNumber(typed: string): string {
  return toLatinDigits(typed).replace(/\D/g, '').replace(/^(00)?20(?=0?1)/, '').replace(/^0/, '');
}

/** Egyptian mobiles are 010, 011, 012 or 015 + 8 digits. */
export function isValidEgyptMobile(typed: string): boolean {
  return /^1[0125]\d{8}$/.test(subscriberNumber(typed));
}

/** "01012345678" (or any accepted way of typing it) -> "+201012345678". */
export function toE164(typed: string): string {
  return `${EGYPT_COUNTRY_CODE}${subscriberNumber(typed)}`;
}
