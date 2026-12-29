/* 云湾四城 · 阅读页里的纸上试验。所有样例仅在本页内存中计算。 */
(() => {
'use strict'

const times = (n, fn) => Array.from({length:n}, (_, i) => fn(i)).join('')
const two = n => String(n).padStart(2, '0')
const bit = (mask, i) => (mask & (1 << i)) !== 0
const pct = n => +(n * 100).toFixed(4) + '%'

// Each sheet keeps its first snapshot. Replaying a request never runs a new rule.
function workbook() {
  return {sheet:1, revision:1, reports:new Map(), requests:[0, 0], draft:0, private:false}
}
function submit(s, count = 1) {
  const id = s.sheet
  for (let attempt = 0; attempt < count; attempt++) {
    s.requests[id-1]++
    if (s.reports.has(id)) continue
    s.reports.set(id, Object.freeze({
      id, version:s.revision, sample:id === 1 ? '观察自然' : '动手搭建'
    }))
  }
  return s.reports.get(id)
}
function nextEdition(s) {
  if (!s.reports.has(1) || s.revision !== 1) return
  s.revision = 2
  s.sheet = 2
  s.private = false
  return submit(s, 1)
}

// Both causes may occupy the same second. Count the change in connectivity once.
// Indices are zero-based. In the illustration the two causes overlap at second 11.
function serviceWindow(loss) {
  const seconds = Array.from({length:17}, (_, i) => {
    const before = i >= 8
    const switching = i >= 8 && i < 11
    const recovering = i >= 10 && i < 8 + loss
    const after = !(switching || recovering)
    return {before, after, switching, recovering, delta:Number(after) - Number(before)}
  })
  const saved = seconds.filter(t => t.delta === 1).length
  const lost = seconds.filter(t => t.delta === -1).length
  return {seconds, saved, lost, net:saved - lost}
}

const voices = [['平调', .3855, -1.9313], ['调制', .5594, -1.2885], ['双声', .1465, -.9267]]
function distances(t) {
  const logit = Math.log(t / (1 - t))
  return voices.map(([name, a, b]) => ({name, d:100 * (logit - a) / b}))
}
function margin(near, delay, action) {
  // Integer milliseconds keep the end points and the sign of zero exact.
  const [lo, hi] = near ? [71400, 72950] : [775, 815]
  const ready = Math.round((delay + action) * 1000)
  return {lo, hi, ready, lower:lo - ready, upper:hi - ready, censored:near}
}

const tastes = ['海盐', '抹茶', '芝麻', '焦糖', '柚子', '梅子']
const stands = [['松', 0b001111], ['竹', 0b010011], ['梅', 0b101100], ['山', 0b010100], ['月', 0b100010]]
const allTastes = (1 << tastes.length) - 1
const menu = mask => tastes.filter((_,i) => bit(mask,i)).join('、')
function visit(mask) {
  let union = 0
  const names = []
  stands.forEach(([name, items], i) => {
    if (bit(mask, i)) { names.push(name); union |= items }
  })
  return {mask, union, names, count:names.length}
}
function bestRoute() {
  let best = null
  for (let mask = 1; mask < (1 << stands.length); mask++) {
    const choice = visit(mask)
    if (choice.union === allTastes && (!best || choice.count < best.count)) best = choice
  }
  return best
}

const posts = [4, 8, 12, 16]
const cars = [[2, 61], [6, 60], [10, 68], [14, 64]]
function checkRoad(mask, limit) {
  return cars.map(([start, speed]) => {
    const first = posts.find((x, i) => bit(mask, i) && x >= start)
    return {start, speed, first, result:speed <= limit ? '合规' : first === undefined ? '漏掉' : '查到'}
  })
}
const lights = '110010', target = '011001'
const matches = text => [...text].reduce((n, v, i) => n + Number(v === target[i]), 0)
function alignLights(k) {
  // Fill each target position from the first available matching lamp in the prefix.
  // A missing colour means every remaining lamp is of the opposite colour.
  const row = [...lights], path = [{row:lights, at:-1}]
  for (let i = 0; i < k; i++) {
    let j = row.indexOf(target[i], i)
    if (j < 0 || j >= k) continue
    while (j > i) {
      const swap = row[j]
      row[j] = row[j - 1]
      row[--j] = swap
      path.push({row:row.join(''), at:j})
    }
  }
  return path
}
const qualifies = (count, strict) => strict ? count > 3 : count >= 3

// Small drawing and control vocabulary. Markup only receives fixed copy and bounded numbers.
const ink = '#183e38', sea = '#21796f', orange = '#c34d2c', honey = '#f1c05c', paper = '#fffdf6'
const svg = (box, content, cls = '', label = '') =>
  `<svg class="ex-ink ${cls}" viewBox="0 0 ${box}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} focusable="false">${content}</svg>`
const line = (d, colour = ink, w = 1.7, extra = '') =>
  `<path d="${d}" stroke="${colour}" stroke-width="${w}" fill="none" ${extra}/>`
const fill = (d, colour, stroke = 'none', w = 1.5) =>
  `<path d="${d}" fill="${colour}" stroke="${stroke}" stroke-width="${w}"/>`
const circle = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const text = (x, y, value, size = 14, c = ink) =>
  `<text x="${x}" y="${y}" text-anchor="middle" fill="${c}" font-size="${size}" font-weight="750">${value}</text>`
const icons = {
  again:'M4 10a8 8 0 1 1 1 6M4 4v6h6',
  check:'M4 12l5 5L20 6', plus:'M12 5v14M5 12h14',
  turn:'M4 13C2 5 17 4 20 10c3 6-8 9-13 8m4-5-5 5 6 3',
  fold:'M4 3h16v12l-6 6H4Zm10 18v-6h6'
}
const icon = name => svg('24 24', line(icons[name], 'currentColor', 2), 'ex-icon')
const button = (name, copy, cls = '', attrs = '') =>
  `<button type="button" data-ex="${name}" class="ex-key ${cls}" ${attrs}>${copy}</button>`
const group = (name, html, cls = '') => `<div class="ex-group ${cls}" role="group" aria-label="${name}">${html}</div>`
const choices = (label, key, entries, cls = '') =>
  group(label, entries.map(([v, title]) => button(key + v, title, '', 'aria-pressed="false"')).join(''), cls)
const heading = (title, credit = '') =>
  `<div class="ex-head"><h3>${title}</h3>${credit ? `<small>${credit}</small>` : ''}</div>`
const slot = (name, cls = '') => `<div data-ex="${name}" class="ex-slot ${cls}"></div>`
const note = copy => `<p class="ex-note">${copy}</p>`
const detail = (title, copy) => `<details class="ex-details"><summary>${title}</summary>${copy}</details>`
const verdict = '<div class="ex-answer" data-ex="answer" role="status" aria-atomic="true"></div>'
const restart = (title = '重置演示') => button('reset', icon('again') + title, 'ex-link')
function slider(key, title, min, max, step, value) {
  return `<label class="ex-slider"><span>${title}</span><strong data-ex="${key}-value" aria-hidden="true"></strong>
    <input type="range" data-ex="${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${title}"></label>`
}
const table = (label, headers, rows, cls = '') =>
  `<table class="ex-table ${cls}" aria-label="${label}"><thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map(item => `<td>${item}</td>`).join('')}</tr>`).join('')}</tbody></table>`


// 新识职路 · two requests arrive at one file, with the rule version bound inside it.
function paperTrail(id, requests, report, draft) {
  const filed = !!report, route = requests ? sea : '#84998b'
  const sheet = (x, y, a, number) => `<g transform="translate(${x} ${y}) rotate(${a})">
    ${fill('M0 1 31 0 42 10 42 53 1 54Z', paper, ink)}
    ${line('M31 1v10l10-1M8 34l25-1M8 41h21', '#759184', 1.3)}
    ${text(19, 26, number, 15)}</g>`
  const file = `${fill('M231 25v-8q0-4 4-4h20l7 7h29q4 0 4 4l-3 42h-64z', '#d79a46', ink)}
    ${filed ? `<g class="ex-filed">${sheet(242, 3, -3, 'v' + report.version)}</g>` : ''}
    ${fill('M223 38q0-4 4-4l61-1q4 0 3 5l-6 28-56 1z', '#fad27a', ink)}
    ${line('M238 59l38-1','#ba803b',1)}
    ${text(257, 54, filed ? '报告 ' + two(id) : '待提交', 14)}`
  const cloud = `${fill('M238 55c-19 1-21-27-4-30 1-27 40-32 46-5 26-1 25 34 4 34Z', '#e2eee4', sea)}
    ${line('m248 36 7 7 15-17', sea, 3)}`
  const lines = times(2, j => {
    const y = j ? 54 : 18
    const has = requests > j
    return `<g opacity="${has ? 1 : .56}">
      ${line(`M68 37Q86 ${y} 109 ${y}H165Q190 ${y} 213 36`, route, 1.8, has ? '' : 'stroke-dasharray="4 4"')}
      ${line(j ? 'm204 37 9-1-2 9' : 'm211 27 2 9-9-1', route)}
      ${has ? `<g class="ex-slip ex-slip${j}">${fill(`M118 ${y-10}h37v20h-37Z`, paper, sea)}
        ${line(`M119 ${y-9}l17 12 18-12`, sea, 1.4)}</g>` : ''}
    </g>`
  })
  return svg('302 76', `${fill('M5 69q133-5 289 0L281 73H27z', '#dfdfc9')}
    ${sheet(14, 10, -5, draft ? '3/5' : two(id))}
    ${draft ? line('M65 36H214l-9-6m9 6-9 6', sea, 2, 'stroke-dasharray="4 3"') +
      text(140, 26, '本地草稿已同步', 14) + cloud : lines + file}`, 'ex-route')
}
function historyRows(s, teacher) {
  const rows = [...s.reports.values()].map(r => [
    teacher ? '＊同学' : '答卷 ' + two(r.id), '报告 ' + two(r.id),
    teacher ? r.sample : 'v' + r.version
  ])
  return rows.length ? table(teacher ? '脱敏的已提交记录' : '提交时的规则版本',
    [teacher ? '姓名' : '答卷', '报告', teacher ? '示例方向' : '规则'], rows) :
    '<p class="ex-blank">还没有提交记录。草稿只留在学生端。</p>'
}
function survey(u, s) {
  const upgrade = button('edition', '更新规则，提交新答卷', 'ex-secondary')
  const disclaimer = note('虚构答卷，仅重演流程。这里不做实际评分，也不验证云端并发。')
  const other = s.tab > 0, teacher = s.tab === 1
  if (other) {
    u.screen(heading(teacher ? '脱敏查询' : '规则与历史报告', teacher ? '只列已提交的答卷' : '当前规则 v' + s.revision) +
      historyRows(s, teacher) +
      (teacher ? note('这里看不到姓名和未完成的草稿。学生隐藏分享结果，也不会改写存档。') :
        `${verdict}${s.revision === 1 && s.reports.size ? group('管理操作', upgrade) : ''}`) +
      group('查看答卷', button('student', '回到学生端', 'ex-main') + restart()) + disclaimer)
    if (!teacher) u.answer(s.revision === 2 ? '新答卷用 v2，报告 01 保留 v1。' :
      s.reports.size ? '试试更新规则，再对照两份报告。' : '先在学生端提交答卷，再更新规则。')
    return key => {
      if (key === 'edition') {
        nextEdition(s)
        u.tab(2, 'student')
      } else if (key === 'student') u.tab(0)
      else if (key === 'reset') { Object.assign(s, workbook()); u.tab(0) }
    }
  }
  u.screen(`<figure class="ex-files">
      ${slot('trail')}
      <figcaption class="ex-totals"><span data-ex="sheet"></span><strong data-ex="requests"></strong><span data-ex="reports"></span></figcaption>
    </figure>
    ${group('虚构答卷', button('double', '连点两次提交', 'ex-main') +
        button('single', '提交一次') + button('draft', '试试中途退出') + upgrade, 'ex-send')}
    ${verdict}
    <div data-ex="archive" class="ex-archive" hidden>
      ${choices('回看历史报告', 'sheet', [[1, '报告 01 · v1'], [2, '报告 02 · v2']], 'ex-editions')}
      <div class="ex-poster">
        <div><small data-ex="preview"></small><strong data-ex="sample"></strong></div>
        ${button('privacy','隐藏结果','ex-link')}
      </div>
      ${detail('重复提交，怎么只存一份？', '<p>每份答卷都有自己的编号。收到请求，先用这个编号查报告。有就把原件交还给学生，没有才新建。这叫提交幂等。</p><p>报告里还留着提交时的规则版本。更新规则后，原来的答卷再发一次，依然找到那份旧报告。</p>')}
    </div>
    <div class="ex-last">${disclaimer}${restart()}</div>`)
  function paint(message) {
    const {sheet:id, requests, draft, reports} = s
    const current = reports.get(id), count = requests[id-1]
    u.put('trail', paperTrail(id, count, current, draft))
    u.write('sheet', '答卷 ' + two(id))
    u.write('requests', draft ? '已答 3 / 5' : count + ' 次请求')
    u.write('reports', draft ? (draft === 1 ? '已退出' : '第 4 题') : Number(!!current) + ' 份报告')
    u.show('double', !draft); u.show('single', !draft)
    u.show('draft', !current); u.show('edition', !!current && s.revision === 1)
    u.write('draft', ['试试中途退出', '恢复草稿', '接着答完'][draft])
    u.write('single', current ? '再提交一次' : '提交一次')
    u.show('archive', !!current)
    if (current) {
      u.show('sheet1', reports.size > 1); u.show('sheet2', reports.size > 1)
      u.press('sheet1', id === 1); u.press('sheet2', id === 2)
      u.write('preview', `分享预览 · 报告 ${two(id)} · v${current.version}`)
      u.write('sample', s.private ? '已完成职业探索' : '示例方向 · ' + current.sample)
      u.write('privacy', s.private ? '显示结果' : '隐藏结果')
    }
    const initial = draft === 1 ? '已保存 3 道题。' : draft === 2 ? '从第 4 题接着答。' :
      current ? `这份答卷收到了 ${count} 次请求，只存了 1 份报告。` : '答卷 01 已写完。再点一次，会多一份报告吗？'
    u.answer(message || initial)
  }
  paint()
  return key => {
    if (key === 'reset') { Object.assign(s, workbook()); paint(); return }
    if (key === 'draft') {
      s.draft = (s.draft + 1) % 3
      paint(['答完了。现在试试连点两次提交。', '答到第 3 题退出。先保存在本机，再同步到云端。', '前 3 题还在，直接从第 4 题继续。'][s.draft])
      return
    }
    if (key === 'double' || key === 'single') {
      const exists = s.reports.has(s.sheet)
      const r = submit(s, key === 'double' ? 2 : 1)
      const n = s.requests[s.sheet-1]
      paint(exists ? `第 ${n} 次请求仍取回报告 ${two(r.id)} · v${r.version}，没有另存。` :
        `收到 ${n} 次请求，生成 1 份报告。报告 ${two(r.id)} 用 v${r.version}。`)
    } else if (key === 'edition') {
      nextEdition(s)
      paint('报告 02 用 v2。回看报告 01，还是 v1。')
      u.focus('sheet2')
    } else if (key === 'sheet1' || key === 'sheet2') {
      s.sheet = Number(key.at(-1))
      const r = s.reports.get(s.sheet)
      paint(`报告 ${two(r.id)} 保留提交时的 v${r.version}，当前规则是 v${s.revision}。`)
    } else if (key === 'privacy') {
      s.private = !s.private
      paint(s.private ? '分享预览已隐藏方向。报告原件没有改动。' : '示例方向又出现在分享预览里了。')
    }
  }
}


// 高铁 · a single cursor compares the same second on both traces.
function trainStrip() {
  const hills = svg('320 53',
    circle(260, 17, 12, '#f5cb77') +
    fill('M2 43Q33 13 52 25T82 32Q128-4 152 20T199 31Q236 11 252 23T319 39V46H2Z', '#dae6d5') +
    fill('M1 43Q47 30 70 37T109 33Q147 22 176 37T231 31T303 34L319 43Z','#abc9b6') +
    line('M206 38l6-28 6 28m-11-11h9l-7-9h5l-6 9 9 9h-10l8-9M202 8q-5 4 0 9m20-9q5 4 0 9M197 5q-9 7 0 15m30-15q9 7 0 15', '#386952', 1.4) +
    circle(212, 9, 2.6, orange) +
    line('M1 43h318M0 47l320-1', ink, 1.7) +
    times(9, i => line(`M${9+i*37} 48v4m4-4v4`,'#728d7d',2)), 'ex-hills')
  const train = svg('106 31',
    fill('M1 5Q1 2 4 2H73Q85 2 100 15Q112 25 95 25H2Z', paper, ink, 1.5) +
    fill('M72 5h6q8 1 19 12H80Z', ink) +
    times(6, i => `<rect x="${5 + i*11}" y="7" rx="1.7" width="8" height="7" fill="${sea}"/>`) +
    line('M2 20h98', orange, 2.2) + line('M36 3v22', ink, 1.2) +
    line('M8 28h9m44 0h9m6 0h6M23 28h3', ink, 3), 'ex-train')
  return `<div class="ex-bank" aria-hidden="true">${hills}${train}</div>`
}
function timeline(u, s) {
  u.screen(heading('同一段 17 秒', '虚构演示 · 每格 1 秒') +
    `<figure data-ex="rail" class="ex-rail">${trainStrip()}${slot('traces')}
      <figcaption class="ex-legend"><span><i></i>可用</span><span><i class="ex-cut"></i>断流</span><span>拖动下方刻度，逐秒比较</span></figcaption>
    </figure>` +
    choices('选择恢复情景', 'loss', [[5,'多断 5 秒'], [8,'多断 8 秒'], [9,'多断 9 秒']], 'ex-cases') +
    verdict + slider('second', '逐秒对照', 1, 17, 1, s.second) +
    slot('instant', 'ex-instant') +
    detail('切换和恢复重叠，怎么扣？', slot('ledger', 'ex-ledger')))
  function trace(before, seconds, lost) {
    const name = before ? '保持原偏好' : '改变蜂窝接入偏好'
    const interval = before ? '第 1 到 8 秒' : '第 9 到 ' + (8 + lost) + ' 秒'
    const cells = seconds.map(t => `<i class="${(before ? t.before : t.after) ? 'ex-open' : 'ex-cut'}"></i>`).join('')
    return `<div class="ex-pair"><b>${name}</b><span>断流 ${lost} 秒<span class="ex-sr">，${interval}</span></span></div><div class="ex-ticks" aria-hidden="true">${cells}</div>`
  }
  function paint() {
    const {seconds, saved, lost, net} = serviceWindow(s.loss)
    const remaining = seconds.length - saved - lost
    const delta = net > 0 ? `净少断 ${net} 秒` : net === 0 ? '净变化 0 秒' : `反而多断 ${-net} 秒`
    u.get('rail').style.setProperty('--ex-time', pct((s.second - .5) / seconds.length))
    u.put('traces', trace(true, seconds, saved) + trace(false, seconds, lost) +
      `<div class="ex-ticks ex-deltas" aria-hidden="true">${seconds.map(t =>
        `<i class="${t.delta < 0 ? 'ex-cost' : t.delta ? 'ex-saved' : ''}">${['−','·','+'][t.delta+1]}</i>`).join('')}</div>`)
    for (const cost of [5, 8, 9]) u.press('loss' + cost, cost === lost)
    u.answer(`救回 ${saved} 秒，失去 ${lost} 秒。<strong>${delta}。</strong>`,
      remaining ? `最后 ${remaining} 秒两边都能用。` : '原本能用的后 9 秒都断了。')
    u.slide('second', s.second, '第 ' + s.second + ' 秒')
    const t = seconds[s.second - 1]
    const change = `${t.before ? '可用' : '断流'} → ${t.after ? '可用' : '断流'}`
    const detail = t.switching && t.recovering ? '切换和恢复重叠，仍只扣 1 秒。' :
      t.switching ? '切换占用，失去 1 秒。' : t.recovering ? '还在恢复，失去 1 秒。' :
      t.delta ? '连接恢复，救回 1 秒。' : '两边都可用，差值为 0。'
    u.put('instant', `<b>${change}</b>　${detail}`)
    u.get('second').setAttribute('aria-valuetext', `第 ${s.second} 秒，${change}。${detail}`)
    const n = seconds.filter(t => t.switching).length, m = seconds.filter(t => t.recovering).length
    const both = seconds.filter(t => t.switching && t.recovering).length
    u.put('ledger', `<p>假设切换占第 9 到 11 秒，恢复占第 11 到 ${8 + lost} 秒。第 11 秒同时发生两件事，只失去 1 秒连接。</p>
      <p>新增断流 ${n} + ${m} − ${both} = ${lost} 秒。再用救回的 ${saved} 秒减去这 ${lost} 秒，得到 ${net < 0 ? '−' + -net : net} 秒。比较完两行总断流，就不用再减切换时间了。</p>`)
  }
  paint()
  return (key, v) => {
    if (key === 'second') s.second = v
    else if (['loss5', 'loss8', 'loss9'].includes(key)) s.loss = Number(key.slice(4))
    else return
    paint()
  }
}

// PrismAgent · keep both readings visible and move the emphasis, leaving the decision open.
function comparison(u, s) {
  const prism = svg('82 54', fill('M23 45 43 5 56 43Z', '#dbe8d9', ink) +
    fill('M43 5 70 38 56 43Z', '#9bc9b8', ink) + line('M1 28l34-3 13 4', ink, 2.3) +
    line('M48 29l31-11', orange, 3) + line('M49 30l30-3', '#e0a236', 3) + line('M49 32l30 5', sea, 3), 'ex-prism')
  u.screen(`<div class="ex-rule">${prism}<div><small>报名条件 · E02</small>
      <p>报名要交<mark data-ex="term"></mark>三件作品。</p></div></div>` +
    choices('切换数量条件', 'rule', [[0,'至少三件　≥ 3'], [1,'超过三件　&gt; 3']], 'ex-rule-tabs') +
    slot('compare') + verdict +
    detail('看依据', `<div class="ex-cites">
      <blockquote>报名要交<mark>至少</mark>三件作品。<b>≥ 3，含三件</b></blockquote>
      <blockquote>报名要交<mark>超过</mark>三件作品。<b>&gt; 3，从四件起</b></blockquote>
    </div><p>把两句中的数量条件分别代入同一组作品数。两件都不够，四件都够，只有三件正好落在等号上。</p>`) +
    note('离线规则演示，没有调用模型。这里只核对数量，完整资格还得读报名原文。是否报名，由你决定。'))
  function paint() {
    u.write('term', s.strict ? '超过' : '至少')
    u.press('rule0', !s.strict); u.press('rule1', s.strict)
    const answer = (n, strict) => qualifies(n, strict) ? '满足' : n === 3 ? '还差一件' : '不满足'
    u.put('compare', table('原句与改句的数量判断', ['已交', '至少三件', '超过三件'],
      [2,3,4].map(n => [n + ' 件', answer(n, false), answer(n, true)]), 'ex-matrix ' + (s.strict ? 'ex-strict' : 'ex-inclusive')))
    u.answer(s.strict ? '改成「超过」，三件还差一件。' : '「至少」包括等号，三件刚好满足。',
      '只有正好三件的判断会变。')
  }
  paint()
  return key => {
    if (key !== 'rule0' && key !== 'rule1') return
    s.strict = key === 'rule1'
    paint()
  }
}


// Two paper instruments from the modelling workshop.
function shore() {
  const penguin = `<g transform="translate(39 8)">
    ${line('M18 62h11m8 0h13', '#c7822f', 4)}
    ${fill('M15 58C7 52 9 38 16 25Q15 1 32 2 47 2 47 16L44 24Q43 29 49 42L51 55Q49 63 36 61L27 61Z', ink)}
    ${fill('M20 49Q18 29 33 25 44 24 44 32L48 48Q50 59 37 59L28 59Q20 58 20 49Z', paper)}
    ${line('M23 49Q20 23 35 22M35 22Q24 18 29 11Q34 5 44 12',paper,2.4)}
    ${line('M26 52Q24 33 37 32Q44 32 46 45',ink,2.8)}
    ${fill('M19 25Q7 39 3 48 6 52 14 45L24 30Z', ink)}
    ${fill('M44 15 60 18 44 22Z', '#de8a30', ink, 1)}
    ${circle(40,14,2.3,paper)}${circle(41,14,1,ink)}${circle(34,44,1.5,ink)}${circle(39,49,1.2,ink)}
  </g>`
  return svg('320 82', circle(259, 23, 16, '#f8cd76') +
    fill('M12 51Q71 20 133 44L180 32Q197 28 216 38L274 51Z','#bdd2bc') +
    fill('M0 50Q53 45 99 49T187 47Q231 51 320 46V82H0Z','#9fcfc1') +
    fill('M0 69Q64 59 102 66T183 65Q226 58 268 65L320 61V82H0Z','#73aca2') +
    line('M115 57l39-1m12 4 12 1m39-7 34-1m13 4h20m-155 15h30m27 2 39-2m55-2h28',paper,1.7) +
    fill('M0 69 26 63 60 68 99 67 126 82H0Z','#4b6f62') + penguin +
    line('M107 20q11 7 0 15m8-21q16 14 0 27m9-33q23 19 0 39',sea,2) +
    line('M198 18q6 0 9 5 2-5 9-6m9-7q4 0 8 5 1-4 7-5',ink,1.6), 'ex-land')
}
function acoustics(u, s) {
  const bars = voices.map(([name], i) =>
    `<div class="ex-scale"><b>${name}</b><span><i data-ex="wave${i}"></i></span><strong data-ex="metre${i}"></strong></div>`).join('')
  u.screen(heading('哪种叫声传得更远？', '非洲企鹅 · 传播拟合') +
    `<figure class="ex-coast">${shore()}<div class="ex-bars" role="group" aria-label="三种叫声的拟合过线距离">
      ${bars}<div class="ex-scale ex-tape" aria-hidden="true"><span><i>0</i><i>50</i><i>100</i><i>150 m</i></span></div>
    </div></figure>` +
    slider('fidelity', '保真门槛 F', 250, 500, 1, s.fidelity) +
    choices('保真门槛示例', 'f', [[250,'0.25'], [287,'交叉附近'], [500,'0.50']], 'ex-thirds') +
    verdict +
    note('用水库传播实验拟合。声音传得远，同伴就会回应或靠近吗？这两件事还各自需要证据。') +
    detail('看怎么算', `<p>团队论文第二问用 F = E√(SA) 表示保真度。给定门槛 t，把三条分数型 logit 曲线分别反解成距离。</p>
      <p class="ex-equation">距离（米）= 100 × [ln(t / (1 − t)) − a] / b</p>
      ${table('声学拟合参数', ['声型','截距 a','斜率 b'], voices.map(([n,a,b]) => [n,a.toFixed(4),b.toFixed(4)]))}
      <p>标尺固定为 150 米。图上取整，比较时用原值。调制声和双声在 F 约为 0.287 时交叉。过线距离不能当作海上听力或招集半径。</p>`))
  function paint() {
    const t = s.fidelity / 1000
    const rows = distances(t)
    u.slide('fidelity', s.fidelity, t.toFixed(3))
    for (const v of [250,287,500]) u.press('f' + v, s.fidelity === v)
    rows.forEach(({d},i) => {
      u.get('wave' + i).style.width = pct(d / 150)
      u.write('metre' + i, Math.round(d) + ' 米')
    })
    const [a,b] = rows.sort((x,y) => y.d-x.d)
    const gap = a.d-b.d
    const call = row => row.name === '双声' ? row.name : row.name + '声'
    u.answer(gap < .25 ? '调制声和双声几乎持平。' : `${call(a)}最远，约 ${Math.round(a.d)} 米。`,
      `${call(a)}比${call(b)}多传约 ${gap.toFixed(2)} 米。`)
  }
  paint()
  return (key, v) => {
    if (key === 'fidelity') s.fidelity = v
    else if (['f250','f287','f500'].includes(key)) s.fidelity = Number(key.slice(1))
    else return
    paint()
  }
}

function mountains() {
  const pines = times(6, i => {
    const x = [11,29,37,241,255,295][i], y = [37,49,40,42,44,33][i]
    return fill(`M${x} ${y}l-6 12h3l-5 9h16l-5-9h3Z`, '#346558')
  })
  return svg('320 74',
    circle(218, 18, 13, '#edbc6b') +
    fill('M0 56 62 16 89 32 141 2 179 23 196 17 230 40 272 25 320 43V74H0Z','#94b6a2') +
    fill('M95 29 141 2 176 21 150 14 142 23 126 17Z', paper) +
    fill('M0 20 56 51 90 37 145 54 187 38 221 49 320 20V74H0Z','#729785') + pines +
    fill('M0 44 75 60 116 57 145 64 182 52 219 61 320 43V74H0Z','#426e5f') +
    fill('M150 33Q118 43 146 48C196 57 69 57 85 74H140C96 65 207 58 150 47Q125 42 150 33', '#c7e5d9') +
    line('M274 63l6-38 7 38m-12-15h10l-9 12h11l-9-13 6-10h-6l6 10',paper,1.5) +
    circle(280,22,4,orange) + line('M269 17q-3 4 0 9m21-9q3 4 0 9', orange), 'ex-land')
}
function disaster(u, s) {
  u.screen(heading('到临界点前，还剩几秒？','吉隆灾害链 · 局部首达') +
    choices('施剪条件', 'scenario', [[0,'近临界'],[1,'强施剪']]) +
    `<figure class="ex-valley">${mountains()}
      <figcaption><small>稳健 95% 预测区间</small><strong data-ex="interval"></strong></figcaption>
      <div class="ex-window" aria-hidden="true"><i data-ex="period"></i><b data-ex="ready"></b></div>
      <div class="ex-ends"><span>0 秒</span><b data-ex="finish"></b><span>73 秒</span></div>
    </figure>` +
    slider('delay', '发布延迟', 0, 8, .5, s.delay) + slider('action', '行动用时', 0, 75, 1, s.action) +
    verdict + `<div class="ex-last">${note('橙色标出局部首达，竖线标出就绪时刻。超出窗口时改用箭头。')}${restart('恢复算例')}</div>` +
    detail('为什么两只钟不能相加？', `<p>团队论文第三问取初始应力比 0.50，计算窗 73 秒。余量等于局部材料的首达时刻，减去发布延迟和行动用时。负值表示首达早于就绪。</p>
      <p>近临界预测集合还包括「窗内未达」。它没有确定的首达时刻，不能拿 73 秒代替。</p>
      <p>下游传播从已形成的水流进入指定入口才开始计时。两只钟的起点不同，中间缺少观测，不能直接相加。</p>`) +
    note('此算例不能用于现场安全预警，也不能推算水流到达口岸的时间。'))
  function paint() {
    const {near, delay, action} = s
    const {lo, hi, ready, lower, upper, censored} = margin(near, delay, action)
    const secs = ms => (ms < 0 ? '−' : '') + (Math.abs(ms) / 1000).toFixed(near ? 2 : 3)
    u.press('scenario0', near); u.press('scenario1', !near)
    u.slide('delay', delay, delay + ' 秒'); u.slide('action', action, action + ' 秒')
    u.write('interval', `${secs(lo)}–${secs(hi)} 秒${censored ? '，或窗内未达' : ''}`)
    u.get('period').style.left = pct(lo / 73000)
    u.get('period').style.width = pct((hi-lo) / 73000)
    u.get('ready').style.left = pct(Math.min(ready, 73000) / 73000)
    u.get('ready').classList.toggle('ex-beyond', ready > 73000)
    u.write('finish', `${ready / 1000} 秒就绪${ready > 73000 ? '，超出窗口' : ''}`)
    const when = lower > 0 ? '按最早的首达时刻算，就绪仍有余量。' :
      upper < 0 ? '按最晚的首达时刻算，就绪也已经晚了。' : '就绪时刻落在区间内。'
    u.answer(`有限区间的余量为 ${secs(lower)} 至 ${secs(upper)} 秒。`, when + (censored ? '窗内未达的情况另列。' : ''))
  }
  paint()
  return (key, v) => {
    if (key === 'delay' || key === 'action') s[key] = v
    else if (key === 'scenario0' || key === 'scenario1') s.near = key === 'scenario0'
    else if (key === 'reset') Object.assign(s, {near:true, delay:1, action:15})
    else return
    paint()
  }
}


// Three inspectable C++ examples. Inputs are small enough to check by hand.
function awning(i) {
  const cloth = [sea, '#d0753b', '#9a5947', '#486c8c', '#b27e28'][i]
  return svg('40 37',
    fill('M5 11h30v22H5Z', '#fff1cf', ink) + fill('M9 17h21v12H9Z', '#5f8173') +
    times(4, j => fill(`M${6 + 7*j} 3h7l${j-1} 9q-4 7-8 0Z`, j%2 ? paper : cloth, ink, 1.3)) +
    line('M2 29h36M3 34h34', ink, 2) + circle(14,24,3,honey) + circle(21,24,3,paper) +
    circle(26,23,2.5,'#f19664'), 'ex-stall')
}
function market(u, s) {
  const best = bestRoute()
  const rows = stands.map(([name, mask], i) =>
    button('stand' + i, `<span>${awning(i)}${name}</span>${times(6, j =>
      `<i aria-hidden="true" class="${bit(mask,j) ? 'ex-has' : ''}">${bit(mask,j) ? '○' : '·'}</i>`)}
      <span class="ex-pick">${icon('plus')}${icon('check')}</span>`, 'ex-row',
      `aria-label="${name}摊，${menu(mask)}" aria-pressed="false"`)).join('')
  u.screen(heading('最少逛几家，能集齐六种口味？','AtCoder ABC 358 C') +
    note('点一行选摊。空圈是摊上有的口味，实心圈是已经选到的。') +
    `<div class="ex-bazaar" role="group" aria-label="五个夜市摊">
      <div aria-hidden="true" class="ex-flavours"><span>口味</span>${tastes.map((n,i) => `<b data-ex="taste${i}">${n}</b>`).join('')}</div>
      ${rows}</div>` +
    verdict + group('选摊示例', button('best', '看最优解', 'ex-main') + restart('重选')) +
    detail('为什么只挑口味最多的摊，反而绕路？', `<p>松摊有四种口味，却没有柚子和梅子。剩下任何一家都不能同时补上这两种，先去松摊就至少要逛三家。</p>
      <p>把每家摊位记成一个二进制位，1 表示选中。逐个检查 2⁵ − 1 = 31 个非空组合，把所选摊位的口味做按位或运算，留下能凑齐六种且家数最少的组合。</p>`))
  function paint() {
    const {count, union, names} = visit(s.mask)
    stands.forEach((_,i) => u.press('stand' + i, bit(s.mask, i)))
    tastes.forEach((_,i) => u.get('taste' + i).classList.toggle('ex-filled', bit(union,i)))
    const missing = menu(allTastes ^ union)
    u.answer(missing ? (count ? `选了 ${count} 家，还缺${missing}。` : '还没有选摊。试试先选松摊。') :
      `逛了 ${count} 家，六种口味集齐了。`,
      missing ? `选摊记录 ${s.mask.toString(2).padStart(5,'0')}，从右到左依次是松、竹、梅、山、月。` :
        count === best.count ? `${names.join('、')}两家就够。检查了 31 种非空组合，没有更少的。` : `还可以少逛 ${count-best.count} 家。`)
  }
  paint()
  return key => {
    if (/^stand[0-4]$/.test(key)) s.mask ^= 1 << Number(key.at(-1))
    else if (key === 'best') s.mask = best.mask
    else if (key === 'reset') s.mask = 0
    else return
    paint()
  }
}

const camera = svg('30 25',
  fill('M2 8 20 3l3 9-18 5Z','currentColor') + fill('M22 5l6-1 1 6-5 1Z','currentColor') +
  line('M13 16v6m-7 0h14','currentColor',2.2), 'ex-camera')
function car(speed) {
  return svg('45 32', fill('M3 26V14L9 4H28L36 14L42 17L43 26H3Z', '#fffaf0', ink, 1.5) +
    line('M4 23h38', orange, 2) + circle(10,26,4,ink) + circle(34,26,4,ink) +
    text(20, 19, speed, 15), 'ex-car')
}
function speed(u, s) {
  u.screen(heading('只留一个测速点，能查全吗？', 'CSP-S 2024 B · 匀速') +
    note('车身写着车速。每辆车向右匀速行驶，超过上限才算超速。点相机开关测速点。') +
    `<div class="ex-road">
      <div class="ex-sites" role="group" aria-label="按位置开关测速点">
        ${posts.map((p,i) => button('post'+i, camera + `<span>${p}</span>`, 'ex-site',
          `aria-pressed="true" aria-label="${p} 号测速点"`)).join('')}<span>结果</span>
      </div>
      ${slot('lanes', 'ex-lanes')}
    </div>` +
    slider('limit', '速度上限', 55, 70, 1, s.limit) +
    choices('常用测速点组合', 'cameras', [[3,'前两处'],[8,'只留 16'],[15,'全开'],[0,'全关']], 'ex-presets') +
    verdict + detail('为什么末尾一个点就够？', `<p>四辆车分别从 2、6、10、14 出发，都会经过 16 号点。只开前两个点，就看不到从 10 和 14 出发的车。</p>
      <p>本题只演示匀速分支，沿途车速不会改变。若车辆途中减速，末尾有测速点也可能漏掉前面的超速。</p>`))
  function paint() {
    const result = checkRoad(s.cameras, s.limit)
    const speeders = result.filter(c => c.speed > s.limit).length
    const caught = result.filter(c => c.result === '查到').length
    const count = posts.filter((_,i) => bit(s.cameras,i)).length
    posts.forEach((_,i) => u.press('post'+i, bit(s.cameras,i)))
    for (const v of [3,8,15,0]) u.press('cameras' + v, s.cameras === v)
    u.slide('limit', s.limit, String(s.limit))
    u.put('lanes', result.map(({start, speed, first, result}) => {
      const mark = result === '漏掉' ? 'ex-missed' : result === '查到' ? 'ex-seen' : ''
      const label = `起点 ${start}，车速 ${speed}，${result}${result === '查到' ? '，由 ' + first + ' 号测速点记录' : ''}`
      return `<div class="ex-lane ${mark}" role="img" aria-label="${label}">
        <span style="--ex-start:${pct((start-2)/16)}">${car(speed)}${times(4, j =>
          `<i class="${bit(s.cameras,j) ? 'ex-detect' : ''} ${posts[j] === first && result === '查到' ? 'ex-hit' : ''}"></i>`)}</span>
        <b>${result}</b></div>`
    }).join(''))
    u.answer(speeders ? `查到 ${caught} / ${speeders} 辆超速车。` : '四辆车都没有超速。',
      caught < speeders ? `漏掉了 ${speeders-caught} 辆。试着开一下 16 号点。` :
        !speeders ? '这一次，所有测速点都能关掉。' :
          count > 1 ? `还能再关 ${count-1} 个点。` : '一个测速点就够了。')
  }
  paint()
  return (key, v) => {
    if (/^post[0-3]$/.test(key)) s.cameras ^= 1 << Number(key.at(-1))
    else if (['cameras0','cameras3','cameras8','cameras15'].includes(key)) s.cameras = Number(key.slice(7))
    else if (key === 'limit') s.limit = v
    else return
    paint()
  }
}
function reordering(u, s) {
  u.screen(heading('放开几盏灯，能多对齐几列？', 'NOIP 2024 A · 单段交换') +
    note('1 是亮，0 是灭。上排框内相邻的灯可以反复交换。下划线标出和目标对齐的列。') +
    slot('lamps', 'ex-lamps') +
    slider('prefix', '从左起允许交换', 0, 6, 1, s.prefix) +
    group('演示相邻交换', button('step', '交换一步', 'ex-main') + button('finish', '看最优排列') + restart('还原'), 'ex-light-keys') +
    verdict +
    detail('怎样知道已经最多？', '<p>相邻交换能排出这段灯的任意顺序，却不能改变亮灯总数。可动段内，亮灯数与目标相差几盏，就至少有几列对不齐。把需要的灯从右边逐格换过来，可以达到这个上限。框外的灯只能原样比较。</p>'))
  function paint() {
    const path = alignLights(s.prefix), end = path.length - 1
    s.step = Math.min(end, s.step)
    const {row, at} = path[s.step]
    function strip(label, seq, kind) {
      return `<div class="ex-strip" role="img" aria-label="${label}，${[...seq].join(' ')}">
        <b>${label}</b>${[...seq].map((v,i) => {
          const open = kind === 0 && i < s.prefix
          const edge = open && i === s.prefix - 1
          const same = kind === 2 && v === target[i]
          const shifted = kind === 2 && at >= 0 && (i === at || i === at + 1)
          return `<span class="${open ? 'ex-free' : ''} ${edge ? 'ex-edge' : ''} ${same ? 'ex-same' : ''} ${shifted ? 'ex-moved' : ''}"><i class="${v === '1' ? 'ex-on' : ''}">${v}</i></span>`
        }).join('')}</div>`
    }
    u.put('lamps', strip('原来',lights,0) + strip('目标',target,1) + strip('现在',row,2))
    u.slide('prefix', s.prefix, s.prefix + ' 盏')
    u.write('step', end && s.step === end ? '再演一次' : '交换一步')
    u.get('step').disabled = !end
    u.get('finish').disabled = !end
    const best = matches(path[end].row)
    const message = !end ? '最左边两盏都是亮的。放开前 3 盏，试着把灭灯换到最左边。' :
      s.step === end ? `用了 ${end} 次相邻交换，比原来多对齐 ${best-matches(lights)} 列。` :
        `下一步，交换第 ${path[s.step+1].at + 1} 和第 ${path[s.step+1].at + 2} 盏。`
    u.answer(`现在对齐 ${matches(row)} / 6 列，最多对齐 ${best} 列。`, message)
  }
  paint()
  return (key, v) => {
    if (key === 'prefix') { s.prefix = v; s.step = 0 }
    else if (key === 'step') s.step = s.step === alignLights(s.prefix).length-1 ? 0 : s.step+1
    else if (key === 'finish') s.step = alignLights(s.prefix).length-1
    else if (key === 'reset') s.step = 0
    else return
    paint()
  }
}


// Three small finds by the classroom window.
function calendar(u, s) {
  u.screen(`<div class="ex-calendar">${button('flip',
    `<span class="ex-ring" aria-hidden="true">${times(5, () => '<i></i>')}</span>
      <span data-ex="page" class="ex-page-face"></span>
      <span data-ex="hint" class="ex-page-turn"></span>`, 'ex-date')}</div>
    <p class="ex-aside" data-ex="remark" role="status" aria-atomic="true"></p>`)
  function paint() {
    u.put('page', s.back ?
      '<span class="ex-day"><small>待复习</small><span><b>300</b> 多个单词</span></span>' :
      '<span class="ex-day"><small>高三倒计时</small><span><b>79</b> 天</span></span>')
    u.put('hint', icon('fold') + (s.back ? '翻回来' : '看背面'))
    u.write('remark', s.back ? '大概是默不完了。' : '正想感叹时间过得真快。')
    u.get('flip').classList.toggle('ex-back', s.back)
  }
  paint()
  return key => { if (key === 'flip') { s.back = !s.back; paint() } }
}
const word = 'abcde'
function decisionTree(stage, wrong) {
  const connect = (x, y, a, b, cut = false) =>
    line(`M${x} ${y}C${x} ${y+13} ${a} ${b-18} ${a} ${b}`, cut ? orange : '#78a093', 2, cut ? 'stroke-dasharray="4 4"' : '')
  function node(x, y, str, level, cut = false) {
    const live = stage === level
    const kept = stage > level && !cut
    const w = 13 + str.length * 8.6
    return `<g transform="translate(${x} ${y})">
      <rect x="${-w/2}" y="-13" width="${w}" height="26" rx="6" stroke="${cut ? orange : kept || live ? ink : '#9bb1a3'}"
        stroke-width="1.4" fill="${kept ? ink : live ? '#ffebb0' : paper}" ${cut ? 'stroke-dasharray="3 3"' : ''}/>
      ${text(0,5,str,15,cut ? '#963618' : kept ? paper : ink)}
      ${cut ? line(`M${-w/2-3} 9l${w+7}-18`,orange,2.5) : ''}
      ${wrong && live && word.startsWith(str) ? line('M-23 12C-53-21 29-28 34-3S-26 23-36 6', orange, 1.7) : ''}
    </g>`
  }
  const tree = connect(148,22,77,50) + connect(148,22,223,50,stage > 0) +
    connect(77,68,39,97) + connect(77,68,117,97,stage > 1) +
    (stage === 0 ? connect(223,68,191,97) + connect(223,68,255,97) +
      node(191,106,'abxd',4) + node(255,106,'abxy',4) : '') +
    connect(39,115,39,145) + (stage < 2 ? connect(117,115,117,145) + node(117,154,'abcye',4) : '') +
    node(148,15,'ab',-1) + node(77,60,'abc',0) + node(223,60,'abx',0,stage > 0) +
    node(39,106,'abcd',1) + node(117,106,'abcy',1,stage > 1) + node(39,154,'abcde',stage === 2 ? 1 : 4) +
    (stage ? text(223,104,'这一枝不用再试',13,'#985132') + line('M215 85q10 8 20 0',orange,1.2) : '') +
    (stage === 2 ? line('m85 154 6 6 12-14',sea,3) + text(170,158,'接上 e，拼对了',14,sea) : '')
  const description = ['从 ab 分出 abc 和 abx。', '已剪掉 abx。从 abc 分出 abcd 和 abcy。', '已剪掉 abx 和 abcy，剩下的路径正好拼成 abcde。']
  return svg('294 174', tree, 'ex-tree-map', description[stage])
}
function search(u, s) {
  u.screen(`<p class="ex-lead">六年级，我被 DFS 劝退了。</p>
    ${note('深度优先搜索就是先沿一条路往下试，走不通，再退回来。这里只能往末尾接字母。')}
    <figure class="ex-blackboard">
      <figcaption><span>目标</span><code data-ex="goal"></code></figcaption>
      ${slot('branches')}
    </figure>
    ${verdict}
    ${group('哪一枝可以不往下试？', button('left','') + button('right','') + restart('把树画回来'), 'ex-branches')}`)
  function paint(message, wrong = false) {
    const done = s.stage === 2, pos = s.stage + 2
    u.put('goal', times(5, i => i === pos && !done ? `<mark>${word[i]}</mark>` : word[i]))
    u.put('branches', decisionTree(s.stage, wrong))
    u.show('left', !done); u.show('right', !done); u.show('reset', done)
    if (!done) {
      const prefix = word.slice(0,pos)
      u.write('left', '剪掉 ' + prefix + word[pos])
      u.write('right', '剪掉 ' + prefix + (s.stage ? 'y' : 'x'))
    }
    u.answer(message || '已经有了 ab，哪一枝可以不往下试？',
      done ? '六年级没学下去的东西，后来我追着问，还能剪吗？' : '')
  }
  paint()
  return key => {
    if (key === 'reset') { s.stage = 0; paint(); u.focus('left'); return }
    if (s.stage === 2 || !['left','right'].includes(key)) return
    const pos = s.stage + 2, ordinal = s.stage ? '四' : '三'
    const picked = word.slice(0, pos) + (key === 'left' ? word[pos] : s.stage ? 'y' : 'x')
    if (word.startsWith(picked)) {
      paint(`第${ordinal}个字母就是 ${word[pos]}，先把 ${picked} 留着。`, true)
    } else if (++s.stage === 1) {
      paint('第三个字母已经对不上，再往后拼也没用。留下 abc，还能剪吗？')
    } else {
      paint('第四个字母应该是 d。剪掉 abcy，留下 abcd，再接上 e。')
      u.focus('reset')
    }
  }
}

// Orthographic projection of a turning layer. A side disappears when its normal
// crosses the silhouette. The exposed top of the middle layer stays in place.
const cubeColours = ['#36937c', '#e0823d', '#407cac', '#c34d44']
const cubeNames = ['绿', '橙', '蓝', '红']
function cubeSketch(turns, layer = 'both') {
  const radians = (turns % 4) * Math.PI / 2
  const base = '#21453e'
  function project(x, y, z, a) {
    const c = Math.cos(a), s = Math.sin(a)
    const X = x*c + z*s, Z = z*c - x*s
    return [+(135 + 24*(X-Z)).toFixed(2), +(122 - 27*y + 11.5*(X+Z)).toFixed(2)]
  }
  function polygon(points, colour, width = 1.4, stroke = base) {
    return fill('M' + points.map(p => p.join(' ')).join('L') + 'Z', colour, stroke, width)
  }
  const plane = (point, x, y, w, h, colour, stroke) =>
    polygon([point(x,y),point(x+w,y),point(x+w,y+h),point(x,y+h)],colour,1.5,stroke)
  function stickers(point, rows, colour) {
    return plane(point,0,0,3,rows,base) + times(rows, j => times(3, i => {
      const x = i + .045, y = j + .045
      return plane(point,x,y,.91,.91,colour) +
        line('M' + point(x+.11,y+.75).join(' ') + 'L' + point(x+.77,y+.75).join(' '), '#fff9c7', 1.5, 'opacity=".46"')
    }))
  }
  function sides(height, rows, angle) {
    return times(4, i => {
      const a = angle + i*Math.PI/2
      if (Math.sin(a) + Math.cos(a) < .00001) return ''
      return stickers((x,y) => project(x-1.5,height+y,1.5,a), rows, cubeColours[i])
    })
  }
  const top = (x,z) => project(x-1.5,3,z-1.5,radians)
  const fixed = layer === 'turning' ? '' :
    sides(0,2,0) + plane((x,z) => project(x-1.5,2,z-1.5,0),0,0,3,3,base)
  if (layer === 'fixed') return fixed
  return fixed + sides(2,1,radians) + stickers(top,3,'#f8ce5a')
}
function desk(u) {
  const desk = fill('M0 25Q127 17 288 23V176H0Z','#f4e5c7') +
    fill('M38 24 157 21 87 176H0V99Z','#fff5ce') + fill('M175 20H201L133 176H109Z','#fff5ce') +
    line('M5 29l271-3M0 72l282-4M8 147l264-3','#d3b687',1.2) +
    fill('M65 124 135 93 236 128 158 166 130 162Z','#d4b47a') +
    fill('M220 89 288 80V170L232 175Z',paper,'#a4a992',1) +
    times(6, j => line(`M${226+j*2} ${100+j*12}l55-7`,'#afcbc2',1)) +
    `<g transform="translate(260 60) rotate(21)">
      ${fill('M0 0h10v81l-5 16-5-16Z', '#f6c26b',ink,1.2)}${line('M4 12v65',orange,3)}
      ${fill('M1 2h8v8H1Z',orange)}${line('M1 81h8M5 92v4',ink,2)}
    </g>` + line('M43 61q-31-17 9-29m-13-4 14 4-6 12',orange,2.2)
  u.screen(button('turn', svg('288 176', desk + cubeSketch(0, 'fixed') + '<g data-ex="blocks"></g>', 'ex-desktop') +
    `<span class="ex-twist">${icon('turn')}拧一下</span>`, 'ex-cube-key') +
    `<p class="ex-aside" data-ex="remark" role="status" aria-atomic="true"></p>`)
  let current = 0, target = 0
  u.put('blocks', cubeSketch(0, 'turning'))
  u.write('remark', '窗边的课桌上，搁着一只魔方。')
  return key => {
    if (key !== 'turn') return
    const from = current
    target++
    const left = (4 - target % 4) % 4, right = (left + 1) % 4
    u.animate(290, progress => {
      current = progress === 1 ? target : from + (target-from) * (1 - (1-progress)**3)
      u.put('blocks', cubeSketch(current, 'turning'))
    })
    u.put('remark', `最早想学编程，是因为想自己做游戏玩。<span class="ex-sr">顶层左面${cubeNames[left]}色，右面${cubeNames[right]}色。</span>`)
  }
}


const catalogue = {
  w1: {name:'新识职路，虚构答卷的去向', init:workbook, tabs:'切换查看身份',
    views:[['student','学生端',survey],['teacher','教师端',survey],['admin','管理端',survey]]},
  w2: {name:'高铁蜂窝接入偏好与断流对照', init:() => ({loss:5, second:11}), show:timeline},
  w4: {name:'PrismAgent，比较两个数量条件', init:() => ({strict:false}), show:comparison},
  model: {name:'数学建模馆', tabs:'选择研究', init:() => ({fidelity:250, near:true, delay:1, action:15}),
    views:[['penguin','企鹅声学',acoustics],['valley','灾害链',disaster]]},
  algo: {name:'三道算法题的改写样例', tabs:'选择算法题', init:() => ({mask:0, limit:60, cameras:15, prefix:4, step:0}),
    views:[['market','夜市选摊',market],['speed','匀速测速',speed],['lights','字符重排',reordering]]},
  flip: {name:'高三倒计时牌', init:() => ({back:false}), show:calendar},
  tree: {name:'机房白板，深度优先搜索的剪枝练习', init:() => ({stage:0}), show:search},
  cube: {name:'课桌上的魔方', init:() => ({}), show:desk}
}

// Pure functions are available to the offline Node checks, never attached to the reader.
if (typeof window === 'undefined' && typeof module === 'object') {
  module.exports = {workbook, submit, nextEdition, serviceWindow, distances, margin, visit, bestRoute,
    checkRoad, alignLights, matches, qualifies, cubeSketch, decisionTree}
  return
}
const B = window.Bay || (window.Bay = {})
const memory = new Map()
// The sill and the interactive sheet read the same frozen comparison.
// Only the suggested switching cost changes, never the street's train speed.
const examples = new Map([5,8,9].map(n => [n,serviceWindow(n)]))
const experiment = () => examples.get(memory.get('w2')?.loss) || examples.get(5)
let active = null

function mount(el, id, options = {}) {
  if (!el?.replaceChildren) throw new TypeError('需要放置互动的容器')
  if (!Object.hasOwn(catalogue, id)) throw new RangeError('未知的互动编号')
  active?.dispose()
  options = options || {}
  const spec = catalogue[id], views = spec.views
  const s = (!options.reset && memory.get(id)) || {tab:0, ...spec.init()}
  if (id === 'w2' && !options.reset && (options.fromStreet || !memory.has(id)) && B.Street?.sample?.second) s.second = B.Street.sample.second
  // Reopen the last reading example in this tab only. The three desk toys always reset.
  if (['w1','w2','w4','model','algo'].includes(id)) memory.set(id,s)
  if (views && options.view != null) {
    const index = views.findIndex(([name], i) => options.view === name || options.view === i)
    if (index >= 0) s.tab = index
  }
  const motion = B.limited || window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const reduced = () => !!(options.reduced || B.settings?.reduced || motion?.matches)
  const root = document.createElement('section')
  root.className = 'ex-book ex-' + id + (reduced() ? ' ex-still' : '')
  root.setAttribute('aria-label', spec.name)
  const tabs = views ? choices(spec.tabs, 'view', views.map(([,name],i) => [i,name]), 'ex-tabs') : ''
  const foot = id === 'algo' ? note('三组数据均为重写样例，只演示题目中的局部思路。') : ''
  root.innerHTML = `<div class="ex-leaf">${tabs}${slot('screen','ex-screen')}${foot}</div>`
  el.replaceChildren(root)
  const abort = new AbortController(), cache = new Map()
  const get = name => root.querySelector('[data-ex="' + name + '"]')
  let handle, frame = 0, ended = false
  function put(name, markup) {
    if (cache.get(name) === markup) return
    get(name).innerHTML = markup
    cache.set(name, markup)
  }
  function write(name, value) {
    const node = get(name)
    if (node.textContent !== value) node.textContent = value
  }
  function slide(name, n, label) {
    const node = get(name)
    if (Number(node.value) !== n) node.value = n
    node.setAttribute('aria-valuetext', label)
    write(name + '-value', label)
  }
  function animate(duration, draw) {
    if (frame) { window.cancelAnimationFrame(frame); frame = 0 }
    if (reduced() || !window.requestAnimationFrame) { draw(1); return }
    const start = performance.now()
    const tick = now => {
      if (ended) return
      const t = reduced() ? 1 : Math.max(0, Math.min(1, (now-start)/duration))
      draw(t)
      frame = t < 1 ? window.requestAnimationFrame(tick) : 0
    }
    frame = window.requestAnimationFrame(tick)
  }
  function tab(index, focus) {
    s.tab = index
    cache.clear()
    if (views) {
      views.forEach((_,i) => ui.press('view'+i, i === index))
      get('screen').setAttribute('role','group')
      get('screen').setAttribute('aria-label', views[index][1])
    }
    handle = (views ? views[index][2] : spec.show)(ui, s)
    if (focus !== false && views) ui.focus(focus || 'view' + index)
  }
  const ui = {
    get, put, write, slide, animate, tab,
    focus:name => get(name)?.focus({preventScroll:true}),
    screen:html => { get('screen').innerHTML = html },
    press:(name, on) => get(name).setAttribute('aria-pressed', String(on)),
    show:(name, on) => { get(name).hidden = !on },
    answer:(sentence, hint) => put('answer', `<p>${sentence}</p>${hint ? `<small>${hint}</small>` : ''}`)
  }
  const listen = (type, fn) => root.addEventListener(type, fn, {signal:abort.signal})
  listen('click', e => {
    const b = e.target.closest('button')
    if (!b || !root.contains(b) || b.disabled || b.closest('[hidden]')) return
    const key = b.dataset.ex
    if (!key) return
    root.classList.toggle('ex-still', reduced())
    if (views && /^view[0-2]$/.test(key)) {
      const index = Number(key.at(-1))
      if (index !== s.tab && views[index]) tab(index)
    } else handle(key)
  })
  listen('input', e => {
    const node = e.target
    if (node.type === 'range' && node.dataset.ex) {
      root.classList.toggle('ex-still', reduced())
      handle(node.dataset.ex, Number(node.value))
    }
  })
  listen('keydown', e => {
    if (e.target.type === 'range' && /^(Arrow(Up|Right|Down|Left)|Home|End|PageUp|PageDown)$/.test(e.key)) e.stopPropagation()
  })
  function dispose() {
    if (ended) return
    ended = true
    abort.abort()
    if (frame) window.cancelAnimationFrame(frame)
    root.remove()
    if (active === api) active = null
  }
  const api = {dispose}
  active = api
  try { tab(s.tab, false) } catch (error) { dispose(); throw error }
  return api
}
B.Exhibits = {mount, experiment, dispose() { active?.dispose() }}
})()

