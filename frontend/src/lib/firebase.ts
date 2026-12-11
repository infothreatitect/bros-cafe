import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { initializeApp } from 'firebase/app'

const app = initializeApp({
  apiKey: 'demo-api-key',
  authDomain: 'demo-bros-cafe.firebaseapp.com',
  projectId: 'demo-bros-cafe',
})

export const auth = getAuth(app)

connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
