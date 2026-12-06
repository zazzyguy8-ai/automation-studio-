# Sheet fixtures

`events-week-1.csv` is thirteen rows as the scraper would leave them: scraper
columns only, no verdict columns, and every edge case the qualifier has to get
right rather than only the happy ones.

| row | what it is there to prove |
|---|---|
| Kabinet Klub (x2) | the same company found on two days is one business: the later row is a dedupe skip, not a second email |
| Nocny Vlak | flyers and no video still reaches the floor on the other three axes |
| Letni Pole | Czech dates (`12. cervna 2027`) and a `12k` follower count both parse |
| Rozhlasova Vlna | no domain, so three axes are unknown and the verdict is `later`, not `skip` |
| Stara Pumpa | silent since June: a dead account is a dead company |
| Wiener Nacht | Austria requires prior consent, so email is the wrong channel whatever it scores |
| Fala Dzwieku | Poland, same |
| Tiche Kino | the site cannot be read, which is our gap and not their disqualification |
| (no name) | a row that cannot be identified is reported, never guessed at |
| Divny Email | `nie je` is not an address: noted, and the verdict is a skip for having nowhere to write |
| Tramvaj Sound | `posts_30d` empty means unmeasured, not inactive |
| Bez Adresy | no address at all, and we never construct `info@` from the domain |

The three sites it points at live in `fixtures/sites/` (`kabinet-klub`,
`nocny-vlak`, `letne-pole`) and are served to the crawler by
`fixtureFetcher`, so the suite never touches the network. Every hostname ends
in `.test`, which cannot resolve, so a mistake in the test harness fails
loudly instead of quietly fetching a real company's website.
