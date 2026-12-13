// Same offline exercise for the extension and the shareable HTML preview.
function decisionExample(container,options={}){
  const before='先做一个独立网站，把聊天记录复制进去整理。';
  const after='先做 dsh 插件，直接在对话里记笔记。网站暂缓。';
  const glyph=(name,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+({
    note:'<rect x="5" y="3" width="15" height="18" rx="3"/><path d="M3 8h4m-4 4h4m-4 4h4m4-8h5m-5 4h4"/>',
    chat:'<path d="M4 16a9 9 0 1 1 4 4l-5 1 1-5Z"/><path d="M8 10h8m-8 4h5"/>',
    done:'<path d="m5 12 4 4L19 6"/>',
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
    pen:'<path d="m15 5 4 4M4 20l4-1L21 6l-3-3L5 16l-1 4ZM13 20h8"/>',
    back:'<path d="m9 5-5 5 5 5m-5-5h10a5 5 0 1 1 0 10h-2"/>',
    source:'<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 1 0 7 7l2-2"/>',
    mark:'<path d="M5 7v3c0 6 7 1 7 7m7-10v3c0 6-7 1-7 7"/><circle cx="5" cy="5" r="2.6"/><circle cx="19" cy="5" r="2.6"/><circle cx="12" cy="19" r="2.6"/>'
  })[name]+'</svg>';
  const state=options.state||{};
  const history=state.history||[];
  let saved=state.saved||'',editing=!!state.editing,showing=false;
  const local=options.standalone;
  container.innerHTML='<section class="gb-story">'+
    (local?'<div class="gb-story-brand">'+glyph('mark',24)+' GitBrain <span>交互示例</span></div>':'')+
    '<div class="gb-scene">'+
      '<header><div class="gb-small">'+(local?'离线体验':'交互示例')+'</div>'+
      '<h1>把聊天里的新决定记下来</h1>'+
      '<p>你们原本打算做网站，刚刚改了主意。把旧计划换成今天的决定，看看笔记怎么变。</p></header>'+
      '<div class="gb-scenes">'+
        '<section class="gb-discuss"><h2>'+glyph('chat')+'小组讨论 <small>虚构示例</small></h2>'+
          '<div class="gb-moment" data-turn="old"><b>昨天</b><p>'+before+'</p></div>'+
          '<div class="gb-moment" data-turn="new"><b>今天</b><p>'+after+'</p>'+
            '<button type="button" class="gb-take" data-example="update">用这句更新笔记 '+glyph('arrow',17)+'</button>'+
          '</div></section>'+
        '<section class="gb-notes"><h2>'+glyph('note')+'我的笔记</h2>'+
          '<div class="gb-paper"><div class="gb-paper-top"><strong>第一版做什么？</strong><small aria-live="polite"></small></div>'+
          '<p class="gb-previous"></p><div class="gb-new-line"><label>修改后<textarea aria-label="笔记内容" maxlength="500" rows="3"></textarea></label></div>'+
          '<div class="gb-outcome"></div><div class="gb-actions-row"></div>'+
          '</div></section>'+
      '</div><footer>'+(local?'示例修改只在当前页面有效，不影响小组文件。':'<button type="button" data-example="own">开始写我的笔记 '+glyph('arrow',15)+'</button>')+'</footer>'+
    '</div></section>';
  const get=s=>container.querySelector(s);
  const input=get('textarea'),panel=get('.gb-paper'),action=get('.gb-take');
  input.value=state.draft??after;
  function persistState(){
    Object.assign(state,{saved,history,editing,draft:input.value});
    options.changed?.()
  }
  const button=(cmd,label,k='',style='')=>'<button class="'+style+'" type="button" data-example="'+cmd+'">'+(k?glyph(k,16):'')+label+'</button>';
  function refresh(){
    const previous=get('.gb-previous');
    previous.textContent=saved||before;
    panel.classList.toggle('editing',editing);
    panel.classList.toggle('done',!!saved&&!editing);
    get('.gb-new-line').hidden=!editing;
    get('.gb-paper-top small').textContent=editing?'还没保存':saved?'已更新':'昨天记下的';
    action.disabled=editing||!!saved;
    action.innerHTML=editing?glyph('pen',16)+' 正在编辑':saved?glyph('done',16)+' 已记到笔记':'用这句更新笔记 '+glyph('arrow',17);
    get('.gb-actions-row').innerHTML=editing?button('cancel','取消')+button('save','保存修改','done','gb-save'):
      button('source',showing?'收起出处':'查看出处','source')+(saved?button('edit','编辑','pen')+button('undo','撤销','back'):'');
    get('.gb-outcome').textContent=showing?'来自小组讨论 · '+(saved?'今天':'昨天'):'';
    for(const el of container.querySelectorAll('[data-turn]'))el.classList.toggle('linked',showing&&el.dataset.turn===(saved?'new':'old'));
    if(editing)get('[data-example=save]').disabled=!input.value.trim()||input.value.trim()===(saved||before);
    persistState()
  }
  input.oninput=()=>{get('[data-example=save]').disabled=!input.value.trim()||input.value.trim()===(saved||before);persistState()};
  container.onclick=e=>{
    const cmd=e.target.closest('[data-example]')?.dataset.example;
    if(!cmd)return;
    if(cmd==='own')return options.start?.();
    if(cmd==='source')showing=!showing;
    else {
      showing=false;
      if(cmd==='edit'||cmd==='update'){
        input.value=cmd==='edit'?saved:after;editing=true
      }
      if(cmd==='save'){if(!input.value.trim())return;history.push(saved);saved=input.value.trim();editing=false}
      if(cmd==='cancel')editing=false;
      if(cmd==='undo'){saved=history.pop()||'';input.value=saved||after;editing=false}
    }
    refresh();
    if(editing){input.focus({preventScroll:true});input.setSelectionRange(input.value.length,input.value.length)}
    if(cmd==='source'&&showing)get('.linked').scrollIntoView({block:'nearest'});
    if(cmd==='update'||cmd==='edit'||cmd==='save')panel.scrollIntoView({block:'nearest'})
  };
  container.onkeydown=e=>{
    if(e.key==='Escape'&&editing&&!e.isComposing){e.preventDefault();e.stopPropagation();editing=false;refresh();action.focus({preventScroll:true})}
  };
  refresh()
}
