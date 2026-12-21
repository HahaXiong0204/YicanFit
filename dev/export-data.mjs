// Run with node dev/browsertest.mjs export-data. Only read built-in definitions.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';

const output = 'outputs/data';
function cell(value) {
  if (value == null) return '';
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value));
    return String(value);
  }
  const text = String(value);
  const safe = /^\s*[+@=-]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function table(name, header, rows) {
  assert.ok(rows.length, name);
  const csv = [header, ...rows]
    .map((row) => {
      assert.equal(row.length, header.length, name);
      return row.map(cell).join(',');
    })
    .join('\r\n');
  fs.writeFileSync(path.join(output, name + '.csv'), '\ufeff' + csv + '\r\n', 'utf8');
  console.log(name, rows.length);
}

export default async function exportData({ run }) {
  const { foods, recipes, moves, lessons, templates, programs } = await run(
    '({foods:FOODS, recipes:guideRecipes, moves:[...Object.values(movesDB),...gymCatalog], lessons:classDB, templates:liftPlans, programs:Object.entries(seriesDB).map(([id,s])=>({id,name:s.name,description:s.desc,weeks:Array.from({length:s.span},(_,i)=>buildWeek(id,i))}))})'
  );
  fs.mkdirSync(output, { recursive: true });
  table(
    'foods',
    [
      '索引',
      '食物名称',
      '热量（千卡/100克）',
      '蛋白质（克/100克）',
      '碳水（克/100克）',
      '脂肪（克/100克）',
      '参考份量（克）',
      '原始说明',
      '食物来源编号或估值标记',
    ],
    foods.map((f, i) => [i, ...f])
  );
  const groups = { 早: '早餐', 正: '正餐', 点: '加餐' };
  table(
    'recipes',
    ['序号', '餐次', '名称', '准备时间（分钟）', '食材和参考克数', '做法'],
    recipes.map((r, i) => {
      assert.ok(groups[r.group]);
      const items = r.items.map(({ idx, grams }) => {
        assert.ok(foods[idx] && grams > 0);
        return foods[idx][0] + ' ' + grams + ' 克';
      });
      return [i + 1, groups[r.group], r.name, r.minutes, items.join('、'), r.method];
    })
  );
  table(
    'recipe-ingredients',
    ['食谱序号', '食谱名称', '食物索引', '食材', '参考用量（克）'],
    recipes.flatMap((r, i) => r.items.map(({ idx, grams }) => [i + 1, r.name, idx, foods[idx][0], grams]))
  );
  const titles = new Map(moves.map((m) => [m.id, m.title]));
  const names = (ids) =>
    ids
      .map((id) => {
        assert.ok(titles.has(id), id);
        return titles.get(id);
      })
      .join('、');
  table(
    'movements',
    ['动作 ID', '名称', '部位', '器材', '提示', '注意事项', '简化做法', '演示视频'],
    moves.map((m) => {
      const film = 'Shike/app/src/main/assets/films/' + m.id + '.mp4';
      assert.ok(fs.existsSync(film), film);
      return [m.id, m.title, m.part, m.gear, m.cue, m.safe, m.easy, film];
    })
  );
  table(
    'classes',
    ['课程 ID', '名称', '类别', '默认分钟', '难度级别', '动作顺序', '说明'],
    lessons.map((c) => [c.id, c.title, c.group, c.min, c.level, names(c.ids), c.note])
  );
  table(
    'strength',
    ['序号', '训练模板', '动作顺序'],
    templates.map((t, i) => [i + 1, t.name, names(t.ids)])
  );
  const classes = new Map(lessons.map((c) => [c.id, c.title]));
  table(
    'programs',
    ['专项 ID', '专项名称', '周次', '周内第几天', '训练安排', '分钟', '课程 ID'],
    programs.flatMap((p) =>
      p.weeks.flatMap((week, i) =>
        week.map((day, j) => {
          const title = !day ? '休息' : day.kind === 'track' ? '跑走训练' : classes.get(day.id);
          assert.ok(title);
          return [p.id, p.name, i + 1, j + 1, title, day?.minutes ?? 0, day?.id];
        })
      )
    )
  );
}
