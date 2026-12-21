'use strict';
const fitArt = `<svg viewBox="0 0 200 175" aria-hidden="true"><circle cx="114" cy="91" r="73" fill="#ecffdc"/><circle cx="148" cy="45" r="19" fill="#ffd886"/>
<path fill="#91d3a7" d="M131 113Q137 61 188 57Q186 100 144 115Q182 86 211 104L200 130L133 132Z"/>
<ellipse cx="113" cy="147" rx="85" ry="13" fill="#96ceb0"/>
<path d="M161 118L91 161L9 132L76 100Z" fill="#58a68a"/><path d="M9 132L91 161L161 118" stroke="#2b7960" stroke-width="3" fill="none"/>
<path d="M101 102Q107 78 126 85L169 99L160 143L111 127Q94 123 101 102" fill="#327b69"/><ellipse cx="164" cy="121" rx="17" ry="23" transform="rotate(18 164 121)" fill="#164f46"/><path d="M166 121c3-6-5-7-7 1s6 11 10 3c10-18-9-26-16-8-8 20 14 34 23 9" stroke="#82c6a5" stroke-width="4" fill="none" stroke-linecap="round"/>
<path d="M115 82L127 86Q109 110 120 130L109 126Q97 108 115 82" fill="#ffb467"/>
<g transform="rotate(-9 82 80)"><rect x="69" y="46" width="24" height="20" rx="6" fill="#264f46"/><path d="M69 59L93 59Q103 65 103 75V116Q103 127 81 127Q59 127 59 116V75Q59 65 69 59" fill="#eda358"/><path d="M69 59H87Q96 66 96 75V115Q92 124 81 124Q59 124 59 116V75Q59 65 69 59" fill="#ffcd7c"/><path d="M67 76V103" stroke="#fff4b9" stroke-width="6" stroke-linecap="round"/><path d="M92 50Q117 41 106 66" fill="none" stroke="#264f46" stroke-width="5" stroke-linecap="round"/></g>
<path d="M41 63V79M33 71H49M106 24V34M101 29H111" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>`;
function indoorCourse(minutes, style = 'side') {
  return {
    focus: 'cardio',
    key: 'inside',
    type: '其他',
    minutes,
    title: minutes === 10 ? '居家快练' : style === 'march' ? '室内节奏走' : '室内轻有氧',
    style,
    steps: courseParts({ key: 'inside', style, minutes }).map(([n, d, h]) => `${n} · ${d} 分钟。${h}`),
  };
}
function workLocation(w) {
  if (w.focus === 'rest') return '休息';
  if (w.key === 'inside' || w.title.includes('室内')) return '居家 · 无器械 · 不跳跃';
  if (/健身房|跑步机/.test(w.title)) return '健身房';
  if (w.focus === 'strength') return '居家力量';
  return w.where || '户外';
}
function courseParts(w) {
  if (!w?.minutes) return [];
  const t = w.minutes,
    first = Math.max(2, Math.round(t * 0.2)),
    last = Math.max(2, Math.round(t * 0.15)),
    body = t - first - last;
  if (w.key === 'inside' || w.title.includes('室内')) {
    const main = Math.floor(body / 2);
    const middle = [
      ['侧向迈步', main, '向左迈一步并拢，换右边。'],
      ['原地摆臂走', body - main, '按自己的节奏走，双臂自然摆动。'],
    ];
    if (w.style === 'march') middle.reverse();
    return [
      ['热身踏步', first, '在平整的地面上轻松踏步。'],
      ...middle,
      ['放慢脚步', last, '放松双肩，逐渐减慢步频。'],
    ];
  }
  const plan = w.steps || [],
    strength = w.focus === 'strength' || w.key === 'strength';
  return [
    ['热身', first, strength ? '轻松热身，确认场地和器械稳固。' : w.focus ? '从轻松的节奏开始。' : plan[0]],
    [w.title, body, strength ? plan.slice(1, -1).join(' ') + ' 每组间按需休息，计时包含休息。' : plan[1]],
    ['收尾放松', last, '慢慢降低节奏，放松身体。'],
  ];
}
function courseList(w) {
  return `<div class="paper">${courseParts(w)
    .map(
      ([n, t, h], i) => `<div class="dailyRow"><em>0${i + 1}</em>${brief(n, h)}<small>${t} 分钟</small></div>`
    )
    .join('')}</div>`;
}
function sports() {
  const p = state.guide,
    record = recordingOnly(p),
    w = p && !record ? guideWorkout(p, today()) : null;
  const list = sportOptions.filter((x) => sportFilter === 'all' || sportFilter === x.kind);
  const logged = state.exercise.filter((x) => x.day === today());
  const title = `<div class="dayTop"><h1>运动</h1>${button(ic('add') + ' 记活动', `day=today();logSheet('exercise')`, 'link')}</div>`;
  if (record) return title + recordingPlanCard();
  const cur = sportSession?.workout || w;
  const header = cur
    ? `<div class="fitHero">${fitArt}<div><small>${sportSession ? '跟练中' : logged.some((x) => x.fromGuide) ? '已记录训练' : '今日安排'}</small><h2>${esc(cur.title)}</h2><small>${esc(workLocation(cur))}</small><b>${cur.minutes ? cur.minutes + ' 分钟' : '休息日'}</b></div></div>`
    : '';
  const actions = sportSession
    ? button('回到当前跟练', 'showSportSession()', 'primary wide')
    : w?.minutes
      ? `<div class="dailyActions">${button(ic('tune') + '调整今天', 'adjustSession()', 'secondary')}${button('开始跟练', 'beginToday()', 'primary')}</div>`
      : '';
  const weather = weatherFor(today());
  const loc = weather ? weather.summary + (weather.indoor ? ' · 室内备选' : '') : '按所在地天气安排';
  return (
    title +
    header +
    actions +
    (cur?.minutes ? dailyHead('动作顺序') + courseList(cur) : '') +
    dailyHead('运动库', '训练天气', `weatherPlaceSheet(false)`) +
    `<div class="sport-filters">${[
      ['all', '全部'],
      ['cardio', '有氧'],
      ['strength', '力量'],
      ['recovery', '舒展'],
    ]
      .map(
        ([k, n]) => `<button aria-pressed="${k === sportFilter}" onclick="filterSports('${k}')">${n}</button>`
      )
      .join('')}</div>
 <div class="sport-grid">${list.map((x) => button(`${dotIcon(x.icon)}<b>${x.title}</b><small>${x.where} · ${x.minutes} 分钟</small>`, `viewSport('${x.key}')`, 'sport-card ' + x.kind)).join('')}</div>` +
    `<div class="paper pinned">${dailyRow('cloud', loc, '查看或更新训练天气', `weatherPlaceSheet(false)`, 'blue')}</div>`
  );
}
function adjustSession(minutes = 10) {
  const p = state.guide;
  if (sportSession) {
    showSportSession();
    return;
  }
  if (!p || recordingOnly(p) || !guideWorkout(p, today()).minutes) return;
  const choices = [10, 15, 20, 25, 30, 40].filter((x) => x <= Math.max(15, p.duration || 25));
  const proposed = indoorCourse(minutes);
  sheet(
    '只调整今天',
    `<p class="note">换成室内跟练 · 不跳跃 · 无器械</p><div class="pills">${choices.map((m) => button(m + ' 分钟', `adjustSession(${m})`, m === minutes ? 'primary' : 'chip')).join('')}</div>${courseList(proposed)}` +
      button('采用 ' + minutes + ' 分钟方案', `adoptSession(${minutes})`, 'primary wide') +
      (p.sessionOverride?.date === today() ? button('恢复原计划', 'adoptSession(0)', 'link wide') : ''),
    'courseEdit'
  );
}
function adoptSession(minutes) {
  const p = state.guide,
    previous = p.sessionOverride;
  p.sessionOverride = minutes ? { date: today(), minutes } : null;
  if (!save()) return;
  shut();
  render();
  offerUndo('已调整今天的训练', () => {
    if (state.guide === p && !sportSession) {
      p.sessionOverride = previous;
      if (save()) render();
    }
  });
}
function beginToday() {
  const p = state.guide;
  if (!p || recordingOnly(p)) return;
  const w = guideWorkout(p, today());
  if (w.minutes) beginSport('guide', w);
}
function beginSport(key, plan) {
  const workout = plan || sportOptions.find((x) => x.key === key);
  if (!workout || recordingOnly(state.guide)) return;
  if (!sportSession) sportSession = { id: uid(), date: today(), key, workout, elapsed: 0, start: Date.now() };
  showSportSession();
}
function sportSeconds() {
  const s = sportSession;
  return Math.min(
    s.workout.minutes * 60,
    Math.max(0, Math.floor((s.elapsed + (s.start ? Date.now() - s.start : 0)) / 1000))
  );
}
function timeText(s) {
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
function showSportSession() {
  const s = sportSession;
  if (!s) return;
  const finished = sportSeconds() >= s.workout.minutes * 60;
  fullSheet(
    s.workout.title,
    `<div class="liveCourse"><small id="stage"></small><h1 id="currentMove"></h1><div class="timeDial"><b id="sportClock"></b></div><p id="moveTip"></p><small id="upNext"></small></div>` +
      button('取消这次计时', 'cancelSportConfirm()', 'link wide'),
    'sportSession',
    {
      footer: `<div class="dailyActions">${!finished ? button(s.start ? '暂停' : '继续', 'toggleSportTimer()', 'secondary') : ''}${button(finished ? '完成并记录' : '结束并记录', 'finishSport()', 'primary')}</div>`,
    }
  );
  clearInterval(sportTicker);
  sportTicker = setInterval(updateSportClock, 400);
  updateSportClock();
}
function updateSportClock() {
  const s = sportSession;
  if (!s || drawer !== 'sportSession' || !$('sportClock')) {
    clearInterval(sportTicker);
    return;
  }
  const parts = courseParts(s.workout),
    seconds = sportSeconds();
  let left = seconds,
    i = 0;
  while (i < parts.length && left >= parts[i][1] * 60) {
    left -= parts[i][1] * 60;
    i++;
  }
  const step = parts[i];
  if (!step && s.start) {
    s.elapsed = s.workout.minutes * 60000;
    s.start = 0;
    showSportSession();
    return;
  }
  $('stage').textContent = step ? (s.start ? '进行中' : '已暂停') + `　${i + 1} / ${parts.length}` : '已完成';
  $('currentMove').textContent = step?.[0] || '本次训练结束';
  $('sportClock').textContent = timeText(step ? step[1] * 60 - left : seconds);
  $('sportClock').parentElement.style.setProperty(
    '--done',
    step ? (100 * left) / (step[1] * 60) + '%' : '100%'
  );
  $('moveTip').textContent = step?.[2] || '确认后将本次训练记入日记。';
  $('upNext').textContent = `已练 ${timeText(seconds)}${parts[i + 1] ? '　接下来 · ' + parts[i + 1][0] : ''}`;
}
function toggleSportTimer() {
  const s = sportSession;
  if (s.start) {
    s.elapsed += Math.max(0, Date.now() - s.start);
    s.start = 0;
  } else s.start = Date.now();
  showSportSession();
}
function cancelSport() {
  sportSession = null;
  clearInterval(sportTicker);
  shut();
  render();
}
function finishSport() {
  const s = sportSession;
  if (!s || drawer !== 'sportSession') return;
  const t = sportSeconds(),
    w = s.workout;
  if (t < 6) {
    toast('计时不足 6 秒，可取消这次计时');
    return;
  }
  state.exercise.push({
    id: s.id,
    day: s.date,
    time: clock(),
    name: w.type,
    title: w.title,
    minutes: round(t / 60, 1),
    seconds: t,
    fromGuide: s.key === 'guide',
  });
  if (!save()) return;
  cancelSport();
  toast('已记录 ' + timeText(t));
}
