# Kitchen Table tests

Browser tests that play the game the way people do: one to five Chromium players join a table through a local
PeerJS signaling server, with fake microphones. Scryfall and the deck sites are replaced with stand-ins, so the tests
need nothing from the internet besides installing packages. The archived webcam table's tests are in
`archive/webcam/tests`.

Run them:

```
npm ci --prefix tests
cd tests
npx playwright install chromium   # first time only
npx playwright test
```

`support/fixtures.mjs` generates the test pictures, fake camera video and fake microphone audio into `.fixtures/`.
GitHub runs these tests on every pull request and every change to `main` (`.github/workflows/tests.yml`).
