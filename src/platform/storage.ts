export interface KeyValueStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
}

export const localStorageStore: KeyValueStore = {
  async get(key) {
    return globalThis.localStorage.getItem(key)
  },
  async set(key, value) {
    globalThis.localStorage.setItem(key, value)
  },
}

export function createMemoryStore(): KeyValueStore {
  const data = new Map<string, string>()
  return {
    async get(key) {
      return data.get(key) ?? null
    },
    async set(key, value) {
      data.set(key, value)
    },
  }
}
