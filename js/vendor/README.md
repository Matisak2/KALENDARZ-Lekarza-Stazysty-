# Biblioteki zewnętrzne (bez zmian, licencja MIT)

- `jspdf-2.5.1.umd.min.js` – jsPDF 2.5.1 (https://github.com/parallax/jsPDF), npm `jspdf@2.5.1`, `dist/jspdf.umd.min.js`
- `html2canvas-1.4.1.min.js` – html2canvas 1.4.1 (https://github.com/niklasvh/html2canvas), npm `html2canvas@1.4.1`, `dist/html2canvas.min.js`

Używane przez `js/pdf.js` do tworzenia plików PDF (karta czasu pracy, karta dyżurów, lista obecności, pisma) –
ładowane dopiero przy pierwszym PDF, zapisane w pamięci offline (`sw.js`).
