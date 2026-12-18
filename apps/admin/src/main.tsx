import { ThemesPage } from './components/ThemesPage.js'
import { MenusPage } from './components/MenusPage.js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { AuthProvider, useAuth } from './auth.js'
import { BlockEditor } from './components/BlockEditor.js'
import { ContentEditorPage } from './components/ContentEditorPage.js'
import { ContentListPage } from './components/ContentListPage.js'
import { ErrorBoundary } from './components/ErrorBoundary.js'
import { LoginPage } from './components/LoginPage.js'
import { TemplateEditor } from './components/TemplateEditor.js'
import { TemplatesPage } from './components/TemplatesPage.js'
import { ComponentsPage } from './components/ComponentsPage.js'
import { useAdminRouter, type AdminRoute } from './router.js'
import './styles.css'

const navigation = [
  { label: 'Dashboard', path: '/', kind: 'dashboard' as const },
  { label: 'Pagine', path: '/content', kind: 'content' as const },
  { label: 'Temi', path: '/themes', kind: 'themes' as const },
  { label: 'Template', path: '/templates', kind: 'templates' as const },
  { label: 'Menu', path: '/menus', kind: 'menus' as const },
  { label: 'Componenti', path: '/components', kind: 'components' as const },
]

function DashboardPage({ onNavigate }: { readonly onNavigate: (path: string) => void }) {
  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CONTROL ROOM</div>
          <h1>Amministra Nodular</h1>
          <p className="muted">Una vista rapida del workspace e delle attività principali.</p>
        </div>
        <span className="status-pill">Sessione attiva</span>
      </div>

      <section className="dashboard-grid">
        <article className="panel dashboard-card">
          <div className="eyebrow">CONTENUTI</div>
          <strong>Gestisci le pagine del sito</strong>
          <p className="muted">
            Crea una bozza, aggiorna il testo e prepara le prossime pubblicazioni.
          </p>
          <button type="button" onClick={() => onNavigate('/content')}>
            Apri pagine
          </button>
        </article>
        <article className="panel dashboard-card">
          <div className="eyebrow">TEMPLATE</div>
          <strong>Modelli Liquid</strong>
          <p className="muted">
            Il workspace per i template sarà collegato al salvataggio versionato.
          </p>
          <button type="button" className="secondary" onClick={() => onNavigate('/templates')}>
            Apri template
          </button>
        </article>
      </section>

      <section className="editor-grid dashboard-preview">
        <article className="panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">EDITOR</div>
              <h2>Editor a blocchi</h2>
            </div>
            <span className="panel-tag">TipTap</span>
          </div>
          <BlockEditor
            value={{ type: 'doc', content: [] }}
            onChange={() => undefined}
            editable={false}
          />
        </article>
        <article className="panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">TEMA</div>
              <h2>Template Liquid</h2>
            </div>
            <span className="panel-tag">Liquid</span>
          </div>
          <TemplateEditor value="<h1>{{ page.title }}</h1>" onChange={() => undefined} readOnly />
        </article>
      </section>
    </section>
  )
}

function routeTitle(route: AdminRoute): string {
  if (route.kind === 'content') return 'Pagine'
  if (route.kind === 'content-editor') return route.id ? 'Modifica pagina' : 'Nuova pagina'
  if (route.kind === 'themes') return 'Temi'
  if (route.kind === 'templates') return 'Template'
  if (route.kind === 'menus') return 'Menu'
  if (route.kind === 'components') return 'Componenti'
  return 'Dashboard'
}

function App() {
  const { isLoading, session, notice, login, createInvite, logout } = useAuth()
  const { route, navigate } = useAdminRouter()

  if (isLoading) {
    return <main className="loading-page">Caricamento…</main>
  }

  if (!session) {
    return <LoginPage onLogin={login} onCreateInvite={createInvite} notice={notice} />
  }

  const renderRoute = () => {
    if (route.kind === 'content') {
      return (
        <ContentListPage
          onCreate={() => navigate('/content/new')}
          onEdit={(id) => navigate(`/content/${encodeURIComponent(id)}`)}
        />
      )
    }
    if (route.kind === 'content-editor') {
      if (route.id) {
        return (
          <ContentEditorPage
            key={route.id}
            id={route.id}
            onBack={() => navigate('/content')}
            onSaved={(id) => navigate(`/content/${encodeURIComponent(id)}`)}
          />
        )
      }
      return (
        <ContentEditorPage
          key="new"
          onBack={() => navigate('/content')}
          onSaved={(id) => navigate(`/content/${encodeURIComponent(id)}`)}
        />
      )
    }
    if (route.kind === 'themes') return <ThemesPage />
    if (route.kind === 'templates') return <TemplatesPage />
    if (route.kind === 'menus') return <MenusPage />
    if (route.kind === 'components') return <ComponentsPage />
    return <DashboardPage onNavigate={navigate} />
  }

  return (
    <div className="admin-shell admin-layout">
      <aside className="sidebar" aria-label="Navigazione principale">
        <div className="sidebar-brand">
          <div className="eyebrow">NODULAR ADMIN</div>
          <strong>Workspace</strong>
        </div>
        <nav className="sidebar-nav">
          {navigation.map((item) => (
            <button
              type="button"
              className={`nav-button ${route.kind === item.kind ? 'active' : ''}`}
              key={item.path}
              onClick={() => navigate(item.path)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="muted">{session.userId}</span>
          <button type="button" className="secondary compact" onClick={() => void logout()}>
            Esci
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="topbar">
          <div>
            <div className="eyebrow">WORKSPACE / {routeTitle(route).toUpperCase()}</div>
            <strong>{routeTitle(route)}</strong>
          </div>
          <span className="muted">it-IT</span>
        </header>
        <main className="admin-content">{renderRoute()}</main>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </AuthProvider>
  </StrictMode>,
)
