// GoArts AI - Open Gig Board (customers post events, artists pitch, admins moderate)
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, PlusCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Navbar, Spinner, EmptyState } from '../components/shared';
import { authAPI, artistsAPI, eventsAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import GigCard from '../components/gigs/GigCard';
import { GigModal, IdNeededModal } from '../components/gigs/GigModal';
import PostGigModal from '../components/gigs/PostGigModal';
import PitchModal from '../components/gigs/PitchModal';
import PitchesModal from '../components/gigs/PitchesModal';
import { GIG_CATEGORIES } from '../components/gigs/gigUtils';
import '../components/gigs/gigs-chat.css';

const isVerifiedArtist = (artist) => Boolean(artist?.verified || artist?.aadhaarVerified);

export default function EventsBoardPage() {
  const { user, loading: authLoading, updateUser } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const isAdmin = ['admin', 'super_admin'].includes(user?.role);
  const isArtist = user?.role === 'artist';
  const canPost = Boolean(user) && !isArtist;
  const extraTab = isArtist ? 'my_pitches' : canPost ? 'my_events' : null;
  const tab = extraTab && params.get('tab') === extraTab ? extraTab : 'browse';

  const [board, setBoard] = useState([]);
  const [mine, setMine] = useState([]);
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState(null); // { type: 'post' | 'pitch' | 'delete' | 'id', gig?, isUnderReview? }
  const [pitchesFor, setPitchesFor] = useState(null); // gig id
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async (silent = false) => {
    if (authLoading) return;
    const run = ++latest.current;
    if (!silent) setLoading(true);
    try {
      const query = { ...(category !== 'All' ? { category } : {}), ...(isAdmin ? { includeAll: 'true' } : {}) };
      const [all, own] = await Promise.all([
        eventsAPI.list(query),
        extraTab === 'my_events' ? eventsAPI.myEvents() : extraTab === 'my_pitches' ? eventsAPI.myPitches() : { data: { events: [] } },
      ]);
      if (run !== latest.current) return; // a newer filter or refresh has already answered
      setBoard(all.data.events || []);
      setMine(own.data.events || []);
      setFailed(false);
    } catch {
      if (run === latest.current && !silent) setFailed(true);
    } finally {
      if (run === latest.current) setLoading(false);
    }
  }, [authLoading, category, isAdmin, extraTab]);

  useEffect(() => {
    load();
    const timer = setInterval(() => { if (!document.hidden) load(true); }, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const signIn = (from) => navigate('/login', { state: { from } });

  // Links from notifications and other pages: ?post=true, ?pitches=<gig>, ?gig=<gig>
  const wantsPost = params.get('post') === 'true';
  const wantsPitches = params.get('pitches');
  const focused = params.get('gig');
  useEffect(() => {
    if (authLoading || (!wantsPost && !wantsPitches)) return;
    if (!user) { signIn(`/events?${params}`); return; }
    if (wantsPost && canPost) openPost();
    if (wantsPitches) setPitchesFor(wantsPitches);
    setParams((p) => { p.delete('post'); p.delete('pitches'); return p; }, { replace: true });
  }, [authLoading, wantsPost, wantsPitches, user?.id]);

  useEffect(() => {
    if (!focused || loading) return;
    const card = document.getElementById(`gig-${focused}`);
    if (card) card.scrollIntoView({ block: 'center' });
    else toast('That gig is no longer open.', { id: 'gig-gone' });
  }, [focused, loading]);

  async function openPost() {
    if (isAdmin || user.aadhaarVerified) return setDialog({ type: 'post' });
    // The approval may have arrived since this page was opened.
    let fresh = user;
    try {
      fresh = (await authAPI.me()).data.user;
      updateUser(fresh);
    } catch { /* fall back to what we know */ }
    setDialog(fresh.aadhaarVerified ? { type: 'post' } : { type: 'id', isUnderReview: fresh.aadhaarStatus === 'under_review' });
  }

  const openPitch = async (gig) => {
    try {
      const { artist } = (await artistsAPI.getMyProfile()).data;
      if (!isVerifiedArtist(artist)) {
        setDialog({ type: 'id', isUnderReview: [user.aadhaarStatus, artist?.verificationStatus].includes('under_review') });
        return;
      }
    } catch { /* the server checks again when the pitch is sent */ }
    setDialog({ type: 'pitch', gig });
  };

  const act = async (request, success) => {
    if (busy) return;
    setBusy(true);
    try {
      await request();
      toast.success(success);
      setDialog(null);
    } catch (err) {
      toast.error(err.response?.data?.error || 'That did not work. Please try again.');
    } finally {
      setBusy(false);
      load(true);
    }
  };

  const openTab = (next) => setParams(next === 'browse' ? {} : { tab: next });
  const gigs = tab === 'browse' ? board : mine;
  const reviewed = pitchesFor && [...mine, ...board].find((g) => g.id === pitchesFor);

  const postButton = canPost && (
    <button type="button" className="btn btn-primary" onClick={openPost}><PlusCircle size={18} /> Post a gig</button>
  );
  const empty = {
    browse: { title: category === 'All' ? 'No open gigs right now' : `No open ${category} gigs right now`, description: isArtist ? 'You will be notified when a customer posts a gig in your category.' : 'Post your event and let artists come to you.', action: postButton },
    my_events: { title: 'You have not posted a gig yet', description: 'Describe your event once, and artists send you their quotes.', action: postButton },
    my_pitches: { title: 'You have not pitched for a gig yet', description: 'Find an open gig and send your quote.', action: <button type="button" className="btn btn-primary" onClick={() => openTab('browse')}>Browse open gigs</button> },
  }[tab];

  return (
    <div style={{ background: 'var(--color-midnight)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      <Navbar />
      <main style={{ paddingTop: '88px', paddingBottom: '4rem' }}>
        <div className="container">
          <div className="gig-head">
            <div>
              <h1>Open gigs</h1>
              <p>{isArtist ? 'Customers post their events here. Send a quote for the ones that suit you.' : 'Post your event once. Artists send you their quotes, and you pick the one you like.'}</p>
            </div>
            {postButton}
            {!user && !authLoading && (
              <button type="button" className="btn btn-primary" onClick={() => signIn('/events?post=true')}><PlusCircle size={18} /> Post a gig</button>
            )}
          </div>

          {extraTab && (
            <div className="gig-scroll gig-tabs" role="tablist">
              <button type="button" role="tab" className="gig-tab" aria-selected={tab === 'browse'} onClick={() => openTab('browse')}>{isAdmin ? 'All gigs' : 'Open gigs'}</button>
              <button type="button" role="tab" className="gig-tab" aria-selected={tab === extraTab} onClick={() => openTab(extraTab)}>
                {isArtist ? 'My pitches' : 'My gigs'}{mine.length > 0 && ` (${mine.length})`}
              </button>
            </div>
          )}

          {tab === 'browse' && (
            <div className="gig-scroll gig-chips">
              {['All', ...GIG_CATEGORIES].map((c) => (
                <button key={c} type="button" className="gig-chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
              ))}
            </div>
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem 0' }}><Spinner size={44} center /></div>
          ) : failed ? (
            <EmptyState icon={Calendar} title="The gigs could not be loaded" description="Please check your connection and try again." action={<button type="button" className="btn btn-primary" onClick={() => load()}>Try again</button>} />
          ) : gigs.length === 0 ? (
            <EmptyState icon={Calendar} {...empty} />
          ) : (
            <div className="gig-grid">
              {gigs.map((gig) => (
                <GigCard
                  key={gig.id}
                  gig={gig}
                  user={user}
                  isFocused={gig.id === focused}
                  onPitches={(g) => setPitchesFor(g.id)}
                  onPitch={openPitch}
                  onWithdraw={(g) => act(() => eventsAPI.withdrawProposal(g.id), 'Your pitch was withdrawn.')}
                  onStatus={(g, status) => act(() => eventsAPI.updateStatus(g.id, status), status === 'open' ? 'The gig is open for pitches.' : 'The gig is paused.')}
                  onDelete={(g) => setDialog({ type: 'delete', gig: g })}
                  onSignIn={(g) => signIn(`/events?gig=${g.id}`)}
                  onBooking={(g) => navigate(`/artist/dashboard?tab=bookings${g.bookingId ? `&chat=${g.bookingId}` : ''}`)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {dialog?.type === 'post' && (
        <PostGigModal
          defaultCity={user?.city}
          onClose={() => setDialog(null)}
          onSuccess={() => {
            setDialog(null);
            openTab('my_events');
            load(true);
            toast.success('Your gig is live. You will be notified when artists pitch.');
          }}
        />
      )}
      {dialog?.type === 'pitch' && (
        <PitchModal
          event={dialog.gig}
          onClose={() => setDialog(null)}
          onSuccess={() => { setDialog(null); load(true); toast.success('Your pitch was sent.'); }}
        />
      )}
      {dialog?.type === 'id' && (
        <IdNeededModal
          title="ID check needed"
          action={isArtist ? 'pitch for gigs' : 'post gigs'}
          isUnderReview={dialog.isUnderReview}
          link={isArtist ? '/artist/dashboard?tab=settings' : '/dashboard?tab=profile'}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteGigModal
          gig={dialog.gig}
          askReason={isAdmin && dialog.gig.customerId !== user.id}
          busy={busy}
          onClose={() => setDialog(null)}
          onDelete={(reason) => act(() => eventsAPI.delete(dialog.gig.id, reason), 'The gig was deleted.')}
        />
      )}
      {reviewed && (
        <PitchesModal
          event={reviewed}
          isAdmin={isAdmin}
          onClose={() => setPitchesFor(null)}
          onChanged={() => load(true)}
          onAccepted={() => {
            setPitchesFor(null);
            load(true);
            navigate(isAdmin ? '/admin?tab=bookings' : '/dashboard?tab=bookings');
          }}
        />
      )}
    </div>
  );
}

function DeleteGigModal({ gig, askReason, busy, onClose, onDelete }) {
  const [reason, setReason] = useState('');
  return (
    <GigModal
      title="Delete this gig?"
      onClose={onClose}
      maxWidth="440px"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>Keep gig</button>
          <button type="button" className="btn btn-secondary gig-danger" onClick={() => onDelete(reason.trim())} disabled={busy}>{busy ? 'Deleting...' : 'Delete gig'}</button>
        </>
      }
    >
      <div className="gig-form">
        <p style={{ fontSize: '0.9rem', lineHeight: 1.55, color: 'var(--text-secondary)' }}>
          "{gig.title}" and its pitches are removed for good, and waiting artists are told.
          {gig.status === 'booked' && ' The booking made from it is not affected.'}
        </p>
        {askReason && (
          <div className="form-group">
            <label className="form-label" htmlFor="gig-reason">Reason (the customer sees this)</label>
            <input id="gig-reason" className="form-input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
      </div>
    </GigModal>
  );
}
