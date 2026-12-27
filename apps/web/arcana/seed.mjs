// Only the explicit /arcana.html entry loads sample material. The usual homepage
// must never create topics, store images or make requests on behalf of this demo.
import {dataset} from './data.mjs'
import star from './star.jpg?inline'
import temperance from './temperance.jpg?inline'

const plates={star,temperance}

async function generate({sources,docs,threads,links,topicLinks,decision}){
 const uuid=i=>'bf1417aa-d03f-40dc-a721-'+String(110000000000+i)
 const topic=uuid(0),entries={},versions=[],clock=Date.now()-3600000
 const docid=k=>{const i=docs.findIndex(d=>d.key===k);if(i<0)throw Error('Unknown '+k);return uuid(i)}
 const doc=k=>{const d=docs.find(x=>x.key===k);if(!d) throw Error(k);return d}
 const tid=k=>doc(k).side?docid(k):topic
 const ref=([k,n])=>({label:doc(k).title,node:docid(k),text:doc(k).parts[n][1],revision:doc(k).past?2:1})
 const threadIds={},images={}
 const captions=k=>(doc(k).cite??[]).map(code=>sources[code])
 const assetFor=d=>'assets/'+uuid(d.image==='star'?802:801)+'.jpg'
 threads.forEach(([k,quote,child,qa,tone='yellow',style='fill'],i)=>{
   const fromDoc=doc(k)
   const text=fromDoc.parts.flatMap(([h,p])=>[h,p])
   let pos=1,from=-1
   for (const item of text) {
     if(item.includes(quote)){from=pos+item.indexOf(quote);break}
     pos+=item.length+2
   }
   if(from<0)throw Error(quote)
   const id=uuid(200+i)
   const row={id,text:quote,from,to:from+quote.length,before:'',after:'',mark:{tone,style},updated:clock+i*1000,
     turns:qa.map(([question,answer])=>({question,answer}))}
   entries['gitbrain:branch:1:'+docid(k)+':'+id]=row
   if(child){
     if(doc(child).parent!==k)throw Error(child)
     threadIds[child]={branch:id,quote,turn:qa.length-1}
   }
 })
 function version(d,parts,number){
   const materials={},evidence=[]
   const content=parts.flatMap(([heading,text,refs,chosen,original],i)=>{
      const key='arc-'+d.key+'-'+number+'-'+i
      const sources=refs?.map(ref)
      let trace=null
      if(sources){
        materials[key]=sources
        trace={key,original:original??text,chosen:chosen??sources.map((_,j)=>j)}
        for(const r of sources) evidence.push({...r,inserted:original??text})
      }
      return [{type:'heading',attrs:{level:2,trace:null},content:[{type:'text',text:heading}]},
        {type:'paragraph',attrs:{trace},content:[{type:'text',text}]}]
   })
   let markdown=parts.map(([h,t])=>'## '+h+'\n\n'+t).join('\n\n')
   if(parts===d.parts){
     if(d.image){
       const src=assetFor(d),alt=sources[d.cite[0]][0]
       images[src]=plates[d.image].split(',')[1]
       content.push({type:'paragraph',attrs:{trace:null},content:[{type:'image',attrs:{src,alt,title:alt}}]})
       markdown+='\n\n!['+alt+']('+src+')'
     }
     for(const [title,href] of captions(d.key)){
       content.push({type:'paragraph',attrs:{trace:null},content:[{type:'text',text:title,marks:[{type:'link',attrs:{href,target:'_blank',rel:'noopener noreferrer'}}]}]})
       markdown+='\n\n['+title+']('+href+')'
     }
   }
   return {id:'gitbrain-topic-'+docid(d.key),revision:String(number),number,timestamp:clock+number*120000,
     text:markdown,evidence,content:{title:d.title,body:{type:'doc',content},materials}}
 }
 docs.forEach((d,i)=>{
   const id=uuid(i)
   if(!d.parent) entries['gitbrain:recent:'+id]={id,title:d.title,time:clock-i*1000}
   const card={id,title:d.title,x:0,y:0,order:i,width:d.width??580,...(d.parent?{parent:docid(d.parent),stack:true,quote:d.title,...threadIds[d.key]}:{}),...d.card}
   entries['gitbrain:canvas:'+tid(d.key)+':'+id]=card
   versions.push([...(d.past?[version(d,d.past,1)]:[]),version(d,d.parts,d.past?2:1)])
 })
 const point=([k,quote,changed])=>{
   const text=doc(k).parts.flatMap(([h,t])=>[h,t]).join('\n')
   const at=text.indexOf(quote)
   if(at<0 && !changed)throw Error(k+quote)
   return {topic:tid(k),node:docid(k),quote,before:at<0?'':text.slice(Math.max(0,at-18),at),after:at<0?'':text.slice(at+quote.length,at+quote.length+18)}
 }
 links.forEach(([a,b,via='手动'],i)=>{
    const id=uuid(300+i)
    entries['gitbrain:knowledge:1:'+id]={id,from:point(a),to:point(b),via}
 })
 // Standalone side topics contain a single short passage in the search index.
 const digest=async k=>{
    const d=doc(k),body=[...d.parts.flatMap(([h,t])=>[h,t]),...captions(k).map(([title])=>title)].join('\n')
    if(!d.side || Array.from(body).length>360)throw Error(k)
    const data=new TextEncoder().encode(JSON.stringify([d.title,[d.title+'\n'+body]]))
    const hash=await crypto.subtle.digest('SHA-256',data)
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
 }
 for(const pair of topicLinks){
   const ends=[...pair].sort((a,b)=>docid(a).localeCompare(docid(b)))
   entries['gitbrain:topic-link:'+ends.map(docid).join(':')]={state:'linked',version:(await Promise.all(ends.map(digest))).join(':'),positions:Object.fromEntries(ends.map(k=>[docid(k),0]))}
 }
 entries['gitbrain:decisions:1:'+topic]=decision.map(([value,reason,refs],i)=>({
    id:uuid(400),documentId:topic,revision:i+1,scope:'global',node:topic,status:'active',value,reason,sources:refs.map(ref),timestamp:clock+i*40000
 }))
 return {topic,entries,versions,images,ids:Object.fromEntries(docs.map(d=>[d.key,docid(d.key)]))}
}
async function openDemo({topic,entries,versions,images,ids}){
 const mode=new URLSearchParams(location.search).get('view')||'canvas'
 const marker='preview:arcana:'+topic
 async function init(){
    if(localStorage.getItem(marker)) return
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('gitbrain-images',1)
      req.onupgradeneeded=()=>req.result.createObjectStore('files')
      req.onerror=()=>reject(req.error)
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('files','readwrite'),store=tx.objectStore('files')
        for(const [key,value] of Object.entries(images)){
           const existing=store.getKey(key)
           existing.onsuccess=()=>{if(existing.result===undefined)store.add(new Blob([Uint8Array.from(atob(value),c=>c.charCodeAt(0))],{type:'image/jpeg'}),key)}
        }
        tx.oncomplete=()=>{db.close();resolve()}
        tx.onabort=()=>reject(tx.error)
      }
    })
    for(const rows of versions)await new Promise((resolve,reject)=>{
      const req=indexedDB.open(rows[0].id,1)
      req.onupgradeneeded=()=>req.result.createObjectStore('versions',{keyPath:'number'})
      req.onerror=()=>reject(req.error)
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('versions','readwrite'),store=tx.objectStore('versions'),count=store.count()
        count.onsuccess=()=>{if(!count.result)rows.forEach(row=>store.add(row))}
        tx.oncomplete=()=>{db.close();resolve()}
        tx.onabort=()=>reject(tx.error)
      }
    })
    for(const [key,val] of Object.entries(entries))if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(val))
    localStorage.setItem(marker,'1')
 }
 if(navigator.locks)await navigator.locks.request(marker,init)
 else await init()
 const side=['virtue','alc','zodiac','tree','folio'].includes(mode)
 history.replaceState(null,'','/#'+(side?ids[mode]:topic))
 await import('../src/main.tsx')
 if(side)return
 const tick=()=>new Promise(r=>requestAnimationFrame(r))
 const get=async selector=>{
   for(let i=0;i<160;i++){const el=document.querySelector(selector);if(el)return el;await tick()}
 }
 const click=async selector=>{(await get(selector))?.click();await tick()}
 const fill=(el,value)=>{
   if(!el)return
   const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set
   setter.call(el,value)
   el.dispatchEvent(new Event('input',{bubbles:true}))
 }
 const card=k=>'[data-id="'+ids[k]+'"]'
 await get('.paper.root .prose')
 await document.fonts.ready
 const present=['a','b','c','d','e'].filter(k=>document.querySelector(card(k)))
 await Promise.all(present.map(k=>get(card(k)+' .prose')))
 const pictures=Array.from(document.querySelectorAll('.doc-image img'))
 await Promise.all(pictures.map(img=>img.decode().catch(()=>{})))
 await tick();await tick();await tick()
 function select(k){document.querySelector(card(k)+' .center-node')?.focus({preventScroll:true})}
 if(mode==='card'||mode==='star'){await click(card(mode==='star'?'e':'root')+' .center-node');return}
 if(mode==='trash'){await click('button[title="已删除节点"]');return}
 if(mode==='find'){
   await click('button[aria-label="查找画布"]')
   fill(await get('.local-find input'),'射手座')
   return
 }
 if(mode==='index'){await click('button[aria-label="话题索引"]');return}
 if(mode==='map'){await click('[title="浏览探索路线图"]');return}
 if(mode==='graph'||mode==='points'){
   await click('button[aria-label="话题索引"]')
   const tab=await get('.graph-tabs button:first-child')
   if(tab?.textContent==='知识图谱')tab.click()
   if(mode==='points')await click('.kg-mode button:last-child')
   return
 }
 if(mode==='history'){await click('[aria-label="版本历史"]');return}
 if(mode==='diff'){
   await click('.converge-trigger')
   const pick=await get('.pick-bar')
   Array.from(pick?.querySelectorAll('button')??[]).find(el=>el.textContent==='手写')?.click()
   const editor=await get('.review-prose')
   if(editor){
     const line=editor.querySelector('p')
     if(line && line.textContent.includes('遮住牌名')){
       const r=new Range()
       r.selectNodeContents(line)
       editor.focus()
       const selection=getSelection()
       selection.removeAllRanges();selection.addRange(r)
       document.execCommand('insertText',false,'先用一根手指盖住牌名。沿着那道细流往下看，接住它的究竟是另一只杯子、一口釜，还是脚下的土地？')
     }
   }
   return
 }
 if(['compare','decision','review','converge','cards'].includes(mode)){
   await click(['decision','converge'].includes(mode)?'.converge-trigger':'button[title="选择节点并排比较"]')
   if(mode!=='cards')await click('.paper.root .pick-node[aria-pressed=true]')
   for(const k of mode==='cards'?['e']:['a','b'])await click(card(k)+' .pick-node')
   if(mode==='converge')return
   await click(mode==='decision'?'button[title="管理已确认的决定"]':'.compare-pick .primary')
   if(mode==='cards'){
     await get('.compare-reading .doc-image img')
     for(const panel of document.querySelectorAll('.compare-reading')){
       const img=panel.querySelector('.doc-image img')
       if(!img)continue
       await img.decode().catch(()=>{})
       panel.scrollTop+=img.getBoundingClientRect().top-panel.getBoundingClientRect().top+(img.clientHeight-panel.clientHeight)/2
     }
   }
   if(mode==='review'){
     fill(await get('.compare-compose textarea'),'先看水最后落在哪里。韦特的「节制」让两只杯子彼此相接，克劳利的「艺术」让水与火在釜中相遇。我把前者读作调和，后者读作转化。')
     await tick()
     await click('.compare-compose .primary')
     fill(await get('[aria-label="新节点标题"]'),'读书会提纲｜从双杯到炼金釜')
   }
   return
 }
 if(['sources','write','pending','reference'].includes(mode)){
   select('c');await tick()
   await click('[aria-label="专注写作"]')
   if(mode!=='write'){
      await get(card('c')+' .source-badge')
      const buttons=document.querySelectorAll(card('c')+' .source-badge')
      buttons[mode==='pending'?3:mode==='reference'?2:0]?.click()
   }
   return
 }
 if(mode==='branch'){
   await click('.paper.root .center-node')
   await click('.switch button:nth-child(2)')
   const list=await get('.branch-list')
   const item=[...list.querySelectorAll('details')].find(el=>el.textContent.includes('生命的精华'))
   if(item){item.open=true;item.querySelector('.outline')?.click()}
   return
 }
 select(mode==='dash'?'c':'a');await tick()
 await click('button[title="适应全部节点"]')
 if(mode==='multi') {
   for(const k of ['a','b']) {
     const grip=document.querySelector(card(k)+' .handle')
     grip?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,shiftKey:true,button:0,pointerType:'mouse'}))
     await tick()
   }
 }
}
generate(dataset).then(openDemo).catch(error=>{
  console.error(error)
  const message=document.createElement('p')
  message.textContent='示例加载失败。请检查本机存储权限和可用空间，然后刷新页面。'
  document.body.append(message)
})
