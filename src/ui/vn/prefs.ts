/** Reader settings as a signal, applied to the audio on every change and stored. */
import { signal } from '@preact/signals'
import { DEFAULT_VN_PREFS, parseVnPrefs, VN_PREFS_KEY, type VnPrefs } from '../../app/vnPrefs'
import { setMusicVolume } from '../../platform/music'
import { setSfxVolume } from '../../platform/sound'
import { localStorageStore } from '../../platform/storage'

export const vnPrefs = signal<VnPrefs>(DEFAULT_VN_PREFS)

function apply(p: VnPrefs): void {
  setMusicVolume(p.musicVol)
  setSfxVolume(p.sfxVol)
}

/** Reads the stored prefs at boot. */
export async function loadVnPrefs(): Promise<void> {
  vnPrefs.value = parseVnPrefs(await localStorageStore.get(VN_PREFS_KEY))
  apply(vnPrefs.value)
}

export function setVnPrefs(patch: Partial<VnPrefs>): void {
  vnPrefs.value = { ...vnPrefs.value, ...patch }
  apply(vnPrefs.value)
  void localStorageStore.set(VN_PREFS_KEY, JSON.stringify(vnPrefs.value))
}
