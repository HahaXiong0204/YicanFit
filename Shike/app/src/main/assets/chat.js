'use strict';
let buddyOrigin = 'today',
  buddyInput = '',
  buddyReminder = null;
const buddyAvatar = '<img class="buddy-avatar" src="plan-companion.webp" alt="">';
function buddyToday() {
  const d = today();
  const drafts = mealDrafts(),
    pending = drafts[0];
  const m = trainingOn(d);
  const receipt = state.messages.at(-1)?.card;
  const recent = receipt?.kind === 'receipt' && receipt.d === d && receipt.auto && receiptIntact(receipt);
  const title =
    drafts.length > 1
      ? drafts.length + ' 份餐食待核对'
      : pending
        ? mealDraftTitle(pending) + '待核对'
        : recent
          ? slots[receipt.s] + '已自动记录'
          : '找' + state.buddy + '聊聊';
  const caption = pending
    ? '已存草稿，继续确认菜品和分量'
    : recent
      ? '约 ' + receipt.kcal + ' 千卡 · 可调整或撤销'
      : m && m.minutes && !wasCompleted(m, movesOn(d))
        ? '时间不够？告诉我想练多久'
        : '换一餐、调训练，直接和我说';
  const primary = `<button class="buddy-home" type="button" onclick="${pending ? 'openMealInbox()' : `visit('chat')`}">${buddyAvatar}<span><b>${esc(title)}</b><small>${esc(caption)}</small></span>${ic('chevron_right')}</button>`;
  return pending
    ? `<div class="buddy-inbox">${primary}${glyph('chat_bubble_outline', "visit('chat')", '找搭子聊聊', 'buddy-talk')}</div>`
    : primary;
}
function buddyHello() {
  const d = today(),
    x = trainingOn(d),
    next = nextSlot(d);
  const ready = next != null && canMenu(d);
  const meal = ready ? guideMeal(state.guide, d, next) : null;
  const hint =
    mealBatch && (mealBatch.rows.length || mealBatch.path)
      ? shortLabel(mealBatch.day) + slots[mealBatch.slot] + '还有一份草稿，随时可以接着记。'
      : x && currentLive()
        ? '上次的训练还没结束，可以接着练。'
        : x && wasCompleted(x, movesOn(d))
          ? '今天的训练完成啦，下一餐拍给我就行。'
          : meal && !meal.flex
            ? `${slots[next]}安排了${meal.recipe.name}，想换也可以。`
            : '给我一张餐照，或者说说今天想怎么练。';
  const actions = [
    ['photo_camera', '拍照记餐', '我来整理菜名和分量', 'buddyCamera()'],
    ...(hasGuide()
      ? [
          ['fitness_center', '调一下训练', '比如「今天只有 15 分钟」', `sendPreset('推荐 15 分钟室内训练')`],
          [
            'restaurant',
            '帮我选餐',
            '按你的口味和用餐方式推荐',
            `sendPreset('帮我推荐${next != null ? slots[next] : '明天午餐'}')`,
          ],
        ]
      : [['restaurant', '回顾饮食', '按餐次看看今天的记录', `sendPreset('我今天吃了什么')`]]),
  ];
  return `<section class="buddy-welcome">${buddyAvatar}<h2>你好，我是${esc(state.buddy)}</h2><p>${esc(hint)}</p><div>${actions.map(([icon, title, sub, fn]) => sfRow(title, sub, fn, markIcon(icon, icon === 'restaurant' ? 'amber' : icon === 'fitness_center' ? 'blue' : ''))).join('')}</div></section>`;
}
const buddyLinks = {
  sport: '打开运动',
  plan: '看当天计划',
  diary: '查看饮食',
  motion: '查看训练',
  menu: '打开餐单',
  logged: '查看记录',
  live: '继续训练',
  prefs: '用餐偏好',
  flex: '调整弹性餐',
  draft: '继续核对',
  setup: '制定计划',
  camera: '拍照记餐',
  activity: '补记运动',
};
function buddyDisplayCard(c, index, active) {
  const tap = (label, op, cls = '') => button(label, `buddyCardTap(${index},'${op}')`, 'buddy-btn ' + cls);
  if (!c) return '';
  if (c.status === 'accepted' || c.link === 'draft') return '';
  if (c.kind === 'link')
    return active && buddyLinks[c.link]
      ? `<div class="buddy-btns">${tap(buddyLinks[c.link] + ic('chevron_right'), 'link')}</div>`
      : '';
  if (c.kind === 'swap') return swapTile(c, tap, active);
  if (c.kind === 'draft') return buddyDraftTile(c, tap);
  if (c.kind === 'receipt') return receiptTile(c, tap);
  if (!['meal', 'motion'].includes(c.kind)) return '';
  const meal = c.kind === 'meal';
  const art = meal ? plate(recipeByName(c.title) || c.title) : pict(c.photo);
  const done = c.status === 'applied';
  const valid = active && canMenu(c.d) && !buddyLock(c.kind, c.d, c.s);
  const controls =
    valid && c.status === 'preview' && c.stamp === buddyPlanKey(c)
      ? tap('再换一个', 'more') + tap(meal ? '用这份搭配' : '用这项训练', 'use', 'bright')
      : done && canMenu(c.d) && currentEdit(c)?.buddyId === c.token
        ? (canUndoPlan(c) ? tap('撤销', 'undo') : '') +
          tap(meal ? '看分量和做法' : c.choice.kind === 'rest' ? '查看安排' : '查看训练', 'view', 'bright')
        : '';
  const showMeal =
    meal && controls && c.choice.mode !== 'canteen' && c.status === 'preview' && recipeByName(c.title);
  const portions = showMeal
    ? recipeMeal(showMeal, c.d, c.s)
        .items.map((x) => `<li><span>${esc(x.name)}</span><b>${round(x.g, 1)} 克</b></li>`)
        .join('')
    : '';
  const note =
    meal && controls
      ? `<p>${esc(c.note)}</p>${portions ? `<details class="buddy-ingredients"><summary>食材分量</summary><ul>${portions}</ul></details>` : ''}`
      : '';
  return `<section class="buddy-detail">
   <div class="buddy-line">${art}<span><small>${shortDay(c.d)} · ${meal ? slots[c.s] : '运动'}${c.status === 'undone' ? ' · 已撤销' : ''}</small><b>${esc(c.title)}</b><small>${esc(c.sub)}</small></span></div>
   ${note}${controls ? `<div class="buddy-btns">${controls}</div>` : ''}
 </section>`;
}
function buddyHistory() {
  const messages = state.messages;
  let last = '';
  let html = '';
  for (let index = Math.max(0, messages.length - 60); index < messages.length; index++) {
    const m = messages[index];
    if (last !== m.day) {
      last = m.day;
      html += `<div class="buddy-date">${esc(shortLabel(last))}</div>`;
    }
    const me = m.who === 'me';
    html += `<div class="buddy-row ${me ? 'sent' : ''}">${me ? '' : buddyAvatar}<div class="buddy-speech"><div>${esc(m.text)}</div>${me ? '' : buddyDisplayCard(m.card, index, m.day === today())}${m.online ? '<small class="buddy-source">' + ic('auto_awesome') + ' 在线分析</small>' : ''}${m.retry && m.day === today() && index === messages.length - 1 && onlineBuddy() ? button('重试分析', 'retryBuddy(' + index + ')', 'link buddy-retry') : ''}</div></div>`;
  }
  return html;
}
function buddyCue() {
  const drafts = mealDrafts(),
    b = drafts[0];
  const prompt = (icon, label, fn) =>
    `<div class="buddy-cue">${button(ic(icon) + ' ' + label + ic('chevron_right'), fn, 'buddy-jump')}</div>`;
  if (buddyReminder?.d === today() && !meals(today()).some((x) => x.slot === buddyReminder.s)) {
    const current = mealDraftFor(today(), buddyReminder.s);
    if (current)
      return prompt(
        'restaurant',
        mealDraftTitle(current) + ' · 继续核对',
        `reviewMealDraft(mealDraftFor(today(),${buddyReminder.s}))`
      );
    return prompt('photo_camera', '拍照记' + slots[buddyReminder.s], 'buddyCamera()');
  }
  if (!b) return '';
  const last = lastBuddyCard();
  if (drafts.length === 1 && last?.inline && last.draftId === b.draftId) return '';
  const title =
    drafts.length > 1
      ? drafts.length + ' 份餐食待核对'
      : mealDraftTitle(b) + ' · ' + (b.reading ? '识别中' : '继续核对');
  return prompt('restaurant', title, 'openMealInbox()');
}
function buddyPrompts() {
  const s = nextSlot(today()),
    last = lastBuddyCard(),
    i = state.messages.length - 1;
  const receipt = last?.kind === 'receipt' && last.d === today() && receiptIntact(last);
  const actions = [];
  if (receipt) actions.push(['这餐只吃了一半', '这餐只吃了一半'], ['今天吃了什么', '我今天吃了什么？']);
  const pick = '推荐' + (s == null ? '明天早餐' : slots[s]);
  if (hasGuide()) {
    actions.push(
      ['改在家练', '帮我把今天的运动换成室内轻有氧'],
      [pick, pick],
      ['工位 5 分钟', '推荐 5 分钟工位坐姿训练'],
      ['调换训练日', '今天和明天的训练对调']
    );
  }
  if (!receipt) actions.push(['今天吃了什么', '我今天吃了什么？']);
  actions.push(['本周回顾', '看看这周']);
  const showPicker =
    last?.kind === 'meal' &&
    last.status === 'preview' &&
    canMenu(last.d) &&
    !buddyLock('meal', last.d, last.s) &&
    last.stamp === buddyPlanKey(last) &&
    state.messages[i]?.card === last;
  const picker = showPicker ? button('自己挑一份', `buddyCardTap(${i},'browse')`, 'buddy-prompt') : '';
  return picker + actions.map(([label, q]) => button(label, `sendPreset('${q}')`, 'buddy-prompt')).join('');
}
function chat() {
  const empty = !state.messages.length;
  const service = buddyService();
  const source = service
    ? button(
        service.enabled ? '在线分析' : '本机模式',
        'buddyCloudSettings()',
        'buddy-service ' + (service.enabled ? 'on' : '')
      )
    : '';
  const loading = busyAI
    ? '正在分析…' + button('停止', 'cancelBuddyAnalysis()', 'link')
    : localPending
      ? '正在回复…' + button('停止', 'sendLocal()', 'link')
      : '';
  return `<section class="buddy-chat">
   <header class="buddy-head">${glyph('arrow_back', 'leaveBuddy()', '返回上一页')}<div class="buddy-who"><h1>${empty ? '我的搭子' : esc(state.buddy)}</h1>${source}</div>${glyph('more_horiz', 'buddySettings()', '搭子设置')}</header>
   <div id="chatlog" role="log" aria-live="polite" aria-label="与搭子的对话">
     ${empty ? buddyHello() : buddyHistory()}
     ${loading ? `<div class="buddy-busy" role="status">${loading}</div>` : ''}
   </div>
   ${buddyCue()}
   <footer class="buddy-compose">
    ${empty ? '' : '<div class="buddy-prompts">' + buddyPrompts() + '</div>'}
    <div class="buddy-write">${glyph('photo_camera', 'buddyCamera()', '拍照记餐', 'buddy-photo')}
     <textarea id="say" rows="1" inputmode="text" enterkeyhint="send" maxlength="1600" placeholder="想吃什么，想怎么练？" aria-label="发消息给搭子" oninput="buddyTyping()" onkeydown="buddyEnter(event)">${esc(buddyInput)}</textarea>
     ${bridge ? glyph('mic', 'voiceChat()', '语音输入') : ''}${glyph('send', 'sendChat()', '发送消息', 'buddy-send')}</div>
   </footer></section>`;
}
function chatLine(who, text, card) {
  const message = { who, text: String(text), day: today(), time: clock() };
  if (card) message.card = card;
  state.messages.push(message);
  if (state.messages.length > 200) state.messages.splice(0, state.messages.length - 200);
  return message;
}
function chatBottom() {
  requestAnimationFrame(() => {
    if (tab !== 'chat' || !$('chatlog')) return;
    const log = $('chatlog');
    if (state.messages.length) log.scrollTop = log.scrollHeight;
    buddyTyping();
  });
}
function leaveBuddy() {
  buddyReminder = null;
  visit(buddyOrigin === 'chat' ? 'today' : buddyOrigin);
}
function buddyTyping() {
  const t = $('say');
  if (!t) return;
  buddyInput = t.value;
  t.style.height = 'auto';
  t.style.height = Math.max(42, Math.min(112, t.scrollHeight)) + 'px';
  t.parentNode.querySelector('.buddy-send').disabled = !t.value.trim() || busyAI || localPending;
}
function buddyEnter(e) {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
  e.preventDefault();
  sendChat();
}
function voiceChat() {
  if (bridge) bridge.voice();
  else toast('请在安卓版使用语音。');
}
function buddyCamera(camera = true) {
  day = today();
  const s = buddyReminder?.d === day ? buddyReminder.s : null;
  openCamera(camera, s);
}
function sendPreset(q) {
  if ($('say').value.trim()) {
    buddyInput = $('say').value;
  }
  sendChat(q);
}
function sendChat(prompt) {
  const q = (prompt || $('say').value).trim().slice(0, 1600);
  if (!q || busyAI || localPending) return;
  day = today();
  const clean = q.replace(/\s+/g, '');
  const service = onlineBuddy();
  let response = refineBuddyDraft(clean);
  if (!response) {
    const choice = buddyChoice(clean, service);
    if (choice && choice.mode !== 'local') return requestBuddy(q, choice, service, !!prompt);
    response = choice?.local;
  }
  if (!response) {
    const askAboutFood =
      /(?:分析|评价|怎么样|够不够|多少热量|多少千卡|热量多少|摄入多少)/.test(clean) &&
      /吃|喝|饮食|餐|蛋白|食物/.test(clean);
    response = askAboutFood ? localMealQuestion(clean, buddyDate(clean)) : buddyReply(clean);
  }
  if (!response && service)
    return requestBuddy(q, { mode: 'question', d: buddyDate(clean) }, service, !!prompt);
  if (!response && !prompt && bridge?.localStatus?.() === 'ready') {
    sendLocal();
    return;
  }
  chatLine('me', q);
  const fallback = /你好|在吗|嗨|您好/.test(q)
    ? '我在。今天想换个训练，还是先看看下一餐？'
    : '可以说“早餐吃了肉肠粉”，或“今天改成 10 分钟拉伸”。';
  chatLine('buddy', response?.text || fallback, response?.card);
  if (!save()) {
    restoreMealDraftAfterError();
    return;
  }
  if (!prompt) buddyInput = '';
  render();
  response?.after?.();
}
function buddySettings() {
  const ai = buddyService();
  const opts =
    panel(
      sfRow(
        '从相册记餐',
        '选择以前拍过的照片',
        'shut();buddyCamera(false)',
        markIcon('photo_library', 'amber')
      ) +
        sfRow(
          '自动记餐',
          state.autoMeal === false ? '每次拍照后手动核对' : '拍照时，识别把握高的菜按参考分量记入',
          'buddyAutoSettings()',
          markIcon('photo_camera')
        ) +
        sfRow(
          '到点提醒我',
          state.schedules?.buddy ? '跟随三餐时间' : '按三餐时间提醒拍照',
          'setReminders()',
          markIcon('notifications_none', 'blue')
        )
    ) +
    sfTitle('和搭子聊天') +
    panel(
      (bridge && state.messages.length
        ? sfRow('朗读最近回复', '', 'shut();speakLast()', markIcon('volume_up'))
        : '') +
        (bridge
          ? sfRow(
              '搭子在线分析',
              ai
                ? ai.enabled
                  ? '已开启 · ' + (ai.dedicated ? '问答服务' : '沿用计划 AI') + ' · ' + ai.model
                  : '已关闭 · 使用本机处理'
                : '配置问答模型或计划 AI',
              'buddyCloudSettings()',
              markIcon('auto_awesome')
            )
          : '') +
        sfRow(
          '离线聊天',
          bridge?.localStatus() === 'ready' ? '已启用' : '下载或导入模型',
          'modelMenu()',
          markIcon('download', 'violet')
        ) +
        sfRow('更多设置', '计划、餐照和问答服务', 'settings()', markIcon('settings'))
    );
  sfShow('搭子设置', opts, 'sf-buddy');
}
function buddyAutoSettings() {
  sheet(
    '拍照后自动记餐',
    '<p class="note">只处理你点「拍照记餐」拍下的照片。菜品识别把握高时按参考分量记入当天，随时可以调整。其余餐照先存为草稿，同餐已记过也会请你核对。</p>' +
      button(
        state.autoMeal === false ? '开启自动记餐' : '改为每次核对',
        'toggleAutoMeals()',
        'primary wide'
      ) +
      button('保持当前设置', 'buddySettings()', 'secondary wide'),
    'buddyAuto'
  );
}
function toggleAutoMeals() {
  state.autoMeal = state.autoMeal === false;
  if (save()) buddySettings();
}
