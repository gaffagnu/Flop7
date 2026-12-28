# Flop 7 point

Pointtæller til kortspil. En lille webapp uden afhængigheder og uden build.

- Vælg spil, når du starter: hvert spil har sine egne regler, farver og mål.
  - **Flop 7** (til 200): Tryk på de kort, spilleren har. Appen regner x2, bonuskort og +15 for 7 talkort med.
  - **500** (dansk rommy, til 500): Tæl kortene på bordet (plus) og på hånden (minus). Joker 25, es 15, 10 og billedkort 10, 2 til 9 giver 5. Straffen på -50 for at tage bunken uden at kunne lægge ned noteres undervejs og regnes med, når spillerens kort er talt.
- Gem spillere og hold, og kryds af, hvem der er med. Rækkefølgen, du vælger dem i, er spillerækkefølgen.
- 2 til 18 spillere, valgfrit mål, fortryd og rettelse af tidligere runder.
- Del spillere, hold, spil og point live i en gruppe med QR-kode, link eller kode på 12 tegn.
- Virker offline. Alle data ligger i browseren (localStorage) på den enkelte enhed og hos dem, der er med i gruppen.

## Grupper

Telefonerne taler direkte sammen med WebRTC ([Trystero](https://github.com/dmotz/trystero)), så der er ingen server og ingen central kopi. Offentlige Nostr-relæer og STUN-servere hjælper kun telefonerne med at finde hinanden. De ser IP-adresser, men ikke koden, navne eller point.

- To telefoner udveksler data, når appen er åben på begge. Nyeste ændring af hver post vinder (`sync.js`).
- Alle med koden kan se og rette alt i gruppen.
- Der er ingen TURN-server. På nogle mobilnet kan telefonerne derfor ikke nå hinanden, og så hjælper samme Wi-Fi.
- `?profil=2` giver et ekstra datasæt i samme browser, så en gruppe kan prøves af på én maskine.

`vendor/` er pakket med esbuild: `p2p.js` er `joinRoom` fra `trystero`, og `qr.js` er `qrcode-generator` og `jsqr`. Licenser står i `vendor/LICENSES.txt`.

## GitHub Pages

Settings > Pages > Source: Deploy from a branch > `main` og `/ (root)`.

## Installer på iPhone

Åbn siden i Safari, og vælg Share > Add to Home Screen.

## Nyt spil

Tilføj spillet i `GAMES` (`game.js`), dets knapper i `PADS` (`app.js`) og dets farver i `style.css`. Spillere, hold, runder, fortryd og historik er fælles.

## Lokalt

```sh
python3 -m http.server 8000
node test.js
```

Hobbyprojekt.
