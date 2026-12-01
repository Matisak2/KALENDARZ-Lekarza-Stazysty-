# Kalendarz Stażysty – kontekst projektu dla Claude

PWA dla lekarza stażysty (staż podyplomowy 01.10.2026–31.10.2027, grupa 6, USK2 Szczecin).
Pokazuje bloki stażu, dni robocze, święta, urlop, kursy OIL, odrabianie, dyżury i LEK.

## Jak pracować z właścicielem
- Właściciel jest lekarzem i **nie programuje**. Pisz po polsku, prosto, krok po kroku przy każdej czynności technicznej.
- Zmiany robisz sam: edytujesz, testujesz (`npm test`), robisz commit i push na `main` **oraz** na `gh-pages`
  (`git push origin HEAD:main HEAD:gh-pages`). GitHub Pages publikuje z gałęzi `gh-pages` w 1–2 min.
  Adres: https://matisak2.github.io/KALENDARZ-Lekarza-Stazysty-/. Właściciel tylko odświeża aplikację.
- Przed większą zmianą krótko zaproponuj plan; drobne poprawki rób od razu.
- **Dokładność wyliczeń jest najważniejsza.** Każda zmiana w `js/engine.js` / `js/holidays.js` = nowy test w `tests/`.
- Wygląd jest bardzo ważny: styl iOS, zaokrąglone karty, Nunito, pastelowe tła w kolorze bloku, tryb jasny i ciemny, czytelność.
- Dane wpisane przez właściciela nie mogą zniknąć: zmiana modelu danych = migracja w `js/store.js` (pole `version`).
- Nie zgaduj przepisów z pamięci – sprawdzaj źródła (OIL Szczecin, ISAP, CEM) i podawaj je.

## Architektura
- Bez build stepu i bez frameworków: `index.html`, `css/app.css`, moduły ES w `js/`.
- `js/dates.js` – daty 'RRRR-MM-DD' w UTC, odmiana polska.
- `js/holidays.js` – święta ustawowe PL (Wielkanoc algorytmem, Wigilia od 2025, flagi sobota/niedziela).
- `js/defaults.js` – domyślny harmonogram, kursy, terminy LEK, typy nieobecności.
- `js/engine.js` – czysta logika: `summarize(state, today)`, `blockStats`, rezerwa, plan odrabiania, urlop, `alerts`.
- `js/store.js` – zapis w `localStorage` (klucz `kalendarz-stazysty`), `migrate` (wersje danych, obecnie v5), kopia .json.
  Kopie automatyczne (`snapshot`, klucz `kalendarz-stazysty-kopie`; osobno 3 dzienne i 6 „przed operacją”): raz dziennie, przed wczytaniem kopii z pliku,
  przed każdym pobraniem z chmury i przed przywróceniem kopii (UI: Więcej → Kopie automatyczne, z „Cofnij”).
  Nieczytelne dane przy starcie (`loadProblem`): surowy zapis zostaje pod `kalendarz-stazysty-nieczytelne`, ostrzeżenie na Dziś;
  dane z nowszej wersji aplikacji (`'newer'`) – `save()` nic nie zapisuje, żeby ich nie nadpisać.
- `js/hospitals.js` – szpitale Szczecin/Police z oddziałami i adresami (ze stron szpitali, 11.2026) + przychodnie POZ do medycyny rodzinnej (`kind: 'poz'`, każda filia osobno; SCZ i „Podgórna” z katalogów – do potwierdzenia).
- `js/ics.js` – eksport do Kalendarza (.ics) z adresem oddziału w LOCATION, alarmami LEK i terminów Kadr oraz dyżurami z godziną.
  `buildIcsExport(state, today, sent)` – „Wyślij zmiany”: nowe i zmienione (SEQUENCE) + usunięte przyszłe jako STATUS:CANCELLED „❌ Odwołane”
  (`meta.icsSent[uid]` = {h, s, e, t}; stary zapis-sam-skrót nie jest odwoływany); zrobione terminy Kadr jako „✓” bez alarmów; `buildDutiesIcs` – sam plik z dyżurami.
- `js/blocks-ui.js` – ekran Bloki + arkusz edycji (podział bloku na oddziały po tygodniach).
- `js/more-ui.js` – ekran Więcej (kursy OIL z terminami, dni wolne za soboty, eksport .ics, kopia, ustawienia, źródła).
- `js/skills.js` – umiejętności z programu stażu (klucz = id bloku); stan w `state.skills` i `state.customSkills`.
- `js/booklet.js` – książeczka stażowa (rubryki per blok, szkolenia); stan w `state.booklet` (imiona tylko lokalnie, nigdy w kodzie).
- `js/sync-core.js` (czysta logika `decideSync`; pierwsza synchronizacja na urządzeniu (`lastSync` = 0) zawsze POBIERA chmurę,
  lokalne dane idą do kopii automatycznej) + `js/sync.js` (Firebase 10.14.1 z gstatic, osobny projekt `kalendarz-stazysty`, dokument `stazysta/{uid}` = `{data: JSON, updatedAt, device}`).
  `store.save` ustawia `meta.updatedAt`; dane z chmury zapisuj z `keepTime`. Zasady Firestore (kopia): `firebase/firestore.rules`.
- `js/lek.js` (logika planera: wagi dziedzin LEK, import spisu WNL (telefon/komputer, plik .json; `mergeCourses` – bez dublowania, tylko nowe kursy/lekcje; „Zapisz plik z kursami” = `coursesFileJson`), lekcja → kilka dziedzin LEK (`lessonDomains` – słownik wyrażeń medycznych w `js/lek-domains.js`: pełna nazwa działu i lekcji, dopasowanie od początku słowa, najpierw najdłuższe wyrażenia; nazwa specjalizacji w nazwie działu (np. „Kardiologia dziecięca”) nie zmienia dziedziny kursu z własną dziedziną; neurologia = choroby wewnętrzne (decyzja właściciela); sprawdzane na spisie właściciela (829 lekcji) – spis tylko lokalnie, nie w repo; ręczna poprawka w oknie „Dziedziny lekcji” → `study.domainFix[klucz lekcji]`, bez podbijania wersji danych – pole uzupełnia `migrate`), godziny z grafiku i dni przerwy, `buildPlan`, `domainCoverage`, szacunek wyniku) + `js/lek-ui.js` (zakładka LEK); stan w `state.study`.
  Spisy kursów WNL tylko w danych użytkownika (nigdy w kodzie – materiały WNL). Hasła do WNL nie przyjmujemy.
- `js/lek-freq.js` + `data/cem.json` (generuje `python3 scripts/cem.py` z publicznej bazy CEM, art. 14c; tylko rdzenie słów pytań, bez treści) –
  każde pytanie CEM przypisane do najlepiej pasującej lekcji użytkownika → „ok. X pytań na LEK” na temat (`topicYield`).
  `buildPlan(state, plan, today, {cem, reviewHours})`: czas na dziedziny ∝ pytaniom LEK, w dziedzinie tematy najczęstsze na LEK/h,
  „Wstęp do…” z działem, duplikaty tematów liczone raz (`duplicateMap`), ostrzeżenia (`warnings`); plan podejść (`finalExam`:
  ankieta `finalLater/finalDate/finalBase` + podejścia pośrednie `midExams: [{date, base}]`, lista: `examPlan`) – etap na każde podejście:
  przed każdym treningowym LEK cała baza CEM (1. przejście 1,5 min/pyt., kolejne 1 min) + najważniejsze z pozostałych lekcji;
  przed ostatecznym: reszta lekcji, kolejne przejście bazy na końcu; onkologia (≥30 pytań w dziedzinach klinicznych, `isOncology` po nazwie lekcji, `oncologyCoverage` → `b.onco`) w karcie „Dziedziny LEK”; ostatni tydzień przed każdym LEK = powtórka. UD384 → ostrzeżenie dla terminów od 1.05.2027.
- Plan dnia (`b.schedule`): każda lekcja na najbliższy dzień, w którym się zmieści (długa nie na krótki dzień po dyżurze), baza = Remedium
  (cel „ok. N nowych pytań + powtórki z Remedium”, przyciski +10/+25/+50 → `survey.baseDone` + `survey.baseLog[data]` (lista dnia: „Dziś zrobione X z ok. N”, pasek, „Cała baza”; pytania z dziś nie zmniejszają dzisiejszego celu); Remedium nie ma API – postęp wpisuje użytkownik).
  Plan liczony zawsze od dziś (`pinToday`: odhaczone dziś zostają na liście dnia i zużywają tylko dzisiejszy czas – nadwyżka wciąga pominięte lekcje);
  „Przeniesiono N lekcji z wczoraj”; „Dorzuć kolejną lekcję”; LEK → „Najbliższe 7 dni”. Wspólny widok: `dayPlanHtml` (lek-ui).
- `js/lek-review.js` – powtórki tematów (`study.reviews[klucz główny tematu]` = {due, ivl, ease, reps, hist}): 1→3→7→14→30 dni, dalej ×łatwość;
  oceny Trudne/Średnio/Łatwe (`rate`, nie po LEK – 2 dni przed), limit dziennie 3 / dyżur 1 / weekend-urlop 6 / L4 i przerwa 0 (`CAP`).
  `planFor` (lek-ui) = plan z czasem na powtórki (`projectReviews`, 2 przybliżenia; minuty na powtórkę w ankiecie `reviewMin`, domyślnie 10).
  Powtórki na Dziś („Plan na dziś”) i w LEK → Plan. Dni L4/opieki = 0 h nauki (`studyDays` kind 'sick').
- `js/specs.js` + `data/nabory.json` (generuje `python3 scripts/nabory.py` z PDF-ów CMKP; wymaga pdftotext). Próg = min. wynik zakwalifikowanych, gdy miejsca obsadzone.
- `js/timesheet.js` (karta czasu pracy wg wzoru USK2: zapis „7,35” = 7 h 35 min, sumy „166.50”; ostrzeżenia `warnings`; `buildAttendance` – lista obecności; `dutyPay`) + `js/timesheet-ui.js` (okno „Dokumenty za miesiąc”: podgląd, PDF karty, karta dyżurów, lista obecności – kopia wzoru USK2 Wydanie 5 (`attendanceHtml`: stażysta w kolumnie 1, kod nieobecności w dniu nieobecności, dni wolne zacienione; bez przykładowego czerwonego tekstu ze wzoru – cały druk na czarno), „Lista obecności – pusta (in blanco)” = miesiąc + zacienione dni wolne, bez nazwiska i kodów (`listaCanvas(state, ym, {blank: true})`) i „wszystko naraz”). Imię i nazwisko w `settings.personal`, pensja w `settings.pay` – tylko lokalnie.
- `js/forms.js` – druki USK2 1:1 ze wzorów Kadr (karta czasu pracy, karta dyżurów, lista obecności): tło = wydruk oryginału
  (`img/forms/*.png`, 300 dpi), dane wpisywane w zmierzone komórki (`js/forms-geo.js`, mm na A4), czcionka „Wzory Sans”
  (= Carlito, metrycznie Calibri; OFL, `fonts/`), zacienienie #E46C0A (Excel „Pomarańczowy, Akcent 6, ciemniejszy 25%”).
  Czerwone linie/ramki i przykładowe wpisy we wzorach to adnotacje Kadr – usunięte. Tło i pomiary generuje
  `python3 scripts/forms.py <folder z oryginałami>` (LibreOffice, pdftoppm, openpyxl, Pillow) – oryginały wzorów NIE są w repo.
- `js/pdf.js` – przyciski PDF tworzą prawdziwy plik A4 (html2canvas + jsPDF z `js/vendor`, MIT, ładowane przy pierwszym użyciu, w SHELL),
  potem okno „Udostępnij” (iPhone: Zapisz w Plikach/Mail) albo pobranie; gdy iPhone wymaga ponownego stuknięcia – pasek „📄 PDF gotowy”.
  Nie używamy `window.print()` (w aplikacji z ekranu głównego iPhone'a nie działa). Nazwa pliku bez polskich znaków (`pdfFileName`).
- `js/letters.js` (szablony: wniosek urlopowy, informacja o L4, zgoda koordynatora i informacja do Kadr o stażu poza USK2, mail z dokumentami) + `js/letters-ui.js` (Kopiuj / e-mail / PDF). Wejścia: Więcej, okno urlopu/L4, przyciski „✉️ Pismo” i „🖨 Druki” na Dziś.
- `js/cases.js` + `js/cases-ui.js` – przypadki z oddziału (`state.cases`, bez danych pacjenta; `patientDataWarnings` ostrzega przed PESEL, telefonem, adresem, nazwiskiem).
- `hrDeadlines(state)` (engine) – terminy Kadr na cały staż: XI–XII 2026 z e-maili, dalej 3. dzień roboczy następnego miesiąca (do potwierdzenia w Kadrach).
  + terminy z maili: Więcej → „📋 Terminy Kadr” → „Wklej mail z Kadr” (`js/hrmail.js` `parseHrMail`, `js/hrmail-ui.js`) → `settings.hrCustom`.
- `weekSummary` (engine) – karta „Ten tydzień” na Dziś. `helpBox` (blocks-ui) – „Jak korzystać z tego ekranu” na każdej zakładce.
- LEK: `settings.lek.registered/registeredAt/smkNo/feeNeeded/feePaid` (okno „Zapis na LEK”), `study.extras` (doktorat, publikacje – art. 16c ust. 10 pkt 1).
  Opłata osobno dla każdego podejścia: `settings.lek.fees[sesja]` = {need: 'tak'|'nie'|'', paid} (ankieta LEK – „Bezpłatny / Płatny / Nie wiem”
  przy każdym terminie; sesja = `lekSessionOf(data)`, np. „wiosna 2027”); `lekFee` czyta też stary zapis feeNeeded/feePaid (sesja `settings.lek.session`).
  Przypomnienie o opłacie TYLKO przy „płatny” i nieopłaconym. Podejścia z ankiety bez zapisanych terminów (np. wiosna 2028) – zapisy i opłata liczone
  (`declaredLekExams`, `lekRegistrationEnd`), odhaczanie w `settings.hrDone` (`lek-reg-…`, `lek-fee-…`, `lek-date-…` – „sprawdź termin w CEM”: jesień od 1.04, wiosna od 1.09).
- Terminy Kadr: termin z maila o dokumentach zastępuje szacunek za ten miesiąc (`hrMailCovers`); `hrDone['kp-rule']` = „3. dzień roboczy” potwierdzony w Kadrach.
- Ekran Dziś: Pilne → Teraz → Ten tydzień (zawsze rozwinięty) → Plan na dziś → Na dziś (3 + „Pokaż jeszcze”) → dyżury → kafelki → karta rozwijanych wierszy (`fold`: Cały staż,
  Rezerwa, Święta, Mosty); otwarte wiersze zapamiętane w `localStorage['kalendarz-stazysty-ui']` (wygoda, nie dane). Przypomnienie „Wyślij zmiany do Kalendarza”
  (`icsAlert`): tylko gdy eksport był używany, są zmiany i od `meta.icsSentAt` minął tydzień.
- `js/duties-ui.js` – zakładka Dyżury (logika: `dutyMonth`, `dutyRoomOn`, `dutyTotals`, `proposeDuties`, `dutyDayIssues`, `proposalShortfall` w engine.js) + karta dyżurów do druku wg wzoru USK2 (`dutySheetHtml`).
  Propozycja: TYLKO pełne dyżury 5 h 05 / 5 h, tylko w dni bez `dutyDayIssues`, od dziś (`from`); brak części normy → komunikat (nie „kawałek” dyżuru).
  Dyżur w złym dniu (weekend, święto/dzień wolny, przerwa, kurs/nieobecność, poza stażem, rezerwa, blok bez dyżurów) → ⚠️ w liście, kalendarzu, oknie dnia i na Dziś.
  Karta „Zaplanuj dyżury” na Dziś (`dutyPlanCard`, od 15. dnia także na następny miesiąc). Szacunek wypłaty `dutyPay` (timesheet.js): 125% stawki godzinowej (rozp. § 12 pkt 1 lit. a).
- `vacationIdeas` (engine) – mosty/długie weekendy na ekranie Dziś; „Plan na dziś” (dyżur + lekcje LEK), „Prowadź” do Map.
- `js/calendar-ui.js` – ekran Kalendarz (miesiąc, okno dnia, formularz wpisu z podglądem `eventImpact`).
- Blok: `segments: [{id,start,end,hospital,ward,customName?,customAddress?}]` – oddziały; nie wpływają na liczenie dni.
- `js/app.js` – interfejs (zakładki: Dziś, Bloki, Kalendarz, Dyżury, LEK, Więcej). Zmiany dat w ustawieniach tylko przez okienko „Zmień → Zapisz”, usuwanie z „Cofnij” (właściciel ma czuły ekran).
- `sw.js` – offline: cała wersja instalowana naraz (`cache: 'reload'`), potem najpierw pamięć tej wersji; nowa wersja czeka →
  pasek „✨ Jest nowa wersja – Odśwież” (app.js `updateBar`, `skipWaiting` na żądanie). **Przy każdej zmianie plików podbij `CACHE`**.
- Podgląd na inny dzień: `?dzis=RRRR-MM-DD`.

## LEK i nabór (stan 11.2026, ustawa o zawodach lekarza t.j. Dz.U. 2026 poz. 37)
- LEK: 200 pytań, 70% z jawnej bazy CEM / 30% nowe (art. 14c ust. 4), próg 56% (art. 14e). Projekt UD384 (likwidacja bazy) – nieprzyjęty; ew. od 1.05.2027.
- Zapisy w SMK: do 30.11 (sesja lutowa) / do 15.07 (wrześniowa); opłata od 2. zgłoszenia (chyba że 1. niezdany/nieprzystąpienie), do 5 dni roboczych po terminie zapisów (art. 14a ust. 5, 8, 11).
- Nabór na specjalizacje: wynik = % punktów LEK (+ doktorat, publikacje), ranking w dziedzinie i województwie (art. 16c ust. 10–13), listy CMKP.

## Zasady stażu (stan na 11.2026, źródła w README)
- Bloki sztywne (tydzień czw–śr). Blok wymaga tygodnie × 5 dni roboczych.
- Dni stracone w bloku (urlop, L4, kurs; święto i dzień wolny za sobotnie święto tylko w trybie „odrabiane”) odrabia się po całym harmonogramie, na tym samym oddziale.
  W trybie „zaliczane” dzień wolny za sobotnie święto (23.12.2026) liczy się jak dzień stażu – nie wydłuża stażu (decyzja właściciela, test B9).
- Rezerwa 26.08–31.10.2027 = 47 dni roboczych. 282 dni robocze umowy = 235 bloki + 25 kursy + 22 urlop.
- Święta: `holidayMode` domyślnie `zaliczane` (poradnik OIL 2026, s. 37 – decyzja właściciela); `odrabiane` zostaje jako opcja.
- Urlop 22 dni (5 za 2026 + 17 za 2027). Kursy OIL: 25 dni, terminy dla rocznika 2026/27 jeszcze nieogłoszone.
- Dyżury 40 h 20 min/mies.; „tygodnie” miesiąca: 1–7, 8–14, 15–21, 22–koniec; max 10 h 05 min na tydzień, max 8 dyżurów;
  każde 5 dni urlopu/L4 w „tygodniach” z dyżurami zmniejsza normę o 10 h 05 min; brak dyżurów na med. rodzinnej i w dni kursów;
  kurs nie zmniejsza normy (dyżury w wolne dni tego „tygodnia”), ale „tydzień” w całości zajęty kursem – dyżury przepadają (−10 h 05).
- Urlop 2026 narasta co miesiąc (1/12, art. 153 § 1 KP – `vacationAccrued`), od 1.01.2027 cała pula od razu; ostrzeżenie w oknie urlopu i na Dziś.
- USK2 (Informacja dla stażysty + e-maile Kadr, 11.2026): dyżury tylko pn–pt (nie soboty, niedziele, święta), 2 w tygodniu:
  15:35–20:40 (5 h 05) i 15:35–20:35 (5 h); przerwa bez dyżurów 23–27.12.2026 (`DUTY_BREAKS`). Nominał XI i XII 2026 = 151 h 40.
  Terminy Kadr w `HR_DEADLINES` (odhaczanie: `settings.hrDone`). Kody nieobecności z legendy listy obecności (Wydanie 5):
  ZL, UW, OP, UB, NU, SZ (szkolenie), WD (wolne po dyżurze). Staż poza USK2: pismo ze zgodą koordynatora + kopia książeczki
  zdrowia, pisemna informacja do Kadr (pkt 10–11) – przypomnienie na Dziś.
