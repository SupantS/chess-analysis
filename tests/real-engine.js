// node tests/real-engine.js   Checks the site with the real Stockfish. Results vary a little between runs, so they are printed, not compared.
const path = require('path');
const { serve, launch, wait } = require('./browser.js');
const i = process.argv.indexOf('--root'),
  root = i < 0 ? path.join(__dirname, '..') : path.resolve(process.argv[i + 1]);
const GAME =
  '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0';
(async () => {
  const server = await serve(root),
    browser = await launch(),
    page = await browser.newPage(`http://127.0.0.1:${server.address().port}/index.html`, {
      real: true,
    });
  const until = async (what, fn) => {
    const t = Date.now();
    while (!(await page.run(fn))) {
      if (Date.now() - t > 60000) throw Error('too slow: ' + what);
      await wait(50);
    }
    return ((Date.now() - t) / 1000).toFixed(1) + ' s';
  };
  const click = (s) => page.run((s) => document.querySelector(s).click(), s);
  let code = 0;
  try {
    await page.open('#play');
    await click('[data-bot="3"]');
    await click('#pstart');
    await page.run(() => {
      __T.tap('e2');
      __T.tap('e4');
    });
    console.log(
      'Computer (Rook) replied after',
      await until('reply', () => document.querySelectorAll('#moves [data-p]').length === 2),
    );
    console.log(
      'Coach explained both moves after',
      await until(
        'coach',
        () =>
          !document.querySelector('#say .bub, .foe')?.textContent.includes('Looking') &&
          !!document.querySelector('#say .chip'),
      ),
    );
    console.log(
      '  ',
      await page.run(() => document.querySelector('#say').innerText.replace(/\n/g, ' ')),
    );
    await page.go('review');
    await page.run((g) => __T.type('#pgn', g), GAME);
    await click('#rvpgn');
    console.log(
      'Review of 33 moves took',
      await until('review', () => !!document.querySelector('.sum')),
    );
    console.log(
      await page.run(() =>
        document.querySelector('.sum').innerText.replace(/\t/g, ' ').replace(/\n+/g, ' | '),
      ),
    );
    const errors = await page.run(() => __T.errors);
    console.log('Errors:', errors.length ? errors : 'none');
    if (errors.length) code = 1;
  } catch (e) {
    console.log('FAIL', e.message);
    code = 1;
  }
  await browser.close();
  server.close();
  process.exit(code);
})();
