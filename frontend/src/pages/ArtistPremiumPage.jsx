// GoArts AI - Plans for artists and organisers, and requests from brands
import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Navbar, Footer } from '../components/shared';
import { PageHead, HeadTabs, ToolLoading } from '../components/Tool';
import { useAuth } from '../context/useAuth';
import { useAccess } from '../context/accessContextCore';
import AccessNote from '../components/access/AccessNote';
import { aiAPI, authAPI, paymentsAPI, revenueAPI } from '../lib/api';
import { payOnline } from '../lib/checkout';
import { formatDate } from '../lib/utils';
import { PaymentList } from '../components/PaymentReceipt';
import { CheckoutNotice, canPayOnline, usePaymentConfig } from '../components/CheckoutNotice';
import { Check, CreditCard, Loader2, X } from 'lucide-react';
import TransferForm from '../components/plans/TransferForm';
import toast from 'react-hot-toast';

const PLAN_ORDER = ['basic', 'pro', 'elite'];

export default function ArtistPremiumPage() {
  const { user, updateUser } = useAuth();
  const paymentConfig = usePaymentConfig();
  const [planPayments, setPlanPayments] = useState([]);
  const navigate = useNavigate();
  const { allowed, requireAccess } = useAccess();
  const [params, setParams] = useSearchParams();

  const [plans, setPlans] = useState([]);
  const [artistPlans, setArtistPlans] = useState([]);
  const [customerPlans, setCustomerPlans] = useState([]);
  const [selectedPlanRole, setSelectedPlanRole] = useState(user?.role === 'customer' ? 'customer' : 'artist');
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
    benefits: 'Our name on the stage and in event posts',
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
      toast.success(data.message || 'Request sent');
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
      toast.success(data.message || 'Request sent');
      setShowSponsorModal(false);
      loadRevenueStreams();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to submit sponsorship.');
    } finally {
      setSubmittingSponsor(false);
    }
  };

  const handleOpenSubscribe = (plan) => {
    if (!requireAccess('choose a plan', { from: `/premium?plan=${plan.id}` })) return;
    if (user.role === 'admin') {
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

  const currentPlan = membershipData?.currentPlan || user?.subscriptionTier || 'free';
  const pendingPlan = membershipData?.pendingMembership;
  const isAdmin = user?.role === 'admin';
  const forCustomers = selectedPlanRole === 'customer';
  const canSwitch = !user || ['admin', 'manager'].includes(user.role);
  const partners = [
    ...(revenueData?.activeAds || []).map((ad) => ({ id: ad.id, title: `${ad.brandName}: ${ad.title}`, text: [ad.tagline, ad.targetCity].filter(Boolean).join(', ') })),
    ...(revenueData?.activeSponsorships || []).map((sp) => ({ id: sp.id, title: `${sp.sponsorName} presents ${sp.eventTitle}`, text: [sp.tier, sp.targetCity].filter(Boolean).join(', ') })),
  ];

  const planState = (plan) => {
    const isCurrent = !isAdmin && currentPlan === plan.id;
    const activeId = membershipData?.activeMembership?.planId;
    const isLower = Boolean(activeId) && PLAN_ORDER.indexOf(plan.id) < PLAN_ORDER.indexOf(activeId);
    const canRenew = isCurrent && Boolean(membershipData?.canRenew);
    let label = plan.cta;
    if (isAdmin) label = 'Manage members';
    else if (canRenew) label = 'Renew for 30 days';
    else if (isCurrent) label = 'Your plan';
    else if (isLower) label = 'Included in your plan';
    else if (pendingPlan?.planId === plan.id) label = 'Pay online instead';
    return { isCurrent, canRenew, label, isLocked: !isAdmin && ((isCurrent && !canRenew) || isLower) };
  };

  // Someone who chose a plan and had to sign in first lands on the same plan
  const wanted = params.get('plan');
  useEffect(() => {
    if (!wanted || loading || !user) return;
    setParams({}, { replace: true });
    const plan = displayedPlans.find((p) => p.id === wanted);
    if (plan && !planState(plan).isLocked) handleOpenSubscribe(plan);
  }, [wanted, loading, user]);

  return (
    <div>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead
          title={forCustomers ? 'Plans for organisers' : 'Plans for artists'}
          text={forCustomers ? 'Book more often, get answers sooner and plan with better tools.' : 'Get seen first, take more bookings and keep more of what you earn.'}
        >
          {canSwitch && <HeadTabs tabs={[{ id: 'artist', label: 'For artists' }, { id: 'customer', label: 'For organisers' }]} active={selectedPlanRole} onChange={setSelectedPlanRole} label="Plans for" />}
        </PageHead>

        <div className="container" style={{ paddingBlock: 'clamp(1.5rem, 3vw, 3rem) clamp(2.5rem, 4vw, 4rem)' }}>
          {isAdmin && (
            <p className="tool__note" style={{ marginTop: 0 }}>
              <span>You are an admin, so you don't need a plan. Members and payments are in your dashboard.</span>
              <Link to="/admin?tab=memberships" className="btn btn-hot btn-sm">Manage members</Link>
            </p>
          )}
          {['unavailable', 'simulated'].includes(paymentConfig?.mode) && !isAdmin && (
            <CheckoutNotice config={paymentConfig} canTransfer={Boolean(transferDetails)} />
          )}
          {user && !allowed && (
            <div style={{ marginTop: '1rem' }}><AccessNote action={currentPlan === 'free' ? 'choose a plan' : 'use everything in it'} lead={currentPlan === 'free' ? '' : 'Your plan is active.'} /></div>
          )}
          {pendingPlan && !isAdmin && (
            <p className="tool__note">
              <span>We are checking your payment for the {pendingPlan.planName} plan ({pendingPlan.paymentMethod}, {pendingPlan.transactionRef}). It starts once an admin confirms it.</span>
            </p>
          )}

          {loading ? <ToolLoading text="Loading plans" /> : (
            <ul className="plans">
              {displayedPlans.map((plan) => {
                const { isCurrent, canRenew, isLocked, label } = planState(plan);
                return (
                  <li key={plan.id} className={isCurrent ? 'is-current' : undefined}>
                    <h2>{plan.name.split(' ')[0]}</h2>
                    <p>{plan.tagline}</p>
                    <p className="plans__price"><strong>{plan.currency}{plan.price.toLocaleString('en-IN')}</strong> for 30 days</p>
                    <button type="button" onClick={() => handleOpenSubscribe(plan)} disabled={isLocked} className={`btn btn-full ${isLocked || isAdmin ? 'btn-outline' : 'btn-hot'}`}>{label}</button>
                    {isCurrent && membershipData?.expiresAt && (
                      <p className="plans__until">
                        {membershipData.activeMembership?.source === 'simulated' && 'Demo plan, ends when the demo ends. '}
                        Active until {formatDate(membershipData.expiresAt)} ({membershipData.daysLeft} day{membershipData.daysLeft === 1 ? '' : 's'} left).
                        {canRenew && ' Renew now and your remaining days are kept.'}
                      </p>
                    )}
                    <ul className="plans__list">{plan.features.map((f) => <li key={f}><Check size={18} aria-hidden="true" />{f}</li>)}</ul>
                    {plan.limitations?.length > 0 && <p className="plans__not">Not included: {plan.limitations.join(', ').toLowerCase()}.</p>}
                  </li>
                );
              })}
            </ul>
          )}

          <section className="tool__part" aria-labelledby="plans-how">
            <h2 id="plans-how" className="tool-title">How plans work</h2>
            <ul className="rows rows--time">
              <li><strong>Pay once</strong><span>Each payment covers 30 days. Nothing is charged automatically later.</span></li>
              <li><strong>Start at once</strong><span>Your plan starts as soon as the payment is confirmed. We remind you before it ends.</span></li>
              {!forCustomers && <li><strong>Commission</strong><span>GoArts keeps a part of each booking: 20% on Free, 15% on Basic, 12% on Pro and 10% on Elite. Your plan on the day you send the quote sets it.</span></li>}
              <li><strong>Free plan</strong><span>You can use GoArts without a plan. {forCustomers ? 'It includes 3 booking requests and 3 open gigs a month.' : 'It includes 3 booking requests a month.'}</span></li>
            </ul>
          </section>

          {planPayments.length > 0 && (
            <section className="tool__part" aria-labelledby="plans-paid">
              <h2 id="plans-paid" className="tool-title" style={{ marginBottom: '0.75rem' }}>Your plan payments</h2>
              <PaymentList payments={planPayments} titleOf={(p) => `${p.planId ? p.planId[0].toUpperCase() + p.planId.slice(1) : ''} plan, 30 days`} />
            </section>
          )}
        </div>

        <section className="band band--tint" aria-labelledby="plans-brands">
          <div className="container">
            <div className="band__head">
              <div><h2 id="plans-brands">For brands</h2><p>Advertise on GoArts or sponsor a festival. Send a request and we will contact you.</p></div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAdModal(true)}>Advertise</button>
                <button type="button" className="btn btn-outline" onClick={() => setShowSponsorModal(true)}>Sponsor an event</button>
              </div>
            </div>
            {partners.length > 0 && <ul className="rows">{partners.map((item) => <li key={item.id}><span><b>{item.title}</b><small>{item.text}</small></span><small>Sponsored</small></li>)}</ul>}
          </div>
        </section>
      </main>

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
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 0.35rem', color: 'var(--text-primary)' }}>Advertise on GoArts</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              For music, audio, event and fashion brands.
            </p>
            <form onSubmit={handleSubmitAdCampaign} style={{ display: 'grid', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Brand or company *</label>
                  <input className="form-input" required placeholder="Your brand" value={adForm.brandName} onChange={(e) => setAdForm((p) => ({ ...p, brandName: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Kind of brand *</label>
                  <select className="form-select" value={adForm.brandCategory} onChange={(e) => setAdForm((p) => ({ ...p, brandCategory: e.target.value }))}>
                    <option value="Music Brands">Music Brands</option>
                    <option value="Audio Equipment Companies">Audio Equipment Companies</option>
                    <option value="Event Companies">Event Companies</option>
                    <option value="Fashion Brands">Fashion Brands</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="form-label">Title of the ad *</label>
                <input className="form-input" required placeholder="Wireless microphones for every stage" value={adForm.title} onChange={(e) => setAdForm((p) => ({ ...p, title: e.target.value }))} />
              </div>
              <div>
                <label className="form-label">Short line (optional)</label>
                <input className="form-input" placeholder="One sentence about your offer" value={adForm.tagline} onChange={(e) => setAdForm((p) => ({ ...p, tagline: e.target.value }))} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 130px), 1fr))', gap: '0.75rem', alignItems: 'end' }}>
                <div>
                  <label className="form-label">Budget in ₹ (from 5,000) *</label>
                  <input className="form-input" type="number" min="5000" required value={adForm.amount} onChange={(e) => setAdForm((p) => ({ ...p, amount: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Days</label>
                  <input className="form-input" type="number" min="7" max="365" value={adForm.durationDays} onChange={(e) => setAdForm((p) => ({ ...p, durationDays: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">City</label>
                  <input className="form-input" value={adForm.targetCity} onChange={(e) => setAdForm((p) => ({ ...p, targetCity: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Your email *</label>
                  <input className="form-input" type="email" required value={adForm.contactEmail} onChange={(e) => setAdForm((p) => ({ ...p, contactEmail: e.target.value }))} />
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, alignSelf: 'end' }}>Nothing to pay now. GoArts reviews your request and contacts you about payment.</p>
              </div>
              <button type="submit" disabled={submittingAd} className="btn btn-primary btn-full">
                {submittingAd ? 'Sending' : 'Send request'}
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
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 0.35rem', color: 'var(--text-primary)' }}>Sponsor an event</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              Put your brand on a concert, college fest or city festival.
            </p>
            <form onSubmit={handleSubmitSponsorship} style={{ display: 'grid', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Company *</label>
                  <input className="form-input" required placeholder="Your company" value={sponsorForm.sponsorName} onChange={(e) => setSponsorForm((p) => ({ ...p, sponsorName: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Kind of sponsor</label>
                  <select className="form-select" value={sponsorForm.tier} onChange={(e) => setSponsorForm((p) => ({ ...p, tier: e.target.value }))}>
                    <option value="Title Sponsor">Title Sponsor (₹5L+)</option>
                    <option value="Co-Sponsor">Co-Sponsor (₹2.5L+)</option>
                    <option value="Stage Partner">Stage Partner (₹1L+)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="form-label">Event *</label>
                <input className="form-input" required placeholder="Hyderabad music festival" value={sponsorForm.eventTitle} onChange={(e) => setSponsorForm((p) => ({ ...p, eventTitle: e.target.value }))} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Amount in ₹ (from 25,000) *</label>
                  <input className="form-input" type="number" min="25000" required value={sponsorForm.amount} onChange={(e) => setSponsorForm((p) => ({ ...p, amount: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label">Event City</label>
                  <input className="form-input" value={sponsorForm.targetCity} onChange={(e) => setSponsorForm((p) => ({ ...p, targetCity: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Your email *</label>
                  <input className="form-input" type="email" required value={sponsorForm.contactEmail} onChange={(e) => setSponsorForm((p) => ({ ...p, contactEmail: e.target.value }))} />
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, alignSelf: 'end' }}>Nothing to pay now. GoArts reviews your request and contacts you about payment.</p>
              </div>
              <div>
                <label className="form-label">What you would like in return</label>
                <input className="form-input" value={sponsorForm.benefits} onChange={(e) => setSponsorForm((p) => ({ ...p, benefits: e.target.value }))} />
              </div>
              <button type="submit" disabled={submittingSponsor} className="btn btn-primary btn-full">
                {submittingSponsor ? 'Sending' : 'Send request'}
              </button>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
