// GoArts AI - How a poster or reel looks: the same controls for both makers and for every design
import { Shuffle } from 'lucide-react';
import { ARTS, EFFECTS, LAYOUTS, PATTERNS, SHAPES, WHOLE_PHOTO } from '../../lib/studio/draw';
import { extras } from '../../lib/studio/color';
import { templateById } from '../../lib/studio/templates';
import { Check, Choice, Colours, FontField, SelectField, Slider } from './Fields';

const percent = (v) => `${Math.round(v * 100)}%`;
const PLACES = [{ id: null, label: 'As in the design' }, { id: 0, label: 'Top' }, { id: 0.5, label: 'Middle' }, { id: 1, label: 'Bottom' }];
const SIDES = [{ id: '', label: 'As in the design' }, { id: 'left', label: 'Left' }, { id: 'center', label: 'Centre' }, { id: 'right', label: 'Right' }];
// More colours to start from, whatever the design
const MORE = [['#FFFFFF', '#1F2430', '#D9503A'], ['#111111', '#FFFFFF', '#FFD447'], ['#F7D9D0', '#4A1F33', '#C2485B'], ['#DDEBDD', '#1F3B2C', '#D98032'], ['#1E3A5F', '#FFFFFF', '#F4B942']];

export default function Look({ look, change, studio, hasPhoto, children }) {
  const own = look.layout === 'own';
  const all = [...(templateById(look.template)?.colours || []).map(([background, text, accent, a, b]) => ({ background, text, accent, extra: [a, b] })), ...studio.palettes, ...MORE.map(([background, text, accent]) => ({ background, text, accent }))];
  const sets = all.filter((p, i) => all.findIndex((q) => q.background === p.background && q.text === p.text && q.accent === p.accent) === i);
  return (
    <div className="studio__panel">
      {children}
      {!own && (
        <>
          <button type="button" className="btn btn-outline btn-full" onClick={() => { const next = sets[(sets.findIndex((p) => p.background === look.palette.background && p.accent === look.palette.accent) + 1) % sets.length]; change({ palette: next, seed: 1 + Math.floor(Math.random() * 99999) }); }}><Shuffle size={18} /> Mix it up</button>
          <Colours palette={look.palette} palettes={sets} onChange={(palette) => change({ palette })} drawing={extras(look.palette)} />
          <SelectField label="Layout" value={look.layout} onChange={(layout) => change({ layout, place: null, align: '' })} options={LAYOUTS} />
          <div className="tool__pair">
            <SelectField label="Drawing" value={look.art || 'none'} onChange={(art) => change({ art })} options={ARTS} />
            <SelectField label="Pattern" value={look.pattern} onChange={(pattern) => change({ pattern })} options={PATTERNS} />
          </div>
          {look.art && look.art !== 'none' && <Slider label="Strength of the drawing" min={10} max={100} step={5} value={look.artStrength ?? 100} onChange={(artStrength) => change({ artStrength })} show={(v) => `${v}%`} />}
        </>
      )}
      <div className="tool__pair">
        {!own && <FontField label="Lettering for main words" value={look.font} onChange={(font) => change({ font })} />}
        {!own && <FontField label="Lettering for the rest" value={look.bodyFont || ''} onChange={(bodyFont) => change({ bodyFont })} other={{ id: '', label: 'Simple' }} />}
      </div>
      <SelectField label="Style of main words" value={look.effect || 'none'} onChange={(effect) => change({ effect })} options={EFFECTS} />
      <Slider label="Size of all words" min={0.6} max={1.6} step={0.05} value={look.textScale} onChange={(textScale) => change({ textScale })} show={percent} />
      {!own && (
        <>
          <div className="tool__pair">
            <SelectField label="Words sit" value={String(look.place)} onChange={(v) => change({ place: v === 'null' ? null : Number(v) })} options={PLACES.map((p) => ({ ...p, id: String(p.id) }))} />
            <SelectField label="Line up words" value={look.align || ''} onChange={(align) => change({ align })} options={SIDES} />
          </div>
          {hasPhoto && !WHOLE_PHOTO.includes(look.layout) && !['card', 'ticket', 'diagonal', 'split'].includes(look.layout) && <Choice label="Shape of the photo" value={look.shape || ''} onChange={(shape) => change({ shape })} options={SHAPES} />}
          {hasPhoto && WHOLE_PHOTO.includes(look.layout) && <Slider label="Colour over the photo" min={0} max={100} value={look.shade} onChange={(shade) => change({ shade })} show={(v) => `${v}%`} />}
          <Check label="Paper feel" checked={look.paper} onChange={(paper) => change({ paper })} />
        </>
      )}
      <Check label="Main words in capitals" checked={look.caps} onChange={(caps) => change({ caps })} />
    </div>
  );
}
