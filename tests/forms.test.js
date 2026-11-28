import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { GEO } from '../js/forms-geo.js';

test('Druki USK2: tła wzorów i czcionka są w repo i w pamięci offline', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of ['js/forms.js', 'js/forms-geo.js', 'img/forms/karta.png', 'img/forms/lista.png', 'img/forms/dyzury.png',
    'fonts/WzorySans-Regular.woff2', 'fonts/WzorySans-Bold.woff2']) {
    assert.ok(sw.includes(`'${f}'`), `brak ${f} w SHELL`);
    assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `brak pliku ${f}`);
  }
});

test('Druki USK2: karta czasu pracy – 31 wierszy dni jeden pod drugim, kolumny A..J w tej samej kolejności', () => {
  const g = GEO.karta;
  for (let d = 1; d <= 31; d++) {
    const row = 21 + d;
    const cols = 'ABCDEFGHIJ'.split('').map((c) => g[`${c}${row}`]);
    cols.forEach((b, i) => {
      assert.ok(b && b[2] > 0 && b[3] > 0, `komórka ${'ABCDEFGHIJ'[i]}${row}`);
      assert.ok(Math.abs(b[1] - cols[0][1]) < 0.3, `wiersz ${row} równo`);
      if (i) assert.ok(b[0] > cols[i - 1][0] + cols[i - 1][2] - 0.5, `kolumna ${'ABCDEFGHIJ'[i]}${row} za poprzednią`);
    });
    if (d > 1) {
      const pitch = g[`A${row}`][1] - g[`A${row - 1}`][1];
      assert.ok(pitch > 3.5 && pitch < 4.5, `odstęp wiersza ${row}: ${pitch}`);
    }
  }
  // cała tabela na kartce A4
  assert.ok(g.J52[0] + g.J52[2] < 210 && g.C56[1] + g.C56[3] < 297);
});

test('Druki USK2: lista obecności – 31 dni, kolumna stażysty i podpisu w każdym wierszu', () => {
  const g = GEO.lista;
  for (let d = 1; d <= 31; d++) {
    const row = 9 + d;
    assert.ok(g[`A${row}`][0] < g[`B${row}`][0] && g[`B${row}`][0] < g[`AF${row}`][0]);
    if (d > 1) assert.ok(g[`A${row}`][1] > g[`A${row - 1}`][1]);
  }
  for (const k of ['C6', 'D6', 'A7', 'A8']) assert.ok(g[k], k);
});

test('Druki USK2: karta dyżurów – 10 wierszy + suma, 4 kolumny (LP, DATA, ILOŚĆ, POTWIERDZENIE)', () => {
  const { rows, cols } = GEO.dyzury;
  assert.equal(rows.length, 13);
  assert.equal(cols.length, 5);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i] > rows[i - 1]);
  for (let i = 1; i < cols.length; i++) assert.ok(cols[i] - cols[i - 1] > 8);
});
