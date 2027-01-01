// GoArts AI - Artist Premium Plans & Revenue Streams (Full Payment & Admin Governance)
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Navbar, Footer } from '../components/shared';
import { useAuth } from '../context/useAuth';
import { aiAPI, authAPI, paymentsAPI, revenueAPI } from '../lib/api';
import { payOnline } from '../lib/checkout';
import { formatDate } from '../lib/utils';
import { PaymentList } from '../components/PaymentReceipt';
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
import TransferForm from '../components/plans/TransferForm';
import toast from 'react-hot-toast';

const PLAN_ORDER = ['basic', 'pro', 'elite'];
const PLAN_ICONS = { basic: Star, pro: Zap, elite: Crown };

export default function ArtistPremiumPage() {
  const { user, updateUser } = useAuth();
  const paymentConfig = usePaymentConfig();
  const [planPayments, setPlanPayments] = useState([]);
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
  const [transferDetails, setTransferDetails] = useState(null);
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
  });
  const [submittingSponsor, setSubmittingSponsor] = useState(false);

  const loadMembership = () => {
    if (user) {
      aiAPI.myMembership()
        .then(({ data }) => setMembershipData(data))
        .catch(() => {});
    }
  };

  const loadPayments = () => paymentsAPI.myPayments()
    .then(({ data }) => setPlanPayments(data.payments.filter((p) => p.purpose === 'membership')))
    .catch(() => {});
  useEffect(() => {
    if (user) loadPayments();
  }, [user?.id]);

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

  useEffect(() => {
    if (user) paymentsAPI.transferDetails().then(({ data }) => setTransferDetails(data.details)).catch(() => {});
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
    setShowTransfer(!canPayOnline(paymentConfig));
  };

  const handlePayPlan = async () => {
    setPaying(true);
    try {
      const result = await payOnline(
        { purpose: 'membership', planId: activePlanModal.id },
        `${activePlanModal.name} plan, 30 days`
      );
      if (result.isShown) { /* the payment window has said so */ }
      else if (result.status === 'paid') toast.success(`Payment successful. Your ${activePlanModal.name} plan is active.`);
      else if (result.status === 'failed') toast.error(result.message);
      else toast(result.message, { duration: 7000 });
      if (!['failed', 'cancelled'].includes(result.status)) setActivePlanModal(null);
      if (result.status === 'paid') {
        loadMembership();
        loadPayments();
        authAPI.me().then(({ data }) => updateUser(data.user)).catch(() => {});
      }
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Payment failed.');
    } finally {
      setPaying(false);
    }
  };

  const handleSubmitSubscription = async (transfer) => {
    setSubmitting(true);
    try {
      const { data } = await aiAPI.requestMembership({
        planId: activePlanModal.id,
        ...transfer,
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
        <Loader2 size={36} className="spin" style={{ color: 'var(--accent)' }} />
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
        <div style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', padding: '2.5rem 0 2rem', textAlign: 'center' }}>
          <div className="container">
            <h1 style={{ fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '1rem', lineHeight: 1.2 }}>
              {selectedPlanRole === 'customer' ? 'Membership for organisers' : 'Membership for artists'}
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
                      background: selectedPlanRole === opt.id ? 'var(--accent-fill)' : 'transparent',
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
                  <span style={{ background: 'var(--accent-fill)', color: 'white', fontWeight: 700, fontSize: '0.75rem', padding: '0.15rem 0.6rem', borderRadius: '99px', textTransform: 'uppercase' }}>
                    Super Admin Master
                  </span>
                ) : (
                  <span style={{ background: currentPlan === 'elite' ? 'var(--accent-fill)' : currentPlan === 'pro' ? 'var(--accent-fill)' : 'var(--color-surface)', color: currentPlan === 'free' ? 'var(--text-muted)' : 'white', fontWeight: 700, fontSize: '0.75rem', padding: '0.15rem 0.6rem', borderRadius: '99px', textTransform: 'uppercase' }}>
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
            <div style={{ background: 'rgba(var(--accent-rgb), 0.07)', border: '2px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem 2rem', marginBottom: '2.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: 'var(--radius-lg)', background: 'var(--accent-fill)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                  <ShieldCheck size={28} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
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
                style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.65rem 1.25rem' }}
              >
                <Crown size={16} /> Open Memberships Approval Ledger →
              </button>
            </div>
          )}

          {['unavailable', 'simulated'].includes(paymentConfig?.mode) && user?.role !== 'admin' && (
            <div style={{ marginBottom: '2rem' }}><CheckoutNotice config={paymentConfig} canTransfer={Boolean(transferDetails)} /></div>
          )}

          {/* Pending Application Alert Banner */}
          {pendingPlan && user?.role !== 'admin' && (
            <div style={{ background: 'rgba(var(--accent-rgb), 0.07)', border: '2px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem 1.5rem', marginBottom: '2.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <Clock size={24} color="var(--accent)" style={{ flexShrink: 0 }} />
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

          {user?.role !== 'admin' && (
            <ol aria-label="How plans work" style={{ listStyle: 'none', margin: '0 0 2.25rem', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.75rem 1.5rem', fontSize: '0.88rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
              {[
                ['1. Choose a plan', 'Each price covers 30 days.'],
                ['2. Pay once', 'You see the exact amount before you pay. Nothing is charged automatically later.'],
                ['3. Start right away', 'Your plan starts as soon as the payment is confirmed. We remind you before it ends.'],
              ].map(([title, text]) => (
                <li key={title}><strong style={{ color: 'var(--text-primary)' }}>{title}</strong><br />{text}</li>
              ))}
            </ol>
          )}

          {selectedPlanRole === 'artist' && (
            <p style={{ margin: '0 0 1.5rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              GoArts keeps a commission from each booking: 20% on Free, 15% on Basic, 12% on Pro and 10% on Elite. Your plan on the day you send the quote sets it.
            </p>
          )}

          {/* Pricing Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1.75rem', marginBottom: '4rem' }}>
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
                    border: `2px solid ${isCurrent ? 'var(--color-success)' : plan.popular ? 'var(--accent)' : 'var(--color-border)'}`,
                    borderRadius: 'var(--radius-lg)',
                    padding: '2rem',
                    position: 'relative',
                    transition: 'all 0.2s',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: plan.popular ? 'none' : 'none',
                  }}
                >
                  {plan.badge && (
                    <div style={{ position: 'absolute', top: '-12px', left: '50%', transform: 'translateX(-50%)', background: 'var(--accent-fill)', color: 'white', fontSize: '0.75rem', fontWeight: 700, padding: '0.25rem 0.85rem', borderRadius: '99px', whiteSpace: 'nowrap' }}>
                      {plan.badge}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div style={{ background: `color-mix(in srgb, var(--accent) 10%, transparent)`, borderRadius: 'var(--radius-md)', padding: '0.6rem', display: 'flex' }}>
                      <Icon size={22} color="var(--accent)" />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1.15rem', color: 'var(--text-primary)' }}>{plan.name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{plan.tagline}</div>
                    </div>
                  </div>

                  <div style={{ marginBottom: '1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem' }}>
                      <span style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--accent)' }}>{plan.currency}{plan.price.toLocaleString('en-IN')}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>/{plan.billingCycle}</span>
                    </div>
                  </div>

                  {isCurrent && membershipData?.expiresAt && (
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: canRenewThis ? 'var(--accent)' : 'var(--color-success)', marginBottom: '1rem' }}>
                      {membershipData.activeMembership?.source === 'simulated' && 'Demo plan, ends when the demo ends. '}Active until {formatDate(membershipData.expiresAt)} ({membershipData.daysLeft} day{membershipData.daysLeft === 1 ? '' : 's'} left)
                    </div>
                  )}

                  <div style={{ flex: 1, marginBottom: '1.75rem' }}>
                    {plan.features.map((f) => (
                      <div key={f} style={{ display: 'flex', gap: '0.5rem', padding: '0.35rem 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        <Check size={14} color="var(--color-success)" style={{ flexShrink: 0, marginTop: '2px' }} />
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
                      fontWeight: 700,
                      background: user?.role === 'admin' ? 'var(--color-surface)' : isCurrent ? 'var(--success-fill)' : plan.popular ? 'var(--accent-fill)' : 'transparent',
                      borderColor: user?.role === 'admin' ? 'var(--color-border)' : isCurrent ? 'var(--color-success)' : 'var(--accent)',
                      color: user?.role === 'admin' ? 'var(--text-primary)' : isCurrent || plan.popular ? 'white' : 'var(--accent)',
                      opacity: isLocked ? 0.7 : 1,
                    }}
                  >
                    {user?.role === 'admin' ? 'Admin Master Access (Manage in Ledger)' : canRenewThis ? 'Renew for 30 days' : isCurrent ? '✓ Active Plan' : isLower ? 'Included in your plan' : isPendingThis ? 'Pay online instead' : plan.cta}
                  </button>
                </div>
              );
            })}
          </div>

          {planPayments.length > 0 && (
            <section aria-label="Your plan payments" style={{ marginBottom: '3rem' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '0.75rem' }}>Your plan payments</h2>
              <PaymentList payments={planPayments} titleOf={(p) => `${p.planId ? p.planId[0].toUpperCase() + p.planId.slice(1) : ''} plan, 30 days`} />
            </section>
          )}

          {/* Revenue Streams Overview (Interactive 4-Stream Model) */}
          <div style={{ marginBottom: '4rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <h2 style={{ fontSize: '1.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                Unique Revenue Streams & Partner Ecosystem
              </h2>
              <p style={{ color: 'var(--text-secondary)' }}>
                Four live revenue pillars powering GoArts AI — commissions, artist subscriptions, brand advertising, and corporate sponsorships.
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '1.25rem' }}>
              {[
                {
                  name: '1. Booking Commission (10% – 20%)',
                  icon: DollarSign,
                  color: 'var(--accent)',
                  stat: `₹${(revenueData?.summary?.bookingCommissionRevenue || 0).toLocaleString('en-IN')}`,
                  desc: 'Automated take-rate per confirmed booking: 10% Elite, 12% Pro, 15% Basic, 20% Free.',
                  cta: null,
                },
                {
                  name: '2. Artist Premium Plans',
                  icon: Star,
                  color: 'var(--color-success)',
                  stat: `₹${(revenueData?.summary?.subscriptionMrr || 0).toLocaleString('en-IN')}/mo`,
                  desc: 'Basic (₹999/mo Artist Profile), Pro (₹2,999/mo Featured & Priority), Elite (₹9,999/mo AI Marketing & First Gig Alerts).',
                  cta: null,
                },
                {
                  name: '3. Advertising Revenue',
                  icon: Megaphone,
                  color: 'var(--accent)',
                  stat: `₹${(revenueData?.summary?.advertisingRevenue || 0).toLocaleString('en-IN')}`,
                  desc: 'Targeted campaigns from Music Brands, Audio Equipment Companies, Event Companies, and Fashion Brands.',
                  cta: 'Launch Brand Ad Campaign',
                  onClick: () => setShowAdModal(true),
                },
                {
                  name: '4. Sponsorship Revenue',
                  icon: Award,
                  color: 'var(--accent)',
                  stat: `₹${(revenueData?.summary?.sponsorshipRevenue || 0).toLocaleString('en-IN')}`,
                  desc: 'Corporate-sponsored festivals, college tours, and headline arena concerts with stage & digital rights.',
                  cta: 'Sponsor Festival / Concert',
                  onClick: () => setShowSponsorModal(true),
                },
              ].map((stream) => {
                const RsIcon = stream.icon;
                return (
                  <div key={stream.name} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                        <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: `color-mix(in srgb, ${stream.color} 10%, transparent)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <RsIcon size={20} color={stream.color} />
                        </div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: stream.color }}>{stream.stat}</span>
                      </div>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem', fontSize: '1rem' }}>{stream.name}</div>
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
              <div style={{ marginTop: '2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1rem' }}>
                {revenueData?.activeAds?.map((ad) => (
                  <div key={ad.id} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>{ad.brandCategory} • Sponsored Ad</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{ad.targetCity}</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>{ad.brandName} — {ad.title}</div>
                    {ad.tagline && <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.35rem 0 0' }}>{ad.tagline}</p>}
                  </div>
                ))}
                {revenueData?.activeSponsorships?.map((sp) => (
                  <div key={sp.id} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>{sp.tier} • Corporate Sponsor</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{sp.targetCity}</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>{sp.sponsorName} presents {sp.eventTitle}</div>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.35rem 0 0' }}>{sp.benefits}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Growth Tools Showcase */}
          <div style={{ background: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '2.5rem', textAlign: 'center' }}>
            <h3 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
              AI Features for Growth (Included in Elite Tier)
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', maxWidth: '580px', margin: '0 auto 2rem auto' }}>
              Elite members unlock our proprietary generative marketing tools to create promotional videos, design instant posters, and automate social media calendars.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
              {[
                { title: 'AI Video Reel Generator', desc: 'Auto promotional videos', link: '/ai-reel', Icon: Video, color: 'var(--accent)' },
                { title: 'AI Poster Creator', desc: 'Instant event poster concept', link: '/ai-poster', Icon: Image, color: 'var(--accent)' },
                { title: 'AI Social Media Manager', desc: 'Captions, schedules & tags', link: '/ai-social', Icon: Share2, color: 'var(--color-success)' },
                { title: 'AI Event Prediction', desc: 'Demand & date forecasting', link: '/ai-ecosystem', Icon: TrendingUp, color: 'var(--accent)' },
              ].map((tool) => {
                const ToolIcon = tool.Icon;
                return (
                <Link
                  key={tool.title}
                  to={tool.link}
                  style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', textDecoration: 'none', color: 'inherit', transition: 'all 0.2s', display: 'block' }}
                >
                  <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: `color-mix(in srgb, ${tool.color} 10%, transparent)`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.75rem' }}>
                    <ToolIcon size={20} color={tool.color} />
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>{tool.title}</div>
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
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '520px', padding: '2rem', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button
              onClick={() => !paying && setActivePlanModal(null)}
              style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ background: `color-mix(in srgb, var(--accent) 10%, transparent)`, borderRadius: 'var(--radius-md)', padding: '0.6rem' }}>
                <Crown size={22} color="var(--accent)" />
              </div>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  {activePlanModal.name} plan
                </h3>
                <span style={{ fontSize: '0.85rem', color: 'var(--accent)', fontWeight: 700 }}>
                  ₹{activePlanModal.price.toLocaleString('en-IN')} for 30 days
                </span>
              </div>
            </div>

            <CheckoutNotice config={paymentConfig} canTransfer={Boolean(transferDetails)} />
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
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontWeight: 700 }}
            >
              {paying ? <><Loader2 size={16} className="spin" /> Processing...</> : <><CreditCard size={16} /> Pay ₹{activePlanModal.price.toLocaleString('en-IN')}</>}
            </button>
            {transferDetails && <button
              type="button"
              onClick={() => setShowTransfer((v) => !v)}
              style={{ background: 'transparent', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700, margin: '1rem auto 0', display: 'block' }}
            >
              {showTransfer ? 'Hide transfer option' : 'Pay by UPI or bank transfer instead'}
            </button>}

            {showTransfer && transferDetails && (
              <TransferForm details={transferDetails} price={activePlanModal.price} submitting={submitting} onSubmit={handleSubmitSubscription} />
            )}
          </div>
        </div>
      )}

      {/* ── BRAND ADVERTISING CAMPAIGN MODAL ──────────────────────── */}
      {showAdModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '540px', padding: '2rem', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button onClick={() => setShowAdModal(false)} style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={20} />
            </button>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 0.35rem', color: 'var(--text-primary)' }}>Launch Brand Advertising Campaign</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              For Music Brands, Audio Equipment Companies, Event Companies, and Fashion Brands.
            </p>
            <form onSubmit={handleSubmitAdCampaign} style={{ display: 'grid', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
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
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Business Contact Email *</label>
                  <input className="form-input" type="email" required value={adForm.contactEmail} onChange={(e) => setAdForm((p) => ({ ...p, contactEmail: e.target.value }))} />
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, alignSelf: 'end' }}>Nothing to pay now. GoArts reviews your request and contacts you about payment.</p>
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
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '540px', padding: '2rem', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button onClick={() => setShowSponsorModal(false)} style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={20} />
            </button>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 0.35rem', color: 'var(--text-primary)' }}>Corporate Festival & Concert Sponsorship</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              Sponsor headline concerts, college festivals, and city cultural galas on GoArts AI.
            </p>
            <form onSubmit={handleSubmitSponsorship} style={{ display: 'grid', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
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
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Sponsorship Commitment (₹ Min 25,000) *</label>
                  <input className="form-input" type="number" min="25000" required value={sponsorForm.amount} onChange={(e) => setSponsorForm((p) => ({ ...p, amount: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Event City</label>
                  <input className="form-input" value={sponsorForm.targetCity} onChange={(e) => setSponsorForm((p) => ({ ...p, targetCity: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Corporate Contact Email *</label>
                  <input className="form-input" type="email" required value={sponsorForm.contactEmail} onChange={(e) => setSponsorForm((p) => ({ ...p, contactEmail: e.target.value }))} />
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, alignSelf: 'end' }}>Nothing to pay now. GoArts reviews your request and contacts you about payment.</p>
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
