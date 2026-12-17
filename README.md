# DigitalAdvero — Portfolio

Samostalna (standalone) portfolio web stranica za predstavljanje agencije **DigitalAdvero** potencijalnim klijentima i partnerima. Potpuno je odvojena od vaše postojeće web stranice i ne zavisi od nje.

- Cijela stranica je na bosanskom jeziku.
- Bez frameworka i bez build koraka: čisti HTML, CSS i JavaScript.
- Spremna za GitHub i Vercel (statička stranica).
- Responzivna (desktop, tablet, mobitel), SEO-optimizovana, s rezervnim prikazom za starije uređaje.

## Kako stranica radi

Cijela stranica je **jedno neprekidno putovanje** kroz 3D toranj sačinjen od ekrana (WebGL), vođeno skrolanjem, u bojama brenda (crna, bijela, narandžasta #ff5a1f) i s istim pismom kao glavna stranica (Inter Tight i Archivo Expanded).

Informacije nosi sama scena, bez natpisa preko sredine ekrana:

- **Usluge** kruže na dva LED prstena oko otvora tornja, a nakon doskoka stoje na zidu usluga kao plakati (po jedan ekran za svaku uslugu).
- **Koraci rada** su šest svijetlećih spratova u oknu: na putu dolje se odbrojavaju (06 → 01), a na putu gore kamera vozi uz zid i čita ih redom (01 → 06).
- **Slogan** „Digitalizujemo vaš biznis“ teče LED trakom u dnu tornja.
- **DA znak** svijetli na podu kao veliki LED ekran i baca narandžaste zrake uvis kroz okno.

Filmska obrada: ekrani svijetle kao televizori (sjaj, sken-linije, treperenje), čestice struje uvis kroz okno, kamera ima trešnju „iz ruke“, udare (poniranje, doskok na DA znak, skidanje ekrana sa zida, izlaz iz okna), zamućenje pokreta i narandžaste bljeskove. Posjetioci s uključenom postavkom „smanjeno kretanje“ dobijaju mirnu verziju bez trešnje, bljeskova, zamućenja i pokretnih LED traka.

| Faza putovanja | Šta se dešava |
|----------------|---------------|
| Početak | Pogled odozgo u toranj: naziv „DigitalAdvero“ leži na otvoru, oko njega kruže usluge, a na dnu okna svijetli DA znak |
| Ponor | Kamera ponire kroz naziv i pada niz okno pored spratova 06 → 01 |
| Usluge | Tvrdi doskok na DA znak, pa zaokret prema zidu usluga i LED traci sa sloganom |
| Projekti | Ekrani se jedan po jedan skidaju sa zida (indeks desno, naslov i opis dolje lijevo) |
| Kako radimo | Kamera vozi uz zid i čita spratove 01 → 06 (na mobitelu klizi bočno duž teksta) |
| Kontakt | Izlaz iznad tornja: „Vaš projekat, sljedeći na zidu.“, dugme „Započnite projekat“ i kontakt podaci |

Gore desno su „Indeks“ (brza navigacija do svake faze i svakog projekta) i dugme „Započnite projekat“.

> **Važno o projektima:** šest prikazanih projekata su **demo koncepti** s izmišljenim brendovima (Lumea, Marena, Kovir, Vigor, Atrio, Verdea). Na stranici su jasno označeni oznakom „Demo koncept“ i ne predstavljaju stvarne klijente. Zamijenite ih stvarnim projektima kada budete spremni (upute ispod).

## Struktura projekta

```
digitaladvero-portfolio/
├── index.html              ← sav sadržaj stranice (tekstovi, usluge, projekti)
├── 404.html                ← stranica „nije pronađeno“
├── assets/
│   ├── css/style.css       ← dizajn (boje, fontovi, animacije)
│   ├── js/
│   │   ├── config.js       ← ★ VAŠI KONTAKT PODACI I DRUŠTVENE MREŽE
│   │   ├── main.js         ← kamera po skrolu, projekti, indeks, forma
│   │   ├── stage.js        ← 3D scena (toranj od ekrana, LED trake, DA znak, čestice, filmska obrada slike)
│   │   └── vendor/         ← Lenis (glatko skrolanje, MIT licenca)
│   ├── fonts/              ← Inter Tight i Archivo Expanded (OFL licenca, lokalno); Geist koriste demo stranice
│   └── images/
│       ├── projects/       ← slike projekata (po jedna mapa za svaki projekat)
│       ├── brand/          ← favicon i ikone
│       └── og-image.jpg    ← slika koja se prikazuje kad podijelite link
├── site.webmanifest
├── robots.txt
├── vercel.json             ← podešavanja za Vercel (keširanje, sigurnosna zaglavlja)
└── .gitignore
```

## 1. Upišite svoje kontakt podatke (obavezno prije objave)

Otvorite `assets/js/config.js` u bilo kojem uređivaču teksta (npr. Notepad, VS Code) i upišite svoje podatke između navodnika:

```js
email: "info@vasadomena.ba",
phone: "+387 6X XXX XXX",
whatsapp: "3876XXXXXXX",
social: {
  instagram: "https://www.instagram.com/vas.profil",
  ...
}
```

- Polja koja ostavite prazna (`""`) se jednostavno ne prikazuju.
- Dok kontakt nije upisan, na lokalnom pregledu vidite narandžastu napomenu u donjem lijevom uglu (na objavljenoj stranici se ne prikazuje).

**Kontakt forma** radi na jedan od dva načina:
1. **Bez dodatnih servisa (zadano):** klik na „Pošalji upit“ otvara e-mail program posjetioca s već popunjenom porukom na vašu adresu iz polja `email` (ili WhatsApp, ako e-mail nije upisan).
2. **Direktno slanje na vaš e-mail (preporučeno):** napravite besplatan obrazac na [formspree.io](https://formspree.io), kopirajte endpoint (npr. `https://formspree.io/f/abcdwxyz`) i upišite ga u `form.endpoint`. Poruke tada stižu direktno u vaš inbox.

## 2. Pregled na vašem računaru

Najjednostavnije je otvoriti `index.html` dvostrukim klikom. Zbog sigurnosnih pravila preglednika 3D paneli tada prikazuju samo tipografske panele, bez slika projekata. Za potpun prikaz pokrenite mali lokalni server u mapi projekta:

```bash
python3 -m http.server 8080
```

ili, ako imate Node.js:

```bash
npx serve .
```

Zatim otvorite `http://localhost:8080` u pregledniku.

## 3. Objava na GitHub

**Opcija A — preko web stranice (bez instalacije programa):**

1. Prijavite se na [github.com](https://github.com) i kliknite **New** (novi repozitorij).
2. Upišite naziv, npr. `digitaladvero-portfolio`, odaberite **Public** ili **Private** i kliknite **Create repository** (bez dodavanja README datoteke).
3. Na stranici novog repozitorija kliknite link **uploading an existing file**.
4. Otvorite mapu `digitaladvero-portfolio` na računaru, označite **sav njen sadržaj** (datoteke i mape, ne samu mapu) i prevucite ga u preglednik.
5. Kliknite **Commit changes**.

> Datoteke koje počinju tačkom (`.gitignore`) su na nekim sistemima skrivene. Nisu neophodne za rad stranice.

**Opcija B — preko terminala (Git):**

```bash
cd digitaladvero-portfolio
```

```bash
git init
```

```bash
git add .
```

```bash
git commit -m "DigitalAdvero portfolio"
```

```bash
git branch -M main
```

```bash
git remote add origin https://github.com/VAS-PROFIL/digitaladvero-portfolio.git
```

```bash
git push -u origin main
```

## 4. Objava na Vercel

1. Prijavite se na [vercel.com](https://vercel.com) putem svog GitHub računa.
2. Kliknite **Add New… → Project**.
3. Pronađite repozitorij `digitaladvero-portfolio` i kliknite **Import**.
4. Podešavanja ostavite kako jesu:
   - **Framework Preset:** `Other`
   - **Build Command:** prazno
   - **Output Directory:** prazno (korijen projekta)
5. Kliknite **Deploy**. Za manje od minute dobijate link oblika `https://digitaladvero-portfolio.vercel.app`.
6. (Opcionalno) Vlastita domena: u projektu na Vercelu otvorite **Settings → Domains**, dodajte domenu ili poddomenu (npr. `portfolio.vasadomena.ba`) i kod svog registra domene dodajte DNS zapis koji Vercel prikaže.

Svaka nova izmjena koju pošaljete na GitHub automatski se objavljuje na Vercelu.

## 5. Nakon objave (preporučeno)

1. **Slika za dijeljenje linka:** u `index.html` pronađite red s `og:image` i zamijenite relativnu putanju punim linkom, npr. `https://digitaladvero-portfolio.vercel.app/assets/images/og-image.jpg`. Tada Facebook, WhatsApp, LinkedIn i Viber prikazuju lijep pregled kad podijelite link.
2. **Sitemap (opcionalno):** kada znate konačnu domenu, možete dodati `sitemap.xml` i na kraj `robots.txt` dopisati `Sitemap: https://vasa-domena/sitemap.xml`.

## 6. Dodavanje novog (stvarnog) projekta

1. Napravite mapu `assets/images/projects/naziv-projekta/` i u nju stavite slike u WebP ili JPG formatu:

   | Datoteka | Preporučena veličina | Namjena |
   |----------|----------------------|---------|
   | `cover.webp` | 1600 × 1000 px | glavni prikaz projekta |
   | `cover-sm.webp` | 800 × 500 px | mobiteli i 3D paneli |
   | `mobile.webp` | ~640 px širine | prikaz na telefonu (u detaljima) |
   | `detail.webp` | 1600 × 1000 px | dodatni prikaz (u detaljima) |

   Ako nemate sve slike, koristite istu sliku više puta. Besplatni alat za pretvaranje u WebP: [squoosh.app](https://squoosh.app).

2. U `index.html` pronađite komentar **DODAVANJE NOVOG PROJEKTA**, kopirajte cijeli blok `<article class="project" …> … </article>` i zalijepite ga ispod postojećih.
3. U kopiranom bloku promijenite:
   - `id="projekat-…"` (jedinstven naziv),
   - `data-accent="#…"` (boja okvira kartice kad se skine sa zida),
   - `data-cover` i `data-cover-sm` (putanje do slika), te sliku u `<figure>`,
   - naslov, kategoriju, opis i sadržaj detalja (`<template>` s galerijom i funkcionalnostima).
4. **Za stvarne projekte obrišite** `<span class="badge">Demo koncept</span>` iz bloka. Prozor s detaljima tada automatski skriva napomenu o demo konceptu.
5. Indeks, lista projekata i 3D zid automatski preuzimaju novi projekat i njegove slike — ništa drugo ne trebate mijenjati.

Kada dodate stvarne projekte, demo koncepte možete obrisati (cijeli `<article>` blok i odgovarajuću mapu slika). Ako uklonite sve demo koncepte, obrišite i napomenu o demo konceptima (`<p class="j-text__p">` s oznakom „Demo koncept“) na početku sekcije projekata.

## 7. Uređivanje tekstova i boja

- **Tekstovi** se nalaze u `index.html`; svaka faza je označena komentarom. Tekst sekcija O nama, Usluge i Kako radimo je u HTML-u (za Google i čitače ekrana), a u 3D prikazu ga nosi scena.
- **Usluge u 3D sceni** dolaze iz liste `data-services` u `index.html`: atribut `data-short` je kratki naziv na prstenima i plakatima, `data-screen` bira grafiku plakata (`web`, `marketing`, `design`, `identity`, `promo`, `digital`, `auto`, `sms`, `custom`), a `data-slogan` je tekst LED trake u dnu tornja.
- **Koraci rada** (spratovi u oknu) dolaze iz liste `data-steps`: naziv u `<b>`, kratki opis u `<span>`. Šest spratova prikazuje prvih šest koraka.
- **Boje i fontovi** su na vrhu `assets/css/style.css` (sekcija „02. Varijable“); boje 3D scene su na vrhu `assets/js/stage.js` (`ORANGE`).
- **SEO naslov i opis** su u `<head>` dijelu `index.html` (`<title>` i `<meta name="description">`).

## Tehničke napomene

- **Performanse:** jedna WebGL2 scena (bez vanjskih biblioteka) za cijelo putovanje; efekti (sjaj, zrake, odsjaj) računaju se u smanjenoj rezoluciji, a zamućenje pokreta samo dok se kamera kreće; slike su u WebP formatu (ukupno manje od 1 MB); fontovi su lokalni. Na mobitelima se automatski smanjuje rezolucija 3D scene i broj čestica.
- **Jačina efekata** se podešava u `assets/js/main.js` (sekcija „akcija: udari, trešnja kamere, brzina“ — funkcija `hit()` i vrijednosti `sway`, `rum`, `imp`) i u `assets/js/stage.js` (objekat `this.fx`: `bloom`, `rays`, `flare`, `vignette`, `grain`).
- **Pristupačnost:** semantički HTML, navigacija tastaturom, vidljiv fokus, poštuje postavku „smanjeno kretanje“ (prefers-reduced-motion), opisni `alt` tekstovi.
- **Rezervni prikaz:** bez WebGL2 podrške (ili bez JavaScripta) stranica postaje obična stranica sa svim tekstovima, uslugama, projektima i koracima rada.
- **Podržani preglednici:** savremene verzije Chrome, Edge, Safari i Firefox (desktop i mobilni).

## Licence

- Fontovi **Inter Tight**, **Archivo** (u stranici kao Archivo Expanded, široka varijanta) i **Geist / Geist Mono** (demo stranice) — SIL Open Font License 1.1 (licence su u `assets/fonts/`).
- **Lenis** (glatko skrolanje) — MIT licenca (`assets/js/vendor/LICENSE-lenis.txt`).
- Svi vizuali, ilustracije i demo koncepti kreirani su originalno za ovaj projekat, bez fotografija ili materijala trećih strana.
- Izuzetak je demo **Prijava za posao** (`demo/posao/`): pozadinske fotografije su s Unsplasha (Unsplash licenca, besplatno i za komercijalnu upotrebu), osim fotografija za ugostiteljstvo, trgovinu, zaštitu, čišćenje, dostavu i auto-servis, koje su s Pexelsa (Pexels licenca, besplatno i za komercijalnu upotrebu, navođenje autora nije obavezno), teksture tkanine, kože i drveta napravljene su za ovaj demo, font **Archivo** je pod SIL Open Font License 1.1 (`demo/posao/fonts/`), a QR kod pravi biblioteka Kazuhiko Arase (MIT).
