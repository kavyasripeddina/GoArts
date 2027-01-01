// GoArts AI - Artist Premium Plans & Revenue Streams (Full Payment & Admin Governance)
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Navbar, Footer } from '../components/shared';
import { useAuth } from '../context/useAuth';
import { aiAPI, authAPI, revenueAPI } from '../lib/api';
import { payOnline } from '../lib/checkout';
import { formatDate } from '../lib/utils';
import { CheckoutNotice, canPayOnline, usePaymentConfig } from '../components/CheckoutNotice';
import {
  Crown,
  Check,
  Zap,
  Star,
  Loader2,
  TrendingUp,
  DollarSign,
  Megaphone,
  Award,
  X,
  CreditCard,
  QrCode,
  Building,
  ShieldCheck,
  AlertCircle,
  Clock,
  ArrowRight,
  Video,
  Image,
  Share2,
} from 'lucide-react';
import toast from 'react-hot-toast';

const PLAN_ORDER = ['basic', 'pro', 'elite'];
const PLAN_ICONS = { basic: Star, pro: Zap, elite: Crown };

export default function ArtistPremiumPage() {
  const { user, updateUser } = useAuth();
  const paymentConfig = usePaymentConfig();
  const navigate = useNavigate();

  const [plans, setPlans] = useState([]);
  const [artistPlans, setArtistPlans] = useState([]);
  const [customerPlans, setCustomerPlans] = useState([]);
  const [selectedPlanRole, setSelectedPlanRole] = useState(user?.role === 'customer' ? 'customer' : 'artist');
  const [revenueStreams, setRevenueStreams] = useState([]);
  const [loading, setLoading] = useState(true);

  // User's membership status
  const [membershipData, setMembershipData] = useState(null);

  // Modal State
  const [activePlanModal, setActivePlanModal] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [transactionRef, setTransactionRef] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);

  // Advertising & Sponsorship Revenue Streams State
  const [revenueData, setRevenueData] = useState(null);
  const [showAdModal, setShowAdModal] = useState(false);
  const [adForm, setAdForm] = useState({
    brandName: '',
    brandCategory: 'Music Brands',
    title: '',
    tagline: '',
    placement: 'Homepage Spotlight',
    targetCity: 'Pan-India',
    amount: '25000',
    durationDays: '30',
    contactEmail: user?.email || '',
    paymentMethod: 'NetBanking',
    transactionRef: '',
  });
  const [submittingAd, setSubmittingAd] = useState(false);

  const [showSponsorModal, setShowSponsorModal] = useState(false);
  const [sponsorForm, setSponsorForm] = useState({
    sponsorName: '',
    industry: 'Corporate Enterprise',
    eventTitle: '',
    tier: 'Title Sponsor',
    targetCity: 'Hyderabad',
    amount: '500000',
    contactEmail: user?.email || '',
    benefits: 'Headline stage branding, VIP hospitality & digital promotion across GoArts AI',
    paymentMethod: 'NetBanking',
    transactionRef: '',
  });
  const [submittingSponsor, setSubmittingSponsor] = useState(false);

  const loadMembership = () => {
    if (user) {
      aiAPI.myMembership()
        .then(({ data }) => setMembershipData(data))
        .catch(() => {});
    }
  };

  const loadRevenueStreams = () => {
    revenueAPI.getStreams()
      .then(({ data }) => setRevenueData(data))
      .catch(() => {});
  };

  useEffect(() => {
    const effectiveRole = user?.role === 'customer' ? 'customer' : 'artist';
    setSelectedPlanRole(effectiveRole);
    Promise.all([
      aiAPI.subscriptionPlans(effectiveRole),
      user ? aiAPI.myMembership().catch(() => ({ data: null })) : Promise.resolve({ data: null }),
      revenueAPI.getStreams().catch(() => ({ data: null })),
    ])
      .then(([plansRes, membershipRes, revRes]) => {
        setPlans(plansRes.data.plans || []);
        setArtistPlans(plansRes.data.artistPlans || plansRes.data.plans || []);
        setCustomerPlans(plansRes.data.customerPlans || plansRes.data.plans || []);
        setRevenueStreams(plansRes.data.revenueStreams || []);
        if (membershipRes.data) setMembershipData(membershipRes.data);
        if (revRes.data) setRevenueData(revRes.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const displayedPlans = selectedPlanRole === 'customer'
    ? (customerPlans.length > 0 ? customerPlans : plans)
    : (artistPlans.length > 0 ? artistPlans : plans);

  const handleSubmitAdCampaign = async (e) => {
    e.preventDefault();
    setSubmittingAd(true);
    try {
      const { data } = await revenueAPI.requestAdCampaign({
        ...adForm,
        amount: Number(adForm.amount),
        durationDays: Number(adForm.durationDays),
      });
      toast.success(data.message || 'Brand ad campaign submitted for Admin verification!');
      setShowAdModal(false);
      loadRevenueStreams();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to submit ad campaign.');
    } finally {
      setSubmittingAd(false);
    }
  };

  const handleSubmitSponsorship = async (e) => {
    e.preventDefault();
    setSubmittingSponsor(true);
    try {
      const { data } = await revenueAPI.requestSponsorship({
        ...sponsorForm,
        amount: Number(sponsorForm.amount),
      });
      toast.success(data.message || 'Sponsorship proposal submitted for Admin verification!');
      setShowSponsorModal(false);
      loadRevenueStreams();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to submit sponsorship.');
    } finally {
      setSubmittingSponsor(false);
    }
  };

  const handleOpenSubscribe = (plan) => {
    if (!user) {
      toast.error('Please sign in to subscribe to a membership plan.');
      navigate('/login');
      return;
    }
    if (user.role === 'admin') {
      toast.success('Admin Master Access: Manage and approve member subscriptions in the Admin Ledger.');
      navigate('/admin?tab=memberships');
      return;
    }
    setActivePlanModal(plan);
    setShowTransfer(false);
    setPaymentMethod('UPI');
    setTransactionRef('');
    setNote('');
  };

  const handlePayPlan = async () => {
    setPaying(true);
    try {
      const result = await payOnline(
        { purpose: 'membership', planId: activePlanModal.id },
        `${activePlanModal.name} plan, 30 days`
      );
      if (result.status === 'paid') toast.success(`Payment successful. Your ${activePlanModal.name} plan is active.`);
      else if (result.status === 'failed') toast.error(result.message);
      else toast(result.message, { duration: 7000 });
      if (!['failed', 'cancelled'].includes(result.status)) setActivePlanModal(null);
      if (result.status === 'paid') {
        loadMembership();
        authAPI.me().then(({ data }) => updateUser(data.user)).catch(() => {});
      }
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Payment failed.');
    } finally {
      setPaying(false);
    }
  };

  const handleSubmitSubscription = async (e) => {
    e.preventDefault();
    if (!transactionRef.trim()) {
      toast.error('Please provide a payment Transaction Reference / UTR ID.');
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await aiAPI.requestMembership({
        planId: activePlanModal.id,
        paymentMethod,
        transactionRef: transactionRef.trim(),
        note: note.trim(),
      });
      toast.success(data.message || 'Membership request submitted to Admin!');
      setActivePlanModal(null);
      loadMembership();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Subscription request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-background)' }}>
        <Loader2 size={36} className="spin" style={{ color: '#4285F4' }} />
      </div>
    );
  }

  const currentPlan = membershipData?.currentPlan || user?.subscriptionTier || 'free';
  const pendingPlan = membershipData?.pendingMembership;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-background)' }}>
      <Navbar />
      <div style={{ paddingTop: '80px' }}>
        {/* Hero */}
        <div style={{ background: 'linear-gradient(135deg, var(--color-midnight), rgba(188,70,57,0.22))', borderBottom: '1px solid var(--color-border)', padding: '4rem 0 3rem', textAlign: 'center' }}>
          <div className="container">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(188,70,57,0.15)', border: '1px solid rgba(188,70,57,0.3)', borderRadius: '99px', padding: '0.35rem 1rem', marginBottom: '1.5rem' }}>
              <Crown size={15} color="#BC4639" />
              <span style={{ color: '#BC4639', fontSize: '0.8rem', fontWeight: 800, letterSpacing: '0.5px' }}>PREMIUM MEMBERSHIP TIERS</span>
            </div>
            <h1 style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '1rem', lineHeight: 1.2 }}>
              {selectedPlanRole === 'customer' ? 'Elevate Your Event Curation & Planning' : 'Grow Your Performing Career & Live Bookings'}<br />
              <span style={{ background: 'linear-gradient(135deg, #4285F4, #BC4639)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                with {selectedPlanRole === 'customer' ? 'GoArts Organizer Membership' : 'GoArts Artist Membership'}
              </span>
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', maxWidth: '640px', margin: '0 auto' }}>
              {selectedPlanRole === 'customer'
                ? 'Plans designed specifically for event organizers: unlock AI Artist Matching, Priority Quotes, Full Audience Telemetry & Event Promo Tools.'
                : 'Plans designed specifically for performing artists: unlock Priority Visibility, Lower Commissions (10%), Audience Analytics & Artist Promo Tools.'}
            </p>

            {/* Role Plan Selector (Visible to Admin/Guests; locked cleanly for Customer vs Artist accounts) */}
            {(!user || user.role === 'admin' || user.role === 'manager') && (
              <div style={{ display: 'inline-flex', gap: '0.4rem', marginTop: '1.35rem', padding: '0.3rem', borderRadius: '99px', background: 'var(--color-card)', border: '1px solid var(--color-border)' }}>
                {[
                  { id: 'artist', label: 'Artist Plans (Performers)' },
                  { id: 'customer', label: 'Customer Plans (Event Organizers)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedPlanRole(opt.id)}
                    style={{
                      padding: '0.45rem 1rem',
                      borderRadius: '99px',
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      background: selectedPlanRole === opt.id ? 'linear-gradient(135deg, #4285F4, #BC4639)' : 'transparent',
                      color: selectedPlanRole === opt.id ? '#fff' : 'var(--text-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {/* Current Status Badge */}
            {user && (
              <div style={{ marginTop: '1.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.75rem', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '99px', padding: '0.4rem 1.25rem', boxShadow: 'var(--shadow-sm)' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Logged in as <strong>{user.name}</strong></span>
                {user.role === 'admin' ? (
                  <span style={{ background: 'linear-gradient(135deg, #4285F4, #BC4639)', color: 'white', fontWeight: 800, fontSize: '0.75rem', padding: '0.15rem 0.6rem', borderRadius: '99px', textTransform: 'uppercase' }}>
                    Super Admin Master
                  </span>
                ) : (
                  <span style={{ background: currentPlan === 'elite' ? '#BC4639' : currentPlan === 'pro' ? '#4285F4' : 'var(--color-surface)', color: currentPlan === 'free' ? 'var(--text-muted)' : 'white', fontWeight: 800, fontSize: '0.75rem', padding: '0.15rem 0.6rem', borderRadius: '99px', textTransform: 'uppercase' }}>
                    {currentPlan} Tier
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="container" style={{ paddingTop: '3rem', paddingBottom: '3rem' }}>
          {/* Admin Master Mode Announcement */}
          {user?.role === 'admin' && (
            <div style={{ background: 'linear-gradient(135deg, rgba(66,133,244,0.12), rgba(188,70,57,0.12))', border: '2px solid rgba(66,133,244,0.4)', borderRadius: '20px', padding: '1.5rem 2rem', marginBottom: '2.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'linear-gradient(135deg, #4285F4, #BC4639)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                  <ShieldCheck size={28} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 900, margin: 0, color: 'var(--text-primary)' }}>
                    Admin Master Command Active — Zero Subscription Required
                  </h3>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    As Platform Administrator, you hold full master privileges. Memberships are designed for Customers and Artists. Admins verify offline/online payments and grant immediate Pro/Elite tier access.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin?tab=memberships')}
                className="btn btn-primary btn-sm"
                style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.65rem 1.25rem' }}
              >
                <Crown size={16} /> Open Memberships Approval Ledger →
              </button>
            </div>
          )}

          {/* Pending Application Alert Banner */}
          {pendingPlan && user?.role !== 'admin' && (
            <div style={{ background: 'rgba(245,158,11,0.12)', border: '2px solid rgba(245,158,11,0.4)', borderRadius: '16px', padding: '1.25rem 1.5rem', marginBottom: '2.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <Clock size={24} color="#f59e0b" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <strong style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                  Membership Application Under Admin Review
                </strong>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '0.2rem 0 0 0' }}>
                  Your request for the <strong>{pendingPlan.planName} Plan</strong> (Ref: {pendingPlan.transactionRef} via {pendingPlan.paymentMethod}) is awaiting verification by GoArts Admin. Your access will be activated upon payment confirmation.
                </p>
              </div>
            </div>
          )}

          {/* Pricing Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.75rem', marginBottom: '4rem' }}>
            {displayedPlans.map((plan) => {
              const Icon = PLAN_ICONS[plan.id] || Star;
              const isCurrent = currentPlan === plan.id;
              const isPendingThis = pendingPlan?.planId === plan.id;
              const activePlanId = membershipData?.activeMembership?.planId;
              const isLower = Boolean(activePlanId) && PLAN_ORDER.indexOf(plan.id) < PLAN_ORDER.indexOf(activePlanId);
              const canRenewThis = isCurrent && Boolean(membershipData?.canRenew);
              const isLocked = user?.role !== 'admin' && ((isCurrent && !canRenewThis) || isLower);

              return (
                <div
                  key={plan.id}
                  style={{
                    background: 'var(--color-card)',
                    border: `2px solid ${isCurrent ? '#10b981' : plan.popular ? plan.color : 'var(--color-border)'}`,
                    borderRadius: '22px',
                    padding: '2rem',
                    position: 'relative',
                    transition: 'all 0.2s',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: plan.popular ? '0 8px 30px rgba(66,133,244,0.15)' : 'none',
                  }}
                >
                  {plan.badge && (
                    <div style={{ position: 'absolute', top: '-12px', left: '50%', transform: 'translateX(-50%)', background: plan.color, color: 'white', fontSize: '0.72rem', fontWeight: 800, padding: '0.25rem 0.85rem', borderRadius: '99px', whiteSpace: 'nowrap' }}>
                      {plan.badge}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div style={{ background: `${plan.color}20`, borderRadius: '12px', padding: '0.6rem', display: 'flex' }}>
                      <Icon size={22} color={plan.color} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--text-primary)' }}>{plan.name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{plan.tagline}</div>
                    </div>
                  </div>

                  <div style={{ marginBottom: '1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem' }}>
                      <span style={{ fontSize: '2rem', fontWeight: 900, color: plan.color }}>{plan.currency}{plan.price.toLocaleString('en-IN')}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>/{plan.billingCycle}</span>
                    </div>
                  </div>

                  {isCurrent && membershipData?.expiresAt && (
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: canRenewThis ? '#f59e0b' : '#10b981', marginBottom: '1rem' }}>
                      Active until {formatDate(membershipData.expiresAt)} ({membershipData.daysLeft} day{membershipData.daysLeft === 1 ? '' : 's'} left)
                    </div>
                  )}

                  <div style={{ flex: 1, marginBottom: '1.75rem' }}>
                    {plan.features.map((f) => (
                      <div key={f} style={{ display: 'flex', gap: '0.5rem', padding: '0.35rem 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        <Check size={14} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{f}</span>
                      </div>
                    ))}
                    {plan.limitations?.map((l) => (
                      <div key={l} style={{ display: 'flex', gap: '0.5rem', padding: '0.3rem 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        <span style={{ flexShrink: 0 }}>✗</span><span>{l}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    onClick={() => handleOpenSubscribe(plan)}
                    disabled={isLocked}
                    className="btn btn-full"
                    style={{
                      fontWeight: 800,
                      background: user?.role === 'admin' ? 'var(--color-surface)' : isCurrent ? '#10b981' : plan.popular ? plan.color : 'transparent',
                      borderColor: user?.role === 'admin' ? 'var(--color-border)' : isCurrent ? '#10b981' : plan.color,
                      color: user?.role === 'admin' ? 'var(--text-primary)' : isCurrent || plan.popular ? 'white' : plan.color,
                      opacity: isLocked ? 0.7 : 1,
                    }}
                  >
                    {user?.role === 'admin' ? 'Admin Master Access (Manage in Ledger)' : canRenewThis ? 'Renew for 30 days' : isCurrent ? '✓ Active Plan' : isLower ? 'Included in your plan' : isPendingThis ? 'Pay online instead' : plan.cta}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Revenue Streams Overview (Interactive 4-Stream Model) */}
          <div style={{ marginBottom: '4rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <h2 style={{ fontSize: '1.85rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                Unique Revenue Streams & Partner Ecosystem
              </h2>
              <p style={{ color: 'var(--text-secondary)' }}>
                Four live revenue pillars powering GoArts AI — commissions, artist subscriptions, brand advertising, and corporate sponsorships.
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.25rem' }}>
              {[
                {
                  name: '1. Booking Commission (10% – 20%)',
                  icon: DollarSign,
                  color: '#4285F4',
                  stat: `₹${(revenueData?.summary?.bookingCommissionRevenue || 0).toLocaleString('en-IN')}`,
                  desc: 'Automated take-rate per confirmed booking: 10% Elite, 12% Pro, 15% Basic, 20% Free.',
                  cta: null,
                },
                {
                  name: '2. Artist Premium Plans',
                  icon: Star,
                  color: '#10b981',
                  stat: `₹${(revenueData?.summary?.subscriptionMrr || 0).toLocaleString('en-IN')}/mo`,
                  desc: 'Basic (₹999/mo Artist Profile), Pro (₹2,999/mo Featured & Priority), Elite (₹9,999/mo AI Marketing & First Gig Alerts).',
                  cta: null,
                },
                {
                  name: '3. Advertising Revenue',
                  icon: Megaphone,
                  color: '#BC4639',
                  stat: `₹${(revenueData?.summary?.advertisingRevenue || 0).toLocaleString('en-IN')}`,
                  desc: 'Targeted campaigns from Music Brands, Audio Equipment Companies, Event Companies, and Fashion Brands.',
                  cta: 'Launch Brand Ad Campaign',
                  onClick: () => setShowAdModal(true),
                },
                {
                  name: '4. Sponsorship Revenue',
                  icon: Award,
                  color: '#f59e0b',
                  stat: `₹${(revenueData?.summary?.sponsorshipRevenue || 0).toLocaleString('en-IN')}`,
                  desc: 'Corporate-sponsored festivals, college tours, and headline arena concerts with stage & digital rights.',
                  cta: 'Sponsor Festival / Concert',
                  onClick: () => setShowSponsorModal(true),
                },
              ].map((stream) => {
                const RsIcon = stream.icon;
                return (
                  <div key={stream.name} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '18px', padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: `${stream.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <RsIcon size={20} color={stream.color} />
                        </div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 900, color: stream.color }}>{stream.stat}</span>
                      </div>
                      <div style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.4rem', fontSize: '1rem' }}>{stream.name}</div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{stream.desc}</div>
                    </div>
                    {stream.cta && (
                      <button
                        type="button"
                        onClick={stream.onClick}
                        className="btn btn-outline btn-sm"
                        style={{ borderColor: stream.color, color: stream.color, fontWeight: 700, width: '100%' }}
                      >
                        {stream.cta}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Active Admin-Approved Brand Ads & Sponsorships */}
            {((revenueData?.activeAds?.length > 0) || (revenueData?.activeSponsorships?.length > 0)) && (
              <div style={{ marginTop: '2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                {revenueData?.activeAds?.map((ad) => (
                  <div key={ad.id} style={{ background: 'var(--color-card)', border: '1px solid rgba(188,70,57,0.35)', borderRadius: '16px', padding: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#BC4639', textTransform: 'uppercase' }}>{ad.brandCategory} • Sponsored Ad</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{ad.targetCity}</span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>{ad.brandName} — {ad.title}</div>
                    {ad.tagline && <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.35rem 0 0' }}>{ad.tagline}</p>}
                  </div>
                ))}
                {revenueData?.activeSponsorships?.map((sp) => (
                  <div key={sp.id} style={{ background: 'var(--color-card)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: '16px', padding: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase' }}>{sp.tier} • Corporate Sponsor</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{sp.targetCity}</span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>{sp.sponsorName} presents {sp.eventTitle}</div>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.35rem 0 0' }}>{sp.benefits}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Growth Tools Showcase */}
          <div style={{ background: 'linear-gradient(135deg, rgba(66,133,244,0.1), rgba(188,70,57,0.12))', border: '1px solid var(--color-border)', borderRadius: '22px', padding: '2.5rem', textAlign: 'center' }}>
            <h3 style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
              AI Features for Growth (Included in Elite Tier)
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', maxWidth: '580px', margin: '0 auto 2rem auto' }}>
              Elite members unlock our proprietary generative marketing tools to create promotional videos, design instant posters, and automate social media calendars.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
              {[
                { title: 'AI Video Reel Generator', desc: 'Auto promotional videos', link: '/ai-reel', Icon: Video, color: '#BC4639' },
                { title: 'AI Poster Creator', desc: 'Instant event poster concept', link: '/ai-poster', Icon: Image, color: '#4285F4' },
                { title: 'AI Social Media Manager', desc: 'Captions, schedules & tags', link: '/ai-social', Icon: Share2, color: '#10b981' },
                { title: 'AI Event Prediction', desc: 'Demand & date forecasting', link: '/ai-ecosystem', Icon: TrendingUp, color: '#f59e0b' },
              ].map((tool) => {
                const ToolIcon = tool.Icon;
                return (
                <Link
                  key={tool.title}
                  to={tool.link}
                  style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '14px', padding: '1.25rem', textDecoration: 'none', color: 'inherit', transition: 'all 0.2s', display: 'block' }}
                >
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: `${tool.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.75rem' }}>
                    <ToolIcon size={20} color={tool.color} />
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>{tool.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{tool.desc}</div>
                </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ── MEMBERSHIP PAYMENT & APPLICATION MODAL ─────────────────── */}
      {activePlanModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '24px', width: '100%', maxWidth: '520px', padding: '2rem', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button
              onClick={() => !paying && setActivePlanModal(null)}
              style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ background: `${activePlanModal.color}20`, borderRadius: '12px', padding: '0.6rem' }}>
                <Crown size={22} color={activePlanModal.color} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                  Subscribe to {activePlanModal.name} Plan
                </h3>
                <span style={{ fontSize: '0.85rem', color: activePlanModal.color, fontWeight: 700 }}>
                  ₹{activePlanModal.price.toLocaleString('en-IN')}/{activePlanModal.billingCycle}
                </span>
              </div>
            </div>

            <CheckoutNotice config={paymentConfig} />
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0.85rem 0 1rem' }}>
              One payment covers 30 days. It does not renew by itself, and we remind you before it ends.
              {membershipData?.activeMembership && (activePlanModal.id === membershipData.activeMembership.planId
                ? ' Your remaining days are added to the new period.'
                : ` Your new plan starts today and replaces your ${membershipData.activeMembership.planName} plan. Unused days on it are not carried over.`)}
            </p>
            <button
              type="button"
              onClick={handlePayPlan}
              disabled={paying || !canPayOnline(paymentConfig)}
              className="btn btn-primary btn-full"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontWeight: 800 }}
            >
              {paying ? <><Loader2 size={16} className="spin" /> Processing...</> : <><CreditCard size={16} /> Pay ₹{activePlanModal.price.toLocaleString('en-IN')}</>}
            </button>
            <button
              type="button"
              onClick={() => setShowTransfer((v) => !v)}
              style={{ background: 'transparent', border: 'none', color: '#4285F4', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700, margin: '1rem auto 0', display: 'block' }}
            >
              {showTransfer ? 'Hide transfer option' : 'Already paid by UPI or bank transfer?'}
            </button>

            {showTransfer && <form onSubmit={handleSubmitSubscription} style={{ marginTop: '1rem' }}>
              {/* Payment Method Selector */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Select Payment Method</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                  {[
                    { id: 'UPI', label: 'UPI / QR', desc: 'GPay, PhonePe, Paytm' },
                    { id: 'NetBanking', label: 'Net Banking', desc: 'NEFT / RTGS / IMPS' },
                  ].map((m) => (
                    <div
                      key={m.id}
                      onClick={() => setPaymentMethod(m.id)}
                      style={{
                        padding: '0.75rem',
                        borderRadius: '12px',
                        border: `1.5px solid ${paymentMethod === m.id ? '#4285F4' : 'var(--color-border)'}`,
                        background: paymentMethod === m.id ? 'rgba(66,133,244,0.1)' : 'var(--color-surface)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 800, fontSize: '0.85rem', color: paymentMethod === m.id ? '#4285F4' : 'var(--text-primary)' }}>
                        {m.label}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{m.desc}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Instructions Box */}
              <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem', fontSize: '0.8rem', lineHeight: 1.5 }}>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                  Official GoArts Payment Destination:
                </div>
                {paymentMethod === 'UPI' && (
                  <div>
                    <div>• UPI VPA ID: <strong style={{ color: '#4285F4', fontFamily: 'monospace' }}>goarts.official@icici</strong></div>
                    <div>• Scan or transfer ₹{activePlanModal.price.toLocaleString('en-IN')} and enter your UPI Ref / UTR number below.</div>
                  </div>
                )}
                {paymentMethod === 'NetBanking' && (
                  <div>
                    <div>• Account: <strong>GoArts Live Entertainment Private Limited</strong></div>
                    <div>• A/C No: <strong>50200084920194</strong> · IFSC: <strong>HDFC0001824</strong></div>
                  </div>
                )}
              </div>

              {/* Transaction Ref Input */}
              <div style={{ marginBottom: '1rem' }}>
                <label className="form-label">Transaction Reference / UTR Number *</label>
                <input
                  className="form-input"
                  placeholder="e.g. UPI/619283719283 or TXN-948201"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  required
                />
              </div>

              {/* Note / Remarks */}
              <div style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Note for Admin (Optional)</label>
                <input
                  className="form-input"
                  placeholder="e.g. Paid via GPay from Rahul Sharma"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setActivePlanModal(null)}
                  className="btn btn-outline"
                  style={{ flex: 1 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                  style={{ flex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} className="spin" /> Submitting to Admin...
                    </>
                  ) : (
                    <>
                      <Check size={16} /> Submit for Admin Approval
                    </>
                  )}
                </button>
              </div>
            </form>}
          </div>
        </div>
      )}

      {/* ── BRAND ADVERTISING CAMPAIGN MODAL ──────────────────────── */}
      {showAdModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '24px', width: '100%', maxWidth: '540px', padding: '2rem', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button onClick={() => setShowAdModal(false)} style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={20} />
            </button>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 900, margin: '0 0 0.35rem', color: 'var(--text-primary)' }}>Launch Brand Advertising Campaign</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              For Music Brands, Audio Equipment Companies, Event Companies, and Fashion Brands.
            </p>
            <form onSubmit={handleSubmitAdCampaign} style={{ display: 'grid', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Brand / Company Name *</label>
                  <input className="form-input" required placeholder="e.g. Yamaha Pro Audio / Fender India" value={adForm.brandName} onChange={(e) => setAdForm((p) => ({ ...p, brandName: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Brand Sector *</label>
                  <select className="form-select" value={adForm.brandCategory} onChange={(e) => setAdForm((p) => ({ ...p, brandCategory: e.target.value }))}>
                    <option value="Music Brands">Music Brands</option>
                    <option value="Audio Equipment Companies">Audio Equipment Companies</option>
                    <option value="Event Companies">Event Companies</option>
                    <option value="Fashion Brands">Fashion Brands</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="form-label">Campaign Title *</label>
                <input className="form-input" required placeholder="e.g. Pro Stage Wireless Microphone Showcase 2026" value={adForm.title} onChange={(e) => setAdForm((p) => ({ ...p, title: e.target.value }))} />
              </div>
              <div>
                <label className="form-label">Campaign Tagline</label>
                <input className="form-input" placeholder="e.g. Trusted by 500+ headline bands across India" value={adForm.tagline} onChange={(e) => setAdForm((p) => ({ ...p, tagline: e.target.value }))} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Budget (₹ Min 5,000) *</label>
                  <input className="form-input" type="number" min="5000" required value={adForm.amount} onChange={(e) => setAdForm((p) => ({ ...p, amount: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Duration (Days)</label>
                  <input className="form-input" type="number" min="7" max="365" value={adForm.durationDays} onChange={(e) => setAdForm((p) => ({ ...p, durationDays: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Target City</label>
                  <input className="form-input" value={adForm.targetCity} onChange={(e) => setAdForm((p) => ({ ...p, targetCity: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Business Contact Email *</label>
                  <input className="form-input" type="email" required value={adForm.contactEmail} onChange={(e) => setAdForm((p) => ({ ...p, contactEmail: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Payment Ref / UTR</label>
                  <input className="form-input" placeholder="UTR / Invoice Ref" value={adForm.transactionRef} onChange={(e) => setAdForm((p) => ({ ...p, transactionRef: e.target.value }))} />
                </div>
              </div>
              <button type="submit" disabled={submittingAd} className="btn btn-primary btn-full">
                {submittingAd ? 'Submitting...' : 'Submit Ad Campaign for Admin Approval'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── CORPORATE SPONSORSHIP MODAL ───────────────────────────── */}
      {showSponsorModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '24px', width: '100%', maxWidth: '540px', padding: '2rem', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button onClick={() => setShowSponsorModal(false)} style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={20} />
            </button>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 900, margin: '0 0 0.35rem', color: 'var(--text-primary)' }}>Corporate Festival & Concert Sponsorship</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              Sponsor headline concerts, college festivals, and city cultural galas on GoArts AI.
            </p>
            <form onSubmit={handleSubmitSponsorship} style={{ display: 'grid', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Sponsor / Corporate Name *</label>
                  <input className="form-input" required placeholder="e.g. TechNova Corp / RedBull India" value={sponsorForm.sponsorName} onChange={(e) => setSponsorForm((p) => ({ ...p, sponsorName: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Sponsorship Tier</label>
                  <select className="form-select" value={sponsorForm.tier} onChange={(e) => setSponsorForm((p) => ({ ...p, tier: e.target.value }))}>
                    <option value="Title Sponsor">Title Sponsor (₹5L+)</option>
                    <option value="Co-Sponsor">Co-Sponsor (₹2.5L+)</option>
                    <option value="Stage Partner">Stage Partner (₹1L+)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="form-label">Festival / Concert Title *</label>
                <input className="form-input" required placeholder="e.g. Hyderabad SoundWave Music Festival 2026" value={sponsorForm.eventTitle} onChange={(e) => setSponsorForm((p) => ({ ...p, eventTitle: e.target.value }))} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Sponsorship Commitment (₹ Min 25,000) *</label>
                  <input className="form-input" type="number" min="25000" required value={sponsorForm.amount} onChange={(e) => setSponsorForm((p) => ({ ...p, amount: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Event City</label>
                  <input className="form-input" value={sponsorForm.targetCity} onChange={(e) => setSponsorForm((p) => ({ ...p, targetCity: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Corporate Contact Email *</label>
                  <input className="form-input" type="email" required value={sponsorForm.contactEmail} onChange={(e) => setSponsorForm((p) => ({ ...p, contactEmail: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Payment Ref / UTR</label>
                  <input className="form-input" placeholder="UTR / PO Reference" value={sponsorForm.transactionRef} onChange={(e) => setSponsorForm((p) => ({ ...p, transactionRef: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="form-label">Deliverables & Stage Rights</label>
                <input className="form-input" value={sponsorForm.benefits} onChange={(e) => setSponsorForm((p) => ({ ...p, benefits: e.target.value }))} />
              </div>
              <button type="submit" disabled={submittingSponsor} className="btn btn-primary btn-full">
                {submittingSponsor ? 'Submitting...' : 'Submit Sponsorship Proposal for Admin Approval'}
              </button>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
