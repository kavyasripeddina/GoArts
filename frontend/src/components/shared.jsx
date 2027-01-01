// GoArts AI - Shared Components
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Music, Bell, Search, X, Menu, LogOut, User, Settings, ChevronDown, Heart, Star, MapPin, Tag, Check, CheckCircle2, Sun, Moon, PlusCircle, Trophy, BarChart2, Eye, ShieldCheck, Calendar, Award } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/ThemeContext';
import { miscAPI } from '../lib/api';
export { formatINR, formatDate } from '../lib/utils';

// ── GoArts Brand Performing Arts Logo Emblem ───────────────
export const GoArtsLogoIcon = ({ size = 32 }) => {
  const pad = Math.max(2, Math.round(size * 0.08));
  const radius = Math.max(8, Math.round(size * 0.26));
  const innerSize = size - pad * 2;
  return (
    <span
      style={{
        width: size,
        height: size,
        padding: pad,
        borderRadius: `${radius}px`,
        background: '#ffffff',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'hidden',
      }}
    >
      <img
        src="/logo-icon.png"
        alt="GoArts AI Logo"
        width={innerSize}
        height={innerSize}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
        }}
      />
    </span>
  );
};

// ── Logo ───────────────────────────────────────────────────
export const Logo = ({ size = 'md' }) => {
  const sizes = { sm: { icon: 30, text: 'text-lg' }, md: { icon: 36, text: 'text-xl' }, lg: { icon: 46, text: 'text-2xl' } };
  const s = sizes[size] || sizes.md;
  return (
    <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', textDecoration: 'none' }}>
      <GoArtsLogoIcon size={s.icon} />
      <span className={`${s.text} font-display`} style={{ fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.3px', display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
        <span>GoArts</span>
        <span style={{ color: 'var(--accent)' }}>AI</span>
      </span>
    </Link>
  );
};

// ── Navbar ─────────────────────────────────────────────────
export const Navbar = ({ transparent = false }) => {
  const { user, logout } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifRef = useRef(null);
  const userMenuRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const { data } = await miscAPI.getNotifications();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {}
  };

  useEffect(() => {
    if (user) {
      loadNotifications();
      const interval = setInterval(loadNotifications, 15000);
      return () => clearInterval(interval);
    }
  }, [user]);

  // Handle click outside to close dropdowns
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifsOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleNotifs = async () => {
    const nextState = !notifsOpen;
    setNotifsOpen(nextState);
    if (nextState) {
      setUserMenuOpen(false);
      setLoadingNotifs(true);
      await loadNotifications();
      setLoadingNotifs(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await miscAPI.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {}
  };

  const handleNotifClick = async (notif) => {
    try {
      if (!notif.isRead) {
        await miscAPI.markAsRead(notif.id);
        setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch {}
    setNotifsOpen(false);

    if (notif.link?.startsWith('/')) {
      navigate(notif.link);
    } else if (user?.role === 'admin') {
      if (notif.type?.includes('customer_kyc') || notif.message?.includes('Customer KYC')) {
        navigate('/admin?tab=customer-kyc');
      } else if (notif.type?.includes('verification') || notif.type?.includes('celebrity') || notif.message?.includes('Verification') || notif.message?.includes('Celebrity')) {
        navigate('/admin?tab=verifications');
      } else if (notif.type?.includes('membership') || notif.message?.includes('Subscription') || notif.message?.includes('Membership')) {
        navigate('/admin?tab=memberships');
      } else if (notif.type?.includes('booking') || notif.message?.includes('Booking') || notif.message?.includes('booking')) {
        navigate('/admin?tab=bookings');
      } else if (notif.type?.includes('artist') || notif.message?.includes('Artist') || notif.message?.includes('artist')) {
        navigate('/admin?tab=artists');
      } else {
        navigate('/admin?tab=overview');
      }
    } else if (user?.role === 'artist') {
      if (notif.type?.includes('booking')) {
        navigate('/artist/dashboard?tab=bookings');
      } else if (notif.type?.includes('verification')) {
        navigate('/artist/dashboard?tab=settings');
      } else {
        navigate('/artist/dashboard');
      }
    } else {
      if (notif.type?.includes('booking')) {
        navigate('/dashboard?tab=bookings');
      } else if (notif.type?.includes('kyc')) {
        navigate('/dashboard?tab=profile');
      } else {
        navigate('/dashboard');
      }
    }
  };

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '';
    const diff = Math.floor((new Date() - new Date(dateStr)) / 1000);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  const getDashboardLink = () => {
    if (!user) return '/login';
    if (user.role === 'admin') return '/admin';
    if (user.role === 'artist') return '/artist/dashboard';
    return '/dashboard';
  };

  const currentPathWithSearch = location.pathname + (location.search || '');
  const isItemActive = (href) => {
    if (href.includes('?')) return currentPathWithSearch === href;
    return location.pathname === href && !location.search;
  };

  const navItems = user?.role === 'admin' ? [
    ['Command Center', '/admin'],
    ['Artist Verifications', '/admin?tab=verifications'],
    ['Customer KYC', '/admin?tab=customer-kyc'],
    ['Memberships Ledger', '/admin?tab=memberships'],
    ['AI Governance', '/ai-ecosystem'],
    ['Explore Artists', '/artists'],
    ['Open Gigs Board', '/events'],
  ] : user?.role === 'artist' ? [
    ['Artist Hub', '/artist/dashboard'],
    ['Open Gigs Board', '/events'],
    ['AI Gig Planner', '/ai-planner'],
    ['AI Studio', '/ai-ecosystem'],
    ['Artist Plans', '/premium'],
    ['Explore Artists', '/artists'],
  ] : [
    ['Explore Artists', '/artists'],
    ['Open Gigs Board', '/events'],
    ['Leaderboard', '/leaderboard'],
    ['AI Planner', '/ai-planner'],
    ['AI Studio', '/ai-ecosystem'],
    ['Organizer Plans', '/premium'],
    ['How It Works', '/#how-it-works'],
  ];

  return (
    <nav className={`nav${transparent && !scrolled && !mobileOpen ? ' nav--clear' : ''}`}>
      <div className="nav__bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
          <Logo />
          {user?.role === 'admin' && (
            <span style={{ fontSize: '0.75rem', background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--accent)', border: '1px solid var(--color-border)', borderRadius: '6px', padding: '0.12rem 0.45rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Admin
            </span>
          )}
        </div>
        {/* Desktop Nav */}
        <div className="nav__links">
          {navItems.map(([label, href]) => {
            const active = isItemActive(href);
            return (
              <Link key={label} to={href} className={`nav__link${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
                {label}
              </Link>
            );
          })}
        </div>
        <div className="nav__actions">
          {/* Light / Dark Mode Toggle Button */}
          <button
            onClick={toggleTheme}
            id="global-theme-toggle"
            className="theme-toggle-btn"
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            aria-label="Toggle theme"
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {user ? (
            <>
              {/* Notifications Dropdown */}
              <div style={{ position: 'relative' }} ref={notifRef}>
                <button
                  type="button"
                  onClick={toggleNotifs}
                  style={{
                    position: 'relative',
                    background: notifsOpen ? 'var(--color-surface)' : 'transparent',
                    border: 'none',
                    color: notifsOpen ? 'var(--accent)' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: '0.45rem',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s',
                  }}
                  title="Notifications"
                  aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                >
                  <Bell size={20} />
                  {unreadCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: '-2px',
                        right: '-2px',
                        background: 'var(--accent-fill)',
                        color: 'white',
                        borderRadius: '50%',
                        minWidth: '17px',
                        height: '17px',
                        padding: '0 3px',
                        fontSize: '0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        border: '2px solid var(--color-midnight)',
                      }}
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifsOpen && (
                  <div className="nav__panel nav__panel--notifs">
                    {/* Header */}
                    <div
                      style={{
                        padding: '0.85rem 1rem',
                        borderBottom: '1px solid var(--color-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'var(--color-surface)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Bell size={16} color="var(--accent)" />
                        <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                          Notifications
                        </span>
                        {unreadCount > 0 && (
                          <span
                            style={{
                              background: 'rgba(var(--accent-rgb), 0.07)',
                              color: 'var(--accent)',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              padding: '0.15rem 0.5rem',
                              borderRadius: '999px',
                            }}
                          >
                            {unreadCount} new
                          </span>
                        )}
                      </div>

                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--accent)',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: '0.2rem 0.4rem',
                            borderRadius: '6px',
                          }}
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>

                    {/* Notification List */}
                    <div style={{ overflowY: 'auto', flex: 1, maxHeight: '360px' }}>
                      {loadingNotifs ? (
                        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                          Loading alerts...
                        </div>
                      ) : notifications.length === 0 ? (
                        <div style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
                          <Bell size={26} color="var(--text-muted)" style={{ margin: '0 auto 0.5rem', opacity: 0.6 }} />
                          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                            All caught up!
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                            No notifications right now.
                          </div>
                        </div>
                      ) : (
                        notifications.map((n) => {
                          const isVerif = n.type?.includes('verification') || n.type?.includes('celebrity');
                          const isBooking = n.type?.includes('booking');
                          return (
                            <div
                              key={n.id}
                              onClick={() => handleNotifClick(n)}
                              style={{
                                padding: '0.85rem 1rem',
                                borderBottom: '1px solid var(--color-border)',
                                cursor: 'pointer',
                                background: n.isRead ? 'transparent' : 'rgba(var(--accent-rgb), 0.06)',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '0.75rem',
                                transition: 'background 0.15s ease',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.background = n.isRead ? 'var(--color-surface)' : 'rgba(var(--accent-rgb), 0.07)';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background = n.isRead ? 'transparent' : 'rgba(var(--accent-rgb), 0.06)';
                              }}
                            >
                              <div
                                style={{
                                  width: '32px',
                                  height: '32px',
                                  borderRadius: 'var(--radius-md)',
                                  background: isVerif
                                    ? 'rgba(var(--accent-rgb), 0.07)'
                                    : isBooking
                                    ? 'rgba(var(--accent-rgb), 0.07)'
                                    : 'rgba(var(--success-rgb), 0.15)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                  fontSize: '0.9rem',
                                }}
                              >
                                {isVerif ? <ShieldCheck size={15} color="var(--accent)" /> : isBooking ? <Calendar size={15} color="var(--accent)" /> : <Bell size={15} color="var(--color-success)" />}
                              </div>

                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: '0.82rem',
                                    fontWeight: n.isRead ? 500 : 700,
                                    color: 'var(--text-primary)',
                                    lineHeight: 1.4,
                                    wordBreak: 'break-word',
                                  }}
                                >
                                  {n.message}
                                </div>
                                <div
                                  style={{
                                    fontSize: '0.75rem',
                                    color: 'var(--text-muted)',
                                    marginTop: '0.25rem',
                                  }}
                                >
                                  {formatTimeAgo(n.createdAt)}
                                </div>
                              </div>

                              {!n.isRead && (
                                <div
                                  style={{
                                    width: '8px',
                                    height: '8px',
                                    borderRadius: '50%',
                                    background: 'var(--accent-fill)',
                                    marginTop: '0.35rem',
                                    flexShrink: 0,
                                  }}
                                />
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
              {/* User Menu */}
              <div style={{ position: 'relative' }} ref={userMenuRef}>
                <button onClick={() => setUserMenuOpen(!userMenuOpen)} className="nav__user" aria-label="Account menu" aria-expanded={userMenuOpen}>
                  <div className="nav__avatar">
                    {user.name?.[0]?.toUpperCase() || 'U'}
                  </div>
                  <span className="nav__name">{user.name?.split(' ')[0]}</span>
                  <ChevronDown size={14} />
                </button>
                {userMenuOpen && (
                  <div className="nav__panel nav__panel--menu">
                    <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--color-border)', marginBottom: '0.5rem' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)' }}>{user.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{user.email}</div>
                      <span className={`badge badge-info`} style={{ marginTop: '0.4rem', textTransform: 'capitalize' }}>{user.role}</span>
                    </div>
                    {[
                      ['My Profile', user.role === 'artist' ? '/artist/dashboard?tab=profile' : user.role === 'admin' ? '/admin?tab=profile' : '/dashboard?tab=profile', <User key="icon" size={14}/>],
                      ['My Dashboard', user.role === 'admin' ? '/admin?tab=overview' : getDashboardLink(), <BarChart2 key="icon" size={14}/>],
                      user.role === 'customer' ? ['Post an Event Gig', '/events?post=true', <PlusCircle key="icon" size={14}/>] : ['Browse Gigs', '/events', <Music key="icon" size={14}/>],
                      ['Top Leaderboard', '/leaderboard', <Trophy key="icon" size={14}/>],
                    ].filter(Boolean).map(([label, href, icon]) => (
                      <button key={label} onClick={() => { navigate(href); setUserMenuOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', padding: '0.6rem 0.75rem', background: 'transparent', border: 'none', color: 'var(--text-secondary)', fontSize: '0.875rem', cursor: 'pointer', borderRadius: 'var(--radius-md)', transition: 'all 0.15s' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--color-deep)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                        {icon} {label}
                      </button>
                    ))}
                    <button onClick={() => { logout(); setUserMenuOpen(false); navigate('/'); }} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', padding: '0.6rem 0.75rem', background: 'transparent', border: 'none', color: 'var(--color-error)', fontSize: '0.875rem', cursor: 'pointer', borderRadius: 'var(--radius-md)', transition: 'all 0.15s', marginTop: '0.25rem', borderTop: '1px solid var(--color-border)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(var(--error-rgb), 0.1)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <LogOut size={14} /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-secondary btn-sm">Sign in</Link>
              <Link to="/register" className="btn btn-primary btn-sm nav__register">Book Talent</Link>
            </>
          )}
          {/* Mobile Menu Button */}
          <button className="nav__toggle" onClick={() => setMobileOpen(!mobileOpen)} aria-label={mobileOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileOpen}>
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>
      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="nav__mobile">
          {navItems.map(([label, href]) => (
            <Link key={label} to={href} onClick={() => setMobileOpen(false)} className={`nav__link${isItemActive(href) ? ' active' : ''}`}>
              {label}
            </Link>
          ))}
          {!user && (
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem' }}>
              <Link to="/login" onClick={() => setMobileOpen(false)} className="btn btn-secondary btn-sm" style={{ flex: 1 }}>Sign In</Link>
              <Link to="/register" onClick={() => setMobileOpen(false)} className="btn btn-primary btn-sm" style={{ flex: 1 }}>Get Started</Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
};

// ── Footer ─────────────────────────────────────────────────
export const Footer = () => (
  <footer style={{ background: 'var(--color-deep)', borderTop: '1px solid var(--color-border)', padding: '3rem 0 1.5rem' }}>
    <div className="container">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '2rem', marginBottom: '2rem' }}>
        <div>
          <Logo size="md" />
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.7, marginTop: '1rem', maxWidth: '260px' }}>
            Book singers, bands, dancers, DJs and comedians for events across India.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem' }}>
            {['Instagram', 'YouTube', 'Twitter', 'LinkedIn'].map((s) => (
              <a key={s} href="#" style={{ width: '36px', height: '36px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', fontSize: '0.75rem', fontWeight: 700, transition: 'all 0.2s', textDecoration: 'none' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--palette-blue)'; e.currentTarget.style.color = '#ffffff'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'var(--color-surface)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}>
                {s[0]}
              </a>
            ))}
          </div>
        </div>
        {[
          { title: 'Discover', links: ['All Artists', 'Live Arena Bands', 'Classical & Cinematic Dancers', 'Playback Singers', 'DJs & Mashups'] },
          { title: 'Events', links: ['Weddings', 'Corporate Galas', 'College Festivals', 'Stadium Concerts', 'Private Parties'] },
          { title: 'Platform', links: ['How It Works', 'AI Event Planner', 'Artist Verification', 'Transparency & Escrow', 'Contact Us'] },
        ].map(({ title, links }) => (
          <div key={title}>
            <h4 style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-primary)', marginBottom: '1rem', }}>{title}</h4>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {links.map((l) => (
                <li key={l}><a href="#" style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', transition: 'color 0.2s' }} onMouseEnter={e => e.target.style.color = 'var(--accent)'} onMouseLeave={e => e.target.style.color = 'var(--text-secondary)'}>{l}</a></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>© {new Date().getFullYear()} GoArts. All rights reserved.</p>
        <div style={{ display: 'flex', gap: '1.5rem' }}>
          {['Privacy Policy', 'Terms of Service', 'Cookie Policy'].map((l) => (
            <a key={l} href="#" style={{ color: 'var(--text-muted)', fontSize: '0.8rem', transition: 'color 0.2s' }} onMouseEnter={e => e.target.style.color = 'var(--accent)'} onMouseLeave={e => e.target.style.color = 'var(--text-muted)'}>{l}</a>
          ))}
        </div>
      </div>
    </div>
  </footer>
);

// ── Artist Card ────────────────────────────────────────────
export const ArtistCard = ({ artist, onFavoriteToggle, isFavorite, compact = false }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [imgError, setImgError] = useState(false);

  const formatPrice = (p) => `₹${(p || 0).toLocaleString('en-IN')}`;
  const isEstablished = artist.artistTier === 'established';
  const isCelebrityVerified = artist.verificationStatus === 'celebrity_verified';
  const isIdVerified = artist.verified || artist.aadhaarVerified;

  const fallbackImage = `https://ui-avatars.com/api/?name=${encodeURIComponent(artist.displayName)}&background=E7E5F0&color=241A5E&size=400`;
  const planLabel = { elite: 'Elite Featured', pro: 'Pro Featured' }[artist.subscriptionTier];
  const verifiedLabel = isCelebrityVerified ? 'Verified celebrity: identity and work checked by GoArts' : 'Government ID verified';
  const talentScore = artist.talentScore ?? artist.evaluationMetrics?.talentScore ?? 0;

  return (
    <article className="artist-card" onClick={() => navigate(`/artists/${artist.id}`)}>
      <div className="artist-card__image">
        <img src={(!imgError && artist.image) || fallbackImage} alt="" loading="lazy" onError={() => setImgError(true)} />
      </div>

      {user && (
        <button
          type="button"
          className={`artist-card__fav${isFavorite ? ' active' : ''}`}
          aria-label={isFavorite ? `Remove ${artist.displayName} from saved artists` : `Save ${artist.displayName}`}
          aria-pressed={Boolean(isFavorite)}
          onClick={(e) => { e.stopPropagation(); onFavoriteToggle?.(artist.id); }}
        >
          <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
      )}

      <div className="artist-card__body">
        <h3 className="artist-card__name">
          <span><Link to={`/artists/${artist.id}`} onClick={(e) => e.stopPropagation()}>{artist.displayName}</Link></span>
          {(isCelebrityVerified || isIdVerified) && <CheckCircle2 size={17} color="var(--color-success)" role="img" aria-label={verifiedLabel} />}
        </h3>

        <div className="artist-card__line">{[artist.serviceType || artist.category, artist.city].filter(Boolean).join(' · ')}</div>

        <div className="artist-card__line artist-card__line--muted">
          {artist.reviewCount > 0 && (
            <>
              <span className="artist-card__rating">
                <Star size={13} fill="currentColor" /> {Number(artist.rating).toFixed(1)} ({artist.reviewCount})
              </span>
              {' · '}
            </>
          )}
          Talent score {talentScore}/100
        </div>

        {!compact && (
          <div className="artist-card__line artist-card__line--muted">
            {[isEstablished ? 'Established' : 'Emerging', artist.languages?.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}
          </div>
        )}

        <div className="artist-card__footer">
          <div className="artist-card__price"><small>From</small> {formatPrice(artist.startingPrice)}</div>
          {planLabel && <span className="artist-card__plan">{planLabel}</span>}
        </div>
      </div>
    </article>
  );
};

// ── Loading Spinner ────────────────────────────────────────
export const Spinner = ({ size = 40, center = false }) => (
  <div style={{ display: 'flex', justifyContent: center ? 'center' : 'flex-start', alignItems: 'center', padding: center ? '4rem 0' : '0' }}>
    <div style={{ width: size, height: size, border: '3px solid var(--color-border)', borderTop: '3px solid var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
  </div>
);

// ── Empty State ────────────────────────────────────────────
export const EmptyState = ({ icon: Icon, title, description, action }) => (
  <div className="empty-state">
    {Icon && (
      <div className="empty-state__icon">
        <Icon size={36} />
      </div>
    )}
    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>{title}</h3>
    {description && <p style={{ fontSize: '0.875rem', maxWidth: '400px', lineHeight: 1.6, color: 'var(--text-secondary)' }}>{description}</p>}
    {action && <div style={{ marginTop: '1.5rem' }}>{action}</div>}
  </div>
);

// ── Status Badge ───────────────────────────────────────────
export const StatusBadge = ({ status }) => {
  const labels = {
    requested: 'Requested', quoted: 'Quoted', confirmed: 'Confirmed',
    completed: 'Completed', cancelled: 'Cancelled', declined: 'Declined',
    approved: 'Approved', pending: 'Pending', suspended: 'Suspended', rejected: 'Rejected',
  };
  return (
    <span className={`badge status-${status}`} style={{ textTransform: 'capitalize' }}>
      {labels[status] || status}
    </span>
  );
};

// ── Star Rating ────────────────────────────────────────────
export const StarRating = ({ rating, max = 5, size = 14 }) => (
  <div className="stars">
    {Array.from({ length: max }, (_, i) => (
      <Star key={i} size={size} fill={i < Math.floor(rating) ? 'var(--accent)' : 'none'} color={i < Math.floor(rating) ? 'var(--accent)' : 'var(--color-border-light)'} />
    ))}
  </div>
);

// ── Soundwave ──────────────────────────────────────────────
export const Soundwave = ({ bars = 8 }) => (
  <div className="soundwave">
    {Array.from({ length: bars }, (_, i) => (
      <div key={i} className="soundwave__bar" />
    ))}
  </div>
);

// ── Protected Route ────────────────────────────────────────
export const ProtectedRoute = ({ children, role }) => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        navigate('/login', { state: { from: location.pathname + location.search } });
      } else if (role && user.role !== role && !(role === 'artist' && user.role === 'admin') && !(role === 'customer' && user.role === 'manager')) {
        navigate(user.role === 'admin' ? '/admin' : user.role === 'artist' ? '/artist/dashboard' : '/dashboard');
      }
    }
  }, [user, loading, role, navigate, location]);

  if (loading) return <Spinner center size={50} />;
  if (!user) return null;
  if (role && user.role !== role && !(role === 'artist' && user.role === 'admin') && !(role === 'customer' && user.role === 'manager')) return null;
  return children;
};

// formatINR and formatDate are re-exported from ../lib/utils via the top-level export above
