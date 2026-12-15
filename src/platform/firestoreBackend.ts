import { deleteDoc, doc, getDocFromServer, setDoc, type Firestore } from 'firebase/firestore'
import type { CloudBackend, CloudDoc } from '../app/cloudSync'

/** Maps CloudBackend onto the `saves/{uid}` Firestore document. */
export function createFirestoreBackend(db: Firestore): CloudBackend {
  return {
    async fetch(uid) {
      // Never the local cache: a stale read could let this device overwrite a newer cloud save. Offline rejects.
      const snap = await getDocFromServer(doc(db, 'saves', uid))
      return snap.exists() ? (snap.data() as CloudDoc) : null
    },
    async push(uid, d) {
      await setDoc(doc(db, 'saves', uid), d)
    },
    async remove(uid) {
      await deleteDoc(doc(db, 'saves', uid))
    },
  }
}
