# TAKE 04 — „nerobím len pekné videá“ (SK, 9:16)

15 s zvislý kinetický typografický spot pre **Friedmann Media**, po slovensky,
postavený na **vlastných fontoch značky** z friedmann-media.com.

## Text

```
nerobím / len / pekné / videá
robím / pohyb / svetlo / rytmus / tón / ZNAČKU
celok. / nie / jednu / kampaň.
→ FRIEDMANN MEDIA · spoty · lookbooky · b-roll · branding · web
```

Tri dejstvá, dva prestrihy pozadia: krémová → tmavá olivová → krémová.
Prechod je stĺpcový zotier (9 stĺpcov, striedavo zhora/zdola); slovo počas neho
mení farbu presne po hrane zotieru, takže prestrih prejde *cez* písmo.

## Fonty (presne tie z webu)

| rola | písmo | použitie |
|---|---|---|
| display | **Archivo** (variable, `wdth 62–125`, `wght 900`) | všetky veľké slová, lockup |
| serif | **Playfair Display** italic | „pekné“, „tón“ — ľudský, mäkký akcent |
| mono | **JetBrains Mono** | HUD, timeline, servisný riadok |

Hlavný trik spotu: **animuje sa os šírky (`wdth`) variabilného Archiva.**
Canvas 2D nevie `font-variation-settings`, preto je font nareťazený do 32
pevných inštancií osi (`A0…A31` v `fonts.css`) a medzi nimi sa dopočítava
zvyškovým `scaleX` na presnú šírku — os potom beží úplne plynulo, bez schodov.
Slovo nalieta skondenzované (62) a roztiahne sa do široka (110–125), za sebou
necháva stopu z 3 kópií v starších stavoch osi = pohybové rozmazanie po osi šírky.

## Paleta

krémová `#F4F3E9` · tmavá olivová `#232B1A` · atrament `#2A331E` · limetka `#A8CC38`

## Zvuk

14 slov = **14 rôznych zvukov**, žiadny sa neopakuje: palička, drevko, brnknutá
struna (Karplus-Strong), tom, sub-drop na prestrih, rimshot, zvonkohra, dvojtik,
sláčikový nádych, úder značky, sklo, dva suché tiky, finálna palička.
Pod tým tri pady (otvorená kvinta → tmavý mol → rozsvietený záver) a v tmavom
dejstve jemná sub-pulzácia namiesto opakovaného bicieho. Konvolučný dozvuk,
normalizované na −14 LUFS.

## Build

```bash
cd src
node genfonts.js        # vygeneruje fonts.css (32 inštancií osi šírky)
node render.js          # 450 PNG snímok 1080×1920 → frames/
python3 -I sound.py     # audio.wav
# loudnorm + mux, viď README histórie projektu
```

`node shot.js 3.8 8.8 13.2` vykreslí jednotlivé snímky na kontrolu.
