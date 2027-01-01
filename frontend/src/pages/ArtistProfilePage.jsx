// GoArts AI - Artist Profile Page
import PostsSection from '../components/posts/PostsSection';
import { useState, useEffect } from 'react';
import ArtistPhoto from '../components/ArtistPhoto';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { MapPin, Star, Heart, Share2, ChevronLeft, ChevronDown, ArrowRight, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Navbar, Footer, StarRating, formatINR, formatDate } from '../components/shared';
import { artistsAPI, miscAPI, aiAPI, bookingsAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import { useAccess } from '../context/accessContextCore';
import { idStatusOf } from '../lib/access';
import toast from 'react-hot-toast';
import BookingModal from './BookingModal';

// Same header and columns as the finished page, so nothing jumps when the artist loads
const ProfileLoading = () => (
  <div className="pro" aria-busy="true">
    <Navbar />
    <header className="pro-head">
      <div className="container">
        <div className="pro-head__actions" />
        <div className="pro-head__who">
          <div className="pro-head__photo" />
          <div className="pro-head__copy"><p role="status">Loading this artist...</p></div>
        </div>
      </div>
    </header>
    <div className="container pro-body">
      <div className="pro-book pro-book--loading" />
      <div className="pro-main pro-main--loading" />
    </div>
  </div>
);

export default function ArtistProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, loading: signingIn } = useAuth();
  const { allowed, requireAccess } = useAccess();
  const [params, setParams] = useSearchParams();
  const [artist, setArtist] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [talentScore, setTalentScore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [canWriteReview, setCanWriteReview] = useState(false);
  const [reviewEligibilityNote, setReviewEligibilityNote] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const [artistRes, reviewsRes, scoreRes] = await Promise.allSettled([
          artistsAPI.getById(id),
          artistsAPI.getReviews(id),
          aiAPI.talentScore(id),
        ]);
        if (artistRes.status === 'fulfilled') setArtist(artistRes.value.data.artist);
        else { toast.error('Artist not found.'); navigate('/artists'); return; }
        if (reviewsRes.status === 'fulfilled') setReviews(reviewsRes.value.data.reviews || []);
        if (scoreRes.status === 'fulfilled') setTalentScore(scoreRes.value.data);
      } catch {
        navigate('/artists');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  useEffect(() => {
    if (user) {
      miscAPI.getFavorites().then(({ data }) => {
        setIsFavorite(data.favorites?.some(f => f.artistId === id));
      }).catch(() => {});

      if (user.role === 'admin') {
        setCanWriteReview(true);
        setReviewEligibilityNote('');
      } else {
        bookingsAPI.myBookings({ limit: 100 }).then(({ data }) => {
          const completed = (data.bookings || []).filter(b => b.artistId === id && b.status === 'completed');
          const unreviewed = completed.find(b => !b.hasReview);
          if (unreviewed) {
            setCanWriteReview(true);
            setReviewEligibilityNote('');
          } else if (completed.length > 0) {
            setCanWriteReview(false);
            setReviewEligibilityNote('You have reviewed every show you had with this artist.');
          } else {
            setCanWriteReview(false);
            setReviewEligibilityNote('You can write a review after a show with this artist.');
          }
        }).catch(() => {});
      }
    } else {
      setCanWriteReview(false);
      setReviewEligibilityNote('You can write a review after a show with this artist.');
    }
  }, [user, id]);

  const toggleFavorite = async () => {
    if (!(isFavorite && user) && !requireAccess('save artists')) return;
    try {
      if (isFavorite) {
        await miscAPI.removeFavorite(id);
        setIsFavorite(false);
        toast.success('Removed from favorites.');
      } else {
        await miscAPI.addFavorite(id);
        setIsFavorite(true);
        toast.success('Added to favorites!');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update favorites.');
    }
  };

  // Asking to book and being asked to sign in first ends here again, with the booking form open
  const wantsToBook = params.get('book') === '1';
  useEffect(() => {
    if (!wantsToBook || !artist || signingIn) return;
    setParams((p) => { p.delete('book'); return p; }, { replace: true });
    const open = user?.role === 'admin' || artist.verified || artist.aadhaarVerified;
    if (open && requireAccess('book artists', { from: `/artists/${id}?book=1` })) setShowBookingModal(true);
  }, [wantsToBook, artist, signingIn]);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in to submit a review.');
      navigate('/login', { state: { from: `/artists/${id}` } });
      return;
    }
    if (!newRating) {
      toast.error('Please select a star rating.');
      return;
    }
    const trimmedComment = newComment.trim();
    if (!trimmedComment) {
      toast.error('Please enter your review feedback.');
      return;
    }
    setSubmittingReview(true);
    try {
      const { data } = await artistsAPI.addReview(id, {
        rating: newRating,
        comment: trimmedComment,
      });
      setNewComment('');
      setShowReviewForm(false);
      if (user?.role !== 'admin') {
        setCanWriteReview(false);
        setReviewEligibilityNote('Thank you! Your verified review has been recorded.');
      }
      // Refresh artist, reviews, and live talent score so all stats stay synchronized
      const [artistRes, reviewsRes, scoreRes] = await Promise.allSettled([
        artistsAPI.getById(id),
        artistsAPI.getReviews(id),
        aiAPI.talentScore(id),
      ]);
      if (artistRes.status === 'fulfilled') setArtist(artistRes.value.data.artist);
      if (reviewsRes.status === 'fulfilled') setReviews(reviewsRes.value.data.reviews || []);
      else if (data.review) setReviews(prev => [data.review, ...prev]);
      if (scoreRes.status === 'fulfilled') setTalentScore(scoreRes.value.data);
      toast.success('Your review has been published! Thank you.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) return <ProfileLoading />;
  if (!artist) return null;

  const metrics = artist.evaluationMetrics || {};
  const crowd = artist.audienceAnalytics;
  const songs = crowd?.popularSongs || [];
  const packages = artist.packages || [];
  const verified = artist.verified || artist.aadhaarVerified;
  const [name, ...rest] = artist.displayName.split(' - ');
  const tagline = rest.join(' - ');
  const scored = talentScore?.factors?.filter((f) => f.score !== null).length;
  const count = (n) => Number(n).toLocaleString('en-IN');
  const list = (items) => (items?.length ? items.join(', ') : null);
  // Only what this artist has filled in or earned, so a new profile shows no empty rows
  const facts = [
    ['Style', list(artist.genres)],
    ['Languages', list(artist.languages)],
    ['Good for', list(artist.eventTypes)],
    ['Audience size', artist.audienceSize && `${String(artist.audienceSize).split('-').map((n) => (/^\d+$/.test(n.trim()) ? count(n) : n)).join(' to ')} people`],
    ['Experience', artist.experience > 0 && `${artist.experience} year${artist.experience === 1 ? '' : 's'} on stage`],
    ['Needs at the venue', artist.technicalRequirements],
    ['Usual venues', metrics.performanceScale],
    ['Recognition', metrics.recognition],
    ['Streams', metrics.officialPresence?.streamsCount],
    ['Instagram', artist.socialLinks?.instagram],
    ['Shows on GoArts', artist.completedBookings],
    ['Replies to requests', artist.totalBookings > 0 && artist.responseRate > 0 && `${artist.responseRate}%`],
    ['Usual crowd', crowd?.avgAudienceSize > 0 && `${count(crowd.avgAudienceSize)} people`],
    ['Biggest crowd', crowd?.peakAudienceSize > 0 && `${count(crowd.peakAudienceSize)} people`],
    ['Audience response', (crowd?.engagementRate || metrics.audienceEngagement) && `${crowd?.engagementRate || metrics.audienceEngagement}%`],
  ].filter(([, value]) => value);

  const shareProfile = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: artist.displayName, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied.');
      }
    } catch (err) {
      if (err.name !== 'AbortError') toast.error('Could not share this page.');
    }
  };

  return (
    <div className="pro">
      <Navbar />

      <header className="pro-head">
        <div className="container">
          <div className="pro-head__actions">
            <button type="button" onClick={() => navigate('/artists')}><ChevronLeft size={18} /> All artists</button>
            <span>
              <button type="button" onClick={toggleFavorite} aria-pressed={isFavorite}><Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} /> {isFavorite ? 'Saved' : 'Save'}</button>
              <button type="button" onClick={shareProfile}><Share2 size={18} /> Share</button>
            </span>
          </div>
          <div className="pro-head__who">
            <div className="pro-head__photo">
              <ArtistPhoto src={artist.image} name={artist.displayName} alt={artist.displayName} />
            </div>
            <div className="pro-head__copy">
              <h1 className={name.length > 40 ? 'is-long' : undefined}>{name}</h1>
              {tagline && <p className="pro-head__tagline">{tagline}</p>}
              <ul className="pro-head__line">
                <li>{artist.category}</li>
                {artist.city && <li><MapPin size={18} /> {artist.city}</li>}
                <li>
                  {artist.reviewCount > 0
                    ? <><Star size={18} fill="currentColor" /> {Number(artist.rating).toFixed(1)} ({artist.reviewCount} review{artist.reviewCount === 1 ? '' : 's'})</>
                    : 'New on GoArts'}
                </li>
              </ul>
              <ul className="pro-head__line pro-head__line--soft">
                {artist.verificationStatus === 'celebrity_verified'
                  ? <li><CheckCircle2 size={18} /> Verified celebrity</li>
                  : verified && <li><ShieldCheck size={18} /> ID verified</li>}
                <li>{artist.artistTier === 'established' ? 'Famous and established' : 'Emerging talent'}</li>
                {artist.priorityVisibility && <li>GoArts {artist.subscriptionPlanName} artist</li>}
              </ul>
            </div>
          </div>
        </div>
      </header>

      <div className="container pro-body">
        <aside className="pro-book" aria-label="Book this artist">
          <p>Starting price</p>
          <strong className="pro-book__price">{artist.startingPrice > 0 ? formatINR(artist.startingPrice) : 'Ask for a price'}</strong>
          <p>for one show. You get the final price before you pay.</p>

          {!user ? (
            <button type="button" className="btn btn-hot btn-full btn-lg" onClick={() => requireAccess('book artists', { from: `/artists/${id}?book=1` })}>Sign in to book</button>
          ) : !allowed ? (
            <div className="pro-book__note">
              <strong>{{ under_review: 'Your ID is being reviewed', needs_info: 'Your ID needs changes', rejected: 'Your ID was not approved' }[idStatusOf(user)] || 'Verify your ID to book'}</strong>
              <p>
                {idStatusOf(user) === 'under_review'
                  ? 'You can book artists as soon as an admin approves it.'
                  : 'Send a photo of your ID. You can book once an admin approves it.'}
              </p>
              {idStatusOf(user) !== 'under_review' && <button type="button" className="btn btn-primary btn-full" onClick={() => requireAccess('book artists', { from: `/artists/${id}?book=1` })}>Verify my ID</button>}
            </div>
          ) : !verified && user.role !== 'admin' ? (
            <div className="pro-book__note">
              <strong>Not open for booking yet</strong>
              <p>GoArts is still checking this artist’s ID. Save the profile and come back soon.</p>
            </div>
          ) : (
            <button type="button" className="btn btn-hot btn-full btn-lg" onClick={() => setShowBookingModal(true)}>Request booking</button>
          )}
          {(!user || (allowed && (verified || user.role === 'admin'))) && <p className="pro-book__free">Sending a request is free.</p>}
          {user && (user.id === artist.userId || user.email === artist.email) && (
            <Link to="/artist/dashboard" className="band__link">Edit in your dashboard <ArrowRight size={18} /></Link>
          )}
        </aside>

        <div className="pro-main">
          <section aria-labelledby="pro-about">
            <h2 id="pro-about">About</h2>
            <p className="pro-bio">{artist.bio || `${name} has not written an introduction yet.`}</p>
            {facts.length > 0 && <dl className="pro-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
            {crowd?.crowdSentimentNote && <p className="pro-bio">{crowd.crowdSentimentNote}</p>}
          </section>

          <PostsSection id="pro-posts" title="Posters and reels" artist={artist.id} showBy={false} limit={4} />

          {packages.length > 0 && (
            <section aria-labelledby="pro-packages">
              <h2 id="pro-packages">Packages</h2>
              <ul className="pro-list">
                {packages.map((pkg, i) => (
                  <li key={`${pkg.name}-${i}`}>
                    <div>
                      <h3>{pkg.name}</h3>
                      <p>{[pkg.duration, pkg.description].filter(Boolean).join('. ')}</p>
                    </div>
                    <strong>{formatINR(pkg.price)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {songs.length > 0 && (
            <section aria-labelledby="pro-songs">
              <h2 id="pro-songs">Popular songs</h2>
              <ul className="pro-list">
                {songs.map((s, i) => (
                  <li key={`${s.title}-${i}`}>
                    <h3>{s.title}</h3>
                    <p>{[s.requests, s.reaction].filter(Boolean).join(' · ')}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="pro-reviews">
            <div className="pro-main__head">
              <h2 id="pro-reviews">Reviews{reviews.length > 0 && <span> {reviews.length}</span>}</h2>
              {canWriteReview && !showReviewForm && <button type="button" className="btn btn-secondary" onClick={() => setShowReviewForm(true)}>Write a review</button>}
            </div>

            {showReviewForm && (
              <form className="pro-review-form" onSubmit={handleReviewSubmit}>
                <div role="group" aria-label="Your rating" className="pro-stars">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button key={s} type="button" aria-label={`${s} star${s === 1 ? '' : 's'}`} aria-pressed={s === newRating} onClick={() => setNewRating(s)}>
                      <Star size={28} fill={s <= newRating ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
                <label className="form-label" htmlFor="pro-review">How was the show?</label>
                <textarea id="pro-review" className="form-textarea" rows={3} value={newComment} onChange={(e) => setNewComment(e.target.value)} required />
                <div className="pro-review-form__actions">
                  <button type="submit" className="btn btn-primary" disabled={submittingReview}>{submittingReview ? 'Publishing...' : 'Publish review'}</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowReviewForm(false)}>Cancel</button>
                </div>
              </form>
            )}

            {reviews.length === 0 && <p className="pro-bio">No reviews yet. Customers can write one after their show.</p>}
            {reviews.length > 0 && (
              <ul className="pro-reviews">
                {reviews.map((r) => (
                  <li key={r.id}>
                    <div>
                      <h3>{r.customerName}</h3>
                      <StarRating rating={r.rating} size={16} />
                    </div>
                    <small>{formatDate(r.createdAt)}{r.customerAadhaarVerified && ' · Verified customer'}</small>
                    <p>{r.comment}</p>
                  </li>
                ))}
              </ul>
            )}
            {reviews.length > 0 && !canWriteReview && reviewEligibilityNote && <p className="pro-main__small">{reviewEligibilityNote}</p>}
          </section>

          {talentScore?.talentScore > 0 && (
            <details className="pro-score">
              <summary>
                <span>Talent score <strong>{talentScore.talentScore}</strong> out of 100{scored < talentScore.factors?.length && `, from ${scored} of ${talentScore.factors.length} checks so far`}</span>
                <span className="pro-score__more">How it is worked out <ChevronDown size={18} /></span>
              </summary>
              <dl className="pro-facts">
                {talentScore.factors?.map((f) => (
                  <div key={f.name}><dt>{f.name}</dt><dd>{f.score !== null ? `${f.score} of ${f.max}` : 'Not counted yet'}<small>{f.note}</small></dd></div>
                ))}
              </dl>
              <p className="pro-main__small">{talentScore.disclaimer}</p>
            </details>
          )}
        </div>
      </div>

      {/* Booking Modal */}
      {showBookingModal && (
        <BookingModal
          artist={artist}
          onClose={() => setShowBookingModal(false)}
          onSuccess={() => {
            setShowBookingModal(false);
            const targetDashboard = user?.role === 'artist' ? '/artist/dashboard?tab=bookings' : user?.role === 'admin' ? '/admin' : '/dashboard?tab=bookings';
            navigate(targetDashboard);
          }}
        />
      )}

      <Footer />
    </div>
  );
}
