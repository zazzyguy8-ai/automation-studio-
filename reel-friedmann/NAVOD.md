# Ako sa robí presne takýto reel — Friedmann Media

Kompletný postup, ktorým vznikol `friedmann-reel.mp4`. Nie je v tom After Effects
ani keyframy — celé video je **HTML stránka, ktorá je funkciou času**, odfotená
snímku po snímke a zlepená do MP4.

---

## 0. Prečo takto

| Klasicky (AE / CapCut) | Takto |
|---|---|
| keyframe na každý pohyb | `seek(t)` — každý pixel je vzorec z času |
| zmena textu = prekliknúť 40 vrstiev | zmena textu = jeden riadok v poli `WORDS` |
| render = hodiny | render = 7 minút na jedno CPU |
| sync na beat ručne po oku | onsety vytiahnuté z audia skriptom, presnosť 1 snímka |

Všetko je v jednom súbore `index.html`. Nič iné netreba.

---

## 1. Rozobrať referenciu (toto je 80 % práce)

Keď kopíruješ cudzie video, nehádaj. Zmeraj ho.

**1.1 Čo je to za materiál**
```bash
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,duration ref.mp4
```

**1.2 Kontaktné hárky — uvidíš celý reel na jednej stránke**
```bash
ffmpeg -i ref.mp4 -vf "fps=2,scale=195:-1,tile=8x8" -q:v 4 sheet_%02d.jpg
```

**1.3 Presné časy titulkov.** Vyrežeš len pás, kde sedia titulky, zmenšíš na
drobné sivé políčka a hľadáš skoky medzi snímkami. Dostaneš onset každého slova
na 1/60 sekundy:
```bash
ffmpeg -i ref.mp4 -vf "crop=1170:170:0:1590,scale=160:24,format=gray,fps=60" -f rawvideo capband.raw
```
```python
import numpy as np
a = np.fromfile('capband.raw', np.uint8).reshape(-1, 24, 160).astype(np.float32)
d = np.abs(np.diff(a, axis=0)).mean(axis=(1, 2))
onsets = [round(i/60, 3) for i in range(1, len(d)-1)
          if d[i] > 2 and d[i] >= d[i-1] and d[i] >= d[i+1]]
```

**1.4 Strihy.** To isté, len crop na hlavnú plochu — najväčšie skoky sú rezy.

**1.5 Beat.** Spektrálny flux + autokorelácia dá tempo:
```python
# |FFT| po oknách, kladný rozdiel medzi oknami = flux; autokorelácia flux = perióda beatu
```
Pre `MONTAGEM ALQUIMIA (SLOWED)` vyšlo ~123 BPM (beat 0,488 s, šestnástina 0,122 s).

> Výsledok tejto fázy: tabuľka `[čas, slovo]` a zoznam rezov. To je kostra videa.

---

## 2. Štruktúra reelu (shot list, ktorý sme zreplikovali)

| čas | scéna | čo sa deje |
|---|---|---|
| 0,00–3,60 | **HERO** | telefón lieta v 3D, 12 tvrdých rezov na beat, nadpis sa skladá slovo po slove |
| 3,60–5,65 | **NO** | obrie „No", pod ním „After Effects." → „keyframes." preškrtnuté, glossy badge s logom |
| 5,65–12,95 | **RYTMUS** | telefón s lyric videom + panel `lyrics.json` s ukazovateľom snímok |
| 12,95–16,35 | **KÓD** | panel „Claude · Writing the Blender scene", kód uteká s vertikálnym rozmazaním |
| 16,35–20,90 | **3D BUILD** | telefón sa materializuje: hlina → titán → svetlo → motion blur |
| 20,90–24,40 | **SCREEN** | displej s reálnym UI + panel `corner_pin()` + `atlas 6×` |
| 24,40–26,45 | **PINY** | 4 rohové značky a prerušované tracking čiary |
| 26,45–28,93 | **ZOOM** | nájazd ×0,9 → ×6,6, text ostáva ostrý ako žiletka |
| 28,93–32,15 | **ONE FILE** | `lyrics.json`, zmena jedného slova prepíše obsah displeja |

Každá scéna má svoje `if (inSc(t,'X'))` v `seek()`. Nič sa neprekrýva náhodou.

---

## 3. Ako je postavený renderer

### 3.1 Jediné pravidlo
```js
function seek(t) { /* nastav VŠETKO podľa t */ }
```
Žiadne CSS animácie, žiadny `requestAnimationFrame`. Keď je obraz funkciou času,
render je deterministický — tá istá snímka vyjde vždy rovnako a dá sa skočiť
kamkoľvek.

### 3.2 Easingy, ktoré robia ten „drahý" pocit
```js
const eOut5 = u => 1 - Math.pow(1-u, 5);              // tvrdé dosadnutie
const eBack = u => { const c=1.9; return 1 + (c+1)*Math.pow(u-1,3) + c*Math.pow(u-1,2); };
```
`eOut5` na príletoch slov, `eBack` na popnutí badge. Nikdy lineárne.

### 3.3 Motion blur bez renderfarmy
Rozmazanie sa počíta z rýchlosti, nie z post-efektu:
```js
setPhone(p, p.snap * 30 + 3, 1);   // snap = exp(-u*13) — maximum hneď po reze, mizne za ~4 snímky
```
Pre vertikálny smer (utekajúci kód, rolovanie čísla) je SVG filter
`feGaussianBlur stdDeviation="0 9"` — rozmaže len po osi Y, presne ako shutter.

### 3.4 Titulky
```js
const WORDS = [[6.467,"First,",1], [7.033,"the",1], [7.233,"rhythm.",0], ...];
//              čas     slovo    1 = začína nový riadok
```
Posledné slovo dostane triedu `.hot` (zelený box). Riadok sa prebuduje len keď sa
zmení dvojica *(začiatok riadka, posledné slovo)* — nie každú snímku.

Prílet slova: `translateX(78px) scale(1.22) blur(22px) opacity 0` → `0/1/0/1` za **0,16 s**.
To je presne tá krátkosť, ktorá robí „snap".

### 3.5 Beat pulz
```js
function pulse(t){ /* exp(-(t - posledný onset) * 8.5) */ }
```
Mriežka na pozadí a glow „No" dýchajú podľa toho. Divák to nevidí, ale cíti.

### 3.6 Prechody scén
```js
let wb = 0;
for (const k in SC) wb = Math.max(wb, 16 * Math.exp(-Math.abs(t - SC[k][0]) * 34));
stage.style.filter = 'blur(' + wb + 'px)';
```
Whip blur, 3 snímky, na hranici každej scény.

---

## 4. Brand — jediné, čo sa menilo oproti referencii

```css
--paper:#2C3720   /* hlboká oliva, pozadie */
--panel:#36422A   /* panely */
--line:#4C5A3A    /* linky */
--muted:#A5AF8D   /* sekundárny text */
--ink:#F2EFE7     /* hlavný text, krém */
--ember:#EFEBE0   /* krémový akcent */
--sage:#A9BE7C    /* HLAVNÝ akcent — zelené boxy titulkov, obrie „No", glow */
--rust:#C3552D    /* sekundárny akcent — preškrtnutie, „Claude.", značky */
```
Fonty: **Archivo** (display, variable 300–900 + šírka 62–125 %), **JetBrains Mono**
(panely a kód), **Playfair Display Italic** (kurzíva na dlaždiciach).
Logo: tvoj uhlový „F" ako SVG path priamo z webu.

Mapovanie oproti originálu: červená → `--sage` tam, kde išlo o energiu akcentu,
a `--rust` tam, kde išlo o „pozor / škrt". Čierna → `--paper`. Biela → `--ink`.

---

## 5. Render

```bash
npm i playwright && npx playwright install chromium
```

```bash
node render.js            # 1929 JPG snímok do frames/, ~7 min
```

```bash
ffmpeg -y -framerate 60 -i frames/f_%05d.jpg -i audio.m4a \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p \
  -c:a aac -b:a 192k -shortest friedmann-reel.mp4
```

Pre Instagram Reels: 1080×1920, 60 fps, H.264 High, AAC 44,1 kHz. Nič iné IG nechce.

---

## 6. Čo zmeniť, keď chceš ďalší diel

1. **Iný text** → prepíš pole `WORDS`. Čísla vľavo sú sekundy. Hotovo.
2. **Iná hudba** → nahraď `audio.m4a`, pusť skript z kapitoly 1.3 na *svoje*
   rozprávanie alebo si onsety nahádž ručne: pusti si track a klikaj medzerník.
3. **Iné scény** → `SC` je tabuľka hraníc, každá scéna je jeden `if` blok.
4. **Iný brand** → sedem premenných v `:root`. Nič viac.

---

## 7. Na čo si dať pozor (chyby, ktoré stáli čas)

- **`overflow:hidden` + `transform` na tom istom elemente** = obsah zmizne.
  Posúvaj *vnútorný* div, orezáva *vonkajší*.
- **`font-display:block`** — kým sa font nenačíta, text je neviditeľný. Pred
  renderom počkaj na `document.fonts.ready`, inak prvé snímky vyjdú prázdne.
- **Nikdy nerenderuj z `requestAnimationFrame`.** Snímky by boli nerovnomerné.
- **JPG q95 namiesto PNG** — render je 3× rýchlejší a na 1080p to nevidno.
- **Rozmazanie rob z rýchlosti, nie paušálne.** Paušálne rozmazanie vyzerá ako
  rozostrené video; rozmazanie úmerné pohybu vyzerá ako drahá kamera.

---

*Friedmann Media — zdroj: `index.html`, `render.js`.*
