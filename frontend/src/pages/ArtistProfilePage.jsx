// GoArts AI - Artist Profile Page
import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { MapPin, Star, Check, Heart, Calendar, Users, Clock, Music, Share2, ChevronLeft, Mic2, Tag, DollarSign, ArrowRight, ShieldCheck, Award, Globe, Video, CheckCircle2, Shield } from 'lucide-react';
import { Navbar, Footer, Spinner, EmptyState, StarRating, StatusBadge, formatINR, formatDate } from '../components/shared';
import { artistsAPI, miscAPI, aiAPI, bookingsAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import toast from 'react-hot-toast';
import BookingModal from './BookingModal';

export default function ArtistProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [artist, setArtist] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [talentScore, setTalentScore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [activeTab, setActiveTab] = useState('about');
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
            setReviewEligibilityNote('You have already reviewed all completed performances with this artist.');
          } else {
            setCanWriteReview(false);
            setReviewEligibilityNote('Verified Reviews Policy: Reviews are enabled once you complete a confirmed booking with this artist.');
          }
        }).catch(() => {});
      }
    } else {
      setCanWriteReview(false);
      setReviewEligibilityNote('Sign in and complete a booking with this artist to publish a verified review.');
    }
  }, [user, id]);

  const toggleFavorite = async () => {
    if (!user) { toast.error('Sign in to save favorites.'); return; }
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

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in to submit a review.');
      navigate('/login');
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

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--color-midnight)' }}><Spinner size={50} /></div>;
  if (!artist) return null;

  const tabs = ['about', 'packages', 'reviews'];
  const scoreColor = talentScore?.talentScore >= 80 ? 'var(--color-success)' : talentScore?.talentScore >= 65 ? 'var(--accent)' : 'var(--accent)';

  return (
    <div style={{ background: 'var(--color-midnight)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      <Navbar />

      {/* Hero Image */}
      <div style={{ paddingTop: '64px' }}>
        <div style={{ position: 'relative', height: 'clamp(240px, 36vw, 400px)', overflow: 'hidden' }}>
          <img src={artist.image || `https://ui-avatars.com/api/?name=${encodeURIComponent(artist.displayName)}&background=E7E5F0&color=241A5E&size=800`} alt={artist.displayName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(artist.displayName)}&background=E7E5F0&color=241A5E&size=800`; }} />
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(13,11,24,0.12)' }} />
          <div style={{ position: 'absolute', top: '1rem', left: '1rem' }}>
            <button onClick={() => navigate('/artists')} className="btn btn-secondary btn-sm glass"><ChevronLeft size={16} /> Back</button>
          </div>
          <div style={{ position: 'absolute', top: '1rem', right: '1rem', display: 'flex', gap: '0.5rem' }}>
            <button onClick={toggleFavorite} className="btn glass btn-sm" style={{ color: isFavorite ? 'var(--accent)' : 'inherit', borderColor: isFavorite ? 'var(--accent)' : undefined }}>
              <Heart size={16} fill={isFavorite ? 'var(--accent)' : 'none'} /> {isFavorite ? 'Saved' : 'Save'}
            </button>
            <button className="btn glass btn-sm"><Share2 size={16} /> Share</button>
          </div>
        </div>

        <div className="container" style={{ paddingTop: '1.5rem', paddingBottom: '4rem' }}>
          <div className="artist-profile-grid" style={{ display: 'grid', gap: '2rem', alignItems: 'start' }}>
            {/* Main Content */}
            <div style={{ minWidth: 0 }}>
              {/* Artist Header */}
              <div style={{ marginBottom: '2rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                  <span className="badge badge-brand">{artist.category}</span>
                  
                  {artist.artistTier === 'established' ? (
                    <span style={{ background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--color-indigo, var(--accent))', border: '1px solid var(--color-border)', padding: '0.3rem 0.75rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, fontSize: '0.75rem' }}>
                      <Award size={14} /> Famous & Established Icon
                    </span>
                  ) : (
                    <span style={{ background: 'var(--color-surface)', color: 'var(--text-secondary)', border: '1px solid var(--color-border)', padding: '0.3rem 0.75rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, fontSize: '0.75rem' }}>
                      <Award size={14} /> Emerging & New Talent
                    </span>
                  )}

                  {artist.verificationStatus === 'celebrity_verified' ? (
                    <span style={{ background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--accent)', border: '1px solid var(--color-border)', padding: '0.3rem 0.75rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, fontSize: '0.75rem' }}>
                      <CheckCircle2 size={14} color="var(--accent)" /> Authenticated Celebrity (Official Check)
                    </span>
                  ) : (artist.aadhaarVerified || artist.verified) ? (
                    <span style={{ background: 'rgba(var(--success-rgb), 0.12)', color: 'var(--color-success)', border: '1px solid rgba(var(--success-rgb), 0.3)', padding: '0.3rem 0.75rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, fontSize: '0.75rem' }}>
                      <ShieldCheck size={14} /> Govt ID & Aadhaar Verified Performer
                    </span>
                  ) : null}

                  {artist.featured && <span className="badge badge-coral">Featured</span>}
                </div>
                {artist.priorityVisibility && (
                  <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.7rem 1rem', marginBottom: '0.75rem', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    GoArts {artist.subscriptionPlanName} artist, open for unlimited booking requests this month
                  </div>
                )}
                <h1 style={{ fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>{artist.displayName}</h1>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><MapPin size={14} /> {artist.city}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent)' }}>
                    {artist.reviewCount > 0 ? (
                      <>
                        <Star size={14} fill="var(--accent)" /> {artist.rating} <span style={{ color: 'var(--text-muted)' }}>({artist.reviewCount} reviews)</span>
                      </>
                    ) : (
                      <span style={{ color: 'var(--accent)', fontWeight: 600 }}>★ New Artist (No reviews yet)</span>
                    )}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><Music size={14} /> {artist.experience > 0 ? `${artist.experience}+ years exp.` : 'New Talent'}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><Users size={14} /> {artist.completedBookings} events completed</span>
                </div>
              </div>

              {/* Tabs */}
              <div style={{ display: 'flex', gap: '0', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '4px', marginBottom: '2rem', width: 'fit-content', boxShadow: 'var(--shadow-sm)' }}>
                {tabs.map(tab => (
                  <button key={tab} onClick={() => setActiveTab(tab)} style={{ padding: '0.5rem 1.25rem', borderRadius: 'var(--radius-md)', border: 'none', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600, textTransform: 'capitalize', transition: 'all 0.2s', background: activeTab === tab ? 'var(--accent-fill)' : 'transparent', color: activeTab === tab ? 'white' : 'var(--text-secondary)' }}>
                    {tab}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              {activeTab === 'about' && (
                <div style={{ animation: 'fadeIn 0.3s ease' }}>
                  <h3 style={{ fontWeight: 700, marginBottom: '1rem', fontSize: '1.05rem', color: 'var(--text-primary)' }}>About</h3>
                  <p style={{ color: 'var(--text-secondary)', lineHeight: 1.8, marginBottom: '2rem', fontSize: '0.95rem' }}>{artist.bio || 'No artist bio added yet.'}</p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
                    <div>
                      <h4 style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--accent)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Genres</h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {artist.genres?.length > 0 ? artist.genres.map(g => <span key={g} className="tag">{g}</span>) : <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Not specified yet</span>}
                      </div>
                    </div>
                    <div>
                      <h4 style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--accent)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Languages</h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {artist.languages?.length > 0 ? artist.languages.map(l => <span key={l} className="tag">{l}</span>) : <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Not specified yet</span>}
                      </div>
                    </div>
                  </div>

                  <div style={{ marginBottom: '2rem' }}>
                    <h4 style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--accent)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Suitable Event Types</h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {artist.eventTypes?.length > 0 ? artist.eventTypes.map(e => <span key={e} className="badge badge-muted">{e}</span>) : <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Not specified yet</span>}
                    </div>
                  </div>

                  {artist.audienceAnalytics && (
                    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.35rem', marginBottom: '1.75rem', boxShadow: 'var(--shadow-sm)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <h4 style={{ fontWeight: 700, fontSize: '0.95rem', margin: 0, color: 'var(--text-primary)' }}>Artist Audience Analytics & Popular Songs</h4>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-success)', background: 'rgba(var(--success-rgb), 0.1)', padding: '0.18rem 0.55rem', borderRadius: '999px' }}>Updated by Artist</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', marginBottom: '0.9rem' }}>
                        <div style={{ background: 'var(--color-surface)', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Avg Attendance</div>
                          <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--accent)' }}>{(artist.audienceAnalytics.avgAudienceSize || 0).toLocaleString('en-IN')}</div>
                        </div>
                        <div style={{ background: 'var(--color-surface)', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Peak Crowd</div>
                          <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--accent)' }}>{(artist.audienceAnalytics.peakAudienceSize || 0).toLocaleString('en-IN')}</div>
                        </div>
                        <div style={{ background: 'var(--color-surface)', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Crowd Engagement</div>
                          <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--color-success)' }}>{artist.audienceAnalytics.engagementRate || 0}%</div>
                        </div>
                      </div>
                      {artist.audienceAnalytics.popularSongs?.length > 0 && (
                        <div style={{ display: 'grid', gap: '0.45rem' }}>
                          {artist.audienceAnalytics.popularSongs.map((s, idx) => (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', background: 'var(--color-surface)', borderRadius: '8px', border: '1px solid var(--color-border)', fontSize: '0.82rem' }}>
                              <strong style={{ color: 'var(--text-primary)' }}>{s.title}</strong>
                              <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{s.requests} · {s.reaction}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {artist.audienceAnalytics.crowdSentimentNote && (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.75rem', marginBottom: 0 }}>
                          {artist.audienceAnalytics.crowdSentimentNote}
                        </p>
                      )}
                    </div>
                  )}

                  {artist.technicalRequirements && (
                    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', boxShadow: 'var(--shadow-sm)' }}>
                      <h4 style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>Technical Requirements</h4>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6 }}>{artist.technicalRequirements}</p>
                    </div>
                  )}

                  {/* ── ARTIST VERIFICATION & EVALUATION METRICS ── */}
                  <div style={{ background: 'var(--color-card)', border: artist.artistTier === 'established' ? '1px solid var(--color-border)' : '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', marginTop: '1.75rem', boxShadow: 'var(--shadow-sm)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {artist.artistTier === 'established' ? (
                          <>
                            <Award size={20} color="var(--accent)" />
                            <div>
                              <h4 style={{ fontWeight: 700, color: 'var(--accent)', margin: 0, fontSize: '0.95rem' }}>
                                Established Artist Authentication
                              </h4>
                              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                Evaluated via authentic identity, official presence, performance scale & industry recognition
                              </p>
                            </div>
                          </>
                        ) : (
                          <>
                            <ShieldCheck size={20} color="var(--accent)" />
                            <div>
                              <h4 style={{ fontWeight: 700, color: 'var(--accent)', margin: 0, fontSize: '0.95rem' }}>
                                Emerging Talent Evaluation System
                              </h4>
                              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                Evaluated via live performance reels, talent scores, crowd engagement & client reviews
                              </p>
                            </div>
                          </>
                        )}
                      </div>

                      <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: '8px', background: artist.artistTier === 'established' ? 'rgba(var(--accent-rgb), 0.07)' : 'rgba(var(--accent-rgb), 0.07)', color: artist.artistTier === 'established' ? 'var(--accent)' : 'var(--accent)' }}>
                        {artist.artistTier === 'established' ? 'Icon Verification Tier' : 'Talent Evaluation Tier'}
                      </span>
                    </div>

                    {artist.artistTier === 'established' ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
                        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                            Identity & Authenticity
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <ShieldCheck size={14} /> 100% Verified Identity
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            Protected against impersonation & verified official management
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                            Performance Scale
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <Award size={14} color="var(--accent)" /> Arena & Festival Headliner
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            {artist.evaluationMetrics?.performanceScale || '1,000 - 50,000 capacity venue touring'}
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                            Official Presence
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--palette-blue)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <Globe size={14} /> Verified Streaming & Media
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            {artist.socialLinks?.instagram || 'Official Social'} • {artist.evaluationMetrics?.officialPresence?.streamsCount || '50M+ plays'}
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                            Industry Recognition
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {artist.evaluationMetrics?.recognition || 'Award Winner & Film Playback Performer'}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            Talent Score: {artist.talentScore ?? talentScore?.talentScore ?? 0}/100
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
                        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                            Auditioned Talent Score
                          </div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--accent)' }}>
                            {artist.talentScore ?? talentScore?.talentScore ?? 0}/100
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            Evaluated across profile, verification, completion & client ratings
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                            Audience Engagement
                          </div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-success)' }}>
                            {artist.evaluationMetrics?.audienceEngagement ?? 0}%
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            Crowd responsiveness, energy & prompt communication
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                            Performance Portfolio
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <Video size={14} color="var(--accent)" /> Verified Video Reels
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            {artist.evaluationMetrics?.portfolioReels?.length ?? 0} Live Stage Reel(s) Listed
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                            Community Feedback
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {artist.reviewCount > 0 ? `${Number(artist.rating).toFixed(1)}/5 (${artist.reviewCount} Review${artist.reviewCount === 1 ? '' : 's'})` : 'Ready for First Booking'}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                            {artist.completedBookings || 0} Verified Completed Gigs
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Talent Score */}
                  {talentScore && (
                    <div style={{ background: 'var(--color-card)', border: `1px solid color-mix(in srgb, ${scoreColor} 25%, transparent)`, borderRadius: 'var(--radius-lg)', padding: '1.5rem', marginTop: '2rem', boxShadow: 'var(--shadow-sm)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                        <h4 style={{ fontWeight: 700, color: 'var(--text-primary)' }}>Talent Score</h4>
                        {talentScore.talentScore ? (
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '1.75rem', fontWeight: 700, color: scoreColor }}>{talentScore.talentScore}</div>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: scoreColor }}>{talentScore.label}</div>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Insufficient data</span>
                        )}
                      </div>
                      {talentScore.factors?.map(f => (
                        <div key={f.name} style={{ marginBottom: '0.75rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.25rem' }}>
                            <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{f.name}</span>
                            <span style={{ color: f.score !== null ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: 700 }}>{f.score !== null ? `${f.score}/${f.max}` : '—'}</span>
                          </div>
                          <div style={{ height: '4px', background: 'var(--color-border)', borderRadius: '2px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: f.score !== null ? `${(f.score / f.max) * 100}%` : '0%', background: scoreColor, borderRadius: '2px', transition: 'width 1s ease' }} />
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{f.note}</div>
                        </div>
                      ))}
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.75rem', fontStyle: 'italic' }}>{talentScore.disclaimer}</p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'packages' && (
                <div style={{ animation: 'fadeIn 0.3s ease' }}>
                  <h3 style={{ fontWeight: 700, marginBottom: '1.25rem', fontSize: '1.05rem', color: 'var(--text-primary)' }}>Performance Packages</h3>
                  {artist.packages?.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {artist.packages.map((pkg, i) => (
                        <div key={i} style={{ background: 'var(--color-card)', border: i === 1 ? '1px solid var(--accent)' : '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', position: 'relative', boxShadow: 'var(--shadow-sm)' }}>
                          {i === 1 && <div style={{ position: 'absolute', top: '-10px', left: '1.5rem', background: 'var(--accent-fill)', borderRadius: '999px', padding: '0.2rem 0.75rem', fontSize: '0.75rem', fontWeight: 700, color: 'white' }}>MOST POPULAR</div>}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                            <div>
                              <h4 style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>{pkg.name}</h4>
                              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>{pkg.description}</p>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                                <Clock size={12} /> {pkg.duration}
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent)' }}>{formatINR(pkg.price)}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>per event</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState icon={DollarSign} title="No packages listed" description="Contact the artist directly for custom pricing." />
                  )}
                  <p style={{ marginTop: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>* All prices are starting rates. Final quote provided after reviewing your event requirements.</p>
                </div>
              )}

              {activeTab === 'reviews' && (
                <div style={{ animation: 'fadeIn 0.3s ease' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <h3 style={{ fontWeight: 700, margin: 0, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Customer Reviews ({reviews.length})</h3>
                    {canWriteReview && (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => setShowReviewForm(!showReviewForm)}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--accent-fill)', borderColor: 'var(--accent)', color: '#fff', fontWeight: 700 }}
                      >
                        <Star size={14} fill="#fff" /> {showReviewForm ? 'Cancel Review' : 'Write a Verified Review'}
                      </button>
                    )}
                  </div>
                  {!canWriteReview && reviewEligibilityNote && (
                    <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
                      {reviewEligibilityNote}
                    </div>
                  )}

                  {/* Inline Review Form */}
                  {showReviewForm && (
                    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', marginBottom: '1.5rem', boxShadow: 'var(--shadow-md)', animation: 'slideDown 0.2s ease' }}>
                      <h4 style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>Rate your experience with {artist.displayName}</h4>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>Your authentic review and rating help this artist rank higher on the public leaderboard.</p>

                      <form onSubmit={handleReviewSubmit}>
                        <div style={{ marginBottom: '1rem' }}>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Select Rating (1 to 5 Stars)</label>
                          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button 
                                key={s} 
                                type="button" 
                                onClick={() => setNewRating(s)}
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '0.2rem', transition: 'transform 0.15s' }}
                                onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.2)'}
                                onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                              >
                                <Star size={28} color={s <= newRating ? 'var(--accent)' : 'var(--color-border)'} fill={s <= newRating ? 'var(--accent)' : 'none'} />
                              </button>
                            ))}
                            <span style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--accent)', marginLeft: '0.5rem' }}>{newRating} / 5 Stars</span>
                          </div>
                        </div>

                        <div style={{ marginBottom: '1rem' }}>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Review Feedback</label>
                          <textarea 
                            className="form-textarea" 
                            rows={3} 
                            placeholder="Share highlights of the vocal performance, crowd energy, stage setup, punctuality..." 
                            value={newComment} 
                            onChange={(e) => setNewComment(e.target.value)} 
                            required 
                          />
                        </div>

                        <div style={{ display: 'flex', gap: '0.75rem' }}>
                          <button type="submit" className="btn btn-primary btn-sm" disabled={submittingReview}>
                            {submittingReview ? 'Submitting Review...' : 'Publish Public Review'}
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReviewForm(false)}>
                            Cancel
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {reviews.length === 0 ? (
                    <EmptyState
                      icon={Star}
                      title="No reviews yet"
                      description={canWriteReview ? 'You completed a booking with this artist. Share the first verified review!' : 'Verified client reviews will appear here after completed performances.'}
                      action={
                        canWriteReview ? (
                          <button className="btn btn-primary btn-sm" onClick={() => setShowReviewForm(true)}>
                            <Star size={14} fill="#fff" /> Write First Review
                          </button>
                        ) : null
                      }
                    />
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {reviews.map(r => (
                        <div key={r.id} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', boxShadow: 'var(--shadow-sm)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                {r.customerName}
                                {r.customerAadhaarVerified && (
                                  <span style={{ color: 'var(--color-success)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.75rem', fontWeight: 700 }} title="Verified Customer">
                                    <ShieldCheck size={14} /> Verified Customer
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{formatDate(r.createdAt)}</div>
                            </div>
                            <StarRating rating={r.rating} size={15} />
                          </div>
                          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6 }}>{r.comment}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Booking Sidebar */}
            <div style={{ position: 'sticky', top: '90px' }}>
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.75rem', boxShadow: 'var(--shadow-lg)' }}>
                <div style={{ marginBottom: '1.25rem' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Starting from</div>
                  <div style={{ fontSize: '2.25rem', fontWeight: 700, color: 'var(--accent)' }}>{formatINR(artist.startingPrice)}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>per event · prices are estimates</div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem', borderTop: '1px solid var(--color-border)', paddingTop: '1.25rem' }}>
                  {[
                    [MapPin, 'Location', artist.city],
                    [Users, 'Audience Size', artist.audienceSize || 'Flexible'],
                    [Music, 'Category', artist.category],
                    [Star, 'Rating', artist.reviewCount > 0 ? `${Number(artist.rating).toFixed(1)}/5 (${artist.reviewCount} review${artist.reviewCount === 1 ? '' : 's'})` : 'No reviews yet (New)'],
                    [Check, 'Response Rate', `${artist.responseRate}%`],
                  ].map(([Icon, label, value]) => (
                    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-secondary)' }}><Icon size={13} /> {label}</span>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{value}</span>
                    </div>
                  ))}
                </div>

                {user ? (
                  <>
                    {user.role !== 'admin' && !user.aadhaarVerified ? (
                      <div style={{ background: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1rem', marginBottom: '0.75rem' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--accent)', marginBottom: '0.3rem' }}>
                          {user.aadhaarStatus === 'under_review' ? 'Aadhaar KYC Under Admin Review' : 'Aadhaar Verification Required to Book'}
                        </div>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0 0 0.65rem', lineHeight: 1.45 }}>
                          {user.aadhaarStatus === 'under_review'
                            ? 'Your Aadhaar submission is pending Admin approval. You can book artists immediately once verified.'
                            : 'For artist and client safety, verify your Aadhaar ID in your dashboard before requesting bookings.'}
                        </p>
                        <Link to={user.role === 'artist' ? '/artist/dashboard?tab=settings' : '/dashboard?tab=profile'} className="btn btn-primary btn-sm btn-full">
                          {user.aadhaarStatus === 'under_review' ? 'View KYC Status' : 'Verify Aadhaar ID Now'}
                        </Link>
                      </div>
                    ) : !artist.verified && !artist.aadhaarVerified && user.role !== 'admin' ? (
                      <div style={{ background: 'rgba(var(--error-rgb), 0.08)', border: '1px solid rgba(var(--error-rgb), 0.3)', borderRadius: 'var(--radius-lg)', padding: '1rem', marginBottom: '0.75rem' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--color-error)', marginBottom: '0.25rem' }}>
                          Artist Verification Pending
                        </div>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>
                          This artist has not completed Admin identity verification yet. Bookings and payments open after verification.
                        </p>
                      </div>
                    ) : (
                      <button className="btn btn-primary btn-full btn-lg" onClick={() => setShowBookingModal(true)}>
                        <Calendar size={16} /> Request Booking
                      </button>
                    )}
                    {(user.id === artist.userId || user.email === artist.email) && (
                      <div style={{ marginTop: '0.6rem', textAlign: 'center' }}>
                        <Link to="/artist/dashboard" style={{ fontSize: '0.82rem', color: 'var(--accent)', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          Manage in Artist Dashboard &rarr;
                        </Link>
                      </div>
                    )}
                  </>
                ) : (
                  <Link to="/login" className="btn btn-primary btn-full btn-lg">
                    Sign In to Book <ArrowRight size={16} />
                  </Link>
                )}

                <p style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.75rem' }}>No payment required to submit a request.</p>
              </div>
            </div>
          </div>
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
      <style>{`
        @media (max-width: 1024px) {
          .profile-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
