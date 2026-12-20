import {clearIndex, useModelState} from './client.ts'
import {useState} from 'react'
import {enabled,setEnabled} from './preferences.ts'

export function IntelligenceSettings() {
  const status=useModelState()
  const [cleared,setCleared]=useState(false)
  const [web,updateWeb]=useState(()=>enabled('web'))
  const [error,setError]=useState('')
  return <div className="display-settings intelligence">
    <label><input type="checkbox" checked={status!=='off'} onChange={e=>{
      try {setEnabled('semantic',e.target.checked);setCleared(false)}
      catch {setError('浏览器阻止了保存设置。')}
    }}/> 本地语义检索</label>
    <p role="status">{{idle:'将在阅读时准备索引',loading:'正在加载本地模型…',ready:'BGE 中文模型已就绪',missing:'本地模型不可用，已回退到关键词检索。运行 npm run model:install 并重新构建即可启用。',off:'仅使用关键词与相邻段落'}[status]}</p>
    <p>在本机匹配相关段落，输入过程中不会请求远程模型。<button onClick={()=>clearIndex().then(()=>setCleared(true),()=>setError('清除失败'))}>{cleared?'缓存已清除':'清除向量缓存'}</button></p>
    <label><input type="checkbox" checked={web} onChange={e=>{
      try {setEnabled('web',e.target.checked); updateWeb(e.target.checked)}
      catch {setError('浏览器阻止了保存设置。')}
    }}/> 允许按需联网</label>
    <p>发送后，由支持联网的模型判断是否搜索或读取链接。检索词和网页地址会交给服务商处理，可能产生额外费用。</p>
    <p>在问题中写“不要联网”可单次关闭。需要深入查证时可写“深度研究”。</p>
    {error && <p role="alert">{error}</p>}
  </div>
}
