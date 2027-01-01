// GoArts AI - Customer Dashboard with Split Payments, Mutual Chat & Verified KYC
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calendar, Heart, Bell, Star, User, Settings, LogOut, Clock, CheckCircle,
  XCircle, ChevronRight, Music, AlertCircle, ShieldCheck, MessageSquare,
  CreditCard, Sparkles, X, PlusCircle, Check, BarChart2, Camera, Upload, Crown
} from 'lucide-react';
import { useActiveTabInView } from '../lib/useActiveTabInView';
import { Navbar, Spinner, StatusBadge, EmptyState, StarRating, formatINR, formatDate } from '../components/shared';
import { bookingsAPI, miscAPI, authAPI, aiAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import CityPicker from '../components/CityPicker';
import {
  CancelModal, MilestonePaymentModal, AadhaarVerificationModal
} from '../components/BookingActionsModal';
import { ChatModal, useChatLink } from '../components/ChatModal';
import CustomerPlanPanel from '../components/plans/CustomerPlanPanel';
import CompareArtists from '../components/plans/CompareArtists';
import EliteServices from '../components/plans/EliteServices';
import BookingSteps from '../components/BookingSteps';
import toast from 'react-hot-toast';

const TABS = [
  { id: 'overview', label: 'Overview', icon: BarChart2 },
  { id: 'bookings', label: 'My Bookings', icon: Calendar },
  { id: 'favorites', label: 'Saved Artists', icon: Heart },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'profile', label: 'My Profile & KYC', icon: User },
];

export default function CustomerDashboard() {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'overview');
  const [bookings, setBookings] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [membershipStatus, setMembershipStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [reviewModal, setReviewModal] = useState(null);
  const [cancelModalBooking, setCancelModalBooking] = useState(null);
  const [paymentModalData, setPaymentModalData] = useState(null); // { booking, milestone }
  const [chatModalBooking, setChatModalBooking] = useState(null);
  const [showKycModal, setShowKycModal] = useState(false);

  useEffect(() => {
    setActiveTab(searchParams.get('tab') || 'overview');
  }, [searchParams]);

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(() => {
      loadDashboardData(true);
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const loadDashboardData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [bRes, fRes, nRes, mRes] = await Promise.allSettled([
        bookingsAPI.myBookings({ role: 'customer', limit: 50 }),
        miscAPI.getFavorites(),
        miscAPI.getNotifications(),
        aiAPI.myMembership(),
      ]);
      if (bRes.status === 'fulfilled') setBookings(bRes.value.data.bookings || []);
      if (fRes.status === 'fulfilled') setFavorites(fRes.value.data.favorites || []);
      if (nRes.status === 'fulfilled') setNotifications(nRes.value.data.notifications || []);
      if (mRes.status === 'fulfilled') setMembershipStatus(mRes.value.data);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useChatLink(bookings, loading, setChatModalBooking);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const removeFavorite = async (artistId) => {
    try {
      await miscAPI.removeFavorite(artistId);
      setFavorites(prev => prev.filter(f => f.artistId !== artistId));
      toast.success('Removed from favorites.');
    } catch {
      toast.error('Failed to remove favorite.');
    }
  };

  const openNotification = (n) => {
    if (!n.isRead) {
      setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, isRead: true } : x));
      miscAPI.markAsRead(n.id).catch(() => {});
    }
    navigate(n.link);
  };

  const markNotificationsRead = async () => {
    try {
      await miscAPI.markAllRead();
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch { }
  };

  const handleAcceptDirectChat = async (booking) => {
    try {
      const { data } = await bookingsAPI.requestChat(booking.id);
      const isEnabled = Boolean(data.chatEnabled);
      const updated = data.booking || {
        ...booking,
        chatEnabled: isEnabled,
        chatRequestedBy: isEnabled ? 'both' : 'customer'
      };
      setBookings(prev => prev.map(b => b.id === booking.id ? updated : b));
      setChatModalBooking(updated);
      toast.success(data.message || `Direct chat unlocked with ${booking.artist?.displayName || 'artist'}!`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to accept chat request.');
    }
  };

  const upcomingBookings = bookings.filter(b => ['requested', 'quoted', 'confirmed'].includes(b.status));
  const completedBookings = bookings.filter(b => b.status === 'completed');
  const incomingChatRequests = bookings.filter(b => b.chatRequestedBy === 'artist' && !b.chatEnabled && !['cancelled', 'declined'].includes(b.status));
  const unreadNotifs = notifications.filter(n => !n.isRead).length;

  useActiveTabInView(activeTab, !loading);

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--color-midnight)' }}><Spinner size={50} /></div>;

  return (
    <div style={{ background: 'var(--color-midnight)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      <Navbar />
      <div className="dash">
        {/* Sidebar */}
        <aside className="dash__side">
          {/* User card */}
          <div
            onClick={() => handleTabChange('profile')}
            className="dash__profile"
            title="Click to view My Profile & KYC"
          >
            <div className="dash__avatar">
              {user?.avatar ? (
                <img src={user.avatar} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                user?.name?.[0]?.toUpperCase() || 'U'
              )}
            </div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              {user?.name}
              {user?.aadhaarVerified && (
                <ShieldCheck size={18} color="var(--color-success)" title="Govt ID / Aadhaar Verified" />
              )}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '0.2rem', fontWeight: 600 }}>My Profile & Settings ›</div>

            {/* Aadhaar Verified Status Badge */}
            <div style={{ marginTop: '0.75rem' }}>
              {user?.aadhaarVerified ? (
                <div style={{ background: 'rgba(var(--success-rgb), 0.1)', border: '1px solid rgba(var(--success-rgb), 0.3)', borderRadius: '999px', padding: '0.25rem 0.6rem', fontSize: '0.75rem', color: 'var(--color-success)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <ShieldCheck size={13} /> Govt ID Verified
                </div>
              ) : user?.aadhaarStatus === 'under_review' ? (
                <div style={{ background: 'rgba(var(--warning-rgb), 0.12)', border: '1px solid rgba(var(--warning-rgb), 0.3)', borderRadius: '999px', padding: '0.25rem 0.6rem', fontSize: '0.75rem', color: 'var(--color-warning)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }} title="Aadhaar submitted to Admin for approval">
                  <Clock size={13} />Aadhaar Under Admin Review
                </div>
              ) : (
                <button
                  onClick={() => setShowKycModal(true)}
                  style={{ background: 'rgba(var(--warning-rgb), 0.1)', border: '1px solid rgba(var(--warning-rgb), 0.3)', borderRadius: '999px', padding: '0.25rem 0.6rem', fontSize: '0.75rem', color: 'var(--color-warning)', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <AlertCircle size={13} /> Verify Aadhaar ID
                </button>
              )}
            </div>

            {/* Membership Plan Badge & Upgrade Link */}
            <div style={{ marginTop: '0.65rem' }}>
              {membershipStatus?.activeMembership ? (
                <div style={{
                  background: membershipStatus.isElite ? 'rgba(var(--warning-rgb), 0.15)' : 'rgba(var(--accent-rgb), 0.07)',
                  border: `1px solid ${membershipStatus.isElite ? 'var(--color-warning)' : 'var(--accent)'}`,
                  borderRadius: 'var(--radius-md)',
                  padding: '0.35rem 0.65rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.4rem',
                }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: membershipStatus.isElite ? 'var(--color-warning)' : 'var(--accent)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Crown size={12} /> {membershipStatus.activeMembership.planName || 'Elite Plan'}
                  </span>
                  <button
                    onClick={() => navigate('/premium')}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer', textDecoration: 'underline' }}
                  >
                    Manage
                  </button>
                </div>
              ) : membershipStatus?.pendingMembership ? (
                <div style={{
                  background: 'rgba(var(--warning-rgb), 0.1)',
                  border: '1px solid rgba(var(--warning-rgb), 0.3)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.35rem 0.65rem',
                  fontSize: '0.75rem',
                  color: 'var(--color-warning)',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}>
                  <Clock size={12} /> {membershipStatus.pendingMembership.planName} (Under Review)
                </div>
              ) : (
                <button
                  onClick={() => navigate('/premium')}
                  style={{
                    width: '100%',
                    background: 'transparent',
                    border: '1px solid var(--color-border-light)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.4rem 0.65rem',
                    color: 'var(--accent)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem'
                  }}
                >
                  <Crown size={13} /> Upgrade to Elite / Pro
                </button>
              )}
            </div>
          </div>

          <nav data-tab-row className="dash__nav" aria-label="Dashboard sections">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => handleTabChange(id)} className={`dash__tab${activeTab === id ? ' active' : ''}`} aria-current={activeTab === id ? 'page' : undefined}>
                <Icon size={16} />
                {label}
                {id === 'bookings' && incomingChatRequests.length > 0 && (
                  <span className="dash__count dash__count--chat" title="Artist Requested Direct Chat!"><MessageSquare size={11} /></span>
                )}
                {id === 'notifications' && unreadNotifs > 0 && (
                  <span className="dash__count">{unreadNotifs}</span>
                )}
              </button>
            ))}

            {/* Quick Link to Open Events Board */}
            <button onClick={() => navigate('/events')} className="dash__tab dash__tab--gigs">
              <PlusCircle size={16} /> Post / View Event Gigs
            </button>

            <button onClick={() => { logout(); navigate('/'); }} className="dash__tab dash__tab--out">
              <LogOut size={16} /> Sign Out
            </button>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="dash__main">
          {/* Pending Membership Notification Banner */}
          {membershipStatus?.pendingMembership && (
            <div style={{
              background: 'rgba(var(--warning-rgb), 0.12)',
              border: '1px solid var(--color-warning)',
              borderRadius: 'var(--radius-lg)',
              padding: '1rem 1.25rem',
              marginBottom: '1.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ background: 'var(--warning-fill)', borderRadius: 'var(--radius-md)', padding: '0.5rem', display: 'flex', color: 'white' }}>
                  <Crown size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                    Your {membershipStatus.pendingMembership.planName} Membership Application is Under Review
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                    Payment method: <strong>{membershipStatus.pendingMembership.paymentMethod?.toUpperCase()}</strong> · Reference: <code style={{ color: 'var(--accent)' }}>{membershipStatus.pendingMembership.transactionRef}</code>. GoArts Admins are verifying your payment. Privileges will activate upon review.
                  </div>
                </div>
              </div>
              <button onClick={() => navigate('/premium')} className="btn btn-sm btn-outline" style={{ fontSize: '0.75rem' }}>
                View Payment Details
              </button>
            </div>
          )}
          {/* Direct Chat Request Alert Banner */}
          {incomingChatRequests.length > 0 && (
            <div style={{
              background: 'rgba(var(--success-rgb), 0.14)',
              border: '1px solid var(--color-success)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.1rem 1.35rem',
              marginBottom: '1.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
              boxShadow: 'none',
              animation: 'fadeIn 0.3s ease'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ width: '42px', height: '42px', borderRadius: '50%', background: 'var(--success-fill)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0, boxShadow: 'none' }}>
                  <MessageSquare size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    Direct Chat Request Received ({incomingChatRequests.length})
                    <span style={{ fontSize: '0.75rem', background: 'var(--success-fill)', color: '#fff', padding: '0.15rem 0.55rem', borderRadius: '999px', fontWeight: 700 }}>Action Required</span>
                  </div>
                  <div style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                    {incomingChatRequests.map(b => `${b.artist?.displayName || 'Artist'} (${b.eventType})`).join(', ')} wants to chat directly to coordinate your event booking!
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {incomingChatRequests.map(b => (
                  <button
                    key={b.id}
                    className="btn btn-primary btn-sm"
                    onClick={() => handleAcceptDirectChat(b)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: 'var(--success-fill)',
                      borderColor: 'var(--color-success)',
                      fontWeight: 700,
                      boxShadow: 'none',
                      padding: '0.5rem 1rem'
                    }}
                  >
                    <CheckCircle size={15} /> Accept & Chat with {b.artist?.displayName || 'Artist'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Overview */}
          {activeTab === 'overview' && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
                <div>
                  <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.25rem', color: 'var(--text-primary)' }}>Welcome back, {user?.name?.split(' ')[0]}!</h1>
                  <p style={{ color: 'var(--text-secondary)' }}>Manage your booking requests, payments, and artist communications.</p>
                </div>

                <button className="btn btn-primary" onClick={() => navigate('/events?post=true')} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <PlusCircle size={16} /> Post an Event Gig
                </button>
              </div>

              {/* Stats */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.875rem', marginBottom: '2rem' }}>
                {[
                  { label: 'Total Bookings', value: bookings.length, icon: Calendar, color: 'var(--accent)' },
                  { label: 'Upcoming Events', value: upcomingBookings.length, icon: Clock, color: 'var(--accent)' },
                  { label: 'Completed Events', value: completedBookings.length, icon: CheckCircle, color: 'var(--color-success)' },
                  { label: 'Saved Artists', value: favorites.length, icon: Heart, color: 'var(--accent)' },
                ].map(({ label, value, icon: Icon, color }) => (
                  <div key={label} className="stat-card">
                    <div className="stat-card__icon" style={{ background: `color-mix(in srgb, ${color} 10%, transparent)` }}><Icon size={22} color={color} /></div>
                    <div className="stat-card__value">{value}</div>
                    <div className="stat-card__label">{label}</div>
                  </div>
                ))}
              </div>

              <CustomerPlanPanel plan={membershipStatus} bookings={bookings} />
              <EliteServices isElite={Boolean(membershipStatus?.isElite)} />

              {/* Action Required Alert: Performance Completed — Settle 50% Balance & Review */}
              {completedBookings.some(b => b.paymentStatus === 'advance_paid' || !b.hasReview) && (
                <div style={{
                  background: 'rgba(var(--accent-rgb), 0.07)',
                  border: '1px solid var(--accent)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.25rem 1.5rem',
                  marginBottom: '1.75rem',
                  boxShadow: 'none',
                  animation: 'fadeIn 0.3s ease'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.6rem' }}>
                    <AlertCircle size={20} color="var(--accent)" />
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      Action Required: Performance Completed by Artist
                    </h3>
                  </div>
                  <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: '1.5' }}>
                    The artist has completed their live show. Please pay the remaining 50% balance to release the final payout, and share your experience with a rating & review!
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {completedBookings.filter(b => b.paymentStatus === 'advance_paid' || !b.hasReview).map(b => (
                      <CustomerBookingCard 
                        key={`action-${b.id}`} 
                        booking={b} 
                        onCancel={() => setCancelModalBooking(b)} 
                        onPay={(milestone) => setPaymentModalData({ booking: b, milestone })}
                        onChat={() => setChatModalBooking(b)}
                        onAcceptChat={handleAcceptDirectChat}
                        onReview={setReviewModal} 
                        navigate={navigate} 
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Upcoming bookings */}
              <h3 style={{ fontWeight: 700, marginBottom: '1rem', color: 'var(--text-primary)' }}>Upcoming Events</h3>
              {upcomingBookings.length === 0 ? (
                <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '2rem' }}>
                  No upcoming bookings. <button onClick={() => navigate('/artists')} style={{ background: 'transparent', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontWeight: 600 }}>Discover artists</button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginBottom: '2rem' }}>
                  {upcomingBookings.slice(0, 3).map(b => (
                    <CustomerBookingCard
                      key={b.id}
                      booking={b}
                      onCancel={() => setCancelModalBooking(b)}
                      onPay={(milestone) => setPaymentModalData({ booking: b, milestone })}
                      onChat={() => setChatModalBooking(b)}
                      onAcceptChat={handleAcceptDirectChat}
                      onReview={setReviewModal}
                      navigate={navigate}
                    />
                  ))}
                  {upcomingBookings.length > 3 && (
                    <button className="btn btn-secondary btn-sm" onClick={() => handleTabChange('bookings')}>View all {upcomingBookings.length} bookings <ChevronRight size={14} /></button>
                  )}
                </div>
              )}

              {/* Completed bookings section on Overview */}
              {completedBookings.length > 0 && (
                <div>
                  <h3 style={{ fontWeight: 700, marginBottom: '1rem', color: 'var(--text-primary)' }}>Past & Completed Performances</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {completedBookings.slice(0, 2).map(b => (
                      <CustomerBookingCard 
                        key={b.id} 
                        booking={b} 
                        onCancel={() => setCancelModalBooking(b)} 
                        onPay={(milestone) => setPaymentModalData({ booking: b, milestone })}
                        onChat={() => setChatModalBooking(b)}
                        onAcceptChat={handleAcceptDirectChat}
                        onReview={setReviewModal} 
                        navigate={navigate} 
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bookings */}
          {activeTab === 'bookings' && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>My Bookings</h1>
                <button className="btn btn-secondary btn-sm" onClick={() => navigate('/events')}>
                  View Open Gigs
                </button>
              </div>

              {bookings.length === 0 ? (
                <EmptyState icon={Calendar} title="No bookings yet" description="Start by exploring artists and submitting a booking request."
                  action={<button className="btn btn-primary" onClick={() => navigate('/artists')}><Music size={14} /> Discover Artists</button>} />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {bookings.map(b => (
                    <CustomerBookingCard
                      key={b.id}
                      booking={b}
                      onCancel={() => setCancelModalBooking(b)}
                      onPay={(milestone) => setPaymentModalData({ booking: b, milestone })}
                      onChat={() => setChatModalBooking(b)}
                      onAcceptChat={handleAcceptDirectChat}
                      onReview={setReviewModal}
                      navigate={navigate}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Favorites */}
          {activeTab === 'favorites' && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '1.5rem' }}>Saved Artists</h1>
              <CompareArtists artists={favorites.map((f) => f.artist).filter(Boolean)} allowed={Boolean(membershipStatus?.isPro)} />
              {favorites.length === 0 ? (
                <EmptyState icon={Heart} title="No saved artists" description="Browse artists and click the heart icon to save your favorites."
                  action={<button className="btn btn-primary" onClick={() => navigate('/artists')}><Music size={14} /> Discover Artists</button>} />
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '1.25rem' }}>
                  {favorites.map(({ artist, artistId }) => artist && (
                    <div key={artistId} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
                      <div style={{ position: 'relative', height: '180px' }}>
                        <img src={artist.image} alt={artist.displayName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(artist.displayName)}&background=f59e0b&color=090a10`; }} />
                        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(9,10,16,0.9), transparent)' }} />
                      </div>
                      <div style={{ padding: '1rem' }}>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-warning)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '0.25rem' }}>{artist.category}</div>
                        <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>{artist.displayName}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.875rem', color: 'var(--color-warning)', fontWeight: 700 }}>From {formatINR(artist.startingPrice)}</span>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button className="btn btn-primary btn-sm" onClick={() => navigate(`/artists/${artist.id}`)}>View</button>
                            <button className="btn btn-secondary btn-sm" onClick={() => removeFavorite(artistId)}><Heart size={12} /></button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Notifications */}
          {activeTab === 'notifications' && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Notifications</h1>
                {unreadNotifs > 0 && <button className="btn btn-secondary btn-sm" onClick={markNotificationsRead}>Mark all as read</button>}
              </div>
              {notifications.length === 0 ? (
                <EmptyState icon={Bell} title="No notifications" description="You'll see updates about your bookings and artist quotes here." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {notifications.map(n => (
                    <div key={n.id} style={{ background: n.isRead ? 'var(--color-card)' : 'rgba(var(--accent-rgb), 0.07)', border: `1px solid ${n.isRead ? 'var(--color-border)' : 'rgba(var(--accent-rgb), 0.07)'}`, borderRadius: 'var(--radius-lg)', padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', boxShadow: 'var(--shadow-sm)' }}>
                      <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: n.isRead ? 'var(--color-border)' : 'var(--accent-fill)', flexShrink: 0 }} />
                      <div style={{ flex: 1 }}>
                        <p style={{ fontSize: '0.875rem', color: n.isRead ? 'var(--text-secondary)' : 'var(--text-primary)', fontWeight: n.isRead ? 400 : 600, lineHeight: 1.5 }}>{n.message}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{formatDate(n.createdAt)}</p>
                      </div>
                      {n.link?.startsWith('/') && (
                        <button type="button" className="btn btn-secondary btn-sm" style={{ flexShrink: 0 }} onClick={() => openNotification(n)}>
                          {n.link.includes('chat=') ? 'Open chat' : 'View'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Profile & KYC Settings */}
          {(activeTab === 'profile' || activeTab === 'settings') && (
            <ProfileSettings
              user={user}
              updateUser={updateUser}
              onOpenKyc={() => setShowKycModal(true)}
            />
          )}
        </main>
      </div>

      {/* Review Modal */}
      {reviewModal && (
        <ReviewModal booking={reviewModal} onClose={() => setReviewModal(null)} onSuccess={(bookingId) => {
          setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, hasReview: true } : b));
          setReviewModal(null);
          toast.success('Review submitted! Thank you.');
          bookingsAPI.myBookings().then(({ data }) => {
            if (data.bookings) setBookings(data.bookings);
          }).catch(() => {});
        }} />
      )}

      {/* Cancel Booking Modal */}
      {cancelModalBooking && (
        <CancelModal
          booking={cancelModalBooking}
          userRole="customer"
          onClose={() => setCancelModalBooking(null)}
          onSuccess={(updatedBooking) => {
            setBookings(prev => prev.map(b => b.id === updatedBooking.id ? updatedBooking : b));
          }}
        />
      )}

      {/* Milestone Payment Modal (50% before, 50% after) */}
      {paymentModalData && (
        <MilestonePaymentModal
          booking={paymentModalData.booking}
          milestone={paymentModalData.milestone}
          onClose={() => setPaymentModalData(null)}
          onSuccess={(updatedBooking) => {
            setBookings(prev => prev.map(b => b.id === updatedBooking.id ? updatedBooking : b));
          }}
        />
      )}

      {/* Mutual Agreement Chat Modal */}
      {chatModalBooking && (
        <ChatModal
          booking={chatModalBooking}
          currentUser={user}
          onClose={() => setChatModalBooking(null)}
          onChatUpdated={(updatedBooking) => {
            setBookings(prev => prev.map(b => b.id === updatedBooking.id ? updatedBooking : b));
            setChatModalBooking(updatedBooking);
          }}
        />
      )}

      {/* Government Aadhaar KYC Verification Modal */}
      {showKycModal && (
        <AadhaarVerificationModal
          user={user}
          onClose={() => setShowKycModal(false)}
          onSuccess={(updatedUser) => {
            updateUser(updatedUser);
          }}
        />
      )}
    </div>
  );
}

// ── CUSTOMER BOOKING CARD COMPONENT ──────────────────────────
function CustomerBookingCard({ booking, onCancel, onPay, onChat, onAcceptChat, onReview, navigate }) {
  const canCancel = ['requested', 'quoted', 'confirmed'].includes(booking.status);
  const canReview = booking.status === 'completed' && !booking.hasReview;

  // Split payment triggers: Advance is ONLY payable after artist accepts/quotes
  const canPayAdvance = ['quoted', 'accepted', 'confirmed'].includes(booking.status) && booking.paymentStatus === 'unpaid';
  const canPayBalance = booking.status === 'completed' && booking.paymentStatus === 'advance_paid';

  return (
    <div className="booking-card" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap', boxShadow: 'var(--shadow-sm)' }}>
      {booking.artist?.image && (
        <img
          src={booking.artist.image}
          alt={booking.artist?.displayName}
          style={{ width: '64px', height: '64px', borderRadius: 'var(--radius-lg)', objectFit: 'cover', flexShrink: 0 }}
          onError={e => { e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(booking.artist?.displayName || 'A')}&background=E7E5F0&color=241A5E`; }}
        />
      )}
      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
          <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
            {booking.artist?.displayName || 'Unknown Artist'}
          </span>
          {(booking.artist?.aadhaarVerified || booking.artist?.verified) && (
            <span style={{ color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.75rem', fontWeight: 700 }} title="Government ID Verified Legal Artist">
              <ShieldCheck size={16} /> Verified Artist
            </span>
          )}
          <StatusBadge status={booking.status} />

          {/* Direct Chat Status Badges */}
          {booking.chatRequestedBy === 'artist' && !booking.chatEnabled && !['cancelled', 'declined'].includes(booking.status) && (
            <span style={{
              background: 'rgba(var(--warning-rgb), 0.15)',
              border: '1px solid var(--color-warning)',
              color: 'var(--color-warning)',
              borderRadius: '999px',
              padding: '0.22rem 0.75rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              boxShadow: 'none'
            }}>
              <MessageSquare size={13} /> {booking.artist?.displayName || 'Artist'} Requested Direct Chat!
            </span>
          )}

          {booking.chatRequestedBy === 'customer' && !booking.chatEnabled && !['cancelled', 'declined'].includes(booking.status) && (
            <span style={{
              background: 'rgba(var(--accent-rgb), 0.07)',
              border: '1px solid var(--color-border)',
              color: 'var(--accent)',
              borderRadius: '999px',
              padding: '0.22rem 0.65rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <Clock size={13} /> Chat Requested (Waiting for artist)
            </span>
          )}

          {booking.chatEnabled && (
            <span style={{
              background: 'rgba(var(--success-rgb), 0.15)',
              border: '1px solid var(--color-success)',
              color: 'var(--color-success)',
              borderRadius: '999px',
              padding: '0.22rem 0.65rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <CheckCircle size={13} /> Direct Chat Active
            </span>
          )}

          {/* Payment Status Pill */}
          {booking.paymentStatus === 'advance_paid' && (
            <span style={{ fontSize: '0.75rem', fontWeight: 700, background: 'rgba(var(--success-rgb), 0.12)', color: 'var(--color-success)', padding: '0.2rem 0.6rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <CheckCircle size={12} /> 50% Advance Paid
            </span>
          )}
          {booking.paymentStatus === 'fully_paid' && (
            <span style={{ fontSize: '0.75rem', fontWeight: 700, background: 'rgba(var(--success-rgb), 0.18)', color: 'var(--color-success)', padding: '0.2rem 0.6rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <CheckCircle size={12} /> 100% Fully Settled
            </span>
          )}
        </div>

        <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span>{formatDate(booking.eventDate)}</span>
          <span>{booking.eventType}</span>
          <span>{booking.eventLocation?.city || 'Location'}</span>
          {booking.quotedPrice ? (
            <span style={{ color: 'var(--accent)', fontWeight: 700 }}>Quoted: {formatINR(booking.quotedPrice)}</span>
          ) : (
            <span style={{ color: 'var(--text-secondary)' }}>Budget: {formatINR(booking.budget)}</span>
          )}
        </div>

        {booking.artistNote && (
          <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: 'var(--text-secondary)', fontStyle: 'italic', background: 'var(--color-surface)', padding: '0.35rem 0.65rem', borderRadius: '8px', border: '1px dashed var(--color-border)' }}>
            Artist note: "{booking.artistNote}"
          </div>
        )}

        {booking.cancelReason && (
          <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: 'var(--color-error)', fontStyle: 'italic' }}>
            Cancellation reason: "{booking.cancelReason}"
          </div>
        )}
        <BookingSteps booking={booking} />
      </div>

      <div className="booking-card__actions">
        {/* Chat Button with Mutual Awareness */}
        {booking.chatRequestedBy === 'artist' && !booking.chatEnabled && !['cancelled', 'declined'].includes(booking.status) ? (
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onAcceptChat ? onAcceptChat(booking) : onChat()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: 'var(--success-fill)',
              borderColor: 'var(--color-success)',
              color: '#ffffff',
              fontWeight: 700,
              boxShadow: 'none',
              padding: '0.45rem 0.85rem'
            }}
            title={`Accept ${booking.artist?.displayName || 'artist'}'s chat request to start direct messaging`}
          >
            <CheckCircle size={14} />
            Accept Chat Request
          </button>
        ) : booking.chatRequestedBy === 'customer' && !booking.chatEnabled && !['cancelled', 'declined'].includes(booking.status) ? (
          <button
            className="btn btn-secondary btn-sm"
            onClick={onChat}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--color-warning)', borderColor: 'rgba(var(--warning-rgb), 0.35)' }}
            title="You requested a direct chat. Waiting for artist to accept."
          >
            <Clock size={14} />
            Chat Pending (Waiting)
          </button>
        ) : !booking.chatEnabled && ['cancelled', 'declined'].includes(booking.status) ? null : (
          <button
            className="btn btn-secondary btn-sm"
            onClick={onChat}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              color: booking.chatEnabled ? 'var(--accent)' : 'var(--text-secondary)',
              borderColor: booking.chatEnabled ? 'var(--accent)' : undefined,
              fontWeight: booking.chatEnabled ? 700 : 500
            }}
            title={booking.chatEnabled ? 'Direct Chat Connected' : 'Request Direct Chat'}
          >
            <MessageSquare size={14} />
            {booking.chatEnabled ? 'Open Chat' : 'Request Chat'}
              {booking.unreadMessages?.customer > 0 && <span className="chat__count">{booking.unreadMessages.customer}</span>}
          </button>
        )}

        {/* Awaiting Artist Acceptance Notice */}
        {booking.status === 'requested' && (
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-warning)', background: 'rgba(var(--warning-rgb), 0.12)', border: '1px solid rgba(var(--warning-rgb), 0.35)', padding: '0.35rem 0.75rem', borderRadius: 'var(--radius-md)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <Clock size={13} /> Waiting for Artist to Accept / Quote
          </span>
        )}

        {/* 50% Advance Pay Button (Only active when artist has accepted/quoted) */}
        {canPayAdvance && (
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onPay('advance')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: 'var(--success-fill)',
              borderColor: 'var(--color-success)',
              boxShadow: 'none',
              fontWeight: 700
            }}
          >
            <CreditCard size={14} /> Pay 50% Advance ({formatINR(booking.advanceAmount || Math.round((booking.quotedPrice || booking.budget) * 0.5))})
          </button>
        )}

        {/* Confirmed Notice */}
        {booking.status === 'confirmed' && booking.paymentStatus === 'advance_paid' && (
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent)', background: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid var(--color-border)', padding: '0.35rem 0.75rem', borderRadius: 'var(--radius-md)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <CheckCircle size={13} /> Date Confirmed · Balance due after performance
          </span>
        )}

        {/* 50% Balance Pay Button (Only after artist completes show) */}
        {canPayBalance && (
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onPay('balance')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: 'var(--accent-fill)',
              borderColor: 'var(--accent)',
              fontWeight: 700
            }}
          >
            <CreditCard size={14} /> Pay Final 50% Balance ({formatINR(booking.balanceAmount || Math.round((booking.quotedPrice || booking.budget) * 0.5))})
          </button>
        )}

        {/* Rate & Review Button (Only after performance is completed) */}
        {booking.status === 'completed' && (!booking.hasReview ? (
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onReview(booking)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--warning-fill)', borderColor: 'var(--color-warning)', color: '#fff', fontWeight: 700 }}
            title="Leave a star rating & review for this artist"
          >
            <Star size={13} fill="#fff" /> Rate & Review
          </button>
        ) : (
          <span style={{ fontSize: '0.75rem', color: 'var(--color-success)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: 700, padding: '0.35rem 0.65rem', background: 'rgba(var(--success-rgb), 0.12)', border: '1px solid rgba(var(--success-rgb), 0.3)', borderRadius: '8px' }}>
            <Check size={12} strokeWidth={3} /> Reviewed
          </span>
        ))}

        {/* Cancel Button */}
        {canCancel && (
          <button
            className="btn btn-secondary btn-sm"
            onClick={onCancel}
            style={{ color: 'var(--color-error)', borderColor: 'var(--color-error)' }}
          >
            Cancel Request
          </button>
        )}
      </div>
    </div>
  );
}

// ── REVIEW MODAL ─────────────────────────────────────────────
function ReviewModal({ booking, onClose, onSuccess }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!rating) return toast.error('Please select a rating.');
    if (!comment.trim()) return toast.error('Please write a brief review comment.');
    setLoading(true);
    try {
      await bookingsAPI.submitReview(booking.id, { rating, comment: comment.trim() });
      onSuccess(booking.id);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to submit review.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: '480px' }}>
        <div className="modal__header">
          <h3 style={{ fontWeight: 700, color: 'var(--text-primary)' }}>Leave a Review & Rating</h3>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><XCircle size={20} /></button>
        </div>
        <div className="modal__body">
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
            How was your live experience with <strong style={{ color: 'var(--text-primary)' }}>{booking.artist?.displayName}</strong>? Your feedback directly impacts their public leaderboard ranking!
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', marginBottom: '1.5rem' }}>
            {[1, 2, 3, 4, 5].map(s => (
              <button key={s} onClick={() => setRating(s)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '0.25rem', transition: 'transform 0.1s' }}
                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.2)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}>
                <Star size={32} color={s <= rating ? 'var(--accent)' : 'var(--color-border)'} fill={s <= rating ? 'var(--accent)' : 'none'} />
              </button>
            ))}
          </div>
          <textarea className="form-textarea" placeholder="Share your experience (e.g., vocal performance, crowd interaction, stage presence)..." value={comment} onChange={e => setComment(e.target.value)} style={{ minHeight: '100px' }} />
        </div>
        <div className="modal__footer">
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={submit} disabled={loading}>{loading ? 'Submitting...' : 'Submit Review'}</button>
        </div>
      </div>
    </div>
  );
}

// ── PROFILE & GOVERNMENT KYC SETTINGS ────────────────────────
function ProfileSettings({ user, updateUser, onOpenKyc }) {
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '', city: user?.city || '' });
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const fileInputRef = useRef(null);

  const PRESET_AVATARS = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&q=80',
    'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&q=80',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&q=80',
  ];

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be less than 5MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      setAvatar(event.target.result);
      toast.success('Photo chosen! Click "Save Changes" to apply.');
    };
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setLoading(true);
    try {
      const { data } = await authAPI.updateMe({ ...form, avatar });
      updateUser(data.user);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      toast.success('Profile and photo updated successfully!');
    } catch {
      toast.error('Failed to save changes.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ animation: 'fadeIn 0.3s ease', width: '100%' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '1.5rem', color: 'var(--text-primary)' }}>Account & Identity Verification</h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: '1.5rem', alignItems: 'start', width: '100%' }}>
        {/* KYC Government ID Card */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', boxShadow: 'var(--shadow-sm)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: 'var(--radius-md)', background: user?.aadhaarVerified ? 'rgba(var(--success-rgb), 0.12)' : 'rgba(var(--warning-rgb), 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldCheck size={24} color={user?.aadhaarVerified ? 'var(--color-success)' : 'var(--color-warning)'} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                Government ID & Aadhaar Status
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Ensures you are recognized as a real, legal customer by artists
              </div>
            </div>
          </div>

          {user?.aadhaarVerified ? (
            <div style={{ background: 'rgba(var(--success-rgb), 0.12)', border: '1px solid rgba(var(--success-rgb), 0.3)', borderRadius: '999px', padding: '0.35rem 0.85rem', color: 'var(--color-success)', fontWeight: 700, fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <CheckCircle size={15} /> Verified by Admin
            </div>
          ) : user?.aadhaarStatus === 'under_review' ? (
            <div style={{ background: 'rgba(var(--warning-rgb), 0.12)', border: '1px solid rgba(var(--warning-rgb), 0.3)', borderRadius: '999px', padding: '0.35rem 0.85rem', color: 'var(--color-warning)', fontWeight: 700, fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <Clock size={15} /> Under Admin Review
            </div>
          ) : user?.aadhaarStatus === 'rejected' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ background: 'rgba(var(--error-rgb), 0.12)', border: '1px solid rgba(var(--error-rgb), 0.3)', borderRadius: '999px', padding: '0.35rem 0.85rem', color: 'var(--color-error)', fontWeight: 700, fontSize: '0.8rem' }}>
                ✕ Not Approved
              </span>
              <button className="btn btn-outline btn-sm" onClick={onOpenKyc} style={{ fontSize: '0.75rem', borderColor: 'var(--color-error)', color: 'var(--color-error)' }}>
                Resubmit ID
              </button>
            </div>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={onOpenKyc}>
              Verify Now
            </button>
          )}
        </div>

        {user?.aadhaarVerified ? (
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem 1rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            <div>● ID Type: <strong>{user?.aadhaarData?.idType || 'Aadhaar (UIDAI)'}</strong></div>
            <div>● Masked Number: <strong>{user?.aadhaarData?.maskedNumber || 'XXXX-XXXX-1234'}</strong></div>
            <div>● Legal Name: <strong>{user?.aadhaarData?.legalName || user?.name}</strong></div>
            <div style={{ marginTop: '0.4rem', color: 'var(--color-success)', fontSize: '0.78rem', fontWeight: 700 }}>
              Authenticated & Approved by GoArts Trust & Safety Admin
            </div>
          </div>
        ) : user?.aadhaarStatus === 'under_review' ? (
          <div style={{ background: 'rgba(var(--warning-rgb), 0.08)', border: '1px solid rgba(var(--warning-rgb), 0.25)', borderRadius: 'var(--radius-md)', padding: '0.85rem 1rem', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <strong style={{ color: 'var(--color-warning)' }}>Application Submitted for Admin Review:</strong>
            <p style={{ margin: '0.25rem 0 0' }}>
              Your {user?.aadhaarData?.idType || 'Government ID'} ({user?.aadhaarData?.maskedNumber || ''}) has been forwarded to GoArts Admin for manual authentication. Once approved, you will receive a verified client green badge.
            </p>
          </div>
        ) : user?.aadhaarStatus === 'rejected' ? (
          <div style={{ background: 'rgba(var(--error-rgb), 0.08)', border: '1px solid rgba(var(--error-rgb), 0.25)', borderRadius: 'var(--radius-md)', padding: '0.85rem 1rem', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <strong style={{ color: 'var(--color-error)' }}>✕ Admin Decision Remarks:</strong>
            <p style={{ margin: '0.25rem 0 0' }}>
              {user?.adminNotes || 'The submitted Government ID could not be validated. Please click "Resubmit ID" to upload clear details.'}
            </p>
          </div>
        ) : (
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Artists prefer working with verified organizers. Verify your Aadhaar or Government ID to get a verified green shield badge on all booking requests and event gig postings.
          </p>
        )}
        </div>

        {/* Account Settings Form */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.75rem', boxShadow: 'var(--shadow-sm)' }}>
          <h3 style={{ fontWeight: 700, marginBottom: '1.25rem', color: 'var(--text-primary)' }}>Personal Details</h3>

        {/* Profile Photo Upload Section */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1.25rem',
          padding: '1.25rem',
          background: 'var(--color-surface)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--color-border)',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
        }}>
          <div style={{
            position: 'relative',
            width: '72px',
            height: '72px',
            borderRadius: '50%',
            overflow: 'hidden',
            border: '2px solid var(--accent)',
            background: 'var(--accent-fill)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: '1.6rem',
            fontWeight: 700,
            flexShrink: 0,
            boxShadow: 'none',
          }}>
            {avatar ? (
              <img src={avatar} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              user?.name?.[0]?.toUpperCase() || 'U'
            )}
          </div>

          <div style={{ flex: 1, minWidth: '200px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
              <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                Profile Photo
              </span>
              <span style={{ fontSize: '0.75rem', background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--accent)', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: '6px' }}>
                Optional
              </span>
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
              Upload a picture so artists recognize you when you book events or message them.
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              style={{ display: 'none' }}
            />

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn btn-outline btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', padding: '0.35rem 0.8rem' }}
              >
                <Camera size={14} /> {avatar ? 'Change Photo' : 'Upload From Device'}
              </button>

              {avatar && (
                <button
                  type="button"
                  onClick={() => { setAvatar(''); toast.info('Photo removed. Click "Save Changes" to save.'); }}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.78rem', padding: '0.35rem 0.8rem', color: 'var(--color-error)' }}
                >
                  Remove
                </button>
              )}
            </div>

            {/* Quick Presets */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.6rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Or choose preset avatar:</span>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                {PRESET_AVATARS.map((pImg, idx) => (
                  <img
                    key={idx}
                    src={pImg}
                    alt="Preset"
                    onClick={() => { setAvatar(pImg); toast.success('Preset selected! Click "Save Changes" to save.'); }}
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      cursor: 'pointer',
                      objectFit: 'cover',
                      border: avatar === pImg ? '2px solid var(--accent)' : '1px solid rgba(255,255,255,0.2)',
                      transition: 'transform 0.15s ease',
                    }}
                    title="Choose preset portrait"
                    onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.2)')}
                    onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input className="form-input" type="text" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input className="form-input" type="email" value={user?.email} disabled style={{ opacity: 0.5, cursor: 'not-allowed' }} />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Email cannot be changed.</span>
          </div>
          <div className="form-group">
            <label className="form-label">Phone</label>
            <input className="form-input" type="tel" value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
          </div>
          <div className="form-group">
            <CityPicker
              label="City"
              value={form.city}
              onChange={(cityVal) => setForm(p => ({ ...p, city: cityVal }))}
              emptyLabel="Select city"
            />
          </div>
        </div>
          <button className="btn btn-primary" style={{ marginTop: '1.5rem' }} onClick={save} disabled={loading}>
            {success ? <><CheckCircle size={14} /> Saved!</> : loading ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
