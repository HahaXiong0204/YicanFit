'use strict';
// All writes use catalog IDs and the current plan. Free-form model replies never execute a command.
const coachingWords =
  /运动|训练|锻炼|健身|有氧|跳绳|跑步|慢跑|户外跑|跑走|快走|散步|走路|健走|骑车|骑行|单车|踏步|室内|户外|居家练|在家练|休息|不练|不跳|无跳|拉伸|放松|工位|坐姿|坐着练|瑜伽|哑铃|力量|核心|腹部|练腿|练臀|臀腿|肩背|上肢|下肢|练什么|怎么练|练啥|没时间|练一会|练个|带我练|换个课|只有.{1,6}分|只剩.{1,6}分|加班|太累|徒手|无器械|跑不了|想练|练个|跳跃|改短|缩短|练背|练胸|肩颈|有点累|不想练|热身|冥想|正念|间歇|游泳|羽毛球|篮球|普拉提|HIIT/i;
const foodWords =
  /早饭|早[餐上]|午[餐饭]|晚[餐饭]|夜宵|宵夜|加餐|食堂|外卖|带饭|便当|点餐|点单|堂食|餐单|菜谱|食谱|换餐|吃什么|吃点|吃啥|吃哪|今天吃|怎么吃|吃多少|吃素|换道菜|餐食|做饭|做菜|吃的|哪道菜|高蛋白|饮食/;
const askFirst =
  /[?？]|能不能|可以吗|能否|要不要|建议|推荐|适合|合适|如果|假如|比如|是否|怎么样|如何|怎么|为什么|想了解|考虑|给个|试试|有没有|看看|要是|可不可以|想知道|会不会|能不能|吗[。！!]*$/;
const replacePlan =
  /改为|换成|改成|改到|改下|改短|调成|调一下|调整|替换|改为|换下|帮我换|换个|换一|换道|给我换|来个|安排|设为|缩到|缩短|延长|减到|加到|改.{0,6}练|换.{0,6}练/;
function buddyDate(q) {
  if (/前天/.test(q)) return shift(today(), -2);
  if (/昨天|昨[晚早日]/.test(q)) return shift(today(), -1);
  if (/大后天/.test(q)) return shift(today(), 3);
  if (/后天/.test(q)) return shift(today(), 2);
  if (/明天|明[早晚日]/.test(q)) return shift(today(), 1);
  return today();
}
function buddySlot(q) {
  if (/加餐|下午茶|夜宵|宵夜|零食/.test(q)) return 3;
  if (/早[餐饭上]|[今明昨]早|早点/.test(q)) return 0;
  if (/中午|午[餐饭]/.test(q)) return 1;
  if (/晚[餐饭上]|[今明昨]晚/.test(q)) return 2;
  return undefined;
}
function pickedDuration(q) {
  if (/半小时|半个小时/.test(q)) return 30;
  if (/一刻钟/.test(q)) return 15;
  const result = q.match(/(\d+|[一二两三四五六七八九十]+)\s*(?:分钟|分(?!量)|min)/i);
  if (!result) return null;
  const [a, b] = result[1].split('十');
  const digit = (x) => (x === '两' ? 2 : '零一二三四五六七八九'.indexOf(x));
  if (/^\d+$/.test(result[1])) return +result[1];
  if (b === undefined) return digit(a);
  return (a ? digit(a) : 1) * 10 + (b ? digit(b) : 0);
}
function outdoorWorkout(x) {
  return !!x.legs || (x.kind === 'track' && ['run', 'walk', 'cycle', 'trail', 'hike'].includes(x.id));
}
function buddyLock(kind, d, s) {
  if (recordingOnly(state.guide))
    return '你在记录模式，可以记餐和记录运动。调整训练或饮食请按专业人员的建议进行。';
  if (!state.guide) return '先定一个目标，我才能按你的计划调整。';
  if (d < today()) return '过去的计划会保留，可以到当天日记补记。';
  if (!canMenu(d)) return '这一天不在当前周期内，先到计划页看看吧。';
  if (kind === 'motion') {
    const planned = trainingOn(d);
    if (!planned) return '这一天暂时没有可调整的训练。';
    if (d === today() && currentLive()) return '你有一场训练还没结束，先完成或结束它，原计划已保留。';
    if (wasCompleted(planned, movesOn(d))) return '这场训练已经完成了，我保留了这条记录。';
  } else {
    if (!slots[s]) return '请选早餐、午餐、晚餐或加餐。';
    if (meals(d).some((x) => x.slot === s)) return slots[s] + '已经记过，可以点开记录改菜品或分量。';
    if (guideMeal(state.guide, d, s).flex)
      return '这是你留出的弹性餐。可以在餐单里看原来的搭配，也可以按实际吃的记。';
  }
  return '';
}
function lockedReply(kind, d, s, reason) {
  return {
    text: reason,
    card: {
      kind: 'link',
      link: !state.guide
        ? 'setup'
        : kind === 'meal' && meals(d).some((x) => x.slot === s)
          ? 'logged'
          : kind === 'meal' && canMenu(d)
            ? 'menu'
            : kind === 'motion' && d === today() && currentLive()
              ? 'live'
              : 'plan',
      d,
      s,
    },
  };
}
function currentEdit(card) {
  return card.kind === 'motion' ? state.motionEdits?.[card.d] : givenPick(state.guide, card.d, card.s);
}
function buddyPlanKey(card) {
  const { d, s, kind } = card;
  const p = state.guide;
  if (!canMenu(d)) return '';
  const x = kind === 'motion' ? trainingOn(d) : null;
  const values = x
    ? [x.kind, x.id, x.minutes, x.legs, x.number]
    : kind === 'meal'
      ? [guideMeal(p, d, s).recipe.name, mealMode(p, d, s), p.diet, p.avoid, p.kcal]
      : [];
  return JSON.stringify([
    p.start,
    p.goal,
    p.cycle?.start,
    p.cycle?.weeks,
    ...values,
    currentEdit(card)?.buddyId,
  ]);
}
function writeBuddyEdit(card, value) {
  const p = state.guide;
  const obj = card.kind === 'motion' ? (state.motionEdits ??= {}) : (p.picks ??= {});
  const key = card.kind === 'motion' ? card.d : card.d + '-' + card.s;
  if (value) obj[key] = value;
  else delete obj[key];
}
function validBuddyChoice(card) {
  const { kind, choice, s } = card;
  if (kind === 'meal')
    return (
      !!diningModes[choice.mode] && guideCandidates(state.guide, s, true).some((r) => r.name === choice.name)
    );
  if (outdoorWorkout(choice) && weatherFor(card.d)?.indoor) return false;
  if (choice.kind === 'rest') return choice.id === 'rest' && choice.minutes === 0;
  if (!(choice.minutes >= 5 && choice.minutes <= 60)) return false;
  if (choice.kind === 'lesson') return !!getClass(choice.id);
  if (choice.kind === 'gym')
    return /^lift:\d+$/.test(choice.id) && !!liftPlans[Number(choice.id.split(':')[1])];
  return choice.kind === 'track' && !!modeTypes[choice.id];
}
function applyBuddyCard(card) {
  if (card.kind === 'swap') return applySwapCard(card);
  const why = buddyLock(card.kind, card.d, card.s);
  if (why) return why;
  if (card.status !== 'preview' || card.stamp !== buddyPlanKey(card) || !validBuddyChoice(card))
    return '计划已经更新了，重新选一个吧。';
  const before = currentEdit(card);
  if (before) card.before = { ...before };
  card.token = uid();
  writeBuddyEdit(card, { ...card.choice, buddyId: card.token });
  card.status = 'applied';
  return '';
}
function canUndoPlan(card) {
  if (card.kind === 'swap') return canUndoSwap(card);
  return (
    card.status === 'applied' &&
    canMenu(card.d) &&
    currentEdit(card)?.buddyId === card.token &&
    !buddyLock(card.kind, card.d, card.s)
  );
}
function undoBuddyCard(card) {
  if (card.kind === 'swap') return undoSwapCard(card);
  if (!canUndoPlan(card)) return '这项安排已变化或已完成，不能再撤销。';
  if (
    card.kind === 'meal' &&
    card.before &&
    !guideCandidates(state.guide, card.s, true).some((r) => r.name === card.before.name)
  )
    return '之前的搭配不符合现在的用餐偏好。';
  writeBuddyEdit(card, card.before);
  card.status = 'undone';
  return '';
}
function planReply(card, direct) {
  card.status = 'preview';
  card.stamp = buddyPlanKey(card);
  if (direct) {
    const why = applyBuddyCard(card);
    if (why) return { text: why };
  }
  return { text: card.status === 'applied' ? card.applied : card.intro, card };
}
function workoutIntent(q) {
  const target = q.split(/(?:换成|调成|改成|改为|改做|替换为|换做)/).at(-1);
  if (target !== q) {
    const intent = workoutIntent(target);
    if (intent) return intent;
  }
  if (
    /休息|不(?:想|想再)?练了?|不(?:想|想再)?运动|不训练|不锻炼|太累了想歇|休一天|暂停训练|取消.*(?:训练|运动)/.test(
      q
    ) &&
    !/不休息|不要休息|不想休息/.test(q)
  )
    return 'rest';
  if (/热身/.test(q)) return 'warm';
  if (/冥想|正念/.test(q)) return 'meditate';
  if (/跳绳/.test(q) && !/不跳|不想跳|不要跳|没有.*绳|不.*跳绳/.test(q)) return 'rope';
  if (/HIIT|间歇/.test(q) && !/跑走|骑车|单车|跑步/.test(q)) return 'interval';
  if (/坐姿|坐着|工位|办公室|工间|午休/.test(q)) return 'desk';
  if (/伸展|拉伸|舒展|放松|太累|舒缓|有点累|肩颈/.test(q)) return 'relax';
  if (/瑜伽/.test(q)) return 'yoga';
  if (/核心|腹部|练腹/.test(q)) return 'core';
  if (/室内单车|动感单车/.test(q)) return 'spin';
  if (/跑步机/.test(q)) return 'tread';
  if (/不跑|别跑|不要跑|不出门|不想跑|不骑车|不去健身房|去不了健身房|不能出门|没法出门/.test(q))
    return 'indoor';
  if (/骑行|骑车|自行车|单车/.test(q)) return /室内/.test(q) ? 'spin' : 'cycle';
  if (/跑步|慢跑|跑走|户外跑/.test(q) && !/居家|室内|在家/.test(q)) return 'run';
  if (/快走|走路|散步|健走|户外/.test(q) && !/居家|室内|在家/.test(q)) return 'walk';
  if (/哑铃/.test(q) && !/没.*哑铃|不.*哑铃/.test(q)) return 'dumbbell';
  if (/健身房|器械训练/.test(q) && !/居家|室内练|在家|无器械|不用器械/.test(q)) return 'gym';
  if (/臀|腿|下肢/.test(q)) return 'legs';
  if (/上肢|肩|胸|手臂|练背/.test(q)) return 'upper';
  if (/力量|增肌/.test(q)) return 'strength';
  if (/有氧|不跳|无跳|无器械|室内|居家|在家|加班|安静|没时间/.test(q)) return 'indoor';
  return '';
}
function lessonCandidates(type, minutes, query) {
  const options = {
    warm: /跑前|跑步/.test(query)
      ? ['runprep', 'warm']
      : /骑行|骑车/.test(query)
        ? ['rideprep', 'warm']
        : ['warm', 'runprep', 'rideprep'],
    meditate: /睡前|正念/.test(query) ? ['zen', 'calm'] : ['calm', 'zen'],
    rope: ['rope', 'steprope'],
    interval: ['rhythm'],
    desk: ['sitfive', 'desklegs', 'break', 'seat'],
    relax: ['unwind', 'ease', 'recover', 'rotateflow'],
    yoga: ['flow', 'release', 'balance'],
    core: ['coreup', 'corefloor', 'core'],
    dumbbell: ['dbbasics', 'dbarm', 'dbback', 'dbbody'],
    legs: ['legquiet', 'lower', 'hipfloor', 'hips'],
    upper: ['wallfit', 'desk', 'upright'],
    strength: ['upright', 'desk', 'home', 'full'],
    indoor:
      minutes < 10
        ? ['desksteps', 'softwalk', 'begin']
        : ['softwalk', 'easycardio', 'light', 'walk', 'begin', 'desksteps'],
  };
  return (options[type] || options.indoor).map(getClass).filter((c) => {
    if (!c || (type !== 'rope' && !quietClass(c))) return false;
    if (c.level > 1 && state.guide.experience !== 'regular') return false;
    if (/坐姿|坐着/.test(query) && !c.ids.every((x) => x.startsWith('sit'))) return false;
    if (/站姿|站着|不下地|不要垫|不躺/.test(query) && !standingClass(c)) return false;
    if (/徒手|无器械|不需要器械|没器械/.test(query) && classGear(c).length) return false;
    return true;
  });
}
function coachMotion(q, d, prior, more = false) {
  const why = buddyLock('motion', d);
  if (why) return lockedReply('motion', d, null, why);
  const cur = trainingOn(d);
  if (/游泳|羽毛球|篮球|普拉提|排球|乒乓球|网球|足球|攀岩|滑板|滑雪/.test(q))
    return {
      text: '运动库暂时没有这项跟练，计划保持原样。可以从运动页使用自由计时。',
      card: { kind: 'link', link: 'sport', d },
    };
  const duration = pickedDuration(q);
  if ((duration !== null && (duration < 5 || duration > 60)) || /\d+\s*(?:个)?小时/.test(q))
    return { text: '告诉我 5 到 60 分钟内的时长吧。原来的训练会保留。' };
  const query = prior?.query && more ? prior.query : q;
  const explicit = workoutIntent(query);
  const type =
    explicit ||
    prior?.intent ||
    (cur.kind === 'lesson' && strengthTypes.includes(getClass(cur.id)?.group) ? 'strength' : 'indoor');
  const shortLesson = { warm: 6, meditate: 5, rope: 12, interval: 14 }[type];
  const baseMinutes =
    (type === prior?.intent ? prior?.choice?.minutes : 0) ||
    shortLesson ||
    prior?.choice?.minutes ||
    cur.minutes ||
    15;
  const minutes =
    duration ??
    (/缩短|改短|短一点|少点/.test(q)
      ? Math.max(5, baseMinutes - 5)
      : /没时间|加班|工位|午休|太累/.test(q)
        ? Math.min(10, baseMinutes)
        : baseMinutes);
  const durationOnly =
    !more && !explicit && (duration != null || /缩短|改短|短一点/.test(q)) && !/换个|换一|别的|换项/.test(q);
  const original = durationOnly ? prior?.choice || cur : null;
  if (type !== 'rest' && !minutes) return { text: '想练几分钟？试试说「改成 10 分钟室内有氧」。' };

  const seen = more ? [...(prior?.seen || []), prior?.choice.id].filter(Boolean) : [];
  let choice, title, sub, photo;
  const outside = ['walk', 'cycle', 'run'].includes(type);
  const weather = weatherFor(d);
  if ((outside || (original && outdoorWorkout(original))) && weather?.indoor)
    return { text: '当地天气不适合这次户外运动。我保留了原计划，可以说「改成室内练」。' };
  if (original && original.kind !== 'rest') {
    if (original.legs || original.id === 'tabata' || (original.kind === 'gym' && minutes < 10))
      return { text: '这项训练不适合直接改到这个时长，可以说“换成 10 分钟室内有氧”。' };
    choice = { kind: original.kind, id: original.id, minutes };
    title = prior?.title || cur.title;
    photo = prior?.photo ?? cur.photo;
    sub = minutes + ' 分钟' + (original.kind === 'lesson' ? ' · ' + gearLabel(getClass(original.id)) : '');
  } else if (type === 'rest') {
    if (cur.kind === 'rest') return { text: shortLabel(d) + '本来就是休息日，计划已保留。' };
    choice = { kind: 'rest', id: 'rest', minutes: 0 };
    title = '休息与恢复';
    sub = '当天不安排训练';
    photo = 3;
  } else if (outside || type === 'spin' || type === 'tread') {
    if (more) return { text: '要换个项目吗？可以说「换成室内走」或「改成拉伸」。' };
    choice = { kind: 'track', id: type, minutes };
    title = type === 'run' && state.guide.experience !== 'regular' ? '跑走交替' : modeTypes[type];
    sub = minutes + ' 分钟 · ' + (outside ? '户外' : '室内');
    photo = ['cycle', 'spin'].includes(type) ? 5 : 2;
  } else if (type === 'gym') {
    if (minutes < 10) return { text: '这点时间可以先做工间活动。要安排器械训练，请留出至少 10 分钟。' };
    const pool = /腿|臀|下肢/.test(query) ? [6, 2] : /上肢|背|手臂/.test(query) ? [5, 7] : [0, 4, 5, 6];
    const keys = pool.map((i) => 'lift:' + i).filter((id) => !seen.includes(id));
    if (!keys.length) return { text: '这几套器械组合都看过了，可以到运动库挑一套。' };
    const id = keys.find((id) => id !== cur.id) || keys[0];
    choice = { kind: 'gym', id, minutes };
    const lift = plannedLift(id, minutes, d);
    title = lift.title;
    sub = gymMeta(lift);
    photo = 1;
  } else {
    const pool = lessonCandidates(type, minutes, query).filter((c) => !seen.includes(c.id));
    const c = pool.find((x) => x.id !== cur.id) || pool[0];
    if (!c && ['rope', 'interval'].includes(type))
      return { text: '没有更多适合当前条件的间歇或跳绳课。原计划保留，可以试试不跳跃的室内练习。' };
    if (!c) return { text: '暂时没找到更多符合这些条件的课程。计划没变，可以换个部位或时长。' };
    choice = { kind: 'lesson', id: c.id, minutes };
    title = c.title;
    sub = minutes + ' 分钟 · ' + gearLabel(c);
    photo = c.photo;
  }
  if (cur.id === choice.id && cur.kind === choice.kind && cur.minutes === choice.minutes)
    return {
      text: shortLabel(d) + '已安排这项训练，可以直接打开。',
      card: { kind: 'link', d, link: 'motion' },
    };
  const direct =
    !more &&
    !askFirst.test(q) &&
    (replacePlan.test(q) ||
      /不想练|不想运动|不练|不运动|不训练|休息|加班|只有|只剩|没时间|换|调成|我想练|今天练|明天练|我要练|改点|改个/.test(
        q
      ));
  const changed = shortLabel(d) + '的训练已改为' + (type === 'rest' ? '休息。' : title + '。');
  const offer = cur.kind === 'rest' ? '这天原本休息，想换成这节吗？' : '这项怎么样？原计划先保留。';
  return planReply(
    {
      kind: 'motion',
      choice,
      d,
      title,
      sub,
      photo,
      query: query.slice(0, 140),
      intent: type,
      seen,
      original: cur.title,
      applied: changed,
      intro: offer,
    },
    direct &&
      type !== 'rope' &&
      type !== 'interval' &&
      (cur.kind !== 'rest' || type === 'rest' || /改成|换成|恢复训练/.test(q)) &&
      !(outside && (!weather || (state.guide.experience !== 'regular' && type === 'run')))
  );
}
