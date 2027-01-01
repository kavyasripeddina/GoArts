// GoArts AI - Reel maker: AI writes the scenes, people add their own photos, clips and music, and save a real video
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Download, Music, Pause, Play, Plus, RotateCcw, Trash2, Type } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHead } from '../components/Tool';
import Publish from '../components/posts/Publish';
import Designs, { PhotoBox, aboutDesigns, choicesForAI, occasionName } from '../components/studio/Designs';
import Look from '../components/studio/Look';
import { Navbar, Footer } from '../components/shared';
import {
  AIPicture, Brief, Check, Choice, FilePick, PhotoPlace, RemoveButton, SelectField, Slider, StartAgain, StudioGate, TextField, emptyBrief, errorText,
} from '../components/studio/Fields';
import { useDrag } from '../components/studio/useDrag';
import { useStudio } from '../components/studio/useStudio';
import { aiAPI } from '../lib/api';
import { clearDraft, loadDraft, saveDraft } from '../lib/studio/drafts';
import { loadFonts } from '../lib/studio/fonts';
import { download, fileName, readImage, readMedia, readSound, release } from '../lib/studio/media';
import { CHANGES, ENTRANCES, MOVES, REEL_SIZES, canSaveVideo, clipTime, drawReel, lengthOf, saveReel, sceneAt, startOf } from '../lib/studio/reel';
import { isSeeThrough, toDataUrl, withoutWords } from '../lib/studio/own';
import { firstReel, newId, scene } from '../lib/studio/starters';
import { lookFrom, offer, rememberTemplate } from '../lib/studio/templates';
import { TUNES, makeSoundtrack } from '../lib/studio/tunes';
import '../components/studio/studio.css';

const MAX_SECONDS = 90;
const MAX_SCENES = 20;
const PANELS = [['design', 'Design'], ['brief', 'Write'], ['scenes', 'Scenes'], ['music', 'Music'], ['look', 'Look']];
const HEAD = {
  customer: 'Make a video invitation from your own photos and clips, with music.',
  artist: 'Make a video that shows what you do, from your own photos and clips, with music.',
  admin: 'Make videos for GoArts: invite artists, bring in customers or share news.',
};
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function ReelMaker({ studio }) {
  const key = `reel:${studio.user.id}`;
  const [brief, setBrief] = useState(() => ({ ...emptyBrief(studio), targetDuration: '20', sceneCount: '5' }));
  const [saved, setReel] = useState(() => firstReel(studio));
  const [files, setFiles] = useState(() => new Map()); // key -> photo or clip
  const [logo, setLogo] = useState(null);
  const [ownImage, setOwnImage] = useState(null); // the person's own template
  const [ownMusic, setOwnMusic] = useState(null); // { blob, buffer }
  const [panel, setPanel] = useState('design');
  const [openScene, setOpenScene] = useState(null);
  const [writing, setWriting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [saving, setSaving] = useState(null); // 0..1
  const [small, setSmall] = useState(false);
  const [ready, setReady] = useState(false);
  const [fontsReady, setFontsReady] = useState(0);
  const canvasRef = useRef(null);
  const boxes = useRef([]);
  const now = useRef(1.2);
  const resting = useRef(true); // not started: shows a frame with words on it, and plays from the beginning
  const player = useRef(null); // { ctx, source, startedAt, from }
  const stopSaving = useRef(null);
  const live = useRef({});
  const isOwn = saved.layout === 'own' && Boolean(ownImage);
  const covered = JSON.stringify(isOwn && saved.slots.map((s) => s.found || null));
  // A reel has two lines, so all old words on the template are covered
  const ownDesign = useMemo(() => (isOwn ? { el: withoutWords(ownImage.el, saved.slots.map((s) => ({ ...s, clean: Boolean(s.found) }))), seeThrough: isSeeThrough(ownImage.el) } : null), [isOwn, ownImage, covered]);
  // What is drawn: the saved settings with the template's picture
  const reel = useMemo(() => ({ ...saved, own: ownDesign && { ...ownDesign, slots: saved.slots, photoBox: saved.photoBox } }), [saved, ownDesign]);
  const size = REEL_SIZES.find((s) => s.id === reel.size);
  const total = lengthOf(reel);
  live.current = { reel, files, logo, size, total };

  const change = (patch) => setReel((r) => ({ ...r, ...patch }));
  const changeScene = (id, patch) => setReel((r) => ({ ...r, scenes: r.scenes.map((s) => (s.id === id ? { ...s, ...(typeof patch === 'function' ? patch(s) : patch) } : s)) }));

  // ── Keep the work on this device ──
  useEffect(() => {
    let current = true;
    loadDraft(key).then(async (draft) => {
      if (!current) return;
      if (draft?.reel) {
        const opened = new Map();
        await Promise.all(Object.entries(draft.files || {}).map(async ([k, blob]) => { const f = await readMedia(blob).catch(() => null); if (f) opened.set(k, f); }));
        const o = draft.own && await readImage(draft.own).catch(() => null);
        const l = draft.logo && await readImage(draft.logo).catch(() => null);
        const buffer = draft.ownMusic && await readSound(draft.ownMusic);
        if (!current) return;
        setFiles(opened);
        setLogo(l || null);
        setOwnImage(o || null);
        setOwnMusic(buffer ? { blob: draft.ownMusic, buffer } : null);
        setReel({ ...draft.reel, ...(draft.reel.layout === 'own' && !o ? lookFrom(offer(studio.role, '', studio.user.id)[0]) : {}), ...(typeof draft.reel.place === 'string' ? { place: { top: 0, middle: 0.5, bottom: 1 }[draft.reel.place] } : {}), music: draft.reel.music === 'own' && !buffer ? 'none' : draft.reel.music });
        setBrief((b) => ({ ...b, ...draft.brief }));
        setNotice(draft.notice || '');
        setPanel('scenes');
      }
      setReady(true);
    });
    return () => { current = false; };
  }, [key]);
  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(() => {
      const used = new Set(reel.scenes.map((s) => s.media));
      saveDraft(key, { reel: saved, brief, own: isOwn ? ownImage.blob : null, logo: logo?.blob, ownMusic: ownMusic?.blob, files: Object.fromEntries([...files].filter(([k]) => used.has(k)).map(([k, f]) => [k, f.blob])) });
    }, 1000);
    return () => clearTimeout(timer);
  }, [ready, key, saved, brief, files, logo, ownMusic, ownImage, isOwn]);

  const letters = reel.scenes.map((s) => s.words + s.small).join('');
  const fonts = [reel.font, reel.bodyFont, ...(isOwn ? reel.slots.map((s) => s.font) : [])].filter(Boolean).join();
  useEffect(() => {
    let current = true;
    loadFonts(fonts.split(','), letters + letters.toUpperCase()).then(() => { if (current) setFontsReady((n) => n + 1); });
    return () => { current = false; };
  }, [fonts, letters]);

  // ── Draw and play ──
  const paint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { reel: r, files: f, logo: l, size: s } = live.current;
    const W = Math.round(s.w / 2);
    const H = Math.round(s.h / 2);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    boxes.current = drawReel(canvas.getContext('2d'), W, H, r, now.current, f, l);
  };
  /** Keeps the clip on screen in step with the reel, and the others still. */
  const syncClips = (isPlaying) => {
    const { reel: r, files: f } = live.current;
    const { index, local } = sceneAt(r, now.current);
    f.forEach((file, k) => {
      if (file.kind !== 'video') return;
      const s = r.scenes[index];
      if (s.media !== k) { if (!file.el.paused) file.el.pause(); return; }
      const wanted = clipTime(s, file, local);
      if (Math.abs(file.el.currentTime - wanted) > (isPlaying ? 0.35 : 0.03)) file.el.currentTime = wanted;
      if (isPlaying && file.el.paused) file.el.play().catch(() => {});
      if (!isPlaying && !file.el.paused) file.el.pause();
    });
  };
  const moveTo = (t) => { resting.current = false; now.current = Math.min(Math.max(0, t), Math.max(0, live.current.total - 0.01)); setTime(now.current); syncClips(false); paint(); };

  const rest = () => { moveTo(1.2); resting.current = true; setTime(0); };

  const soundtrack = async () => {
    const clips = [];
    for (const [i, s] of reel.scenes.entries()) {
      const file = files.get(s.media);
      if (s.clipSound && file?.kind === 'video') {
        file.sound ??= (await readSound(file.blob)) || false;
        if (file.sound) clips.push({ buffer: file.sound, at: startOf(reel, i), from: Number(s.clipStart) || 0, seconds: Number(s.seconds) });
      }
    }
    const music = reel.music === 'own' ? ownMusic && { buffer: ownMusic.buffer, from: Number(reel.musicFrom) || 0 } : reel.music !== 'none' && { tune: reel.music };
    return makeSoundtrack({ seconds: total, music: music || null, volume: reel.volume / 100, clips });
  };

  const stop = () => {
    const p = player.current;
    player.current = null;
    try { p?.source?.stop(); } catch { /* it had already ended */ }
    p?.ctx.close();
    setPlaying(false);
    syncClips(false);
  };
  const play = async () => {
    const ctx = new AudioContext(); // must be made during the tap, or phones stay silent
    const mine = { ctx };
    player.current = mine;
    setPlaying(true);
    const buffer = await soundtrack().catch(() => null);
    if (player.current !== mine) return;
    if (resting.current || now.current >= live.current.total - 0.1) now.current = 0;
    resting.current = false;
    await Promise.race([ctx.resume(), new Promise((r) => { setTimeout(r, 300); })]);
    if (player.current !== mine) return;
    if (buffer) {
      mine.source = ctx.createBufferSource();
      mine.source.buffer = buffer;
      mine.source.connect(ctx.destination);
      mine.source.start(0, now.current);
    }
    const from = now.current;
    const began = performance.now();
    let shown = 0;
    const tick = (at) => {
      if (player.current !== mine) return;
      now.current = from + (performance.now() - began) / 1000;
      if (now.current >= live.current.total) { stop(); rest(); return; }
      syncClips(true);
      paint();
      if (at - shown > 200) { shown = at; setTime(now.current); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  useEffect(() => () => { player.current?.ctx.close(); player.current = null; stopSaving.current?.abort(); }, []);
  // Any change stops the player, because the soundtrack was made for the old version
  useEffect(() => {
    if (player.current) stop();
    if (now.current > total) rest();
    else { syncClips(false); paint(); }
  }, [reel, files, logo, fontsReady, ownMusic]);
  // A clip shows its new frame a moment after it was asked for
  useEffect(() => {
    const redraw = () => { if (!player.current) paint(); };
    files.forEach((f) => f.kind === 'video' && f.el.addEventListener('seeked', redraw));
    return () => files.forEach((f) => f.kind === 'video' && f.el.removeEventListener('seeked', redraw));
  }, [files]);

  // ── Change scenes ──
  const show = (id) => {
    setOpenScene(id);
    const index = live.current.reel.scenes.findIndex((s) => s.id === id);
    if (index >= 0) { if (player.current) stop(); moveTo(startOf(live.current.reel, index) + Math.min(1.4, live.current.reel.scenes[index].seconds * 0.6)); }
  };
  useDrag(canvasRef, boxes, {
    onPick: (id) => { if (id && !player.current) { const s = reel.scenes[sceneAt(reel, now.current).index]; setPanel('scenes'); setOpenScene(s.id); } },
    onMove: (_id, dx, dy) => { const s = live.current.reel.scenes[sceneAt(live.current.reel, now.current).index]; changeScene(s.id, (old) => ({ dx: old.dx + dx, dy: old.dy + dy })); },
  });
  const keep = (file) => { const k = newId(); setFiles((old) => new Map(old).set(k, file)); return k; };
  const withFile = (file) => ({ media: keep(file), zoom: 1, x: 50, y: 50, clipStart: 0, clipSound: false });

  /** Several files at once: fill the scenes that have none, then add new scenes. */
  const addFiles = async (list) => {
    setAdding(true);
    const opened = [];
    for (const f of list) {
      try { opened.push(await readMedia(f)); } catch (err) { toast.error(`${f.name}: ${err.message}`); }
    }
    const patches = opened.map((file) => ({ ...withFile(file), ...(file.kind === 'video' ? { clipLength: Math.round(file.seconds * 2) / 2 } : {}) }));
    setReel((r) => {
      const rest = [...patches];
      const scenes = r.scenes.map((s) => (!s.media && rest.length ? { ...s, ...rest.shift() } : s));
      while (rest.length && scenes.length < MAX_SCENES) { const p = rest.shift(); scenes.push({ ...scene('', '', Math.min(6, Math.max(2, p.clipLength || 3))), ...p }); }
      return { ...r, scenes };
    });
    setAdding(false);
  };
  const setSceneFile = async (id, file) => {
    setAdding(true);
    try { changeScene(id, withFile(await readMedia(file))); } catch (err) { toast.error(err.message); }
    setAdding(false);
  };
  const move = (i, by) => setReel((r) => { const scenes = [...r.scenes]; const [s] = scenes.splice(i, 1); scenes.splice(i + by, 0, s); return { ...r, scenes }; });
  const addScene = (after, copy) => {
    const s = copy ? { ...copy, id: newId() } : scene('New scene', '', 3);
    setReel((r) => { const scenes = [...r.scenes]; scenes.splice(after + 1, 0, s); return { ...r, scenes }; });
    setOpenScene(s.id);
  };

  const write = async () => {
    setWriting(true);
    try {
      const choices = !isOwn && brief.fresh !== false ? choicesForAI(studio, brief) : [];
      const { data } = await aiAPI.generateVideoReel({ ...brief, occasion: occasionName(studio, brief), templates: aboutDesigns(choices), targetDuration: Number(brief.targetDuration), sceneCount: Number(brief.sceneCount) });
      const r = data.reel;
      const chosen = choices.find((x) => x.template.id === r.template) || choices[0];
      if (chosen) rememberTemplate(studio.user.id, chosen.template.id);
      setReel((old) => ({
        ...old,
        // Photos and clips already added stay in their places
        scenes: [
          ...r.scenes.map((s, i) => ({ ...(old.scenes[i] || scene()), words: s.words, small: s.small, seconds: s.seconds, shot: s.shot, dx: 0, dy: 0 })),
          ...old.scenes.slice(r.scenes.length).filter((s) => s.media).map((s) => ({ ...s, words: '', small: '', shot: '', seconds: Math.min(3, s.seconds) })),
        ],
        ...(chosen ? lookFrom(chosen) : {}),
        ...(data.aiWritten && r.useColours && !isOwn ? { palette: r.palette } : {}),
        ...(data.aiWritten ? { music: old.music === 'own' || old.music === 'none' ? old.music : r.tune } : {}),
      }));
      setNotice(data.aiWritten ? 'Your scenes are written. Now add your photos and clips.' : data.notice);
      setPanel('scenes');
      setOpenScene(null);
      rest();
    } catch (err) {
      toast.error(errorText(err, 'The reel could not be written. Please try again.'));
    } finally {
      setWriting(false);
    }
  };

  const save = async () => {
    if (player.current) stop();
    stopSaving.current = new AbortController();
    setSaving(0);
    const title = reel.scenes[0].words;
    try {
      await loadFonts(fonts.split(','), letters + letters.toUpperCase());
      const sound = await soundtrack();
      const out = await saveReel({ reel, media: files, logo, sound, small, onProgress: setSaving, signal: stopSaving.current.signal });
      download(out.blob, fileName(title, out.type));
      toast.success('Your video is in your downloads');
      if (!out.hasSound) toast('This browser could not add the sound. Chrome or Safari can.', { duration: 9000 });
      else if (!out.playsEverywhere) toast('Some phones and apps may not play this file. For one that plays everywhere, save it in Chrome on Windows, Mac or Android, or in Safari.', { duration: 12000 });
    } catch (err) {
      if (err.name !== 'AbortError') toast.error(/encod|codec|memory/i.test(err.message) ? 'The video could not be saved. Please try the smaller video.' : err.message, { duration: 8000 });
    } finally {
      setSaving(null);
      syncClips(false);
    }
  };
  /** A smaller copy with a cover picture, to show on GoArts. */
  const forGoArts = async () => {
    if (total > 60) throw new Error('Please keep the reel under 60 seconds to publish it.');
    if (player.current) stop();
    stopSaving.current = new AbortController();
    setSaving(0);
    try {
      await loadFonts(fonts.split(','), letters + letters.toUpperCase());
      const cover = Object.assign(document.createElement('canvas'), { width: Math.round(size.w / 2), height: Math.round(size.h / 2) });
      drawReel(cover.getContext('2d'), cover.width, cover.height, reel, Math.min(1.4, total / 2), files, logo);
      const out = await saveReel({ reel, media: files, logo, sound: await soundtrack(), maxBytes: 5.2e6, onProgress: setSaving, signal: stopSaving.current.signal });
      const video = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('The video could not be read.')); reader.readAsDataURL(out.blob); });
      return { kind: 'reel', shape: size.w / size.h, picture: toDataUrl(cover, { side: 960, maxBytes: 4e5 }), video, playsEverywhere: out.playsEverywhere };
    } finally {
      setSaving(null);
      syncClips(false);
    }
  };
  const pickLook = (look) => { change(look); rest(); };
  const useOwn = (media, { slots, photoBox, notice: said, look, found }) => {
    setOwnImage(media);
    change({ effect: 'none', caps: false, textScale: 1, ...look, template: '', layout: 'own', slots, photoBox: photoBox || null });
    setNotice(said || (found ? 'AI found the places for your words. Every scene now uses your template.' : ''));
    setPanel('scenes');
  };
  const savePicture = () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
    drawReel(canvas.getContext('2d'), size.w, size.h, reel, now.current, files, logo);
    canvas.toBlob((blob) => download(blob, fileName(reel.scenes[0].words, 'png')), 'image/png');
  };
  const addMusic = async ([file]) => {
    const buffer = await readSound(file);
    if (!buffer) { toast.error('This file could not be opened. Please use an MP3, M4A or WAV file.'); return; }
    setOwnMusic({ blob: file, buffer });
    change({ music: 'own', musicName: file.name, musicFrom: 0 });
  };
  const startAgain = () => {
    clearDraft(key);
    files.forEach(release);
    setFiles(new Map()); setLogo(null); setOwnImage(null); setOwnMusic(null); setReel(firstReel(studio)); setNotice(''); setPanel('design'); setOpenScene(null);
    setBrief({ ...emptyBrief(studio), targetDuration: '20', sceneCount: '5' });
  };
  const busy = saving !== null;

  return (
    <div className="studio">
      <section className="studio__view" aria-label="Your reel">
        <canvas ref={canvasRef} className="studio__canvas" style={{ aspectRatio: `${size.w} / ${size.h}`, '--shape': size.w / size.h }} role="img" aria-label={`Reel: ${reel.scenes.map((s) => s.words).filter(Boolean).join('. ')}`} />
        <div className="studio__player">
          <button type="button" aria-label={playing ? 'Pause' : 'Play'} disabled={busy} onClick={playing ? stop : play}>{playing ? <Pause size={22} /> : <Play size={22} />}</button>
          <input type="range" aria-label="Move through the reel" min={0} max={total} step={0.05} value={Math.min(time, total)} disabled={busy} onChange={(e) => { if (player.current) stop(); moveTo(Number(e.target.value)); }} />
          <span>{clock(time)} of {clock(total)}</span>
        </div>
        {busy ? (
          <div className="studio__progress" role="status">
            <progress value={saving} max={1} />
            <p className="studio__hint">Making your video, {Math.round(saving * 100)}%. Please keep this page open.<button type="button" onClick={() => stopSaving.current.abort()}>Stop</button></p>
          </div>
        ) : (
          <div className="studio__save">
            <button type="button" className="btn btn-hot" disabled={!canSaveVideo() || total > MAX_SECONDS} onClick={save}><Download size={18} /> Download video</button>
            <button type="button" className="btn btn-outline" onClick={savePicture}>Save this picture</button>
            <StartAgain onConfirm={startAgain} />
          </div>
        )}
        {!busy && canSaveVideo() && <Check label="Smaller video, quicker to save" checked={small} onChange={setSmall} />}
        {canSaveVideo() && <Publish title={reel.scenes.find((s) => s.words)?.words} make={forGoArts} hidden={busy} />}
        {!canSaveVideo() && <p className="studio__hint">This browser cannot save videos. Please open this page in the latest Chrome, Edge or Safari.</p>}
        {total > MAX_SECONDS && <p className="studio__hint" role="status">Please keep the reel under {MAX_SECONDS} seconds to save it.</p>}
      </section>

      <section className="studio__side" aria-label="Change your reel" inert={busy ? '' : undefined}>
        <div className="studio__tabs" role="group" aria-label="What to change">{PANELS.map(([id, label]) => <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(id)}>{label}</button>)}</div>
        {notice && <p className="studio__notice" role="status">{notice}</p>}

        {panel === 'design' && (
          <Designs
            studio={studio} brief={brief} setBrief={setBrief} look={saved} own={isOwn ? ownImage : null} ratio={size.w / size.h} letters={letters}
            preview={(look) => ({ ...look, own: null, photo: files.get(reel.scenes[0].media), texts: [{ id: 'words', kind: 'headline', text: reel.scenes[0].words }, { id: 'small', kind: ['ticket', 'split', 'grid'].includes(look.layout) ? 'when' : 'second', text: reel.scenes[0].small }] })}
            onPick={pickLook} onOwn={useOwn}
            after={isOwn && !ownDesign.seeThrough && (saved.photoBox ? <PhotoBox box={saved.photoBox} change={(photoBox) => change({ photoBox })} /> : <button type="button" className="btn btn-outline btn-full" onClick={() => change({ photoBox: [0.2, 0.1, 0.6, 0.35] })}>Add a place for photos and clips</button>)}
          />
        )}
        {panel === 'brief' && (
          <Brief ownTemplate={isOwn} studio={studio} brief={brief} setBrief={setBrief} onWrite={write} writing={writing} button="Write my reel">
            <div className="tool__pair">
              <SelectField label="Length" value={brief.targetDuration} onChange={(targetDuration) => setBrief((b) => ({ ...b, targetDuration }))} options={['10', '15', '20', '30', '45', '60'].map((n) => ({ id: n, label: `${n} seconds` }))} />
              <SelectField label="Scenes" value={brief.sceneCount} onChange={(sceneCount) => setBrief((b) => ({ ...b, sceneCount }))} options={['3', '4', '5', '6', '8', '10']} />
            </div>
          </Brief>
        )}

        {panel === 'scenes' && (
          <div className="studio__panel">
            <FilePick label={adding ? 'Opening your files' : 'Add photos and clips'} accept="image/*,video/*" multiple busy={adding} onFiles={addFiles} className="btn btn-hot btn-full" />
            <ol className="studio__scenes">
              {reel.scenes.map((s, i) => {
                const file = files.get(s.media);
                const open = openScene === s.id;
                return (
                  <li key={s.id}>
                    <button type="button" className="studio__scene" aria-expanded={open} onClick={() => (open ? setOpenScene(null) : show(s.id))}>
                      <i className="studio__thumb">{file ? (file.kind === 'video' ? <video src={file.el.src} muted playsInline preload="metadata" /> : <img src={file.el.src} alt="" />) : <Type size={18} />}</i>
                      <span><b>{i + 1}. {s.words || 'No words'}</b><small>{s.seconds} seconds{file ? '' : ', no photo yet'}</small></span>
                    </button>
                    {open && (
                      <div className="studio__edit">
                        {s.shot && !file && <p className="studio__hint">Idea: {s.shot}</p>}
                        <TextField label="Large words" rows={2} maxLength={160} value={s.words} onChange={(words) => changeScene(s.id, { words })} />
                        <TextField label="Small words" maxLength={160} value={s.small} onChange={(smallWords) => changeScene(s.id, { small: smallWords })} />
                        <Slider label="Seconds" min={1} max={15} step={0.5} value={s.seconds} onChange={(seconds) => changeScene(s.id, { seconds })} />
                        <FilePick label={file ? 'Change the photo or clip' : 'Add a photo or clip'} accept="image/*,video/*" busy={adding} onFiles={([f]) => setSceneFile(s.id, f)} />
                        {file && (
                          <>
                            {file.kind === 'image' ? <SelectField label="Movement" value={s.move} onChange={(m) => changeScene(s.id, { move: m })} options={MOVES} /> : (
                              <>
                                {file.seconds > 1 && <Slider label="Start the clip at" min={0} max={Math.max(0, Math.floor((file.seconds - 0.5) * 10) / 10)} step={0.1} value={s.clipStart} onChange={(clipStart) => changeScene(s.id, { clipStart })} show={(v) => `${v.toFixed(1)} of ${file.seconds.toFixed(1)} seconds`} />}
                                <Check label="Keep the sound of this clip" checked={s.clipSound} onChange={(clipSound) => changeScene(s.id, { clipSound })} />
                              </>
                            )}
                            <PhotoPlace value={s} onChange={(p) => changeScene(s.id, p)} />
                            <RemoveButton label="Remove the photo or clip" onClick={() => changeScene(s.id, { media: null })} />
                          </>
                        )}
                        {!file && <AIPicture studio={studio} shape={{ story: '9:16', post: '3:4', square: '1:1', wide: '16:9' }[reel.size]} idea={s.shot} onPicture={(f) => changeScene(s.id, withFile(f))} />}
                        <div className="studio__tools">
                          <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /> Earlier</button>
                          <button type="button" className="btn btn-ghost btn-sm" disabled={i === reel.scenes.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /> Later</button>
                          <button type="button" className="btn btn-ghost btn-sm" disabled={reel.scenes.length >= MAX_SCENES} onClick={() => addScene(i, s)}><Copy size={16} /> Copy</button>
                          {(s.dx !== 0 || s.dy !== 0) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => changeScene(s.id, { dx: 0, dy: 0 })}><RotateCcw size={16} /> Put words back</button>}
                          {reel.scenes.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { change({ scenes: reel.scenes.filter((x) => x.id !== s.id) }); setOpenScene(null); }}><Trash2 size={16} /> Remove</button>}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            {reel.scenes.length < MAX_SCENES && <button type="button" className="btn btn-outline btn-full" onClick={() => addScene(reel.scenes.length - 1)}><Plus size={18} /> Add a scene</button>}
          </div>
        )}

        {panel === 'music' && (
          <div className="studio__panel">
            <Choice label="Music" options={[...TUNES, ...(ownMusic ? [{ id: 'own', label: 'My music' }] : []), { id: 'none', label: 'No music' }]} value={reel.music} onChange={(music) => change({ music })} />
            <small className="studio__hint" style={{ marginTop: '-0.6rem' }}>GoArts makes these tunes, so you can post them anywhere.</small>
            <FilePick label={ownMusic ? 'Change my music' : 'Use my own music'} accept="audio/*" onFiles={addMusic} />
            {reel.music === 'own' && ownMusic && (
              <>
                <p className="studio__row"><Music size={18} /> {reel.musicName}</p>
                <Slider label="Start the music at" min={0} max={Math.max(0, Math.floor(ownMusic.buffer.duration - 1))} value={reel.musicFrom} onChange={(musicFrom) => change({ musicFrom })} show={clock} />
                <small className="studio__hint">Use music you have the right to use. Apps can mute or remove videos with other people’s songs.</small>
              </>
            )}
            {reel.music !== 'none' && <Slider label="Volume" min={10} max={100} step={5} value={reel.volume} onChange={(volume) => change({ volume })} show={(v) => `${v}%`} />}
          </div>
        )}

        {panel === 'look' && (
          <Look look={saved} change={change} studio={studio} hasPhoto={reel.scenes.some((x) => files.has(x.media))}>
            <SelectField label="Size" value={reel.size} onChange={(x) => change({ size: x })} options={REEL_SIZES} />
            <div className="tool__pair">
              <SelectField label="Words appear" value={reel.entrance} onChange={(entrance) => change({ entrance })} options={ENTRANCES} />
              <SelectField label="Between scenes" value={reel.change} onChange={(c) => change({ change: c })} options={CHANGES} />
            </div>
            <FilePick label={logo ? 'Change the logo' : 'Add a logo'} accept="image/*" onFiles={async ([f]) => { try { setLogo(await readImage(f)); } catch (err) { toast.error(err.message); } }} />
            {logo && <><SelectField label="Logo corner" value={reel.logoCorner} onChange={(logoCorner) => change({ logoCorner })} options={[{ id: 'left', label: 'Top left' }, { id: 'right', label: 'Top right' }, { id: 'bottom-left', label: 'Bottom left' }, { id: 'bottom-right', label: 'Bottom right' }]} /><RemoveButton label="Remove the logo" onClick={() => setLogo(null)} /></>}
          </Look>
        )}
      </section>
    </div>
  );
}

export default function AIVideoReelPage() {
  const studio = useStudio();
  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="Reel maker" text={HEAD[studio.role || 'customer']} />
        <div className="container">
          <StudioGate studio={studio} tool="The reel maker" items={['Scenes written by AI, and you can change every word', 'Designs for every occasion, or your own template', 'Your own photos, video clips, logo and music', 'The full video to download for Instagram, WhatsApp and YouTube']}>
            <ReelMaker studio={studio} />
          </StudioGate>
        </div>
      </main>
      <Footer />
    </>
  );
}
