// Plik PDF z dokumentów (karta czasu pracy, karta dyżurów, lista obecności, pisma) – bez okna drukowania.
// Na iPhonie (aplikacja z ekranu głównego) window.print() często nie działa, dlatego tworzymy prawdziwy plik PDF A4:
// każda strona dokumentu -> obraz (html2canvas) -> strona PDF (jsPDF). Potem: okno „Udostępnij” (Zapisz w Plikach, AirDrop,
// Mail) albo zwykłe pobranie pliku na komputerze. Biblioteki w js/vendor (MIT), ładowane przy pierwszym użyciu.

const LIBS = ['js/vendor/html2canvas-1.4.1.min.js', 'js/vendor/jspdf-2.5.1.umd.min.js'];
let libs = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Nie udało się wczytać ${src}`));
    document.head.appendChild(s);
  });
}

function loadLibs() {
  if (!libs) libs = Promise.all(LIBS.map(loadScript)).catch((e) => { libs = null; throw e; });
  return libs;
}

const A4_W = 210;
const A4_H = 297;
const MARGIN = 8; // mm – jak @page w css/app.css
const PX_W = 822; // szerokość strony przy renderowaniu – tyle ma karta czasu pracy (.ts); węższe dokumenty mają width: 100%

/** Nazwa pliku bez znaków niedozwolonych w Plikach/Windows. */
export function pdfFileName(title) {
  // Bez polskich znaków – niektóre przeglądarki zapisują wtedy plik jako „download”
  const pl = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z', Ą: 'A', Ć: 'C', Ę: 'E', Ł: 'L', Ń: 'N', Ó: 'O', Ś: 'S', Ź: 'Z', Ż: 'Z' };
  const t = String(title || 'dokument').replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, (c) => pl[c]);
  return `${t.replace(/[\\/:*?"<>|]+/g, ' ').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim() || 'dokument'}.pdf`;
}

/**
 * Tworzy PDF (Blob) z listy stron: HTML (zdjęcie strony, pomniejszone, jeśli dłuższe) albo canvas / funkcja zwracająca canvas
 * (wzory USK2 z js/forms.js – cała kartka A4 1:1).
 */
export async function makePdf(pages) {
  await loadLibs();
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const host = document.createElement('div');
  host.className = 'pdf-render';
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${PX_W}px;background:#fff;color:#000;`;
  document.body.appendChild(host);
  try {
    for (let i = 0; i < pages.length; i++) {
      // Strona wzoru USK2 (js/forms.js): gotowy obraz całej kartki A4 – 1:1, bez marginesów
      const pg = typeof pages[i] === 'function' ? await pages[i]() : pages[i];
      if (pg && pg.getContext) {
        if (i) pdf.addPage();
        pdf.addImage(pg.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, A4_W, A4_H);
        continue;
      }
      host.innerHTML = `<div class="pdf-page">${pg}</div>`;
      host.style.width = `${PX_W}px`;
      const wide = host.firstElementChild.scrollWidth;
      if (wide > PX_W) host.style.width = `${wide}px`; // nic nie może zostać ucięte
      // poczekaj na obrazy (logo) przed zrobieniem zdjęcia strony
      await Promise.all([...host.querySelectorAll('img')].map((im) => (im.complete ? null : new Promise((r) => { im.onload = r; im.onerror = r; }))));
      const canvas = await window.html2canvas(host.firstElementChild, { scale: 2.5, backgroundColor: '#ffffff', useCORS: true, logging: false });
      const maxW = A4_W - 2 * MARGIN;
      const maxH = A4_H - 2 * MARGIN;
      let w = maxW;
      let h = (canvas.height / canvas.width) * w;
      if (h > maxH) { w *= maxH / h; h = maxH; }
      if (i) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (A4_W - w) / 2, MARGIN, w, h);
    }
  } finally {
    host.remove();
  }
  return pdf.output('blob');
}

/** Pobranie pliku (komputer, albo gdy udostępnianie jest niedostępne). */
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Udostępnij (iPhone: Zapisz w Plikach / AirDrop / Mail) albo pobierz. Zwraca 'shared' | 'downloaded' | 'cancelled' | 'needs-tap'. */
export async function deliverPdf(blob, name) {
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
      // NotAllowedError: tworzenie PDF trwało dłużej, iPhone wymaga ponownego stuknięcia
      if (e && e.name === 'NotAllowedError') return 'needs-tap';
    }
  }
  downloadBlob(blob, name);
  return 'downloaded';
}

/** Pasek z przyciskiem „Zapisz PDF” – gdy iPhone wymaga ponownego stuknięcia, żeby otworzyć okno udostępniania. */
function tapBar(blob, name, toast) {
  document.querySelectorAll('.pdf-bar').forEach((x) => x.remove());
  const el = document.createElement('div');
  el.className = 'update-bar pdf-bar';
  el.innerHTML = '<span>📄 PDF gotowy</span><button>Zapisz / wyślij</button>';
  el.querySelector('button').onclick = async () => {
    const r = await deliverPdf(blob, name);
    if (r !== 'needs-tap') el.remove();
    if (r === 'downloaded') toast?.('Pobrano PDF ✓');
  };
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 60000);
}

/**
 * Główna funkcja dla przycisków „PDF”: tworzy plik i od razu go udostępnia/pobiera.
 * `pages` – HTML jednej strony albo lista stron; `toast` – komunikat dla użytkownika.
 */
export async function savePdf(pages, title, toast) {
  const list = Array.isArray(pages) ? pages : [pages];
  const name = pdfFileName(title);
  toast?.('Tworzę PDF…');
  let blob;
  try {
    blob = await makePdf(list);
  } catch (e) {
    toast?.('Nie udało się utworzyć PDF – sprawdź internet przy pierwszym użyciu i spróbuj ponownie');
    return 'error';
  }
  const r = await deliverPdf(blob, name);
  if (r === 'needs-tap') tapBar(blob, name, toast);
  else if (r === 'downloaded') toast?.('Pobrano PDF ✓');
  return r;
}
