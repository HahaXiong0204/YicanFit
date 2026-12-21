'use strict';
let fuelScreen = 'plan',
  groceryStart = today(),
  grocerySpan = 3,
  prepOnly = true;
const canMenu = (d) => hasGuide() && d >= state.guide.start && !beyondCycle(state.guide, d);
const orderedSlots = () =>
  [0, 1, 2, 3].sort((a, b) => state.guide.times[a].localeCompare(state.guide.times[b]));
const goalFuel = () => (recordingOnly(state.guide) ? 0 : state.goal || state.guide?.kcal || 0);
const nutritionDay = (d) =>
  canMenu(d) ? orderedSlots().map((s) => ({ s, ...guideMeal(state.guide, d, s) })) : [];
function nextSlot(d) {
  if (!canMenu(d)) return slotNow();
  let pending = orderedSlots().filter((s) => !meals(d).some((x) => x.slot === s));
  return pending.sort(
    (a, b) =>
      Math.abs(minutesAt(state.guide.times[a]) - minutesAt(clock())) -
      Math.abs(minutesAt(state.guide.times[b]) - minutesAt(clock()))
  )[0];
}
function minutesAt(s) {
  const [h, m] = s.split(':');
  return +h * 60 + +m;
}
function foodFor(d, s) {
  guideDayOffset = daysBetween(lastToday, d);
  openGuideMeal(s);
}
function addDishAt(d, s) {
  day = d;
  newBasket(s);
}
function mealLogAt(d, s) {
  day = d;
  mealList(s);
}
function fuelPhoto(d, camera = true) {
  day = d;
  openCamera(camera);
}
function switchFuel(k) {
  fuelScreen = k;
  render();
}
function fuelRings(d) {
  const target = goalFuel(),
    k = energy(d),
    logs = meals(d);
  const planned = nutritionDay(d).flatMap((x) => x.items);
  const value = percent(k, target);
  const ratios = macroKeys
    .map((key, i) => {
      const g = round(sum(logs, key), 1),
        total = round(sum(planned, key));
      return `<div class="sf-nutri-line c${i}"><div><small>${['蛋白质', '碳水', '脂肪'][i]}</small><strong>${g} <span>${total ? ' / ' + total : ''} g</span></strong></div>${linebar(percent(g, total))}</div>`;
    })
    .join('');
  return panel(
    `<div class="sf-nutri-heading"><b>${d === today() ? '今日' : '当日'}摄入</b>${button('营养详情' + ic('chevron_right'), `nutrientDetail('${d}')`, 'sf-text')}</div>
 <div class="sf-nutri-data"><div class="sf-kcal" style="--p:${value * 3.6}deg"><div><b>${k}</b><small>千卡</small>${target ? `<span>参考 ${target}</span>` : ''}</div></div><div class="sf-nutri-list">${ratios}</div></div>
  `,
    'sf-nutri'
  );
}
function fuelActions(d) {
  return (
    `<div class="sf-food-actions">${callTo('拍照记餐', `fuelPhoto('${d}')`, 'photo_camera')}${softTo('搜食物', `addDishAt('${d}',${slotNow()})`, 'search')}${glyph('photo_library', `fuelPhoto('${d}',false)`, '从相册选择')}</div>` +
    mealInboxEntry()
  );
}
function actualMealSummary(d, m, records) {
  const s = m.s,
    items = m.items || [];
  const match =
    records.length === items.length &&
    records.every((x) => x.fromGuide && items.some((y) => y.name === x.name));
  const names = [...new Set(records.map((x) => x.name).filter(Boolean))];
  const title =
    match && !m.flex
      ? m.recipe.name
      : names.slice(0, 2).join('、') + (names.length > 2 ? '等 ' + names.length + ' 样' : '');
  const photo = records.find((x) => x.photo)?.photo;
  const art = photo
    ? `<img class="sf-thumb" alt="" src="${esc(photo)}">`
    : match
      ? plate(m.recipe)
      : markIcon(['free_breakfast', 'restaurant', 'local_dining', 'local_cafe'][s], 'amber');
  const time =
    records
      .map((x) => x.time)
      .filter(Boolean)
      .sort()[0] || '';
  return `<div class="sf-meal-row">${button(
    art +
      `<span class="grow"><small><em>${slots[s]}</em> ${esc(time)}</small><b>${esc(title || '饮食记录')}</b><small class="logged-kcal">已记 ${round(sum(records, 'k'))} 千卡</small></span>` +
      ic('check_circle'),
    `mealLogAt('${d}',${s})`,
    'sf-food-btn agenda-eaten'
  )}</div>`;
}
function mealPlanRows(d, preferLogged = false) {
  if (!canMenu(d)) return '';
  return panel(
    nutritionDay(d)
      .map((m) => {
        const s = m.s,
          p = state.guide,
          records = meals(d).filter((x) => x.slot === s),
          mode = mealMode(p, d, s);
        if (preferLogged && records.length) return actualMealSummary(d, m, records);
        const label = m.flex ? '弹性餐' : m.recipe.name;
        const btn = records.length
          ? glyph('check_circle', `mealLogAt('${d}',${s})`, '已记录 · 查看实际饮食', 'sf-done')
          : glyph(
              'swap_horiz',
              `guideDayOffset=daysBetween(lastToday,'${d}');chooseSwap(${s})`,
              '替换' + slots[s]
            );
        const meta = records.length
          ? `已记 ${round(sum(records, 'k'))} 千卡 · 计划 ${m.kcal}`
          : `${diningModes[mode]} · 约 ${m.kcal} 千卡`;
        return `<div class="sf-meal-row">${button(plate(m.recipe) + `<span class="grow"><small><em>${slots[s]}</em> ${esc(p.times[s])}</small><b>${esc(label)}</b><small class="${records.length ? 'logged-kcal' : ''}">${esc(meta)}</small></span>`, `foodFor('${d}',${s})`, 'sf-food-btn')}${btn}</div>`;
      })
      .join(''),
    'sf-meal-list'
  );
}
function loggedFoodRows(d) {
  return panel(
    slots
      .map((title, s) => {
        const list = meals(d).filter((x) => x.slot === s);
        return `<div class="sf-actual">${sfRow(title + (list.length ? `  ·  ${round(sum(list, 'k'))} 千卡` : ''), list.map((x) => x.name).join('、') || '还未记录', `mealLogAt('${d}',${s})`, list[0]?.photo ? `<img class="sf-thumb" src="${esc(list[0].photo)}">` : markIcon(['free_breakfast', 'restaurant', 'local_dining', 'local_cafe'][s], 'amber'), list.length ? ic('chevron_right') : '')}${glyph('add', `addDishAt('${d}',${s})`, '添加' + title)}</div>`;
      })
      .join('')
  );
}
function compactCalendar(d) {
  return `<div class="sf-date-picker">${glyph('chevron_left', `changeDay('${shift(d, -1)}')`, '前一天')}
 ${button((d === today() ? '今天　' : '') + shortDay(d) + ' ' + weekday(d) + ic('expand_more'), 'monthToPlan()', 'sf-link')}
 ${glyph('chevron_right', `changeDay('${shift(d, 1)}')`, '后一天')}${d !== today() ? button('今天', `changeDay('${today()}')`, 'sf-text') : ''}</div>`;
}
function nutritionHub() {
  const d = guideDate(),
    f = d > today(),
    history = d < today(),
    can = canMenu(d);
  if (!f) day = d;
  const actual = history || !can || (!f && fuelScreen === 'log');
  return (
    agendaDetailHeader(
      '饮食详情',
      hasGuide()
        ? button(ic('tune') + ' 用餐偏好', 'openMealPrefs()', 'sf-text')
        : button('饮食设置', 'guideSetup()', 'sf-text')
    ) +
    (calendarMonth ? planCalendar(d) : compactCalendar(d)) +
    (f ? '' : fuelRings(d) + fuelActions(d) + focusNotice(d)) +
    (can && !history
      ? f
        ? sfTitle('计划餐单', '采购清单', `openGrocery('${d}')`)
        : `<div class="sf-switch-title">${segment(
            [
              ['plan', '计划餐单'],
              ['log', '实际饮食'],
            ],
            fuelScreen,
            'switchFuel',
            'sf-tabs'
          )}${button('采购清单' + ic('chevron_right'), `openGrocery('${d}')`, 'sf-text')}</div>`
      : sfTitle('实际饮食')) +
    (actual && !f
      ? loggedFoodRows(d)
      : can
        ? mealPlanRows(d)
        : beyondCycle(state.guide, d)
          ? cycleNext(d)
          : state.guide
            ? recordingPlanCard()
            : startCard()) +
    (can && !history
      ? `<div class="sf-links">${button(ic('place') + ' 附近用餐', 'startNearby()', 'sf-link')}${button(ic('event') + ' 弹性餐', 'editGuideFlex()', 'sf-link')}${button(ic('schedule') + ' 提醒', 'setReminders()', 'sf-link')}</div>`
      : '') +
    (!f
      ? sfTitle('饮食回顾') +
        panel(
          sfRow(
            '近七天营养记录',
            '查看每天的摄入与饮食种类',
            `foodTrends('${d}')`,
            markIcon('bar_chart', 'amber')
          )
        )
      : '')
  );
}
function sfFoodGroups(names) {
  return [
    ['谷物和薯类', /饭|米|麦|包|玉米|薯|面|粥|窝头|饼|吐司|粉丝|馒头|土豆/],
    ['蔬菜和水果', /菜|瓜|果|茄|莓|萝卜|梨|苹果|橙|蕉|桃|橘|菇|西兰花|芹|藕|柿|笋|柚/],
    ['鱼禽肉蛋', /肉|鸡|蛋|鱼|虾|牛排|鸭|贝/],
    ['奶、豆及坚果', /奶|豆|花生|核桃|杏仁|腰果|芝士|酪/],
  ].map(([label, re]) => [label, [...new Set(names.filter((n) => re.test(n)))]]);
}
function nutrientDetail(d) {
  const logs = meals(d),
    p = state.guide,
    m = nutritionDay(d),
    plan = m.flatMap((x) => x.items),
    goal = goalFuel(),
    k = energy(d);
  const table = ['k', 'p', 'c', 'f']
    .map((key, i) => {
      const unit = i ? ' g' : ' 千卡';
      return `<div class="sf-numbers"><b>${['能量', '蛋白质', '碳水化合物', '脂肪'][i]}</b><span>${plan.length ? round(sum(plan, key)) + unit : '—'}</span><strong>${round(sum(logs, key), i ? 1 : 0) + unit}</strong></div>`;
    })
    .join('');
  const groups = sfFoodGroups(logs.map((x) => x.name));
  sfShow(
    '营养详情',
    `<h2>${shortLabel(d)}的饮食</h2>` +
      panel(
        `<div class="sf-numbers"><small>营养素</small><small>计划餐单</small><small>实际记录</small></div>${table}`
      ) +
      (goal
        ? `<p class="note">每日参考 ${goal} 千卡${p?.kcal && p.kcal !== goal ? '（自定），餐单按 ' + p.kcal + ' 千卡搭配' : ''}。${k > goal ? '下一餐照常安排，无需用额外训练抵消。' : '记录会随实际分量更新。'}</p>`
        : '') +
      sfTitle('今天记录了哪些食物') +
      panel(
        groups
          .map(
            ([name, items]) =>
              `<div class="sf-numbers sf-food-types"><b>${name}</b><span>${esc(items.join('、') || '未识别到')}</span></div>`
          )
          .join('')
      ) +
      `<p class="note">按名称粗分，混合菜可能漏算。关注一段时间的食物多样性，单餐估值会受烹调方式、食材和份量影响。</p>` +
      (p && hasGuide()
        ? panel(
            sfRow(
              '调整用餐习惯',
              mealRoutines.find((x) => x[0] === p.routine)?.[1] || '日常饮食',
              'openMealPrefs()',
              markIcon('restaurant')
            ) + sfRow('重新估算', '核对体重、活动量与目标', 'guideSetup()', markIcon('tune', 'blue'))
          )
        : ''),
    'sf-nutrients'
  );
}
function foodTrends(d) {
  const a = Array.from({ length: 7 }, (_, i) => {
    let k = shift(d, i - 6);
    return { date: k, logs: meals(k), energy: energy(k) };
  });
  const all = a.flatMap((x) => x.logs),
    n = a.filter((x) => x.logs.length).length,
    max = Math.max(1, ...a.map((x) => x.energy));
  sfShow(
    '饮食回顾',
    `<h2>${shortDay(a[0].date)} – ${shortDay(d)}</h2>` +
      panel(
        `<div class="sf-stats">${stat(n, '有记录', '天')}${stat(n ? round(sum(all, 'k') / n) : '—', '记录日均值', '千卡')}${stat(new Set(all.map((x) => x.name)).size, '食物名称', '种')}</div>` +
          `<div class="sf-bars">${a.map((x) => `<button onclick="openDietAt('${x.date}')"><b>${x.energy || '·'}</b><span><i style="height:${percent(x.energy, max)}%"></i></span><small>${weekday(x.date).slice(-1)}</small></button>`).join('')}</div>`
      ) +
      sfTitle('各餐记录') +
      panel(
        slots
          .map((s, i) => {
            const list = all.filter((x) => x.slot === i),
              count = new Set(list.map((x) => x.day)).size;
            return `<div class="sf-numbers"><b>${s}</b><span>${count} 天</span><strong>${count ? round(sum(list, 'k') / count) + ' 千卡 / 次' : '—'}</strong></div>`;
          })
          .join('')
      ) +
      `<p class="note">空白日不计入平均值。漏记或少记餐次会影响结果。</p>`,
    'sf-foodWeek'
  );
}
function gatherFoods(start, n, only) {
  const totals = new Map();
  for (let i = 0; i < n; i++) {
    const d = shift(start, i);
    for (const m of nutritionDay(d)) {
      if (
        only &&
        (m.flex || noStove.includes(mealMode(state.guide, d, m.s)) || meals(d).some((y) => y.slot === m.s))
      )
        continue;
      for (const x of m.items) totals.set(x.idx, (totals.get(x.idx) || 0) + x.g);
    }
  }
  return [...totals.entries()]
    .map(([idx, g]) => ({ idx, g, name: FOODS[idx][0] }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}
function openGrocery(d = groceryStart) {
  groceryStart = d;
  const data = gatherFoods(d, grocerySpan, prepOnly),
    key = `${d}-${grocerySpan}-${prepOnly ? 'cook' : 'all'}`;
  const list = data
    .map(({ name, g, idx }) => {
      const id = `${key}-${idx}-${g}`;
      return `<label class="sf-grocery"><input type="checkbox" onchange="groceryCheck(this,'${id}')" ${state.pantry?.[id] ? 'checked' : ''}><span>${esc(name)}</span><b>${g} g</b></label>`;
    })
    .join('');
  sfShow(
    '采购清单',
    `<h2>${shortDay(d)}${grocerySpan > 1 ? ' – ' + shortDay(shift(d, grocerySpan - 1)) : ''}</h2><div class="sf-grid-3">${[1, 3, 7].map((n) => sfPill(n + ' 天', `grocerySpan=${n};openGrocery()`, n === grocerySpan)).join('')}</div><div class="sf-links">${sfPill('需要备菜', `prepOnly=true;openGrocery()`, prepOnly)}${sfPill('全部参考餐单', `prepOnly=false;openGrocery()`, !prepOnly)}</div>` +
      (list ? panel(list) : sfEmpty('这几天不用备菜', '可以切换到全部餐单，查看参考食材。')) +
      `<p class="note">${prepOnly ? '已排除在外用餐、弹性餐和记过的餐次。' : '已汇总原餐单，包括外食的参考食材。'}米饭和肉类按熟重、燕麦按干重，实际购买量请根据烹调损耗和库存调整。</p>`,
    'sf-grocery',
    'shut()',
    list ? callTo('分享清单', 'shareGrocery()', 'share') : ''
  );
}
function groceryCheck(el, id) {
  state.pantry ??= {};
  if (el.checked) state.pantry[id] = true;
  else delete state.pantry[id];
  if (!save()) el.checked = !el.checked;
}
function shareGrocery() {
  const str = [
    `${shortDay(groceryStart)}起 ${grocerySpan} 天采购清单`,
    ...[...document.querySelectorAll('.sf-grocery')]
      .filter((el) => !el.querySelector('input').checked)
      .map((el) => el.innerText.replace(/\n/g, ' ')),
    '米饭和肉类按熟重计',
  ].join('\n');
  shareCopy(str);
}
async function shareCopy(str) {
  if (bridge) {
    bridge.share(str);
    return;
  }
  try {
    await navigator.clipboard.writeText(str);
    toast('已复制');
  } catch {
    sheet('长按复制', `<textarea rows="7" readonly>${esc(str)}</textarea>`);
  }
}
