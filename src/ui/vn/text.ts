import type { Text } from '../../story/types'
import { getLang } from '../i18n'

/** A script line in the player's language. */
export const tx = (text: Text): string => text[getLang()]
