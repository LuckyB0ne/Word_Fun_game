// VISUALS v2 — глубокий редактор аватара и флаг со слоями-формами.
// avatar: {gender, body(0..100), skin, hair, hairColor, eyes, eyeColor, ears, nose, mouth,
//          facialHair, features:{freckles,mole,wrinkles,scar,blush,dimples},
//          top, topColor, bottom, bottomColor, hat, hatColor, glasses, glassesColor,
//          earrings, necklace, necklaceColor}
// flag:   {bg, layers:[{shape,color,x(%),y(%),size(%),rot}]}

export const GENDERS = [{ id: 'm', label: 'Мужчина' }, { id: 'f', label: 'Женщина' }];
export const SKINS = ['#ffd9b3', '#f2b98a', '#d99a63', '#a86b3f', '#7a4a2b', '#ffe9d6', '#f7cdb0', '#5f3820'];
export const HAIR_STYLES = [
  { id: 'short', label: 'Короткая' }, { id: 'spiky', label: 'Ёжик' }, { id: 'long', label: 'Длинные' },
  { id: 'bun', label: 'Пучок' }, { id: 'ponytail', label: 'Хвост' }, { id: 'mohawk', label: 'Ирокез' },
  { id: 'curly', label: 'Кудри' }, { id: 'bald', label: 'Лысый' },
];
export const HAIR_COLORS = ['#2b211c', '#574034', '#a9743f', '#e4c07a', '#c9c9c9', '#d94f3d', '#3d6bd6', '#57a773', '#e06bb4'];
export const EYE_STYLES = [
  { id: 'round', label: 'Обычные' }, { id: 'happy', label: 'Радостные' }, { id: 'angry', label: 'Сердитые' },
  { id: 'sleepy', label: 'Сонные' }, { id: 'wink', label: 'Подмигивает' }, { id: 'hearts', label: 'Влюблённые' },
];
export const EYE_COLORS = ['#3b2b20', '#5b7d3a', '#3a6fd6', '#7a5c2e', '#8a8d93'];
export const EAR_STYLES = [{ id: 'normal', label: 'Обычные' }, { id: 'big', label: 'Большие' }, { id: 'pointy', label: 'Острые' }, { id: 'round', label: 'Круглые' }];
export const NOSE_STYLES = [{ id: 'small', label: 'Маленький' }, { id: 'normal', label: 'Обычный' }, { id: 'big', label: 'Большой' }, { id: 'pointy', label: 'Острый' }];
export const MOUTH_STYLES = [
  { id: 'smile', label: 'Улыбка' }, { id: 'flat', label: 'Прямой' }, { id: 'open', label: 'Открытый' },
  { id: 'angry', label: 'Недовольный' }, { id: 'smirk', label: 'Хитрый' }, { id: 'surprised', label: 'Удивление' },
];
export const FACIAL_HAIR = [{ id: 'none', label: 'Нет' }, { id: 'mustache', label: 'Усы' }, { id: 'beard', label: 'Борода' }, { id: 'goatee', label: 'Бородка' }, { id: 'stubble', label: 'Щетина' }];
export const FEATURES = [
  { id: 'freckles', label: 'Веснушки' }, { id: 'mole', label: 'Родинка' }, { id: 'wrinkles', label: 'Морщины' },
  { id: 'scar', label: 'Шрам' }, { id: 'blush', label: 'Румянец' }, { id: 'dimples', label: 'Ямочки' },
];
export const TOP_STYLES = [
  { id: 'tee', label: 'Футболка' }, { id: 'shirt', label: 'Рубашка' }, { id: 'suit', label: 'Костюм' },
  { id: 'hoodie', label: 'Худи' }, { id: 'jacket', label: 'Пиджак' }, { id: 'dress', label: 'Платье' }, { id: 'sweater', label: 'Свитер' },
];
export const TOP_COLORS = ['#34404e', '#ecf0f1', '#7b1e26', '#1f5fa8', '#2e8b57', '#8e44ad', '#d97706', '#111827', '#e06bb4'];
export const BOTTOM_STYLES = [{ id: 'pants', label: 'Брюки' }, { id: 'jeans', label: 'Джинсы' }, { id: 'skirt', label: 'Юбка' }, { id: 'shorts', label: 'Шорты' }];
export const BOTTOM_COLORS = ['#26384a', '#3a5a8c', '#5b4a3a', '#7b1e26', '#222222', '#8a8f98'];
export const HAT_STYLES = [{ id: 'none', label: 'Без шапки' }, { id: 'cap', label: 'Кепка' }, { id: 'fedora', label: 'Шляпа' }, { id: 'beret', label: 'Берет' }, { id: 'party', label: 'Колпак' }];
export const HAT_COLORS = ['#243447', '#c0392b', '#2e8b57', '#7b1e26', '#d97706', '#8e44ad'];
export const GLASSES_STYLES = [{ id: 'none', label: 'Без очков' }, { id: 'round', label: 'Круглые' }, { id: 'square', label: 'Квадратные' }, { id: 'sunglasses', label: 'Солнечные' }];
export const GLASSES_COLORS = ['#111111', '#7a4a21', '#c0392b', '#1f5fa8'];
export const EARRING_STYLES = [{ id: 'none', label: 'Нет' }, { id: 'gold', label: 'Золотые' }, { id: 'pearl', label: 'Жемчуг' }, { id: 'hoop', label: 'Кольца' }];
export const NECK_STYLES = [{ id: 'none', label: 'Нет' }, { id: 'chain', label: 'Цепочка' }, { id: 'tie', label: 'Галстук' }, { id: 'scarf', label: 'Шарф' }];
export const NECK_COLORS = ['#f6c343', '#c0c6ce', '#c0392b', '#1f5fa8', '#2e8b57'];

export const DEFAULT_AVATAR = {
  gender: 'm', body: 45, skin: SKINS[0],
  hair: 'short', hairColor: HAIR_COLORS[0],
  eyes: 'angry', eyeColor: EYE_COLORS[0], ears: 'normal', nose: 'normal', mouth: 'flat',
  facialHair: 'none',
  features: { freckles: false, mole: false, wrinkles: false, scar: false, blush: false, dimples: false },
  top: 'tee', topColor: TOP_COLORS[0], bottom: 'pants', bottomColor: BOTTOM_COLORS[0],
  hat: 'none', hatColor: HAT_COLORS[0], glasses: 'none', glassesColor: GLASSES_COLORS[0],
  earrings: 'none', necklace: 'none', necklaceColor: NECK_COLORS[0],
};
export const DEFAULT_FLAG = {
  bg: '#2e8bda',
  layers: [
    { shape: 'stripH', color: '#2e8bda', x: 50, y: 17, size: 34, rot: 0 },
    { shape: 'stripH', color: '#ffffff', x: 50, y: 50, size: 34, rot: 0 },
    { shape: 'stripH', color: '#e74c3c', x: 50, y: 83, size: 34, rot: 0 },
    { shape: 'star', color: '#ffd23f', x: 50, y: 50, size: 40, rot: 0 },
  ],
};

const idList = (arr) => arr.map((x) => x.id);
export function sanitizeAvatar(a) {
  const d = { ...DEFAULT_AVATAR, ...(a || {}) };
  const feat = { ...DEFAULT_AVATAR.features, ...(a?.features || {}) };
  const pickId = (v, arr, fb) => (idList(arr).includes(v) ? v : fb);
  const col = (v, arr, fb) => (arr.includes(v) ? v : fb);
  const anyHex = (v, fb) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : fb);
  return {
    gender: d.gender === 'f' ? 'f' : 'm',
    body: Math.max(0, Math.min(100, Math.round(Number(d.body) || 45))),
    skin: anyHex(d.skin, DEFAULT_AVATAR.skin),
    hair: pickId(d.hair, HAIR_STYLES, 'short'), hairColor: anyHex(d.hairColor, HAIR_COLORS[0]),
    eyes: pickId(d.eyes, EYE_STYLES, 'angry'), eyeColor: anyHex(d.eyeColor, EYE_COLORS[0]),
    ears: pickId(d.ears, EAR_STYLES, 'normal'), nose: pickId(d.nose, NOSE_STYLES, 'normal'), mouth: pickId(d.mouth, MOUTH_STYLES, 'flat'),
    facialHair: pickId(d.facialHair, FACIAL_HAIR, 'none'),
    features: Object.fromEntries(FEATURES.map((f) => [f.id, !!feat[f.id]])),
    top: pickId(d.top, TOP_STYLES, 'tee'), topColor: anyHex(d.topColor, TOP_COLORS[0]),
    bottom: pickId(d.bottom, BOTTOM_STYLES, 'pants'), bottomColor: anyHex(d.bottomColor, BOTTOM_COLORS[0]),
    hat: pickId(d.hat, HAT_STYLES, 'none'), hatColor: anyHex(d.hatColor, HAT_COLORS[0]),
    glasses: pickId(d.glasses, GLASSES_STYLES, 'none'), glassesColor: anyHex(d.glassesColor, GLASSES_COLORS[0]),
    earrings: pickId(d.earrings, EARRING_STYLES, 'none'),
    necklace: pickId(d.necklace, NECK_STYLES, 'none'), necklaceColor: anyHex(d.necklaceColor, NECK_COLORS[0]),
  };
}

export const FLAG_SHAPES = [
  { id: 'stripH', label: 'Полоса ⇄', icon: '▬' }, { id: 'stripV', label: 'Полоса ⇅', icon: '▮' },
  { id: 'rect', label: 'Прямоугольник', icon: '▬' }, { id: 'square', label: 'Квадрат', icon: '⬜' },
  { id: 'circle', label: 'Круг', icon: '●' }, { id: 'star', label: 'Звезда', icon: '★' },
  { id: 'crescent', label: 'Полумесяц', icon: '☾' }, { id: 'drop', label: 'Капля', icon: '💧' },
  { id: 'semicircle', label: 'Полукруг', icon: '◒' }, { id: 'plus', label: 'Плюс / крест', icon: '✚' },
];
const FLAG_SHAPE_IDS = FLAG_SHAPES.map((s) => s.id);
export function sanitizeFlag(f) {
  const d = f || {};
  const rawLayers = d.layers === undefined ? DEFAULT_FLAG.layers : (Array.isArray(d.layers) ? d.layers : Object.values(d.layers || {}));
  const layers = rawLayers.slice(0, 24).map((l) => ({
    shape: FLAG_SHAPE_IDS.includes(l.shape) ? l.shape : 'square',
    color: /^#[0-9a-f]{6}$/i.test(l.color || '') ? l.color : '#ffffff',
    x: Math.max(-20, Math.min(120, Number(l.x) || 50)),
    y: Math.max(-20, Math.min(120, Number(l.y) || 50)),
    size: Math.max(4, Math.min(160, Number(l.size) || 40)),
    rot: Math.max(-180, Math.min(180, Number(l.rot) || 0)),
  }));
  return { bg: /^#[0-9a-f]{6}$/i.test(d.bg || '') ? d.bg : DEFAULT_FLAG.bg, layers };
}

function starPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push((cx + Math.cos(a) * rad).toFixed(1) + ',' + (cy + Math.sin(a) * rad).toFixed(1));
  }
  return pts.join(' ');
}

let flagUid = 0;
function layerSvg(l, uidN) {
  const cx = (l.x / 100) * 90, cy = (l.y / 100) * 60, s = (l.size / 100) * 90;
  const col = l.color;
  let shape = '';
  switch (l.shape) {
    case 'stripH': shape = `<rect x="0" y="${cy - s * 0.3}" width="90" height="${s * 0.6}" fill="${col}"/>`; break;
    case 'stripV': shape = `<rect x="${cx - s * 0.3}" y="0" width="${s * 0.6}" height="60" fill="${col}"/>`; break;
    case 'rect': shape = `<rect x="${cx - s * 0.45}" y="${cy - s * 0.3}" width="${s * 0.9}" height="${s * 0.6}" fill="${col}"/>`; break;
    case 'square': shape = `<rect x="${cx - s * 0.3}" y="${cy - s * 0.3}" width="${s * 0.6}" height="${s * 0.6}" fill="${col}"/>`; break;
    case 'circle': shape = `<circle cx="${cx}" cy="${cy}" r="${s * 0.3}" fill="${col}"/>`; break;
    case 'star': shape = `<polygon points="${starPoints(cx, cy, s * 0.32)}" fill="${col}"/>`; break;
    case 'crescent': shape = `<mask id="fm${uidN}"><circle cx="${cx}" cy="${cy}" r="${s * 0.3}" fill="#fff"/><circle cx="${cx + s * 0.13}" cy="${cy - s * 0.04}" r="${s * 0.24}" fill="#000"/></mask><circle cx="${cx}" cy="${cy}" r="${s * 0.3}" fill="${col}" mask="url(#fm${uidN})"/>`; break;
    case 'drop': shape = `<path d="M ${cx} ${cy - s * 0.35} C ${cx + s * 0.22} ${cy - s * 0.05} ${cx + s * 0.28} ${cy + s * 0.18} ${cx} ${cy + s * 0.3} C ${cx - s * 0.28} ${cy + s * 0.18} ${cx - s * 0.22} ${cy - s * 0.05} ${cx} ${cy - s * 0.35}Z" fill="${col}"/>`; break;
    case 'semicircle': shape = `<path d="M ${cx - s * 0.3} ${cy} A ${s * 0.3} ${s * 0.3} 0 0 1 ${cx + s * 0.3} ${cy} Z" fill="${col}"/>`; break;
    case 'plus': {
      const r = s * 0.32, w = s * 0.11;
      shape = `<polygon points="${cx - w},${cy - r} ${cx + w},${cy - r} ${cx + w},${cy - w} ${cx + r},${cy - w} ${cx + r},${cy + w} ${cx + w},${cy + w} ${cx + w},${cy + r} ${cx - w},${cy + r} ${cx - w},${cy + w} ${cx - r},${cy + w} ${cx - r},${cy - w} ${cx - w},${cy - w}" fill="${col}"/>`;
      break;
    }
    default: shape = `<rect x="${cx - 10}" y="${cy - 8}" width="20" height="16" fill="${col}"/>`;
  }
  return `<g transform="rotate(${l.rot || 0} ${cx} ${cy})">${shape}</g>`;
}

export function flagSvg(flag, cls = '') {
  const f = sanitizeFlag(flag);
  const n = ++flagUid;
  return `<svg class="flag-svg ${cls}" viewBox="0 0 90 60" role="img" aria-label="Флаг"><clipPath id="fc${n}"><rect width="90" height="60"/></clipPath><rect width="90" height="60" fill="${f.bg}"/><g clip-path="url(#fc${n})">${f.layers.map((l) => layerSvg(l, n + Math.floor(Math.random() * 100000))).join('')}</g></svg>`;
}

function hairBack(c) {
  if (c.hair === 'long') return `<rect x="38" y="34" width="20" height="104" rx="10" fill="${c.hairColor}"/><rect x="142" y="34" width="20" height="104" rx="10" fill="${c.hairColor}"/>`;
  if (c.hair === 'ponytail') return `<path d="M138 38 Q168 60 156 118 Q148 136 138 122 Q146 84 130 54Z" fill="${c.hairColor}"/>`;
  return '';
}
function hairTop(c) {
  const col = c.hairColor;
  switch (c.hair) {
    case 'spiky': return `<polygon points="58,54 66,26 78,46 90,22 102,44 114,24 126,46 138,32 140,62 56,62" fill="${col}"/>`;
    case 'mohawk': return `<path d="M86 58 L100 12 L114 58 Q100 44 86 58Z" fill="${col}"/>`;
    case 'bun': return `<circle cx="100" cy="24" r="16" fill="${col}"/><path d="M54 64 Q100 16 146 64 Q144 40 100 38 Q56 40 54 64Z" fill="${col}"/>`;
    case 'ponytail': return `<path d="M54 64 Q100 16 146 64 Q144 40 100 38 Q56 40 54 64Z" fill="${col}"/><circle cx="138" cy="42" r="8" fill="#e63946"/>`;
    case 'curly': return `<g fill="${col}"><circle cx="64" cy="52" r="14"/><circle cx="86" cy="40" r="15"/><circle cx="110" cy="38" r="15"/><circle cx="132" cy="50" r="14"/><circle cx="76" cy="58" r="12"/><circle cx="122" cy="58" r="12"/></g>`;
    case 'bald': return `<ellipse cx="82" cy="42" rx="14" ry="7" fill="#fff" opacity=".35"/>`;
    case 'long': return `<path d="M52 70 Q100 12 148 70 Q146 38 100 36 Q54 38 52 70Z" fill="${col}"/>`;
    default: return `<path d="M54 64 Q96 12 146 64 Q140 36 100 40 Q60 36 54 64Z" fill="${col}"/>`;
  }
}
function earsSvg(c, hx, rx) {
  const y = 88;
  const L = hx - rx, R = hx + rx;
  const skin = c.skin;
  let e = '';
  if (c.ears === 'big') e = `<circle cx="${L}" cy="${y}" r="13" fill="${skin}"/><circle cx="${R}" cy="${y}" r="13" fill="${skin}"/><circle cx="${L}" cy="${y}" r="6" fill="#000" opacity=".12"/><circle cx="${R}" cy="${y}" r="6" fill="#000" opacity=".12"/>`;
  else if (c.ears === 'pointy') e = `<polygon points="${L - 2},${y + 6} ${L - 16},${y - 10} ${L + 4},${y - 8}" fill="${skin}"/><polygon points="${R + 2},${y + 6} ${R + 16},${y - 10} ${R - 4},${y - 8}" fill="${skin}"/>`;
  else if (c.ears === 'round') e = `<circle cx="${L}" cy="${y}" r="10" fill="${skin}"/><circle cx="${R}" cy="${y}" r="10" fill="${skin}"/>`;
  else e = `<circle cx="${L}" cy="${y}" r="8" fill="${skin}"/><circle cx="${R}" cy="${y}" r="8" fill="${skin}"/>`;
  if (c.earrings !== 'none') {
    const ey = y + 10;
    if (c.earrings === 'hoop') e += `<circle cx="${L}" cy="${ey + 6}" r="6" fill="none" stroke="#f6c343" stroke-width="3"/><circle cx="${R}" cy="${ey + 6}" r="6" fill="none" stroke="#f6c343" stroke-width="3"/>`;
    else { const col = c.earrings === 'pearl' ? '#fff' : '#f6c343'; e += `<circle cx="${L}" cy="${ey}" r="4.5" fill="${col}"/><circle cx="${R}" cy="${ey}" r="4.5" fill="${col}"/>`; }
  }
  return e;
}
function faceFeatures(c) {
  let s = '', ey = 84;
  if (c.eyes === 'happy') s += `<path d="M72 86 Q80 76 88 86" stroke="#2b211c" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M112 86 Q120 76 128 86" stroke="#2b211c" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
  else if (c.eyes === 'sleepy') s += `<path d="M72 84 L88 84" stroke="#2b211c" stroke-width="4.5" stroke-linecap="round"/><path d="M112 84 L128 84" stroke="#2b211c" stroke-width="4.5" stroke-linecap="round"/>`;
  else if (c.eyes === 'wink') s += `<circle cx="80" cy="${ey}" r="5" fill="${c.eyeColor}"/><path d="M112 84 L128 84" stroke="#2b211c" stroke-width="4.5" stroke-linecap="round"/>`;
  else if (c.eyes === 'hearts') s += `<text x="80" y="90" text-anchor="middle" font-size="15">❤️</text><text x="120" y="90" text-anchor="middle" font-size="15">❤️</text>`;
  else s += `<circle cx="80" cy="${ey}" r="5.2" fill="${c.eyeColor}"/><circle cx="120" cy="${ey}" r="5.2" fill="${c.eyeColor}"/><circle cx="82" cy="${ey - 2}" r="1.8" fill="#fff"/><circle cx="122" cy="${ey - 2}" r="1.8" fill="#fff"/>`;
  if (c.eyes === 'angry' || c.mouth === 'angry') s += `<path d="M68 70 L96 78" stroke="#2b211c" stroke-width="5" stroke-linecap="round"/><path d="M132 70 L104 78" stroke="#2b211c" stroke-width="5" stroke-linecap="round"/>`;
  else if (c.mouth === 'surprised') s += `<path d="M70 72 Q82 66 94 72" stroke="#2b211c" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M106 72 Q118 66 130 72" stroke="#2b211c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  else s += `<path d="M70 72 L94 72" stroke="#2b211c" stroke-width="4" stroke-linecap="round"/><path d="M106 72 L130 72" stroke="#2b211c" stroke-width="4" stroke-linecap="round"/>`;
  // нос
  if (c.nose === 'small') s += `<path d="M100 94 Q104 100 100 103" stroke="#b97708" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  else if (c.nose === 'big') s += `<ellipse cx="100" cy="100" rx="8" ry="10" fill="#000" opacity=".08"/><path d="M96 94 Q104 104 98 108" stroke="#b97708" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  else if (c.nose === 'pointy') s += `<polygon points="100,88 108,104 96,104" fill="#000" opacity=".1"/><path d="M100 88 L106 102" stroke="#b97708" stroke-width="3" stroke-linecap="round"/>`;
  else s += `<path d="M100 90 Q105 100 99 104" stroke="#b97708" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  // рот
  if (c.mouth === 'smile') s += `<path d="M84 110 Q100 124 116 110" stroke="#2b211c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  else if (c.mouth === 'open') s += `<ellipse cx="100" cy="114" rx="10" ry="8" fill="#7a3b2e"/><ellipse cx="100" cy="118" rx="6" ry="3.5" fill="#e58a8a"/>`;
  else if (c.mouth === 'angry') s += `<path d="M88 116 Q100 108 112 116" stroke="#2b211c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  else if (c.mouth === 'smirk') s += `<path d="M86 112 Q104 118 116 106" stroke="#2b211c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  else if (c.mouth === 'surprised') s += `<circle cx="100" cy="114" r="6" fill="#7a3b2e"/>`;
  else s += `<path d="M90 112 Q100 116 110 112" stroke="#2b211c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  // растительность
  const hc = c.hairColor;
  if (c.facialHair === 'mustache') s += `<path d="M100 104 Q82 95 70 104 Q84 115 100 108 Q116 115 130 104 Q118 95 100 104Z" fill="${hc}"/>`;
  else if (c.facialHair === 'beard') s += `<path d="M60 92 Q58 142 100 144 Q142 142 140 92 Q130 124 100 126 Q70 124 60 92Z" fill="${hc}" opacity=".92"/>`;
  else if (c.facialHair === 'goatee') s += `<path d="M86 116 Q100 148 114 116 Q100 126 86 116Z" fill="${hc}"/>`;
  else if (c.facialHair === 'stubble') s += `<path d="M66 104 Q100 134 134 104 Q128 128 100 130 Q72 128 66 104Z" fill="${hc}" opacity=".35"/>`;
  // особенности накладываются
  const f = c.features || {};
  if (f.freckles) s += `<g fill="#b97708" opacity=".7"><circle cx="74" cy="100" r="2"/><circle cx="82" cy="104" r="1.6"/><circle cx="118" cy="104" r="1.6"/><circle cx="126" cy="100" r="2"/><circle cx="92" cy="98" r="1.4"/><circle cx="108" cy="98" r="1.4"/></g>`;
  if (f.mole) s += `<circle cx="118" cy="112" r="3" fill="#4a2f1d"/>`;
  if (f.wrinkles) s += `<path d="M74 62 Q100 54 126 62" stroke="#8a6a4a" stroke-width="2.5" fill="none" opacity=".7"/><path d="M80 68 Q100 62 120 68" stroke="#8a6a4a" stroke-width="2" fill="none" opacity=".5"/>`;
  if (f.scar) s += `<path d="M122 96 L130 112" stroke="#c07856" stroke-width="3.5" stroke-linecap="round"/><path d="M124 102 L129 108" stroke="#c07856" stroke-width="2"/>`;
  if (f.blush) s += `<ellipse cx="68" cy="102" rx="9" ry="5" fill="#ff9d9d" opacity=".55"/><ellipse cx="132" cy="102" rx="9" ry="5" fill="#ff9d9d" opacity=".55"/>`;
  if (f.dimples) s += `<path d="M80 108 Q76 114 80 118" stroke="#b97708" stroke-width="2.5" fill="none"/><path d="M120 108 Q124 114 120 118" stroke="#b97708" stroke-width="2.5" fill="none"/>`;
  // очки поверх
  if (c.glasses === 'round') s += `<g fill="none" stroke="${c.glassesColor}" stroke-width="3.5"><circle cx="80" cy="${ey}" r="13"/><circle cx="120" cy="${ey}" r="13"/><path d="M93 84 L107 84"/></g>`;
  else if (c.glasses === 'square') s += `<g fill="none" stroke="${c.glassesColor}" stroke-width="3.5"><rect x="66" y="72" width="28" height="20" rx="4"/><rect x="106" y="72" width="28" height="20" rx="4"/><path d="M94 80 L106 80"/></g>`;
  else if (c.glasses === 'sunglasses') s += `<g><rect x="65" y="73" width="29" height="17" rx="6" fill="#111"/><rect x="106" y="73" width="29" height="17" rx="6" fill="#111"/><rect x="94" y="79" width="12" height="4" fill="#111"/></g>`;
  return s;
}
function bodySvg(c) {
  const bw = 30 + (c.body / 100) * 24; // полуширина торса
  const L = 100 - bw, R = 100 + bw;
  let s = '';
  // ноги / низ
  if (c.top === 'dress') {
    s += `<path d="M ${L} 150 L ${R} 150 L ${R + 16} 258 L ${L - 16} 258Z" fill="${c.topColor}"/><path d="M ${100 - bw * 0.45} 256 L ${100 - bw * 0.2} 256 L ${100 - bw * 0.2} 288 L ${100 - bw * 0.45} 288Z" fill="${c.skin}"/><path d="M ${100 + bw * 0.2} 256 L ${100 + bw * 0.45} 256 L ${100 + bw * 0.45} 288 L ${100 + bw * 0.2} 288Z" fill="${c.skin}"/>`;
  } else if (c.bottom === 'skirt') {
    s += `<path d="M ${L + 4} 222 L ${R - 4} 222 L ${R + 14} 268 L ${L - 14} 268Z" fill="${c.bottomColor}"/><path d="M ${100 - bw * 0.4} 266 L ${100 - bw * 0.15} 266 L ${100 - bw * 0.15} 288 L ${100 - bw * 0.4} 288Z" fill="${c.skin}"/><path d="M ${100 + bw * 0.15} 266 L ${100 + bw * 0.4} 266 L ${100 + bw * 0.4} 288 L ${100 + bw * 0.15} 288Z" fill="${c.skin}"/>`;
  } else if (c.bottom === 'shorts') {
    s += `<path d="M ${L + 2} 220 L ${R - 2} 220 L ${R - 4} 262 L ${100 + 4} 262 L ${100} 238 L ${100 - 4} 262 L ${L + 4} 262Z" fill="${c.bottomColor}"/><path d="M ${100 - bw * 0.42} 260 L ${100 - 5} 260 L ${100 - 5} 290 L ${100 - bw * 0.42} 290Z" fill="${c.skin}"/><path d="M ${100 + 5} 260 L ${100 + bw * 0.42} 260 L ${100 + bw * 0.42} 290 L ${100 + 5} 290Z" fill="${c.skin}"/>`;
  } else {
    s += `<path d="M ${L + 2} 220 L ${R - 2} 220 L ${R - 6} 292 L ${100 + 5} 292 L ${100} 248 L ${100 - 5} 292 L ${L + 6} 292Z" fill="${c.bottomColor}"/>`;
  }
  s += `<ellipse cx="${100 - bw * 0.3}" cy="294" rx="13" ry="6" fill="#26384a"/><ellipse cx="${100 + bw * 0.3}" cy="294" rx="13" ry="6" fill="#26384a"/>`;
  // торс
  const torsoBottom = c.top === 'dress' ? 262 : 236;
  s += `<path d="M ${L} 138 L ${R} 138 L ${R + 2} ${torsoBottom} L ${L - 2} ${torsoBottom}Z" fill="${c.topColor}"/>`;
  s += `<path d="M ${L} 140 L ${L - 26} 182 L ${L - 10} 196 L ${L + 18} 168Z" fill="${c.topColor}"/><path d="M ${R} 140 L ${R + 26} 182 L ${R + 10} 196 L ${R - 18} 168Z" fill="${c.topColor}"/>`;
  if (c.top === 'shirt') s += `<path d="M90 140 L100 156 L110 140 L110 ${torsoBottom} L90 ${torsoBottom}Z" fill="#fff" opacity=".28"/><circle cx="100" cy="182" r="3" fill="#fff"/><circle cx="100" cy="200" r="3" fill="#fff"/><circle cx="100" cy="218" r="3" fill="#fff"/>`;
  if (c.top === 'suit') s += `<polygon points="86,136 100,170 114,136 104,134 96,134" fill="#f8fafc"/><path d="M82 136 L96 190 L88 ${torsoBottom} L58 ${torsoBottom}Z" fill="#000" opacity=".14"/><path d="M118 136 L104 190 L112 ${torsoBottom} L142 ${torsoBottom}Z" fill="#000" opacity=".14"/>`;
  if (c.top === 'hoodie') s += `<path d="M72 140 Q100 120 128 140 L120 158 Q100 146 80 158Z" fill="#000" opacity=".22"/><rect x="80" y="196" width="40" height="24" rx="7" fill="#000" opacity=".16"/>`;
  if (c.top === 'jacket') s += `<polygon points="88,136 100,182 112,136 100,150" fill="#000" opacity=".25"/>`;
  // шея и аксессуар на шее
  s += `<rect x="86" y="112" width="28" height="30" rx="10" fill="${c.skin}"/>`;
  if (c.necklace === 'chain') s += `<path d="M78 138 Q100 160 122 138" stroke="${c.necklaceColor}" stroke-width="4" fill="none"/>`;
  if (c.necklace === 'tie') s += `<polygon points="95,140 105,140 103,162 101,196 99,196 97,162" fill="${c.necklaceColor}"/>`;
  if (c.necklace === 'scarf') s += `<rect x="76" y="130" width="48" height="15" rx="7" fill="${c.necklaceColor}"/><rect x="108" y="142" width="13" height="30" rx="6" fill="${c.necklaceColor}"/>`;
  return s;
}
function hatSvg(c) {
  if (c.hat === 'cap') return `<path d="M62 44 Q100 12 138 44 L138 52 L62 52Z" fill="${c.hatColor}"/><path d="M104 48 Q146 50 152 60 L104 60Z" fill="${c.hatColor}"/>`;
  if (c.hat === 'fedora') return `<ellipse cx="100" cy="50" rx="54" ry="11" fill="${c.hatColor}"/><rect x="74" y="16" width="52" height="36" rx="9" fill="${c.hatColor}"/><rect x="74" y="40" width="52" height="8" fill="#111827"/>`;
  if (c.hat === 'beret') return `<ellipse cx="104" cy="38" rx="44" ry="17" fill="${c.hatColor}"/><rect x="100" y="16" width="7" height="12" rx="3" fill="${c.hatColor}"/>`;
  if (c.hat === 'party') return `<polygon points="100,2 122,48 78,48" fill="${c.hatColor}"/><circle cx="100" cy="6" r="8" fill="#fff"/>`;
  return '';
}
export function crownSvg(crown) {
  if (!crown) return '';
  const color = crown.color || '#f6c343';
  const gemColor = crown.gemColor || '#e63946';
  const gem = (cx, cy, r) => crown.gem === 'none' ? '' : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${gemColor}" stroke="#fff" stroke-width="1.2"/>`;
  if (crown.form === 'spiky') return `<g><polygon points="62,46 66,14 80,34 92,8 104,32 116,12 126,36 138,22 138,48" fill="${color}" stroke="#8a5a00" stroke-width="3"/><rect x="62" y="44" width="76" height="11" rx="5" fill="${color}" stroke="#8a5a00" stroke-width="3"/>${gem(100, 34, 6)}${gem(76, 40, 4.5)}${gem(124, 40, 4.5)}</g>`;
  if (crown.form === 'round') return `<g><rect x="64" y="34" width="72" height="24" rx="12" fill="${color}" stroke="#8a5a00" stroke-width="3"/><circle cx="78" cy="30" r="8" fill="${color}" stroke="#8a5a00" stroke-width="2.5"/><circle cx="100" cy="24" r="9" fill="${color}" stroke="#8a5a00" stroke-width="2.5"/><circle cx="122" cy="30" r="8" fill="${color}" stroke="#8a5a00" stroke-width="2.5"/>${gem(100, 46, 6)}${gem(80, 46, 4.5)}${gem(120, 46, 4.5)}</g>`;
  if (crown.form === 'tall') return `<g><rect x="68" y="4" width="64" height="52" rx="8" fill="${color}" stroke="#8a5a00" stroke-width="3"/><rect x="68" y="42" width="64" height="12" rx="6" fill="${color}" stroke="#8a5a00" stroke-width="3"/>${gem(100, 24, 7)}${gem(82, 34, 4.5)}${gem(118, 34, 4.5)}</g>`;
  return `<g><polygon points="62,46 70,16 86,36 100,10 114,36 130,16 138,46" fill="${color}" stroke="#8a5a00" stroke-width="3"/><rect x="62" y="44" width="76" height="11" rx="5" fill="${color}" stroke="#8a5a00" stroke-width="3"/><circle cx="100" cy="34" r="6" fill="${gemColor}" stroke="#fff" stroke-width="1.2"/>${gem(76, 42, 4)}${gem(124, 42, 4)}</g>`;
}

export function avatarSvg(cfg, crown = null, cls = '') {
  const c = sanitizeAvatar(cfg);
  const headRx = 40 + (c.body / 100) * 7;
  return `<svg class="avatar-svg ${cls}" viewBox="0 0 200 310" role="img" aria-label="Правитель">
    ${hairBack(c)}
    ${bodySvg(c)}
    ${earsSvg(c, 100, headRx)}
    <ellipse cx="100" cy="86" rx="${headRx}" ry="50" fill="${c.skin}"/>
    ${faceFeatures(c)}
    ${crown ? crownSvg(crown) : hatSvg(c)}
    ${crown ? '' : hairTop(c)}
  </svg>`;
}
export function crownForCountry(country) {
  if (!country || country.gov !== 'monarchy') return null;
  const gc = country.govCustom || {};
  const gem = (gc.gemColor || '');
  return { form: gc.crownForm || 'classic', color: gc.crownColor || '#f6c343', gem: gc.gem || 'ruby', gemColor: gem || undefined };
}
