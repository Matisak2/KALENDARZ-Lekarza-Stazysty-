#!/usr/bin/env python3
"""Tła wzorów USK2 do PDF-ów (img/forms/*.png) i położenie komórek (js/forms-geo.js).

Wejście: oryginalne wzory od Działu Kadrowo-Płacowego USK2 (mail z 27.10.2026):
  WZÓR - KARTA.xlsx, WZÓR - Lista obecności.xlsx, WZÓR - KARTA DYŻURÓW.pdf (skan 200 dpi).
Pliki wzorów NIE są w repozytorium – podaj katalog:  python3 scripts/forms.py /ścieżka/do/wzorów

Excel -> PDF przez LibreOffice (Calibri = metrycznie zgodny Carlito), wiersze o stałej wysokości jak w Excelu.
Tło: wzór bez przykładowych wpisów („ANNA NOWAK”, „PODPIS”, godziny), bez zacienienia dni (zależy od miesiąca)
i bez czerwonych znaczników p. Galant (kreski tygodni, ramki podpisów – adnotacje na przykładzie, nie część druku).
Położenie komórek: osobny wydruk „sondy” – każda potrzebna komórka zalana unikalnym kolorem -> prostokąt w mm.
Wymaga: python3, openpyxl, Pillow, LibreOffice (soffice), pdftoppm (poppler).
"""
import json, os, subprocess, sys, tempfile, shutil
import openpyxl
from openpyxl.styles import PatternFill, Font, Side, Border
from PIL import Image

DPI = 300
A4 = (210.0, 297.0)
NOFILL = PatternFill(fill_type=None)


def fix_rows(ws):
    """Stała wysokość wierszy jak w Excelu (LibreOffice inaczej sam je powiększa przy zawijanym tekście)."""
    default = ws.sheet_format.defaultRowHeight or 12.75
    for r in range(1, ws.max_row + 1):
        d = ws.row_dimensions[r]
        d.height = d.height or default


def no_red(ws):
    """Czerwone adnotacje -> czarny tekst; czerwone krawędzie -> zwykła cienka czarna linia albo brak (jak obok)."""
    black = 'FF000000'
    for row in ws.iter_rows():
        for c in row:
            f = c.font
            if f and f.color is not None and f.color.type == 'rgb' and f.color.rgb == 'FFFF0000':
                c.font = Font(name=f.name, sz=f.sz, b=f.b, i=f.i, u=f.u, color=black, vertAlign=f.vertAlign)
            b = c.border
            sides = {}
            changed = False
            for s in ('left', 'right', 'top', 'bottom'):
                sd = getattr(b, s)
                if sd is not None and sd.style and sd.color is not None and sd.color.type == 'rgb' and sd.color.rgb == 'FFFF0000':
                    sides[s] = Side(style=None) if sd.style == 'thin' else Side(style='thin', color=black)
                    changed = True
                else:
                    sides[s] = sd
            if changed:
                c.border = Border(left=sides['left'], right=sides['right'], top=sides['top'], bottom=sides['bottom'])


def to_png(xlsx, outdir, name):
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', outdir, xlsx], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
    pdf = os.path.join(outdir, os.path.splitext(os.path.basename(xlsx))[0] + '.pdf')
    n = int([l for l in subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout.splitlines() if l.startswith('Pages:')][0].split()[1])
    # Karta czasu pracy: treść 282,4 mm przy 282 mm miejsca (skala 88%) – ostatni wiersz („Opracował…”) także w Excelu
    # przechodzi na 2. stronę; drukowana kartka = strona 1.
    if n > 2:
        raise SystemExit(f'{name}: wydruk ma {n} stron')
    subprocess.run(['pdftoppm', '-r', str(DPI), '-png', '-singlefile', '-f', '1', '-l', '1', pdf, os.path.join(outdir, name)], check=True)
    return Image.open(os.path.join(outdir, name + '.png')).convert('RGB')


def probe(src, prep, clean, cells, outdir, name):
    """Prostokąty komórek (mm na stronie A4). Ten sam arkusz co tło (prep + clean + no_red – identyczne dopasowanie strony),
    tylko potrzebne komórki zalane kolorami (r, g, b) = (i % 250, i // 250 + 1, 7)."""
    wb = openpyxl.load_workbook(src)
    ws = wb.active
    prep(ws)
    clean(ws)
    no_red(ws)
    for i, ref in enumerate(cells):
        col = ('%02X%02X07' % (i % 250, i // 250 + 1))
        ws[ref].fill = PatternFill('solid', fgColor='FF' + col)
    p = os.path.join(outdir, name + '.xlsx')
    wb.save(p)
    img = to_png(p, outdir, name)
    px = img.load()
    w, h = img.size
    # Histogram pikseli koloru komórki w wierszach i kolumnach obrazu; pojedyncze piksele na krawędziach liter
    # (wygładzanie czcionki może przypadkiem dać kolor innej komórki) są pomijane – liczy się pas >= 30% maksimum.
    xs, ys = {}, {}
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if b == 7 and g >= 1:
                i = r + (g - 1) * 250
                if i < len(cells):
                    cx = xs.setdefault(i, {}); cx[x] = cx.get(x, 0) + 1
                    cy = ys.setdefault(i, {}); cy[y] = cy.get(y, 0) + 1
    def span(hist):
        top = max(hist.values())
        keep = [k for k, v in hist.items() if v >= 0.3 * top]
        return min(keep), max(keep)
    boxes = {}
    for i in xs:
        x0, x1 = span(xs[i]); y0, y1 = span(ys[i])
        boxes[cells[i]] = [x0, y0, x1, y1]
    mm = lambda v: round(v * 25.4 / DPI, 2)
    out = {}
    for ref in cells:
        if ref not in boxes:
            raise SystemExit(f'{name}: brak komórki {ref} na wydruku sondy')
        x0, y0, x1, y1 = boxes[ref]
        out[ref] = [mm(x0), mm(y0), mm(x1 + 1 - x0), mm(y1 + 1 - y0)]
    return out


def blank(src, prep, clean, outdir, name, out_png):
    wb = openpyxl.load_workbook(src)
    ws = wb.active
    prep(ws)
    clean(ws)
    no_red(ws)
    p = os.path.join(outdir, name + '.xlsx')
    wb.save(p)
    img = to_png(p, outdir, name)
    img.save(out_png, optimize=True)


# ---------- Karta czasu pracy ----------
K_ROWS = list(range(22, 53))  # dni 1–31
K_COLS = list('ABCDEFGHIJ')


def karta_clean(ws):
    for r in K_ROWS:
        for c in K_COLS:
            if c != 'A':
                ws[f'{c}{r}'].value = None
            ws[f'{c}{r}'].fill = NOFILL
    for ref in ('A6', 'G6', 'C10', 'H10', 'C54', 'D54', 'C56'):
        ws[ref].value = None


def karta_cells():
    cells = [f'{c}{r}' for r in K_ROWS for c in K_COLS]
    cells += ['A6', 'G6', 'C10', 'H10'] + [f'{c}{r}' for r in (54, 55, 56) for c in K_COLS]
    return cells


# ---------- Lista obecności ----------
L_ROWS = list(range(10, 41))  # dni 1–31


def lista_cols(ws):
    """Kolumny A..AH (z wydruku) – komórki dnia zacieniamy na całą szerokość tabeli."""
    return [openpyxl.utils.get_column_letter(i) for i in range(1, 35)]


def lista_clean(ws):
    for r in L_ROWS:
        for c in lista_cols(ws):
            ws[f'{c}{r}'].fill = NOFILL
        ws[f'B{r}'].value = None
    for ref in ('A3', 'C6', 'D6', 'A7', 'A8'):
        ws[ref].value = None


def lista_cells(ws):
    # dzień | kolumna 1 (stażysta, scalone B:D) | podpis kierownika (scalone AF:AH); nagłówek: imię C6, nazwisko D6, rok A7, miesiąc A8
    return [f'{c}{r}' for r in L_ROWS for c in ('A', 'B', 'AF')] + ['C6', 'D6', 'A7', 'A8', 'A3']


# ---------- Karta dyżurów (skan) ----------

def dyzury(pdf, outdir, out_png):
    """Skan wzoru bez przykładowych wpisów (różowy długopis) + położenie wierszy tabeli z linii skanu."""
    subprocess.run(['pdftoppm', '-r', str(DPI), '-png', '-singlefile', pdf, os.path.join(outdir, 'dyz')], check=True)
    img = Image.open(os.path.join(outdir, 'dyz.png')).convert('RGB')
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r - g > 25 and r - b > 5:  # różowy/czerwony długopis -> biel
                px[x, y] = (255, 255, 255)
    gray = img.convert('L')
    m = int(3 * DPI / 25.4)  # krawędź skanera (ciemny pasek przy brzegu) -> biel
    from PIL import ImageDraw
    dr = ImageDraw.Draw(gray)
    for box in ((0, 0, m, h), (w - m, 0, w, h), (0, 0, w, m), (0, h - m, w, h)):
        dr.rectangle(box, fill=255)
    gray.point(lambda v: 255 if v > 200 else v).save(out_png, optimize=True)
    g = gray.load()
    # linie poziome tabeli: wiersze, w których > 40% pikseli w pasie tabeli jest ciemnych
    dark = lambda x, y: g[x, y] < 140
    rows = [y for y in range(h) if sum(1 for x in range(0, w, 2) if dark(x, y)) > w * 0.25 / 2]
    def groups(v, gap=int(1.0 * DPI / 25.4)):  # linie bliżej niż 1 mm (podwójna/gruba linia skanu) = jedna
        out = []
        for a in v:
            if out and a - out[-1][-1] <= gap: out[-1].append(a)
            else: out.append([a])
        return [sum(x) / len(x) for x in out]
    rows = groups(rows)
    # linie pionowe liczone tylko w obrębie tabeli (od nagłówka do ostatniego wiersza „10”)
    t0, t1 = int(rows[0]), int(rows[-3])
    cols = groups([x for x in range(w) if sum(1 for y in range(t0, t1, 2) if dark(x, y)) > (t1 - t0) * 0.3 / 2])
    mm = lambda v: round(v * 25.4 / DPI, 2)
    return {'rows': [mm(v) for v in rows], 'cols': [mm(v) for v in cols]}


def main(src):
    out_img = 'img/forms'
    os.makedirs(out_img, exist_ok=True)
    tmp = tempfile.mkdtemp()
    karta = os.path.join(src, 'WZÓR - KARTA.xlsx')
    lista = os.path.join(src, 'WZÓR - Lista obecności.xlsx')
    geo = {'dpi': DPI}
    blank(karta, fix_rows, karta_clean, tmp, 'karta-blank', os.path.join(out_img, 'karta.png'))
    geo['karta'] = probe(karta, fix_rows, karta_clean, karta_cells(), tmp, 'karta-probe')
    wl = openpyxl.load_workbook(lista).active
    blank(lista, fix_rows, lista_clean, tmp, 'lista-blank', os.path.join(out_img, 'lista.png'))
    geo['lista'] = probe(lista, fix_rows, lista_clean, lista_cells(wl), tmp, 'lista-probe')
    geo['dyzury'] = dyzury(os.path.join(src, 'WZÓR - KARTA DYŻURÓW.pdf'), tmp, os.path.join(out_img, 'dyzury.png'))
    with open('js/forms-geo.js', 'w', encoding='utf-8') as f:
        f.write('// Położenie komórek wzorów USK2 (mm na stronie A4) – generuje scripts/forms.py z oryginalnych wzorów Kadr.\n')
        f.write('export const GEO = ' + json.dumps(geo, ensure_ascii=False) + ';\n')
    shutil.rmtree(tmp, ignore_errors=True)
    print('OK: img/forms/*.png, js/forms-geo.js', file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '.')
