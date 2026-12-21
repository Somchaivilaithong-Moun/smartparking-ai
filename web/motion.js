const pref=matchMedia('(prefers-reduced-motion: reduce)')
let motion=!pref.matches
function syncMotion(){
 document.documentElement.classList.toggle('still',!motion)
 if(motion)document.querySelector('parking-road')?.start()
}
pref.onchange=()=>{motion=!pref.matches;syncMotion()}
syncMotion()
function road(spot,parked=false){
 return '<parking-road spot="'+(spot||'P')+'" '+(parked?'parked':'')+'></parking-road>'
}
const glowRoute=`<svg class="walking" viewBox="0 0 800 394" aria-hidden="true" preserveAspectRatio="none"><path id="footpath" d="M434 261 Q471 222 502 205 T578 192 Q597 190 588 150" fill="none" stroke="#ecffc9" stroke-linecap="round" stroke-width="5" stroke-dasharray="2 14"/><ellipse cx="339" cy="307" rx="47" ry="12" fill="none" stroke="#d9ff6d" stroke-width="3"/></svg>`
function wheel(x){
 return `<g transform="translate(${x} 0)"><circle r="15" fill="#122633"/><circle r="11" fill="#526d79"/><circle r="9" fill="#dcf4ef"/><g class="spin" stroke="#31505a" stroke-width="3"><path d="M0 -8V8M-7 -4L7 4M-7 4L7 -4"/></g><circle r="3.2" fill="#c0fc73"/></g>`
}
function autoArt(){
 return `<ellipse cy="14" rx="69" ry="5" fill="#061e2d" opacity=".28"/>
 <g class="chassis">
 <path d="M-64 0V-16Q-64 -26 -55 -30L-44 -47Q-41 -54 -23 -55H5Q20 -55 35 -32L51 -28Q65 -25 66 -9L63 1Q23 8 -55 5Z" fill="url(#paint)" stroke="#084c3c" stroke-width="2.5"/>
 <path d="M-49 -31l10 -15q3 -5 13 -5h8v20Z M-13 -51H3Q14 -51 29 -31H-13Z" fill="url(#glass)" stroke="#183744" stroke-width="2.5" stroke-linejoin="round"/>
 <path d="M-45 -49Q-20 -61 8 -53M-54 -27 Q15 -30 52 -25" fill="none" stroke="#eeffd8" stroke-width="2"/>
 <path d="M-37 -34l9 -13m20 13 9 -14" stroke="#e6ffff" stroke-width="4" opacity=".5"/>
 <path d="M-15 -28V-2M24 -28V-4" fill="none" stroke="#15834b"/>
 <rect x="-8" y="-24" width="10" height="3" rx="1.5" fill="#075346"/>
 <rect x="23" y="-34" width="12" height="8" rx="4" fill="#114e44"/>
 <path d="M-64 -20H-55V-12H-64Z" fill="#ff5963"/>
 <path d="M-62 -1H61" stroke="#183744" stroke-width="6" stroke-linecap="round"/>
 <g class="lamp"><path d="M60 -20L106 -25 110 3 60 -12Z" fill="url(#beam)"/><rect x="53" y="-21" width="11" height="8" rx="4" fill="#fffbd1"/></g>
 <circle cx="9" cy="-14" r="9" fill="#054936"/><text x="9" y="-10" text-anchor="middle" fill="white" font-size="12" font-weight="900">P</text>
 </g>${wheel(-39)}${wheel(40)}`
}
class ParkingRoad extends HTMLElement{
 connectedCallback(){
 this.elapsed=600
 this.watch=new ResizeObserver(()=>this.draw())
 this.watch.observe(this)
 this.draw()
 }
 disconnectedCallback(){cancelAnimationFrame(this.frame);this.watch.disconnect()}
 draw(){
 const w=Math.max(420,Math.round(this.clientWidth*1.06)),gate=Math.round(w*.36),park=w-108
 this.w=w;this.gate=gate;this.park=park
 const buildings=Array.from({length:Math.ceil(w/53)},(_,j)=>{
 const h=18+(j*37%58),x=j*53
 return `<rect x="${x}" y="${109-h}" width="49" height="${h}" rx="3" fill="${['#b4dfd1','#c4eadd','#a8d9ce'][j%3]}"/><rect x="${x+6}" y="${115-h}" width="37" height="${h-10}" fill="url(#windows)"/>`
 }).join('')
 this.innerHTML=`<svg viewBox="0 0 ${w} 154" role="img" aria-label="Hoạt hình xe xanh qua cổng bãi An Phú đến vị trí ${this.getAttribute('spot')}">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#bfeee9"/><stop offset="1" stop-color="#fcffe4"/></linearGradient>
 <linearGradient id="paint" x2=".1" y2="1"><stop stop-color="#e5ff94"/><stop offset=".52" stop-color="#8df42b"/><stop offset="1" stop-color="#14b456"/></linearGradient>
 <linearGradient id="glass" x2="1" y2="1"><stop stop-color="#314d62"/><stop offset="1" stop-color="#a4dcdf"/></linearGradient>
 <linearGradient id="beam"><stop stop-color="#fffcc3" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
 <pattern id="windows" width="13" height="13" patternUnits="userSpaceOnUse"><rect width="7" height="7" rx="1" fill="#f2fff9" opacity=".65"/></pattern>
 <pattern id="stripes" width="18" height="10" patternUnits="userSpaceOnUse" patternTransform="skewX(-25)"><rect width="9" height="10" fill="#ff6253"/></pattern>
 <g id="tree"><rect x="-2" y="-33" width="5" height="36" rx="2" fill="#316753"/><ellipse cy="-34" rx="16" ry="26" fill="#45b875"/><ellipse cx="-6" cy="-39" rx="11" ry="19" fill="#8fdb67"/><path d="M0 -8V-38M0 -21L-8 -31M0 -17L7 -27" fill="none" stroke="#257357" stroke-width="2"/></g>
 </defs>
 <rect width="100%" height="114" fill="url(#sky)"/>
 <circle cx="${w*.64}" cy="38" r="25" fill="#fffbc0"/>
 <g class="clouds" fill="white" opacity=".85"><path d="M45 39q2 -12 17 -10q10 -24 32 -6q15 -3 19 16Z"/><path transform="translate(${w*.43} -2) scale(.68)" d="M45 39q2 -12 17 -10q10 -24 32 -6q15 -3 19 16Z"/></g>
 ${buildings}
 <path d="M0 91 Q${w*.25} 73 ${w*.55} 93 T${w} 86 V114H0Z" fill="#76cda1"/>
 <rect y="103" width="100%" height="8" fill="#dce9d9"/>
 <rect y="111" width="100%" height="43" fill="#425866"/>
 <path d="M0 146H${w}" stroke="white" opacity=".65" stroke-width="3" stroke-dasharray="27 25"/>
 ${[25,gate-49,gate+100,w-18].map(x=>'<use href="#tree" x="'+x+'" y="104"/>').join('')}
 <g transform="translate(${park} 0)"><path d="M-90 114H80L92 141H-82Z" fill="#80fe79" fill-opacity=".26" stroke="#b5ff94" stroke-width="2"/>
 <path d="M0 66V107" stroke="#255745" stroke-width="5"/>
 <g class="target"><rect x="-44" y="21" width="88" height="39" rx="11" fill="#085232" stroke="white" stroke-width="2"/><path d="M-9 59L0 69 9 59" fill="#085232"/><text text-anchor="middle" y="48" fill="white" font-size="24" font-weight="bold">${this.getAttribute('spot')}</text></g></g>
 <g transform="translate(${gate} 0)"><rect x="-37" y="28" width="48" height="79" rx="5" fill="#f7fff8" stroke="#329779" stroke-width="2"/><rect x="-42" y="24" width="58" height="8" rx="3" fill="#045b40"/><rect x="-32" y="37" width="38" height="28" rx="3" fill="#357485"/><text x="-13" y="59" font-size="22" text-anchor="middle" font-weight="900" fill="white">P</text>
 <g class="arm"><rect x="0" y="77" width="65" height="8" rx="3" fill="white"/><rect y="77" width="65" height="8" rx="3" fill="url(#stripes)"/></g>
 <rect x="-9" y="71" width="19" height="43" rx="4" fill="#173d3a"/><circle class="signal" cy="81" r="6" fill="#ff6759"/></g>
 <g class="car">${autoArt()}</g></svg>`
 this.vehicle=this.querySelector('.car');this.spins=this.querySelectorAll('.spin');this.arm=this.querySelector('.arm');this.signal=this.querySelector('.signal')
 this.paint();this.start()
 }
 start(){cancelAnimationFrame(this.frame);if(!motion||this.hasAttribute("parked"))return;this.last=performance.now();this.frame=requestAnimationFrame(t=>this.run(t))}
 run(t){if(!this.isConnected||!motion)return;this.elapsed+=Math.min(65,t-this.last);this.last=t;this.paint();this.frame=requestAnimationFrame(t=>this.run(t))}
 paint(){
 const time=this.elapsed%13300,stop=this.gate-80,end=this.park
 const ease=(a,b)=>{let k=Math.max(0,Math.min(1,(time-a)/(b-a)));return k*k*(3-2*k)}
 let x=-85+(stop+85)*ease(0,2300)+(end-stop)*ease(3300,7800)+(this.w+98-end)*ease(10600,13200)
 const up=this.hasAttribute("parked")?0:ease(2390,3240)-ease(7300,7800)
 if(this.hasAttribute('parked')||!motion)x=end
 this.vehicle.setAttribute('transform','translate('+x+' 124)')
 this.spins.forEach(g=>g.setAttribute('transform','rotate('+x*3.82+')'))
 this.arm.setAttribute('transform','rotate('+(-84*up)+' 0 81)')
 this.signal.setAttribute('fill',up>.7?'#65ff78':'#ff6759')
 }
}
customElements.define('parking-road',ParkingRoad)
function celebrate(){
 if(!motion)return
 const burst=document.createElement('div');burst.className='burst';burst.setAttribute('aria-hidden','true')
 for(let j=0;j<22;j++){
 let b=document.createElement('i'),a=j*2.4,r=55+j*4
 b.style.cssText='--x:'+Math.cos(a)*r+'px;--y:'+(Math.sin(a)*r-50)+'px;background:'+['#85ed19','#00a563','#ffcb39','#58cfff'][j%4]
 burst.append(b)
 }
 document.body.append(burst);setTimeout(()=>burst.remove(),1250)
}
