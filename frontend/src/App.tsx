import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { auth } from './lib/firebase'
import {
  getStaffNavigation,
  isStaffProfile,
  type StaffMembership,
  type StaffProfile,
} from './lib/staff'

function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await signInWithEmailAndPassword(auth, email, password)
      navigate('/', { replace: true })
    } catch {
      setError('Sign-in failed. Check your details and confirm the local Auth emulator is running.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <p className="eyebrow">STAFF ACCESS</p>
        <h1 id="login-title">The Food Exchange by Bros</h1>
        <p className="muted">Sign in with an account created for the local demo.</p>
        <form onSubmit={handleSubmit}>
          <label htmlFor="email">Email</label>
          <input
            autoComplete="username"
            id="email"
            name="email"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
          <label htmlFor="password">Password</label>
          <input
            autoComplete="current-password"
            id="password"
            name="password"
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button" disabled={submitting} type="submit">
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="login-note">Staff sign-in only. Public account creation is disabled.</p>
      </section>
    </main>
  )
}

type ProfileState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; profile: StaffProfile }

async function fetchStaffProfile(user: User): Promise<StaffProfile> {
  const token = await user.getIdToken()
  const response = await fetch('/api/me', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) {
    throw new Error('profile request failed')
  }

  const data: unknown = await response.json()
  if (!isStaffProfile(data)) {
    throw new Error('invalid profile response')
  }

  return data
}

function StaffApplication({
  profileState,
  onRetry,
  onSignOut,
  signOutError,
}: {
  profileState: ProfileState
  onRetry: () => void
  onSignOut: () => void
  signOutError: string
}) {
  const [membershipId, setMembershipId] = useState('')
  const location = useLocation()

  if (profileState.status === 'loading') {
    return <LoadingPage label="Checking staff access…" />
  }

  if (profileState.status === 'error') {
    return (
      <main className="message-page">
        <section className="message-card">
          <p className="eyebrow">ACCESS CHECK</p>
          <h1>Could not load your staff access</h1>
          <p className="muted">
            Staff access could not be loaded. Check the local Functions emulator and try again.
          </p>
          {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
          <div className="button-row">
            <button className="primary-button" onClick={onRetry} type="button">
              Retry
            </button>
            <button className="quiet-button" onClick={onSignOut} type="button">
              Sign out
            </button>
          </div>
        </section>
      </main>
    )
  }

  const { profile } = profileState

  if (!profile || profile.memberships.length === 0) {
    return (
      <main className="message-page">
        <section className="message-card">
          <p className="eyebrow">STAFF ACCESS</p>
          <h1>No staff role assigned</h1>
          <p className="muted">
            This account has no staff membership. Access must be assigned through an authorized setup process.
          </p>
          {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
          <button className="quiet-button" onClick={onSignOut} type="button">
            Sign out
          </button>
        </section>
      </main>
    )
  }

  const membership =
    profile.memberships.find((item) => item.id === membershipId) ?? profile.memberships[0]
  const navigation = getStaffNavigation(membership.role)
  const currentSection =
    navigation.find((item) => item.path === location.pathname)?.label ?? navigation[0].label

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <span className="brand-mark" aria-hidden="true">B</span>
          <div>
            <strong>The Food Exchange</strong>
            <span>by Bros</span>
          </div>
        </div>
        <div className="role-block">
          <span className="eyebrow">SIGNED IN AS</span>
          <strong>{membership.role}</strong>
          {profile.memberships.length > 1 && (
            <label className="membership-label" htmlFor="membership">
              Choose access
              <select
                id="membership"
                onChange={(event) => setMembershipId(event.target.value)}
                value={membership.id}
              >
                {profile.memberships.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.role}{item.outletName ? ` · ${item.outletName}` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <nav aria-label="Staff navigation" className="staff-nav">
          {getStaffNavigation(membership.role).map((item) => (
            <NavLink
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              end={item.path === '/'}
              key={item.path}
              to={item.path}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="connection-indicator">Local demo environment</span>
          <span className="user-email">{profile.user.email}</span>
          <button className="quiet-button signout-button" onClick={onSignOut} type="button">
            Sign out
          </button>
        </div>
      </aside>
      <main className="workspace">
        {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
        <header className="workspace-header">
          <div>
            <p className="eyebrow">PHASE 1 · FOUNDATION</p>
            <h1>Staff workspace</h1>
          </div>
          <span className="environment-badge">EMULATOR</span>
        </header>
        <Routes>
          <Route
            path="*"
            element={<WorkspaceOverview membership={membership} sectionLabel={currentSection} />}
          />
        </Routes>
      </main>
    </div>
  )
}

function WorkspaceOverview({
  membership,
  sectionLabel,
}: {
  membership: StaffMembership
  sectionLabel: string
}) {
  return (
    <section className="overview-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">FOUNDATION STATUS</p>
          <h2>{sectionLabel}</h2>
        </div>
        <span className="status-pill">LOCAL ONLY</span>
      </div>
      <p className="muted">
        Your signed-in role is <strong>{membership.role}</strong>. This Phase 1 shell is for verifying
        staff access and navigation; operational café tools are not enabled here.
      </p>
      <div className="status-grid">
        <div className="status-card">
          <span>Authentication</span>
          <strong>Firebase Auth emulator</strong>
        </div>
        <div className="status-card">
          <span>Authorization</span>
          <strong>Server-verified membership</strong>
        </div>
        <div className="status-card">
          <span>Environment</span>
          <strong>Demo project only</strong>
        </div>
      </div>
    </section>
  )
}

function LoadingPage({ label }: { label: string }) {
  return (
    <main className="message-page" aria-live="polite">
      <p>{label}</p>
    </main>
  )
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [profileState, setProfileState] = useState<ProfileState>({ status: 'loading' })
  const [signOutError, setSignOutError] = useState('')
  const requestVersion = useRef(0)
  const navigate = useNavigate()

  function requestStaffProfile(targetUser: User) {
    const version = ++requestVersion.current
    setProfileState({ status: 'loading' })
    void fetchStaffProfile(targetUser)
      .then((profile) => {
        if (version === requestVersion.current) {
          setProfileState({ status: 'ready', profile })
        }
      })
      .catch(() => {
        if (version === requestVersion.current) {
          setProfileState({ status: 'error' })
        }
      })
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setAuthReady(true)
      if (nextUser) {
        requestStaffProfile(nextUser)
      } else {
        requestVersion.current += 1
        setProfileState({ status: 'loading' })
      }
    })

    return () => {
      requestVersion.current += 1
      unsubscribe()
    }
  }, [])

  async function handleSignOut() {
    setSignOutError('')
    try {
      await signOut(auth)
      navigate('/login', { replace: true })
    } catch {
      setSignOutError('Could not sign out. Check the local Auth emulator connection.')
    }
  }

  if (!authReady) {
    return <LoadingPage label="Connecting to the local sign-in service…" />
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/*"
        element={
          user ? (
            <StaffApplication
              onRetry={() => requestStaffProfile(user)}
              onSignOut={() => void handleSignOut()}
              profileState={profileState}
              signOutError={signOutError}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
    </Routes>
  )
}
