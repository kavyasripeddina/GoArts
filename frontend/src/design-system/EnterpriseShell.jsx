// GoArts AI - Unified Enterprise Application Shell (Sidebar + Topbar + Workspace Switcher + CmdK Search)
import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  GitBranch,
  FolderLock,
  Share2,
  Bot,
  Building2,
  Webhook,
  Activity,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Compass,
  CalendarPlus,
  Sparkles,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/ThemeContext';
import { enterpriseAPI, miscAPI } from '../lib/api';
import { GoArtsLogoIcon } from '../components/shared';

export default function EnterpriseShell({ title, subtitle, actions = null, children }) {
  const { user, logout, isAdmin, isArtist, isManager } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const [orgs, setOrgs] = useState([]);
  const [activeOrgId, setActiveOrgId] = useState(
    () => sessionStorage.getItem('goarts_workspace_id') || ''
  );
  const [unreadCount, setUnreadCount] = useState(0);

  // Global Cmd+K Search State
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);

  const loadContext = useCallback(async () => {
    if (!user) return;
    try {
      const [orgRes, notifRes] = await Promise.all([
        enterpriseAPI.listOrgs().catch(() => null),
        miscAPI.getNotifications().catch(() => null),
      ]);
      if (orgRes?.data?.data) {
        const list = orgRes.data.data.organizations || [];
        setOrgs(list);
        if (!activeOrgId && list[0]?.id) {
          setActiveOrgId(list[0].id);
          sessionStorage.setItem('goarts_workspace_id', list[0].id);
        }
      }
      if (notifRes?.data) {
        setUnreadCount(notifRes.data.unreadCount || 0);
      }
    } catch {}
  }, [user, activeOrgId]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  // Keyboard shortcut Cmd+K / Ctrl+K for Global Search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen || !searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await enterpriseAPI.globalSearch(searchQuery.trim());
        setSearchResults(data.data?.results || null);
      } catch {
        setSearchResults(null);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [searchOpen, searchQuery]);

  const handleWorkspaceChange = (newId) => {
    setActiveOrgId(newId);
    sessionStorage.setItem('goarts_workspace_id', newId);
    window.location.reload();
  };

  const rolePortalPath = isAdmin ? '/admin' : isArtist ? '/artist/dashboard' : '/dashboard';
  const rolePortalLabel = isAdmin ? 'Admin Governance' : isArtist ? 'Artist Portal' : isManager ? 'Client Bookings Portal' : 'Customer Portal';

  const navGroups = [
    {
      label: 'Enterprise Core',
      items: [
        { to: '/enterprise', label: 'Command Analytics', icon: LayoutDashboard },
        { to: '/enterprise/workflows', label: 'Workflows & Approvals', icon: GitBranch },
        { to: '/enterprise/ai-hub', label: 'AI Agent Hub (HITL)', icon: Bot },
      ],
    },
    {
      label: 'Files & Collaboration',
      items: [
        { to: '/enterprise/documents', label: 'Document Vault', icon: FolderLock },
        { to: '/enterprise/shares', label: 'Share Center', icon: Share2 },
      ],
    },
    {
      label: 'Platform & Marketplace',
      items: [
        { to: rolePortalPath, label: rolePortalLabel, icon: ShieldCheck },
        { to: '/artists', label: 'Explore Artists', icon: Compass },
        { to: '/events', label: 'Open Gigs Board', icon: CalendarPlus },
        { to: '/ai-ecosystem', label: 'AI Creative Studio', icon: Sparkles },
      ],
    },
    {
      label: 'Administration & APIs',
      items: [
        { to: '/enterprise/workspace', label: 'Workspace & Sessions', icon: Building2 },
        { to: '/enterprise/integrations', label: 'Integrations & Webhooks', icon: Webhook },
        { to: '/enterprise/system', label: 'System Health & Settings', icon: Activity },
      ],
    },
  ];

  const SidebarContent = (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '1rem 0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', padding: '0.25rem 0.4rem 1rem' }}>
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', textDecoration: 'none' }}>
          <GoArtsLogoIcon size={30} />
          {!collapsed && (
            <span style={{ fontWeight: 900, fontSize: '1.05rem', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Go<span style={{ color: '#BC4639' }}>Arts</span>{' '}
              <span style={{ fontSize: '0.68rem', background: 'linear-gradient(135deg, #4285F4, #BC4639)', color: '#fff', padding: '0.1rem 0.38rem', borderRadius: '6px' }}>
                ENT
              </span>
            </span>
          )}
        </Link>
        <button
          type="button"
          className="desktop-only-btn"
          onClick={() => setCollapsed((c) => !c)}
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            width: '26px',
            height: '26px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-muted)',
            cursor: 'pointer',
          }}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Workspace Switcher */}
      {!collapsed && orgs.length > 0 && (
        <div style={{ marginBottom: '1rem', padding: '0 0.25rem' }}>
          <label style={{ display: 'block', fontSize: '0.66rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '0.25rem' }}>
            Active Workspace
          </label>
          <select
            className="form-select"
            value={activeOrgId}
            onChange={(e) => handleWorkspaceChange(e.target.value)}
            style={{ fontSize: '0.8rem', padding: '0.45rem 0.6rem', fontWeight: 700 }}
          >
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.plan.toUpperCase()})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Navigation Groups */}
      <nav style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {navGroups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <div style={{ fontSize: '0.67rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.55px', padding: '0 0.6rem 0.35rem' }}>
                {group.label}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              {group.items.map(({ to, label, icon: Icon }) => {
                const active = location.pathname === to;
                return (
                  <Link
                    key={to}
                    to={to}
                    onClick={() => setMobileDrawer(false)}
                    title={collapsed ? label : undefined}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: collapsed ? 'center' : 'flex-start',
                      gap: '0.65rem',
                      padding: collapsed ? '0.6rem' : '0.55rem 0.7rem',
                      borderRadius: '10px',
                      textDecoration: 'none',
                      fontSize: '0.84rem',
                      fontWeight: active ? 700 : 600,
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                      background: active ? 'linear-gradient(135deg, #4285F4, #BC4639)' : 'transparent',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <Icon size={16} style={{ flexShrink: 0 }} />
                    {!collapsed && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer User Strip */}
      <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.75rem', marginTop: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', gap: '0.5rem' }}>
        {!collapsed && (
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.name}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
              {user?.role}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/login');
          }}
          title="Sign out"
          style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            color: '#ef4444',
            borderRadius: '9px',
            padding: '0.4rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <LogOut size={15} />
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--color-midnight)', color: 'var(--text-primary)' }}>
      {/* Desktop Sidebar */}
      <aside
        style={{
          width: collapsed ? '72px' : '256px',
          flexShrink: 0,
          background: 'var(--color-surface)',
          borderRight: '1px solid var(--color-border)',
          transition: 'width 0.2s ease',
          position: 'sticky',
          top: 0,
          height: '100vh',
          display: 'none',
        }}
        className="enterprise-sidebar-desktop"
      >
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileDrawer && (
        <div
          onClick={() => setMobileDrawer(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1200, display: 'flex' }}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{ width: '268px', height: '100%', background: 'var(--color-surface)', borderRight: '1px solid var(--color-border)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0.5rem 0.75rem 0' }}>
              <button type="button" onClick={() => setMobileDrawer(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Sticky Topbar */}
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 90,
            background: 'var(--color-surface)',
            borderBottom: '1px solid var(--color-border)',
            padding: '0.75rem 1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
            <button
              type="button"
              onClick={() => setMobileDrawer(true)}
              className="enterprise-mobile-menu-btn"
              style={{
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                padding: '0.45rem',
                color: 'var(--text-primary)',
                cursor: 'pointer',
              }}
            >
              <Menu size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {title}
              </h1>
              {subtitle && (
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {actions}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                padding: '0.42rem 0.75rem',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              <Search size={14} />
              <span>Global Search</span>
              <kbd style={{ fontSize: '0.68rem', padding: '0.08rem 0.35rem', borderRadius: '5px', background: 'var(--color-midnight)', border: '1px solid var(--color-border)' }}>
                Ctrl+K
              </kbd>
            </button>

            <Link
              to="/enterprise/workspace"
              title="Notifications & Preferences"
              style={{
                position: 'relative',
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                width: '34px',
                height: '34px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-secondary)',
              }}
            >
              <Bell size={16} />
              {unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-4px',
                    right: '-4px',
                    background: '#BC4639',
                    color: '#fff',
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    borderRadius: '999px',
                    padding: '0.05rem 0.35rem',
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              style={{
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                width: '34px',
                height: '34px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
              title="Toggle Light / Dark theme"
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        <main style={{ flex: 1, padding: '1.5rem', maxWidth: '1440px', width: '100%', margin: '0 auto' }}>
          {children}
        </main>
      </div>

      {/* Cmd+K Global Search Modal */}
      {searchOpen && (
        <div
          onClick={() => setSearchOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 12, 18, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1400,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            paddingTop: '10vh',
            paddingLeft: '1rem',
            paddingRight: '1rem',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '620px',
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: '18px',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.9rem 1.15rem', borderBottom: '1px solid var(--color-border)' }}>
              <Search size={18} color="#4285F4" />
              <input
                autoFocus
                style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', color: 'var(--text-primary)', fontSize: '0.95rem' }}
                placeholder="Search artists, bookings, documents, workflows, AI runs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button type="button" onClick={() => setSearchOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ maxHeight: '420px', overflowY: 'auto', padding: '0.85rem 1.15rem' }}>
              {searching ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>Searching across workspace...</div>
              ) : !searchQuery.trim() ? (
                <div style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Type keywords to search across Artists, Bookings, Open Gigs, Documents, Workflows & AI Executions.
                </div>
              ) : searchResults ? (
                Object.entries(searchResults).every(([, arr]) => arr.length === 0) ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>No matches for "{searchQuery}".</div>
                ) : (
                  Object.entries(searchResults).map(
                    ([group, items]) =>
                      items.length > 0 && (
                        <div key={group} style={{ marginBottom: '0.9rem' }}>
                          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                            {group}
                          </div>
                          {items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(item.url);
                              }}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.55rem 0.75rem',
                                borderRadius: '10px',
                                border: 'none',
                                background: 'transparent',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                cursor: 'pointer',
                                color: 'var(--text-primary)',
                              }}
                            >
                              <div>
                                <div style={{ fontSize: '0.86rem', fontWeight: 700 }}>{item.title}</div>
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{item.subtitle}</div>
                              </div>
                              <ExternalLink size={14} color="#4285F4" />
                            </button>
                          ))}
                        </div>
                      )
                  )
                )
              ) : null}
            </div>
          </div>
        </div>
      )}

      <style>{`
        @media (min-width: 960px) {
          .enterprise-sidebar-desktop { display: block !important; }
          .enterprise-mobile-menu-btn { display: none !important; }
        }
        @media (max-width: 959px) {
          .desktop-only-btn { display: none !important; }
        }
      `}</style>
    </div>
  );
}
