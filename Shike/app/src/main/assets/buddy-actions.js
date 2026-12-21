'use strict';
function lastBuddyCard() {
  const previous = [...state.messages].reverse().find((m) => m.who === 'buddy');
  return previous?.day === today() ? previous.card : null;
}
function buddyNext(c, q = '换一个') {
  if (c.kind === 'meal') return mealPickReply(q, c.d, c, true);
  return coachMotion(q, c.d, c, true);
}
function buddyReply(q) {
  const d = buddyDate(q);
  const previous = lastBuddyCard();
  const prior = previous && ['motion', 'meal', 'swap'].includes(previous.kind) ? previous : null;
  if (/^(?:撤[消销]|恢复原|还原)/.test(q) && !askFirst.test(q)) {
    const mealTarget = /餐|食|饭|菜|分量|份量/.test(q),
      exerciseTarget = /课|运动|训练|跑步/.test(q);
    if (
      (mealTarget && previous?.kind !== 'meal' && previous?.kind !== 'receipt') ||
      (exerciseTarget && previous?.kind !== 'motion' && previous?.kind !== 'swap') ||
      (/修改|调整/.test(q) && previous?.kind === 'receipt' && !previous.beforeMeal)
    )
      return { text: '最近这条和要撤销的内容不一致。请在对应的卡片上操作。' };
    if (prior && canUndoPlan(prior)) {
      const why = undoBuddyCard(prior);
      return { text: why || '已经恢复原来的安排。' };
    }
    if (previous?.kind === 'receipt') return { text: undoReceipt(previous) };
    return { text: '这条没有可撤销的更改。可以在对应的记录卡上操作。' };
  }
  if (
    prior &&
    /^(?:那就|好的?|嗯|确认|就|采用|可以|同意|是的?|按这个|用这个|就这个|这样|选它|开始吧)(?:这个|这样|这份|它|安排|吧|呀|啦|了|的|计划|顺延|推迟|调换|互换|对调)?[。！!]*$/.test(
      q
    )
  ) {
    if (prior.status === 'applied') return { text: '已经在计划里了。' };
    const why = applyBuddyCard(prior);
    if (why) return { text: why };
    const accepted = { ...prior };
    // Confirmation moves the actionable card to the latest response.
    prior.status = 'accepted';
    return { text: accepted.applied, card: accepted };
  }
  if (
    prior &&
    prior.kind !== 'swap' &&
    /^(?:那|还是|不喜欢|不想要)?(?:再)?(?:换|来|看)(?:一)?(?:个|份|种|套|下|个别的|别的|别的吧|一个|道)(?:吧|呢|呀|试试|看看|菜)?[。！!]*$/.test(
      q
    )
  )
    return buddyNext(prior);
  if (/^(?:帮我|我要)?(?:拍照|拍张照|拍餐照|拍照记餐|记餐|记一餐)[。!！]?$/.test(q))
    return {
      text: '拍下这餐，我来整理菜品和分量。',
      card: { kind: 'link', link: 'camera', d: today() },
      after: () => buddyCamera(),
    };
  if (/(周|七天).*(回顾|总结|报告|报表)|看看这周|看看本周|回顾这周/.test(q)) return { text: summaryText(7) };
  if (/(?:吃了|喝了)[^?？]{1,80}(?:多少热量|多少千卡|摄入多少|热量多少)/.test(q)) {
    const rows = readBuddyFood(q.split(/[,，?？。]|摄入多少|多少热量|多少千卡|热量多少/)[0]);
    const items = rows.map(batchItem);
    if (items.length && items.every(Boolean))
      return {
        text:
          items.map((x) => x.name + ' ' + x.g + ' 克').join('、') +
          '，合计约 ' +
          round(sum(items, 'k')) +
          ' 千卡。只作估算，还没有记入。',
      };
    return { text: '告诉我食物名称和分量就能估算，比如“吃了 100 克米饭，多少热量？”' };
  }
  if (
    /吃了什么|吃了啥|吃过什么|今天.*多少(千卡|热量)|摄入了?多少|今日总结|今天的记录/.test(q) &&
    d <= today()
  )
    return buddyFoodSummary(d);
  if (/放纵餐|弹性餐|自由餐/.test(q)) return flexibleAdvice(d);
  if (/(?:喝水|喝了水|喝了).*?(ml|毫升|水)/i.test(q) && !/牛奶|豆浆|奶茶|咖啡/.test(q) && !askFirst.test(q)) {
    const ml = Number(q.match(/(\d+)\s*(毫升|ml)/i)?.[1]);
    return {
      text: '确认一下这次的饮水量。',
      after: () => {
        day = d <= today() ? d : today();
        logSheet('water');
        if (ml && ml <= 5000 && $('ml')) $('ml').value = ml;
      },
    };
  }
  if (/体重|腰围|体脂/.test(q) && !askFirst.test(q) && !/减|增|目标/.test(q))
    return {
      text: '核对一下数值，就能看到新的趋势。',
      after: () => {
        day = today();
        logSheet('body');
      },
    };
  if (
    /上周|下周|每周|每[日天]|周[一二三四五六日天]|礼拜|星期|[0-9]+月|[0-9]+[日号]|[一二三四五六七八九十0-9]+天后|接下来|这周|本周|最近几天/.test(
      q
    ) &&
    /训练|跑步|休息|计划|换|改|运动|推荐|餐|想练|安排/.test(q)
  )
    return {
      text: '这里一次调整一天。可以说“明天改成 15 分钟室内练”，也可以在日历上选日期。',
      card: { kind: 'link', link: 'plan', d: today() },
    };
  if (/疼|膝伤|受伤|不舒服|生病|发烧|头晕|拉伤|胸闷|酸痛|扭伤|气短|心慌|受了伤/.test(q))
    return {
      text: '我先保留原计划。身体不适时别勉强跟练，情况请咨询专业人员。需要休息可以说“今天改成休息”。',
    };
  if (
    /(?:别|不想|不要|不用|不必|先不|取消)(?:再|帮我)?(?:换|改|调|记|安排|替换|移|挪|推迟|顺延)|保持原|不记录|先不记录/.test(
      q
    )
  )
    return { text: '好的，保持原样。' };
  const correction = receiptReply(q, previous);
  if (correction) return correction;
  if (
    /(?:吃了|吃完了|刚吃|喝了|记下|记一下|帮我记|记入|我吃的|记录了)/.test(q) &&
    !/没吃|没喝|还没|没记|计划|是不是|多少热量|了吗|已经记|不想记|怎么记|想吃|记录了什么|能吃|多吃了|过量|补偿|加练|运动|跑步|喝水|骑行/.test(
      q
    ) &&
    !askFirst.test(q)
  )
    return buddyLogReply(q, d);
  if (/吃多|补偿|罚|超标|抵消|加练消耗|过量/.test(q))
    return { text: '照常记录这餐，保留原来的活动安排。', card: { kind: 'link', link: 'diary', d: today() } };
  if (swapRequest(q)) return proposeSwap(q);
  if (
    ((/今[天早晚日]/.test(q) && /明[天早晚日]|后天/.test(q)) || (/明[天早晚日]/.test(q) && /后天/.test(q))) &&
    /改|换|调|练|安排|休息/.test(q)
  )
    return {
      text: '先调整哪一天？也可以说“今天和明天的训练对调”。',
      card: { kind: 'link', link: 'plan', d: today() },
    };
  const mealAsk =
    foodWords.test(q) ||
    /不吃|别加|不加|忌口|过敏/.test(q) ||
    !!cuisineIntent(q) ||
    /换.*(?:饭|菜)|[今明]晚吃|[今明]早吃|中午吃|想吃|中午.*做|早餐怎么/.test(q);
  const moveAsk =
    coachingWords.test(q) || /练[一两三四五六七八九十0-9]|练.*分钟|(?:今天|明天|我想)练/.test(q);
  if (/没吃|还没吃|没有吃|没来得及吃/.test(q) && !askFirst.test(q) && !replacePlan.test(q))
    return { text: '等吃完再拍照或告诉我菜名和分量。现在还没记入。' };
  if (
    /练了|练过了|跑了|骑了|完成了|运动了|锻炼了/.test(q) &&
    !/不练了|不想练了|不运动了|不训练了|没练|还没|没运动|不锻炼了/.test(q) &&
    !askFirst.test(q) &&
    !replacePlan.test(q)
  )
    return {
      text: '要补记刚才的运动吗？',
      card: { kind: 'link', link: 'activity', d: d <= today() ? d : today() },
    };
  if (mealAsk && moveAsk && /餐|食堂|外卖|做饭|带饭/.test(q) && /运动|训练|改成.*练/.test(q))
    return { text: '我们一次改一项吧。先说要调整哪一餐，或告诉我想怎么练。' };
  if (mealAsk && (!moveAsk || cuisineIntent(q) || /餐|食堂|外卖|做饭|带饭|吃/.test(q))) {
    if (
      cuisineIntent(q) ||
      /菜谱|食谱|餐单|吃什么|怎么吃|点什么|推荐|搭配|换|想|帮我|改|食堂|外卖|便当|带饭|高蛋白|吃啥|吃多少|吃点|堂食|吃素|做饭|来份|不吃|别加|不加|忌口|过敏/.test(
        q
      )
    ) {
      const refine = prior?.kind === 'meal' && buddySlot(q) === undefined && !/今天|明天|后天/.test(q);
      return mealPickReply(q, refine ? prior.d : d, refine ? prior : null);
    }
  }
  if (prior?.kind === 'meal' && /便宜|不要|不吃|快手|换道菜|省钱/.test(q))
    return mealPickReply(q, prior.d, prior, true);
  if (
    moveAsk ||
    (pickedDuration(q) !== null && (/改成|换成|调成|缩短|只剩|只有/.test(q) || prior?.kind === 'motion'))
  ) {
    if (
      /练什么|怎么练|练啥|训练内容|什么运动|运动计划|训练计划|今天的训练|今天的运动/.test(q) &&
      !replacePlan.test(q) &&
      !workoutIntent(q) &&
      !q.includes('推荐')
    ) {
      const x = trainingOn(d);
      return x
        ? {
            text: `${shortLabel(d)}安排了${x.title}${x.minutes ? '，共 ' + x.minutes + ' 分钟' : ''}。`,
            card: { kind: 'link', link: 'motion', d },
          }
        : lockedReply('motion', d, null, buddyLock('motion', d));
    }
    const refine =
      prior?.kind === 'motion' &&
      !/今[天晚日早]|明[天晚日早]|后天/.test(q) &&
      /再|换成|改成|缩短|改到|换个|改为|^(?:只|不|要|\d)/.test(q);
    return coachMotion(q, refine ? prior.d : d, refine ? prior : null);
  }
  if (
    !askFirst.test(q) &&
    !/想|打算|不|没|吃吗|还要|明天|后天/.test(q) &&
    quantityRe.test(q) &&
    readBuddyFood(q).some((x) => x.idx != null)
  )
    return buddyLogReply(q, d);
  return null;
}
function buddyCardTap(index, op) {
  const m = state.messages[index],
    c = m?.card;
  if (!c) return;
  const { d, s } = c;
  if (op === 'link') {
    switch (c.link) {
      case 'plan':
        return dateToPlan(d);
      case 'sport':
        return visit('sports');
      case 'diary':
        return openDietAt(d);
      case 'motion':
        return trainingLand(d) || undefined;
      case 'menu':
        return foodFor(d, s);
      case 'logged':
        return mealLogAt(d, s);
      case 'live':
        return currentLive() ? resumeLive() : dateToPlan(d);
      case 'prefs':
        return openMealPrefs();
      case 'flex':
        guideDayOffset = daysBetween(lastToday, d);
        return editGuideFlex();
      case 'draft':
        return mealBatch ? batchSheet() : openDietAt(d);
      case 'setup':
        return guideSetup();
      case 'camera':
        return buddyCamera();
      case 'activity':
        day = d;
        return logSheet('exercise');
    }
  }
  if (op === 'draft') return c.draftId === mealBatch?.draftId ? batchSheet() : openDietAt(d);
  if (op === 'view' && c.kind === 'swap') return dateToPlan(c.other);
  if (op === 'view') return c.kind === 'motion' ? trainingLand(d) : foodFor(d, s);
  if (op === 'log') return mealLogAt(d, s);
  if (op === 'zoom') {
    const path = groupRecords(c.group)[0]?.photo;
    if (path) sheet('原餐照', `<img class="receipt-zoom" alt="本餐照片" src="${esc(path)}">`, 'receiptPhoto');
    return;
  }
  if (op === 'redo' || op === 'remove') return changeReceipt(c, op === 'redo');
  if (op === 'browse') {
    if (!canMenu(d)) return dateToPlan(d);
    if (c.kind === 'motion') return openLibrary(d, '');
    guideDayOffset = daysBetween(lastToday, d);
    if (buddyLock(c.kind, d, s) || c.stamp !== buddyPlanKey(c)) return toast('这顿安排有变化，请重新选餐');
    return swapMode(s, c.choice.mode, false, c.options);
  }
  if (op === 'undo') {
    const why = undoBuddyCard(c);
    if (why) return toast(why);
    m.text = '已撤销，原安排已恢复。';
  } else if (op === 'use') {
    const why = applyBuddyCard(c);
    if (why) return toast(why);
    m.text = c.applied;
  } else if (op === 'more') {
    const next = buddyNext(c);
    if (next.card?.kind !== c.kind) return toast(next.text);
    if (c.status === 'preview') {
      m.text = next.text;
      m.card = next.card;
    } else chatLine('buddy', next.text, next.card);
  } else return;
  if (save()) render();
}
