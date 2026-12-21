'use strict';
const gymCatalog = [
  ['坐姿腿举', '臀腿', '腿举机', '调整靠垫，双脚稳踩踏板，膝盖对准脚尖，不要锁死。'],
  ['坐姿划船', '肩背', '绳索', '挺胸坐稳，将握把拉至腰侧，再慢慢还原。'],
  ['器械推胸', '胸臂', '推胸机', '靠背坐稳，握把与胸齐平，向前推，控制回程。'],
  ['高位下拉', '肩背', '绳索', '下拉至上胸附近，肘部向下，避免后仰借力。'],
  ['坐姿腿弯举', '臀腿', '腿弯举机', '对齐器械转轴和膝关节，发力屈膝，控制还原。'],
  ['杠铃卧推', '胸臂', '杠铃', '需要合适的保护架与同伴保护，先掌握空杆技术。'],
  ['杠铃深蹲', '臀腿', '杠铃', '先设置好安全杆。站稳后控制下蹲，膝盖与脚尖同向。'],
  ['杠铃硬拉', '臀腿', '杠铃', '先练习徒手髋铰链。让杠铃贴近身体，保持腰背中立。'],
  ['辅助引体向上', '肩背', '辅助器械', '选合适辅助重量，躯干稳定，屈肘向上拉。'],
  ['腿屈伸', '臀腿', '器械', '膝关节与器械转轴对齐，缓慢伸腿，控制还原。'],
  ['绳索下压', '胸臂', '绳索', '上臂靠近躯干，屈伸肘关节，肩膀放松。'],
  ['髋外展', '臀腿', '器械', '扶住把手，坐稳后向两侧展开，再慢慢收回。'],
].map(([title, part, gear, cue], i) => ({ title, part, gear, cue, id: 'machine' + i }));
const gymMove = (id) =>
  movesDB[id] ||
  gymCatalog.find((x) => x.id === id) ||
  state.gymNames?.find((x) => x.id === id) || { id, title: '自定动作', part: '其他', gear: '自定' };
const liftPlans = [
  { name: '新手器械全身', ids: ['machine0', 'machine1', 'machine2', 'machine4'] },
  { name: '哑铃上肢', ids: ['row', 'floorpress', 'press', 'curl', 'raise'] },
  { name: '下肢基础', ids: ['goblet', 'rdl', 'machine4', 'calf'] },
  { name: '徒手训练', ids: ['chair', 'wall', 'bridge', 'calf'] },
  { name: '器械基础组合', ids: ['machine4', 'machine3', 'machine2', 'machine11'] },
  { name: '上肢推拉', ids: ['machine2', 'machine1', 'machine3', 'machine10'] },
  { name: '臀腿器械', ids: ['machine0', 'machine4', 'machine9', 'machine11', 'calf'] },
  { name: '肩背与手臂', ids: ['machine1', 'hammer', 'machine3', 'raise', 'machine10'] },
  { name: '居家一对哑铃', ids: ['goblet', 'row', 'floorpress', 'rdl', 'hammer'] },
];
function completedSets(x) {
  return x.exercises.flatMap((item) =>
    item.rows.filter((y) => y.done).map(({ reps, kg }) => ({ exercise: item.id, reps: +reps, kg: +kg }))
  );
}
function previousSets(id) {
  const logs = state.exercise
    .filter((x) => x.sets?.some((j) => j.exercise === id))
    .sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time));
  return logs[0]?.sets.filter((x) => x.exercise === id) || [];
}
function gymItem(id) {
  const prev = previousSets(id),
    count = prev.length || 2;
  return {
    id,
    rows: Array.from({ length: count }, (_, i) => ({
      kg: prev[i]?.kg ?? 0,
      reps: prev[i]?.reps ?? 8,
      done: false,
    })),
  };
}
function gymHub() {
  sportMode = 'gym';
  visit('sports');
}
function gymHome() {
  const past = state.exercise.filter((x) => x.kind === 'gym'),
    n = past.flatMap((x) => x.sets || []).length;
  const custom = (state.liftPlans || [])
    .map((c, i) =>
      sfRow(
        c.name,
        c.ids.map((k) => gymMove(k).title).join('、'),
        `startGym(${i},true)`,
        markIcon('fitness_center', 'blue')
      )
    )
    .join('');
  return (
    panel(
      sfRow(
        '自由记组',
        `累计完成 ${n} 组`,
        'startGym(-1)',
        markIcon('fitness_center'),
        ic('add_circle_outline')
      )
    ) +
    (custom ? sfTitle('我的模板', '管理', 'liftManager()') + panel(custom) : '') +
    sfTitle('从模板开始', '力量趋势', 'liftTrends()') +
    panel(
      liftPlans
        .map((p, i) =>
          sfRow(
            p.name,
            `共 ${p.ids.length} 个动作 · ${p.ids
              .slice(0, 2)
              .map((k) => gymMove(k).title)
              .join('、')}等`,
            `startGym(${i})`,
            movementPhoto(p.ids[0])
          )
        )
        .join('')
    ) +
    sfTitle('最近训练', '全部记录', 'historyHub()') +
    historyRows(past.slice(-3).reverse())
  );
}
function liftManager() {
  sfShow(
    '我的模板',
    panel(
      (state.liftPlans || [])
        .map((c, i) =>
          sfRow(
            c.name,
            c.ids.map((k) => gymMove(k).title).join('、'),
            `removeLift(${i})`,
            '',
            ic('delete_outline')
          )
        )
        .join('')
    ),
    'sf-templates'
  );
}
function removeLift(i) {
  const old = state.liftPlans.splice(i, 1)[0];
  if (save()) {
    shut();
    render();
    offerUndo('模板已移除', () => {
      state.liftPlans.splice(i, 0, old);
      if (save()) render();
    });
  }
}
function startGym(i, custom = false, scheduled = null) {
  if (liveConflict()) return;
  const plan = (custom ? state.liftPlans : liftPlans)[i];
  const a = trainingOn(today());
  const exercises = scheduled
    ? scheduled.ids.map((id) => {
        const prev = previousSets(id);
        return {
          id,
          rows: Array.from({ length: scheduled.setCount }, (_, k) => ({
            kg: prev[k]?.kg ?? prev[0]?.kg ?? 0,
            reps: scheduled.reps,
            done: false,
          })),
        };
      })
    : (plan?.ids || []).map(gymItem);
  if (
    !prepareLive('gym', plan?.name || '自由力量训练', {
      cover: 1,
      exercises,
      rest: state.liftRest || 60,
      restTo: 0,
      liftKey: scheduled?.id,
      fromGuide: !!scheduled || (state.guide?.gym === 'gym' && getClass(a?.id)?.group === '力量'),
    })
  )
    return;
  drawGym();
  if (!plan) pickGym();
}
function pickGym(q = '') {
  sfShow(
    '选择训练动作',
    `<div class="sf-search">${ic('search')}<input id="gym-query" type="search" maxlength="22" placeholder="搜动作、部位或器械" value="${esc(q)}" oninput="gymSearch()"></div><div id="gym-list"></div>`,
    'sf-gympick',
    'drawGym()',
    softTo('创建自定义动作', 'gymCustom()', 'add')
  );
  gymSearch();
}
function gymSearch() {
  const q = $('gym-query').value.trim();
  const data = [...(state.gymNames || []), ...gymCatalog, ...Object.values(movesDB)].filter((x) =>
    (x.title + x.gear + x.part).includes(q)
  );
  $('gym-list').innerHTML = data.length
    ? panel(
        data
          .map((m) =>
            sfRow(m.title, `${m.part} · ${m.gear}`, `addGymMove('${m.id}')`, movementPhoto(m.id), ic('add'))
          )
          .join('')
      )
    : sfEmpty('没有匹配项', '可用下方按钮自定义动作。');
}
function gymCustom() {
  const q = $('gym-query')?.value.trim() || '';
  sheet(
    '自定义动作',
    textLabel('名称', 'gym-name', q, 'text', 'maxlength="22"') +
      callTo('加入训练', 'createGymMove()') +
      '<button hidden data-go-back onclick="pickGym()"></button>',
    'sf-customgym'
  );
}
function createGymMove() {
  const name = $('gym-name').value.trim();
  if (!name) return toast('请输入动作名');
  const m = { id: 'custom' + uid(), title: name, gear: '自定', part: '其他' };
  state.gymNames ??= [];
  state.gymNames.push(m);
  addGymMove(m.id);
}
function addGymMove(id) {
  const a = indoorLive.exercises;
  if (a.length >= 25) return toast('单场最多 25 个动作');
  if (a.some((t) => t.id === id)) return toast('该动作已在训练中，可直接加组。');
  a.push(gymItem(id));
  indoorLive.focus = id;
  saveLive();
  drawGym();
}
function currentLift() {
  const x = indoorLive,
    a = x.exercises;
  let i = a.findIndex((v) => v.id === x.focus && v.rows.some((r) => !r.done));
  if (i < 0) i = a.findIndex((v) => v.rows.some((r) => !r.done));
  if (i < 0) return null;
  x.focus = a[i].id;
  const j = a[i].rows.findIndex((v) => !v.done);
  return { i, j, m: gymMove(a[i].id), item: a[i], r: a[i].rows[j] };
}
function goLift(i) {
  const x = indoorLive,
    item = x.exercises[i];
  if (!item) return;
  if (!item.rows.some((v) => !v.done)) return liftRows(i);
  x.focus = item.id;
  saveLive();
  drawGym();
}
function liftRows(i) {
  const x = indoorLive.exercises[i],
    m = gymMove(x.id);
  const rows = x.rows
    .map((r, j) =>
      sfRow(
        `第 ${j + 1} 组`,
        `${r.kg || '0'} kg　×　${r.reps || '—'} 次`,
        r.done ? `checkSet(${i},${j})` : `goLift(${i})`,
        markIcon(r.done ? 'check' : 'play_arrow'),
        r.done ? '撤回' : '继续'
      )
    )
    .join('');
  sfShow(
    m.title,
    panel(rows) + button('管理动作', `gymEdit(${i})`, 'sf-link wide'),
    'sf-liftrows',
    'liftList()',
    softTo('加一组', `addSet(${i})`, 'add')
  );
}
function liftList() {
  const x = indoorLive,
    ex = x.exercises,
    now = currentLift();
  const rows = ex
    .map((item, i) => {
      const n = item.rows.filter((s) => s.done).length;
      return `<div class="sf-actual">${sfRow(gymMove(item.id).title, `${n} / ${item.rows.length} 组`, `goLift(${i})`, markIcon(n === item.rows.length ? 'done' : i === now?.i ? 'play_arrow' : 'fitness_center', i === now?.i ? '' : 'blue'), '')}${glyph('more_horiz', `liftRows(${i})`, '查看和调整组数')}</div>`;
    })
    .join('');
  sfShow(
    '动作清单',
    panel(rows) +
      softTo('添加动作', 'pickGym()', 'add') +
      button('保存为模板', 'saveLiftPlan()', 'link wide') +
      button('结束训练', 'finishIndoor()', 'link wide'),
    'sf-liftlist',
    'drawGym()',
    callTo('回到训练', 'drawGym()')
  );
}
function changeRep(field, d) {
  const row = currentLift()?.r,
    el = $('gym-' + field);
  if (!row || !el) return;
  const x =
    field === 'kg'
      ? Math.max(0, Math.min(1500, round(Number(el.value || 0) + d, 2)))
      : Math.min(5000, Math.max(1, Math.round(Number(el.value || 0) + d)));
  row[field] = x;
  row.edited = true;
  el.value = x;
  saveLive();
}
function inputLift(el, field) {
  const cur = currentLift();
  if (cur) {
    cur.r[field] = el.value;
    cur.r.edited = true;
    saveLive();
  }
}
function gymAdjust(field, val) {
  const kg = field === 'kg',
    title = kg ? '总重量 kg' : '次数',
    delta = kg ? 2.5 : 1;
  return `<div class="sf-counter"><small>${title}</small><div>${glyph('remove', `changeRep('${field}',-${delta})`, '减少' + title)}
  <input id="gym-${field}" type="text" inputmode="${kg ? 'decimal' : 'numeric'}" autocomplete="off" maxlength="7" aria-label="${title}" onfocus="this.select()" value="${esc(val)}" oninput="inputLift(this,'${field}')">
  ${glyph('add', `changeRep('${field}',${delta})`, '增加' + title)}</div></div>`;
}
function drawGym() {
  const x = indoorLive;
  if (!x || x.kind !== 'gym') return;
  const saved = completedSets(x),
    cur = currentLift(),
    rest = x.restTo > liveElapsed() && cur;
  if (!cur && !saved.length) {
    sfShow(
      '自由力量训练',
      sfEmpty('选择第一个动作', '', callTo('添加动作', 'pickGym()', 'add')),
      'sf-gym',
      'liveMinimize()',
      softTo('结束训练', 'finishIndoor()')
    );
    return;
  }
  const time = `<div class="sf-lift-time">${button(ic(x.paused ? 'play_arrow' : 'pause') + '<b id="gym-time"></b>', 'togglePause()', 'sf-link')}${cur ? button('结束训练', 'finishIndoor()', 'sf-link') : ''}${cur ? button(ic('timer') + '<span id="gym-rest"></span>', 'restSetting()', 'sf-link') : ''}</div>`;
  const head = cur
    ? `<div class="sf-lift-track">${x.exercises.map((e, i) => `<div class="${cur.i === i ? 'here' : e.rows.every((v) => v.done) ? 'ok' : ''}"></div>`).join('')}</div>`
    : '';
  const undo =
    x.lastSet && x.exercises.some((v) => v.id === x.lastSet.id && v.rows[x.lastSet.j]?.done)
      ? button('撤回上一组', 'undoLastLift()', 'sf-link')
      : '';
  let body = '',
    foot = '';
  if (!cur) {
    const volume = round(
      saved.reduce((t, r) => t + r.kg * r.reps, 0),
      1
    );
    body = `<div class="sf-lift-done">${markIcon('done')}<h2>全部完成</h2><b>${saved.length} 组　·　${volume} kg</b>${undo}</div>`;
    foot = `<div class="sf-footer-row">${softTo('再加动作', 'pickGym()', 'add')}${callTo('结束训练', 'finishIndoor()', 'check')}</div>`;
  } else {
    const { item, m, i, j, r } = cur,
      prev = previousSets(item.id)[j];
    const name = `<div class="sf-lift-name"><small>${rest ? '接下来　' : ''}动作 ${i + 1}/${x.exercises.length}　·　第 ${j + 1}/${item.rows.length} 组</small><button type="button" onclick="showGymTip('${item.id}')">${esc(m.title)}${ic('info_outline')}</button></div>`;
    if (rest) {
      body = `<div id="liftRest" class="sf-lift-done"><small>组间休息</small><div class="sf-rest-face"><strong id="sf-rest-num"></strong></div>${name}${undo}</div>`;
      foot = `<div class="sf-footer-row">${softTo('加 15 秒', 'extendLiftRest()')}${callTo('跳过休息', 'endLiftRest()', 'skip_next')}</div>`;
    } else {
      const stage = movesDB[m.id] || gymCatalog.some((o) => o.id === m.id);
      body =
        name +
        `<button class="sf-lift-demo" onclick="showGymTip('${item.id}')" aria-label="查看动作要领">${stage ? '<div id="pose"></div>' : pict(1)}</button>
      <div class="sf-lift-fields">${gymAdjust('kg', r.kg)}${gymAdjust('reps', r.reps)}</div>
      <div class="sf-lift-last">${prev ? `上次 ${prev.kg} kg × ${prev.reps} 次` : m.gear === '徒手' || m.gear === '垫上' ? '徒手重量记为 0' : esc(m.gear + '　·　按实际重量记录')}</div>
      <div class="sf-lift-bts">${button(ic('add') + '加一组', `addSet(${i})`, 'sf-link')}${undo}</div>`;
      foot = callTo(
        x.paused ? '继续训练' : '完成这一组',
        x.paused ? 'togglePause()' : `checkSet(${i},${j})`,
        x.paused ? 'play_arrow' : 'check'
      );
    }
  }
  sfShow(
    x.title,
    head + time + body,
    'sf-gym',
    'liveMinimize()',
    foot,
    glyph('format_list_bulleted', 'liftList()', '动作清单与结束训练'),
    'sf-liftpage'
  );
  if (cur && !rest && $('pose')) demoPose(cur.item.id, x.paused);
  setScreen(!x.paused && !!cur);
  gymTick();
}
function endLiftRest() {
  if (indoorLive?.kind === 'gym') {
    indoorLive.restTo = 0;
    saveLive();
    drawGym();
  }
}
function extendLiftRest() {
  const x = indoorLive;
  x.restTo = Math.min(x.restTo + 15, liveElapsed() + 600);
  saveLive();
  gymTick();
}
function undoLastLift() {
  const x = indoorLive,
    { id, j } = x.lastSet || {},
    i = x.exercises.findIndex((t) => t.id === id);
  if (i >= 0 && x.exercises[i].rows[j]?.done) checkSet(i, j);
}
function gymTick() {
  const x = indoorLive;
  if (!x || !$('gym-time')) return;
  $('gym-time').textContent = formatDuration(liveElapsed());
  const left = Math.ceil(x.restTo - liveElapsed());
  if (x.restTo && left <= 0) {
    x.restTo = 0;
    if (voiceEnabled()) trySpeech('休息结束，开始下一组。');
    saveLive();
    if ($('liftRest')) return drawGym();
  }
  if ($('gym-rest')) $('gym-rest').textContent = '休息 ' + x.rest + ' 秒';
  if ($('sf-rest-num')) {
    $('sf-rest-num').textContent = formatDuration(Math.max(0, left));
    $('liftRest').style.setProperty('--remain', Math.min(1, left / x.rest) * 360 + 'deg');
  }
}
function checkSet(i, j) {
  const x = indoorLive,
    item = x?.exercises?.[i],
    r = item?.rows?.[j];
  if (!r) return;
  if (
    !r.done &&
    (!/^\d+(\.\d{0,2})?$/.test(String(r.kg)) ||
      +r.kg > 1500 ||
      !/^\d+$/.test(String(r.reps)) ||
      +r.reps < 1 ||
      +r.reps > 5000)
  )
    return toast('请核对总重量和次数，徒手重量记为 0');
  if (!r.done && x.paused) liveResume();
  r.done = !r.done;
  x.focus = item.id;
  if (r.done) {
    r.kg = +r.kg;
    r.reps = +r.reps;
    x.lastSet = { id: item.id, j };
    const next = item.rows[j + 1];
    if (next && !next.edited && !next.done) {
      next.kg = r.kg;
      next.reps = r.reps;
    }
  } else x.lastSet = null;
  const more = currentLift();
  x.restTo = r.done && more ? liveElapsed() + x.rest : 0;
  if (!more) freezeClock();
  if (saveLive()) drawGym();
}
function addSet(i) {
  const item = indoorLive.exercises[i],
    a = item.rows;
  if (a.length >= 50) return toast('每项动作最多 50 组');
  a.push({ kg: a.at(-1).kg, reps: a.at(-1).reps, done: false });
  indoorLive.focus = item.id;
  if (saveLive()) drawGym();
}
function showGymTip(id) {
  if (movesDB[id] || gymCatalog.some((m) => m.id === id)) return previewMotion(id, 'gym');
  const m = gymMove(id);
  sheet(
    m.title,
    `<p class="sf-copy">${esc(m.cue || '请按你熟悉的方式进行练习。')}</p><p class="note">首次使用器械，请先让教练协助调节座椅、限位和重量。</p>` +
      callTo('回到训练', 'drawGym()') +
      '<button hidden data-go-back onclick="drawGym()"></button>',
    'sf-gymtip'
  );
}
function gymEdit(i) {
  const item = indoorLive.exercises[i];
  sheet(
    gymMove(item.id).title,
    (i ? softTo('上移动作', `reorderLift(${i},'up')`) : '') +
      (item.rows.some((a) => !a.done) && item.rows.length > 1
        ? softTo('删除最后一个未完成组', `reorderLift(${i},'trim')`)
        : '') +
      (item.rows.some((a) => a.done)
        ? '<p class="note">先撤回完成的组，才能移除动作。</p>'
        : button('移除动作', `reorderLift(${i},'remove')`, 'danger wide')) +
      button('返回', 'drawGym()', 'link wide') +
      '<button hidden data-go-back onclick="drawGym()"></button>',
    'sf-editlift'
  );
}
function reorderLift(i, type) {
  const a = indoorLive.exercises,
    b = a[i].rows;
  if (type === 'up' && i > 0) [a[i - 1], a[i]] = [a[i], a[i - 1]];
  if (type === 'trim' && b.length > 1) b.splice(b.length - 1 - [...b].reverse().findIndex((r) => !r.done), 1);
  if (type === 'remove' && !b.some((r) => r.done)) a.splice(i, 1);
  saveLive();
  drawGym();
}
function restSetting() {
  sheet(
    '组间休息',
    `<div class="sf-grid-3">${[30, 45, 60, 90, 120, 180].map((n) => sfPill(n + ' 秒', `setRest(${n})`, n === indoorLive.rest)).join('')}</div>` +
      callTo('跳过当前休息', 'indoorLive.restTo=0;saveLive();drawGym()') +
      '<button hidden data-go-back onclick="drawGym()"></button>',
    'sf-resttime'
  );
}
function setRest(n) {
  state.liftRest = indoorLive.rest = n;
  if (indoorLive.restTo) indoorLive.restTo = liveElapsed() + n;
  if (saveLive()) drawGym();
}
function saveLiftPlan() {
  if (!indoorLive.exercises.length) return toast('先添加想练的动作');
  sheet(
    '保存训练模板',
    textLabel('名称', 'lift-name', indoorLive.title, 'text', 'maxlength="22"') +
      callTo('保存', 'saveLiftName()') +
      '<button hidden data-go-back onclick="drawGym()"></button>',
    'sf-liftname'
  );
}
function saveLiftName() {
  const name = $('lift-name').value.trim();
  if (!name) return toast('请填写名称');
  state.liftPlans ??= [];
  state.liftPlans.unshift({ name, ids: indoorLive.exercises.map((x) => x.id) });
  if (saveLive()) {
    render();
    drawGym();
    toast('已保存到健身房模板');
  }
}
function liftTrends(id = '') {
  const logs = state.exercise
    .filter((x) => x.kind === 'gym')
    .sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time));
  const ids = [...new Set(logs.flatMap((x) => x.sets.map((y) => y.exercise)))];
  if (!ids.length)
    return sfShow(
      '力量趋势',
      sfEmpty('还没有完成的组', '记录重量、次数后，在这里比较历次训练。'),
      'sf-liftstats'
    );
  if (!id) id = ids[0];
  const data = logs
    .map((x) => ({ id: x.id, date: x.day, sets: x.sets.filter((j) => j.exercise === id) }))
    .filter((x) => x.sets.length);
  const sets = data.flatMap((x) => x.sets);
  const max = Math.max(...sets.map((x) => x.kg)),
    best = Math.max(...sets.filter((x) => x.kg === max).map((x) => x.reps));
  sfShow(
    '力量趋势',
    `<div class="sf-scroll">${ids.map((k) => sfPill(esc(gymMove(k).title), `liftTrends('${k}')`, k === id)).join('')}</div>` +
      panel(
        `<div class="sf-stats">${stat(max, '最高重量', 'kg')}${stat(best, '该重量最高次数', '次')}${stat(data.length, '训练次数', '次')}</div>`
      ) +
      sfTitle('历次表现') +
      panel(
        data
          .map((x) =>
            sfRow(
              shortDay(x.date),
              x.sets.map((r) => r.kg + ' kg × ' + r.reps).join('　'),
              `recordDetail('${x.id}')`
            )
          )
          .join('')
      ),
    'sf-liftstats'
  );
}
function plannedLift(key, minutes, d) {
  const idx = Number(key.split(':')[1]),
    m = liftPlans[idx];
  const ids = minutes <= 15 ? m.ids.slice(0, 3) : m.ids.slice();
  const setCount = minutes < 25 ? 1 : 2;
  return {
    id: key,
    d,
    kind: 'gym',
    minutes,
    title: m.name,
    photo: 1,
    ids,
    setCount,
    reps: 8,
    reason: '按实际负重记录，按需要调整组数和次数。',
  };
}
function gymMeta(x) {
  return x.minutes + ' 分钟 · ' + x.ids.length + ' 个动作 · ' + x.ids.length * x.setCount + ' 组';
}
function liftDetail(x) {
  return (
    '<div class="cycle-steps"><small>先热身，按实际负重和次数记录</small>' +
    x.ids
      .map(
        (id) =>
          '<div><b>' +
          esc(gymMove(id).title) +
          '</b><span>' +
          x.setCount +
          ' 组 × ' +
          x.reps +
          ' 次</span></div>'
      )
      .join('') +
    '</div>'
  );
}
function viewPlannedLift(a) {
  const go = a.d === today();
  sfShow(
    a.title,
    '<div class="sf-banner">' +
      pict(1) +
      '<div><small>' +
      shortDay(a.d) +
      '</small><h2>' +
      gymMeta(a) +
      '</h2></div></div>' +
      panel(liftDetail(a)) +
      '<p class="sf-copy">首次使用器械，请工作人员协助调节座椅与阻力。预留组间休息，感到不适就停下。</p>',
    'sf-lift-details',
    'shut()',
    go
      ? callTo('开始训练', 'beginPlannedLift()', 'play_arrow')
      : softTo('调整训练', `changeTraining('${a.d}')`)
  );
}
function beginPlannedLift() {
  const a = trainingOn(today());
  if (a?.kind !== 'gym') return toast('请检查今天的训练安排');
  startGym(Number(a.id.split(':')[1]), false, a);
}
