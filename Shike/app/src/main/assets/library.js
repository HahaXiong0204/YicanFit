'use strict';
let sportMode = 'outdoor',
  classFilter = '精选',
  shelf = { category: '全部', level: 0, gear: '不限', duration: 0, query: '', forDay: '' };
let classDraft = null,
  moveDraft = null;
const classTypes = [
  '全部',
  '有氧',
  '力量',
  '臀腿',
  '核心',
  '拉伸',
  '瑜伽',
  'HIIT',
  '跳绳',
  '工间',
  '冥想',
  '热身',
];
const isFavorite = (c) => !!state.starredClass?.includes(c.id);
const trackIcon = (id) =>
  ['cycle', 'spin'].includes(id)
    ? 'directions_bike'
    : id === 'walk' || id === 'hike'
      ? 'directions_walk'
      : id === 'timer'
        ? 'timer'
        : 'directions_run';
const courseMeta = (c, n = c.min) => `${n} 分钟　·　${levelLabel(c.level)}　·　${gearLabel(c)}`;
function classRow(c, fn = `shelf.forDay='';showClass('${c.id}')`, text = '') {
  return button(
    `${pict(c.photo, 'sf-rowPhoto')}<span class="grow"><b>${esc(c.title)}</b><small>${esc(text || courseMeta(c))}</small></span>${ic('chevron_right')}`,
    fn,
    'sf-row sf-class-row'
  );
}
function classCover(c, large = false) {
  return button(
    `${pict(c.photo)}<span><small>${esc(c.group)} ｜ ${levelLabel(c.level)}</small><strong>${esc(c.title)}</strong><small>${c.min} 分钟 · ${esc(gearLabel(c))}</small></span>${large ? `<i>${ic('play_arrow')}</i>` : ''}`,
    `showClass('${c.id}',${c.min},'${c.day || ''}')`,
    'sf-classCover' + (large ? ' feature' : '')
  );
}
const sportGroups = [
  ['lesson', '居家跟练', 'play_circle_outline'],
  ['outdoor', '跑步骑行', 'directions_run'],
  ['gym', '力量训练', 'fitness_center'],
  ['more', '运动工具', 'timer'],
];
function setSportMode(k) {
  if (k === sportMode) return;
  const previous = $('page').querySelector('.sf-sportTabs');
  const top = previous?.getBoundingClientRect().top;
  sportMode = k;
  render();
  const bar = $('page').querySelector('.sf-sportTabs');
  if (!bar) return;
  if (top != null && top < 0) bar.scrollIntoView({ block: 'start' });
  bar.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
}
function drawSports() {
  const title = sfTop(
    '运动',
    `<div class="sf-inline">${weatherChip()}${glyph('search', 'openLibrary()', '搜索课程')}${glyph('history', 'historyHub()', '运动记录')}</div>`
  );
  const nav = `<div class="sf-sportTabs" role="group" aria-label="选择运动分类">${sportGroups
    .map(
      ([key, name, icon]) =>
        `<button type="button" aria-pressed="${key === sportMode}" data-sport="${key}" onclick="setSportMode('${key}')">${ic(icon)}<span>${name}</span></button>`
    )
    .join('')}</div>`;
  const d = today(),
    logs = weekLogs(d).filter((x) => x.day <= d);
  const weekly = button(
    `<span>本周</span>${stat(sfDayCount(logs), '运动天数', '天')}${stat(movementMinutes(logs), '运动时长', '分钟')}${stat(kilo(sfDistance(logs)), '累计距离', '公里')}${ic('chevron_right')}`,
    'historyHub()',
    'sport-summary'
  );
  const data = (
    { lesson: discoverLessons, outdoor: outdoorHub, gym: gymHome, more: otherSports }[sportMode] ||
    discoverLessons
  )();
  return `<div class="sport-center">${title}<section class="training-spotlight" aria-label="今日训练">${trainingCover(d)}${weekly}</section>${nav}<div class="sport-body">${data}</div></div>`;
}
function otherSports() {
  return (
    sfTitle('训练工具') +
    panel(
      [
        ['calendar_today', '专项计划', '连续课程与日历安排', 'allSeries()'],
        ['timer', '间歇计时', '自定训练、休息与轮数', 'intervalBuilder()'],
        [
          'directions_walk',
          '每日步数',
          state.steps?.[today()] === undefined ? '手动填写或从手机同步' : state.steps[today()] + ' 步',
          'stepHub()',
        ],
        ['add_circle_outline', '补记运动', '游泳、球类、舞蹈、爬楼等', 'openSportLog()'],
        ['fitness_center', '动作库', '动作分解与容易出错的地方', 'moveLibrary()'],
        ['emoji_events', '挑战与奖牌', '查看个人进度', 'medalHub()'],
      ]
        .map(([i, t, s, fn]) => sfRow(t, s, fn, markIcon(i)))
        .join('')
    ) +
    sfTitle('轻松一下') +
    `<div class="sf-pair">${['calm', 'flow', 'release', 'ease'].map((id) => classCover(getClass(id))).join('')}</div>`
  );
}
function openLibrary(d = '', category = '全部', keep = false) {
  if (!keep) shelf = { category, level: 0, gear: '不限', duration: 0, query: '', forDay: d };
  sfShow(
    d ? `更换${shortLabel(d)}的训练` : '课程库',
    `<div class="sf-search">${ic('search')}<input type="search" id="sfFind" aria-label="搜索课程" placeholder="试试「10分钟 不跳」或「哑铃」" maxlength="45" value="${esc(shelf.query)}" oninput="shelf.query=this.value;drawLibrary()"></div>
 <div id="sf-filters"></div><div id="sf-results"></div>`,
    'sf-library'
  );
  libraryFilters();
  drawLibrary();
}
function libraryFilters() {
  const mk = (key, label, items) =>
    `<div class="sf-filterline"><small>${label}</small><div class="sf-scroll">${items.map(([v, t]) => sfPill(t, `shelf.${key}=${typeof v === 'number' ? v : `'${v}'`};libraryFilters();drawLibrary()`, shelf[key] === v)).join('')}</div></div>`;
  const xs = [
    mk(
      'category',
      '类型',
      classTypes.map((x) => [x, x])
    ),
    mk('level', '难度', [
      [0, '全部'],
      [1, '入门'],
      [2, '进阶'],
      [3, '挑战'],
    ]),
    mk('duration', '时长', [
      [0, '不限'],
      [1, '≤10 分'],
      [2, '11–20 分'],
      [3, '20 分以上'],
    ]),
    mk(
      'gear',
      '器械',
      ['不限', '无器械', '哑铃', '垫上', '椅子', '跳绳', '墙面'].map((x) => [x, x])
    ),
  ];
  const more =
    $('sf-filters').querySelector('details')?.open || shelf.gear !== '不限' || shelf.level || shelf.duration;
  $('sf-filters').innerHTML =
    xs[0] +
    '<details class="sf-toexpand" ' +
    (more ? 'open' : '') +
    '><summary>筛选课程<span>难度 · 时长 · 器械</span></summary>' +
    xs.slice(1).join('') +
    '</details>';
  alignSelected($('sf-filters'));
}
function drawLibrary() {
  const { category, level, gear, duration, query } = shelf;
  const list = allClasses().filter(
    (c) =>
      (category === '全部' || category === c.group) &&
      (!level || c.level === level) &&
      (!duration || duration === (c.min <= 10 ? 1 : c.min <= 20 ? 2 : 3)) &&
      (gear === '不限' || gearLabel(c).includes(gear)) &&
      searchClass(c, query)
  );
  $('sf-results').innerHTML =
    sfTitle(list.length + ' 节课', '重置筛选', `openLibrary('${shelf.forDay}')`) +
    (list.length
      ? panel(list.map((c) => classRow(c, `showClass('${c.id}',${c.min},'${shelf.forDay}',true)`)).join(''))
      : sfEmpty('没找到合适的课', '试试缩短关键词或放宽筛选条件。'));
}
function showClass(id, n, d = '', fromLibrary = false, sourceMove = '') {
  const c = getClass(id);
  if (!c) return;
  n = c.id === 'tabata' ? 12 : n || c.min;
  classDraft = { id, n, d, fromLibrary, sourceMove };
  const parts = makeParts(c, n),
    days = d && d !== today(),
    done = !!(d && wasCompleted(trainingOn(d), movesOn(d)));
  const back = sourceMove
    ? `previewMotion('${sourceMove}')`
    : fromLibrary
      ? `openLibrary('${d}','${shelf.category}',true)`
      : 'shut()';
  const preview = coursePartsList(c, parts);
  const badges = [...new Set(c.ids.map((x) => movesDB[x].part))].join('、');
  const choose = fromLibrary && d;
  const cta = choose
    ? callTo('换成这节课', `editTraining('${d}','lesson','${id}',${n})`)
    : days
      ? callTo('调整这天的训练', `changeTraining('${d}')`)
      : callTo(done ? '再练一次' : '开始跟练', `startLesson('${id}',${n},'${d}')`, 'play_arrow');
  const opts = choose ? '' : glyph('tune', 'lessonOptions()', '跟练设置');
  sfShow(
    '课程详情',
    `<div class="sf-banner sf-detail">${pict(c.photo)}<div><small>${esc(c.group)}  /  ${levelLabel(c.level)}</small><h2>${esc(c.title)}</h2></div></div>
 <div class="sf-stats">${stat(n, '课程时长', '分钟')}${stat(new Set(parts.filter((x) => x.id !== 'rest').map((x) => x.id)).size, '不同动作', '个')}${stat(levelLabel(c.level), '强度')}</div>
 <p class="sf-copy">${esc(c.note)} </p><small class="sf-context">准备　${esc(gearLabel(c))}　·　${esc(badges)}</small>
 ${
   c.id === 'tabata'
     ? ''
     : `<div class="sf-scroll">${[...new Set([10, 15, 20, 25, 30, c.min, n])]
         .sort((a, b) => a - b)
         .map((k) =>
           sfPill(k + ' 分钟', `showClass('${id}',${k},'${d}',${fromLibrary},'${sourceMove}')`, n === k)
         )
         .join('')}</div>`
 }
 ${sfTitle('动作预览', `<small>点动作看示范</small>`)}${preview}
 <p class="note">按身体感受调整速度，必要时延长休息。出现疼痛、眩晕或不适请停止。动作示意仅用于理解节奏。</p>
 ${state.ownClasses?.some((x) => x.id === id) ? button('移除自编课程', `removeOwn('${id}')`, 'link wide') : ''}`,
    'sf-class',
    back,
    `<div class="sf-footer-row">${opts}${cta}</div>`,
    glyph(
      isFavorite(c) ? 'star' : 'star_border',
      'toggleClassStar()',
      '收藏课程',
      isFavorite(c) ? 'gold' : ''
    )
  );
}
function reopenClass() {
  let o = classDraft;
  showClass(o.id, o.n, o.d, o.fromLibrary, o.sourceMove);
}
function toggleClassStar() {
  const c = getClass(classDraft.id);
  state.starredClass = isFavorite(c)
    ? state.starredClass.filter((k) => k !== c.id)
    : [...(state.starredClass || []), c.id];
  if (save()) {
    render();
    reopenClass();
    toast(isFavorite(c) ? '已加入收藏' : '已取消收藏');
  }
}
let atlasScroll = 0;
let ownDraft = { name: '', ids: [], min: 15 },
  atlasFilter = '全部',
  atlasQuery = '';
function moveLibrary(mode = 'view', keep = false) {
  if (!keep) {
    atlasScroll = 0;
    atlasFilter = '全部';
    atlasQuery = '';
  }
  moveDraft = { mode };
  const add = mode !== 'view';
  const top = `<div class="sf-search">${ic('search')}<input type="search" value="${esc(atlasQuery)}" aria-label="搜索动作或器械" placeholder="搜索动作、部位或器械" oninput="atlasQuery=this.value;atlasScroll=0;drawAtlas()"></div>`;
  const group = [
    '全部',
    ...new Set(Object.values(movesDB).map((x) => x.part)),
    ...(mode === 'compose' ? [] : ['健身房']),
  ];
  sfShow(
    add ? '添加动作' : '动作库',
    top +
      `<div class="sf-scroll">${group.map((k) => sfPill(k, `atlasScroll=0;atlasFilter='${k}';moveLibrary('${mode}',true)`, atlasFilter === k)).join('')}</div><div id="sf-atlas"></div>`,
    'sf-atlas',
    mode === 'compose' ? 'makeMyCourse(true)' : mode === 'gym' ? 'drawGym()' : 'shut()',
    mode === 'compose' ? callTo('编排课程 · ' + ownDraft.ids.length + ' 个动作', 'makeMyCourse(true)') : ''
  );
  drawAtlas();
  alignSelected($('sheet'));
  if (keep) document.querySelector('.flow-scroll').scrollTop = atlasScroll;
}
function drawAtlas() {
  const mode = moveDraft.mode;
  const items = mode === 'compose' ? Object.values(movesDB) : [...Object.values(movesDB), ...gymCatalog];
  const list = items.filter(
    (x) =>
      (atlasFilter === '全部' ||
        x.part === atlasFilter ||
        (atlasFilter === '健身房' && gymCatalog.includes(x))) &&
      (x.title + x.gear + x.part).includes(atlasQuery.trim())
  );
  $('sf-atlas').innerHTML = list.length
    ? `<small class="atlas-count">共 ${list.length} 个动作</small><div class="atlas-grid">${list.map((x) => movementTile(x, mode)).join('')}</div>`
    : sfEmpty('暂无匹配的动作');
}
function previewMotion(id, from = 'atlas', sourceMove = '') {
  if (drawer === 'sf-atlas') atlasScroll = document.querySelector('.flow-scroll').scrollTop;
  const x = movesDB[id] || gymCatalog.find((m) => m.id === id);
  if (!x) return;
  const back = /^template\d+$/.test(from)
    ? `liftPreview(${Number(from.slice(8))},'${sourceMove}')`
    : from === 'course'
      ? 'reopenClass()'
      : from === 'gym'
        ? 'drawGym()'
        : from === 'player'
          ? 'drawPlayer()'
          : `moveLibrary('${moveDraft?.mode || 'view'}',true)`;
  const add = from === 'atlas' && moveDraft?.mode !== 'view';
  const primary = add ? '加入训练' : from === 'player' ? '回到跟练' : from === 'gym' ? '回到训练' : '返回';
  const action = add
    ? moveDraft.mode === 'gym'
      ? `addGymMove('${id}')`
      : `ownAdd('${id}');moveLibrary('compose',true)`
    : back;
  sfShow(
    x.title,
    `<div class="sf-demo"><div id="pose"></div></div>
 ${clipControls()}
 <div class="sf-coach-note"><b>动作要领</b><p>${esc(x.cue)}</p>
 <small>${esc(x.safe || '首次使用器械，先让教练协助调好座椅、限位和重量。')}</small>
 ${x.easy ? `<details><summary>想轻松一些？</summary><p>${esc(x.easy)}</p></details>` : ''}</div>` +
      (from === 'atlas' && !add ? matchingLessons(id) : ''),
    'sf-action',
    back,
    callTo(primary, action)
  );
  demoPose(id);
}
function ownAdd(id) {
  if (ownDraft.ids.length >= 16) return toast('一次最多编排 16 个动作');
  ownDraft.ids.push(id);
  const btn = $('sheet').querySelector('.flow-footer button');
  if (btn) btn.textContent = '编排课程 · ' + ownDraft.ids.length + ' 个动作';
  toast('已加入' + movesDB[id].title);
}
function makeMyCourse(keep = false) {
  if (!keep) ownDraft = { name: '', min: 15, ids: [] };
  const rows = ownDraft.ids
    .map(
      (id, i) =>
        `<div class="sf-compose"><b>${i + 1}. ${movesDB[id].title}</b>${i > 0 ? glyph('arrow_upward', `ownSwitch(${i})`, '上移') : ''}${glyph('remove_circle_outline', `ownDraft.ids.splice(${i},1);makeMyCourse(true)`, '移除动作')}</div>`
    )
    .join('');
  sfShow(
    '自编课程',
    `<label>课程名<input id="sf-course-name" maxlength="22" placeholder="如 周三轻力量" value="${esc(ownDraft.name)}" oninput="ownDraft.name=this.value"></label>
 <div class="sf-scroll">${[10, 15, 20, 25, 30, 40].map((n) => sfPill(n + ' 分钟', `ownDraft.min=${n};makeMyCourse(true)`, ownDraft.min === n)).join('')}</div>` +
      sfTitle('训练动作', '添加动作', `moveLibrary('compose')`) +
      (rows
        ? panel(rows)
        : sfEmpty(
            '按想练的顺序加动作',
            '自动安排热身、组间休息和放松。',
            softTo('选择动作', `moveLibrary('compose')`, 'add')
          )),
    'sf-compose',
    'shut()',
    callTo('保存并预览', 'ownSave()')
  );
}
function ownSwitch(i) {
  let a = ownDraft.ids;
  [a[i - 1], a[i]] = [a[i], a[i - 1]];
  makeMyCourse(true);
}
function ownSave() {
  const o = ownDraft;
  if (!o.ids.length) return toast('请至少添加一个动作');
  const c = {
    id: 'my' + uid(),
    title: o.name.trim() || '我的自编训练',
    min: o.min,
    ids: [...o.ids],
    photo: o.ids.some((id) => movesDB[id].gear === '哑铃') ? 1 : 4,
    group: '力量',
    level: o.ids.some((id) => ['jump', 'climb', 'push', 'rope'].includes(id)) ? 3 : 2,
    note: '自编课程，按添加顺序循环练习。',
  };
  if (
    new Set(c.ids).size > makeParts(c).filter((x) => x.phase === '训练').length ||
    c.ids.length > makeParts(c).filter((x) => x.phase === '训练').length
  )
    return toast('时间不够排下全部动作，请增加时长或减少动作');
  state.ownClasses = [c, ...(state.ownClasses || [])];
  if (save()) {
    render();
    showClass(c.id);
  }
}
function removeOwn(id) {
  if (state.sfLive?.lesson === id) return toast('请先结束当前跟练');
  const a = [...state.ownClasses];
  state.ownClasses = a.filter((x) => x.id !== id);
  if (save()) {
    shut();
    render();
    offerUndo('已移除自编课程', () => {
      state.ownClasses = a;
      if (save()) render();
    });
  }
}
function intervalBuilder() {
  sfShow(
    '间歇计时',
    `<div class="sf-timer-face">${ic('timer')}<b id="intLength">08:00</b><small>总时长</small></div>` +
      [
        ['intWork', '活动秒数', 40, 1, 3600],
        ['intRest', '休息秒数', 20, 0, 1800],
        ['intCount', '循环轮数', 8, 1, 100],
      ]
        .map(([id, t, value, min, max]) =>
          textLabel(t, id, value, 'number', `min="${min}" max="${max}" oninput="calculateInterval()"`)
        )
        .join('') +
      `<p class="note">每轮含活动与休息。可搭配自己的动作，最后一轮休息用于调整呼吸。</p>`,
    'sf-interval',
    'shut()',
    callTo('开始计时', 'calculateInterval(true)', 'play_arrow')
  );
}
function calculateInterval(start = false) {
  const a = ['intWork', 'intRest', 'intCount'].map((k) => +$(k).value);
  const [work, rest, n] = a,
    total = (work + rest) * n;
  const ok =
    a.every(Number.isInteger) &&
    work > 0 &&
    work <= 3600 &&
    rest >= 0 &&
    rest <= 1800 &&
    n > 0 &&
    n <= 100 &&
    total <= 14400;
  $('intLength').textContent = ok ? formatDuration(total) : '—';
  if (start && ok) startCustom(work, rest, n);
  else if (start) toast('请检查间隔与轮数，总时长需在 4 小时内');
}
function alignSelected(host) {
  host.querySelectorAll('.sf-scroll>[aria-pressed=true]').forEach((el) => {
    const list = el.parentNode;
    const offset = el.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollLeft = Math.max(0, list.scrollLeft + offset - list.clientWidth / 2 + el.offsetWidth / 2);
  });
}
function pickForProfile(lead) {
  const p = state.guide,
    regular = p?.experience === 'regular',
    gym = p?.gym === 'gym';
  const strength = p?.goal === 'gain' || p?.goal === 'shape',
    careful = recordingOnly(p);
  const favorites = careful
    ? ['calm', 'zen', 'ease', 'seat']
    : strength
      ? ['full', 'core', 'lower', 'flow', 'desk', 'hips', 'seat']
      : ['full', 'flow', 'core', 'seat', 'walk', 'runprep', 'balance'];
  const hard = gym ? ['db', 'dblegs', 'dbbody', 'mix'] : ['tempo', 'abs', 'mix', 'quiet', 'ready'];
  const list = [
    ...new Set([
      ...(gym && !careful ? ['strong'] : []),
      ...(regular && !careful ? hard : []),
      ...favorites,
      ...(careful ? [] : ['calm', 'release', 'recover', 'begin', 'home', 'rideprep']),
    ]),
  ];
  return list
    .map(getClass)
    .filter((c) => c.id !== lead.id)
    .slice(0, 10);
}
