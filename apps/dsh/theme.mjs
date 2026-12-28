// The shared canvas predates theme variables. Project its literal colours at
// build time, in this plugin only. Keep transparent shadows and overlays dark.
export function graphite(){
  return {
    postcssPlugin:'gitbrain-dsh-theme',
    Declaration(decl){
      const source=decl.source?.input.file?.replaceAll('\\','/')||''
      if(!/\/apps\/web\/src\/(style|display|canvas|lens|features\/media\/media|features\/convergence\/(?:converge|compare|reading)|features\/intelligence\/(?:graph|graphPanel|points|topics))\.css$/.test(source)||
        decl.value.includes('light-dark(')) return
      decl.value=decl.value.replace(/#[0-9a-f]{3,8}\b|\bwhite\b|\bblack\b/ig,token=>{
        let hex=token==='white'?'fff':token==='black'?'000':token.slice(1)
        if(hex.length<5)hex=[...hex].map(c=>c+c).join('')
        const opacity=hex.slice(6)
        const [r,g,b]=hex.slice(0,6).match(/../g).map(x=>parseInt(x,16))
        const value=Math.round(.2126*r+.7152*g+.0722*b)
        const tone=n=>'#'+n.toString(16).padStart(2,'0').repeat(3)+opacity
        if(opacity && parseInt(opacity,16)<128 && value<80)return tone(value)
        const dark=value>212?Math.round(33+(255-value)*.86):
          value>100?Math.round(176-(value-100)*.95):Math.round(246-value*.7)
        return 'light-dark('+tone(value)+','+tone(dark)+')'
      })
    }
  }
}
