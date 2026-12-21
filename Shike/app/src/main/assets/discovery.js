'use strict';

function movementPhoto(id) {
  const { ids, cols, rows } = motionSheet;
  const i = ids.indexOf(id);
  if (i < 0) return markIcon('fitness_center');
  const x = ((i % cols) * 100) / (cols - 1),
    y = (Math.floor(i / cols) * 100) / (rows - 1);
  return `<span class="movement-photo" aria-hidden="true" style="background-position:${x}% ${y}%;background-size:${cols * 100}% ${rows * 100}%"></span>`;
}
function quietClass(c) {
  return !c.ids.some((id) => ['jog', 'rope', 'jump'].includes(id));
}
function standingClass(c) {
  return !c.ids.some(
    (id) =>
      ['垫上', '椅子'].includes(movesDB[id].gear) ||
      ['floorpress', 'slide', 'plank', 'bridge', 'kick', 'climb', 'bird', 'dead', 'push', 'toetap'].includes(
        id
      )
  );
}
function searchClass(c, query) {
  const weighted = classGear(c);
  const tags = [
    c.level === 1 ? '新手 初级 零基础' : '',
    c.min <= 10 ? '短练 快练 碎片' : '',
    quietClass(c) ? '不跳 无跳跃 静音 低冲击' : '',
    standingClass(c) ? '站立 站姿 不下地' : '',
    c.group === '工间' || c.id === 'seat' ? '工位 上班 办公室 工间 久坐' : '',
    !weighted.length ? '徒手 无器械' : '',
    c.ids.some((x) => x.startsWith('sit')) ? '坐姿 椅子' : '',
    c.title,
    c.note,
    c.group,
    gearLabel(c),
    ...c.ids.map((id) => movesDB[id].title + ' ' + movesDB[id].part),
  ]
    .join(' ')
    .toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((q) => {
      const t = q.match(/^(\d{1,2})分(?:钟)?(?:内)?$/);
      return t ? c.min <= Number(t[1]) : tags.includes(q);
    });
}
const discoveryFilters = ['精选', '10 分钟内', '不跳跃', '工位', '徒手', '收藏'];
function selectScene(k) {
  classFilter = k;
  render();
}
function featuredClasses() {
  const all = allClasses(),
    x = trainingOn(today());
  let top;
  switch (classFilter) {
    case '精选': {
      const regular = state.guide?.experience === 'regular' && !recordingOnly(state.guide);
      const recent = new Set(state.exercise.slice(-5).map((r) => r.course));
      const active = x?.kind === 'lesson' ? getClass(x.id) : getClass('light');
      const jobs = mealPrefs().role;
      const easy = recordingOnly(state.guide) || x?.kind === 'rest';
      const more = easy
        ? ['rotateflow', 'sitfive', 'unwind', 'calm']
        : jobs === 'office' || jobs === 'student' || jobs === 'shift'
          ? ['sitfive', 'softwalk', 'break', 'rotateflow']
          : ['softwalk', 'coreup', 'desksteps', 'unwind'];
      const moreIds = [
        ...more,
        ...(easy
          ? []
          : state.guide?.gym === 'gym'
            ? ['dbbasics', 'dbarm']
            : ['legquiet', 'upright', 'corefloor']),
      ];
      const matches = [...new Set([...moreIds.map(getClass), ...pickForProfile(active)])].filter(
        (c) => c && c.id !== x?.id && (regular || c.level === 1)
      );
      top = matches.sort((a, b) => Number(recent.has(a.id)) - Number(recent.has(b.id)));
      // Feature a different, appropriate choice each day without changing a scheduled session.
      const count = Math.min(4, top.length);
      if (count) top.unshift(...top.splice(Math.abs(daysBetween('2025-01-01', today())) % count, 1));
      if (state.ownClasses?.length) top.splice(1, 0, ...state.ownClasses);
      break;
    }
    case '工位':
      top = all.filter(
        (c) => c.group === '工间' || ['seat', 'break', 'rotateflow', 'desksteps'].includes(c.id)
      );
      break;
    case '10 分钟内':
      top = all.filter((c) => c.min <= 10).sort((a, b) => a.min - b.min);
      break;
    case '徒手':
      top = all.filter((c) => !classGear(c).length);
      break;
    case '不跳跃':
      top = all.filter((c) => quietClass(c) && c.group !== '冥想' && c.level === 1);
      break;
    case '收藏':
      top = all.filter(isFavorite);
      break;
    default:
      top = all.filter((c) => c.group === classFilter);
  }
  return top;
}
function discoverLessons() {
  const top = featuredClasses();
  const heading = classFilter === '精选' ? '适合你的课' : classFilter === '收藏' ? '收藏的课' : classFilter;
  const links = [
    ['grid_view', '课程库', 'openLibrary()'],
    ['accessibility_new', '动作库', 'moveLibrary()'],
    ['calendar_today', '专项计划', 'allSeries()'],
    ['add', '自编课', 'makeMyCourse()'],
  ];
  const shortcuts = `<div class="discover-tools">${links.map(([icon, n, act]) => button(ic(icon) + `<span>${n}</span>`, act, 'discover-tool')).join('')}</div>`;
  const filters = `<div class="sf-scroll scenes">${discoveryFilters.map((k) => sfPill(k, `selectScene('${k}')`, classFilter === k)).join('')}</div>`;
  const series =
    seriesFor(today()) && !recordingOnly(state.guide) ? panel(courseBlock(), 'sf-series-row') : '';
  return (
    shortcuts +
    series +
    filters +
    (!top.length
      ? sfEmpty('还没有收藏', '点课程右上角的星标，下次就能在这里找到。', softTo('浏览课程', 'openLibrary()'))
      : sfTitle(heading, '全部课程', 'openLibrary()') +
        panel(top.map((c) => classRow(c)).join(''), 'discover-rows'))
  );
}
function movementTile(x, mode) {
  const detail = button(
    movementPhoto(x.id) + brief(x.title, x.part + ' · ' + x.gear),
    `previewMotion('${x.id}','atlas')`,
    'motion-card-main'
  );
  const add =
    mode === 'view'
      ? ''
      : glyph(
          'add',
          mode === 'gym' ? `addGymMove('${x.id}')` : `ownAdd('${x.id}')`,
          '加入' + x.title,
          'motion-add'
        );
  return `<div class="motion-card">${detail}${add}</div>`;
}
function coursePartsList(c, parts) {
  const preview = parts.filter((x) => x.id !== 'rest');
  const groups = new Map();
  for (const x of preview) {
    const key = x.phase + '_' + x.id;
    if (!groups.has(key)) groups.set(key, { ...x, rounds: 0, total: 0 });
    const block = groups.get(key);
    block.rounds++;
    block.total += x.seconds;
  }
  const rows = [...groups.values()]
    .map((x) =>
      sfRow(
        movesDB[x.id].title,
        `${x.phase} · ${x.rounds > 1 ? x.rounds + ' 次 · 共 ' : ''}${x.total} 秒`,
        `previewMotion('${x.id}','course')`,
        movementPhoto(x.id)
      )
    )
    .join('');
  const sequence = parts
    .map(
      (x, i) =>
        `<li><span>${i + 1}.　${x.id === 'rest' ? '休息' : esc(movesDB[x.id].title)}</span><b>${x.seconds} 秒</b></li>`
    )
    .join('');
  return (
    panel(rows, 'class-moves') +
    `<details class="course-order"><summary>完整跟练顺序 · ${parts.length} 段</summary><ol>${sequence}</ol></details>`
  );
}
function matchingLessons(id) {
  const lessons = allClasses().filter((c) => c.ids.includes(id));
  const lifts = liftPlans.map((l, i) => ({ ...l, i })).filter((l) => l.ids.includes(id));
  if (!lessons.length && !lifts.length) return '';
  return (
    sfTitle('练到这个动作') +
    panel(
      lessons
        .slice(0, 4)
        .map((c) => classRow(c, `showClass('${c.id}',undefined,'',false,'${id}')`))
        .join('') +
        lifts
          .slice(0, 2)
          .map((l) =>
            sfRow(
              l.name,
              '健身房 · ' + l.ids.length + ' 个动作',
              `liftPreview(${l.i},'${id}')`,
              markIcon('fitness_center')
            )
          )
          .join('')
    )
  );
}
function liftPreview(i, sourceMove = '') {
  const x = liftPlans[i];
  if (!x) return;
  sfShow(
    x.name,
    panel(
      x.ids
        .map((k) =>
          sfRow(
            gymMove(k).title,
            gymMove(k).gear,
            `previewMotion('${k}','template${i}','${sourceMove}')`,
            movementPhoto(k)
          )
        )
        .join('')
    ),
    'sf-lift-preview',
    sourceMove ? `previewMotion('${sourceMove}')` : 'shut()',
    callTo('开始训练', `startGym(${i})`, 'play_arrow')
  );
}
