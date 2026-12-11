import { getAuth } from 'firebase-admin/auth'
import { initializeApp } from 'firebase-admin/app'
import { onRequest } from 'firebase-functions/v2/https'
import { randomUUID } from 'node:crypto'
import { getDatabasePool } from './database'

const projectId = process.env.GCLOUD_PROJECT ?? 'demo-bros-cafe'
if (!projectId.startsWith('demo-') || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('Functions must run with the local Firebase Auth emulator and a demo project.')
}

initializeApp({ projectId })

function isInvalidAuthToken(error: unknown) {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false
  }

  const code = error.code
  return (
    typeof code === 'string' &&
    ['auth/argument-error', 'auth/id-token-expired', 'auth/invalid-id-token'].includes(code)
  )
}

export const api = onRequest(async (req, res) => {
  const requestId = randomUUID()
  const requestPath = req.path.replace(/^\/api(?=\/|$)/, '')

  if (requestPath !== '/me') {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  if (req.method !== 'GET') {
    res.set('Allow', 'GET')
    res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', request_id: requestId } })
    return
  }

  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', request_id: requestId } })
    return
  }

  let identity
  try {
    identity = await getAuth().verifyIdToken(token)
  } catch (error) {
    if (isInvalidAuthToken(error)) {
      res.status(401).json({ error: { code: 'UNAUTHENTICATED', request_id: requestId } })
      return
    }

    console.error('Staff token verification failed', requestId)
    res.status(503).json({ error: { code: 'AUTH_UNAVAILABLE', request_id: requestId } })
    return
  }

  try {
    const result = await getDatabasePool().query(
      `SELECT m.id, m.role, o.name AS outlet_name
       FROM users u
       JOIN memberships m ON m.user_id = u.id
       LEFT JOIN businesses b ON b.id = m.business_id
       LEFT JOIN outlets o ON o.id = m.outlet_id
       WHERE u.auth_provider = 'firebase'
         AND u.auth_subject = $1
         AND u.status = 'active'
         AND m.status = 'active'
         AND (m.business_id IS NULL OR b.status = 'active')
         AND (m.outlet_id IS NULL OR o.status = 'active')
       ORDER BY m.created_at`,
      [identity.uid],
    )

    res.status(200).json({
      user: {
        uid: identity.uid,
        email: identity.email ?? '',
      },
      memberships: result.rows.map((row) => ({
        id: row.id,
        role: row.role,
        ...(row.outlet_name ? { outletName: row.outlet_name } : {}),
      })),
    })
  } catch {
    console.error('Staff membership lookup failed', requestId)
    res.status(503).json({ error: { code: 'STAFF_ACCESS_UNAVAILABLE', request_id: requestId } })
  }
})
