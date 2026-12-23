// Vận hành xe ra vào, phiếu thu và báo cáo doanh thu. Số liệu luôn lấy từ máy chủ.
const vnd=n=>Number(n||0).toLocaleString('vi-VN')+' đ'
const plateFmt=p=>{const m=String(p||'').match(/^(\d{2}[A-Z]{1,2})(\d{3})(\d{2})$/);return m?m[1]+'-'+m[2]+'.'+m[3]:String(p||'')}
const kindName=k=>k=='thang'?'Vé tháng':'Vé lượt'
let historyLimit=30,gateQuery='',historyDays=1,historyRows=null,reportData=null,reportDays=7

function minutesSince(ms){return Math.max(0,Math.ceil((Date.now()-ms)/60000))}
function spanText(m){const h=Math.floor(m/60),r=m%60;return h&&r?h+' giờ '+r+' phút':h?h+' giờ':r+' phút'}
function estimate(m,kind){
 if(kind=='thang')return 0
 const t=db.tariff||{grace:10,first_hours:2,first:25000,hourly:10000,day_cap:200000}
 if(m<=t.grace)return 0
 const days=Math.floor(m/1440),rest=m%1440
 const block=x=>x<=0?0:Math.min(t.day_cap,t.first+Math.max(0,Math.ceil((x-t.first_hours*60)/60))*t.hourly)
 return days*t.day_cap+block(rest)
}
function tariffText(){const t=db.tariff||{};return 'Miễn phí '+t.grace+' phút đầu · '+vnd(t.first)+' cho '+t.first_hours+' giờ đầu · '+vnd(t.hourly)+' mỗi giờ tiếp theo · tối đa '+vnd(t.day_cap)+' mỗi 24 giờ'}
function insideList(){return Object.entries(db.inside||{}).map(([slotId,v])=>({slot:slotId,...v})).sort((a,b)=>a.entered-b.entered)}
const fold=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f. -]/g,'').toUpperCase().replaceAll('Đ','D')

// ---------- Trang Xe ra vào ----------
function gateView(){
 const free=ids.filter(i=>slot(i).s=='free'),pick=best()
 const list=insideList()
 const checkIn='<article class="gateIn">'+bar(9,'Ghi nhận xe vào')+'<form class="pad gateForm" onsubmit="gateEnter(event)">'
  +'<label>Biển số xe<input name="plate" required maxlength="15" autocomplete="off" placeholder="VD: 51A-123.45" oninput="gateHint(this.value)" autofocus></label>'
  +'<label>Vị trí đỗ<select name="slot">'+(free.length?free.map(i=>'<option'+(i==pick?' selected':'')+'>'+i+'</option>').join(''):'<option value="">Bãi đã đầy</option>')+'</select></label>'
  +'<p class="gateHint" id="gateHint">Hệ thống tự nhận diện xe có vé tháng còn hạn để miễn phí.</p>'
  +'<button class="go full"'+(free.length?'':' disabled')+'>'+ic(9)+' Cho xe vào</button>'
  +'<p class="tariff">'+ic(13)+'<span>'+tariffText()+'</span></p></form></article>'
 const now='<div class="gateKpi">'+[['Đang trong bãi',list.length,'#df3446','#ffedef',9],['Vé lượt',list.filter(v=>v.kind!='thang').length,'#1675e7','#e7f4ff',4],['Vé tháng',list.filter(v=>v.kind=='thang').length,'#099831','#e0fae3',3],['Tạm thu nếu ra ngay',vnd(list.reduce((a,v)=>a+estimate(minutesSince(v.entered),v.kind),0)),'#124d33','#e7f7ef',10]]
  .map(([t,v,c,b,n])=>'<div><i style="color:'+c+';background:'+b+'">'+ic(n)+'</i><span>'+t+'<b style="color:'+c+'" '+(n==10?'id="gateDue"':'')+'>'+v+'</b></span></div>').join('')+'</div>'
 const inside='<article class="gateList">'+bar(9,'Xe đang trong bãi · '+list.length,'<input type="search" class="gateSearch" placeholder="Tìm biển số hoặc ô" value="'+esc(gateQuery)+'" oninput="gateQuery=this.value;filterInside()" aria-label="Tìm xe trong bãi">')
  +'<div class="pad"><div class="vrow vhead"><span>Biển số</span><span>Ô</span><span>Loại</span><span>Giờ vào</span><span>Đã đỗ</span><span>Tạm tính</span><span></span></div>'
  +(list.length?list.map(v=>{const m=minutesSince(v.entered);return '<div class="vrow" data-key="'+esc(fold(v.plate+' '+v.slot))+'"><b class="plate">'+esc(plateFmt(v.plate))+'</b><b class="spotCode">'+v.slot+'</b><span class="tag '+(v.kind=='thang'?'':'blue')+'">'+kindName(v.kind)+'</span><span>'+new Date(v.entered).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})+'<small> '+new Date(v.entered).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit'})+'</small></span><span data-since="'+v.entered+'">'+spanText(m)+'</span><b data-fee="'+v.entered+'" data-kind="'+v.kind+'">'+vnd(estimate(m,v.kind))+'</b>'+btn('Cho xe ra',"gateLeave('"+v.slot+"')",'exitBtn')+'</div>'}).join(''):'')
  +'<div class="blank" id="insideEmpty" '+(list.length?'hidden':'')+'>'+(list.length?'Không tìm thấy xe phù hợp.':ic(9)+'<h3>Chưa có xe trong bãi</h3><p>Nhập biển số ở khung bên trái để ghi nhận xe vào.</p>')+'</div></div></article>'
 const hist='<article class="gateHistory">'+bar(13,'Lịch sử ra vào','<div class="row wrap"><select aria-label="Khoảng thời gian" onchange="historyDays=+this.value;historyLimit=30;loadHistory()">'+[[1,'Hôm nay'],[7,'7 ngày'],[30,'30 ngày']].map(([v,t])=>'<option value="'+v+'"'+(v==historyDays?' selected':'')+'>'+t+'</option>').join('')+'</select><input type="search" class="gateSearch" id="histQ" placeholder="Biển số" aria-label="Tìm lịch sử" oninput="clearTimeout(window.hq);window.hq=setTimeout(loadHistory,350)">'+btn(ic(6)+' Xuất Excel','exportVisits()','simple')+'</div>')+'<div class="pad" id="historyBox"><div class="blank">Đang tải…</div></div></article>'
 return now+'<div class="gateLayout">'+checkIn+inside+'</div>'+hist
}
function gateHint(v){
 const p=fold(v),el=$('#gateHint');if(!el)return
 const pass=db.people.find(x=>fold(x.plate)==p&&x.end>=today())
 const inLot=insideList().find(x=>fold(x.plate)==p)
 el.className='gateHint'+(inLot?' bad':pass?' ok':'')
 el.textContent=inLot?'Xe này đang ở ô '+inLot.slot+'.':pass?'Vé tháng '+pass.type.toLowerCase()+' còn hạn đến '+dateVN(pass.end)+(pass.fixed?' · ô riêng '+pass.fixed:'')+' · miễn phí.':'Xe vãng lai · tính phí vé lượt khi ra.'
 if(pass&&pass.fixed){const s=$('.gateForm select');if(s&&![...s.options].some(o=>o.value==pass.fixed))s.insertAdjacentHTML('afterbegin','<option value="'+pass.fixed+'">'+pass.fixed+' (ô riêng)</option>');if(s)s.value=pass.fixed}
}
function filterInside(){
 const q=fold(gateQuery);let n=0
 for(const r of document.querySelectorAll('.gateList .vrow[data-key]')){r.hidden=q&&!r.dataset.key.includes(q);if(!r.hidden)n++}
 const e=$('#insideEmpty');if(e&&insideList().length)e.hidden=!!n
}
async function gateEnter(e){
 e.preventDefault()
 const f=e.target,d=Object.fromEntries(new FormData(f)),p=fold(d.plate)
 if(!/^\d{2}[A-Z]{1,2}\d{4,5}$/.test(p))return modal('Kiểm tra biển số','Biển số cần có mã tỉnh, ký hiệu chữ và 4 hoặc 5 chữ số, ví dụ 51A-123.45.')
 const s=slot(d.slot);if(!s)return
 const fixed=fix(d.slot)
 if(fixed&&fold(fixed.plate)!=p)return modal('Ô riêng','Ô '+d.slot+' dành riêng cho xe '+esc(fixed.plate)+'.')
 f.querySelector('button').disabled=true
 await send('slot',{id:d.slot,action:'enter',rev:s.rev,plate:p})
}
function gateLeave(i){
 const v=(db.inside||{})[i];if(!v)return confirmAct(i,'leave')
 const m=minutesSince(v.entered)
 modal('Cho xe ra · '+i,'<div class="receiptCard preview"><div class="line"><span>Biển số</span><b class="plate">'+esc(plateFmt(v.plate))+'</b></div><div class="line"><span>Loại vé</span><b>'+kindName(v.kind)+'</b></div><div class="line"><span>Giờ vào</span><b>'+new Date(v.entered).toLocaleString('vi-VN')+'</b></div><div class="line"><span>Thời gian đỗ</span><b>'+spanText(m)+'</b></div><div class="line total"><span>'+(v.kind=='thang'?'Phí phát sinh':'Phí dự kiến')+'</span><b>'+vnd(estimate(m,v.kind))+'</b></div></div><p class="note">'+(v.kind=='thang'?'Xe có vé tháng còn hiệu lực · chi phí gửi xe đã bao gồm trong vé, không thu thêm.':'Máy chủ tính phí chính thức theo giờ ra thực tế.')+'</p>'+(estimate(m,v.kind)>0?'<div class="payChoice">'+btn(ic(10)+'<span><b>Tiền mặt</b><small>Thu tại quầy</small></span>',"commit('"+i+"','leave',"+slot(i).rev+")")+btn(ic(4)+'<span><b>Chuyển khoản QR</b><small>Khách quét mã</small></span>',"payQR({slot:'"+i+"'})",'go')+'</div>':go('Cho xe ra',"commit('"+i+"','leave',"+slot(i).rev+")")))
}
function showReceipt(r){
 const pass=r.kind=='thang',no='Số phiếu: '+String(r.id).padStart(6,'0')
 const term=d=>({30:'1 tháng',90:'3 tháng',180:'6 tháng',365:'1 năm'}[d]||(d?d+' ngày':''))
 const rows=pass?[
  ['Biển số',esc(plateFmt(r.plate))],['Vị trí',r.slot],['Loại vé',esc(r.pass_type||'Vé tháng')],
  ['Giá vé tháng',vnd(r.pass_unit||0)+' / 30 ngày'],
  ...(r.pass_total?[['Gói đã mua',term(r.pass_days)+' · '+vnd(r.pass_total)]]:[]),
  ['Hạn sử dụng',r.pass_end||'—'],
  ['Thanh toán vé tháng','<span class="paidTag">✓ Đã thanh toán'+(r.pass_method=='transfer'?' · QR':r.pass_method=='cash'?' · tiền mặt':'')+'</span>'],
  ['Giờ vào',r.entered],['Giờ ra',r.left],['Thời gian đỗ',spanText(r.minutes)]
 ]:[['Biển số',esc(plateFmt(r.plate))],['Vị trí',r.slot],['Loại vé',kindName(r.kind)],['Giờ vào',r.entered],['Giờ ra',r.left],['Thời gian đỗ',spanText(r.minutes)],...(r.fee?[['Hình thức',r.method=='qr'?'Chuyển khoản QR':'Tiền mặt']]:[]),...(r.txn?[['Mã giao dịch',r.txn]]:[])]
 const html='<div class="receiptCard'+(pass?' passRc':'')+'" id="printable"><div class="rHead"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b><div><strong>SmartParking AI</strong><small>Bãi đỗ xe ngoài trời An Phú</small></div></div><h3>'+(pass?'PHIẾU XÁC NHẬN GỬI XE':'PHIẾU THU PHÍ GỬI XE')+'</h3><small class="center">'+no+'</small>'
  +rows.map(([a,b])=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>').join('')
  +'<div class="line total"><span>'+(pass?'Phí phát sinh':'Thành tiền')+'</span><b>'+vnd(r.fee)+'</b></div><small class="center">'+(pass?'Chi phí gửi xe đã được bao gồm trong vé tháng còn hiệu lực.':'Cảm ơn quý khách. Hẹn gặp lại!')+'</small></div>'
 modal('Xe đã ra · '+r.slot,html+'<div class="row">'+go(ic(4)+(pass?' In phiếu xác nhận':' In phiếu thu'),'printReceipt()')+btn('Đóng','dlg.close()')+'</div>')
}
function printReceipt(){document.body.classList.add('printing');window.print();setTimeout(()=>document.body.classList.remove('printing'),500)}
async function loadHistory(){
 const box=$('#historyBox');if(!box)return
 const q=$('#histQ')?.value||''
 try{historyRows=(await api('visits?days='+historyDays+'&q='+encodeURIComponent(q))).rows}catch(e){box.innerHTML='<div class="blank">'+esc(e.message)+'</div>';return}
 if(!$('#historyBox'))return
 const done=historyRows.filter(r=>r.left),sum=done.reduce((a,r)=>a+r.fee,0)
 box.innerHTML='<div class="histSum"><span>'+historyRows.length+' lượt vào</span><span>'+done.length+' lượt ra</span><span>Doanh thu vé lượt <b>'+vnd(sum)+'</b></span></div><div class="vrow vhead hist"><span>Mã</span><span>Biển số</span><span>Ô</span><span>Loại</span><span>Giờ vào</span><span>Giờ ra</span><span>Thời gian</span><span>Phí</span></div>'
  +(historyRows.length?historyRows.slice(0,historyLimit).map(r=>'<div class="vrow hist"><small>#'+String(r.id).padStart(6,'0')+'</small><b class="plate">'+esc(plateFmt(r.plate))+'</b><b class="spotCode">'+r.slot+'</b><span class="tag '+(r.kind=='thang'?'':'blue')+'">'+kindName(r.kind)+'</span><span>'+r.entered+'</span><span>'+(r.left||'<span class="tag pending">Trong bãi</span>')+'</span><span>'+(r.minutes!=null?spanText(r.minutes):'—')+'</span><b>'+(r.left?vnd(r.fee)+(r.method=='qr'?' <em class="qrTag">QR</em>':''):'—')+'</b></div>').join(''):'<div class="blank">Chưa có lượt xe trong khoảng thời gian này.</div>')+(historyRows.length>historyLimit?btn('Xem thêm '+Math.min(30,historyRows.length-historyLimit)+' lượt','historyLimit+=30;loadHistory()','moreRows'):'')
}
function exportVisits(){location.href='/api/export/visits.xlsx?days='+Math.max(historyDays,30)+'&q='+encodeURIComponent($('#histQ')?.value||'')}
setInterval(()=>{
 for(const el of document.querySelectorAll('[data-since]'))el.textContent=spanText(minutesSince(+el.dataset.since))
 for(const el of document.querySelectorAll('[data-fee]'))el.textContent=vnd(estimate(minutesSince(+el.dataset.fee),el.dataset.kind))
 const due=$('#gateDue');if(due)due.textContent=vnd(insideList().reduce((a,v)=>a+estimate(minutesSince(v.entered),v.kind),0))
},20000)

// ---------- Báo cáo ----------
function reportExtra(){
 return '<div id="reportBox">'+(reportData?reportBody():'<article><div class="blank">Đang tải số liệu báo cáo…</div></article>')+'</div>'
}
function reportBody(){
 const r=reportData,t=r.today
 const kpi='<div class="kpis">'+[['Doanh thu hôm nay',vnd(t.revenue),'Vé lượt '+vnd(t.luot)+' · Vé tháng '+vnd(t.thang),10,'#099831'],['Lượt xe vào hôm nay',t.entries,t.exits+' lượt ra',9,'#1675e7'],['Thời gian đỗ trung bình',spanText(r.avg_minutes),reportDays+' ngày gần nhất',13,'#b46b00'],['Doanh thu '+reportDays+' ngày',vnd(r.total),(r.kinds.luot||0)+' lượt vé lượt · '+(r.kinds.thang||0)+' lượt vé tháng',6,'#124d33']]
  .map(([a,b,c,n,col])=>'<article><i style="color:'+col+'">'+ic(n)+'</i><span>'+a+'</span><strong>'+b+'</strong><small>'+c+'</small></article>').join('')+'</div>'
 return kpi+'<div class="pair reports">'+'<article>'+bar(6,'Doanh thu theo ngày','<div class="tabs">'+[7,14,30].map(n=>btn(n+' ngày','reportDays='+n+';loadReport()',n==reportDays?'active':'')).join('')+'</div>')+'<div class="pad">'+revenueChart(r.days)+'<div class="chartKey"><span><i style="background:#18ba6c"></i>Vé lượt</span><span><i style="background:#4c90ee"></i>Vé tháng</span><span>Tiền mặt <b>'+vnd(r.methods?.cash||0)+'</b></span><span>Chuyển khoản QR <b>'+vnd(r.methods?.qr||0)+'</b></span></div></div></article>'
  +'<article>'+bar(13,'Lưu lượng xe vào hôm nay theo giờ',btn(ic(6)+' Xuất Excel',"location.href='/api/export/visits.csv?days=30'",'simple'))+'<div class="pad">'+hourChart(r.hours)+'<div class="chartKey"><span>Giờ cao điểm: <b>'+peak(r.hours)+'</b></span><span>Đang trong bãi: <b>'+r.inside+' xe</b></span></div></div></article></div>'
}
function peak(h){const m=Math.max(...h);return m?h.indexOf(m)+':00 – '+(h.indexOf(m)+1)+':00 ('+m+' xe)':'Chưa có dữ liệu'}
function niceMax(v){if(v<=0)return 100000;const p=10**Math.floor(Math.log10(v)),s=[1,2,2.5,5,10].find(k=>k*p>=v);return s*p}
function shortMoney(v){return v>=1e6?(v/1e6).toLocaleString('vi-VN',{maximumFractionDigits:1})+' tr':v>=1e3?Math.round(v/1e3)+'k':String(v)}
function revenueChart(days){
 const W=640,H=250,L=48,B=28,T=12,w=W-L-8,h=H-B-T,max=niceMax(Math.max(...days.map(d=>d.luot+d.thang))),bw=w/days.length
 let g=''
 for(let k=0;k<=4;k++){const y=T+h-h*k/4;g+='<line x1="'+L+'" x2="'+(W-8)+'" y1="'+y+'" y2="'+y+'" stroke="#e8eeea"/><text x="'+(L-6)+'" y="'+(y+4)+'" text-anchor="end">'+shortMoney(max*k/4)+'</text>'}
 days.forEach((d,k)=>{const x=L+k*bw+bw*.18,bwid=bw*.64,h1=h*d.luot/max,h2=h*d.thang/max,y1=T+h-h1
  g+='<rect x="'+x+'" y="'+y1+'" width="'+bwid+'" height="'+h1+'" rx="3" fill="#18ba6c"><title>'+d.date+' · Vé lượt '+vnd(d.luot)+'</title></rect><rect x="'+x+'" y="'+(y1-h2)+'" width="'+bwid+'" height="'+h2+'" rx="3" fill="#4c90ee"><title>'+d.date+' · Vé tháng '+vnd(d.thang)+'</title></rect>'
  if(days.length<=14||k%3==0)g+='<text x="'+(x+bwid/2)+'" y="'+(H-8)+'" text-anchor="middle">'+d.date+'</text>'})
 return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Doanh thu theo ngày">'+g+'</svg>'
}
function hourChart(hours){
 const W=640,H=250,L=34,B=28,T=12,w=W-L-8,h=H-B-T,max=Math.max(4,...hours),bw=w/24,nowH=+new Date().toLocaleString('en-US',{hour:'numeric',hour12:false,timeZone:'Asia/Ho_Chi_Minh'})
 let g=''
 for(let k=0;k<=4;k++){const y=T+h-h*k/4;g+='<line x1="'+L+'" x2="'+(W-8)+'" y1="'+y+'" y2="'+y+'" stroke="#e8eeea"/><text x="'+(L-6)+'" y="'+(y+4)+'" text-anchor="end">'+Math.round(max*k/4)+'</text>'}
 hours.forEach((n,k)=>{const x=L+k*bw+bw*.15,bh=h*n/max;g+='<rect x="'+x+'" y="'+(T+h-bh)+'" width="'+bw*.7+'" height="'+bh+'" rx="2" fill="'+(k==nowH?'#0b7a3b':'#7ddc9b')+'"><title>'+k+':00 · '+n+' xe</title></rect>';if(k%3==0)g+='<text x="'+(x+bw*.35)+'" y="'+(H-8)+'" text-anchor="middle">'+k+'h</text>'})
 return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Lưu lượng theo giờ">'+g+'</svg>'
}
async function loadReport(){
 try{reportData=await api('report?days='+reportDays)}catch(e){const b=$('#reportBox');if(b)b.innerHTML='<article><div class="blank">'+esc(e.message)+'</div></article>';return}
 const b=$('#reportBox');if(b)b.innerHTML=reportBody()
}

// ---------- Khách: lịch sử gửi xe ----------
function parkHistory(){
 const rows=db.visits||[]
 if(!rows.length)return ''
 return '<h3 style="margin:24px 0 10px">Lịch sử gửi xe</h3><article class="box">'+rows.map(r=>'<div class="line"><span><b>'+esc(plateFmt(r.plate))+'</b> · Ô '+r.slot+'<br><small>'+r.entered+(r.left?' → '+r.left:' · đang trong bãi')+'</small></span><b>'+(!r.left?'—':r.kind=='thang'?'Vé tháng':vnd(r.fee))+'</b></div>').join('')+'</article>'
}

// ---------- Thanh toán chuyển khoản QR ----------
let payWatch=null
function payTimer(p){const s=Math.max(0,Math.floor((p.expires-Date.now())/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
async function payQR(target){
 clearInterval(payWatch)
 modal('Thanh toán chuyển khoản','<div class="blank">Đang tạo mã thanh toán…</div>')
 let p
 try{p=await api('pay/create',target)}catch(e){return modal('Chưa thể tạo mã thanh toán',esc(e.message))}
 const isVisit=p.kind=='visit'
 modal(isVisit?'Thu phí bằng QR · '+p.slot:'Thanh toán vé tháng','<div class="payBox" data-pid="'+p.id+'"><div class="qrWrap"><img src="/api/pay/qr/'+p.token+'.svg" width="230" height="230" alt="Mã QR thanh toán '+p.id+'"><span class="qrBrand"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b></span></div>'
  +'<div class="payInfo"><small>Số tiền</small><strong>'+vnd(p.amount)+'</strong>'
  +'<div class="line"><span>Người nhận</span><b>'+esc(p.owner)+'</b></div><div class="line"><span>Ngân hàng</span><b>'+esc(p.bank)+' · '+esc(p.account)+'</b></div><div class="line"><span>Nội dung</span><b>'+esc(p.content)+'</b></div>'+(isVisit?'<div class="line"><span>Biển số</span><b>'+esc(plateFmt(p.plate))+'</b></div>':'')
  +'<div class="payState" id="payState"><i class="pulse"></i><span>Đang chờ thanh toán · còn <b id="payLeft">'+payTimer(p)+'</b></span></div></div></div>'
  +'<ol class="paySteps"><li>Mở ứng dụng ngân hàng hoặc camera điện thoại</li><li>Quét mã QR và kiểm tra số tiền</li><li>Xác nhận chuyển tiền · hệ thống tự cập nhật</li></ol>'
  +'<div class="row wrap">'+(isVisit?btn('Thu tiền mặt thay thế',"commitCash('"+p.slot+"')"):'')+'<a class="payLink" href="'+esc(p.link)+'" target="_blank" rel="noopener">Mở liên kết thanh toán ↗</a></div>')
 payWatch=setInterval(async()=>{
  const box=$('.payBox[data-pid="'+p.id+'"]')
  if(!box||!dlg.open){clearInterval(payWatch);return}
  const left=$('#payLeft');if(left)left.textContent=payTimer(p)
  if(Date.now()%3000>1500&&p.expires>Date.now())return
  let s;try{s=await api('pay/status/'+p.id)}catch{return}
  if(s.status=='paid'){clearInterval(payWatch);await reloadState(true).catch(()=>{});paySuccess(s)}
  else if(s.status=='expired'||s.status=='cancel'){clearInterval(payWatch);$('#payState').outerHTML='<div class="payState bad"><span>Mã thanh toán đã hết hiệu lực.</span></div>'+go('Tạo mã mới',"payQR("+JSON.stringify(target).replaceAll('"',"'")+")")}
 },1000)
}
function commitCash(i){clearInterval(payWatch);commit(i,'leave',slot(i).rev)}
function paySuccess(s){
 celebrate?.()
 if(s.receipt){showReceipt(s.receipt);return}
 modal('Thanh toán thành công','<div class="paidMark">'+ic(10)+'</div><h2 class="center">'+vnd(s.amount)+'</h2><p class="center">Ngân hàng đã báo có cho đơn <b>'+esc(s.content)+'</b>.<br>Vé tháng của xe <b>'+esc(plateFmt(s.plate))+'</b> đã được kích hoạt.</p><div class="receiptCard"><div class="line"><span>Mã giao dịch</span><b>'+esc(s.txn||'')+'</b></div><div class="line"><span>Thời gian</span><b>'+esc(s.paid)+'</b></div><div class="line"><span>Hình thức</span><b>Chuyển khoản QR</b></div></div>'+(guest()?go('Mở vé của tôi',"selectCar('"+s.plate+"')"):go('Đóng','dlg.close()')))
}

// ---------- Footer, bảng giá, hướng dẫn ----------
function tariffModal(){
 const t=db.tariff||{}
 modal('Bảng giá gửi xe ô tô','<h3>Vé lượt</h3><div class="receiptCard">'+[['10 phút đầu','Miễn phí'],[t.first_hours+' giờ đầu',vnd(t.first)],['Mỗi giờ tiếp theo',vnd(t.hourly)],['Tối đa mỗi 24 giờ',vnd(t.day_cap)]].map(([a,b])=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>').join('')+'</div><h3>Vé tháng</h3><div class="receiptCard">'+[['Vé linh hoạt · 30 ngày','800.000 đ'],['Vé cố định ô · 30 ngày','1.200.000 đ'],['Gói 3 và 6 tháng','Nhân theo số tháng'],['Vé năm linh hoạt · 365 ngày','8.000.000 đ'],['Vé năm cố định ô · 365 ngày','12.000.000 đ']].map(([a,b])=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>').join('')+'</div><p class="note">Vé năm tặng 2 tháng, tiết kiệm 1.600.000 đ (linh hoạt) và 2.400.000 đ (cố định). Thanh toán bằng tiền mặt tại quầy hoặc chuyển khoản qua mã QR.</p>')
}
function guideModal(){
 modal('Hướng dẫn gửi xe','<ol class="paySteps big"><li><b>Đăng ký vé tháng</b> tại mục Vé tháng, chọn gói linh hoạt hoặc cố định.</li><li><b>Thanh toán</b> bằng mã QR trong mục Thanh toán, vé kích hoạt ngay khi ngân hàng báo có.</li><li><b>Giữ chỗ</b> trước 15 phút với vé linh hoạt, hoặc vào thẳng ô riêng với vé cố định.</li><li><b>Khách vãng lai</b> báo biển số tại cổng, thanh toán khi ra bằng tiền mặt hoặc QR.</li></ol>')
}
function policyModal(){
 modal('Quy định bãi xe','<ul class="rules"><li>Bãi mở cửa 24/7, có bảo vệ và camera giám sát.</li><li>Chỗ giữ trước tự hủy sau 15 phút nếu xe chưa đến.</li><li>Mỗi biển số chỉ có một vé tháng còn hiệu lực.</li><li>Vé cố định được dành riêng một ô trong suốt thời hạn vé.</li><li>Giữ phiếu thu để đối chiếu khi cần hỗ trợ.</li><li>Thông tin cá nhân chỉ dùng cho việc quản lý gửi xe.</li></ul>')
}
const contact={address:'Khu đô thị An Phú, TP. Thủ Đức, TP. Hồ Chí Minh',hotline:'0818 070 778',email:'hotro@smartparking-ai.vn',hours:'Mở cửa 24/7'}
function siteFooter(){
 const y=new Date().getFullYear()
 if(!guest()){const me=db.me?.email||'Quản lý',d0=new Date(),tm=String(d0.getHours()).padStart(2,'0')+':'+String(d0.getMinutes()).padStart(2,'0')+' '+String(d0.getDate()).padStart(2,'0')+'/'+String(d0.getMonth()+1).padStart(2,'0')
  return '<footer class="appFoot adminFoot"><div class="fInner"><div class="fBrand"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b><span><strong>SmartParking AI · Quản lý</strong><small>Bảng điều khiển vận hành bãi An Phú B1</small></span></div>'
  +'<div class="fLinks">'+btn('Quy trình vận hành','opsGuideModal()','simple')+btn('Biểu phí áp dụng','tariffModal()','simple')+btn('Báo cáo','jump(6)','simple')+btn('Xuất Excel','exportVisits()','simple')+'</div>'
  +'<div class="fMeta"><span class="sysOk"><i></i>Hệ thống hoạt động</span><span>Ca trực · '+esc(me)+'</span></div></div>'
  +'<div class="fCopy">© '+y+' SmartParking AI · Bảng quản lý nội bộ · Cập nhật '+tm+' · Hỗ trợ kỹ thuật: Data Minds</div></footer>'}
 const perks=[[13,'Giữ chỗ 15 phút','Chọn ô trống ngay trên điện thoại'],[4,'Thanh toán QR','Vé kích hoạt tự động, không chờ quầy'],[1,'Camera AI 24/7','Nhận diện xe, giám sát liên tục'],[10,'Gia hạn dễ dàng','Cộng tiếp ngày từ hạn cũ']]
 return '<div class="perkStrip"><div class="fInner">'+perks.map(([n,t,d])=>'<div><i>'+ic(n)+'</i><span><b>'+t+'</b><small>'+d+'</small></span></div>').join('')+'</div></div>'
  +'<footer class="siteFoot"><div class="fInner"><div class="fGrid"><div class="fAbout"><div class="fBrand"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b><span><strong>SmartParking <em>AI</em></strong><small>Bãi đỗ xe ngoài trời An Phú</small></span></div><p>Tìm chỗ, giữ chỗ và thanh toán gửi xe ngay trên điện thoại. '+ids.length+' ô đỗ, giám sát camera AI 24/7.</p><div class="payBadges"><span>'+ic(4)+'Chuyển khoản QR</span><span>'+ic(10)+'Tiền mặt</span></div></div>'
  +'<div><h4>Dịch vụ</h4>'+btn('Tìm chỗ đỗ',"visit('timcho')",'fl')+btn('Đăng ký vé tháng',"visit('dangky')",'fl')+btn('Xe của tôi',"visit('xecuatoi')",'fl')+btn('Thanh toán',"visit('thanhtoan')",'fl')+'</div>'
  +'<div><h4>Hỗ trợ khách hàng</h4>'+btn('Hướng dẫn gửi xe','guideModal()','fl')+btn('Bảng giá','tariffModal()','fl')+btn('Quy định bãi xe','policyModal()','fl')+btn('Câu hỏi thường gặp',"visit('hotro')",'fl')+'</div>'
  +'<div><h4>Liên hệ</h4><p>'+contact.address+'</p><p>Hotline <b>'+contact.hotline+'</b></p><p>'+contact.email+'</p><p>'+contact.hours+'</p></div></div>'
  +'<div class="fBottom"><span>© '+y+' SmartParking AI · Phát triển bởi Data Minds</span><span>'+btn('Hỏi ParkAI',"document.querySelector('.botLaunch')?.click()",'simple')+btn('Đăng xuất','logout()','simple')+'</span></div></div></footer>'
}

/* ---------- Danh sách vé tháng (quản lý) ---------- */
let memberFilter='all'
function memberState(p){const l=Math.round((new Date(p.end)-new Date(today()))/864e5);return {l,k:l<0?'ended':l<=7?'soon':'ok'}}
function people(){
 const title=page==5?'Khách hàng có vé':'Danh sách vé tháng'
 const list=[...db.people].sort((a,b)=>a.end<b.end?-1:1)
 const cnt={all:list.length,ok:0,soon:0,ended:0};list.forEach(p=>cnt[memberState(p).k]++)
 const items=list.map((p,n)=>{
  const name=customerLabel(p),{l,k}=memberState(p),pct=Math.max(0,Math.min(100,l/365*100*(l>30?1:12.17)))
  const bar=Math.max(4,Math.min(100,l<0?100:l>=30?100:l/30*100))
  return '<div class="memberRow mr2 st-'+k+'" data-k="'+k+'" style="--d:'+Math.min(n,12)*.035+'s"><strong><i>'+esc(name.slice(0,1).toUpperCase())+'</i><span><b class="mrName">'+esc(name)+'</b><small>'+(p.uid?'Tài khoản web':'Tạo tại quầy')+'</small></span></strong>'
   +'<b class="plate mrPlate">'+esc(plateFmt(p.plate))+'</b>'
   +'<span class="mrType '+(p.fixed?'fx':'')+'">'+(p.fixed?'<em>Cố định</em> ô '+esc(p.fixed):'<em>Linh hoạt</em>')+'</span>'
   +'<span class="mrEnd"><b>'+dateVN(p.end)+'</b><span class="mrBar"><i style="width:'+bar+'%"></i></span><small>'+(l<0?'Quá hạn '+(-l)+' ngày':'Còn '+l+' ngày')+'</small></span>'
   +'<span class="tag mrTag">'+(k=='ended'?'Hết hạn':k=='soon'?'Sắp hết hạn':'Còn hạn')+'</span></div>'
 }).join('')
 const chip=(k,t)=>'<button type="button" class="mfChip'+(memberFilter==k?' on':'')+'" data-f="'+k+'" onclick="setMemberFilter(\''+k+'\')">'+t+'<b>'+cnt[k]+'</b></button>'
 return '<article class="directory dir2">'+bar(page==5?5:4,title+' · '+db.people.length,go('+ Tạo vé','addPass()'))+'<div class="pad">'
  +'<div class="mfTools"><input class="findMember" type="search" placeholder="Tìm theo tên, biển số hoặc loại vé" aria-label="Tìm vé" oninput="searchMembers(this.value)"><div class="mfChips">'+chip('all','Tất cả')+chip('ok','Còn hạn')+chip('soon','Sắp hết hạn')+chip('ended','Hết hạn')+'</div></div>'
  +'<div class="memberTable"><div class="memberRowHead"><span>Chủ xe</span><span>Biển số</span><span>Loại vé</span><span>Hết hạn</span><span>Trạng thái</span></div>'+items
  +'<div class="blank mfBlank" id="noMatches" '+(items?'hidden':'')+'><span class="mfEmpty">🔎</span>'+(items?'Không tìm thấy vé phù hợp.':'Chưa có vé tháng.')+'</div></div></div></article>'
}
function setMemberFilter(k){memberFilter=k;document.querySelectorAll('.mfChip').forEach(b=>b.classList.toggle('on',b.dataset.f==k));searchMembers(document.querySelector('.findMember')?.value||'')}
function searchMembers(value){
 const fold=t=>t.normalize('NFD').replace(/[\u0300-\u036f. -]/g,'').toLowerCase().replaceAll('đ','d')
 let total=0
 for(const r of document.querySelectorAll('.memberRow')){
  r.hidden=!fold(r.textContent).includes(fold(value))||(memberFilter!='all'&&r.dataset.k!=memberFilter)
  if(!r.hidden)total++
 }
 const nm=$('#noMatches');if(nm)nm.hidden=!!total
}

function opsGuideModal(){
 const st=[['Đầu ca','Mở Tổng quan, kiểm tra số ô trống, camera AI và các ô đang khóa hoặc đang giữ.'],['Xe vào','Vào mục Xe ra vào, nhập biển số và chọn ô. Hệ thống tự nhận vé tháng còn hạn để miễn phí.'],['Xe ra','Chọn xe trong danh sách đang trong bãi. Hệ thống tự tính phí; thu tiền mặt hoặc cho khách quét mã QR, rồi in phiếu thu.'],['Đơn vé tháng','Đối chiếu đơn chờ thu ở mục Vé tháng. Đơn chuyển khoản QR tự kích hoạt; đơn tiền mặt bấm Xác nhận thu sau khi nhận đủ tiền.'],['Sự cố','Khóa ô hư hỏng hoặc bị chiếm sai, ghi lại biển số và báo kỹ thuật. Không chia sẻ mật khẩu tài khoản quản lý.'],['Cuối ca','Xem Báo cáo doanh thu trong ngày, xuất Excel lịch sử ra vào và đối chiếu tiền mặt với số liệu hệ thống.']]
 modal('Quy trình vận hành ca trực','<ol class="opsSteps">'+st.map(([t,d],i)=>'<li style="--d:'+(i*.05)+'s"><span>'+(i+1)+'</span><div><b>'+t+'</b><p>'+d+'</p></div></li>').join('')+'</ol><div class="row" style="gap:8px;margin-top:14px">'+go('Mở Xe ra vào','jump(9)')+btn('Biểu phí áp dụng','tariffModal()')+'</div>')
}
