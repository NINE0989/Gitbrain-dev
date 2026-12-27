export type Anchor = { quote: string; before: string; after: string }
export type Answer = { question: string; answer: string; mode: string }
export type Entry = Anchor & Answer & { id: string; path: string; parent?: string; folded?: boolean }
export type Box = { x: number; y: number; width: number; height: number }
export const uid = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16)
export const short = (s: string, n = 19) => (s.length > n ? s.slice(0, n) + '…' : s)

export function anchor(text: string, start: number, quote: string): Anchor {
  return {
    quote,
    before: text.slice(Math.max(start - 22, 0), start),
    after: text.slice(start + quote.length, start + quote.length + 22)
  }
}

// Refuse a tie even if one occurrence is closer to the original offset.
export function locate(text: string, ref: Anchor) {
  const { quote, before, after } = ref
  if (!quote) return -1
  let at = -1,
    best = -1
  for (let i = text.indexOf(quote); i >= 0; i = text.indexOf(quote, i + 1)) {
    let score = 0
    for (let j = 1; j <= before.length && text[i - j] === before.at(-j); j++) score++
    for (let j = 0; j < after.length && text[i + quote.length + j] === after[j]; j++) score++
    if (score > best) {
      best = score
      at = i
    } else if (score === best) at = -1
  }
  return best === 0 && quote.length < 7 && (before || after) ? -1 : at
}

export function place(origin: Box, others: Box[], height: number, width = 386): Box {
  const x = Math.round(origin.x + origin.width + 112)
  let y = Math.round(origin.y + origin.height / 2 - height / 2)
  for (const v of [...others].sort((a, b) => a.y - b.y)) {
    if (x + width + 24 > v.x && x - 24 < v.x + v.width && y + height + 32 > v.y && y - 32 < v.y + v.height)
      y = Math.ceil(v.y + v.height + 42)
  }
  return { x, y, width, height }
}

export function newPath(title: string, ext: 'md' | 'canvas', exists: (path: string) => boolean) {
  if (
    !title.trim() ||
    /[\\/:*?"<>|\[\]#^\r\n]/.test(title) ||
    /^\.|\.$/.test(title.trim()) ||
    title.length > 70
  )
    throw Error('请用 1 至 70 字的普通标题，去掉路径、点号前后缀和特殊符号。')
  let name = title.trim()
  for (let i = 2; exists(name + '.' + ext); i++) name = title.trim() + ' ' + i
  return name + '.' + ext
}

function terms(s: string) {
  const set = new Set<string>()
  for (const w of s.toLowerCase().match(/[\p{Script=Han}]+|[a-z0-9]{2,}/gu) ?? []) {
    if (/^[a-z0-9]/.test(w)) set.add(w)
    else for (let i = 1; i < w.length; i++) set.add(w.slice(i - 1, i + 1))
  }
  return set
}
export function matcher(ref: Anchor, answer: string) {
  const query = terms(ref.quote + ' ' + answer + ' ' + ref.before + ' ' + ref.after)
  return (title: string, body: string) => {
    const exact = body.includes(ref.quote) || title.includes(ref.quote)
    const words = terms(title + ' ' + body)
    const hits = [...query].filter((t) => words.has(t))
    const points = hits.reduce((n, w) => n + (title.includes(w) ? 5 : 1) + (ref.quote.includes(w) ? 4 : 0), 0)
    const titleHit = hits.some((w) => title.includes(w))
    const snippet = body
      .split('\n')
      .find((line) => !/^([#\[!]|https?:)/.test(line) && hits.some((w) => line.includes(w)))
    const reason = exact
      ? '原文含「' + short(ref.quote, 12) + '」'
      : snippet
        ? short(snippet, 29)
        : titleHit
          ? '标题与选文相关'
          : '正文有相同用词'
    return { score: (exact ? 80 : 0) + points, reason }
  }
}

export function example(quote: string): [string, string] {
  const items: [RegExp, string, string][] = [
    [
      /美德|稀释|兑酒/,
      '为什么会想到兑酒？',
      '《节制》的美德图像里，兑水可以用来表现适度饮酒。要把这层含义放到韦特的牌里，还需要核对作者的文字。'
    ],
    [
      /婚礼|恋人|转化/,
      '变化从哪一步开始？',
      '把「恋人」和「艺术」放在一起看。前者分立的两个人物，在后者中合成了一体。'
    ],
    [
      /水与火|克劳利|炼金|釜|艺术/,
      '水和火为什么会进入同一口釜？',
      '克劳利让水与火在釜中相遇。火能使水蒸发，水也能熄灭火。炼金术里的「转化」可以从这里读起。'
    ],
    [
      /精华|酒|韦特|调和/,
      '韦特有没有说，一杯是水，一杯是酒？',
      '韦特称杯中之物为「生命的精华」，没有指明水和酒。兑水的解释可以沿节制美德的图像继续查证。再和克劳利的炼金术对读，看看两幅画里液体的去向。'
    ],
    [
      /星星|水流|杯|脚/,
      '水的去向有什么不同？',
      '沿着水流看终点。节制牌有另一只杯子接水，星星牌的水一股落入池里，一股流向岸边。'
    ]
  ]
  const hit = items.find(([test]) => test.test(quote))
  return hit
    ? [hit[1], hit[2]]
    : [
        '如何核对这段话？',
        '试着把「' +
          short(quote, 40) +
          '」分成画面中可观察的细节与自己的判断，再从库里找一篇有不同解释的笔记。'
      ]
}

export function digest(rows: { title: string; text: string }[]) {
  const excerpts = rows.map(
    (r) =>
      '**' +
      r.title +
      '**\n\n' +
      short(r.text.split('\n').find((l) => l.trim() && !/^(#|\[|!|\*)/.test(l)) || r.text, 130)
  )
  const all = rows.map((r) => r.text).join('\n')
  const lead =
    /韦特/.test(all) && /克劳利/.test(all)
      ? '沿着液体的去向看，韦特让另一只杯子接住细流，克劳利让水火进入同一口釜。我把前者读作调和，后者读作转化。\n\n'
      : ''
  return lead + excerpts.join('\n\n')
}

export function paragraph(text: string, start: number, quote: string) {
  if (start < 0 || text.slice(start, start + quote.length) !== quote || quote.includes('\n\n')) return ''
  const from = text.lastIndexOf('\n\n', start)
  const to = text.indexOf('\n\n', start + quote.length)
  const body = text.slice(from < 0 ? 0 : from + 2, to < 0 ? undefined : to).trim()
  return body === quote || body.length > 1800 ? '' : body
}
