/* ============================================================
   Trình thiết lập sơ đồ theo camera (chỉ quản lý)
   Nháp → xem trước → xác nhận áp dụng. Không đụng tới trạng thái ô đang vận hành.
   ============================================================ */
const MAPED=(()=>{
 let st=null      // {map, tool, pending:[], photo, opacity, sel}
 let open=false
 const clone=o=>JSON.parse(JSON.stringify(o))
 function source(){
  if(db.lotmap?.draft)return {from:'draft',map:clone(db.lotmap.draft)}
  if(db.lotmap?.published)return {from:'published',map:clone(db.lotmap.published)}
  if(db.layout?.z&&Object.keys(db.layout.z).length)return {from:'camera',map:{ratio:db.layout.ratio,z:clone(db.layout.z),lanes:[],obstacles:[],gates:{}}}
  return null
 }
 function start(kind){
  if(kind=='camera'){
   if(!db.layout?.z)return toast('Chưa có vùng camera đã lưu. Vào Camera AI, vẽ và lưu vùng đỗ trước.')
   st={map:{ratio:db.layout.ratio,z:clone(db.layout.z),lanes:[],obstacles:[],gates:{}},tool:'select',pending:[],photo:null,opacity:.45}
  }else if(kind=='preset'){
   st={map:{ratio:Vision.ratio,z:Vision.layout(),lanes:[],obstacles:[],gates:{}},tool:'select',pending:[],photo:typeof cameraPreview=='string'?cameraPreview:null,opacity:.45}
  }else{
   const s=source();if(!s)return toast('Chưa có dữ liệu vùng đỗ.')
   st={map:s.map,tool:'select',pending:[],photo:null,opacity:.45}
   if(!st.photo&&typeof cameraPreview=='string'&&Math.abs(st.map.ratio-Vision.ratio)<.02)st.photo=cameraPreview
  }
  open=true;repaint()
 }
 function suggest(){if(!st)return;const add=DYN.suggestLanes(st.map.z,st.map.ratio);if(!add.length)return toast('Không tìm thấy khoảng trống đủ rộng giữa các dãy ô.');st.map.lanes=st.map.lanes.filter(l=>l.ok).concat(add);toast('Đã gợi ý '+add.length+' làn đường. Hãy kiểm tra và xác nhận từng làn.');repaint()}
 function tool(t){st.tool=t;st.pending=[];repaint()}
 function pt(e){const sv=e.currentTarget,r=sv.getBoundingClientRect(),VH=DYN.VW/st.map.ratio;return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))]}
 function down(e){
  if(!st)return;const p=pt(e)
  if(st.tool=='lane'){st.pending.push(p);repaint();return}
  if(st.tool=='in'||st.tool=='out'){st.map.gates[st.tool]=p;st.tool='select';repaint();return}
  if(st.tool=='obstacle'){st.drag={a:p,b:p};e.currentTarget.setPointerCapture(e.pointerId)}
 }
 function move(e){if(st?.drag){st.drag.b=pt(e);const r=document.getElementById('meDrag');if(r){const [x,y,w,h]=box(st.drag);r.setAttribute('x',x*DYN.VW);r.setAttribute('y',y*DYN.VW/st.map.ratio);r.setAttribute('width',w*DYN.VW);r.setAttribute('height',h*DYN.VW/st.map.ratio)}}}
 function up(){if(st?.drag){const [x,y,w,h]=box(st.drag);st.drag=null;if(w>.01&&h>.01)st.map.obstacles.push({x,y,w,h});repaint()}}
 const box=d=>[Math.min(d.a[0],d.b[0]),Math.min(d.a[1],d.b[1]),Math.abs(d.a[0]-d.b[0]),Math.abs(d.a[1]-d.b[1])]
 function finishLane(){if(st.pending.length<2)return toast('Làn cần ít nhất 2 điểm.');st.map.lanes.push({pts:st.pending,ok:true,dir:'two'});st.pending=[];st.tool='select';repaint()}
 function laneOk(i,v){st.map.lanes[i].ok=v;repaint()}
 function laneAllOk(){st.map.lanes.forEach(l=>l.ok=true);repaint()}
 function laneDir(i){const l=st.map.lanes[i];l.dir=l.dir=='fwd'?'two':'fwd';repaint()}
 function laneFlip(i){st.map.lanes[i].pts.reverse();repaint()}
 function laneDel(i){st.map.lanes.splice(i,1);repaint()}
 function obsDel(i){st.map.obstacles.splice(i,1);repaint()}
 function photo(input){const f=input.files?.[0];if(!f)return;const img=new Image(),u=URL.createObjectURL(f);img.onload=()=>{const r=img.naturalWidth/img.naturalHeight;if(Math.abs(r-st.map.ratio)>.03){toast('Tỷ lệ ảnh khác vùng đã lưu ('+r.toFixed(2)+' so với '+st.map.ratio.toFixed(2)+'). Hãy dùng đúng ảnh đã vẽ vùng.');URL.revokeObjectURL(u);return}st.photo=u;repaint()};img.src=u}
 function opacity(v){st.opacity=+v;const im=document.querySelector('#meCanvas image.mePhoto');if(im)im.setAttribute('opacity',v)}
 async function save(action){
  if(action=='publish'){
   const ok=st.map.lanes.filter(l=>l.ok).length,miss=DYN.missing(st.map).length
   if(!ok)return toast('Cần xác nhận ít nhất một làn đường.')
   if(!st.map.gates.in)return toast('Cần đặt cổng vào.')
   if(!confirm('Áp dụng sơ đồ theo camera cho quản lý và khách hàng?\n\n· '+Object.keys(st.map.z).length+' ô có vùng camera'+(miss?'\n· '+miss+' ô chưa có vùng: hiển thị ở danh sách riêng, không tự suy đoán vị trí':'')+'\n· '+ok+' làn đã xác nhận dùng để dẫn đường\n\nTrạng thái ô đang vận hành không thay đổi.'))return
  }
  await send('lotmap',{action,map:st.map})
 }
 async function unpublish(){if(confirm('Quay về sơ đồ thiết kế mặc định? Bản nháp vẫn được giữ.'))await send('lotmap',{action:'unpublish'})}
 function close(){open=false;st=null;repaint()}
 function repaint(){const el=document.getElementById('mapEditor');if(el)el.outerHTML=panel()}

 function panel(){
  if(guest())return ''
  const pub=db.lotmap?.published,draft=db.lotmap?.draft,zones=db.layout?.z?Object.keys(db.layout.z).length:0
  const head='<div class="meHead"><div><b>Sơ đồ theo camera</b><small>Dựng mặt bằng 2D đúng vị trí, hướng và kích thước các vùng đỗ trên ảnh camera.</small></div>'
   +'<span class="meBadge '+(pub?'on':'')+'">'+(pub?'Đang áp dụng · '+esc(pub.published_at||''):'Đang dùng sơ đồ thiết kế')+'</span></div>'
  if(!open||!st){
   return '<article class="mapEditor" id="mapEditor">'+head
    +'<div class="meStart"><div class="meInfo"><span>Vùng camera đã lưu <b>'+zones+'/'+ids.length+'</b></span><span>Bản nháp <b>'+(draft?Object.keys(draft.z).length+' ô':'chưa có')+'</b></span></div>'
    +'<div class="row">'+(draft||pub?go('Tiếp tục chỉnh sửa',"MAPED.start('resume')"):'')+btn('Tạo nháp từ vùng camera',"MAPED.start('camera')",zones?'':'off')
    +btn('Dùng vùng mẫu của ảnh mặc định',"MAPED.start('preset')")+(pub?btn('Về sơ đồ thiết kế','MAPED.unpublish()'):'')+'</div></div></article>'
  }
  const m=st.map,miss=DYN.missing(m),VH=DYN.VW/m.ratio
  const lanes=m.lanes.map((l,i)=>'<div class="meLane '+(l.ok?'ok':'')+'"><b>Làn '+(i+1)+'</b><small>'+l.pts.length+' điểm · '+(l.dir=='fwd'?'một chiều':'hai chiều')+'</small>'
   +'<label class="meChk"><input type="checkbox" '+(l.ok?'checked':'')+' onchange="MAPED.laneOk('+i+',this.checked)"> Xác nhận</label>'
   +'<button type="button" onclick="MAPED.laneDir('+i+')">'+(l.dir=='fwd'?'⇄':'→')+'</button>'+(l.dir=='fwd'?'<button type="button" onclick="MAPED.laneFlip('+i+')" title="Đảo chiều">⟲</button>':'')
   +'<button type="button" class="del" onclick="MAPED.laneDel('+i+')" aria-label="Xóa làn">✕</button></div>').join('')||'<p class="note">Chưa có làn. Bấm “Gợi ý làn” hoặc tự vẽ.</p>'
  const pend=st.pending.length?'<polyline class="mePending" points="'+st.pending.map(([x,y])=>x*DYN.VW+','+y*VH).join(' ')+'"/>'+st.pending.map(([x,y])=>'<circle class="mePt" cx="'+x*DYN.VW+'" cy="'+y*VH+'" r="6"/>').join(''):''
  const extra=pend+'<rect id="meDrag" class="meDrag" x="0" y="0" width="0" height="0"/>'
   +m.obstacles.map((b,i)=>'<text class="meDel" x="'+(b.x+b.w)*DYN.VW+'" y="'+(b.y*VH+14)+'" onclick="event.stopPropagation();MAPED.obsDel('+i+')">✕</text>').join('')
  const canvas=DYN.svg(m,'',{editing:true,photo:st.photo,photoOpacity:st.opacity,extra}).replace('<svg class="lmSvg dmSvg"','<svg id="meCanvas" class="lmSvg dmSvg meCanvas tool-'+st.tool+'" onpointerdown="MAPED.down(event)" onpointermove="MAPED.move(event)" onpointerup="MAPED.up(event)"').replace('<image href="'+st.photo+'"','<image class="mePhoto" href="'+st.photo+'"')
  const T=(k,t)=>'<button type="button" class="meTool'+(st.tool==k?' on':'')+'" onclick="MAPED.tool(\''+k+'\')">'+t+'</button>'
  const okN=m.lanes.filter(l=>l.ok).length
  return '<article class="mapEditor" id="mapEditor">'+head
   +'<div class="meSteps"><span class="'+(Object.keys(m.z).length?'done':'')+'">1. Vùng đỗ <b>'+Object.keys(m.z).length+'/'+ids.length+'</b></span><span class="'+(okN?'done':'')+'">2. Làn đã xác nhận <b>'+okN+'/'+m.lanes.length+'</b></span><span class="'+(m.gates.in?'done':'')+'">3. Cổng vào '+(m.gates.in?'✓':'—')+' · ra '+(m.gates.out?'✓':'—')+'</span><span>4. Xem trước & áp dụng</span></div>'
   +'<div class="meTools">'+T('select','Chọn')+T('lane','✎ Vẽ làn')+(st.tool=='lane'?go('Xong làn ('+st.pending.length+' điểm)','MAPED.finishLane()'):'')+T('in','⊕ Cổng vào')+T('out','⊖ Cổng ra')+T('obstacle','▭ Vật cản')
   +btn('✨ Gợi ý làn','MAPED.suggest()')+(m.lanes.some(l=>!l.ok)?btn('Xác nhận tất cả làn','MAPED.laneAllOk()'):'')+'</div>'
   +'<div class="meGrid"><div class="meCanvasWrap">'+canvas
   +'<div class="mePhotoBar"><label class="meFile">Ảnh gốc để so khớp<input type="file" accept="image/*" onchange="MAPED.photo(this)"></label>'+(st.photo?'<label>Độ mờ ảnh <input type="range" min="0" max="1" step=".05" value="'+st.opacity+'" oninput="MAPED.opacity(this.value)"></label>':'<small>Ảnh chỉ dùng trên máy bạn để so khớp, không tải lên máy chủ.</small>')+'</div></div>'
   +'<div class="meSide"><h4>Làn đường</h4><p class="note">Làn gợi ý (nét cam) chưa được dùng để dẫn đường cho tới khi bạn tích “Xác nhận”.</p>'+lanes
   +'<h4>Vật cản / đảo</h4><p class="note">'+(m.obstacles.length?m.obstacles.length+' vật cản · bấm ✕ trên sơ đồ để xóa':'Chọn “Vật cản” rồi kéo trên sơ đồ.')+'</p>'
   +(miss.length?'<h4>Ô chưa có vùng camera ('+miss.length+')</h4><p class="note">Không tự suy đoán vị trí. Các ô này hiển thị trong danh sách riêng dưới sơ đồ.</p><div class="meMiss">'+miss.map(i=>'<span>'+i+'</span>').join('')+'</div>':'<p class="okLine">✓ Đủ 68 ô có vùng camera, không có vùng trùng lặp</p>')
   +'</div></div>'
   +'<div class="meFoot">'+btn('Đóng','MAPED.close()')+btn('Lưu nháp',"MAPED.save('draft')")+go('Xác nhận & áp dụng sơ đồ',"MAPED.save('publish')")+'</div></article>'
 }
 return {panel,start,suggest,tool,down,move,up,finishLane,laneOk,laneAllOk,laneDir,laneFlip,laneDel,obsDel,photo,opacity,save,unpublish,close}
})()
