'use strict';

// The main calendar follows today until the reader deliberately chooses another date.
let homePicked = '';
const homeDate = () => homePicked || today();
function selectHomeDate(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '1901-01-01' || d > '2199-12-31') return;
  homePicked = d === today() ? '' : d;
  guideDayOffset = daysBetween(lastToday, d);
  calendarMonth = '';
  render();
  window.scrollTo(0, 0);
}
function returnFromAgenda() {
  visit('today', guideDate());
}
function agendaDetailHeader(name, actions = '', caption = '') {
  return `<header class="hub-header">${glyph('arrow_back', 'returnFromAgenda()', '返回所选日期')}<div class="grow"><h1>${esc(name)}</h1>${caption ? `<small>${esc(caption)}</small>` : ''}</div>${actions}</header>`;
}
function agendaHasLog(d) {
  return !!(
    movesOn(d).length ||
    meals(d).length ||
    (state.pinWater !== false && state.water.some((v) => v.day === d && v.ml > 0)) ||
    (state.pinSmoke !== false && state.quit?.logs?.[d])
  );
}
function agendaCalendar(d) {
  const now = today(),
    tomorrow = shift(now, 1),
    yesterday = shift(now, -1);
  const title =
    d === now ? '今日' : d === tomorrow ? '明天' : d === yesterday ? '昨天' : d > now ? '计划' : '回顾';
  const label = (now.slice(0, 4) === d.slice(0, 4) ? '' : d.slice(0, 4) + '年') + shortDay(d);
  const head = `<header class="agenda-head">
    <h1>${title}</h1>
    <button type="button" class="agenda-date" aria-expanded="${!!calendarMonth}" aria-label="选择日期，${d} ${weekday(d)}" onclick="toggleHomeMonth()">${label}<span>${weekday(d)}</span>${ic(calendarMonth ? 'expand_less' : 'expand_more')}</button>
    <span class="agenda-spacer" aria-hidden="true"></span>
    ${d === now ? weatherChip() + glyph('add', 'sfQuickMenu()', '快捷记录', 'sf-plus') : button('回今天', `selectHomeDate(today())`, 'agenda-back')}
    </header>`;
  if (calendarMonth) return head + planCalendar(d);
  const strip = Array.from({ length: 7 }, (_, i) => {
    const key = shift(d, i - 3),
      selected = key === d;
    const text =
      key === now ? '今天' : key === tomorrow ? '明天' : key === yesterday ? '昨天' : weekday(key).slice(-1);
    const logged = agendaHasLog(key);
    const current = key === now;
    const name =
      key + ' ' + weekday(key) + (text.length === 2 ? ' ' + text : '') + (logged ? '，有记录' : '');
    return `<button type="button" data-date="${key}" class="${current ? 'is-today ' : ''}${logged ? 'is-logged' : ''}" aria-label="${esc(name)}" aria-pressed="${selected}"${current ? ' aria-current="date"' : ''} onclick="selectHomeDate('${key}')"><span>${text}</span><b>${Number(key.slice(-2))}</b></button>`;
  }).join('');
  return head + `<div class="agenda-week" role="group" aria-label="选择一天，可左右滑动换周">${strip}</div>`;
}
function toggleHomeMonth() {
  calendarMonth = calendarMonth ? '' : homeDate().slice(0, 8) + '01';
  render();
}
function installWeekGestures() {
  let start = null;
  const page = $('page');
  page.addEventListener('pointerdown', (e) => {
    start = null;
    const strip = e.target.closest('.agenda-week');
    if (!strip || e.button !== 0 || !e.isPrimary) return;
    start = { id: e.pointerId, x: e.clientX, y: e.clientY, strip };
  });
  page.addEventListener('pointercancel', () => {
    start = null;
  });
  page.addEventListener('pointerup', (e) => {
    const from = start;
    start = null;
    if (!from || e.pointerId !== from.id || !from.strip.isConnected || tab !== 'today') return;
    const dx = e.clientX - from.x,
      dy = e.clientY - from.y;
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    e.preventDefault();
    selectHomeDate(shift(homeDate(), dx < 0 ? 7 : -7));
  });
  page.addEventListener('keydown', (e) => {
    if (!e.target.closest('.agenda-week') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    selectHomeDate(shift(homeDate(), e.key === 'ArrowRight' ? 1 : -1));
    page.querySelector('.agenda-week [aria-pressed=true]')?.focus({ preventScroll: true });
  });
}
installWeekGestures();
function trainingCover(d) {
  const x = trainingOn(d),
    live = d === today() ? currentLive() : null;
  if (live) return liveCard(live);
  if (x) return heroCard(x, completedRecord(x, movesOn(d)));
  if (beyondCycle(state.guide, d)) return cycleNext(d);
  if (recordingOnly(state.guide)) return recordingPlanCard();
  if (state.guide?.start > d) {
    return panel(
      sfRow(
        '训练还未开始',
        shortDay(state.guide.start) + ' 开始第一天',
        `visit('today','${state.guide.start}')`,
        markIcon('event')
      )
    );
  }
  return startCard();
}
function habitRecap(d) {
  const ml = state.pinWater !== false ? drunkOn(d) : 0;
  const log = state.pinSmoke !== false && state.quit?.logs?.[d];
  const water = ml > 0 ? `<span>${ic('local_drink')}饮水 <b>${ml} ml</b></span>` : '';
  const status = log?.clean ? '已记无烟' : log?.cigarettes != null ? `吸烟 ${log.cigarettes} 支` : '';
  const smoke = status ? `<span>${ic('spa')}戒烟 <b>${esc(status)}</b></span>` : '';
  return water || smoke
    ? `<section aria-label="习惯记录" class="habit-recap">${water}${smoke}</section>`
    : '';
}
function habitShortcuts() {
  const q = state.quit;
  const water = state.pinWater !== false,
    smoke = state.pinSmoke !== false;
  if (!water && !smoke) return '';
  let part = '';
  if (water) {
    const goal = drinkingGoal(),
      ml = drunkOn(today()),
      cup = waterConfig().cup;
    part += `<div class="habit-cell water-shortcut" style="--fill:${drinkPercent(ml, goal)}%">
      <button type="button" class="habit-main" onclick="waterPlan()"><span>${ic('local_drink')}饮水</span><b>${ml}<small>${goal ? ' / ' + goal : ''} ml</small></b></button>
      ${glyph('add', `fuelWater(${cup})`, `记一杯水，${cup} 毫升`, 'habit-add')}</div>`;
  }
  if (smoke) {
    const t = today(),
      daily = q?.logs?.[t],
      elapsed = q ? daysBetween(q.date, t) : 0;
    const caption = !q
      ? '设置计划'
      : elapsed < 0
        ? '还有 ' + -elapsed + ' 天'
        : daily?.clean
          ? '已记无烟'
          : daily?.cigarettes != null
            ? `已记 ${daily.cigarettes} 支`
            : `计划第 ${elapsed + 1} 天`;
    part += `<button type="button" class="habit-cell smoke-shortcut" onclick="${q ? 'smokeOverview()' : 'quitSetup()'}"><span class="habit-main"><span>${ic('spa')}戒烟</span><b>${esc(caption)}</b></span>${ic('chevron_right')}</button>`;
  }
  return `<section aria-label="日常习惯" class="habit-pair">${part}</section>`;
}
function smokeOverview() {
  const q = state.quit;
  if (!q) return quitSetup();
  const log = q.logs?.[today()];
  const t = daysBetween(q.date, today());
  const total = Object.entries(q.logs || {}).filter(
    ([d, x]) => d >= q.date && d <= today() && x.clean
  ).length;
  const status = t < 0 ? `距戒烟日 ${-t} 天` : `戒烟计划第 ${t + 1} 天`;
  sfShow(
    '戒烟计划',
    panel(
      `<div class="sf-stats">${stat(total, '记录无烟', '天')}${stat(log?.cigarettes ?? '—', '今日吸烟', '支')}</div>`,
      'quit-summary'
    ) +
      sfTitle(status, '调整计划', 'quitSetup()') +
      panel(
        sfRow(
          '今天的记录',
          log?.clean ? '已确认无烟' : log ? '已记录，可修改' : '填写今天的吸烟支数',
          'smokeLog()',
          markIcon('edit', 'blue')
        ) +
          sfRow(
            '戒烟回顾提醒',
            state.schedules?.quit || '设置每天提醒时间',
            'setReminders()',
            markIcon('notifications_none', 'amber')
          )
      ) +
      sfTitle('想抽烟时') +
      panel(
        sfRow(
          copingSteps[q.strategy] || '试试替代行动',
          '查看其他选择，记录一次应对',
          'cravingSheet()',
          markIcon('spa')
        )
      ),
    'sf-smoke',
    'shut()',
    callTo('应对烟瘾', 'cravingSheet()', 'spa')
  );
}
function agendaFood(d) {
  const now = today(),
    future = d > now,
    history = d < now,
    planned = canMenu(d) && !history;
  const heading = history ? '饮食记录' : future ? '计划餐单' : '今日饮食';
  if (future && !planned) return '';
  const actions = sfTitle(heading, '饮食详情', `openDietAt('${d}')`);
  let tools = '';
  if (!future) {
    const nearby = planned && orderedSlots().some(canPlanSlot);
    tools = `<div class="agenda-meal-tools">
    ${button(ic('photo_camera') + '拍照记餐', `fuelPhoto('${d}')`, 'agenda-camera')}
    ${button(ic('search') + '搜食物', `addDishAt('${d}',${history ? 1 : slotNow()})`, 'agenda-find')}
    ${nearby ? button(ic('place') + '附近用餐', 'startNearby()', 'agenda-near') : button(ic('photo_library') + '选照片', `fuelPhoto('${d}',false)`, 'agenda-near')}
    </div>`;
  }
  const waiting = d === now && mealDrafts().length ? buddyToday() : '';
  return actions + tools + waiting + (planned ? mealPlanRows(d, !future) : loggedFoodRows(d));
}
function drawDay() {
  const d = homeDate(),
    now = today(),
    history = d < now,
    future = d > now;
  day = future ? now : d;
  const records = history ? movesOn(d) : [];
  const schedule = history
    ? records.length
      ? historyRows(records)
      : panel(sfRow('补记运动', '选择活动与时长', `openSportLog('${d}')`, markIcon('add')))
    : trainingCover(d);
  const title = history
    ? records.length
      ? sfTitle('运动记录', '补记运动', `openSportLog('${d}')`)
      : sfTitle('运动记录')
    : sfTitle(future ? '训练安排' : '今日训练', '计划总览', `dateToPlan('${d}')`);
  const main = `<section class="agenda-work">${title}${schedule}</section>`;
  const pending = d === now && mealDrafts().length > 0;
  return `<div class="agenda-root">${agendaCalendar(d)}${future ? '' : energyStrip(d)}${history ? habitRecap(d) : ''}${main}${
    d === now ? habitShortcuts() + focusNotice(d) : ''
  }${agendaFood(d)}${d === now && !pending ? buddyToday() : ''}</div>`;
}
