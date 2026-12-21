'use strict';
const diningModes = {
  cook: '自己做',
  pack: '带饭',
  buy: '买现成',
  canteen: '食堂',
  out: '堂食',
  delivery: '外卖',
};
const diningPresets = {
  office: ['上班族', 'buy', 'canteen', 'delivery'],
  parent: ['居家带娃', 'cook', 'cook', 'cook'],
  student: ['在校生', 'buy', 'canteen', 'canteen'],
  shift: ['轮班工作', 'buy', 'pack', 'delivery'],
  home: ['自由安排', 'cook', 'cook', 'cook'],
};
const noStove = ['buy', 'canteen', 'out', 'delivery'];
function mealPrefs(p = state.guide) {
  const saved = state.guide && p && p.routine !== state.guide.routine ? null : state.dining;
  if (
    saved &&
    diningPresets[saved.role] &&
    saved.modes?.length === 3 &&
    saved.modes.every((x) => Object.prototype.hasOwnProperty.call(diningModes, x))
  )
    return saved;
  const role =
    { takeout: 'office', office: 'office', parent: 'parent', shift: 'shift' }[p?.routine] || 'home';
  const modes = diningPresets[role].slice(1);
  if (p?.routine === 'office') modes[1] = 'pack';
  if (p?.routine === 'takeout') modes[1] = 'delivery';
  return { role, modes, budget: 25 };
}
function givenPick(p, d, s) {
  return p.picks?.[d + '-' + s];
}
function mealMode(p, d, s) {
  const pick = givenPick(p, d, s);
  return (
    pick?.mode ||
    { 食堂选餐: 'canteen', 带饭: 'pack', 在家做: 'cook' }[pick?.scene] ||
    mealPrefs(p).modes[s] ||
    'buy'
  );
}
function diningChoices(p, d, s, mode = mealMode(p, d, s)) {
  if (mode === 'buy') return guideCandidates(p, s, true).filter(readyToBuy);
  const pool = guideCandidates(p, s),
    budget = mealPrefs(p).budget;
  const matches = {
    buy: /饭|豆浆|鸡蛋|牛奶|三明治|酸奶|玉米/,
    cook: /豆腐|番茄|燕麦|土豆|玉米|鸡蛋/,
    pack: /便当|饭|三明治|红薯/,
    canteen: /饭|鸡蛋|豆浆|玉米/,
    out: /饭|面|鸡蛋|豆浆|玉米/,
    delivery: /盖饭|荞麦面|鸡肉|米饭|三明治|豆浆/,
  };
  const ranked = pool.filter(
    (r) => matches[mode]?.test(r.name) && !(noStove.includes(mode) && /便当/.test(r.name))
  );
  const candidates = ranked.length >= 2 ? ranked : pool;
  const simple = candidates.filter((r) => !/三文鱼|虾仁|牛油果|蓝莓|金枪鱼|杏仁/.test(r.name));
  return budget <= 20 && simple.length >= 2 ? simple : candidates;
}
let calendarMonth = '',
  prefsDraft,
  modeOpen = -1;
function changeDay(date) {
  if (tab === 'today') return selectHomeDate(date);
  calendarMonth = '';
  guidePick(daysBetween(lastToday, date));
}
function monthMove(n) {
  const dt = new Date(calendarMonth + 'T12:00:00');
  dt.setMonth(dt.getMonth() + n);
  if (dt.getFullYear() > 1900 && dt.getFullYear() < 2200) calendarMonth = dateKey(dt);
  render();
}
function planCalendar(d) {
  const first = calendarMonth || d.slice(0, 8) + '01',
    expanded = !!calendarMonth;
  const monday = (date) => shift(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7));
  const start = expanded ? monday(first) : shift(d, -3),
    dt = new Date(first + 'T12:00:00');
  const length = expanded
    ? Math.ceil(
        (daysBetween(start, first) + new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate()) / 7
      ) * 7
    : 7;
  const arrow = (n) =>
    `<button type="button" class="turnPage" aria-label="${n > 0 ? '下' : '上'}一${expanded ? '月' : '周'}" onclick="${expanded ? `monthMove(${n})` : `changeDay('${shift(d, n * 7)}')`}">${ic(n > 0 ? 'chevron_right' : 'chevron_left')}</button>`;
  const days = Array.from({ length }, (_, i) => {
    const date = shift(start, i),
      isNow = date === today(),
      tracked = tab === 'today' ? agendaHasLog(date) : meals(date).length > 0,
      label = Number(date.slice(-2));
    return `<button type="button" data-date="${date}" aria-label="${date}${isNow ? ' 今天' : ''}${tracked ? '，有记录' : ''}" aria-pressed="${date === d}" class="${date === d ? 'selected ' : ''}${isNow ? 'now ' : ''}${expanded && date.slice(0, 7) !== first.slice(0, 7) ? 'other ' : ''}${tracked ? 'tracked' : ''}" onclick="changeDay('${date}')">${!expanded ? `<small>${isNow ? '今' : date === shift(today(), 1) ? '明' : weekday(date).slice(-1)}</small>` : ''}<b>${label}</b></button>`;
  }).join('');
  return `<section class="mealCal"><div class="calLine"><button class="monthSwitch" aria-expanded="${expanded}" onclick="calendarMonth='${expanded ? '' : first}';render()">${dt.getFullYear()}年${dt.getMonth() + 1}月 ${ic(expanded ? 'expand_less' : 'expand_more')}</button><span></span>${arrow(-1)}${button('今天', 'changeDay(today())', 'backNow')}${arrow(1)}</div>
 <div class="calDays ${expanded ? 'expanded' : ''}">${
   expanded
     ? '一二三四五六日'
         .split('')
         .map((x) => `<small>${x}</small>`)
         .join('')
     : ''
 }${days}</div></section>`;
}
function planWeather(d) {
  const place = state.weatherPlace,
    wd = weatherFor(d),
    shown = wd || weatherFor(today()) || weatherFor(state.weatherData?.current?.time.slice(0, 10) || today());
  const note =
    locationContext && locationContext !== 'nearDining'
      ? '精确定位中'
      : state.followWeather && positionNotice
        ? d === today() && cachedWeather()
          ? '上次 ' + forecastTime()
          : '重新定位'
        : weatherBusy
          ? '正在更新…'
          : weatherMessage
            ? '天气暂不可用'
            : shown
              ? (wd ? '' : '当地 ') + shown.summary.replace('当前 ', '')
              : place
                ? '刷新天气'
                : '查看当地天气';
  return `<div class="planWeather" data-date="${esc(d)}">${button(ic('location_on') + `<b>${esc(place?.name || '定位')}</b>` + ic('expand_more'), 'weatherPlaceSheet(false)', 'pickCity')}<span>${ic(shown?.summary.includes('晴') ? 'wb_sunny' : 'cloud_queue')}${esc(note)}</span><button class="turnPage" aria-label="${place ? '刷新天气' : '使用手机位置'}" onclick="refreshWeatherNow()">${ic(place ? 'refresh' : 'my_location')}</button></div>`;
}
function guidedPlans() {
  const p = state.guide;
  if (!p) return guideIntro();
  if (recordingOnly(p)) return recordingPlanCard();
  const d = guideDate(),
    w = guideWorkout(p, d);
  const header = `<div class="dayTop dineTitle"><h1>每日计划</h1>${button('调整计划', 'guideSetup()', 'link')}</div>${planWeather(d)}${planCalendar(d)}`;
  if (d < today()) {
    const logs = meals(d),
      rows = slots
        .map((label, i) => {
          const list = logs.filter((x) => x.slot === i);
          return list.length
            ? dailyRow(
                'restaurant',
                label,
                list.map((x) => x.name).join('、') + ' · ' + round(sum(list, 'k')) + ' 千卡',
                `day='${d}';visit('today');mealList(${i})`
              )
            : '';
        })
        .join('');
    return (
      header +
      dailyHead(shortDay(d) + ' · 饮食记录') +
      `<div class="paper">${rows || '<p class="note">这一天还没有用餐记录。</p>'}</div>` +
      button('回到今天', 'changeDay(today())', 'secondary wide')
    );
  }
  const menu = [0, 1, 2, 3]
    .sort((a, b) => p.times[a].localeCompare(p.times[b]))
    .map((s) => {
      const m = guideMeal(p, d, s),
        logged = meals(d).some((x) => x.slot === s),
        mode = mealMode(p, d, s),
        pick = givenPick(p, d, s);
      const real = meals(d).filter((x) => x.slot === s);
      if (real.some((x) => x.order)) {
        const price = [
          ...new Map(
            real.filter((x) => x.order && x.order.cost !== '').map((x) => [x.mealGroup, Number(x.order.cost)])
          ).values(),
        ];
        return button(
          `<span class="mealSlot">${slots[s]}<small>${esc(real[0].time)}</small></span>` +
            brief(
              real.map((x) => x.name).join('、'),
              '已记录' +
                (price.length
                  ? ' · ¥' +
                    round(
                      price.reduce((a, b) => a + b, 0),
                      2
                    )
                  : '') +
                ' · 约 ' +
                round(sum(real, 'k')) +
                ' 千卡'
            ) +
            ic('chevron_right'),
          `viewGuideLogged(${s})`,
          'dailyRow'
        );
      }
      const note = logged
        ? '已有记录'
        : m.flex
          ? '自由搭配'
          : diningModes[mode] + (pick?.cost ? ' · ¥' + pick.cost : pick?.venue ? ' · 已选店' : '');
      return button(
        `<span class="mealSlot">${slots[s]}<small>${esc(p.times[s])}</small></span>` +
          brief(m.flex ? '弹性餐' : m.recipe.name, note + ' · 约 ' + m.kcal + ' 千卡') +
          ic('chevron_right'),
        `openGuideMeal(${s})`,
        'dailyRow'
      );
    })
    .join('');
  const opts = mealPrefs(p);
  return (
    header +
    dailyHead((d === today() ? '今日' : shortDay(d)) + '膳食安排', '用餐偏好', 'openMealPrefs()') +
    `<div class="paper menuList">${menu}${button(ic('place') + `<b>附近用餐</b><span>堂食 / 外卖 · 预算 ¥${opts.budget}</span>` + ic('chevron_right'), 'startNearby()', 'nearLink')}</div>
 ${dailyHead('训练安排', w.minutes && d === today() ? '调整' : '', 'adjustSession()')}<div class="paper">${dailyRow('directions_run', w.title, w.minutes ? w.minutes + ' 分钟 · ' + workLocation(w) : '恢复日', 'openGuideWorkout()')}</div>
 <details class="dailyMore"><summary>计划依据与阶段进度</summary><p class="note">${aiPlanDay(p, d) ? '本日采用 AI 计划，单餐调整优先。' : '本日按饮食偏好从本机食谱轮换。'} 价格以商家结算为准。天气来自 Open-Meteo。${state.weatherData ? '更新于 ' + new Date(state.weatherData.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : ''}</p>${button('安排弹性餐', 'editGuideFlex()', 'secondary wide')}${guideReview(p)}</details>`
  );
}
function openMealPrefs() {
  modeOpen = -1;
  prefsDraft = JSON.parse(JSON.stringify(mealPrefs()));
  prefsDraft.avoid = [...(state.guide?.avoid || [])];
  drawPrefs();
}
function pickPreset(key) {
  modeOpen = -1;
  prefsDraft.role = key;
  prefsDraft.modes = diningPresets[key].slice(1);
  drawPrefs();
}
function choiceStrip(items, current, action) {
  return `<div class="dineChips">${Object.entries(items)
    .map(
      ([k, v]) =>
        `<button type="button" aria-pressed="${current === k}" onclick="${action(k)}">${esc(v)}</button>`
    )
    .join('')}</div>`;
}
function drawPrefs() {
  const scroller = document.querySelector('#sheet .flow-scroll'),
    pos = drawer === 'mealPrefs' ? scroller.scrollTop : 0;
  fullSheet(
    '用餐偏好',
    `<h3>平时怎么安排？</h3><p class="note">选一个接近的日常，三餐可以分别调整。</p>` +
      choiceStrip(
        Object.fromEntries(Object.entries(diningPresets).map(([k, v]) => [k, v[0]])),
        prefsDraft.role,
        (k) => `pickPreset('${k}')`
      ) +
      `<div class="prefHeading"><h3>三餐方式</h3>${button('都不做饭', `modeOpen=-1;prefsDraft.modes=['buy','canteen','delivery'];drawPrefs()`, 'link')}</div>` +
      `<div class="modeBox">` +
      prefsDraft.modes
        .map(
          (x, s) =>
            `<div class="modeRow">
 <button class="modeToggle" type="button" aria-expanded="${s === modeOpen}" onclick="modeOpen=${s === modeOpen ? -1 : s};drawPrefs()">${ic(['wb_sunny', 'restaurant', 'nightlight_round'][s])}<b>${slots[s]}</b><span>${diningModes[x]}</span>${ic(s === modeOpen ? 'expand_less' : 'expand_more')}</button>` +
            (modeOpen === s
              ? choiceStrip(diningModes, x, (k) => `prefsDraft.modes[${s}]='${k}';modeOpen=-1;drawPrefs()`)
              : '') +
            `</div>`
        )
        .join('') +
      `</div>` +
      avoidChoices(prefsDraft.avoid, 'prefsDraft') +
      `<h3>外食预算</h3><div class="moneyLine"><span>每人每餐</span><label>¥ <input id="diningLimit" type="number" min="1" max="999" value="${esc(prefsDraft.budget)}" oninput="prefsDraft.budget=this.value" aria-label="每餐预算"> 元</label></div>
 <p class="note">外卖按含配送和打包费的总价比较。调整后保留实际记录，遇到不吃的食材会重新配餐。</p>`,
    'mealPrefs',
    { footer: button('保存用餐偏好', 'saveMealPrefs()', 'primary wide') }
  );
  document.querySelector('#sheet .flow-scroll').scrollTop = pos;
}
// Reconcile only unlogged, unpinned slots, leaving the workout calendar untouched.
function refreshRemainingMenus(previous) {
  const p = state.guide,
    cycle = p?.cycle || p?.aiWeek;
  if (!cycle || recordingOnly(p)) return;
  const current = mealPrefs(p);
  const existing = new Set(state.meals.map((m) => m.day + '-' + m.slot));
  cycle.days.forEach((row, index) => {
    const d = shift(cycle.start, index);
    if (d < today()) return;
    for (const s of [0, 1, 2, 3]) {
      const key = d + '-' + s;
      if (existing.has(key) || givenPick(p, d, s)) continue;
      const mode = mealMode(p, d, s);
      const changed =
        previous.modes[s] !== current.modes[s] ||
        (previous.budget !== current.budget && noStove.includes(mode));
      const valid = guideCandidates(p, s, true);
      if (!valid.length) continue;
      const other = s === 2 ? recipeByName(givenPick(p, d, 1)?.name || row.meals[1]) : null;
      if (!changed && valid.some((r) => r.name === row.meals[s] && r !== other)) continue;
      const recent = cycle.days.slice(Math.max(0, index - 5), index).flatMap((r) => r.meals);
      const next = rankMeals(p, d, s, mode, { recent, other })[0];
      if (next) row.meals[s] = next.name;
    }
  });
}
function saveMealPrefs() {
  const budget = Number(prefsDraft.budget);
  if (!Number.isInteger(budget) || budget < 1 || budget > 999) return toast('预算请填 1 到 999 之间的整数');
  const previous = mealPrefs();
  const { avoid, ...dining } = prefsDraft;
  if (state.guide) {
    if (!hasEnoughMeals({ ...state.guide, avoid })) return;
    state.guide.avoid = avoid;
    for (const [dk, item] of Object.entries(state.guide.picks || {})) {
      const stored = guideRecipes.find((x) => x.name === item.name);
      if (stored && matchesAvoid(stored, avoid)) delete state.guide.picks[dk];
    }
  }
  state.dining = { ...dining, budget };
  refreshRemainingMenus(previous);
  if (!save()) return;
  shut();
  render();
  toast('已更新三餐安排');
}
let swapSlot = 0,
  swapOptions = [];
function chooseSwap(slot) {
  swapMode(slot, mealMode(state.guide, guideDate(), slot));
}
function acceptSwap(i) {
  const p = state.guide,
    d = guideDate(),
    s = swapSlot,
    k = d + '-' + s;
  if (!swapOptions[i] || !canMenu(d) || d < today() || browsing?.d !== d) return;
  if (meals(d).some((x) => x.slot === s)) return toast('这餐已经记过了，可以编辑实际饮食');
  if (!guideCandidates(p, s, true).some((r) => r.name === swapOptions[i].name))
    return toast('用餐偏好已变化，请重新选择');
  p.picks = p.picks || {};
  const before = p.picks[k];
  p.picks[k] = swapOptions[i];
  if (!save()) return;
  render();
  openGuideMeal(s, true);
  offerUndo('已换' + slots[s], () => {
    if (state.guide !== p) return;
    if (before) p.picks[k] = before;
    else delete p.picks[k];
    if (save()) {
      render();
      if (drawer === 'guideMeal') openGuideMeal(s, true);
    }
  });
}
function moneyNote(v, limit = mealPrefs().budget) {
  return v ? '¥' + v + (v > limit ? ' · 超预算 ¥' + round(v - limit, 2) : ' · 预算内') : '价格待核实';
}
function mealDetails(p, d, slot, m, items, already, future) {
  const mode = mealMode(p, d, slot),
    pick = givenPick(p, d, slot),
    outside = noStove.includes(mode);
  const header = `<div class="dineCover"><div><small>${shortDay(d)} · ${esc(p.times[slot])} ${slots[slot]} · ${diningModes[mode]}${outside ? '' : ' · 约 ' + m.recipe.minutes + ' 分钟'}</small><h2 id="guideEnergy">${already ? '计划 ' : ''}约 ${m.kcal} 千卡</h2><span id="guideProtein">蛋白质约 ${m.protein} g</span>${recipePin(m.recipe)}</div>${plate(m.recipe, true)}</div>`;
  const saved = pick?.venue
    ? `<div class="dineVenue"><div class="orderLine"><b>${esc(pick.venue)}</b>${routeBtn(pick.store || {}, `route(givenPick(state.guide,guideDate(),${slot}).store||{name:givenPick(state.guide,guideDate(),${slot}).venue})`)}</div>${pick.cost ? '自填总价 ' + moneyNote(pick.cost) : pick.avg ? '门店人均约 ¥' + pick.avg + ' · 本餐待核价' : '本餐价格待核实'}${pick.ai ? ' · AI 搭配' : ''}</div>`
    : '';
  const out = outside
    ? `<h3>${mode === 'buy' ? '按清单选购' : mode === 'canteen' ? '食堂怎么搭' : '点餐建议'} · 预算 ¥${mealPrefs().budget}</h3>${saved}<p>${esc(servingGuide(m, mode))}</p>${['out', 'delivery'].includes(mode) ? button(ic('share') + ' 分享点单备注', `copyMenuRequest(${slot})`, 'menu-share') : ''}<small>菜品、用料和价格以商家为准。</small>`
    : `<h3>${mode === 'pack' ? '准备便当' : '简单做法'}</h3><p>${esc(servingGuide(m, mode))}</p>`;
  const actions =
    already || m.flex
      ? ''
      : `<div class="dailyActions dineActions">${button(ic('swap_horiz') + ' 换一餐', `chooseSwap(${slot})`, 'secondary')}${button(ic('place') + ' 附近用餐', `startNearby(${slot})`, 'secondary')}</div>`;
  const actual = meals(d).filter((x) => x.slot === slot);
  if (already) {
    const summary = `<section class="actual-recap">
    <small>${shortDay(d)} · ${slots[slot]} · 已记录 ${actual.length} 项</small>
    <h2>实际 ${round(sum(actual, 'k'))} 千卡</h2>
    <span>蛋白质约 ${round(sum(actual, 'p'), 1)} g</span></section>`;
    const list = actual
      .map(
        (item) =>
          `<div class="split logged-item">${brief(item.name, item.g + ' 克 · ' + item.time)}<b>${round(item.k)} 千卡</b></div>`
      )
      .join('');
    const original = `<h3>原计划 · ${esc(m.recipe.name)}</h3>${header}
     <details class="meal-macros"><summary>查看计划分量和${outside ? '点餐建议' : '做法'}</summary><div class="group">${items}</div>${out}</details>`;
    const footer = `<div class="meal-actions">${softTo('补记食物', `flexLog(${slot})`, 'add')}${callTo('编辑实际记录', `viewGuideLogged(${slot})`)}</div>`;
    fullSheet(slots[slot] + '记录', summary + orderNotes(actual) + list + original, 'guideMeal', { footer });
    return;
  }
  const note = '主食和肉类按熟重，燕麦按干重，果蔬按可食部分。';
  const footer = `<div class="meal-actions">${softTo('吃了别的', outside ? `actualFromPlan(${slot})` : `flexLog(${slot})`)}${callTo('记入' + slots[slot], `recordGuideMeal(${slot})`, 'check')}</div>`;
  fullSheet(
    m.recipe.name,
    header +
      actions +
      out +
      '<h3>' +
      (future ? '计划分量' : '这餐吃了多少') +
      '</h3><div class="group">' +
      items +
      '</div><p class="note">' +
      note +
      '</p>',
    'guideMeal',
    { footer: future ? '' : footer }
  );
}
let nearbyOrigin = null,
  nearId = 0,
  near = null;
const isLocalOrigin = (limit = 12000) =>
  !!nearbyOrigin &&
  bridge?.hasWeatherPermission?.() === true &&
  Date.now() - nearbyOrigin.at < limit &&
  Date.now() >= nearbyOrigin.at;
const diningDemo = window.diningSample;
function canPlanSlot(s) {
  return (
    canMenu(guideDate()) &&
    !guideMeal(state.guide, guideDate(), s).flex &&
    !meals(guideDate()).some((m) => m.slot === s)
  );
}
function startNearby(s = -1, mode = '') {
  const p = state.guide,
    d = guideDate(),
    from = s >= 0;
  if (!from) s = [1, 2, 0, 3].find(canPlanSlot);
  if (s == null || !canPlanSlot(s)) return toast('这餐已记入或设为弹性餐，请换个餐次');
  near = {
    s,
    d,
    from,
    original: s,
    mode: mode || (mealMode(p, d, s) === 'delivery' ? 'delivery' : 'out'),
    places: [],
    manual: [],
    status: '',
    id: ++nearId,
  };
  if (diningDemo) {
    near.places = diningDemo.places.map((x) => ({ ...x, costMode: near.mode }));
    near.source = '示例门店';
  }
  nearPage();
  if (!diningDemo && bridge?.weatherLocation) searchNearby();
}
function setNearSlot(s, mode) {
  if (near.busy) return toast('正在查询，请稍等');
  if (mode !== near.mode || s !== near.s)
    for (const v of [...near.manual, ...near.places]) {
      if (v.costMode) v[v.costMode + near.s + 'Price'] = v.cost;
      v.cost = v[mode + s + 'Price'] || 0;
      v.costMode = mode;
    }
  near.s = s;
  near.mode = mode;
  near.ai = null;
  near.problem = '';
  nearPage();
}
function locateDining() {
  if (diningDemo) return toast('预览使用示例位置，安卓版支持手机定位');
  if (near.busy) return;
  near.busy = '正在获取精确位置…';
  near.permissionError = false;
  near.problem = '';
  near.origin = null;
  near.places = [];
  near.ai = null;
  nearPage();
  if ((locationContext && locationContext !== 'autoWeather') || !bridge) {
    near.busy = '';
    near.problem = '暂时无法定位，请稍后重试';
    nearPage();
    return;
  }
  useTrainingLocation('nearDining');
}
function searchNearby() {
  if (diningDemo) return toast('已显示示例门店');
  if (near.busy) return;
  if (!isLocalOrigin()) return locateDining();
  near.busy = '正在查询附近门店…';
  near.origin = { name: nearbyOrigin.name, accuracy: nearbyOrigin.accuracy };
  near.permissionError = false;
  near.problem = '';
  near.ai = null;
  near.id = ++nearId;
  nearPage();
  bridge.nearDining(nearbyOrigin.lat, nearbyOrigin.lon, near.id);
}
function mapSettings() {
  sheet(
    '地图来源',
    `<p>默认使用 OpenStreetMap，部分地区门店较少。填写高德 Web 服务 Key 后，将通过高德查询周边和参考人均。</p><label>高德 Web 服务 Key<input type="password" autocomplete="off" maxlength="80" id="amapKey" placeholder="${bridge?.hasAmapKey() ? '已配置，更换时填写' : '可选'}"></label>` +
      button('保存并使用高德', 'changeMap(true)', 'primary wide') +
      button('清除并使用 OpenStreetMap', 'changeMap(false)', 'secondary wide'),
    'dineMap'
  );
}
function changeMap(amap) {
  const k = $('amapKey').value.trim();
  if (amap && !/^[a-z0-9]{20,80}$/i.test(k)) return toast('请检查高德 Web 服务 Key');
  if (!bridge.setAmapKey(amap ? k : '')) return toast('地图设置保存失败，请核对密钥和手机存储');
  near.id = ++nearId;
  near.busy = '';
  near.places = [];
  near.source = '';
  near.ai = null;
  near.status = '已更换地图来源，请重新查询';
  nearPage();
}
function enterVenue() {
  if (near.busy) return;
  sheet(
    '添加备选门店',
    `<label>店名<input id="manualVenue" maxlength="45" placeholder="填写实际店名"></label><label>这一餐的总价（元）<input type="number" id="manualCost" min="0.01" max="9999" step="0.01" placeholder="可留空，含打包和配送"></label>` +
      button('加入比较', 'addVenue()', 'primary wide'),
    'dineManual'
  );
}
function readCost(id) {
  const raw = $(id).value.trim();
  if (!raw && !$(id).validity.badInput) return 0;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) {
    toast('请核对总价，最多保留两位小数');
    return null;
  }
  return Number(raw);
}
function addVenue() {
  const name = $('manualVenue').value.trim(),
    cost = readCost('manualCost');
  if (!name) return toast('请填写实际店名');
  if (cost === null) return;
  const v = { id: uid(), name, kind: '手动添加', costMode: near.mode };
  if (!saveOffer(v, shopRecipe(v), cost)) return;
  near.manual.unshift(v);
  near.filter = 'smart';
  near.query = '';
  near.problem = '';
  near.status = '';
  near.ai = null;
  nearPage();
}
function askDiningAi() {
  if (diningDemo) {
    const n = near;
    if (!n.shown.length) return toast('请先找到合适的门店');
    n.ai = { v: n.shown[0], r: shopRecipe(n.shown[0]) };
    nearPage();
    return;
  }
  const c = mealAiInfo();
  if (!c.endpoint) return openMealAiSettings('dining');
  requestDining();
}
function requestDining() {
  const n = near,
    p = state.guide;
  if (n.busy || n.d !== guideDate() || !canPlanSlot(n.s)) return;
  n.id = ++nearId;
  n.busy = 'AI 正在挑选搭配…';
  n.problem = '';
  n.ai = null;
  n.recipes = diningChoices(p, n.d, n.s, n.mode);
  n.sent = n.shown.slice(0, 12);
  const data = {
    area: n.origin?.name || state.weatherPlace?.name || '',
    weather: weatherFor(n.d)?.summary || '',
    diet: p.diet,
    meal: slots[n.s],
    mode: diningModes[n.mode],
    budget: mealPrefs().budget,
    dishes: n.recipes.map((r, id) => ({ id, name: r.name })),
    stores: n.sent.map((v, id) => ({
      id,
      name: v.name,
      kind: v.kind,
      total: v.cost || null,
      perCapita: v.avg || null,
      delivery: v.delivery || 'unknown',
    })),
  };
  nearPage();
  bridge.diningAdvice(JSON.stringify(data), n.id);
}
function diningEvent(event, data) {
  if (!near || drawer !== 'nearDining' || !['nearbyList', 'nearbyAdvice'].includes(event)) return;
  const x = JSON.parse(data),
    n = near;
  if (x.id !== n.id || n.d !== guideDate()) return;
  if (!diningDemo && n.origin && !bridge?.hasWeatherPermission?.()) {
    positionFailed('nearDining', '精确位置权限已关闭。请重新定位。');
    return;
  }
  n.busy = '';
  n.problem = x.error || '';
  if (event === 'nearbyList') {
    n.source = x.source;
    n.places = x.places || [];
    n.status = n.places.length ? '' : '当前范围没有可用门店，可手动添加';
    n.ai = null;
    if (x.city && n.origin?.name === '当前位置') n.origin.name = x.city + '附近';
  } else if (!n.problem) {
    const { store, dish } = x.advice || {},
      v = n.sent?.[store],
      r = n.recipes?.[dish];
    if (!Number.isInteger(store) || !Number.isInteger(dish) || !v || !r)
      n.problem = 'AI 返回的选择无效，请手动选店或重试';
    else if (v.cost > mealPrefs().budget) n.problem = '建议超出预算，请核对价格后手动选择';
    else n.ai = { v, r };
  }
  nearPage();
}
function diningBack() {
  if (drawer === 'mealSwap' && browsing?.shop) {
    drawVenue();
    return true;
  }
  if (drawer === 'dineVenue' && near.proposal?.back === 'compare') {
    showCompare();
    return true;
  }
  if (['dineMap', 'dineManual', 'dineVenue', 'compareMeals', 'eatLimit', 'shopHelp'].includes(drawer)) {
    nearPage();
    return true;
  }
  if (drawer !== 'nearDining') return false;
  if (locationContext === 'nearDining') dropPositionRequest();
  const old = near;
  near = null;
  if (!old) {
    shut();
    return true;
  }
  if (old.from) openGuideMeal(old.original, true);
  else shut();
  return true;
}
function avoidChoices(banned = [], place) {
  return `<details class="sf-avoid"><summary><b>不想吃的食材</b><span>${banned.length ? '已选 ' + banned.length + ' 类' : '不限'}</span>${ic('expand_more')}</summary>
 <div>${pantryAvoid.map(([k, t]) => sfPill(t, `toggleAvoid(this,${place},'${k}')`, banned.includes(k))).join('')}</div>
 <p class="note">按餐单列出的食材筛选。过敏时还需核对配料和制作过程。</p></details>`;
}
function toggleAvoid(el, place, k) {
  const list = new Set(place.avoid || []);
  if (list.has(k)) list.delete(k);
  else list.add(k);
  place.avoid = [...list];
  el.setAttribute('aria-pressed', String(list.has(k)));
  el.closest('details').querySelector('summary span').textContent = list.size
    ? '已选 ' + list.size + ' 类'
    : '不限';
}
function hasEnoughMeals(p) {
  if (recordingOnly(p)) return true;
  for (const s of [0, 1, 3]) {
    if (guideCandidates(p, s, true).length < (s === 1 ? 2 : 1)) {
      toast(`符合条件的${s === 1 ? '正餐' : slots[s]}太少，请减少限制或调整饮食方式。`);
      return false;
    }
  }
  return true;
}
