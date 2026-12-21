'use strict';
const todayKey = () => today();
const dateFloor = (d) => shift(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
const weekOf = (d) => Array.from({ length: 7 }, (_, i) => shift(dateFloor(d), i));
const shortLabel = (d) => (d === today() ? '今天' : d === shift(today(), 1) ? '明天' : shortDay(d));
const weekday = (d) => weekdayNames[new Date(d + 'T12:00:00').getDay()];
const clip = (x, l, h) => Math.min(h, Math.max(l, x));
const percent = (n, total) => clip(total ? Math.round((100 * n) / total) : 0, 0, 100);
const digits = (i) => String(Math.floor(i)).padStart(2, '0');
const formatDuration = (n, full = false) => {
  n = Math.max(0, Math.floor(n || 0));
  return (n >= 3600 || full ? digits(n / 3600) + ':' : '') + digits((n % 3600) / 60) + ':' + digits(n % 60);
};
const kilo = (n) => Number((Number(n || 0) / 1000).toFixed(2));
const paceStr = (s, m) => (m >= 20 && s > 0 ? formatDuration((s * 1000) / m) : '—');
const glyph = (icon, act, label, style = '') =>
  `<button type="button" class="sf-icon ${style}" aria-label="${esc(label)}" onclick="${act}">${ic(icon)}</button>`;
const svgn = (path) =>
  `<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const sfIcons = {
  today: svgn(
    '<path d="M3 9.8 11 3.5a1.7 1.7 0 0 1 2 0l8 6.3v9.4a1.8 1.8 0 0 1-1.8 1.8H15v-6H9v6H4.8A1.8 1.8 0 0 1 3 19.2Z"/>'
  ),
  sports: svgn(
    '<path d="m3 12 2.7 2.7M2 15l3-3 7 7-3 3M12 5l3-3 7 7-3 3zM6 17.9l2 2m8-16 4 4m-10.5 6.5 5-5m-2.7 7.3 5-5M2 17.5l4.5 4.5"/>'
  ),
  mine: svgn('<circle cx="12" cy="7.5" r="4.5"/><path d="M3.8 21a8.3 6.6 0 0 1 16.4 0"/>'),
};
const sfMark = `<svg viewBox="0 0 32 32" width="25" height="25" aria-hidden="true"><rect width="32" height="32" rx="10" fill="#17222b"/><path fill="#60f3bd" d="M6 19 15 6h7l-5 8h9L14 27h-4l5-8Z"/></svg>`;
const pict = (i, mode = '') =>
  `<span class="sf-art ${mode} photo${Number(i)}" aria-hidden="true"><span></span></span>`;
const panel = (s, cl = '') => `<section class="sf-card ${cl}">${s}</section>`;
const linebar = (n, cl = '') =>
  `<span class="sf-meter ${cl}"><i style="width:${clip(n, 0, 100)}%"></i></span>`;
const sfTitle = (h, extra = '', action = '') =>
  `<div class="sf-title"><h2>${esc(h)}</h2>${action && extra ? button(esc(extra) + ic('chevron_right'), action, 'sf-text') : extra}</div>`;
const sfTop = (title, extra = '', sub = '') =>
  `<header class="sf-top"><div><h1>${esc(title)}</h1>${sub ? `<small>${esc(sub)}</small>` : ''}</div>${extra}</header>`;
const stat = (s, k, u = '') =>
  `<div class="sf-stat"><b>${esc(s)}${u ? `<em>${esc(u)}</em>` : ''}</b><small>${esc(k)}</small></div>`;
const sfRow = (text, sub, fn, prefix = '', suffix = ic('chevron_right'), style = '') =>
  button(prefix + brief(text, sub) + suffix, fn, 'sf-row ' + style);
function switchRow(title, note, action, icon, checked) {
  return `<button type="button" class="sf-row sf-option" role="switch" aria-checked="${!!checked}" onclick="${action}">${icon}${brief(title, note)}<span class="sf-switch" aria-hidden="true"></span></button>`;
}
const markIcon = (i, cl = '') => `<span class="sf-bubble ${cl}">${ic(i)}</span>`;
const sfPill = (label, fn, active = false, cl = '') =>
  `<button class="sf-pill ${cl}" aria-pressed="${active}" onclick="${fn}">${label}</button>`;
const segment = (items, key, fn, cl = '') =>
  `<div class="sf-seg ${cl}">${items.map(([id, title]) => sfPill(esc(title), `${fn}('${id}')`, key === id)).join('')}</div>`;
const callTo = (title, fn, ico = '') => button((ico ? ic(ico) : '') + title, fn, 'sf-cta');
const softTo = (title, fn, ico = '') => button((ico ? ic(ico) : '') + title, fn, 'sf-soft');
const sfEmpty = (h, t = '', btn = '') =>
  `<div class="sf-empty"><b>${esc(h)}</b>${t ? `<p>${esc(t)}</p>` : ''}${btn}</div>`;
const sfHeader = (title, back, extra = '') =>
  `<div class="sf-detail-head">${glyph('arrow_back', back, '返回')}<strong>${esc(title)}</strong>${extra || '<span></span>'}</div>`;
const sfShow = (title, body, key, back = 'shut()', footer = '', extra = '', style = '') => {
  const tools = workoutTools(key, extra);
  const preview = drawer === key ? $('motion-preview') : null;
  fullSheet(title, '', key, { back, footer });
  const panel = $('sheet');
  panel.querySelector('.flow-head').outerHTML = sfHeader(title, back, tools);
  if (preview && pinPreview) panel.prepend(preview);
  panel.querySelector('strong').id = 'sheet-title';
  panel.querySelector('.flow-scroll').innerHTML = `<div class="sf-in ${style}">${body}</div>`;
  panel.dataset.returnTo = back;
};
function sfDismiss() {
  if (!drawer || !drawer.startsWith('sf-')) return false;
  const el = $('sheet').querySelector('.sf-detail-head button') || $('sheet').querySelector('[data-go-back]');
  if (el) el.click();
  else shut();
  return true;
}
function switchFeature(key) {
  if (key === 'today' && ['diet', 'plans'].includes(tab)) return returnFromAgenda();
  if (key === 'today') day = today();
  if (key === 'diet' || key === 'plans') {
    // Keep the selected date when crossing between the training and meal calendars.
    if (key === tab || !['diet', 'plans', 'today'].includes(tab)) guideDayOffset = 0;
    calendarMonth = '';
  }
  visit(key);
}
function sfNavigate() {
  const items = [
    ['today', '今日'],
    ['sports', '运动'],
    ['mine', '我的'],
  ];
  const active = ['stats', 'habits', 'chat'].includes(tab)
    ? 'mine'
    : ['plans', 'diet'].includes(tab)
      ? 'today'
      : tab;
  return items
    .map(
      ([id, title]) =>
        `<button aria-label="${title}" aria-current="${active === id ? 'page' : 'false'}" class="${active === id ? 'active' : ''}" onclick="switchFeature('${id}')">${sfIcons[id]}<span>${title}</span></button>`
    )
    .join('');
}
function sfRefresh() {
  const first = needsPurpose();
  document.body.dataset.view = first ? 'purpose' : tab;
  $('nav').hidden = first || tab === 'chat';
  $('page').classList.toggle('purpose-page', first);
  if (first) {
    $('page').innerHTML = welcomePage();
    $('nav').innerHTML = '';
    return;
  }
  const sub = ['stats', 'habits'].includes(tab);
  const head = sub ? button(ic('arrow_back') + ' 我的', "visit('mine')", 'link backMine') : '';
  $('page').innerHTML =
    head +
    `<div class="page-content sf-main">${({ today: drawDay, chat, plans: scheduleHub, sports: drawSports, stats, habits, mine: personHub, diet: nutritionHub }[tab] || drawDay)()}</div>`;
  $('nav').innerHTML = sfNavigate();
  if (tab === 'sports') alignSelected($('page'));
  if (tab === 'chat') chatBottom();
  autoWeather();
  if (tab === 'stats') requestAnimationFrame(drawWeight);
}
function welcomePage() {
  const imgs = [0, 1, 4, 2, 3];
  return `<div class="sf-brand">${sfMark}一餐日记</div>
 <div class="sf-welcome"><h1>你最想改变什么？</h1><p>先选一个目标，之后随时可以调整。</p>
 ${Object.entries(guideGoals)
   .map(([id, label], n) =>
     button(
       pict(imgs[n]) + brief(label, purposeCopy[id]) + ic('chevron_right'),
       `beginPurpose('${id}')`,
       'sf-goal'
     )
   )
   .join('')}</div>`;
}
const hasGuide = () => state.guide && !recordingOnly(state.guide);
const movesOn = (d) => state.exercise.filter((x) => x.day === d);
const weekLogs = (d) =>
  state.exercise.filter((x) => x.day >= dateFloor(d) && x.day <= shift(dateFloor(d), 6));
const realSeconds = (logs) => logs.reduce((s, x) => s + (x.seconds ?? 60 * x.minutes), 0);
const countedMinutes = (logs) => round(realSeconds(logs) / 60);
const sfDistance = (logs) => sum(logs, 'metres');
const sfDayCount = (logs) => new Set(logs.map((x) => x.day)).size;
const entry = (icon, label, fn, cl = '') =>
  button(markIcon(icon, cl) + `<span>${label}</span>`, fn, 'sf-entry');
function openBodyLog() {
  quickWeight(today());
}
function openSportLog(d = today()) {
  if (d > today()) return;
  day = d;
  logSheet('exercise');
}
function sfQuickMenu() {
  sheet(
    '快捷记录',
    `<div class="sf-grid-4">${entry('photo_camera', '拍照记餐', 'day=today();openCamera()')}${entry('search', '搜食物', 'day=today();newBasket()', 'amber')}${entry('directions_run', '记运动', 'openSportLog()', 'violet')}${entry('monitor_weight', '记体重', 'openBodyLog()', 'blue')}</div>`,
    'quickAdd'
  );
}
function trySpeech(text) {
  if (bridge) {
    bridge.speak(text);
    return;
  }
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  speechSynthesis.cancel();
  const s = new SpeechSynthesisUtterance(text);
  s.lang = 'zh-CN';
  speechSynthesis.speak(s);
}
function stopSpeech() {
  if (bridge) bridge.stopSpeaking?.();
  else window.speechSynthesis?.cancel();
}
