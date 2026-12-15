import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc } from 'firebase/firestore'

let env: RulesTestEnvironment

const save = (blob = 'x') => ({ blob, v: 1, lifetimeEarned: '10', savedAt: 1, device: 'test' })

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'rimtang-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})
beforeEach(async () => {
  await env.clearFirestore()
})
afterAll(async () => {
  await env.cleanup()
})

describe('firestore rules for saves/{uid}', () => {
  it('lets the owner read and write', async () => {
    const db = env.authenticatedContext('u1').firestore()
    await assertSucceeds(setDoc(doc(db, 'saves/u1'), save()))
    await assertSucceeds(getDoc(doc(db, 'saves/u1')))
  })
  it('denies another uid', async () => {
    const db = env.authenticatedContext('u2').firestore()
    await assertFails(setDoc(doc(db, 'saves/u1'), save()))
    await assertFails(getDoc(doc(db, 'saves/u1')))
  })
  it('denies unauthenticated access', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(setDoc(doc(db, 'saves/u1'), save()))
    await assertFails(getDoc(doc(db, 'saves/u1')))
  })
  it('denies u2 creating a fresh doc under u1', async () => {
    const db = env.authenticatedContext('u2').firestore()
    await assertFails(setDoc(doc(db, 'saves/u1'), save()))
  })
  it('allows 199999 chars and denies 200000', async () => {
    const db = env.authenticatedContext('u1').firestore()
    await assertSucceeds(setDoc(doc(db, 'saves/u1'), save('a'.repeat(199999))))
    await assertFails(setDoc(doc(db, 'saves/u1'), save('a'.repeat(200000))))
  })
  it('denies a non-string blob', async () => {
    const db = env.authenticatedContext('u1').firestore()
    await assertFails(setDoc(doc(db, 'saves/u1'), { ...save(), blob: 123 }))
  })
  it('denies an extra key', async () => {
    const db = env.authenticatedContext('u1').firestore()
    await assertFails(setDoc(doc(db, 'saves/u1'), { ...save(), extra: 1 }))
  })
  it('denies a blob of 200001 chars', async () => {
    const db = env.authenticatedContext('u1').firestore()
    await assertFails(setDoc(doc(db, 'saves/u1'), save('a'.repeat(200001))))
  })
})
