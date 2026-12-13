
import { useState, useEffect } from 'react'
import './App.css'


import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup
} from 'react-leaflet'

import 'leaflet/dist/leaflet.css'

const API = 'http://127.0.0.1:5000'

// --------------------------------------------------
// AUTHENTICATION HELPERS
// --------------------------------------------------

function authHeaders(token, json = true) {
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }
}

function getImageUrl(image) {
  if (!image) return '/images/placeholder.jpg'
  if (image.startsWith('http://') || image.startsWith('https://')) return image
  if (image.startsWith('/uploads/')) return `${API}${image}`
  return image
}

// --------------------------------------------------
// LOGIN AND REGISTRATION
// --------------------------------------------------

function AuthForm({ onLogin, onClose }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')

    try {
      const endpoint = mode === 'login' ? '/api/login' : '/api/register'

      const response = await fetch(`${API}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'login'
            ? { email, password }
            : { name, email, password }
        )
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong.')
      }

      if (mode === 'register') {
        setMessage('Account created! Please log in.')
        setMode('login')
        setPassword('')
      } else {
        onLogin(data.token, data.user)
      }
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-overlay">
      <div className="auth-card">
        <button className="auth-close" onClick={onClose}>×</button>

        <h2>{mode === 'login' ? 'Welcome Back' : 'Create Your Account'}</h2>

        <p>
          {mode === 'login'
            ? 'Log in to your HeritageConnect account.'
            : 'Join HeritageConnect and help preserve our heritage.'}
        </p>

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <input
              type="text"
              placeholder="Full name"
              value={name}
              onChange={event => setName(event.target.value)}
              required
            />
          )}

          <input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={event => setEmail(event.target.value)}
            required
          />

          <input
            type="password"
            placeholder="Password (minimum 8 characters)"
            value={password}
            onChange={event => setPassword(event.target.value)}
            minLength={8}
            required
          />

          <button type="submit" disabled={busy}>
            {busy
              ? 'Please wait...'
              : mode === 'login' ? 'Login' : 'Create Account'}
          </button>
        </form>

        {message && <p className="auth-message">{message}</p>}

        <p className="auth-switch">
          {mode === 'login'
            ? "Don't have an account?"
            : 'Already have an account?'}
          {' '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setMessage('')
            }}
          >
            {mode === 'login' ? 'Register' : 'Login'}
          </button>
        </p>
      </div>
    </div>
  )
}

// --------------------------------------------------
// HERITAGE CARD
// --------------------------------------------------

function HeritageCard({ site, onViewDetails, onEdit, onDelete, isLoggedIn }) {
  return (
    <div className="heritage-card">
      <img
        src={getImageUrl(site.image)}
        alt={site.name}
        className="heritage-image"
      />

      <div className="heritage-info">
        <h3>{site.name}</h3>
        <p>📍 {site.location}</p>
        <p>{site.description}</p>

        <button className="details-button" onClick={() => onViewDetails(site)}>
          View Details
        </button>

        {isLoggedIn && (
          <>
            <button className="details-button" onClick={() => onEdit(site)}>
              Edit
            </button>

            <button className="details-button" onClick={() => onDelete(site.id)}>
              Delete
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// --------------------------------------------------
// HERITAGE MAP
// --------------------------------------------------

function HeritageMap({ sites }) {
  const validSites = sites.filter(site =>
    site.latitude !== null &&
    site.latitude !== '' &&
    site.longitude !== null &&
    site.longitude !== '' &&
    Number.isFinite(Number(site.latitude)) &&
    Number.isFinite(Number(site.longitude))
  )

  return (
    <div className="map-container">
      <MapContainer
        center={[22.5, 79]}
        zoom={4.5}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {validSites.map(site => (
          <CircleMarker
            key={site.id}
            center={[Number(site.latitude), Number(site.longitude)]}
            radius={9}
            pathOptions={{
              color: '#173c2b',
              fillColor: '#d6a84f',
              fillOpacity: 1
            }}
          >
            <Popup>
              <strong>{site.name}</strong>
              <br />
              {site.location}
              <br />
              {site.description}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}

// --------------------------------------------------
// HERITAGE ASSISTANT
// --------------------------------------------------

function HeritageAssistant({ sites }) {
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([
    {
      sender: 'assistant',
      text: 'Hello! Ask me about Indian heritage sites.'
    }
  ])

  function handleAsk() {
    if (!question.trim()) return

    const searchQuestion = question.toLowerCase()

    const foundSite = sites.find(site =>
      searchQuestion.includes((site.name || '').toLowerCase())
    )

    const answer = foundSite
      ? `${foundSite.name} is located in ${foundSite.location}. ${foundSite.description} ${foundSite.history || ''}`
      : 'Please ask about one of the heritage sites listed on our website.'

    setMessages(previous => [
      ...previous,
      { sender: 'user', text: question },
      { sender: 'assistant', text: answer }
    ])

    setQuestion('')
  }

  return (
    <div className="assistant-container">
      <div className="assistant-heading">
        <h2>HeritageConnect AI Assistant</h2>
        <p>Ask questions about Indian heritage sites.</p>
      </div>

      <div className="chat-messages">
        {messages.map((message, index) => (
          <div key={index} className={`chat-message ${message.sender}`}>
            {message.text}
          </div>
        ))}
      </div>

      <div className="chat-input-area">
        <input
          type="text"
          placeholder="Ask about Taj Mahal, Hampi..."
          value={question}
          onChange={event => setQuestion(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') handleAsk()
          }}
        />

        <button onClick={handleAsk}>Send</button>
      </div>
    </div>
  )
}

// --------------------------------------------------
// IMAGE UPLOAD
// --------------------------------------------------

async function uploadImage(imageFile, token) {
  const formData = new FormData()
  formData.append('image', imageFile)

  const response = await fetch(`${API}/api/upload`, {
    method: 'POST',
    headers: authHeaders(token, false),
    body: formData
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.error || 'Image upload failed')
  }

  return data.image_url.startsWith('http')
    ? data.image_url
    : `${API}${data.image_url}`
}

// --------------------------------------------------
// EDIT HERITAGE FORM
// --------------------------------------------------

function EditHeritageForm({ site, token, onCancel, onSiteUpdated }) {
  const [name, setName] = useState(site.name || '')
  const [location, setLocation] = useState(site.location || '')
  const [latitude, setLatitude] = useState(site.latitude ?? '')
  const [longitude, setLongitude] = useState(site.longitude ?? '')
  const [description, setDescription] = useState(site.description || '')
  const [history, setHistory] = useState(site.history || '')
  const [imageFile, setImageFile] = useState(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleUpdate(event) {
    event.preventDefault()
    setSaving(true)
    setMessage('')

    try {
      let imageUrl = site.image || ''

      if (imageFile) {
        imageUrl = await uploadImage(imageFile, token)
      }

      const response = await fetch(`${API}/api/heritage/${site.id}`, {
        method: 'PUT',
        headers: authHeaders(token),
        body: JSON.stringify({
          name,
          location,
          description,
          history,
          image: imageUrl,
          latitude: latitude === '' ? null : Number(latitude),
          longitude: longitude === '' ? null : Number(longitude)
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Update failed')
      }

      setMessage('Heritage site updated successfully!')
      await onSiteUpdated()
    } catch (error) {
      setMessage('Error: ' + error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="add-heritage-form">
      <h2>Edit Heritage Site</h2>

      <form onSubmit={handleUpdate}>
        <input
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Heritage site name"
          required
        />

        <input
          value={location}
          onChange={event => setLocation(event.target.value)}
          placeholder="Location"
          required
        />

        <input
          type="number"
          step="any"
          placeholder="Latitude"
          value={latitude}
          onChange={event => setLatitude(event.target.value)}
        />

        <input
          type="number"
          step="any"
          placeholder="Longitude"
          value={longitude}
          onChange={event => setLongitude(event.target.value)}
        />

        <textarea
          value={description}
          onChange={event => setDescription(event.target.value)}
          placeholder="Description"
        />

        <textarea
          value={history}
          onChange={event => setHistory(event.target.value)}
          placeholder="Historical information"
        />

        <label>Upload New Heritage Photograph:</label>

        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={event => setImageFile(event.target.files[0] || null)}
        />

        <button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Save Changes'}
        </button>

        <button type="button" onClick={onCancel}>Cancel</button>
      </form>

      <p>{message}</p>
    </div>
  )
}

// --------------------------------------------------
// ADD HERITAGE FORM
// --------------------------------------------------

function AddHeritageForm({ token, onSiteAdded }) {
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [description, setDescription] = useState('')
  const [history, setHistory] = useState('')
  const [imageFile, setImageFile] = useState(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setMessage('')

    try {
      let imageUrl = ''

      if (imageFile) {
        imageUrl = await uploadImage(imageFile, token)
      }

      const response = await fetch(`${API}/api/heritage`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          name,
          location,
          description,
          history,
          image: imageUrl,
          latitude: latitude === '' ? null : Number(latitude),
          longitude: longitude === '' ? null : Number(longitude)
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to add site')
      }

      setMessage('Heritage site added successfully!')
      setName('')
      setLocation('')
      setLatitude('')
      setLongitude('')
      setDescription('')
      setHistory('')
      setImageFile(null)
      event.target.reset()

      await onSiteAdded()
    } catch (error) {
      setMessage('Error: ' + error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="add-heritage-form">
      <h2>Add a Heritage Site</h2>

      <form onSubmit={handleSubmit}>
        <input
          placeholder="Heritage site name"
          value={name}
          onChange={event => setName(event.target.value)}
          required
        />

        <input
          placeholder="Location"
          value={location}
          onChange={event => setLocation(event.target.value)}
          required
        />

        <input
          type="number"
          step="any"
          placeholder="Latitude"
          value={latitude}
          onChange={event => setLatitude(event.target.value)}
        />

        <input
          type="number"
          step="any"
          placeholder="Longitude"
          value={longitude}
          onChange={event => setLongitude(event.target.value)}
        />

        <textarea
          placeholder="Description"
          value={description}
          onChange={event => setDescription(event.target.value)}
        />

        <textarea
          placeholder="Historical information"
          value={history}
          onChange={event => setHistory(event.target.value)}
        />

        <label>Upload Heritage Photograph:</label>

        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={event => setImageFile(event.target.files[0] || null)}
        />

        <button type="submit" disabled={saving}>
          {saving ? 'Adding...' : 'Add Heritage Site'}
        </button>
      </form>

      <p>{message}</p>
    </div>
  )
}

// --------------------------------------------------
// USER DASHBOARD
// --------------------------------------------------

function UserDashboard({ user, sites }) {
  const photoCount = sites.filter(site => site.image).length

  const mappedCount = sites.filter(site =>
    site.latitude !== null &&
    site.latitude !== '' &&
    site.longitude !== null &&
    site.longitude !== ''
  ).length

  const recentSites = [...sites].slice(-3).reverse()

  return (
    <section className="dashboard-section" id="dashboard">
      <div className="dashboard-heading">
        <p className="dashboard-tagline">YOUR HERITAGECONNECT ACCOUNT</p>

        <h2>Welcome back, {user?.name || 'Contributor'}!</h2>

        <p>
          Your personal dashboard for exploring and preserving India's heritage.
        </p>
      </div>

      <div className="dashboard-stats">
        <div className="dashboard-stat">
          <span className="dashboard-icon">🏛️</span>
          <h3>{sites.length}</h3>
          <p>Total Heritage Sites</p>
        </div>

        <div className="dashboard-stat">
          <span className="dashboard-icon">📸</span>
          <h3>{photoCount}</h3>
          <p>Photographs Added</p>
        </div>

        <div className="dashboard-stat">
          <span className="dashboard-icon">📍</span>
          <h3>{mappedCount}</h3>
          <p>Sites on the Map</p>
        </div>
      </div>

      <div className="dashboard-content">
        <div className="dashboard-profile">
          <h3>Account Information</h3>
          <p><strong>Name:</strong> {user?.name || 'Not available'}</p>
          <p><strong>Email:</strong> {user?.email || 'Not available'}</p>
          <p><strong>Account:</strong> Active</p>
        </div>

        <div className="dashboard-recent">
          <h3>Recently Added Heritage Sites</h3>

          {recentSites.length > 0 ? (
            recentSites.map(site => (
              <div className="recent-site" key={site.id}>
                <span>🏛️</span>
                <div>
                  <strong>{site.name}</strong>
                  <p>{site.location}</p>
                </div>
              </div>
            ))
          ) : (
            <p>No heritage sites are available yet.</p>
          )}
        </div>
      </div>

      <a href="#discover" className="dashboard-explore">
        Explore Heritage Sites →
      </a>
    </section>
  )
}

// --------------------------------------------------
// HERITAGE MANAGEMENT PANEL
// --------------------------------------------------

function HeritageManagementPanel({ sites, onEdit, onDelete }) {
  return (
    <section className="management-section" id="management">
      <div className="management-heading">
        <p>ADMINISTRATION</p>
        <h2>Heritage Management</h2>
        <span>Manage your heritage records in one place.</span>
      </div>

      <div className="management-summary">
        <div>
          <span>Total Records</span>
          <strong>{sites.length}</strong>
        </div>

        <div>
          <span>With Photographs</span>
          <strong>{sites.filter(site => site.image).length}</strong>
        </div>

        <div>
          <span>With Coordinates</span>
          <strong>
            {sites.filter(site =>
              site.latitude !== null &&
              site.latitude !== '' &&
              site.longitude !== null &&
              site.longitude !== ''
            ).length}
          </strong>
        </div>
      </div>

      <div className="management-table-wrapper">
        <table className="management-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Heritage Site</th>
              <th>Location</th>
              <th>Latitude</th>
              <th>Longitude</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {sites.length > 0 ? (
              sites.map(site => (
                <tr key={site.id}>
                  <td>{site.id}</td>
                  <td><strong>{site.name}</strong></td>
                  <td>{site.location}</td>
                  <td>{site.latitude ?? '—'}</td>
                  <td>{site.longitude ?? '—'}</td>
                  <td>
                    <button
                      className="management-edit"
                      onClick={() => onEdit(site)}
                    >
                      Edit
                    </button>

                    <button
                      className="management-delete"
                      onClick={() => onDelete(site.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6">No heritage records available.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// --------------------------------------------------
// MAIN WEBSITE
// --------------------------------------------------

function App() {
  const [scrollProgress, setScrollProgress] = useState(0)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [darkMode, setDarkMode] = useState(
  () => localStorage.getItem('heritageconnect_theme') === 'dark'
)
  const [backendStatus, setBackendStatus] = useState('Connecting...')
  const [apiSites, setApiSites] = useState([])
  
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedSite, setSelectedSite] = useState(null)
  const [editingSite, setEditingSite] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [showAuth, setShowAuth] = useState(false)
  const [showScrollTop, setShowScrollTop] = useState(false)

  // Notification message
  const [notification, setNotification] = useState({
    message: '',
    type: 'success'
  })

  const [token, setToken] = useState(
    () => localStorage.getItem('heritageconnect_token') || ''
  )

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('heritageconnect_user') || 'null')
    } catch {
      return null
    }
  })

  const isLoggedIn = Boolean(token && user)

  function showNotification(message, type = 'success') {
    setNotification({ message, type })

    window.setTimeout(() => {
      setNotification({ message: '', type: 'success' })
    }, 4000)
  }

  function handleLogin(newToken, newUser) {
    localStorage.setItem('heritageconnect_token', newToken)
    localStorage.setItem('heritageconnect_user', JSON.stringify(newUser))

    setToken(newToken)
    setUser(newUser)
    setShowAuth(false)

    showNotification('You have logged in successfully!')
  }

  function handleLogout() {
    localStorage.removeItem('heritageconnect_token')
    localStorage.removeItem('heritageconnect_user')

    setToken('')
    setUser(null)
    setEditingSite(null)
    setShowAuth(false)

    showNotification('You have logged out successfully!')
  }

  async function loadHeritageSites() {
    const response = await fetch(`${API}/api/heritage`)

    if (!response.ok) {
      throw new Error('Failed to fetch heritage sites')
    }

    const data = await response.json()
    setApiSites(data)
    setLoadError('')
  }

  useEffect(() => {
    fetch(`${API}/api/health`)
      .then(response => {
        if (!response.ok) throw new Error('Backend request failed')
        return response.json()
      })
      .then(data => setBackendStatus(data.message || 'Connected'))
      .catch(() => setBackendStatus('Backend connection failed!'))

    loadHeritageSites()
      .catch(error => {
        console.error(error)
        setLoadError(error.message)
      })
      .finally(() => setLoading(false))
  }, [])

useEffect(() => {
  function handleScroll() {
    const scrollTop = window.scrollY
    const scrollHeight =
      document.documentElement.scrollHeight - window.innerHeight

    const progress =
      scrollHeight > 0 ? (scrollTop / scrollHeight) * 100 : 0

    setScrollProgress(progress)
    setShowScrollTop(scrollTop > 400)
  }

  window.addEventListener('scroll', handleScroll)
  handleScroll()

  return () => {
    window.removeEventListener('scroll', handleScroll)
  }
}, [])


  // --------------------------------------------------
  // DELETE HERITAGE SITE
  // --------------------------------------------------

  async function handleDelete(siteId) {
    const confirmDelete = window.confirm(
      'Are you sure you want to delete this heritage site?'
    )

    if (!confirmDelete) return

    try {
      const response = await fetch(`${API}/api/heritage/${siteId}`, {
        method: 'DELETE',
        headers: authHeaders(token, false)
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Delete failed')
      }

      const deletedSite = apiSites.find(site => site.id === siteId)

      setApiSites(previous =>
        previous.filter(site => site.id !== siteId)
      )

      if (selectedSite?.id === siteId) {
        setSelectedSite(null)
      }

      if (editingSite?.id === siteId) {
        setEditingSite(null)
      }

      showNotification(
        `${deletedSite?.name || 'Heritage site'} deleted successfully!`
      )

      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      })
    } catch (error) {
      showNotification('Error: ' + error.message, 'error')
    }
  }

  
  const filteredSites = apiSites.filter(site =>
    (site.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (site.location || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  // CUSTOM 404 ERROR PAGE

  if (
    window.location.pathname !== '/' &&
    window.location.pathname !== '/index.html'
  ) {
    return (
      <div className={`website loading-screen ${darkMode ? 'dark-mode' : ''}`}>
        <div className="loading-content">
          <div className="loading-logo">H</div>

          <h1>404</h1>

          <h2>Page Not Found</h2>

          <p>
            Sorry! The heritage page you are looking for does not exist.
          </p>

          <a href="/" className="explore-button">
            Return to Homepage
          </a>
        </div>
      </div>
    )
  }


  // PROFESSIONAL LOADING SCREEN

  if (loading) {
    return (
      <div className={`website loading-screen ${darkMode ? 'dark-mode' : ''}`}>
        <div className="loading-content">
          <div className="loading-logo">H</div>

          <h1>HeritageConnect</h1>

          <p>Discover India's timeless heritage</p>

          <div className="loading-spinner"></div>

          <span>Loading heritage treasures...</span>
        </div>
      </div>
    )
  }

  return (

    <div className={`website ${darkMode ? 'dark-mode' : ''}`}>

<div className="scroll-progress">
  <div
    className="scroll-progress-fill"
    style={{ width: `${scrollProgress}%` }}
  />
</div>

      {showScrollTop && (
  <button
    className="scroll-top-button"
    onClick={() => {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      })
    }}
    aria-label="Scroll to top"
    title="Back to top"
  >
    ↑
  </button>
)}

      {/* NOTIFICATION MESSAGE */}

      {notification.message && (
        <div
          className={`notification-message ${notification.type}`}
          role="status"
        >
          {notification.message}
        </div>
      )}

      {/* BACKEND STATUS */}

      <div className="backend-status">
        <strong>Backend Status:</strong>
        <p>{backendStatus}</p>
      </div>

      {/* NAVIGATION BAR */}

      <header className="navbar">
        <h2 className="logo">HeritageConnect</h2>
        <button
  className="mobile-menu-button"
  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
  aria-label="Toggle navigation menu"
>
  {mobileMenuOpen ? '✕' : '☰'}
</button>

        <nav className={mobileMenuOpen ? 'mobile-nav active' : 'mobile-nav'}>
          <a href="#home">Home</a>
          <a href="#discover">Discover</a>

          {isLoggedIn && <a href="#dashboard">Dashboard</a>}
          {isLoggedIn && <a href="#management">Management</a>}

          <a href="#archive">Digital Archive</a>
          <a href="#about">About</a>
        </nav>
        {mobileMenuOpen && (
  <div className="mobile-menu-close-space" />
)}
        <button
  className="theme-toggle"
  onClick={() => {
    const newMode = !darkMode
    setDarkMode(newMode)
    localStorage.setItem(
      'heritageconnect_theme',
      newMode ? 'dark' : 'light'
    )
  }}
>
  {darkMode ? '☀️ Light Mode' : '🌙 Dark Mode'}
</button>

        {isLoggedIn ? (
          <div className="account-actions">
            <span>Welcome, {user.name}</span>

            <button className="login-button" onClick={handleLogout}>
              Logout
            </button>
          </div>
        ) : (
          <button className="login-button" onClick={() => setShowAuth(true)}>
            Login / Register
          </button>
        )}
      </header>

      {/* LOGIN WINDOW */}

      {showAuth && (
        <AuthForm
          onLogin={handleLogin}
          onClose={() => setShowAuth(false)}
        />
      )}

      {/* HOME SECTION */}

      <section className="hero" id="home">
        <p className="tagline">PRESERVING OUR CULTURE</p>

        <h1>
          Discover India's
          <br />
          <span>Rich Heritage</span>
        </h1>

        <p className="description">
          Explore historical places, discover cultural stories,
          and help preserve our heritage for future generations.
        </p>

        <h2>Explore Heritage Locations</h2>

        <p>
          Discover historical places across India using our interactive map.
        </p>

        {loading ? (
  <div className="loading-container">
    <div className="loading-spinner"></div>
    <p>Discovering India's heritage sites...</p>
  </div>
) : (
  <HeritageMap sites={apiSites} />
)}

        <a href="#discover" className="explore-button">
          Explore Heritage
        </a>
      </section>

      {/* USER DASHBOARD */}

      {isLoggedIn && (
        <UserDashboard
          user={user}
          sites={apiSites}
        />
      )}

      {/* HERITAGE MANAGEMENT PANEL */}

      {isLoggedIn && (
        <HeritageManagementPanel
          sites={apiSites}
          onEdit={site => {
            setEditingSite(site)
            setSelectedSite(null)
            document.getElementById('discover')?.scrollIntoView({
              behavior: 'smooth'
            })
          }}
          onDelete={handleDelete}
        />
      )}

      {/* DISCOVER HERITAGE SITES */}

      <section className="heritage-section" id="discover">
        {editingSite ? (
          <EditHeritageForm
            site={editingSite}
            token={token}
            onCancel={() => setEditingSite(null)}
            onSiteUpdated={async () => {
              await loadHeritageSites()
              setEditingSite(null)
              showNotification('Heritage site updated successfully!')
            }}
          />
        ) : selectedSite ? (
          <div className="details-page">
            <button
              className="details-button"
              onClick={() => setSelectedSite(null)}
            >
              ← Back to Heritage Sites
            </button>

            <img
              src={getImageUrl(selectedSite.image)}
              alt={selectedSite.name}
              className="details-image"
            />

            <h2>{selectedSite.name}</h2>
            <p>📍 {selectedSite.location}</p>

            <h3>About This Heritage Site</h3>
            <p>{selectedSite.description}</p>

            <h3>Historical Information</h3>
            <p>{selectedSite.history}</p>

            <p>
              Latitude: {selectedSite.latitude ?? 'Not provided'}
            </p>

            <p>
              Longitude: {selectedSite.longitude ?? 'Not provided'}
            </p>
          </div>
        ) : (
          <>
            <h2>Discover Heritage Sites</h2>

            <p className="section-description">
              Explore India's historical and cultural treasures.
            </p>

            <input
              type="text"
              className="search-box"
              placeholder="Search heritage sites or locations..."
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
            />

            {loading && (
  <div className="loading-container">
    <div className="loading-spinner"></div>
    <p>Loading heritage collection...</p>
  </div>
)}

            {loadError && (
  <div className="error-container">
    <h3>Unable to Load Heritage Sites</h3>
    <p>{loadError}</p>
    <button onClick={async () => {
      setLoading(true)
      try {
        await loadHeritageSites()
      } catch (error) {
        setLoadError(error.message)
      } finally {
        setLoading(false)
      }
    }}>
      Try Again
    </button>
  </div>
)}
            <div className="heritage-container">
              {filteredSites.length > 0 ? (
                filteredSites.map(site => (
                  <HeritageCard
                    key={site.id}
                    site={site}
                    isLoggedIn={isLoggedIn}
                    onViewDetails={setSelectedSite}
                    onEdit={setEditingSite}
                    onDelete={handleDelete}
                  />
                ))
              ) : (
                !loading && (
                  <p className="no-results">
                    No heritage sites found. Try another search.
                  </p>
                )
              )}
            </div>
          </>
        )}
      </section>

      {/* ABOUT SECTION */}

      <section className="about" id="about">
        <h2>Preserving Heritage for the Future</h2>

        <p>
          HeritageConnect brings technology and community knowledge
          together to document and promote India's cultural heritage.
        </p>
      </section>

      {/* HERITAGE ASSISTANT */}

      <section className="assistant-section">
        <HeritageAssistant sites={apiSites} />
      </section>

      {/* FOOTER AND ADD HERITAGE FORM */}

      <footer id="archive">
        {isLoggedIn ? (
          <section className="add-heritage-section">
            <AddHeritageForm
              token={token}
              onSiteAdded={async () => {
                await loadHeritageSites()
                showNotification('Heritage site added successfully!')
              }}
            />
          </section>
        ) : (
          <section className="add-heritage-section">
            <h2>Contribute to HeritageConnect</h2>

            <p>
              Log in to add and manage heritage sites.
            </p>

            <button
              className="login-button"
              onClick={() => setShowAuth(true)}
            >
              Login to Contribute
            </button>
          </section>
        )}

        <p>© 2026 HeritageConnect | Preserving Our Heritage</p>
      </footer>

    </div>
  )
}

export default App
