import { title } from './preview.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
export default async function previewTest({ size, run, call, check, errs, delay, shot }) {
  await size(1160, 945);
  await call('Page.navigate', { url: pathToFileURL(resolve('outputs/' + title)).href });
  for (let i = 0; i < 55; i++) {
    if (await run(`typeof document.querySelector('iframe')?.contentWindow?.jumpTo==='function'`)) break;
    await delay(90);
  }
  await check(
    `typeof ui().jumpTo==='function' && ui().document.body.dataset.view==='today'&&ui().document.querySelector('.buddy-home')`,
    'standalone file opens on home with companion'
  );
  await shot('dev/checks/desktop.png');
  for (const [key, selector] of [
    ['overview', '.day-energy'],
    ['tomorrow', '.agenda-back'],
    ['month23', '.calDays.expanded'],
    ['drink', '.drink-cups'],
    ['drinkSetup', '#hStart'],
    ['dailyMotion', '.effort-top'],
    ['smoke', '.quit-summary'],
    ['sports23', '.sport-tracks'],
    ['liveMap', '.route-window.live .route-pin.here'],
    ['pastMap', '.route-window .route-pin.finish'],
    ['motionFocus', '.motion-count'],
    ['chat', '.buddy-welcome'],
    ['riceRoll', '.buddy-review'],
    ['buddyDemo', '.buddy-detail'],
    ['cameraDemo', '.buddy-receipt img'],
    ['postponeDemo', '.swap-calendar'],
    ['adjustDemo', '#sheet .basketRow'],
    ['drafts', '.draft-preview, #sheet .sf-row'],
    ['remind', '.meal-times'],
    ['atlas', '.atlas-grid'],
    ['desk', '.sf-banner'],
    ['choice', '.recipeTile'],
    ['readyMeals', '.pick-filters'],
  ]) {
    await run(`document.querySelector('[data-jump="${key}"]').click()`);
    await delay(key === 'cameraDemo' ? 1300 : 210);
    await check(`!!ui().document.querySelector("${selector}")`, 'standalone shortcut ' + key);
  }
  await run(
    `document.querySelector('#reset').click();document.querySelector('details').open=true;document.querySelector('[data-jump="cycle"]').click()`
  );
  await check(`ui().document.body.innerText.includes('用 AI 生成')`, 'AI cycle entry is still available');
  await run(`ui().document.querySelector('.sf-cta').click()`);
  await delay(1850);
  await check(
    `ui().document.querySelectorAll('.cycle-map .cycle-line[data-index]').length===8`,
    'standalone AI simulation, 8 weeks'
  );
  await run(`ui().document.querySelector('.cycle-line[data-index="7"] button:first-child').click()`);
  await check(
    `ui().document.querySelectorAll('.cycle-agenda button').length===7`,
    'week eight available as a complete timetable'
  );
  await run(
    `ui().document.querySelector('.sf-seg button:nth-child(2)').click();ui().document.querySelector('.cycle-agenda button:last-child').click();ui().document.querySelector('.sf-cta').click()`
  );
  await check(`ui().eval('state.guide.cycle.days.length')===56`, 'apply entire preview from final day');
  for (const t of [
    'onboard',
    'height',
    'cycle',
    'week',
    'plans',
    'lesson',
    'outdoor',
    'gym',
    'set',
    'weigh',
    'play',
    'meal',
    'stats',
    'medals',
    'series',
    'score',
    'diet',
    'today',
    'multi',
    'recorded',
    'settings',
    'resume',
  ]) {
    await run(`document.querySelector('[data-jump="${t}"]').click()`);
    await delay(190);
    if (t === 'play' || t === 'set')
      await check(
        `ui().document.querySelector('#sheet').dataset.view==='${t === 'play' ? 'sf-player' : 'sf-gym'}'&&ui().document.querySelector('video')`,
        'opens the correct training type'
      );
    if (t === 'multi')
      await check(
        "ui().document.querySelectorAll('.parsed-item').length===4",
        'multi meal in offline preview'
      );
    if (t === 'recorded')
      await check("!!ui().document.querySelector('.actual-recap')", 'actual meal separate from plan');
    if (t === 'resume')
      await check(
        "ui().document.querySelector('.sf-hero').innerText.includes('继续训练')",
        'resume in preview'
      );
    console.log(
      t,
      await run(
        `[ui().document.body.dataset.view,ui().document.querySelector('#overlay').hidden?'':ui().document.querySelector('#sheet').dataset.view]`
      )
    );
  }
  await run(`document.querySelector('#reset').click()`);
  await delay(300);
  await check(
    '!ui().document.body.innerText.includes("稍后继续")&&ui().document.body.dataset.view==="today"&&ui().eval("!state.sfLive")',
    'reset'
  );
  await size(360, 758);
  await delay(240);
  await check('ui().innerWidth===360&&ui().innerHeight===758', 'mobile screen');
  await shot('dev/checks/mobile.png');
}
