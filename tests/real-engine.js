// node tests/real-engine.js   Checks the site with the real Stockfish. Results vary a little between runs, so they are printed, not compared.
const path = require('path');
const { serve, launch, wait } = require('./browser.js');
const i = process.argv.indexOf('--root'),
  root = i < 0 ? path.join(__dirname, '..') : path.resolve(process.argv[i + 1]);
const GAME =
  '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0';

// A page with helpers that wait for something to appear
async function openPage(browser, base) {
  const page = await browser.newPage(base, { real: true });
  page.until = async (what, fn) => {
    const started = Date.now();
    while (!(await page.run(fn))) {
      if (Date.now() - started > 60000) throw Error('too slow: ' + what);
      await wait(50);
    }
    return ((Date.now() - started) / 1000).toFixed(1) + ' s';
  };
  page.press = (s) => page.run((s) => document.querySelector(s).click(), s);
  page.play = (from, to) =>
    page.run(
      (a, b) => {
        __T.tap(a);
        __T.tap(b);
      },
      from,
      to,
    );
  await page.open('#play');
  return page;
}
const replied = () =>
  document.querySelectorAll('#moves [data-p]').length % 2 === 0 &&
  !!document.querySelector('#say .chip') &&
  !document.querySelector('#panel').innerText.includes('Looking at');

async function normalUse(page) {
  const out = [];
  await page.press('[data-bot="3"]');
  await page.press('#pstart');
  await page.play('e2', 'e4');
  out.push(
    'Computer replied and the coach explained both moves after ' +
      (await page.until('reply', () => document.querySelectorAll('#moves [data-p]').length === 2)),
  );
  await page.until('coach', replied);
  await page.go('review');
  await page.run((g) => __T.type('#pgn', g), GAME);
  await page.press('#rvpgn');
  out.push(
    'Review of 33 moves took ' +
      (await page.until('review', () => !!document.querySelector('.sum'))),
  );
  out.push(
    await page.run(() =>
      document.querySelector('.sum').innerText.replace(/\t/g, ' ').replace(/\n+/g, ' | '),
    ),
  );
  return out;
}

async function silentEngine(page) {
  const out = [];
  await page.press('#pstart');
  await page.play('e2', 'e4');
  await page.until('reply', replied);
  await page.run(() => __T.workers.at(-1).terminate()); // from now on the engine never answers
  await page.play('d2', 'd4');
  out.push(
    'Silent engine: message shown after ' +
      (await page.until('message', () => !!document.querySelector('#pretry'))),
  );
  out.push(
    '  ' + (await page.run(() => document.querySelector('#say').innerText.replace(/\n/g, ' '))),
  );
  await page.press('#pretry');
  out.push(
    'Try again: the game went on after ' +
      (await page.until('second reply', replied)) +
      ', engines started: ' +
      (await page.run(() => __T.workers.length)),
  );
  await page.press('#presign');
  await page.press('#presign');
  await page.press('#c-yes');
  out.push(
    'Review after the restart took ' +
      (await page.until('review', () => !!document.querySelector('.sum'))),
  );
  return out;
}

(async () => {
  const server = await serve(root);
  const browser = await launch();
  const base = `http://127.0.0.1:${server.address().port}/index.html`;
  let failed = false;
  await Promise.all(
    [
      [normalUse, 0],
      [silentEngine, 3],
    ].map(async ([test, expectedErrors]) => {
      const page = await openPage(browser, base);
      try {
        console.log((await test(page)).join('\n'));
        const errors = await page.run(() => __T.errors);
        console.log(`${test.name}: ${errors.length} logged errors ${errors.join('; ')}\n`);
        if (errors.length > expectedErrors) failed = true;
      } catch (e) {
        console.log(`FAIL ${test.name}: ${e.message}`);
        failed = true;
      }
    }),
  );
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
