import {test,expect,type Page} from '@playwright/test'

async function generate(page:Page,delta:string) {
  await page.route('**/api/assist',route=>route.fulfill({
    contentType:'application/x-ndjson',body:JSON.stringify({delta})+'\n{"done":true}\n'
  }))
  await page.goto('/')
  await page.getByLabel('开启话题').fill('公式和编号')
  await page.getByLabel('开启话题').press('Enter')
  const body=page.getByLabel('文稿正文')
  await expect(body).toBeVisible()
  await expect(page.getByLabel('停止写入')).toHaveCount(0)
  return body
}

test('model lists, heading levels and formula delimiters survive export and reload',async({page})=>{
  const body=await generate(page,[
    '## 直观理解','', '1.第一步','2、第二步','3．第三步','',
    '### 1. 单独的章节','', '值为 $x_1^2$，另有 \\(\\phi_i\\)。','',
    '\\[','p(x_1,\\dots,x_T)=\\prod_{t=1}^T p(x_t)','\\]','',
    '$$\\frac{a_1}{b_2}$$','','```txt','1.代码','2.代码','$y$','```','','版本 1.2'
  ].join('\n'))
  await expect(body.locator('ol > li')).toHaveCount(3)
  await expect(body.locator('h3')).toHaveText('1. 单独的章节')
  await expect(body.locator('.math-view .katex')).toHaveCount(4)
  await expect(body.locator('.math-block')).toHaveCount(2)
  await expect(body.locator('pre')).toContainText('1.代码')
  await expect(body.locator('pre .katex')).toHaveCount(0)
  await page.getByLabel('Markdown 源码').click()
  const value=await page.getByLabel('Markdown 正文').inputValue()
  for (const item of ['1. 第一步','2. 第二步','3. 第三步','$$\\frac{a_1}{b_2}$$','\\(\\phi_i\\)','\\prod_{t=1}^T','版本 1.2'])
    expect(value).toContain(item)
  await page.getByRole('button',{name:'保存',exact:true}).click()
  await expect(page.getByLabel('版本历史')).toContainText('v2')
  await page.reload()
  await expect(body.locator('.katex')).toHaveCount(4)
})

test('cursor reveals syntax, formula is editable and invalid math stays readable',async({page})=>{
  const body=await generate(page,'## 标题\n\n文字 **重点** 与 `代码`，以及 $x^2$。\n\n$\\invalidCommand{x}$')
  await body.locator('h2').click()
  await expect(body.locator('h2')).toHaveAttribute('data-marker','##')
  await body.locator('strong').click()
  await expect(body.locator('.md-delimiter')).toHaveCount(2)
  await expect(body.locator('.md-delimiter').first()).toHaveAttribute('data-token','**')
  await body.locator('code').click()
  await expect(body.locator('.md-delimiter').first()).toHaveAttribute('data-token','`')
  await expect(body.locator('.math-invalid')).toHaveText('$\\invalidCommand{x}$')
  await body.locator('.katex').first().click()
  await expect(body.locator('.math-source')).toHaveText('$x^2$')
  await page.keyboard.insertText('+1')
  await page.getByLabel('文稿标题').focus()
  await expect(body.locator('.math-view .katex')).toHaveCount(1)
  await page.getByLabel('Markdown 源码').click()
  await expect(page.getByLabel('Markdown 正文')).toHaveValue(/\$x\^2\+1\$/)
})

test('legacy bracket math renders without rewriting ordinary parentheses or code',async({page})=>{
  await page.goto('/#demo')
  await page.getByLabel('Markdown 源码').click()
  const source='模型 AR(p)，参数 (\\phi_i)。\n\n[\ny_t=\\sum_i x_i\n]\n\n`$x$`\n\n$$x_1 + 2$$'
  await page.getByLabel('Markdown 正文').fill(source)
  await page.getByLabel('Markdown 源码').click()
  const body=page.getByLabel('文稿正文')
  await expect(body.locator('.katex')).toHaveCount(3)
  await expect(body).toContainText('AR(p)')
  await page.getByLabel('Markdown 源码').click()
  await expect(page.getByLabel('Markdown 正文')).toHaveValue(source)
})
