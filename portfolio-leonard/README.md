# Portfólio — Leonard Friedmann

Statická stránka pre **friedmann-media.com**. Jeden súbor, žiadny build,
žiadne závislosti. Obrázky aj videá sú vnútri `index.html`.

## Čo nahrať na hosting

Do priečinka, ktorý na Webhouse hostingu patrí doméne friedmann-media.com:

| Súbor | Povinné | Čo to je |
|---|---|---|
| `index.html` | áno | Celé portfólio, 8,8 MB |
| `og.jpg` | áno | Náhľad pre maily, Slack, LinkedIn, iMessage |
| `robots.txt` | nie | Povoľuje indexovanie vyhľadávačmi |
| `.htaccess` | nie | Komprimácia a cache. Ak hosting nie je Apache, vymaž ho. |

## Po nahratí skontroluj

1. https://friedmann-media.com sa načíta a videá sa prehrávajú.
2. Link vlož do Slacku alebo si ho pošli cez iMessage — má sa ukázať
   oranžovo-čierny náhľad, nie holý text.
3. Ak náhľad nenabehne, pretlač cache na
   developers.facebook.com/tools/debug a linkedin.com/post-inspector

## Zmena kontaktu alebo textov

Všetko je v `index.html`. Mailová adresa je tam na troch miestach
(hlavička, kontaktná sekcia, pätička).
