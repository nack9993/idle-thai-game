import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore'
import type { CloudBackend, CloudDoc } from '../app/cloudSync'

/** Maps CloudBackend onto the `saves/{uid}` Firestore document. */
export function createFirestoreBackend(db: Firestore): CloudBackend {
  return {
    async fetch(uid) {
      const snap = await getDoc(doc(db, 'saves', uid))
      return snap.exists() ? (snap.data() as CloudDoc) : null
    },
    async push(uid, d) {
      await setDoc(doc(db, 'saves', uid), d)
    },
  }
}
