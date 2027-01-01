import { useState, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Music, Mail, Lock, User, Phone, MapPin, ArrowLeft, Sparkles, Sun, Moon, Camera, Upload, X, Shield, Award, Check } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/ThemeContext';
import { Logo } from '../components/shared';
import { authAPI } from '../lib/api';
import { SERVICE_PRICE_RULES, getPriceRuleForSelection } from '../lib/pricingRules';
import CityPicker from '../components/CityPicker';
import toast from 'react-hot-toast';

const BG_STYLE = {
  minHeight: '100vh',
  width: '100%',
  background: 'var(--color-midnight)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '2rem 1.25rem',
  position: 'relative',
  overflow: 'hidden',
};

const GLOWS = (
  <>
    <div style={{ position: 'absolute', width: '520px', height: '520px', background: 'rgba(79, 70, 229, 0.06)', borderRadius: '50%', filter: 'blur(90px)', top: '-120px', right: '-120px', pointerEvents: 'none' }} />
    <div style={{ position: 'absolute', width: '420px', height: '420px', background: 'rgba(100, 116, 139, 0.06)', borderRadius: '50%', filter: 'blur(90px)', bottom: '-120px', left: '-120px', pointerEvents: 'none' }} />
  </>
);

/**
 * Interactive animated Kitty mascot for Sign In:
 * - mode === 'dancing': playfully dances (bouncing + swaying ears + wagging tail)
 * - mode === 'hiding': freezes & slides both paws snugly over its eyes while typing password
 * - mode === 'peeking': lowers one paw slightly so one eye peeks when user toggles show password
 */
function DancingKitty({ mode = 'dancing' }) {
  const isHiding = mode === 'hiding';
  const isPeeking = mode === 'peeking';
  const isDancing = mode === 'dancing';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '-14px', position: 'relative', zIndex: 2, pointerEvents: 'none', userSelect: 'none' }}>
      <style>{`
        @keyframes kittyDance {
          0%, 100% { transform: translateY(0px) rotate(-3deg); }
          25% { transform: translateY(-7px) rotate(3deg); }
          50% { transform: translateY(-2px) rotate(-3deg); }
          75% { transform: translateY(-7px) rotate(3deg); }
        }
        @keyframes kittyTail {
          0%, 100% { transform: rotate(-14deg); }
          50% { transform: rotate(16deg); }
        }
        @keyframes kittyNoteFloat {
          0%, 100% { transform: translateY(0px) scale(0.95); opacity: 0.7; }
          50% { transform: translateY(-6px) scale(1.08); opacity: 1; }
        }
      `}</style>

      <div
        style={{
          animation: isDancing ? 'kittyDance 1.35s ease-in-out infinite' : 'none',
          transform: isHiding ? 'translateY(3px)' : 'none',
          transition: 'transform 0.25s ease',
        }}
      >
        <svg width="136" height="114" viewBox="0 0 136 114" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Dancing GoArts Kitty">
          {/* Musical Note when dancing */}
          {isDancing && (
            <g style={{ animation: 'kittyNoteFloat 1.5s ease-in-out infinite' }}>
              <path d="M114 22V10L123 8V20" stroke="#4F46E5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="111.5" cy="22.5" r="3" fill="#4F46E5" />
              <circle cx="120.5" cy="20.5" r="3" fill="#4F46E5" />
            </g>
          )}

          {/* Wagging Tail */}
          <path
            d="M92 92C109 92 117 78 112 68"
            stroke="#334155"
            strokeWidth="8"
            strokeLinecap="round"
            style={{
              transformOrigin: '92px 92px',
              animation: isDancing ? 'kittyTail 0.7s ease-in-out infinite' : 'none',
            }}
          />

          {/* Kitty Body */}
          <ellipse cx="68" cy="88" rx="31" ry="22" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2.5" />
          {/* Little Indigo Collar & Bell */}
          <path d="M46 72C53 76 83 76 90 72" stroke="#4F46E5" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="68" cy="77" r="4" fill="#F59E0B" stroke="#B45309" strokeWidth="1" />

          {/* Kitty Head */}
          <ellipse cx="68" cy="48" rx="34" ry="27" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2.5" />
          {/* Left & Right Ears */}
          <path d="M38 35L33 10L54 24Z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M41 31L38 16L50 24Z" fill="#F1F5F9" />
          <path d="M98 35L103 10L82 24Z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M95 31L98 16L86 24Z" fill="#F1F5F9" />

          {/* Cute Cheek Blushes */}
          <ellipse cx="46" cy="54" rx="5.5" ry="3" fill="#FDA4AF" opacity="0.55" />
          <ellipse cx="90" cy="54" rx="5.5" ry="3" fill="#FDA4AF" opacity="0.55" />

          {/* Eyes (Open vs Closed) */}
          {isHiding ? (
            <>
              <path d="M48 47C51 50 56 50 59 47" stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M77 47C80 50 85 50 88 47" stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" />
            </>
          ) : (
            <>
              {/* Left Eye (closed behind paw if peeking, or open & sparkling) */}
              <circle cx="53.5" cy="46" r="4.5" fill="#1E293B" />
              <circle cx="55" cy="44.3" r="1.6" fill="#FFFFFF" />
              {/* Right Eye (open for dancing & peeking) */}
              <circle cx="82.5" cy="46" r="4.5" fill="#1E293B" />
              <circle cx="84" cy="44.3" r="1.6" fill="#FFFFFF" />
            </>
          )}

          {/* Nose & Happy Mouth */}
          <path d="M65.5 53L70.5 53L68 56.5Z" fill="#FB7185" />
          <path d="M63 58C64.8 60.5 67 60.5 68 57.5C69 60.5 71.2 60.5 73 58" stroke="#475569" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

          {/* Whiskers */}
          <path d="M31 48L41 50M30 55L41 55M105 48L95 50M106 55L95 55" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />

          {/* Paws: resting at chest when dancing, lifted over eyes when hiding password, one paw down when peeking */}
          <g
            style={{
              transform: isHiding ? 'translateY(-35px) translateX(6px)' : isPeeking ? 'translateY(-35px) translateX(6px)' : 'translateY(0px)',
              transition: 'transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            <ellipse cx="47" cy="82" rx="9" ry="7.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
            <circle cx="44" cy="81" r="1.4" fill="#CBD5E1" />
            <circle cx="47" cy="79.5" r="1.4" fill="#CBD5E1" />
            <circle cx="50" cy="81" r="1.4" fill="#CBD5E1" />
          </g>
          <g
            style={{
              transform: isHiding ? 'translateY(-35px) translateX(-6px)' : isPeeking ? 'translateY(-14px) translateX(-4px)' : 'translateY(0px)',
              transition: 'transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            <ellipse cx="89" cy="82" rx="9" ry="7.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
            <circle cx="86" cy="81" r="1.4" fill="#CBD5E1" />
            <circle cx="89" cy="79.5" r="1.4" fill="#CBD5E1" />
            <circle cx="92" cy="81" r="1.4" fill="#CBD5E1" />
          </g>
        </svg>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || '/dashboard';
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [pwdFocused, setPwdFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const kittyMode = pwdFocused
    ? (showPwd ? 'peeking' : 'hiding')
    : 'dancing';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email || !form.password) { setError('Please fill in all fields.'); return; }
    setLoading(true);
    try {
      const user = await login(form.email, form.password);
      toast.success(`Welcome back, ${user.name?.split(' ')[0]}!`);
      if (user.role === 'admin') {
        navigate('/admin');
      } else if (user.role === 'manager') {
        navigate(from.startsWith('/enterprise') ? from : '/enterprise');
      } else if (user.role === 'artist') {
        navigate(from.startsWith('/artist') ? from : '/artist/dashboard');
      } else {
        navigate(from.startsWith('/artist') || from.startsWith('/admin') ? '/dashboard' : from);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={BG_STYLE}>
      {GLOWS}
      
      {/* Top right Theme Toggle */}
      <div style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', zIndex: 10 }}>
        <button
          onClick={toggleTheme}
          className="theme-toggle-btn"
          title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
          aria-label="Toggle theme"
        >
          {isDark ? <Sun size={18} color="#f59e0b" /> : <Moon size={18} color="#4F46E5" />}
        </button>
      </div>

      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: '500px' }}>
        <div style={{ textAlign: 'center', marginBottom: '0.75rem' }}>
          <Logo size="lg" />
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '0.4rem' }}>
            Sign in to your GoArts AI workspace
          </p>
        </div>

        {/* Interactive Dancing / Privacy Kitty */}
        <DancingKitty mode={kittyMode} />

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '20px', padding: '2.25rem 2rem', boxShadow: 'var(--shadow-lg)' }}>
          {error && (
            <div style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.28)', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1.25rem', color: '#DC2626', fontSize: '0.875rem' }}>
              {error}
            </div>
          )}
          <div
            role="form"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          >
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Email Address</label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input
                  className="form-input"
                  style={{ paddingLeft: '2.5rem' }}
                  type="text"
                  placeholder="you@example.com"
                  value={form.email}
                  onFocus={() => setPwdFocused(false)}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck="false"
                  data-lpignore="true"
                />
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="form-label">Password</label>
                {pwdFocused && (
                  <span style={{ fontSize: '0.72rem', color: '#4F46E5', fontWeight: 600 }}>
                    {showPwd ? 'Kitty peeking' : 'Kitty covered eyes for privacy'}
                  </span>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input
                  className="form-input"
                  style={{ paddingLeft: '2.5rem', paddingRight: '2.5rem', WebkitTextSecurity: showPwd ? 'none' : 'disc' }}
                  type="text"
                  placeholder="Your password"
                  value={form.password}
                  onFocus={() => setPwdFocused(true)}
                  onBlur={() => setPwdFocused(false)}
                  onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck="false"
                  data-lpignore="true"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowPwd(!showPwd)}
                  style={{ position: 'absolute', right: '0.875rem', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button type="button" onClick={handleSubmit} className="btn btn-primary btn-full btn-lg" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </div>
          <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            Don't have an account? <Link to="/register" style={{ color: '#4F46E5', fontWeight: 600 }}>Create one</Link>
          </p>
        </div>
        <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.875rem', transition: 'color 0.2s' }}>
            <ArrowLeft size={14} /> Back to Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const defaultRole = new URLSearchParams(location.search).get('role') || 'customer';
  
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: defaultRole,
    phone: '',
    city: '',
    category: 'Singer',
    serviceType: 'Solo Singer',
    artistTier: 'emerging',
    startingPrice: '15000',
    organizationName: '',
    organizationType: 'event_agency',
  });
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [avatar, setAvatar] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const isSubmittingRef = useRef(false);
  const fileInputRef = useRef(null);

  const activePriceRule = isCustomCategory
    ? getPriceRuleForSelection({ serviceType: customCategory, category: customCategory, artistTier: form.artistTier })
    : getPriceRuleForSelection({ serviceType: form.serviceType, category: form.category, artistTier: form.artistTier });

  const handleServiceCategoryChange = (selectedSvc) => {
    if (selectedSvc === '__custom__') {
      setIsCustomCategory(true);
      return;
    }
    const rule = SERVICE_PRICE_RULES.find((r) => r.serviceType === selectedSvc) || SERVICE_PRICE_RULES[0];
    const nextTier = rule.suggestedTier === 'established' ? 'established' : form.artistTier === 'established' && selectedSvc !== 'Solo Singer' ? 'established' : 'emerging';
    const curPrice = Number(form.startingPrice);
    const nextPrice = (!isNaN(curPrice) && curPrice >= rule.min && curPrice <= rule.max)
      ? String(curPrice)
      : String(rule.defaultPrice);
    setForm((p) => ({
      ...p,
      serviceType: rule.serviceType,
      category: rule.canonicalCategory,
      artistTier: nextTier,
      startingPrice: nextPrice,
    }));
    setErrors((prev) => ({ ...prev, startingPrice: undefined }));
  };

  const handleArtistTierChange = (nextTier) => {
    let nextSvc = form.serviceType;
    let nextCat = form.category;
    if (nextTier === 'established' && (nextSvc === 'Solo Singer' || nextSvc === 'Duo Performers')) {
      nextSvc = 'Celebrity Singer';
      nextCat = 'Singer';
    } else if (nextTier === 'emerging' && nextSvc === 'Celebrity Singer') {
      nextSvc = 'Solo Singer';
      nextCat = 'Singer';
    }
    const rule = getPriceRuleForSelection({ serviceType: nextSvc, category: nextCat, artistTier: nextTier });
    const curPrice = Number(form.startingPrice);
    const nextPrice = (!isNaN(curPrice) && curPrice >= rule.min && curPrice <= rule.max)
      ? String(curPrice)
      : String(rule.defaultPrice);
    setForm((p) => ({
      ...p,
      artistTier: nextTier,
      serviceType: nextSvc,
      category: nextCat,
      startingPrice: nextPrice,
    }));
    setErrors((prev) => ({ ...prev, startingPrice: undefined }));
  };

  const PRESET_AVATARS = [
    `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="p1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4285F4"/><stop offset="100%" stop-color="#1E40AF"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#p1)"/><text x="60" y="72" font-family="Arial,sans-serif" font-size="38" font-weight="800" text-anchor="middle" fill="#fff">VO</text></svg>')}`,
    `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="p2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#BC4639"/><stop offset="100%" stop-color="#7F1D1D"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#p2)"/><text x="60" y="72" font-family="Arial,sans-serif" font-size="38" font-weight="800" text-anchor="middle" fill="#fff">BD</text></svg>')}`,
    `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="p3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#10B981"/><stop offset="100%" stop-color="#065F46"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#p3)"/><text x="60" y="72" font-family="Arial,sans-serif" font-size="38" font-weight="800" text-anchor="middle" fill="#fff">DJ</text></svg>')}`,
    `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="p4" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8B5CF6"/><stop offset="100%" stop-color="#4C1D95"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#p4)"/><text x="60" y="72" font-family="Arial,sans-serif" font-size="38" font-weight="800" text-anchor="middle" fill="#fff">PA</text></svg>')}`,
    `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="p5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#B45309"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#p5)"/><text x="60" y="72" font-family="Arial,sans-serif" font-size="38" font-weight="800" text-anchor="middle" fill="#fff">GA</text></svg>')}`,
  ];

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be less than 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setAvatar(event.target.result);
      toast.success('Profile photo ready!');
    };
    reader.readAsDataURL(file);
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Full name is required.';
    if (!form.email || !/\S+@\S+\.\S+/.test(form.email)) e.email = 'Valid email address is required.';

    if (form.role === 'artist') {
      if (isCustomCategory && !customCategory.trim()) {
        e.category = 'Please enter your custom performance category.';
      }
      const pNum = Number(form.startingPrice);
      if (!form.startingPrice || isNaN(pNum) || pNum < activePriceRule.min || pNum > activePriceRule.max) {
        e.startingPrice = `Starting price for ${activePriceRule.serviceType} must be between ₹${activePriceRule.min.toLocaleString('en-IN')} and ₹${activePriceRule.max.toLocaleString('en-IN')} (not less or more).`;
      }
    }

    // Strong password check: min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 symbol/underscore
    const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#_\-+=~^()[\]{}|:;,.<>]).{8,}$/;
    if (!strongPasswordRegex.test(form.password)) {
      e.password = 'Must be 8+ chars and include uppercase, lowercase, number & symbol/underscore (e.g. GoArts_2026!).';
    }
    if (form.password !== form.confirmPassword) e.confirmPassword = 'Passwords do not match.';
    return e;
  };

  const hasLength = form.password.length >= 8;
  const hasUpper = /[A-Z]/.test(form.password);
  const hasLower = /[a-z]/.test(form.password);
  const hasNumber = /\d/.test(form.password);
  const hasSymbol = /[@$!%*?&#_\-+=~^()[\]{}|:;,.<>]/.test(form.password);

  const generateStrongPassword = () => {
    const lowers = 'abcdefghijkmnopqrstuvwxyz';
    const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const numbers = '23456789';
    const symbols = '!@#$%&*_-+=';
    let pwd = '';
    pwd += uppers[Math.floor(Math.random() * uppers.length)];
    pwd += lowers[Math.floor(Math.random() * lowers.length)];
    pwd += numbers[Math.floor(Math.random() * numbers.length)];
    pwd += symbols[Math.floor(Math.random() * symbols.length)];
    const all = lowers + uppers + numbers + symbols;
    for (let i = 0; i < 8; i++) {
      pwd += all[Math.floor(Math.random() * all.length)];
    }
    pwd = pwd.split('').sort(() => 0.5 - Math.random()).join('');
    setForm(p => ({ ...p, password: pwd, confirmPassword: pwd }));
    setShowPwd(true);
    toast.success('Generated strong secure password!');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current || loading) return;

    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    setErrors({});

    isSubmittingRef.current = true;
    setLoading(true);

    try {
      const resolvedCategory = (isCustomCategory && customCategory.trim()) ? customCategory.trim() : form.category;
      const resolvedServiceType = (isCustomCategory && customCategory.trim()) ? customCategory.trim() : form.serviceType;
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        phone: form.phone.trim(),
        city: form.city || 'Hyderabad',
        category: form.role === 'artist' ? resolvedCategory : undefined,
        serviceType: form.role === 'artist' ? resolvedServiceType : undefined,
        artistTier: form.role === 'artist' ? form.artistTier : undefined,
        startingPrice: form.role === 'artist' ? Number(form.startingPrice) : undefined,
        organizationName: form.role === 'manager' && form.organizationName.trim() ? form.organizationName.trim() : undefined,
        organizationType: form.role === 'manager' ? form.organizationType : undefined,
        avatar: avatar || undefined,
      };

      const user = await register(payload);
      toast.success(`Welcome to GoArts, ${user.name?.split(' ')[0]}!`);
      if (user.role === 'artist') navigate('/artist/dashboard');
      else if (user.role === 'manager') navigate('/enterprise');
      else navigate('/dashboard');
    } catch (err) {
      setErrors({ general: err.response?.data?.error || 'Registration failed. Please try again.' });
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  };

  return (
    <div style={{ ...BG_STYLE, alignItems: 'flex-start', paddingTop: '3.5rem', paddingBottom: '3.5rem' }}>
      {GLOWS}

      {/* Top right Theme Toggle */}
      <div style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', zIndex: 10 }}>
        <button
          onClick={toggleTheme}
          className="theme-toggle-btn"
          title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
          aria-label="Toggle theme"
        >
          {isDark ? <Sun size={18} color="#f59e0b" /> : <Moon size={18} color="#4F46E5" />}
        </button>
      </div>

      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: '760px' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <Logo size="lg" />
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '0.5rem' }}>
            Create your account on India's premier entertainment marketplace
          </p>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '24px', padding: '2rem', boxShadow: 'var(--shadow-lg)' }}>
          {/* Role toggle */}
          <div style={{ display: 'flex', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '4px', marginBottom: '1.5rem', gap: '4px', flexWrap: 'wrap' }}>
            {[['customer', 'Booking Talent'], ['artist', 'Performer / Artist'], ['manager', 'Agency / Manager']].map(([role, label]) => (
              <button
                key={role}
                type="button"
                onClick={() => setForm(p => ({ ...p, role }))}
                style={{
                  flex: 1,
                  padding: '0.6rem 0.5rem',
                  borderRadius: '10px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  transition: 'all 0.2s',
                  background: form.role === role ? '#4F46E5' : 'transparent',
                  color: form.role === role ? 'white' : 'var(--text-secondary)',
                  boxShadow: form.role === role ? '0 2px 8px rgba(79,70,229,0.25)' : 'none',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {errors.general && (
            <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1.25rem', color: '#ef4444', fontSize: '0.85rem', lineHeight: 1.5 }}>
              {errors.general}
            </div>
          )}

          <div
            role="form"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          >
            {/* ── PROFILE PHOTO SECTION ───────────────────────────────── */}
            <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                <label className="form-label" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
                  <Camera size={15} color="var(--palette-blue)" />
                  {form.role === 'artist' ? 'Artist Profile Photo' : 'Customer Profile Photo (Optional)'}
                  {form.role === 'artist' ? (
                    <span style={{ fontSize: '0.7rem', background: 'rgba(16,185,129,0.15)', color: '#10b981', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: '6px' }}>
                      Highly Recommended
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.72rem', background: 'rgba(66,133,244,0.1)', color: '#4285F4', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: '6px' }}>
                      Optional — You Can Skip This
                    </span>
                  )}
                </label>
              </div>

              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.85rem', lineHeight: 1.4 }}>
                {form.role === 'artist'
                  ? 'Clear headshots and stage portraits increase inquiries by 3x and help clients recognize your talent.'
                  : 'Uploading a profile photo is optional. You can skip this step and add a photo anytime later in your account.'}
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', width: '64px', height: '64px', borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--palette-blue)', background: 'rgba(66,133,244,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {avatar ? (
                    <img src={avatar} alt="Profile Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <User size={28} color="var(--text-muted)" />
                  )}
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar('')}
                      style={{ position: 'absolute', top: 0, right: 0, width: '20px', height: '20px', background: 'rgba(239,68,68,0.9)', border: 'none', borderRadius: '50%', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                      title="Remove Photo"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: '180px' }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ display: 'none' }}
                  />
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn btn-outline btn-sm"
                      style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      <Upload size={13} /> {avatar ? 'Change Photo' : 'Upload From Device'}
                    </button>
                    {avatar && (
                      <button
                        type="button"
                        onClick={() => setAvatar('')}
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer' }}
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {!avatar && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.5rem' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Or choose avatar icon:</span>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        {PRESET_AVATARS.map((pImg, idx) => (
                          <img
                            key={idx}
                            src={pImg}
                            alt="Preset Avatar"
                            onClick={() => setAvatar(pImg)}
                            style={{ width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', objectFit: 'cover', border: '1.5px solid rgba(255,255,255,0.3)', transition: 'transform 0.15s' }}
                            onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.15)'}
                            onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                            title="Select preset avatar icon"
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ── ARTIST TIER & CATEGORY (ONLY FOR ARTISTS) ───────────── */}
            {form.role === 'artist' && (
              <div style={{ background: 'rgba(66,133,244,0.06)', border: '1px solid rgba(66,133,244,0.25)', borderRadius: '16px', padding: '1rem', marginBottom: '1.25rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                      <label className="form-label" style={{ fontSize: '0.8rem', margin: 0 }}>Primary Performance Category</label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomCategory(!isCustomCategory);
                          if (!isCustomCategory) setCustomCategory(form.category || '');
                        }}
                        style={{ background: 'transparent', border: 'none', color: '#4285F4', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                      >
                        {isCustomCategory ? 'Choose list' : 'Custom'}
                      </button>
                    </div>

                    {isCustomCategory ? (
                      <div>
                        <input
                          className="form-input"
                          style={{ fontSize: '0.85rem' }}
                          type="text"
                          placeholder="e.g. Flutist, Puppeteer, Anchor/MC, Beatboxer"
                          value={customCategory}
                          onChange={e => setCustomCategory(e.target.value)}
                          autoFocus
                        />
                        <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', marginTop: '0.3rem' }}>
                          {['Anchor / MC', 'Flutist', 'Poet / Storyteller', 'Puppeteer', 'Beatboxer'].map(c => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setCustomCategory(c)}
                              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '999px', padding: '0.1rem 0.45rem', fontSize: '0.62rem', color: 'var(--text-secondary)', cursor: 'pointer' }}
                            >
                              + {c}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <select
                        className="form-select"
                        style={{ fontSize: '0.85rem' }}
                        value={form.serviceType}
                        onChange={e => handleServiceCategoryChange(e.target.value)}
                      >
                        <optgroup label="Music Category">
                          {SERVICE_PRICE_RULES.filter(r => r.group === 'Music Category').map(r => (
                            <option key={r.serviceType} value={r.serviceType}>{r.serviceType} ({r.rangeLabel})</option>
                          ))}
                        </optgroup>
                        <optgroup label="Entertainment Category">
                          {SERVICE_PRICE_RULES.filter(r => r.group === 'Entertainment Category').map(r => (
                            <option key={r.serviceType} value={r.serviceType}>{r.serviceType} ({r.rangeLabel})</option>
                          ))}
                        </optgroup>
                        <option value="__custom__">Other / Custom Category...</option>
                      </select>
                    )}
                    {errors.category && <span className="form-error">{errors.category}</span>}
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Artist Track / Category</label>
                    <select
                      className="form-select"
                      style={{ fontSize: '0.85rem' }}
                      value={form.artistTier}
                      onChange={e => handleArtistTierChange(e.target.value)}
                    >
                      <option value="emerging">Emerging & New Talent</option>
                      <option value="established">Famous & Established Artist</option>
                    </select>
                  </div>
                </div>

                {/* Starting Price Input */}
                <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem', flexWrap: 'wrap', gap: '0.35rem' }}>
                    <label className="form-label" style={{ fontSize: '0.8rem', margin: 0 }}>Starting Performance Price (₹)</label>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#4285F4', background: 'rgba(66,133,244,0.1)', padding: '0.15rem 0.5rem', borderRadius: '999px' }}>
                      Allowed: ₹{activePriceRule.min.toLocaleString('en-IN')} – ₹{activePriceRule.max.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 800 }}>₹</span>
                    <input
                      className="form-input"
                      style={{ paddingLeft: '2.2rem', fontSize: '0.85rem', borderColor: errors.startingPrice ? '#ef4444' : undefined }}
                      type="number"
                      min={activePriceRule.min}
                      max={activePriceRule.max}
                      step="500"
                      placeholder={`Between ${activePriceRule.min} and ${activePriceRule.max}`}
                      value={form.startingPrice}
                      onChange={e => {
                        setForm(p => ({ ...p, startingPrice: e.target.value }));
                        if (errors.startingPrice) setErrors(prev => ({ ...prev, startingPrice: undefined }));
                      }}
                    />
                  </div>
                  {errors.startingPrice && <span className="form-error">{errors.startingPrice}</span>}
                </div>

                {/* Anti-impersonation notice */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '10px', padding: '0.65rem 0.75rem', fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  <Shield size={14} color="#f59e0b" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    {form.artistTier === 'established' ? (
                      <span>
                        <strong style={{ color: '#f59e0b' }}>Celebrity Anti-Impersonation Gate:</strong> Established profiles undergo identity authentication (social links, achievements, and government ID) before public listing to prevent fake celebrity claims.
                      </span>
                    ) : (
                      <span>
                        <strong style={{ color: '#10b981' }}>Emerging Talent Opportunity:</strong> Instant marketplace listing without requiring celebrity credentials. Build your profile, showcase live performance reels, and earn client reviews!
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ── AGENCY / MANAGER SPECIFIC OPTIONS ─────────────────── */}
            {form.role === 'manager' && (
              <div style={{ background: 'rgba(66, 133, 244, 0.06)', border: '1px solid rgba(66, 133, 244, 0.25)', borderRadius: '14px', padding: '1rem', marginBottom: '1rem', animation: 'fadeIn 0.2s ease' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 800, color: '#4285F4', marginBottom: '0.75rem' }}>
                  <Sparkles size={14} /> Agency / Enterprise Workspace Setup
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Agency / Company Name</label>
                    <input
                      className="form-input"
                      style={{ fontSize: '0.85rem' }}
                      type="text"
                      placeholder="e.g. Apex Live Events Pvt Ltd"
                      value={form.organizationName}
                      onChange={e => setForm(p => ({ ...p, organizationName: e.target.value }))}
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Organization Type</label>
                    <select
                      className="form-select"
                      style={{ fontSize: '0.85rem' }}
                      value={form.organizationType}
                      onChange={e => setForm(p => ({ ...p, organizationType: e.target.value }))}
                    >
                      <option value="event_agency">Event Management Agency</option>
                      <option value="corporate_events">Corporate Event Team</option>
                      <option value="talent_agency">Talent & Artist Management</option>
                      <option value="hospitality_venue">Hotel / Resort / Venue Curator</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '10px', padding: '0.65rem 0.75rem', fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  <Shield size={14} color="#4285F4" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong style={{ color: '#4285F4' }}>Enterprise Hub Activated Instantly:</strong> Your dedicated agency workspace includes team RBAC invites, multi-stage booking approvals, Document Vault, AI Agent Hub, and Open Gigs management.
                  </span>
                </div>
              </div>
            )}

            {/* ── ACCOUNT DETAILS ────────────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Full Name / Stage Name</label>
                <div style={{ position: 'relative' }}>
                  <User size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input
                    className="form-input"
                    style={{ paddingLeft: '2.5rem', borderColor: errors.name ? '#ef4444' : undefined }}
                    type="text"
                    placeholder={form.role === 'artist' ? 'e.g. Arijit Singh / Stage Name' : 'Your full name'}
                    value={form.name}
                    onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  />
                </div>
                {errors.name && <span className="form-error">{errors.name}</span>}
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Phone (Optional)</label>
                <div style={{ position: 'relative' }}>
                  <Phone size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input
                    className="form-input"
                    style={{ paddingLeft: '2.5rem' }}
                    type="tel"
                    placeholder="+91-XXXXXXXXXX"
                    value={form.phone}
                    onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            {/* Full-Width Email Address */}
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Email Address</label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input
                  className="form-input"
                  style={{ paddingLeft: '2.5rem', width: '100%', borderColor: errors.email ? '#ef4444' : undefined }}
                  type="text"
                  inputMode="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck="false"
                  data-lpignore="true"
                />
              </div>
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            {/* Spacious City Picker Row */}
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <CityPicker
                label="City"
                value={form.city}
                onChange={(cityVal) => setForm(p => ({ ...p, city: cityVal }))}
                emptyLabel="Select your city (or type custom)"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', marginBottom: '0.35rem' }}>
              <label className="form-label" style={{ margin: 0, fontWeight: 700 }}>Security & Password</label>
              <button
                type="button"
                onClick={generateStrongPassword}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#4285F4',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: 0,
                }}
              >
                Suggest Strong Unique Password
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '0.75rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input
                    className="form-input"
                    style={{ paddingLeft: '2.5rem', paddingRight: '2.5rem', borderColor: errors.password ? '#ef4444' : undefined, WebkitTextSecurity: showPwd ? 'none' : 'disc' }}
                    type="text"
                    placeholder="Strong password"
                    value={form.password}
                    onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck="false"
                    data-lpignore="true"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(!showPwd)}
                    style={{ position: 'absolute', right: '0.875rem', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                  >
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && <span className="form-error">{errors.password}</span>}
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Confirm Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input
                    className="form-input"
                    style={{ paddingLeft: '2.5rem', borderColor: errors.confirmPassword ? '#ef4444' : undefined, WebkitTextSecurity: showPwd ? 'none' : 'disc' }}
                    type="text"
                    placeholder="Repeat password"
                    value={form.confirmPassword}
                    onChange={e => setForm(p => ({ ...p, confirmPassword: e.target.value }))}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck="false"
                    data-lpignore="true"
                  />
                </div>
                {errors.confirmPassword && <span className="form-error">{errors.confirmPassword}</span>}
              </div>
            </div>

            {/* Password strength criteria checklist */}
            <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '0.65rem 0.85rem', marginBottom: '1.25rem', fontSize: '0.72rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ color: hasLength ? '#10b981' : 'var(--text-muted)', fontWeight: hasLength ? 700 : 400 }}>
                {hasLength ? '✓' : '○'} 8+ chars
              </span>
              <span style={{ color: hasUpper ? '#10b981' : 'var(--text-muted)', fontWeight: hasUpper ? 700 : 400 }}>
                {hasUpper ? '✓' : '○'} Uppercase (A-Z)
              </span>
              <span style={{ color: hasLower ? '#10b981' : 'var(--text-muted)', fontWeight: hasLower ? 700 : 400 }}>
                {hasLower ? '✓' : '○'} Lowercase (a-z)
              </span>
              <span style={{ color: hasNumber ? '#10b981' : 'var(--text-muted)', fontWeight: hasNumber ? 700 : 400 }}>
                {hasNumber ? '✓' : '○'} Number (0-9)
              </span>
              <span style={{ color: hasSymbol ? '#10b981' : 'var(--text-muted)', fontWeight: hasSymbol ? 700 : 400 }}>
                {hasSymbol ? '✓' : '○'} Symbol / Underscore (@, #, _, !)
              </span>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              className="btn btn-primary btn-full btn-lg"
              disabled={loading}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
            >
              {loading ? (
                <>Creating Account...</>
              ) : (
                <>
                  <Sparkles size={16} />
                  Create {form.role === 'artist' ? (form.artistTier === 'established' ? 'Established Artist' : 'Emerging Artist') : form.role === 'manager' ? 'Agency / Manager' : 'Customer'} Account
                </>
              )}
            </button>
          </div>

          <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            Already have an account? <Link to="/login" style={{ color: '#4285F4', fontWeight: 600 }}>Sign in</Link>
          </p>
          <p style={{ textAlign: 'center', marginTop: '0.75rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            By creating an account, you agree to our Terms of Service and Anti-Impersonation Guidelines.
          </p>
        </div>

        <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            <ArrowLeft size={14} /> Back to Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
