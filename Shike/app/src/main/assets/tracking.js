'use strict';
const logNames = { water: '饮水', exercise: '活动', body: '身体数据' };
const activityChoices = [
  ['散步', '散步', 'directions_walk'],
  ['跑步', '跑步', 'directions_run'],
  ['骑行', '骑行', 'directions_bike'],
  ['游泳', '游泳', 'pool'],
  ['力量训练', '力量训练', 'fitness_center'],
  ['家务', '家务', 'home'],
  ['其他', '其他', 'more_horiz'],
  ['羽毛球', '羽毛球', 'sports_tennis'],
  ['网球', '网球', 'sports_tennis'],
  ['篮球', '篮球', 'sports_basketball'],
  ['足球', '足球', 'sports_soccer'],
  ['排球', '排球', 'sports_volleyball'],
  ['乒乓球', '乒乓球', 'sports_tennis'],
  ['瑜伽', '瑜伽', 'self_improvement'],
  ['飞盘', '飞盘', 'sports'],
  ['舞蹈', '舞蹈', 'music_note'],
  ['爬楼', '爬楼', 'stairs'],
  ['跳绳', '跳绳', 'timer'],
  ['椭圆机', '椭圆机', 'fitness_center'],
  ['普拉提', '普拉提', 'self_improvement'],
  ['划船', '划船', 'rowing'],
  ['滑雪', '滑雪', 'ac_unit'],
];
function quickNumbers(id, values, unit) {
  return (
    '<div class="quick-numbers">' +
    values
      .map(
        (n) =>
          '<button type="button" onclick="$(\'' + id + "').value=" + n + '">' + n + ' ' + unit + '</button>'
      )
      .join('') +
    '</div>'
  );
}
function logSheet(kind) {
  const list = state[kind].filter((x) => x.day === day);
  let form = '';
  if (kind === 'water')
    form =
      textLabel('饮水量（ml）', 'ml', 250, 'number', 'min="1" max="5000"') +
      '<div class="pills">' +
      [150, 250, 350, 500].map((n) => button(n + ' ml', "$('ml').value=" + n, 'chip')).join('') +
      '</div>';
  if (kind === 'body') {
    const x = list[0] || {};
    form =
      textLabel('体重（kg）', 'kg', x.kg || '', 'number', 'step="0.1" placeholder="选填"') +
      textLabel('腰围（cm）', 'waist', x.waist || '', 'number', 'step="0.1" placeholder="选填"') +
      textLabel('体脂率（%）', 'fat', x.fat || '', 'number', 'step="0.1" placeholder="选填"');
  }
  let rows = list
    .map((x) => {
      const label =
        kind === 'water'
          ? x.ml + ' ml'
          : kind === 'exercise'
            ? (x.title || x.name) + ' · ' + x.minutes + ' 分钟'
            : [
                x.kg ? x.kg + ' kg' : '',
                x.waist ? '腰围 ' + x.waist + ' cm' : '',
                x.fat ? '体脂 ' + x.fat + '%' : '',
              ]
                .filter(Boolean)
                .join(' · ');
      return (
        '<div class="listrow"><span>' +
        esc(label) +
        '</span>' +
        button('删除', "askDeleteLog('" + kind + "','" + x.id + "')", 'link') +
        '</div>'
      );
    })
    .join('');
  if (kind === 'exercise') {
    timeDraft = { date: day, minutes: 30, which: recentActivity()[0] ?? 0, back: 'shut()', rows };
    profileMeasure('minutes', timeDraft);
    return;
  }
  sheet(
    '记录' + logNames[kind],
    '<div class="micro">' +
      shortDay(day) +
      '</div>' +
      form +
      button('保存' + logNames[kind], "addLog('" + kind + "')", 'primary wide') +
      (rows ? '<h3>当日记录</h3><div class="group">' + rows + '</div>' : '')
  );
}
function addLog(k) {
  const x = { id: uid(), day, time: clock() };
  if (k === 'water') {
    x.ml = Number($('ml').value);
    if (!(x.ml > 0 && x.ml <= 5000)) {
      toast('请核对这次的饮水量。');
      return;
    }
  }
  if (k === 'exercise') {
    x.name = activityChoices[timeDraft.which]?.[0];
    x.minutes = Number($('minutes').value);
    if (!x.name || !Number.isInteger(x.minutes) || x.minutes < 1 || x.minutes > 1440) {
      toast('请选活动，并填写有效分钟数。');
      return;
    }
  }
  if (k === 'body') {
    for (const [key, max] of [
      ['kg', 700],
      ['waist', 400],
      ['fat', 100],
    ]) {
      x[key] = Number($(key).value);
      if (x[key] < 0 || x[key] > max) {
        toast('请核对身体数据。');
        return;
      }
    }
    if (!x.kg && !x.waist && !x.fat) {
      toast('至少填写一项。');
      return;
    }
    state.body = state.body.filter((b) => b.day !== day);
  }
  if (k === 'exercise') {
    const effort = manualEffort(x);
    if (effort) x.effort = effort;
  }
  state[k].push(x);
  if (!save()) return;
  shut();
  render();
  toast('已保存' + logNames[k]);
}
function askDeleteLog(k, id) {
  sheet(
    '删除这条' + logNames[k] + '记录？',
    button('确认删除', "delLog('" + k + "','" + id + "')", 'danger wide') +
      button('取消', "logSheet('" + k + "')", 'secondary wide')
  );
}
function delLog(k, id) {
  state[k] = state[k].filter((x) => x.id !== id);
  if (!save()) return;
  render();
  logSheet(k);
}
let guideMoreOpen = false;
function plans() {
  return guidedPlans();
}
function habitPlans() {
  const offset = state.challenge
    ? Math.floor((Date.parse(today() + 'T12:00:00Z') - Date.parse(state.challenge + 'T12:00:00Z')) / 86400000)
    : -1;
  const done = state.challenge
    ? new Set(state.checks.filter((d) => d >= state.challenge && d <= shift(state.challenge, 20))).size
    : 0;
  return (
    '<div class="feature"><img src="rice_ball.png" alt=""><div class="front"><div class="micro">习惯挑战</div><h2>21 天记餐</h2><div class="tiny">' +
    (offset < 0 ? '每天给自己留一条饮食记录。' : '本轮已打卡 ' + done + ' / 21 天') +
    '</div></div></div>' +
    button(
      offset < 0
        ? '开始挑战'
        : offset > 20
          ? '开始新一轮挑战'
          : state.checks.includes(today())
            ? '今天已打卡'
            : '为今天的记录打卡',
      'checkChallenge()',
      'primary wide'
    ) +
    '<div class="sec"><h2>今天的食谱灵感</h2>' +
    button(shortDay(day) + ' ' + ic('event'), 'pickDate()', 'link') +
    '</div><div class="pills">' +
    ['家常', '素食']
      .map((p) => button(p, "pref('" + p + "')", 'pill ' + (state.foodPref === p ? 'active' : '')))
      .join('') +
    '</div>' +
    [0, 1, 2]
      .map((s) => {
        const i = planRecipe(s),
          r = recipes[i];
        return (
          '<div class="card"><div class="split"><span class="micro">' +
          slots[s] +
          '</span>' +
          button(ic('refresh') + ' 换一道', 'changeRecipe(' + s + ')', 'link') +
          '</div><button class="recipe" style="text-align:left;width:100%;padding:0" onclick="recipeDetail(' +
          i +
          ')"><img class="recipeimg" src="' +
          r[2] +
          '.png" alt=""><span class="grow"><b>' +
          r[0] +
          '</b><small>参考份量约 ' +
          round(sum(recipeItems(r), 'k')) +
          ' 千卡</small></span>' +
          ic('chevron_right') +
          '</button></div>'
        );
      })
      .join('') +
    windowCard() +
    '<div class="sec"><h2>进餐间隔</h2></div><div class="card"><b>' +
    (state.intervalStart
      ? '上次进餐后已过 ' + elapsed(Date.now() - state.intervalStart)
      : '记录两次进餐之间的时间') +
    '</b><p class="note">' +
    (state.intervals.length
      ? '最近一次间隔 ' + elapsed(state.intervals[state.intervals.length - 1].ms)
      : '按自己的用餐节奏开始和结束计时。') +
    '</p>' +
    button(state.intervalStart ? '结束计时' : '开始计时', 'intervalToggle()', 'secondary') +
    '</div>'
  );
}
function pref(p) {
  state.foodPref = p;
  if (!save()) return;
  render();
}
function elapsed(ms) {
  const m = Math.floor(Math.max(0, ms) / 60000);
  return Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分钟';
}
function intervalToggle() {
  if (state.intervalStart) {
    state.intervals.push({ day: today(), ms: Date.now() - state.intervalStart });
    state.intervalStart = 0;
  } else state.intervalStart = Date.now();
  if (!save()) return;
  render();
}
function checkChallenge() {
  const t = today();
  if (!state.challenge || t > shift(state.challenge, 20)) {
    state.challenge = t;
    if (!save()) return;
    render();
    toast('新一轮挑战从今天开始');
    return;
  }
  if (!meals(t).length) {
    day = t;
    visit('today');
    toast('先记下今天吃过的一餐，再来打卡。');
    return;
  }
  if (!state.checks.includes(t)) state.checks.push(t);
  if (!save()) return;
  render();
  toast('今日已打卡');
}
function recipeDetail(i) {
  const r = recipes[i],
    items = recipeItems(r);
  sheet(
    r[0],
    '<div class="feature"><img src="' +
      r[2] +
      '.png" alt=""><div class="front"><h2>约 ' +
      round(sum(items, 'k')) +
      ' 千卡</h2><span class="tiny">一份 · ' +
      r[1] +
      '</span></div></div><h3>参考用量</h3><p class="note">按实际吃下的量调整每一项，再记入日记。</p><div class="group">' +
      items
        .map(
          (x, j) =>
            '<div class="listrow"><span>' +
            esc(x.name) +
            '</span><label style="width:100px;margin:0"><input aria-label="' +
            esc(x.name) +
            '克数" id="recipeG' +
            j +
            '" type="number" min="0" max="10000" step="0.1" value="' +
            x.g +
            '"></label><small>g</small></div>'
        )
        .join('') +
      '</div><h3>做法</h3><p class="note">' +
      r[5] +
      '</p>' +
      button('按这份用量记入' + r[1], 'logRecipe(' + i + ')', 'primary wide')
  );
}
function logRecipe(i) {
  const r = recipes[i],
    s = slots.indexOf(r[1]);
  const records = [];
  for (const [j, item] of recipeItems(r).entries()) {
    const g = Number($('recipeG' + j)?.value ?? item.g);
    if (g < 0 || g > 10000) {
      toast('请核对用量。');
      return;
    }
    if (g > 0) records.push(newMeal(estimate(item.idx, g), s));
  }
  if (!records.length) {
    toast('请至少保留一种食材。');
    return;
  }
  state.meals.push(...records);
  if (!save()) return;
  visit('today');
  toast('已记入' + slots[s] + '，可逐项调整用量');
}
function stats() {
  const r = report(period),
    dates = Array.from({ length: period }, (_, i) => shift(day, i + 1 - period)),
    values = dates.map(energy),
    max = Math.max(...values, 1);
  const allDays = new Set(state.meals.map((x) => x.day)).size;
  return (
    '<div class="mast dayrow"><h1 class="heading" style="margin:0">日记回顾</h1>' +
    button(shortDay(day) + ' ' + ic('event'), 'pickDate()', 'link') +
    '</div><div class="pills">' +
    [
      [1, '日报'],
      [7, '周报'],
      [30, '月报'],
    ]
      .map(([n, l]) => button(l, 'setPeriod(' + n + ')', 'pill ' + (period === n ? 'active' : '')))
      .join('') +
    '</div>' +
    '<div class="card"><div class="split"><b>饮食摄入</b><span class="micro">' +
    r.days +
    ' 个记录日</span></div><h2 class="big">' +
    r.avg +
    ' <small style="font-size:14px">千卡 / 记录日</small></h2><div class="bars">' +
    dates
      .map(
        (d, i) =>
          '<div class="barcol" title="' +
          d +
          ' ' +
          values[i] +
          ' 千卡"><div class="bar" style="height:' +
          Math.max(2, (values[i] / max) * 78) +
          'px;opacity:' +
          (values[i] ? 1 : 0.25) +
          '"></div><small>' +
          (period <= 7 ? d.slice(8) : i === 0 || i === period - 1 ? Number(d.slice(8)) : '&nbsp;') +
          '</small></div>'
      )
      .join('') +
    '</div></div>' +
    '<div class="tilegrid">' +
    button(ic('directions_walk') + ' 活动时长<b>' + r.minutes + ' 分钟</b>', "logSheet('exercise')", 'tile') +
    button(
      ic('water_drop') +
        ' 累计饮水<b>' +
        sum(
          state.water.filter((x) => dates.includes(x.day)),
          'ml'
        ) +
        ' ml</b>',
      "logSheet('water')",
      'tile'
    ) +
    '</div>' +
    '<div class="card split"><span><b>当日步数</b><small class="sub">' +
    (state.steps?.[day] != null ? state.steps[day] + ' 步' : '来自系统健康连接') +
    '</small></span>' +
    button('同步步数', 'bridge&&bridge.steps(day)', 'secondary') +
    '</div><div class="sec"><h2>体重趋势</h2>' +
    button(ic('add') + ' 记身体数据', "logSheet('body')", 'link') +
    '</div><div class="card">' +
    (r.body.length
      ? '<b class="big">' +
        r.last.kg +
        ' <small style="font-size:16px">kg</small></b><div class="tiny">最近记录于 ' +
        r.last.day +
        '</div><canvas id="weightPlot" aria-label="体重曲线"></canvas>'
      : '<div class="empty">这段时间还没有体重记录。</div>') +
    '</div>' +
    '<div class="sec"><h2>我的徽章</h2></div><div class="card">' +
    [
      [allDays >= 1, '第一餐'],
      [allDays >= 7, '七日手记'],
      [state.exercise.length >= 5, '动起来'],
      [state.checks.length >= 21, '习惯养成'],
    ]
      .map(
        ([yes, n]) =>
          '<span class="badge ' +
          (yes ? '' : 'wait') +
          '">' +
          ic(yes ? 'emoji_events' : 'lock_outline') +
          n +
          '</span>'
      )
      .join('') +
    '</div>' +
    button(ic('share') + ' 分享这份摘要', 'shareReport()', 'secondary wide')
  );
}
function drawWeight() {
  const c = $('weightPlot');
  if (!c) return;
  const data = report(period).body,
    ratio = window.devicePixelRatio || 1,
    w = c.clientWidth,
    h = 125;
  c.width = w * ratio;
  c.height = h * ratio;
  const ctx = c.getContext('2d');
  ctx.scale(ratio, ratio);
  const nums = data.map((x) => x.kg),
    lo = Math.min(...nums) - 0.5,
    hi = Math.max(...nums) + 0.5,
    start = Date.parse(shift(day, 1 - period) + 'T12:00:00Z');
  const points = data.map((x) => [
    20 +
      (w - 40) * (period === 1 ? 0.5 : (Date.parse(x.day + 'T12:00:00Z') - start) / 86400000 / (period - 1)),
    12 + ((hi - x.kg) / (hi - lo)) * 80,
  ]);
  ctx.strokeStyle = '#d9dfcf';
  ctx.beginPath();
  ctx.moveTo(12, 99);
  ctx.lineTo(w - 12, 99);
  ctx.stroke();
  ctx.strokeStyle = '#3c775b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.fillStyle = '#356b51';
  for (const [x, y] of points) {
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '11px sans-serif';
  ctx.fillText(shortDay(shift(day, 1 - period)), 5, 117);
  ctx.textAlign = 'right';
  ctx.fillText(shortDay(day), w - 5, 117);
}
function setPeriod(n) {
  period = n;
  render();
}
function shareReport() {
  if (bridge) bridge.share('一餐日记 · 我的回顾\n' + summaryText(period));
}
function quickWeight(d = today(), fromHub = false) {
  const cur = state.body.find((b) => b.day === d);
  const prev = state.body.filter((b) => b.day < d && b.kg > 0).sort((a, b) => b.day.localeCompare(a.day))[0];
  profileMeasure('weight', {
    weight: cur?.kg || '',
    date: d,
    base: cur?.kg || prev?.kg || state.guide?.weight || 65,
    prev,
    back: fromHub ? `healthHub('${d}')` : 'shut()',
    fromHub,
  });
}
function quickWeightInfo(r) {
  const old = r.prev;
  if (!old) return '<small>每天可保存一条体重记录</small>';
  const diff = r.weight ? round((r.weight - old.kg) * (weightUnit === 'jin' ? 2 : 1), 1) : null;
  return (
    `<small>上次　${shortDay(old.day)}　${displayWeight(old.kg)} ${weightUnitName()}</small>` +
    (diff == null
      ? ''
      : `<p style="margin-top:8px"><b>${!diff ? '与上次相同' : (diff > 0 ? '+' : '') + diff + ' ' + weightUnitName()}</b></p>`)
  );
}
function commitWeight(r) {
  if (drawer !== 'sf-quickweight') return;
  const existing = state.body.find((a) => a.day === r.date);
  const entry = { ...(existing || { id: uid(), day: r.date }), kg: r.weight, time: clock() };
  const snapshot = state.body;
  state.body = [...state.body.filter((a) => a.day !== r.date), entry];
  if (!save()) {
    state.body = snapshot;
    return;
  }
  shut();
  render();
  if (r.fromHub) healthHub(r.date);
  toast('已记录 ' + displayWeight(entry.kg) + ' ' + weightUnitName());
}
function expandChoices(id, label, options, current) {
  const val = options.find((o) => String(o[0]) === String(current)) || options[0];
  return `<details class="sf-toexpand" name="preferences">
 <summary><b>${label}</b><span>${esc(val[1])}</span></summary>
 <div class="sf-choice-list">${options.map(([key, title]) => `<label onclick="choosePreference(this)"><input name="${id}" type="radio" value="${esc(key)}" ${String(key) === String(val[0]) ? 'checked' : ''}><b>${esc(title)}</b>${ic('check')}</label>`).join('')}</div></details>`;
}
function choosePreference(el) {
  const details = el.closest('details');
  details.querySelector('summary span').textContent = el.querySelector('b').textContent;
  const node = el.querySelector('input');
  node.checked = true;
  node.dispatchEvent(new Event('change', { bubbles: true }));
  details.open = false;
}
let timeDraft;
function recentActivity() {
  const list = state.exercise
    .slice(-10)
    .reverse()
    .map((x) => activityChoices.findIndex((t) => t[0] === x.name));
  return [...new Set([...list.filter((x) => x !== -1), 0, 1, 2, 4])].slice(0, 4);
}
function activityLabel(r) {
  const a = activityChoices[r.which];
  return button(ic(a[2]) + a[1] + ic('expand_more'), 'whichExercise()', 'sf-activity-name');
}
function logShortcuts(r) {
  return (
    `<div class="sf-shortcuts">${[10, 20, 30, 60].map((n) => button(n + ' 分钟', `selectMinutes(${n})`, 'sf-pill')).join('')}</div>` +
    (r.rows ? `<details class="sf-toexpand"><summary>当日记录</summary>${r.rows}</details>` : '')
  );
}
function whichExercise() {
  sfShow(
    '选运动',
    `<div class="sf-search">${ic('search')}<input type="search" aria-label="搜索运动" placeholder="搜索运动" maxlength="24" id="ex-search" oninput="listExercises()"></div><div id="ex-picker"></div>`,
    'sf-pickactivity',
    `profileMeasure('minutes',timeDraft)`
  );
  listExercises();
}
function listExercises() {
  const key = $('ex-search').value.trim(),
    list = activityChoices.map((row, i) => i).filter((i) => activityChoices[i][1].includes(key));
  const last = recentActivity();
  const pick = (i) =>
    sfRow(
      activityChoices[i][1],
      '',
      `pickExercise(${i})`,
      markIcon(activityChoices[i][2]),
      timeDraft.which === i ? ic('check') : ''
    );
  $('ex-picker').innerHTML =
    (key ? '' : sfTitle('常用') + panel(last.map(pick).join('')) + sfTitle('其他运动')) +
    (list.length
      ? panel(
          list
            .filter((i) => key || !last.includes(i))
            .map(pick)
            .join('')
        )
      : sfEmpty('没有匹配的运动', '', softTo('按其他运动记录', 'pickExercise(6)')));
}
function pickExercise(i) {
  timeDraft.which = i;
  profileMeasure('minutes', timeDraft);
}
