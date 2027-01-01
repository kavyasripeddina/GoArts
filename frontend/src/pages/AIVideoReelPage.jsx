// GoArts AI - Video Reel Generator (Promotional Videos Automatically)
import { useState, useEffect, useRef } from 'react';
import { PageHead, ToolEmpty, ToolLoading, EliteNote } from '../components/Tool';
import { Link } from 'react-router-dom';
import { Navbar, Footer } from '../components/shared';
import { useAuth } from '../context/useAuth';
import { aiAPI } from '../lib/api';
import { Play, Pause, RotateCcw, Download, Copy } from 'lucide-react';
import toast from 'react-hot-toast';

const VIBES = [
  ['Energetic Arena Concert', 'Big concert'],
  ['Cinematic Slow-Motion', 'Slow and cinematic'],
  ['Luxury Wedding & Sangeet', 'Warm wedding'],
  ['Club Night & Bass Drop', 'Club night'],
];

const DURATIONS = [15, 30, 60];

export default function AIVideoReelPage() {
  const { user } = useAuth();
  const [membershipStatus, setMembershipStatus] = useState(null);
  const [loadingMembership, setLoadingMembership] = useState(true);

  const isCustomerMode = user?.role === 'customer';
  const [form, setForm] = useState({
    artistName: user?.role === 'artist' ? (user.name || '') : 'Headliner Band',
    eventTitle: isCustomerMode ? 'Our big night' : 'Live in concert',
    genre: 'Live Fusion & Bollywood',
    vibe: isCustomerMode ? 'Luxury Wedding & Sangeet' : 'Energetic Arena Concert',
    targetDuration: 30,
    audioTrack: 'Upbeat Electronic & Acoustic Drop',
  });

  const [reelData, setReelData] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRecording, setIsRecording] = useState(false);

  const canvasRef = useRef(null);
  const animationFrameRef = useRef(null);
  const playbackTimerRef = useRef(null);

  useEffect(() => {
    if (user) {
      aiAPI.myMembership()
        .then(({ data }) => setMembershipStatus(data))
        .catch(() => {})
        .finally(() => setLoadingMembership(false));
    } else {
      setLoadingMembership(false);
    }
  }, [user]);

  const isElite = membershipStatus?.isElite || user?.role === 'admin';

  const locked = !isElite && !loadingMembership;

  const handleGenerate = async (e) => {
    e?.preventDefault();
    if (locked) return;
    if (!form.artistName.trim()) {
      toast.error('Enter the artist or band.');
      return;
    }
    setGenerating(true);
    try {
      const { data } = await aiAPI.generateVideoReel({
        ...form,
        roleMode: isCustomerMode ? 'customer' : 'artist',
      });
      setReelData(data.reel);
      setActiveSceneIndex(0);
      setElapsedSeconds(0);
      setIsPlaying(true);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not make the reel. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  // Timeline & Playback Loop
  useEffect(() => {
    if (!isPlaying || !reelData) return;

    const totalSec = form.targetDuration || 30;
    const sceneCount = reelData.storyboard?.length || 4;
    const secPerScene = totalSec / sceneCount;

    playbackTimerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 0.2;
        if (next >= totalSec) {
          // Loop back to start
          setActiveSceneIndex(0);
          return 0;
        }
        const nextScene = Math.min(sceneCount - 1, Math.floor(next / secPerScene));
        setActiveSceneIndex(nextScene);
        return next;
      });
    }, 200);

    return () => clearInterval(playbackTimerRef.current);
  }, [isPlaying, reelData, form.targetDuration]);

  // Real-time Canvas Rendering for 9:16 Vertical Reel Simulation
  useEffect(() => {
    if (!reelData || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frame = 0;
    const render = () => {
      frame++;
      const w = 540;
      const h = 960; // 9:16 vertical standard
      canvas.width = w;
      canvas.height = h;

      const scene = reelData.storyboard[activeSceneIndex] || reelData.storyboard[0];

      // Dynamic color theme based on vibe and active scene
      const themes = [
        ['#4285F4', '#BC4639', '#15132a'],
        ['#FF2D78', '#E94560', '#0a0d18'],
        ['#10B981', '#4285F4', '#06171f'],
        ['#8B5CF6', '#F59E0B', '#1c0e25'],
      ];
      const [colPrimary, colSecondary, colDark] = themes[activeSceneIndex % themes.length];

      // 1. Background Gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#06070c');
      grad.addColorStop(0.4, colDark);
      grad.addColorStop(1, '#050508');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 2. Animated Center Pulsing Spotlight
      const pulse = Math.sin(frame * 0.06) * 35;
      const spotGrad = ctx.createRadialGradient(w / 2, h * 0.42, 40, w / 2, h * 0.42, 280 + pulse);
      spotGrad.addColorStop(0, `${colPrimary}99`);
      spotGrad.addColorStop(0.5, `${colSecondary}40`);
      spotGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, 0, w, h);

      // 3. Stage Light Beams (Anamorphic concert flares)
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      const beamShift = Math.sin(frame * 0.04) * 80;
      ctx.moveTo(w / 2 + beamShift, 0);
      ctx.lineTo(w * 0.1, h * 0.7);
      ctx.lineTo(w * 0.35, h * 0.7);
      ctx.closePath();
      ctx.fillStyle = colPrimary;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w / 2 - beamShift, 0);
      ctx.lineTo(w * 0.9, h * 0.7);
      ctx.lineTo(w * 0.65, h * 0.7);
      ctx.closePath();
      ctx.fillStyle = colSecondary;
      ctx.fill();
      ctx.restore();

      // 4. Stardust bokeh particles
      ctx.save();
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 28; i++) {
        const px = (Math.sin(i * 45 + frame * 0.02) * 0.5 + 0.5) * w;
        const py = (Math.cos(i * 25 + frame * 0.02) * 0.5 + 0.5) * h * 0.8;
        const r = (i % 3) + 1.2;
        ctx.globalAlpha = ((i % 4) + 1) / 10;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 5. Soundwave & Audio Frequency Spectrum Bars (reacting to beat)
      ctx.save();
      const numBars = 32;
      const barWidth = 8;
      const barSpacing = 5;
      const startX = (w - (numBars * (barWidth + barSpacing))) / 2;
      const baseY = h * 0.74;

      for (let i = 0; i < numBars; i++) {
        const bh = Math.abs(Math.sin(i * 0.35 + frame * 0.12)) * 55 + Math.abs(Math.cos(i * 0.6 - frame * 0.08)) * 30 + 8;
        const barGrad = ctx.createLinearGradient(0, baseY - bh, 0, baseY);
        barGrad.addColorStop(0, '#ffffff');
        barGrad.addColorStop(0.4, colPrimary);
        barGrad.addColorStop(1, colSecondary);
        ctx.fillStyle = barGrad;
        ctx.beginPath();
        ctx.roundRect(startX + i * (barWidth + barSpacing), baseY - bh, barWidth, bh, 4);
        ctx.fill();
      }
      ctx.restore();

      // 6. Header Badge: GoArts Verified Live Reel
      ctx.textAlign = 'center';
      ctx.font = '800 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.letterSpacing = '2px';
      ctx.fillText((form.eventTitle || '').toUpperCase(), w / 2, 85, w - 80);

      // 7. Dynamic Main Text Overlay (Cinema Typography)
      const textScale = 1 + Math.sin(frame * 0.05) * 0.02;
      ctx.save();
      ctx.translate(w / 2, h * 0.38);
      ctx.scale(textScale, textScale);
      ctx.textAlign = 'center';

      ctx.font = '900 28px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = colPrimary;
      ctx.shadowBlur = 18;
      ctx.fillText(scene?.overlayText || `${form.artistName} LIVE`, 0, 0, w - 70);
      ctx.shadowBlur = 0;

      ctx.restore();

      // 10. Bottom Footer CTA Bar
      const btmY = h * 0.83;
      ctx.fillStyle = 'rgba(15, 17, 28, 0.9)';
      ctx.beginPath();
      ctx.roundRect(30, btmY, w - 60, 105, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.font = '900 22px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(form.artistName, 50, btmY + 46, w - 100);

      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fillText([form.genre, 'Book on GoArts'].filter(Boolean).join('  |  '), 50, btmY + 74, w - 100);

      animationFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [reelData, activeSceneIndex, form.artistName, form.eventTitle, form.genre]);

  // Real Video Export via HTML5 Canvas captureStream & MediaRecorder
  const handleDownloadVideo = () => {
    if (!isElite && !loadingMembership) {
      toast.error('Downloading a reel needs the Elite plan.');
      return;
    }
    if (!canvasRef.current) return;
    try {
      const canvas = canvasRef.current;
      const stream = canvas.captureStream(30); // 30 FPS stream
      const recordedChunks = [];

      let mimeType = 'video/webm;codecs=vp9';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm';
      }

      const recorder = new MediaRecorder(stream, { mimeType });
      setIsRecording(true);
      toast.loading('Saving your video, this takes 6 seconds', { id: 'reel-rec' });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };

      recorder.onstop = () => {
        setIsRecording(false);
        const blob = new Blob(recordedChunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const cleanName = (form.artistName || 'GoArts-Artist')
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .toLowerCase();
        a.href = url;
        a.download = `GoArts-Reel-${cleanName}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success('Video downloaded', { id: 'reel-rec' });
      };

      recorder.start();
      // Record 6 seconds of animated scenes
      setTimeout(() => {
        recorder.stop();
      }, 6000);

    } catch (e) {
      setIsRecording(false);
      toast.dismiss('reel-rec');
      // Fallback: download current frame as PNG
      handleDownloadFramePNG();
    }
  };

  // Download Current Scene Frame as High-Resolution PNG
  const handleDownloadFramePNG = () => {
    if (!canvasRef.current) return;
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const a = document.createElement('a');
      const cleanName = (form.artistName || 'GoArts-Artist')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .toLowerCase();
      a.href = dataUrl;
      a.download = `GoArts-Reel-Scene${activeSceneIndex + 1}-${cleanName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success('Picture downloaded');
    } catch {
      toast.error('Could not download the picture.');
    }
  };

  const handleCopyScript = () => {
    if (!reelData) return;
    const text = `REEL: ${reelData.title}\n` +
      `Duration: ${reelData.duration} | Ratio: ${reelData.aspectRatio}\n` +
      `Audio Track: ${reelData.audioSpecs?.track} (${reelData.audioSpecs?.bpm} BPM)\n\n` +
      `SHOTS:\n` +
      reelData.storyboard.map(s => `[${s.timestamp}] ${s.name}\nVisual: ${s.visualAction}\nOverlay Text: "${s.overlayText}"\nCamera: ${s.cameraMovement}\nAudio Cue: ${s.audioCue}`).join('\n\n');
    navigator.clipboard.writeText(text);
    toast.success('Shot list copied');
  };

  const goToScene = (i) => {
    setActiveSceneIndex(i);
    setElapsedSeconds(i * ((form.targetDuration || 30) / reelData.storyboard.length));
  };

  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="Reel maker" text={isCustomerMode ? 'Make a short vertical video to announce your event.' : 'Make a short vertical video to show what you do.'} />
        <div className="container">
          {locked && <EliteNote tool="The reel maker" />}
          <div className="tool">
            <form className="tool__form" onSubmit={handleGenerate}>
              <div>
                <label className="form-label" htmlFor="reel-artist">Artist or band</label>
                <input id="reel-artist" className="form-input" value={form.artistName} onChange={(e) => setForm((p) => ({ ...p, artistName: e.target.value }))} />
              </div>
              <div>
                <label className="form-label" htmlFor="reel-title">Title</label>
                <input id="reel-title" className="form-input" list="reel-titles" placeholder="Wedding sangeet, college fest" value={form.eventTitle} onChange={(e) => setForm((p) => ({ ...p, eventTitle: e.target.value }))} />
                <datalist id="reel-titles">{['Wedding Sangeet', 'College Fest Headline', 'Arena Concert', 'Club Night'].map((t) => <option key={t} value={t} />)}</datalist>
              </div>
              <div className="tool__pair">
                <div>
                  <label className="form-label" htmlFor="reel-vibe">Look</label>
                  <select id="reel-vibe" className="form-select" value={form.vibe} onChange={(e) => setForm((p) => ({ ...p, vibe: e.target.value }))}>{VIBES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                </div>
                <div>
                  <label className="form-label" htmlFor="reel-length">Length</label>
                  <select id="reel-length" className="form-select" value={form.targetDuration} onChange={(e) => setForm((p) => ({ ...p, targetDuration: Number(e.target.value) }))}>{DURATIONS.map((d) => <option key={d} value={d}>{d} seconds</option>)}</select>
                </div>
              </div>
              <div>
                <label className="form-label" htmlFor="reel-genre">Kind of music</label>
                <input id="reel-genre" className="form-input" placeholder="Bollywood, rock, EDM" value={form.genre} onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))} />
              </div>
              <div>
                <label className="form-label" htmlFor="reel-audio">Background sound</label>
                <input id="reel-audio" className="form-input" placeholder="Upbeat drums, soft guitar" value={form.audioTrack} onChange={(e) => setForm((p) => ({ ...p, audioTrack: e.target.value }))} />
              </div>
            {locked ? <Link to="/premium" className="btn btn-outline btn-full">See plans to use this</Link> : (
              <button type="submit" className="btn btn-hot btn-full" disabled={generating}>{generating ? 'Making your reel' : 'Make my reel'}</button>
            )}
          </form>

            <div aria-live="polite">
              {generating ? <ToolLoading jump text="Making your reel" /> : !reelData ? (
                <ToolEmpty items={['A moving vertical video for Instagram and WhatsApp', 'A 6-second clip and a picture to download', 'A shot list, if you want to film your own version']} />
              ) : (
                <>
                  <div className="tool__head">
                    <h2>Your reel</h2>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                      <button type="button" className="btn btn-outline" onClick={handleDownloadFramePNG}>Download picture</button>
                      <button type="button" className="btn btn-hot" disabled={isRecording} onClick={handleDownloadVideo}><Download size={18} /> {isRecording ? 'Saving' : 'Download 6-second video'}</button>
                    </div>
                  </div>
                  <div className="reel">
                    <div className="reel__player">
                      <canvas ref={canvasRef} className="tool__canvas" role="img" aria-label={`Reel for ${form.artistName}`} />
                      <div className="reel__bar">
                        <button type="button" aria-label={isPlaying ? 'Pause' : 'Play'} onClick={() => setIsPlaying(!isPlaying)}>{isPlaying ? <Pause size={20} /> : <Play size={20} />}</button>
                        <button type="button" aria-label="Play from the start" onClick={() => { goToScene(0); setIsPlaying(true); }}><RotateCcw size={20} /></button>
                        <span>{Math.floor(elapsedSeconds)} of {form.targetDuration} seconds</span>
                      </div>
                    </div>
                    <div>
                      <div className="tool__head"><h3>Shots</h3><button type="button" className="btn btn-outline btn-sm" onClick={handleCopyScript}><Copy size={16} /> Copy</button></div>
                      <ol className="reel__shots">
                        {reelData.storyboard.map((shot, i) => (
                          <li key={shot.scene || i}>
                            <button type="button" aria-pressed={activeSceneIndex === i} onClick={() => goToScene(i)}>
                              <strong>{i + 1}. {shot.name}</strong><small>{shot.timestamp}</small>
                              <span>Words on screen: {shot.overlayText}</span>
                              <span>Camera: {shot.cameraMovement}</span>
                              <span>Sound: {shot.audioCue}</span>
                            </button>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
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
