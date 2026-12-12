// This guided reading uses the topic and actions from the proposal. No model or persisted notebook.
let demoState;
function exercise(){
 const host=$('tour');
 const original='缩放点积注意力根据查询和键计算权重。';
 const examples=[
  ['为什么要缩放？','先把点积除以 √dₖ。维度较大时，这有助于避免过大的点积让 softmax 落入梯度很小的区域。','把查询与各键的点积除以 √dₖ'],
  ['softmax 做什么？','它把每个查询对应的一行分数转成权重，再用这些权重对值向量加权求和。','用 softmax 得到权重，再对值向量加权求和']
 ];
 let {stage=0,answer=0,chosen=[false,false],draft='',accepted=false,history=false}=demoState||{};
 const remember=()=>{demoState={stage,answer,chosen,draft,accepted,history}};
 host.oninput=e=>{if(e.target.id==='draft'){draft=e.target.value;remember()}};

 function draw(){
  remember();
  const cap=['第 7 页 · 划词解释','第 9 页 · 探索分支','第 8 页 · 审核补丁','第 10 页 · 版本回看'][stage];
  const button=(act,name,primary=false)=>'<button data-case="'+act+'"'+(primary?' class="primary"':'')+'>'+name+'</button>';
  const note=accepted?esc(draft):'<mark>缩放点积注意力</mark>根据查询和键计算权重。';
  let inner='';
  if(stage===0)inner='<p>选中高亮术语。只想读懂这一句，也可以在解释后直接收起。</p>'+button('ask','查看解释',true);
  if(stage===1)inner='<p><b>解释</b>　可以把查询 Q 理解为要找的内容，键 K 用于匹配，值 V 提供要汇总的信息。</p><p class="hint">同一个问题的两条追问 · 点选查看各自的回答</p><div class="row">'+examples.map(([q],i)=>'<button data-case="branch'+i+'" aria-pressed="'+(answer===i)+'">'+q+'</button>').join('')+'</div><div class="response">'+examples[answer][1]+'</div><p class="hint">研究建议 · 选择哪些片段可以参与本次改写，回答不会自动进入正文。</p>'+examples.map((a,i)=>'<label><input type="checkbox" data-chip="'+i+'" '+(chosen[i]?'checked':'')+'>'+a[2]+'</label>').join('')+'<div class="row">'+button('propose','选定原句，查看提案',true)+button('reset','收起解释')+'</div><small id="tip" role="status"></small>';
  if(stage===2)inner='<p class="hint">研究建议 · 从解释术语扩大到改写本句，需明确选择。现在仍是 v3。</p><div class="removed">− 原句　<del>'+original+'</del></div><label for="draft">＋ 可修改的建议</label><textarea id="draft" rows="3" maxlength="1000">'+esc(draft)+'</textarea><div class="row">'+button('accept','接受，写成 v4',true)+button('reject','拒绝，保留 v3')+button('ask','返回选材')+'</div><small id="tip" role="status"></small>';
  if(stage===3)inner=(accepted?'<p><b>已接受</b>　这次确认才生成 v4。</p>'+button('trace','查看 v4 来源',true):'<p><b>已拒绝</b>　原笔记仍是 v3，没有新增版本。</p>'+button('ask','重新查看两条追问',true))+' '+button('reset','从头演示')+(history?'<div class="response"><b>v3 → v4</b>　'+original+'<br>选用的追问　'+examples.filter((a,i)=>chosen[i]).map(a=>a[0]).join('、')+'<br>由学习者确认。问答能解释怎么写成，公式仍须到 <a href="#E26">论文原文</a> 核对。</div>':'');
  host.innerHTML='<section class="path exercise"><div class="eyebrow">开题路径复现　 /　'+cap+'</div><p class="hint">学习主题和关键操作来自开题。以下笔记与回答为演示拟写，只在当前页面保留，刷新清空。</p><div class="paper"><small>Transformer 学习笔记　·　'+(accepted?'v4':'v3')+'</small><div>'+note+'</div></div>'+inner+'</section>';
 }
 host.onchange=e=>{if(e.target.dataset.chip!=null)chosen[+e.target.dataset.chip]=e.target.checked};
 host.onclick=e=>{
   const a=e.target.dataset.case;if(!a)return;
   if(a==='reset'){stage=0;chosen=[false,false];answer=0;draft='';history=accepted=false}
   if(a==='ask')stage=1;
   if(a.startsWith('branch'))answer=+a.slice(-1);
   if(a==='propose'){
     if(!chosen.some(Boolean)){$('tip').textContent='请选择片段，或收起解释。';return}
     draft='缩放点积注意力'+(chosen[0]?'先把查询与各键的点积除以 √dₖ':'先计算经缩放的分数')+(chosen[1]?'，用 softmax 得到权重，再对值向量加权求和。':'，再计算权重。');
     stage=2
   }
   if(a==='accept'){
     draft=$('draft').value.trim();
     if(!draft||draft===original){$('tip').textContent='空白或没有变化的提案不能生成版本。';return}
     accepted=true;stage=3
   }
   if(a==='reject'){accepted=false;stage=3}
   if(a==='trace')history=true;
   draw();
   const focus=host.querySelector(a.startsWith('branch')?'[data-case="'+a+'"]':a==='trace'?'.response':'button');
   if(focus){focus.tabIndex=0;focus.focus({preventScroll:true})}
 };
 draw()
}
