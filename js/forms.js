// Druki USK2 1:1 z oryginalnych wzorów Kadr: tło = wzór (img/forms/*.png, z scripts/forms.py), na nim tylko dane
// w zmierzonych komórkach (js/forms-geo.js, mm na stronie A4). Czcionka „Wzory Sans” (= Carlito, przycięta; OFL) = metrycznie Calibri (jak we wzorach).
// Zacienienie weekendów/świąt: kolor z Excela „Pomarańczowy, Akcent 6, ciemniejszy 25%” (#E46C0A), mnożony z tłem (linie zostają).
import { GEO } from './forms-geo.js';
import { buildTimesheet, buildAttendance, hm } from './timesheet.js';

const DPMM = 300 / 25.4; // rozdzielczość rysowania: 300 dpi
const W = Math.round(210 * DPMM);
const H = Math.round(297 * DPMM);
const PT = 25.4 / 72; // 1 pt w mm
const SHADE = '#E46C0A';
const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
// Skala wydruku z Excela: karta 88% (pageSetup scale), lista „dopasuj do strony” – z wysokości wiersza dnia (16,5 pt)
const SCALE = { karta: 0.88, lista: (GEO.lista.A11[1] - GEO.lista.A10[1]) / (16.5 * PT) };

let fontsReady = null;
function loadFonts() {
  if (!fontsReady) {
    fontsReady = (async () => {
      if (typeof FontFace === 'undefined') return;
      const faces = [new FontFace('WzorySans', 'url(fonts/WzorySans-Regular.woff2)', { weight: '400' }),
        new FontFace('WzorySans', 'url(fonts/WzorySans-Bold.woff2)', { weight: '700' })];
      for (const f of faces) { await f.load(); document.fonts.add(f); }
    })().catch(() => { fontsReady = null; });
  }
  return fontsReady;
}

const bgs = {};
function loadBg(kind) {
  if (!bgs[kind]) {
    bgs[kind] = new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => { bgs[kind] = null; reject(new Error(`Brak tła wzoru ${kind}`)); };
      im.src = `img/forms/${kind}.png`;
    });
  }
  return bgs[kind];
}

async function page(kind) {
  await loadFonts();
  const bg = await loadBg(kind);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bg, 0, 0, W, H);
  ctx.scale(DPMM, DPMM); // dalej rysujemy w mm
  return { c, ctx };
}

/**
 * Pas wiersza od komórki `a` do `b` (mm) poszerzony do środka linii obramowania (komórki są mierzone wewnątrz linii),
 * żeby zacienienie wyglądało jak wypełnienie komórek w Excelu.
 */
function band(g, a, b, next) {
  const gap = next ? Math.max(0, (next[1] - (a[1] + a[3])) / 2) : 0.13;
  return [a[0] - gap, a[1] - gap, b[0] + b[2] - a[0] + 2 * gap, a[3] + 2 * gap];
}

/** Zacienienie prostokąta (mm) – mnożenie z tłem, więc linie i numery dni zostają widoczne. */
function shade(ctx, x, y, w, h) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = SHADE;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/**
 * Tekst w komórce [x, y, w, h] (mm): rozmiar w pt (już ze skalą wydruku), wyrównanie jak w Excelu (domyślnie do dołu),
 * zmniejszany, gdy się nie mieści; rot = 90 – tekst obrócony (od dołu do góry), wyśrodkowany.
 */
function text(ctx, str, box, { pt = 10, scale = 1, bold = false, align = 'left', valign = 'bottom', rot = 0, pad = 0.5, fit = true, dx = 0, dy = 0 } = {}) {
  if (str == null || str === '') return;
  const s = String(str);
  const [x, y, w, h] = box;
  let size = pt * scale * PT; // mm
  ctx.save();
  ctx.fillStyle = '#000';
  const set = () => { ctx.font = `${bold ? 700 : 400} ${size}px WzorySans, Calibri, Arial, sans-serif`; };
  set();
  const room = (rot ? h : w) - 2 * pad;
  while (fit && ctx.measureText(s).width > room && size > 1) { size *= 0.94; set(); }
  if (rot) {
    ctx.translate(x + w / 2 + dx, y + h / 2 + dy);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, 0, 0);
  } else {
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    const tx = align === 'left' ? x + pad : align === 'right' ? x + w - pad : x + w / 2;
    const ty = valign === 'center' ? y + h / 2 + size * 0.35 : y + h - size * 0.24;
    ctx.fillText(s, tx + dx, ty + dy);
  }
  ctx.restore();
}

/* ---------- Karta czasu pracy (WZÓR - KARTA.xlsx, Wydanie 4) ---------- */

export async function kartaCanvas(state, ym) {
  const k = buildTimesheet(state, ym);
  const g = GEO.karta;
  const { c, ctx } = await page('karta');
  const o = { scale: SCALE.karta };
  const [, m] = ym.split('-').map(Number);
  for (let d = 1; d <= 31; d++) {
    const row = 21 + d;
    const r = k.rows[d - 1];
    if (!r || r.shaded) shade(ctx, ...band(g, g[`A${row}`], g[`J${row}`], g[`A${row + 1}`] || g[`A${row - 1}`] && [0, g[`A${row}`][1] + (g[`A${row}`][1] - g[`A${row - 1}`][1])]));
    if (!r) continue;
    const v = (min) => (min ? hm(min) : '');
    text(ctx, r.hours, g[`B${row}`], o);
    text(ctx, v(r.nominal), g[`C${row}`], { ...o, align: 'right' });
    text(ctx, v(r.duty), g[`D${row}`], { ...o, align: 'right' });
    text(ctx, v(r.dutyHoliday), g[`G${row}`], { ...o, align: 'right' });
    text(ctx, v(r.dutyNightHoliday), g[`H${row}`], { ...o, align: 'right' });
    text(ctx, v(r.dutyPhone), g[`I${row}`], { ...o, align: 'right' });
    if (!r.shaded && /^SZ\b/.test(r.note || '')) text(ctx, 'SZ', g[`J${row}`], { ...o, align: 'center' });
  }
  // Nagłówek – jak we wzorze (dx/dy: poprawki z nałożenia na wydruk oryginału, w mm): kropki z imieniem i nazwiskiem pośrodku (komórki scalone), miesiąc w zdaniu, grupa stażowa
  text(ctx, `......${(k.name || '').toUpperCase()}.....................`, g.A6, { ...o, align: 'center', dx: -0.08, dy: -0.34 });
  text(ctx, `.............${(k.unit || 'LEKARZ STAŻYSTA').toUpperCase()}................`, g.G6, { ...o, align: 'center', dx: -0.42, dy: -0.34 });
  text(ctx, `Liczba godzin przepracowanych w miesiącu ${MONTHS[m - 1]} ${ym.slice(0, 4)} roku`, g.C10, { ...o, pad: 0.4, fit: false, dx: 0.42, dy: -0.25 }); // jak w Excelu: tekst wychodzi poza C10 na puste komórki obok
  text(ctx, `gr stażowa …${k.group || ''}.`, g.H10, { ...o, fit: false, dx: 0.42, dy: -0.25 });
  // Sumy: RA (wiersz 54) – nominał i dyżury, M (wiersz 56) – razem
  const t = k.totals;
  if (t.nominal) text(ctx, hm(t.nominal, '.'), g.C54, { ...o, bold: true });
  if (t.duty) text(ctx, hm(t.duty, '.'), g.D54, { ...o, bold: true });
  if (t.dutyHoliday) text(ctx, hm(t.dutyHoliday, '.'), g.G54, { ...o, bold: true });
  if (t.dutyNightHoliday) text(ctx, hm(t.dutyNightHoliday, '.'), g.H54, { ...o, bold: true });
  if (t.dutyPhone) text(ctx, hm(t.dutyPhone, '.'), g.I54, { ...o, bold: true });
  if (t.all) text(ctx, hm(t.all, '.'), g.C56, { ...o, pt: 12, bold: true });
  return c;
}

/* ---------- Lista obecności (WZÓR - Lista obecności.xlsx, Wydanie 5) ---------- */

/**
 * Lista obecności. `blank` = in blanco: miesiąc, rok i zacienione dni wolne (weekendy, święta, dni wolne za soboty, dni spoza miesiąca)
 * jak na zwykłej liście, ale bez nazwiska i bez kodów nieobecności – do wypełnienia ręcznie.
 */
export async function listaCanvas(state, ym, { blank = false } = {}) {
  const { c, ctx } = await page('lista');
  const a = buildAttendance(state, ym);
  const g = GEO.lista;
  const o = { scale: SCALE.lista };
  for (let d = 1; d <= 31; d++) {
    const row = 9 + d;
    const r = a.rows[d - 1];
    // in blanco: zacieniamy tylko dni wolne z kalendarza (nie dni poza stażem)
    const shaded = blank ? !r || r.free : !r || r.shaded;
    if (shaded) shade(ctx, ...band(g, g[`A${row}`], g[`AF${row}`], g[`A${row + 1}`] || [0, g[`A${row}`][1] + (g[`A${row}`][1] - g[`A${row - 1}`][1])]));
    if (r?.code && !blank) text(ctx, r.code, g[`B${row}`], { ...o, align: 'center', valign: 'center' });
  }
  const [first, ...rest] = (blank ? '' : String(a.name || '')).trim().split(/\s+/).filter(Boolean);
  text(ctx, (first || '').toUpperCase(), g.C6, { ...o, rot: 90 });
  text(ctx, rest.join(' ').toUpperCase(), g.D6, { ...o, rot: 90 });
  text(ctx, String(a.year), g.A7, { ...o, rot: 90 });
  text(ctx, a.month, g.A8, { ...o, rot: 90 });
  return c;
}

/* ---------- Karta dyżurów (WZÓR - KARTA DYŻURÓW.pdf, skan) ---------- */

export async function dyzuryCanvas(state, ym) {
  const g = GEO.dyzury;
  const { c, ctx } = await page('dyzury');
  const duties = (state.duties || []).filter((x) => x.date.startsWith(ym)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const rows = g.rows; // [nagłówek góra, nagłówek dół, 10 wierszy..., dół wiersza sumy]
  const cols = g.cols; // [LP lewa, LP|DATA, DATA|ILOŚĆ, ILOŚĆ|POTW., prawa]
  const hc = (min) => `${Math.floor(min / 60)},${String(min % 60).padStart(2, '0')}`;
  const o = { pt: 13 };
  duties.slice(0, 10).forEach((x, i) => {
    const y = rows[1 + i];
    const h = rows[2 + i] - y;
    text(ctx, `${x.date.slice(8)}.${x.date.slice(5, 7)}.${x.date.slice(0, 4)}`, [cols[1], y, cols[2] - cols[1], h], { ...o, align: 'center', valign: 'center' });
    text(ctx, hc(Number(x.minutes || 0)), [cols[2], y, cols[3] - cols[2], h], { ...o, align: 'center', valign: 'center' });
  });
  const total = duties.reduce((s, x) => s + Number(x.minutes || 0), 0);
  if (total) text(ctx, hc(total), [cols[2], rows[11], cols[3] - cols[2], rows[12] - rows[11]], { ...o, align: 'center', valign: 'center' });
  // „Lek.……” i „miesiąc……” – na kropkach (położenie zmierzone na skanie wzoru)
  const name = state.settings.personal?.name || '';
  text(ctx, name, [77.6, 31.6, 37, 5.2], { pt: 11, align: 'left', pad: 0 });
  text(ctx, MONTHS[Number(ym.slice(5)) - 1], [85.2, 41.0, 50, 5.2], { pt: 11, align: 'left', pad: 0 });
  return c;
}

export const FORM_KINDS = { karta: kartaCanvas, lista: listaCanvas, dyzury: dyzuryCanvas };
