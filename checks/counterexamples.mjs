// Reproducible counterexamples to three proposed shortcuts, independent of any product.
import assert from 'node:assert/strict';

const target = {id:'b', text:'第二次抽红球'};
const other = {...target, id:'d'};
const added = {id:'a',text:'其他内容'};
const scenes = {
  原样:[target,other], 前插:[added,target,other], 重排:[other,target],
  修改:[{id:'b',text:'第二次抽蓝球'},other], 删除:[other],
  丢标识:[{text:target.text},other]
};
const locate = rows => {
  const hits = rows.filter(r=>r.text === target.text);
  const exact = hits.find(r=>r.id === target.id);
  return [hits[0]?.id ?? '-', hits.length===1 ? hits[0].id : '-', exact?.id ?? '-'];
};
const results = Object.fromEntries(Object.entries(scenes).map(([k,v])=>[k,locate(v)]));
console.table(results);
assert.deepEqual(Object.values(results).map(r=>r[2]), ['b','b','b','-','-','-']);
assert.equal(results.重排[0], 'd');
assert.deepEqual(results.删除, ['d','d','-']);
assert.deepEqual(results.修改, ['d','d','-']);

// Model only the length limits documented in C06. No external code or network.
const turns = Array.from({length:6}, (_,i)=>({
  question:i===0?'预算 5000':i===5?'改成 800':'继续',
  answer:i===3?'甲'.repeat(300)+'仅限往年':'回答'
}));
const excerpt = turns.slice(0,5).map(t=>[t.question.slice(0,200),t.answer.slice(0,300)]).flat().join(' ');
assert.ok(excerpt.includes('5000') && !excerpt.includes('800') && !excerpt.includes('仅限'));
console.log('模拟摘要缺少第六轮和答复末尾限定。');

// Fixed truth labels, conditional on the author linking the relevant paragraphs.
const paragraphs = {divisor:'除数为 8',logit:'送入 softmax 的该项是 2',control:'对照例仍用 dₖ = 64',appendix:'dₖ = 64 时的推导见附录'};
const value = keyDim => [Math.sqrt(keyDim),16/Math.sqrt(keyDim)];
assert.deepEqual(value(64), [8,2]);
assert.deepEqual(value(16), [4,4]);
const truth = ['divisor','logit'];
const matches = Object.keys(paragraphs).filter(k=>paragraphs[k].includes('dₖ = 64'));
assert.deepEqual(matches, ['control','appendix']);
function score(found) {
  return {missed:truth.filter(x=>!found.includes(x)).length,extra:found.filter(x=>!truth.includes(x)).length};
}
const scores = [matches,['divisor'],truth,[...truth,'control']].map(score);
console.table(scores);
assert.deepEqual(scores, [{missed:2, extra:2},{missed:1,extra:0},{missed:0,extra:0},{missed:0,extra:1}]);
console.log('以上只检验合成反例，不测用户、模型或真实产品。');
