# Flop 7 point

Pointtæller til kortspil. En lille webapp uden afhængigheder og uden build.

- Vælg spil, når du starter: hvert spil har sine egne regler, farver og mål.
  - **Flop 7** (til 200): Tryk på de kort, spilleren har. Appen regner x2, bonuskort og +15 for 7 talkort med.
  - **500** (dansk rommy, til 500): Tæl kortene på bordet (plus) og på hånden (minus). Joker 25, es 15, 10 og billedkort 10, 2 til 9 giver 5.
- Gem spillere og hold, og kryds af, hvem der er med. Rækkefølgen, du vælger dem i, er spillerækkefølgen.
- 2 til 18 spillere, valgfrit mål, fortryd og rettelse af tidligere runder.
- Virker offline. Alle data ligger i browseren (localStorage) på den enkelte enhed.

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
