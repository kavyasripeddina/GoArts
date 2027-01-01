// GoArts AI Poster Creator
import { useState, useEffect, useRef } from 'react';
import { PageHead, PickOrType, ToolEmpty, ToolLoading, EliteNote } from '../components/Tool';
import { Link } from 'react-router-dom';
import { Navbar, Footer } from '../components/shared';
import { aiAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import { Download, Copy } from 'lucide-react';
import toast from 'react-hot-toast';

const EVENT_TYPES = ['Wedding', 'Concert', 'Corporate Event', 'College Festival', 'Birthday Party', 'Cultural Event', 'Brand Launch'];
const GENRES = ['Bollywood', 'Classical', 'Rock', 'Electronic/EDM', 'Folk', 'Jazz', 'Pop', 'Fusion'];
const inAMonth = () => new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
const longDate = (date) => (/^\d{4}-\d\d-\d\d$/.test(date || '') ? new Date(`${date}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : date || '');
const THEMES = ['Modern Minimal', 'Vintage Retro', 'Bold Neon', 'Elegant Gold', 'Festive Vibrant', 'Corporate Clean', 'Dark Drama'];

export default function AIPosterCreatorPage() {
  const { user } = useAuth();
  const isCustomerMode = user?.role === 'customer';
  const [form, setForm] = useState({
    eventName: isCustomerMode ? 'Annual Sangeet & Cultural Night' : 'Artist Live Concert',
    artistName: user?.role === 'artist' ? (user.name || 'Featured Artist') : 'Featured Lineup',
    venue: 'Taj Palace, Hyderabad',
    date: inAMonth(),
    eventType: 'Concert',
    theme: 'Bold Neon',
    genre: 'Classical',
  });
  const [concept, setConcept] = useState(null);
  const [loading, setLoading] = useState(false);
  const [membershipStatus, setMembershipStatus] = useState(null);
  const [loadingMembership, setLoadingMembership] = useState(true);

  const canvasRef = useRef(null);

  useEffect(() => {
    const fetchMembership = async () => {
      try {
        const { data } = await aiAPI.myMembership();
        setMembershipStatus(data);
      } catch (e) {
        console.error('Membership fetch error:', e);
      } finally {
        setLoadingMembership(false);
      }
    };
    if (user) fetchMembership();
    else setLoadingMembership(false);
  }, [user]);

  const hasAccess = Boolean(membershipStatus?.isElite || user?.role === 'admin');

  const locked = !hasAccess && !loadingMembership;

  const handleGenerate = async (e) => {
    e?.preventDefault();
    if (locked) return;
    if (!form.eventName.trim()) {
      toast.error('Event name is required.');
      return;
    }
    setLoading(true);
    try {
      const { data } = await aiAPI.generatePoster({
        ...form,
        eventType: form.eventType.trim() || 'Concert',
        roleMode: isCustomerMode ? 'customer' : 'artist',
      });
      setConcept(data.concept);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not make the poster. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Render high-resolution visual poster on HTML5 canvas whenever concept changes
  useEffect(() => {
    if (!concept || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 800;
    const h = 1100;
    canvas.width = w;
    canvas.height = h;

    const colors = concept.colorPalette && concept.colorPalette.length >= 3
      ? concept.colorPalette
      : ['#FF2D78', '#1A1A2E', '#E94560'];

    // 1. Base gradient background
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, colors[1] || '#10101a');
    bgGrad.addColorStop(0.5, '#0b0c14');
    bgGrad.addColorStop(1, '#180d19');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Radiant atmospheric spotlight glows
    const glow1 = ctx.createRadialGradient(w * 0.5, h * 0.35, 50, w * 0.5, h * 0.35, 420);
    glow1.addColorStop(0, `${colors[0]}80`);
    glow1.addColorStop(0.5, `${colors[2] || colors[0]}33`);
    glow1.addColorStop(1, 'transparent');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, w, h);

    const glow2 = ctx.createRadialGradient(w * 0.2, h * 0.8, 20, w * 0.2, h * 0.8, 300);
    glow2.addColorStop(0, `${colors[2]}55`);
    glow2.addColorStop(1, 'transparent');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, w, h);

    // 3. Stage light beams
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, 0);
    ctx.lineTo(w * 0.45, h * 0.65);
    ctx.lineTo(w * 0.2, h * 0.65);
    ctx.closePath();
    ctx.fillStyle = colors[0];
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.9, 0);
    ctx.lineTo(w * 0.8, h * 0.65);
    ctx.lineTo(w * 0.55, h * 0.65);
    ctx.closePath();
    ctx.fillStyle = colors[2];
    ctx.fill();
    ctx.restore();

    // 4. Stardust / Confetti particles
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 65; i++) {
      const px = (Math.sin(i * 99) * 0.5 + 0.5) * w;
      const py = (Math.cos(i * 33) * 0.5 + 0.5) * h * 0.85;
      const r = (i % 3) + 1;
      ctx.globalAlpha = (i % 5 + 2) / 10;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Geometric framing border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    ctx.strokeStyle = colors[0];
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    // 6. Header: Presenter & Brand Tag
    ctx.textAlign = 'center';
    ctx.font = '800 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.letterSpacing = '3px';
    ctx.fillText((form.eventType || 'Live event').toUpperCase(), w / 2, 75, w - 120);

    // Live In Concert Ribbon
    ctx.fillStyle = colors[0];
    ctx.fillRect(w / 2 - 130, 95, 260, 26);
    ctx.font = '900 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('LIVE', w / 2, 112);

    // 7. Event Title (Bold stylized concert typography)
    const titleText = (concept.eventName || 'LIVE CONCERT').toUpperCase();
    ctx.font = '900 44px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = colors[0];
    ctx.shadowBlur = 24;
    ctx.fillText(titleText, w / 2, 220, w - 120);
    ctx.shadowBlur = 0; // reset shadow

    // 8. Featuring Artist Section
    if (concept.artistName) {
      ctx.font = '700 16px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = colors[2] || '#f59e0b';
      ctx.letterSpacing = '4px';
      ctx.fillText('FEATURING', w / 2, 275);

      ctx.font = '900 34px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(concept.artistName, w / 2, 320, w - 120);
    }

    // 9. Central Tagline Banner
    if (concept.tagline) {
      ctx.font = 'italic 600 17px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.fillText(`"${concept.tagline}"`, w / 2, 375, w - 120);
    }

    // 10. Center Stage Visual Motif (Soundwave Graphic)
    ctx.save();
    ctx.strokeStyle = colors[0];
    ctx.lineWidth = 3;
    ctx.beginPath();
    const waveY = 460;
    const waveCount = 38;
    for (let i = 0; i < waveCount; i++) {
      const bx = w * 0.15 + (i * (w * 0.7 / waveCount));
      const bh = Math.sin(i * 0.45) * 45 + Math.cos(i * 0.8) * 35;
      ctx.moveTo(bx, waveY - Math.abs(bh));
      ctx.lineTo(bx, waveY + Math.abs(bh));
    }
    ctx.stroke();
    ctx.restore();

    // 11. Genre Pill
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 100, 530, 200, 32, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.stroke();

    ctx.font = '800 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.letterSpacing = '1.5px';
    ctx.fillText((form.genre || concept.mood || 'MUSIC').toUpperCase(), w / 2, 551);

    // 12. Bottom Info Cards: Date, Time & Venue
    const cardY = 620;
    const cardH = 150;
    const cardW = w * 0.82;
    const cardX = (w - cardW) / 2;

    ctx.fillStyle = 'rgba(20, 22, 34, 0.85)';
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.stroke();

    // Date Column (Left)
    ctx.textAlign = 'left';
    ctx.font = '800 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = colors[0];
    ctx.fillText('DATE', cardX + 35, cardY + 45);

    ctx.font = '900 24px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(longDate(concept.date) || 'To be announced', cardX + 35, cardY + 82, cardW * 0.4);

    // Divider
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.beginPath();
    ctx.moveTo(cardX + cardW * 0.48, cardY + 25);
    ctx.lineTo(cardX + cardW * 0.48, cardY + cardH - 25);
    ctx.stroke();

    // Venue Column (Right)
    ctx.font = '800 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = colors[2] || '#f59e0b';
    ctx.fillText('VENUE', cardX + cardW * 0.53, cardY + 45);

    ctx.font = '900 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(concept.venue || 'To be announced', cardX + cardW * 0.53, cardY + 82, cardW * 0.42);

    // 15. Footer Watermark Seal
    ctx.textAlign = 'center';
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillText('Made with GoArts', w / 2, h - 55);

  }, [concept, form.genre]);

  const handleDownloadPNG = () => {
    if (!canvasRef.current) return;
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const a = document.createElement('a');
      const cleanName = (concept?.eventName || 'GoArts-Event')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .toLowerCase();
      a.href = dataUrl;
      a.download = `GoArts-Poster-${cleanName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success('Poster downloaded');
    } catch {
      toast.error('Could not download the poster.');
    }
  };

  const handleCopySpecs = () => {
    if (!concept) return;
    const text = `POSTER DESIGN: ${concept.eventName}\n\n` +
      `Artist: ${concept.artistName}\n` +
      `Date: ${concept.date} | Venue: ${concept.venue}\n` +
      `Tagline: "${concept.tagline}"\n` +
      `Mood: ${concept.mood} | Font Style: ${concept.fontStyle}\n` +
      `Color Palette: ${concept.colorPalette?.join(', ')}\n\n` +
      `Layout Description:\n${concept.layoutDescription}\n\n` +
      `Visual Elements:\n${concept.visualElements?.map(v => `• ${v}`).join('\n')}\n\n` +
      `Print Specs: ${concept.printSpecs?.width} × ${concept.printSpecs?.height} at ${concept.printSpecs?.resolution} (${concept.printSpecs?.format})`;
    navigator.clipboard.writeText(text);
    toast.success('Design details copied');
  };

  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="Poster maker" text={isCustomerMode ? 'Make a poster to invite people to your event.' : 'Make a poster for your next show.'} />
        <div className="container">
          {locked && <EliteNote tool="The poster maker" />}
          <div className="tool">
            <form className="tool__form" onSubmit={handleGenerate}>
              {[
                ['eventName', 'Event name', 'Annual sangeet night'],
                ['artistName', 'Artist', 'Name of the artist or band'],
                ['venue', 'Venue', 'Hall or ground, and city'],
              ].map(([key, label, placeholder]) => (
                <div key={key}>
                  <label className="form-label" htmlFor={`poster-${key}`}>{label}</label>
                  <input id={`poster-${key}`} className="form-input" placeholder={placeholder} value={form[key]} onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))} />
                </div>
              ))}
              <div>
                <label className="form-label" htmlFor="poster-date">Date</label>
                <input id="poster-date" className="form-input" type="date" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} />
              </div>
              <PickOrType label="Event" options={EVENT_TYPES} value={form.eventType} onChange={(eventType) => setForm((p) => ({ ...p, eventType }))} placeholder="Sangeet, club night" />
              <div className="tool__pair">
                <div>
                  <label className="form-label" htmlFor="poster-theme">Look</label>
                  <select id="poster-theme" className="form-input" value={form.theme} onChange={(e) => setForm((p) => ({ ...p, theme: e.target.value }))}>{THEMES.map((t) => <option key={t} value={t}>{t}</option>)}</select>
                </div>
                <div>
                  <label className="form-label" htmlFor="poster-genre">Music</label>
                  <select id="poster-genre" className="form-input" value={form.genre} onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))}>{GENRES.map((g) => <option key={g} value={g}>{g}</option>)}</select>
                </div>
              </div>
            {locked ? <Link to="/premium" className="btn btn-outline btn-full">See plans to use this</Link> : (
              <button type="submit" className="btn btn-hot btn-full" disabled={loading}>{loading ? 'Making your poster' : 'Make my poster'}</button>
            )}
          </form>

            <div aria-live="polite">
              {loading ? <ToolLoading jump text="Making your poster" /> : !concept ? (
                <ToolEmpty items={['A poster with your event, artist, date and venue', 'A picture file you can share on WhatsApp or print', 'Colours and layout notes, if a designer will finish it']} />
              ) : (
                <>
                  <div className="tool__head">
                    <h2>Your poster</h2>
                    <button type="button" className="btn btn-hot" onClick={handleDownloadPNG}><Download size={18} /> Download</button>
                  </div>
                  <canvas ref={canvasRef} className="tool__canvas" role="img" aria-label={`Poster for ${concept.eventName}`} />
                  <details className="tool__more">
                    <summary>Design details</summary>
                    <ul className="rows rows--time">
                      {concept.tagline && <li><strong>Line</strong><span>{concept.tagline}</span></li>}
                      {concept.mood && <li><strong>Mood</strong><span>{concept.mood}</span></li>}
                      {concept.fontStyle && <li><strong>Lettering</strong><span>{concept.fontStyle}</span></li>}
                      {concept.colorPalette?.length > 0 && (
                        <li><strong>Colours</strong><span className="tool__swatches">{concept.colorPalette.map((color) => (
                          <button key={color} type="button" onClick={() => { navigator.clipboard.writeText(color); toast.success(`${color} copied`); }}><i style={{ background: color }} />{color}</button>
                        ))}</span></li>
                      )}
                      {concept.layoutDescription && <li><strong>Layout</strong><span>{concept.layoutDescription}</span></li>}
                      {concept.visualElements?.length > 0 && <li><strong>Pictures</strong><span>{concept.visualElements.join(', ')}</span></li>}
                      {concept.printSpecs && <li><strong>Print size</strong><span>{concept.printSpecs.width} by {concept.printSpecs.height}, {concept.printSpecs.resolution}, {concept.printSpecs.format}</span></li>}
                    </ul>
                    <button type="button" className="btn btn-outline btn-sm" onClick={handleCopySpecs}><Copy size={16} /> Copy the details</button>
                  </details>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
