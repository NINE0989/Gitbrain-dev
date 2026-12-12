// A frame is a design specification. The diagram locates the active region within a notebook.
const frameAreas={
 '登录卡':[125,61,150,84],'文稿列表':[10,31,102,147],'正文':[112,32,199,145],
 '划词浮窗':[108,70,171,84],'问题栏':[274,30,118,150],'取材抽屉':[91,116,300,64],
 '目标选择':[112,73,191,54],'内联审核':[110,61,190,94],'冲突对照':[90,42,296,125],
 '版本栏':[9,86,160,94],'导出预览':[164,32,223,146],'页边复核':[271,30,119,150],
 '探索分栏':[90,30,301,68],'宿主侧栏':[252,30,139,150]
};
const frameExamples={
 P01:'进入我的笔记',P02:'新建笔记　粘贴已有笔记',P03:'本机已存 · 尚未同步',P04:'仅选中 7 字　带上本段',P05:'继续追问　改写这句　收起',P06:'缩放 › 解释 1',P07:'已勾选 2 / 4　查看发送内容',P08:'扩大到本句　段后追加',P09:'− 原句　＋ 建议文字',P10:'当时 v3　当前 v4　我的提案',P11:'为何这样写 · 示例 v4',P12:'正式稿 · 当前版本　复制正文',P13:'这段依赖什么',P14:'2 段待核对',P15:'移到回收站',P16:'解释 1　→　缩放 ／ softmax',P17:'比较版本　新建副本',P18:'仅传这两条',P19:'不带历史问答',P20:'试算　另设　替换　撤下',P21:'原身份登录后继续',P22:'请减少 1 个字符',P23:'服务器　草稿 A　草稿 B',P24:'本机也未保存',P25:'选词 ＋ 所在段',P26:'生成中　停止',P27:'检查上次请求',P28:'将带入 2 轮',P29:'换个问法　再生成',P30:'□ 勾选后才用于写作',P31:'分情况采用　暂缓',P32:'将发送 2 条　未采用 2 条',P33:'＋ 在此段后新增',P34:'附一处依据',P35:'没有可用文字',P36:'稍后　拒绝',P37:'已写入 v4　查看来源',P38:'有 1 条材料已撤回',P39:'原段已删除　重选',P40:'写作来源　资料依据',P41:'恢复 v1 → 新建 v5',P42:'尚未复制　全选',P43:'依据已更新',P44:'新回答 1',P45:'回答 1 / 回答 2',P46:'本机 v3　已同步 v4'
};
function wire(n){
 const zone=n.body.split('　')[1].split(' · ')[0], [x,y,w,h]=frameAreas[zone];
 const text=frameExamples[n.id],size=Math.min(12,(w-12)/text.length);
 const cx=x+w/2,cy=y+h/2;
 return '<div class="wire"><small>位置示意　·　'+zone+'　/　研究建议</small><svg viewBox="0 0 400 190" role="img" aria-label="'+zone+' '+text+'"><rect x="3" y="4" width="394" height="182" rx="6" fill="#fff" stroke="#bccce0"/><path d="M5 25H395 M84 25V184 M313 25V184" fill="none" stroke="#d1deef"/><path d="M14 15H60 M101 15H191 M338 15H383 M16 42H68 M16 58H58 M16 74H68 M16 90H55 M326 43H383 M326 58H389 M326 78H365 M326 89H372 M110 45H200 M110 68H288 M110 80H275 M110 92H250 M110 120H286 M110 132H275 M110 144H214" stroke="#dee6f1" stroke-width="5" stroke-linecap="round"/><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="6" fill="#e0f2ef" stroke="#12806f" stroke-width="1.5"/><text x="'+cx+'" y="'+(cy-6)+'" font-size="11" font-weight="650" text-anchor="middle" fill="#115c55">'+zone+'</text><text x="'+cx+'" y="'+(cy+12)+'" font-size="'+size+'" text-anchor="middle" fill="#194449">'+text+'</text></svg></div>'
}
const reasonText={
 E04:'参与者既有手工转移总结的困难，也有人认为切换已足够。两种意见都要进入比较。',
 E81:'多收集不保证多整理。要把判断成本和最后成稿质量单独测量。',
 D46:'与单条直达比较，只有新增一步减少漏项，才值得保留常用入口。',
 F07:'这项增量最值得质疑。先测试单条直达，第二句才展开取材区。把核对请求、撤销和次日找回一起计时。',
 F08:'先选中术语用于理解。允许模型看一段，不代表允许它替换这一段。',
 F09:'只有本人确认且服务校验通过才能写。点击过确认、收到成功回执和内容正确是不同判断。',
 F10:'目标过期、材料撤回和结果未知三者的退路不同。不能统一显示为重试。',
 F11:'查到谁先说过这句话，与确认资料能支持它，要用不同入口。',
 F14:'只检查已建立的关联，核对完两条不能证明全文没有遗漏。'
};
function chips(ids,why=''){
 return '<div class="rel">'+ids.map(id=>'<button data-go="'+id+'" title="'+esc(byId.get(id).title)+'"><b class="code" style="--c:'+color(id)+'">'+id+'</b>'+esc(why||short(id))+'</button>').join('')+'</div>'
}
function scope(n){
 const f=n.id[0]==='F'?n.id:n.refs.find(id=>id[0]==='F');
 if(f&&['F','P'].includes(n.id[0])){
   const row=originOf(f);
   return '<div class="scope"><b>'+(n.id[0]==='P'?'本轮界面建议 · 关联 <a href="#'+f+'">'+f+'</a>':'功能出处')+'</b>　'+esc(row[2])+'　'+esc(row[3])+' <a href="#S06">核对原案</a></div>'
 }
 return ''
}
function article(n,isPin=false){
 const badge=n.routes.length?'待画界面 · '+state(n):state(n);
 const paths=n.routes.length?'<h3>点一个动作，沿虚线走到下一帧</h3><div class="dest">'+n.routes.map(r=>'<button data-go="'+r.to+'">'+esc(r.label)+' → '+r.to+'</button>').join('')+'</div>':'';
 const frames=down.get(n.id).filter(id=>id[0]==='P');
 const others=down.get(n.id).filter(id=>id[0]!=='P');
 const incoming=incomingRoutes.get(n.id);
 const jumps={D00:['D82','D80','S06','R03'],D80:['D87','D88','D89','D90'],S01:['K01','S06','T13'],D82:['P04','P06','P09','P11'],S06:['S01','T13'],D87:['D45','D46','T11'],T13:['K05','P03','P06','P37','T14','R03'],D91:['P45','P46','T14'],C01:['C12','C13','C14','D81'],P45:['T14'],P46:['T14'],F07:['D87','E81','T11'],F09:['K04','E85','T12']};
 const top='<div class="kick" style="--c:'+color(n.id)+'">'+n.id+'　/　'+kindShort[n.id[0]]+'　·　'+esc(badge)+'</div><h2>'+esc(n.title)+'</h2>';
 const summary=reasonText[n.id]?'<p class="scope">'+esc(reasonText[n.id])+'</p>':'';
 const preview=(jumps[n.id]?chips(jumps[n.id]):'')+(frames.length?'<h3>这项功能要画哪些状态</h3>'+chips(frames):'');
 const full=markdown(n.body.replace(/\n\n转场　[^\n]+/,'')).replace(/<p>(画面|交互|验收)　/g,'<p><b>$1</b>　');
 const table=n.id[0]==='F'?byId.get('T05').body.split('\n').filter(l=>l.startsWith('|')&&l.includes(n.id)):[];
 const checks=table.length?'<h3>对应的验收用例 · <a href="#T05">查看原表</a></h3>'+table.map(l=>{const [,num,task,result]=l.split('|');return '<p><b>'+num+'　'+esc(task)+'</b><br>'+esc(result)+'</p>'}).join(''):'';
 const related='<div class="toolbar"><button data-jump="basis">依据 '+n.refs.length+'</button><button data-jump="impact">影响 '+down.get(n.id).length+'</button>'+(incoming.length?'<button data-jump="prev">从哪进入 '+incoming.length+'</button>':'')+(isPin?'':'<button data-act="质询">质询</button>')+'</div>';
 return top+related+scope(n)+summary+preview+(n.routes.length?wire(n):'')+(n.id==='D82'&&!isPin?'<div id="tour"></div>':'')+paths+'<div class="article">'+full+'</div>'+checks+
 '<h3 data-place="basis">实线从哪里来 · '+n.refs.length+'</h3>'+chips(n.refs)+
 '<h3 data-place="impact">这项判断影响什么 · '+down.get(n.id).length+'</h3>'+chips(frames.concat(others))+
 (incoming.length?'<h3 data-place="prev">可以从哪些状态进入</h3>'+chips(incoming):'')+
 (isPin?'':'<div class="tools"><button class="primary" data-act="质询">提出质询</button><button data-act="补充">补充证据</button><button data-act="改稿">编辑提案</button><button data-act="评价">评价</button><button id="relate">关联另一节点</button></div><div id="notes"></div>')+
 '<small>底稿　'+esc(n.file)+'　·　'+n.revision+'</small>'
}
function showRecord(){
 const n=byId.get(selected);current=n;
 $('detail').hidden=false;$('app').classList.add('inspect');
 $('crumb').textContent=areas[pos[selected].i].name+' / '+selected;
 $('back').disabled=!historyStack.length;
 $('pin').textContent=pinned?'取消固定 '+pinned:'钉住对照';
 $('pinPanel').hidden=!pinned||pinned===selected;
 $('detail').classList.toggle('paired',!$('pinPanel').hidden);
 if(!$('pinPanel').hidden&&$('pinPanel').dataset.id!==pinned){
   $('pinPanel').innerHTML=article(byId.get(pinned),true);
   $('pinPanel').dataset.id=pinned;$('pinPanel').scrollTop=0
 }
 $('info').innerHTML=article(n);$('info').scrollTop=0;
 $('relate').onclick=beginLink;
 if(n.id==='D82')exercise();
 renderNotes()
}
function updateUrl(id){
 const hash=id?'#'+id:'#map';
 if(location.hash!==hash)try{history.replaceState(null,'',hash)}catch{location.hash=hash}
}
function openNode(id,fromHash=false){
 if(!byId.has(id))return;
 $('side').classList.remove('overlay');
 if(mobile())$('side').classList.add('hide');
 if(linkFrom&&id!==linkFrom){
   const from=linkFrom;linkFrom='';edges();
   if(byId.get(id).refs.includes(from))return toast('已有此依据。');
   edit('关联',byId.get(id));$('reason').value=from;$('reason').readOnly=true;
   $('why').textContent=from+' → '+id+'　如何支持、限制或反驳？';return
 }
 if($('detail').hidden)rootView=camera();
 else if(selected!==id){historyStack.push(camera());if(historyStack.length>70)historyStack.shift()}
 selected=id;hover='';
 if(filter==='route'&&!byId.get(id).routes.length)filter='all';
 showRecord();edges();recenter(id,fromHash);updateUrl(id)
}
function closeDetail(rewind=true){
 if($('detail').hidden)return;
 $('detail').hidden=true;$('app').classList.remove('inspect');$('detail').classList.remove('wide','paired');$('wide').textContent=mobile()?'展开':'加宽';$('side').classList.remove('overlay');pinned='';historyStack=[];linkFrom='';
 if(rewind&&rootView)restore(rootView);
 rootView=null;updateUrl(null);
}
function beginLink(){
 const from=selected,abort=!!linkFrom;
 closeDetail(false);selected=from;linkFrom=abort?'':from;recenter(from);edges();
 toast(abort?'已取消关联':'已选择 '+from+'，请单击目标节点。按 Esc 取消。')
}
$('pin').onclick=()=>{
 pinned=pinned?'':selected;
 $('pin').textContent=pinned?'取消固定 '+pinned:'钉住对照';
 $('pinPanel').hidden=true;$('detail').classList.remove('paired');
 edges();recenter(selected);
 if(pinned)toast('已固定 '+selected+'，点另一节点并排对照。')
};
$('wide').onclick=()=>{
 const wide=$('detail').classList.toggle('wide');$('wide').textContent=wide?'还原':mobile()?'展开':'加宽';recenter(selected,true)
};
$('back').onclick=()=>{
 const prev=historyStack.pop();if(!prev)return closeDetail();
 selected=prev.selected;showRecord();restore(prev);recenter(selected);$('info').scrollTop=prev.scroll;updateUrl(selected)
};
$('close').onclick=()=>closeDetail();
$('panes').addEventListener('click',e=>{
 const el=e.target.closest('[data-jump]');if(!el)return;
 const pane=el.closest('.pane');
 const goal=pane.querySelector('[data-place="'+el.dataset.jump+'"]');
 pane.scrollTop+=goal.getBoundingClientRect().top-pane.getBoundingClientRect().top-10
});
document.addEventListener('click',e=>{
 const anchor=e.target.closest('a[href^="#"]');
 if(!anchor)return;
 const id=anchor.hash.slice(1);if(!byId.has(id))return;
 e.preventDefault();$('log').close();openNode(id)
});
window.onhashchange=()=>{const id=location.hash.slice(1);if(byId.has(id))openNode(id,true);else closeDetail()};
