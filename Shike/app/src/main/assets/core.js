'use strict';
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const ic = (name) => '<i aria-hidden="true" class="mi">' + name + '</i>';
const button = (label, action, cls = 'secondary') =>
  '<button type="button" class="' + cls + '" onclick="' + action + '">' + label + '</button>';
const dateKey = (d) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join(
    '-'
  );
const today = () => dateKey(new Date());
const shift = (day, count) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + count);
  return dateKey(d);
};
const shortDay = (day) => Number(day.slice(5, 7)) + '月' + Number(day.slice(8)) + '日';
const clock = () =>
  new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const round = (n, d = 0) => Number(Number(n || 0).toFixed(d));
const slots = ['早餐', '午餐', '晚餐', '加餐'],
  mealArt = ['sandwich', 'bento_box', 'steaming_bowl', 'rice_ball'];
const slotNow = () => {
  const h = new Date().getHours();
  return h < 10 ? 0 : h < 15 ? 1 : h < 21 ? 2 : 3;
};
const appDefaults = {
  meals: [],
  body: [],
  water: [],
  pinWater: true,
  pinSmoke: true,
  exercise: [],
  messages: [],
  stars: [],
  intervals: [],
  checks: [],
  plan: {},
  goal: 0,
  reminder: '',
  remindText: '晚饭后，记下今天的饮食和活动吧。',
  pause: false,
  foodPref: '家常',
  buddy: '小团',
  challenge: '',
  intervalStart: 0,
};
const bridge = window.Phone;
let state = Object.assign(
  {},
  appDefaults,
  JSON.parse(bridge ? bridge.load() || '{}' : localStorage.getItem('daily-journal') || '{}')
);
let storedState = JSON.stringify(state);
let tab = 'today',
  day = today(),
  period = 7,
  drawer = '',
  photoPending = false,
  busyAI = false;
const meals = (d = day) => state.meals.filter((x) => x.day === d);
const sum = (a, k) => a.reduce((v, x) => v + (Number(x[k]) || 0), 0);
const energy = (d) => round(sum(meals(d), 'k'));
const diarySummary = (d) =>
  meals(d).length
    ? energy(d) + ' 千卡 · ' + new Set(meals(d).map((x) => x.slot)).size + ' 餐'
    : '点此记下今天第一餐';
function writeLocalJournal(blob) {
  localStorage.setItem('daily-journal', blob);
}
let notifiedMeals = '';
function clearMealNotifications(d) {
  if (!state.schedules?.buddy || !bridge?.cancelLoggedMeals) {
    notifiedMeals = '';
    return;
  }
  const mask = meals(d).reduce((bits, x) => bits | (1 << x.slot), 0) & 7;
  const key = d + '-' + mask;
  if (key === notifiedMeals) return;
  try {
    if (mask) bridge.cancelLoggedMeals(mask);
    notifiedMeals = key;
  } catch {
    // Notification status does not change whether the diary itself was saved.
    notifiedMeals = '';
  }
}
function save(options = {}) {
  const d = today(),
    blob = JSON.stringify(state);
  try {
    if (bridge) {
      if (!bridge.save(blob, d, diarySummary(d), state.goal > 0 && energy(d) >= state.goal, state.pause))
        throw Error('write failed');
    } else writeLocalJournal(blob);
  } catch {
    state = JSON.parse(storedState);
    toast('未能保存，请检查手机空间后重试。');
    return false;
  }
  storedState = blob;
  clearMealNotifications(d);
  if (!options.waterSettings) syncDrinkingProgress(d);
  return true;
}
let toastTimer, dialogOpener;
function clearHint() {
  if ($('toast').querySelector('button')) return;
  clearTimeout(toastTimer);
  $('toast').className = '';
}
function enterDialog(key) {
  if (drawer !== key) releaseWorkoutFocus();
  disposeRouteMap();
  if (drawer !== key) clearHint();
  if (!drawer) {
    dialogOpener = document.activeElement;
    $('page').inert = true;
    $('nav').inert = true;
  }
  drawer = key;
}
function focusDialog(panel) {
  panel.scrollTop = 0;
  panel.focus({ preventScroll: true });
}
function toast(text) {
  $('toast').textContent = text;
  $('toast').className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').className = ''), 2900);
}
function sheet(title, html, key = 'other') {
  stopInstructor();
  setScreen(false);
  clearPlanRuler();
  const overlay = $('overlay'),
    panel = $('sheet');
  panel.dataset.view = key;
  enterDialog(key);
  overlay.classList.remove('full-sheet');
  overlay.hidden = false;
  document.body.style.overflow = 'hidden';
  panel.innerHTML =
    '<div class="detailhead"><h2 id="sheet-title" class="sheettitle">' +
    esc(title) +
    '</h2><button type="button" class="round" aria-label="关闭" onclick="dismissSheet()">' +
    ic('close') +
    '</button></div><div class="sheet-content">' +
    html +
    '</div>';
  focusDialog(panel);
}
function fullSheet(title, html, key, { back = 'dismissSheet()', step = 0, footer = '' } = {}) {
  stopInstructor();
  setScreen(false);
  clearPlanRuler();
  const overlay = $('overlay'),
    panel = $('sheet');
  panel.dataset.view = key;
  enterDialog(key);
  overlay.classList.add('full-sheet');
  overlay.hidden = false;
  document.body.style.overflow = 'hidden';
  panel.innerHTML =
    '<header class="flow-head"><div><button type="button" class="round" aria-label="返回" onclick="' +
    back +
    '">' +
    ic('arrow_back') +
    '</button><h2 id="sheet-title">' +
    esc(title) +
    '</h2></div>' +
    (step ? flowProgress(step) : '') +
    '</header><div class="flow-scroll"><div class="sheet-content">' +
    html +
    '</div></div>' +
    (footer ? '<footer class="flow-footer">' + footer + '</footer>' : '');
  focusDialog(panel);
}
function flowProgress(step) {
  if (![4, 5].includes(step) || !guideWizard) return '';
  return (
    '<div class="flow-progress six-steps"><span style="grid-template-columns:1fr 1fr" aria-label="自选条件第 ' +
    (step - 3) +
    ' 项，共两项"><i class="filled"></i><i class="' +
    (step === 5 ? 'filled' : '') +
    '"></i></span></div>'
  );
}
function shut() {
  releaseWorkoutFocus();
  disposeRouteMap();
  stopInstructor();
  setScreen(false);
  clearPlanRuler();
  drawer = '';
  $('overlay').hidden = true;
  $('overlay').classList.remove('full-sheet');
  $('sheet').replaceChildren();
  document.body.style.overflow = '';
  $('page').inert = false;
  $('nav').inert = false;
  if (dialogOpener?.isConnected && dialogOpener.matches('button,a'))
    dialogOpener.focus({ preventScroll: true });
  dialogOpener = null;
  if (lastToday !== today()) queueMicrotask(syncDay);
}
function visit(next, selectedDate = '') {
  clearHint();
  shut();
  if (!['diet', 'plans'].includes(next)) day = today();
  if (next === 'today') {
    calendarMonth = '';
    homePicked = selectedDate && selectedDate !== today() ? selectedDate : '';
    guideDayOffset = daysBetween(lastToday, homeDate());
  }
  if (next === 'chat' && tab !== 'chat') buddyOrigin = tab;
  tab = next;
  render();
  window.scrollTo(0, 0);
}
function setDay(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today()) return;
  day = d;
  shut();
  render();
}
function pickDate() {
  sheet(
    '查看日记',
    '<label>选择日期<input id="pickday" type="date" max="' +
      today() +
      '" value="' +
      day +
      '"></label>' +
      button('查看这一天', "setDay($('pickday').value)", 'primary wide')
  );
}
function topbar() {
  return (
    '<header class="top"><div class="brand"><span class="brandmark">' +
    ic('rice_bowl') +
    '</span>一餐日记</div>' +
    button(ic('tune'), 'settings()', 'round') +
    '</header>'
  );
}
const macroKeys = ['p', 'c', 'f'];
const indexes = FOODS.map((v, i) => i).filter((i) => /[\u3400-\u9fff]/.test(FOODS[i][0]));
const byName = new Map(indexes.map((i) => [FOODS[i][0], i]));
const aliases = {
  米饭: '白米饭',
  米饭半碗: '白米饭',
  鸡蛋: '水煮鸡蛋',
  牛奶: '纯牛奶',
  酸奶: '原味酸奶',
  豆浆: '豆浆（无糖）',
  西红柿: '番茄',
  面包: '全麦面包',
  豆腐: '北豆腐',
  炒饭: '蛋炒饭',
  燕麦: '燕麦片（干）',
  馄饨: '馄饨汤',
  沙拉: '蔬菜沙拉（无酱）',
  pizza: '披萨（参考做法）',
  'hard-boiled egg': '水煮鸡蛋',
  'boiled egg': '水煮鸡蛋',
  'scrambled eggs': '炒鸡蛋',
  'fried egg': '煎蛋',
  'white rice': '白米饭',
  'steamed rice': '白米饭',
  'cooked rice': '白米饭',
  'brown rice': '糙米饭',
  banana: '香蕉',
  apple: '苹果',
  broccoli: '西兰花',
  avocado: '牛油果',
  toast: '白面包',
  porridge: '杂粮粥',
};
function foodIndex(name) {
  let n = name.toLowerCase().trim();
  return (
    byName.get(name) ??
    byName.get(aliases[n]) ??
    byName.get(chineseFoodName(n)) ??
    indexes.find((i) =>
      FOODS[i][6]
        .toLowerCase()
        .split(',')
        .map((s) => s.trim())
        .includes(n)
    )
  );
}
function estimate(i, g) {
  const v = FOODS[i],
    factor = g / 100;
  return {
    name: v[0],
    g,
    k: round(v[1] * factor, 1),
    p: round(v[2] * factor, 1),
    c: round(v[3] * factor, 1),
    f: round(v[4] * factor, 1),
    idx: i,
  };
}
function newMeal(item, slot, photo = '', time = clock()) {
  return { ...item, id: uid(), day, slot: Number(slot), time, photo };
}
function findFoods(q) {
  return searchDatabase(q).ids;
}
const recipes = [
  [
    '豆浆鸡蛋早餐',
    '早餐',
    'bowl_with_spoon',
    ['豆浆（无糖）', '水煮鸡蛋', '全麦面包'],
    [250, 50, 70],
    '豆浆加热，鸡蛋煮熟，面包略烤后一起上桌。',
    '家常',
  ],
  [
    '香蕉酸奶碗',
    '早餐',
    'bowl_with_spoon',
    ['原味酸奶', '香蕉', '燕麦片（干）'],
    [180, 100, 30],
    '香蕉切片，铺在酸奶上，撒上即食燕麦片。',
    '素食',
  ],
  [
    '番茄豆腐饭',
    '午餐',
    'bento_box',
    ['番茄', '北豆腐', '白米饭', '橄榄油'],
    [150, 140, 150, 5],
    '番茄炒出汁，加豆腐炖至入味，再配米饭。',
    '素食',
  ],
  [
    '西兰花鸡肉饭',
    '午餐',
    'bento_box',
    ['西兰花', '鸡胸肉', '糙米饭', '橄榄油'],
    [120, 100, 150, 5],
    '鸡肉煮熟后切片，西兰花焯熟，与糙米饭一起装盘。',
    '家常',
  ],
  [
    '三文鱼杂蔬碗',
    '晚餐',
    'green_salad',
    ['三文鱼', '红薯', '西兰花', '橄榄油'],
    [100, 160, 120, 5],
    '红薯蒸熟，三文鱼煎熟后，与焯好的蔬菜拼盘。',
    '家常',
  ],
  [
    '豆腐毛豆饭',
    '晚餐',
    'steaming_bowl',
    ['嫩豆腐', '毛豆', '白米饭', '胡萝卜', '橄榄油'],
    [120, 70, 150, 80, 5],
    '胡萝卜切丁，和毛豆、豆腐一起炖熟，配一碗米饭。',
    '素食',
  ],
  [
    '牛油果鸡蛋吐司',
    '早餐',
    'sandwich',
    ['全麦面包', '牛油果', '水煮鸡蛋'],
    [70, 60, 50],
    '吐司烤香，把捣碎的牛油果和切片鸡蛋放在上面。',
    '家常',
  ],
  [
    '番茄鸡蛋面',
    '午餐',
    'steaming_bowl',
    ['米粉', '番茄', '炒鸡蛋', '橄榄油'],
    [180, 150, 90, 4],
    '番茄炒软后加水，放入熟米粉和鸡蛋煮透。',
    '家常',
  ],
  [
    '玉米蔬菜拼盘',
    '晚餐',
    'green_salad',
    ['玉米', '土豆', '北豆腐', '生菜', '橄榄油'],
    [100, 100, 150, 60, 5],
    '玉米土豆蒸熟，豆腐煎至两面金黄，再搭配生菜。',
    '素食',
  ],
  [
    '花生香蕉吐司',
    '早餐',
    'sandwich',
    ['全麦面包', '花生', '香蕉'],
    [70, 20, 80],
    '熟花生压碎，和香蕉片一起铺在烤过的吐司上。',
    '素食',
  ],
];
function recipeItems(r) {
  return r[3]
    .map((n, j) => {
      const i = byName.get(n);
      return i === undefined ? null : estimate(i, r[4][j]);
    })
    .filter(Boolean);
}
function planRecipe(s) {
  const options = recipes
    .map((r, i) => i)
    .filter((i) => recipes[i][1] === slots[s] && (state.foodPref !== '素食' || recipes[i][6] === '素食'));
  const chosen = state.plan[day + '-' + s];
  return options.includes(chosen)
    ? chosen
    : options[(new Date(day + 'T12:00:00').getDate() + s) % options.length];
}
function changeRecipe(s) {
  const current = planRecipe(s),
    options = recipes
      .map((r, i) => i)
      .filter((i) => recipes[i][1] === slots[s] && (state.foodPref !== '素食' || recipes[i][6] === '素食'));
  state.plan[day + '-' + s] = options[(options.indexOf(current) + 1) % options.length];
  if (!save()) return;
  render();
}
function report(days) {
  const start = shift(day, 1 - days),
    within = (x) => x.day >= start && x.day <= day,
    items = state.meals.filter(within),
    dates = new Set(items.map((x) => x.day)),
    moves = state.exercise.filter(within),
    body = state.body
      .filter(within)
      .filter((x) => x.kg > 0)
      .sort((a, b) => a.day.localeCompare(b.day));
  return {
    items,
    days: dates.size,
    k: round(sum(items, 'k')),
    avg: dates.size ? round(sum(items, 'k') / dates.size) : 0,
    minutes: sum(moves, 'minutes'),
    last: body[body.length - 1],
    body,
  };
}
function summaryText(n) {
  const r = report(n);
  return (
    shortDay(shift(day, 1 - n)) +
    ' 至 ' +
    shortDay(day) +
    '\n记录饮食 ' +
    r.days +
    ' 天，共 ' +
    new Set(r.items.map((x) => x.day + '-' + x.slot)).size +
    ' 餐。' +
    (r.days ? '记录日平均约 ' + r.avg + ' 千卡。' : '') +
    '活动 ' +
    r.minutes +
    ' 分钟。' +
    (r.last ? '最近记录体重 ' + r.last.kg + ' kg。' : '')
  );
}
