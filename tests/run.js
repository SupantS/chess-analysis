// node tests/run.js                 compare the site with the saved baseline
// node tests/run.js --update        save the current behaviour as the baseline
// Options: --root <folder>  test another copy     --only <text>  run matching scenarios only
const fs = require('fs'),
  path = require('path');
const { serve, launch } = require('./browser.js');
const scenarios = require('./scenarios.js');
const opt = (n) => {
  const i = process.argv.indexOf('--' + n);
  return i < 0 ? '' : process.argv[i + 1];
};
const update = process.argv.includes('--update'),
  root = path.resolve(opt('root') || path.join(__dirname, '..')),
  only = opt('only');
const folder = path.join(__dirname, 'baseline'),
  output = path.join(__dirname, 'output');

function firstDifference(a, b, at = '') {
  if (a === b) return null;
  if (typeof a === 'string' && typeof b === 'string') {
    let i = 0;
    while (a[i] === b[i]) i++;
    return `${at}\n      was: ${a.slice(Math.max(0, i - 40), i + 80)}\n      now: ${b.slice(Math.max(0, i - 40), i + 80)}`;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = firstDifference(
        a[k],
        b[k],
        `${at}/${Array.isArray(a) && a[k]?.label ? `${k} "${a[k].label}"` : k}`,
      );
      if (d) return d;
    }
    return null;
  }
  return `${at}: was ${JSON.stringify(a)}, now ${JSON.stringify(b)}`;
}

(async () => {
  const started = Date.now(),
    server = await serve(root),
    base = `http://127.0.0.1:${server.address().port}/index.html`,
    browser = await launch();
  const list = Object.entries(scenarios).filter(([n]) => n.includes(only)),
    failed = [];
  // the slowest scenarios start first, so the whole run ends sooner
  const slow = ['layout', 'logic', 'pgn-review', 'openings-practice', 'openings-lessons'];
  list.sort(([a], [b]) => slow.includes(b) - slow.includes(a));
  let steps = 0;
  fs.mkdirSync(folder, { recursive: true });
  const work = async () => {
    for (let job; (job = list.shift());) {
      const [name, { options, run }] = job,
        page = await browser.newPage(
          options?.file ? 'file:///' + root.replace(/\\/g, '/') + '/index.html' : base,
          options,
        );
      try {
        await Promise.race([
          new Promise((_, no) =>
            setTimeout(() => no(Error('took longer than 60 s')), 60000).unref(),
          ),
          run(page, {
            shot: (n) => page.shot(path.join(update ? folder : output, 'screens', n + '.png')),
          }),
        ]);
        const t = await page.run(() => ({ errors: __T.errors, engine: __T.log }));
        const now = JSON.parse(
            JSON.stringify({ steps: page.steps, errors: t.errors, engine: t.engine }),
          ),
          file = path.join(folder, name + '.json');
        steps += now.steps.length;
        if (update) fs.writeFileSync(file, JSON.stringify(now, null, 1) + '\n');
        const d = firstDifference(JSON.parse(fs.readFileSync(file, 'utf8')), now);
        if (d) failed.push(name);
        console.log(
          `${d ? 'FAIL' : 'ok  '} ${name} (${now.steps.length} checks${now.errors.length ? `, ${now.errors.length} logged errors` : ''})${d ? '\n    ' + d : ''}`,
        );
      } catch (e) {
        failed.push(name);
        console.log(`FAIL ${name} after "${page.steps.at(-1)?.label}"\n    ${e.message}`);
      }
      await page.close();
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  await browser.close();
  server.close();
  console.log(
    `\n${failed.length ? 'FAILED: ' + failed.join(', ') : 'All scenarios ' + (update ? 'saved' : 'match the baseline')} | ${steps} checks | ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
  process.exit(failed.length ? 1 : 0);
})();
