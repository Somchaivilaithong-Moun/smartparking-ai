import ssl
import asyncio, hashlib, json, os, re, secrets, time
from contextlib import contextmanager, asynccontextmanager
from datetime import datetime, date, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit
from threading import BoundedSemaphore
from collections import deque

import pymysql, httpx
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, Request, Response, WebSocket, HTTPException, WebSocketDisconnect
import csv, io, math
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import qrcode, qrcode.image.svg
from starlette.concurrency import run_in_threadpool

env = os.environ
vn = timezone(timedelta(hours=7))
hasher = PasswordHasher()
capacity = BoundedSemaphore(2)
attempts = deque(maxlen=60)
ids = [f'{a}{i:02}' for a in 'ABC' for i in range(1,21 if a=='C' else 25)]   # sơ đồ mặc định khi bãi mới khởi tạo
ID_RE = re.compile(r'^[A-Z][0-9]{2}$')
MAX_SLOTS = 600

def slot_ids(c):
    c.execute('SELECT id FROM slots WHERE active=1')
    return {r['id'] for r in c.fetchall()}

def slot_exists(c,i):
    return isinstance(i,str) and bool(ID_RE.match(i)) and bool(one(c,'SELECT id FROM slots WHERE id=%s AND active=1',i))

def check(ok, msg='Thông tin chưa hợp lệ', code=400):
    if not ok:
        raise HTTPException(code,msg)

def today():
    return datetime.now(vn).date()

# A single Uvicorn worker shares these invalidation hints. SQL remains authoritative.
revision_hint = 0
next_sweep = 0
tls = ssl.create_default_context() if env.get('MYSQL_TLS')=='1' or env.get('RENDER') else None

@contextmanager
def sql():
    with pymysql.connect(host=env['MYSQLHOST'],port=int(env.get('MYSQLPORT',3306)),
        user=env['MYSQLUSER'],password=env['MYSQLPASSWORD'],database=env['MYSQLDATABASE'],
        ssl=tls,read_timeout=15,write_timeout=15,charset='utf8mb4',cursorclass=pymysql.cursors.DictCursor,
        init_command="SET time_zone='+07:00'",connect_timeout=5) as conn:
        with conn.cursor() as c:
            yield c
        conn.commit()

def one(c,q,*params):
    c.execute(q,params)
    return c.fetchone()

def setup():
    with sql() as c:
        for stmt in Path('schema.sql').read_text().split(';'):
            if stmt.strip():
                c.execute(stmt)
        if not one(c,"SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='visits' AND column_name='method'")['n']:
            c.execute("ALTER TABLE visits ADD COLUMN method VARCHAR(10) NOT NULL DEFAULT ''")
        if not one(c,"SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='garage' AND column_name='lotmap'")['n']:
            c.execute('ALTER TABLE garage ADD COLUMN lotmap JSON NULL')
        if not one(c,"SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='slots' AND column_name='active'")['n']:
            c.execute('ALTER TABLE slots ADD COLUMN active TINYINT NOT NULL DEFAULT 1')   # ô bị bỏ khỏi sơ đồ vẫn giữ để lịch sử vé/đơn còn tham chiếu
        c.execute('INSERT IGNORE INTO garage(id) VALUES(1)')
        if not one(c,'SELECT COUNT(*) AS n FROM slots')['n']:      # chỉ tạo 68 ô mặc định khi bãi chưa có ô nào
            c.executemany('INSERT IGNORE INTO slots(id) VALUES(%s)',[(i,) for i in ids])
        if not one(c,'SELECT id FROM users WHERE manager=1'):
            if len(env['ADMIN_PASSWORD'])<12:
                raise ValueError('ADMIN_PASSWORD cần ít nhất 12 ký tự')
            c.execute('INSERT INTO users(email,pwd,manager) VALUES(%s,%s,1)',
                      (env['ADMIN_EMAIL'].strip().lower(),hasher.hash(env['ADMIN_PASSWORD'])))

def audit(c,uid,msg):
    c.execute('INSERT INTO events(uid,message) VALUES(%s,%s)',(uid,msg))
    c.execute('UPDATE garage SET version=version+1 WHERE id=1')

def lock(c):
    one(c,'SELECT id FROM garage WHERE id=1 FOR UPDATE')

def expire(c):
    c.execute("UPDATE slots SET s='free',who='',deadline=0,rev=rev+1 WHERE s='held' AND deadline<=%s",(int(time.time()*1000),))
    if c.rowcount:
        audit(c,None,f'Hết thời gian giữ {c.rowcount} ô')
    c.execute('SELECT fixed FROM passes WHERE fixed IS NOT NULL AND end_date<%s',(today(),))
    for p in c.fetchall():
        c.execute("UPDATE slots SET s=IF(s='lock','free',s),rev=rev+1 WHERE id=%s",(p['fixed'],))
        audit(c,None,'Hết hạn ô riêng '+p['fixed'])
    c.execute('UPDATE passes SET fixed=NULL WHERE fixed IS NOT NULL AND end_date<%s',(today(),))

def invalidate():
    global revision_hint, next_sweep
    revision_hint += 1
    next_sweep = 0

def sweep():
    global next_sweep, revision_hint
    observed = revision_hint
    with sql() as c:
        lock(c)
        before = one(c,'SELECT version FROM garage WHERE id=1')['version']
        expire(c)
        changed = before != one(c,'SELECT version FROM garage WHERE id=1')['version']
        deadline = one(c,"SELECT MIN(deadline) AS due FROM slots WHERE s='held'")['due']
        c.execute('DELETE FROM sessions WHERE expires<=UNIX_TIMESTAMP()')

    # An update committed during this scan must cause another scan.
    if observed == revision_hint:
        midnight = datetime.combine(today()+timedelta(days=1), datetime.min.time(),vn).timestamp()
        next_sweep = min(midnight,deadline/1000 if deadline else midnight)
    if changed:
        revision_hint += 1

async def clock():
    while True:
        try:
            if time.time() >= next_sweep:
                await run_in_threadpool(sweep)
        except pymysql.Error:
            await asyncio.sleep(3)
        await asyncio.sleep(0.5)

@asynccontextmanager
async def lifespan(app):
    for n in range(30):
        try:
            setup()
            sweep()
            break
        except pymysql.OperationalError:
            if n==29: raise
            await asyncio.sleep(2)
    task=asyncio.create_task(clock())
    yield
    task.cancel()

app=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)

@app.middleware('http')
async def headers(req:Request,call_next):
    if req.method=='POST' and req.headers.get('x-parking')!='1':
        return Response(status_code=403)
    r=await call_next(req)
    r.headers['X-Frame-Options']='DENY'
    if req.url.path.startswith('/api/'):
        r.headers['Cache-Control']='no-store'
    return r

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def current(c,req):
    u=one(c,'SELECT id,email,manager FROM users JOIN sessions ON users.id=sessions.uid WHERE token=%s AND expires>UNIX_TIMESTAMP()',digest(req.cookies.get('sp','')))
    check(u,'Vui lòng đăng nhập lại',401)
    return u

@app.get('/live')
def live():
    return {'ok':True}

@app.get('/health')
def health():
    with sql() as c:
        return one(c,'SELECT COUNT(*) AS slots FROM slots WHERE active=1')

@app.post('/api/auth/{mode}')
def auth(mode:str,d:dict,req:Request,res:Response):
    if mode=='logout':
        with sql() as c:
            c.execute('DELETE FROM sessions WHERE token=%s',(digest(req.cookies.get('sp','')),))
        invalidate()
        res.delete_cookie('sp')
        return {}
    check(mode in ('register','login'))
    email=str(d.get('email','')).strip().lower()
    pwd=d.get('password')
    check(len(email)<=190 and re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email),'Kiểm tra lại email')
    check(isinstance(pwd,str) and 10<=len(pwd)<=128,'Mật khẩu cần 10 đến 128 ký tự')
    with capacity,sql() as c:
        check(len(attempts)<60 or time.time()-attempts[0]>60,'Vui lòng thử lại sau một phút',429)
        attempts.append(time.time())
        if mode=='register':
            try:
                c.execute('INSERT INTO users(email,pwd) VALUES(%s,%s)',(email,hasher.hash(pwd)))
            except pymysql.IntegrityError:
                raise HTTPException(409,'Email đã đăng ký')
            uid=c.lastrowid
        else:
            u=one(c,'SELECT id,pwd FROM users WHERE email=%s',email)
            try:
                check(u and hasher.verify(u['pwd'],pwd),'Sai email hoặc mật khẩu',401)
            except VerifyMismatchError:
                raise HTTPException(401,'Sai email hoặc mật khẩu')
            uid=u['id']
        token=secrets.token_urlsafe(32)
        c.execute('INSERT INTO sessions VALUES(%s,%s,UNIX_TIMESTAMP()+43200)',(digest(token),uid))
        res.set_cookie('sp',token,httponly=True,secure=env.get('COOKIE_SECURE','1')=='1',samesite='lax',max_age=43200)
    return {}

@app.get('/api/state')
def state(req:Request):
    with sql() as c:
        u=current(c,req)
        admin=u['manager']
        g=one(c,'SELECT version,layout,lotmap FROM garage WHERE id=1')
        c.execute("SELECT name,plate,COALESCE(fixed,'') fixed,end_date AS `end` FROM passes WHERE %s OR uid=%s ORDER BY end_date DESC",(admin,u['id']))
        people=c.fetchall()
        c.execute("SELECT id,name,plate,COALESCE(fixed,'') fixed,days,total,method,status,created,confirmedAt,start_date AS start,end_date AS `end` FROM orders WHERE %s OR uid=%s ORDER BY created DESC",(admin,u['id']))
        orders=c.fetchall()
        for row in [*people,*orders]:
            row['type']='Cố định' if row['fixed'] else 'Linh hoạt'
        c.execute('SELECT id,s,who,deadline AS `until`,rev FROM slots WHERE active=1')
        slots={r['id']:r for r in c.fetchall()}
        log=[]
        if admin:
            c.execute('SELECT created,message FROM events ORDER BY id DESC LIMIT 120')
            log=[[r['created'].strftime('%d/%m %H:%M'),r['message']] for r in c.fetchall()]
        else:
            for r in slots.values():
                if r['who'] not in {p['plate'] for p in people}:
                    r['who']=''
        c.execute('SELECT slot,plate,kind,entered FROM visits WHERE left_at IS NULL')
        inside={}
        mine={p['plate'] for p in people}
        for r in c.fetchall():
            if admin or r['plate'] in mine:
                inside[r['slot']]=dict(plate=r['plate'],kind=r['kind'],entered=int(r['entered'].replace(tzinfo=vn).timestamp()*1000))
        mylog=[]
        if not admin:
            c.execute('SELECT created,message FROM events WHERE uid=%s ORDER BY id DESC LIMIT 40',(u['id'],))
            mylog=[[r['created'].strftime('%d/%m/%Y %H:%M'),r['message']] for r in c.fetchall()]
        visits=[]
        if not admin and mine:
            c.execute('SELECT plate,slot,kind,entered,left_at,fee FROM visits WHERE plate IN %s ORDER BY id DESC LIMIT 20',(tuple(mine),))
            visits=[visit_row(r) for r in c.fetchall()]
        return dict(me=u,aiProvider=provider(),people=people,orders=orders,slots=slots,log=log,version=g['version'],
                    inside=inside,visits=visits,mylog=mylog,tariff=TARIFF,
                    layout=json.loads(g['layout']) if admin and g['layout'] else None,
                    lotmap=lotmap_view(g.get('lotmap'),admin))

def version(ws):
    with sql() as c:
        return [current(c,ws)['id'],one(c,'SELECT version FROM garage WHERE id=1')['version']]

@app.websocket('/ws')
async def ws_feed(ws:WebSocket):
    if urlsplit(ws.headers.get('origin','')).netloc!=ws.headers.get('host'):
        return await ws.close()
    await ws.accept()
    last=None
    seen=-1
    refresh=0
    try:
        while True:
            if seen!=revision_hint or time.monotonic()>=refresh:
                seen=revision_hint
                v=await run_in_threadpool(version,ws)
                refresh=time.monotonic()+90
                if last!=v:
                    await ws.send_json(v)
                    last=v
            try:
                await asyncio.wait_for(ws.receive_text(),1)
            except asyncio.TimeoutError:
                pass
    except HTTPException:
        await ws.close(code=4401)
    except WebSocketDisconnect:
        pass

def free_slot(c,i):
    check(slot_exists(c,i) and one(c,'SELECT s FROM slots WHERE id=%s',i)['s']=='free','Ô đã thay đổi. Vui lòng chọn ô khác',409)

def plate_of(d):
    p=re.sub(r'[. -]','',str(d.get('plate','')).upper())
    check(re.fullmatch('[0-9]{2}[A-Z]{1,2}[0-9]{4,5}',p),'Kiểm tra biển số xe')
    return p

def ticket(c,u,d,mode):
    uid=u['id']
    if mode in ('pay','cancel'):
        check(isinstance(d.get('id'),str))
        row=one(c,'SELECT * FROM orders WHERE id=%s',d['id'])
        check(row and (u['manager'] or (mode=='cancel' and row['uid']==uid)),'Không có quyền',403)
        check(row['status']=='pending','Đơn đã xử lý',409)
        c.execute("UPDATE payments SET status='cancel' WHERE kind='order' AND ref=%s AND status='pending'",(row['id'],))
        if mode=='cancel':
            c.execute("UPDATE orders SET status='cancel' WHERE id=%s",(row['id'],))
            return 'Hủy đơn '+row['id']
        d=row
        uid=row['uid']
    elif mode=='desk':
        check(u['manager'],'Không có quyền',403)
        uid=None
        if d.get('email'):
            account=one(c,'SELECT id FROM users WHERE email=%s AND manager=0',str(d['email']).strip())
            check(account,'Chưa có tài khoản khách với email này')
            uid=account['id']
    p=plate_of(d)
    name=str(d.get('name','')).strip()
    check(2<=len(name)<=60,'Kiểm tra họ tên')
    fixed=d.get('fixed') or None
    # Gia hạn: xe đã có vé còn hạn thuộc cùng tài khoản khách.
    current_pass=one(c,'SELECT * FROM passes WHERE plate=%s AND end_date>=%s',p,today())
    renew=bool(current_pass and uid is not None and current_pass['uid']==uid and mode in ('new','pay'))
    if renew:
        fixed=current_pass['fixed']
    else:
        if fixed:
            free_slot(c,fixed)
        check(not current_pass and not one(c,'SELECT id FROM slots WHERE who=%s',p),'Xe đã có vé hoặc còn trong bãi',409)
    if mode!='pay':
        check(not one(c,"SELECT id FROM orders WHERE plate=%s AND status='pending'",p),'Xe đã có đơn chờ thu',409)
    if mode=='new':
        check(not u['manager'],'Hãy dùng tài khoản khách',403)
        days=d.get('days')
        check(type(days)==int and days in TERMS and d.get('method') in ('cash','transfer'))
        check(renew or bool(fixed)==(d.get('type')=='Cố định'),'Chọn vị trí riêng')
        total=(1200000 if fixed else 800000)*TERMS[days]
        code='SP'+secrets.token_hex(5).upper()
        c.execute('INSERT INTO orders(id,uid,name,plate,fixed,days,total,method) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)',
                  (code,uid,name,p,fixed,days,total,d['method']))
        return ('Gia hạn chờ thu · ' if renew else 'Đăng ký chờ thu · ')+code
    if mode=='pay':
        start=current_pass['end_date']+timedelta(days=1) if renew else today()
        end=start+timedelta(days=d['days']-1)
        c.execute("UPDATE orders SET status='paid',confirmedAt=NOW(),start_date=%s,end_date=%s WHERE id=%s",(start,end,d['id']))
        msg=f"{'Gia hạn' if renew else 'Xác nhận thu'} {d['id']} · {d['total']} đ"
    else:
        try:
            end=date.fromisoformat(str(d.get('end')))
        except ValueError:
            raise HTTPException(400,'Kiểm tra ngày hết hạn')
        check(end>=today(),'Ngày hết hạn đã qua')
        msg='Tạo vé tại quầy · '+p
    c.execute('DELETE FROM passes WHERE plate=%s',(p,))
    c.execute('INSERT INTO passes(plate,uid,name,fixed,end_date) VALUES(%s,%s,%s,%s,%s)',(p,uid,name,fixed,end))
    if fixed and not renew:
        c.execute("UPDATE slots SET s='lock',rev=rev+1 WHERE id=%s",(fixed,))
    return msg

def change(c,u,d):
    i,a=d.get('id'),d.get('action')
    check(slot_exists(c,i) and a in ('hold','cancel','enter','arrive','leave','lock','open'))
    r=one(c,'SELECT * FROM slots WHERE id=%s',i)
    check(d.get('rev')==r['rev'],'Trạng thái đã thay đổi, vui lòng kiểm tra lại',409)
    fixed=one(c,'SELECT plate FROM passes WHERE fixed=%s',i)
    admin=u['manager']
    who=r['who']
    deadline=0
    if a=='hold':
        free_slot(c,i)
        w=d.get('plate')
        if admin and w=='Khách vãng lai':
            who=w
        else:
            who=plate_of(d)
            t=one(c,'SELECT uid FROM passes WHERE plate=%s AND fixed IS NULL AND end_date>=%s',who,today())
            check(t and (admin or t['uid']==u['id']),'Cần vé linh hoạt còn hạn của bạn',403)
            check(not one(c,'SELECT id FROM slots WHERE who=%s',who),'Xe đã có chỗ',409)
        s='held'
        deadline=int(time.time()*1000)+900000
    elif a=='enter':
        if fixed:
            check(r['s']=='lock','Ô đang có xe',409)
            who=fixed['plate']
        else:
            check(admin and r['s']=='free','Không thể vào ô này',403)
            who=plate_of(d)
            check(not one(c,"SELECT id FROM slots WHERE who=%s AND s IN ('held','busy')",who),'Xe này đang ở trong bãi',409)
        s='busy'
    elif a in ('lock','open'):
        check(admin and not fixed and r['s']==('free' if a=='lock' else 'lock'),'Không thể khóa hoặc mở ô',403)
        s='lock' if a=='lock' else 'free'
    else:
        check(r['s']==('busy' if a=='leave' else 'held'),'Trạng thái ô không phù hợp',409)
        s='busy' if a=='arrive' else ('lock' if fixed else 'free')
    if not admin:
        owner=one(c,'SELECT end_date FROM passes WHERE uid=%s AND plate=%s',u['id'],who)
        check(owner and (a in ('cancel','leave') or owner['end_date']>=today()),'Bạn không có quyền với ô này',403)
    c.execute('UPDATE slots SET s=%s,who=%s,deadline=%s,rev=rev+1 WHERE id=%s',(s,who if s in ('held','busy') else '',deadline,i))
    labels=dict(hold='Giữ chỗ',cancel='Hủy giữ chỗ',enter='Xe vào',arrive='Đã đỗ',leave='Xe ra',lock='Khóa',open='Mở khóa')
    msg=labels[a]+' · '+i
    if a in ('enter','arrive') and who and who!='Camera 01':
        c.execute('INSERT INTO visits(plate,slot,kind,uid_in) VALUES(%s,%s,%s,%s)',(who,i,pass_kind(c,who,i),u['id']))
        msg+=' · '+who
    elif a=='leave':
        v=one(c,'SELECT id,plate,kind,entered,TIMESTAMPDIFF(SECOND,entered,NOW()) AS secs FROM visits WHERE slot=%s AND left_at IS NULL ORDER BY id DESC LIMIT 1',i)
        if v:
            minutes=max(0,math.ceil(v['secs']/60))
            amount=0 if v['kind']=='thang' else fee(minutes)
            c.execute('UPDATE visits SET left_at=NOW(),fee=%s,method=%s,uid_out=%s WHERE id=%s',(amount,'cash' if amount else '',u['id'],v['id']))
            c.execute("UPDATE payments SET status='cancel' WHERE kind='visit' AND ref=%s AND status='pending'",(str(v['id']),))
            c.execute('UPDATE visits SET left_at=NOW(),uid_out=%s WHERE slot=%s AND left_at IS NULL',(u['id'],i))
            msg+=f" · {v['plate']} · {duration(minutes)} · {amount:,} đ".replace(',','.')
            d['_receipt']=dict(id=v['id'],plate=v['plate'],slot=i,kind=v['kind'],entered=v['entered'].strftime('%d/%m/%Y %H:%M'),
                               left=datetime.now(vn).strftime('%d/%m/%Y %H:%M'),minutes=minutes,fee=amount,method='cash' if amount else '')
            if v['kind']=='thang':
                d['_receipt'].update(pass_info(c,v['plate']))
    return msg

TERMS={30:1,90:3,180:6,365:10}  # số ngày → số tháng tính tiền; vé năm tặng 2 tháng
TARIFF=dict(grace=10,first_hours=2,first=25000,hourly=10000,day_cap=200000)

def fee(minutes):
    # Vé lượt ô tô: miễn phí phút đầu, giá khối đầu, từng giờ tiếp theo, trần mỗi 24 giờ.
    t=TARIFF
    if minutes<=t['grace']:
        return 0
    days,rest=divmod(minutes,1440)
    def block(m):
        if m<=0: return 0
        extra=max(0,math.ceil((m-t['first_hours']*60)/60))
        return min(t['day_cap'],t['first']+extra*t['hourly'])
    return days*t['day_cap']+block(rest)

def duration(minutes):
    h,m=divmod(minutes,60)
    return f'{h} giờ {m} phút' if h and m else (f'{h} giờ' if h else f'{m} phút')

# ---------- Sơ đồ động theo vùng camera ----------
def _num(v,lo=0.0,hi=1.0):
    return type(v) in (int,float) and lo<=v<=hi

def _iou(a,b):
    ix=max(0,min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x']))
    iy=max(0,min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y']))
    inter=ix*iy
    return inter/min(a['w']*a['h'],b['w']*b['h']) if inter else 0

def check_lotmap(d):
    """Kiểm tra cấu hình sơ đồ: tọa độ chuẩn hóa 0..1, số lượng giới hạn, không trùng vùng đỗ."""
    ratio=d.get('ratio');z=d.get('z');lanes=d.get('lanes',[]);obs=d.get('obstacles',[]);gates=d.get('gates',{})
    check(_num(ratio,.2,8),'Tỷ lệ ảnh không hợp lệ')
    check(isinstance(z,dict) and 0<len(z)<=MAX_SLOTS and all(isinstance(k,str) and ID_RE.match(k) for k in z),'Danh sách vùng đỗ không hợp lệ')
    for b in z.values():
        check(isinstance(b,dict) and set(b)==set('xywh') and all(_num(b[k]) for k in 'xywh') and b['w']>=.004 and b['h']>=.004
              and b['x']+b['w']<=1.0001 and b['y']+b['h']<=1.0001,'Tọa độ vùng đỗ không hợp lệ')
    keys=sorted(z)
    dup=[(a,b) for n,a in enumerate(keys) for b in keys[n+1:] if _iou(z[a],z[b])>.35]
    check(not dup,'Vùng đỗ bị trùng: '+', '.join(f'{a}–{b}' for a,b in dup[:6]))
    check(isinstance(lanes,list) and len(lanes)<=60,'Quá nhiều làn đường')
    for ln in lanes:
        check(isinstance(ln,dict) and isinstance(ln.get('pts'),list) and 2<=len(ln['pts'])<=24
              and all(isinstance(p,list) and len(p)==2 and _num(p[0]) and _num(p[1]) for p in ln['pts'])
              and type(ln.get('ok',False))==bool and ln.get('dir','two') in ('two','fwd'),'Làn đường không hợp lệ')
    check(isinstance(obs,list) and len(obs)<=40 and all(isinstance(b,dict) and set(b)==set('xywh') and all(_num(b[k]) for k in 'xywh') for b in obs),'Vật cản không hợp lệ')
    walk=d.get('walk',[])
    check(isinstance(walk,list) and len(walk)<=10 and all(isinstance(b,dict) and set(b)==set('xywh') and all(_num(b[k]) for k in 'xywh') for b in walk),'Lối đi bộ không hợp lệ')
    check(isinstance(gates,dict) and set(gates)<= {'in','out'} and all(isinstance(p,list) and len(p)==2 and _num(p[0]) and _num(p[1]) for p in gates.values()),'Cổng không hợp lệ')
    return dict(ratio=float(ratio),z={k:{c:float(v[c]) for c in 'xywh'} for k,v in z.items()},
                lanes=[dict(pts=[[float(x),float(y)] for x,y in ln['pts']],ok=bool(ln.get('ok')),dir=ln.get('dir','two')) for ln in lanes],
                obstacles=[{c:float(b[c]) for c in 'xywh'} for b in obs],walk=[{c:float(b[c]) for c in 'xywh'} for b in walk],gates={k:[float(v[0]),float(v[1])] for k,v in gates.items()})

def save_lotmap(c,d):
    action=d.get('action')
    check(action in ('draft','publish','unpublish'),'Thao tác không hợp lệ')
    row=one(c,'SELECT lotmap FROM garage WHERE id=1')
    cur=json.loads(row['lotmap']) if row and row['lotmap'] else {}
    if action=='unpublish':
        cur['published']=None
        c.execute('UPDATE garage SET lotmap=%s WHERE id=1',(json.dumps(cur),))
        return 'Đã chuyển về sơ đồ thiết kế mặc định'
    m=check_lotmap(d.get('map') or {})
    ex=slot_ids(c)
    check(all(k in ex for k in m['z']),'Sơ đồ có mã ô chưa tồn tại trong hệ thống')
    if action=='draft':
        cur['draft']=m
        c.execute('UPDATE garage SET lotmap=%s WHERE id=1',(json.dumps(cur),))
        return f"Đã lưu nháp sơ đồ · {len(m['z'])} ô"
    ok=[ln for ln in m['lanes'] if ln['ok']]
    check(ok,'Cần xác nhận ít nhất một làn đường trước khi áp dụng')
    check('in' in m['gates'],'Cần đặt cổng vào trước khi áp dụng')
    m['lanes']=ok                                   # chỉ làn đã xác nhận được dùng để dẫn đường
    m['published_at']=datetime.now(vn).strftime('%d/%m/%Y %H:%M')
    cur['draft']=d.get('map') and check_lotmap(d['map'])
    cur['published']=m
    c.execute('UPDATE garage SET lotmap=%s WHERE id=1',(json.dumps(cur),))
    return f"Đã áp dụng sơ đồ theo camera · {len(m['z'])} ô"

def apply_autolayout(c,d):
    """Áp dụng sơ đồ do Camera AI tự nhận diện sau khi quản lý xác nhận.
    Đồng bộ danh sách ô theo ảnh, nhưng không xóa ô đang có xe / giữ chỗ / khóa / gắn vé cố định hoặc đơn chờ."""
    m=check_lotmap(d)
    check(len(m['z'])>=2,'Cần ít nhất 2 ô đỗ để áp dụng')
    m['lanes']=[ln for ln in m['lanes'] if ln['ok']]
    check(m['lanes'],'Chưa có làn đường để dẫn đường')
    check('in' in m['gates'],'Chưa xác định được cổng vào')
    new=set(m['z']);cur=slot_ids(c);rem=sorted(cur-new);add=sorted(new-cur)
    c.execute('SELECT id,s FROM slots WHERE active=1 FOR UPDATE')
    st={r['id']:r['s'] for r in c.fetchall()}
    c.execute('SELECT fixed FROM passes WHERE fixed IS NOT NULL')
    fixed={r['fixed'] for r in c.fetchall()}
    c.execute("SELECT fixed FROM orders WHERE fixed IS NOT NULL AND status IN ('pending','Chờ thanh toán','Chờ xác nhận')")
    fixed|={r['fixed'] for r in c.fetchall()}
    names={'busy':'đang có xe','held':'đang giữ chỗ','lock':'đang khóa'}
    bad=[f"{i} ({names[st[i]]})" for i in rem if st.get(i)!='free']+[f'{i} (ô riêng vé cố định)' for i in rem if st.get(i)=='free' and i in fixed]
    check(not bad,'Chưa thể áp dụng vì sơ đồ mới bỏ các ô đang sử dụng: '+', '.join(bad[:8])+('…' if len(bad)>8 else '')+'. Hãy giải phóng các ô này hoặc giữ lại trong sơ đồ.',409)
    if rem:
        c.executemany("UPDATE slots SET active=0,s='free',who='',deadline=0,rev=rev+1 WHERE id=%s",[(i,) for i in rem])
    if add:
        c.executemany("INSERT INTO slots(id) VALUES(%s) ON DUPLICATE KEY UPDATE active=1,s='free',who='',deadline=0,rev=rev+1",[(i,) for i in add])
    c.execute('UPDATE garage SET layout=%s WHERE id=1',(json.dumps(dict(z=m['z'],ratio=m['ratio'])),))
    row=one(c,'SELECT lotmap FROM garage WHERE id=1')
    lm=json.loads(row['lotmap']) if row and row['lotmap'] else {}
    m['published_at']=datetime.now(vn).strftime('%d/%m/%Y %H:%M');m['source']='auto'
    lm['draft']=m;lm['published']=m
    c.execute('UPDATE garage SET lotmap=%s WHERE id=1',(json.dumps(lm),))
    extra=(f' · thêm {len(add)} ô' if add else '')+(f' · bỏ {len(rem)} ô' if rem else '')
    return f"Đã áp dụng sơ đồ tự động · {len(m['z'])} ô{extra}"

def save_geo(c,d):
    """Vị trí cổng bãi trên bản đồ (quản lý chọn trên bản đồ, hệ thống tự lưu tọa độ)."""
    def pt(p):
        check(isinstance(p,dict) and type(p.get('lat')) in (int,float) and type(p.get('lng')) in (int,float)
              and -90<=p['lat']<=90 and -180<=p['lng']<=180,'Vị trí không hợp lệ')
        return {'lat':round(float(p['lat']),6),'lng':round(float(p['lng']),6)}
    g={'in':pt(d.get('in'))}
    if d.get('out') is not None: g['out']=pt(d['out'])
    addr=str(d.get('address') or '').strip()[:200]
    g['address']=addr
    g['updated']=datetime.now(vn).strftime('%d/%m/%Y %H:%M')
    row=one(c,'SELECT lotmap FROM garage WHERE id=1')
    cur=json.loads(row['lotmap']) if row and row['lotmap'] else {}
    cur['geo']=g
    c.execute('UPDATE garage SET lotmap=%s WHERE id=1',(json.dumps(cur),))
    return 'Đã lưu vị trí bãi xe'

def lotmap_view(raw,admin):
    cur=json.loads(raw) if raw else {}
    out={'published':cur.get('published'),'geo':cur.get('geo')}
    if admin:
        out['draft']=cur.get('draft')
    return out

def pass_info(c,plate):
    """Thông tin vé tháng để in trên phiếu xác nhận gửi xe."""
    p=one(c,'SELECT fixed,end_date FROM passes WHERE plate=%s',plate)
    if not p:
        return {}
    o=one(c,"SELECT days,total,method FROM orders WHERE plate=%s AND status='paid' ORDER BY confirmedAt DESC,created DESC LIMIT 1",plate)
    unit=1200000 if p['fixed'] else 800000
    return dict(pass_type='Vé tháng cố định · ô '+p['fixed'] if p['fixed'] else 'Vé tháng linh hoạt',
                pass_end=p['end_date'].strftime('%d/%m/%Y'),pass_unit=unit,
                pass_days=o['days'] if o else None,pass_total=o['total'] if o else None,
                pass_paid=True,pass_method=(o['method'] if o else ''))

def pass_kind(c,plate,slot_id):
    if one(c,'SELECT plate FROM passes WHERE plate=%s AND end_date>=%s',plate,today()):
        return 'thang'
    return 'luot'

@app.post('/api/update/{mode}')
def update(mode:str,d:dict,req:Request):
    with sql() as c:
        lock(c)
        u=current(c,req)
        expire(c)
        if mode in ('new','desk','cancel','pay'):
            msg=ticket(c,u,d,mode)
        elif mode=='slot':
            msg=change(c,u,d)
        else:
            check(u['manager'],'Không có quyền',403)
            if mode=='camera':
                changes=d.get('changes')
                check(isinstance(changes,list) and 0<len(changes)<=MAX_SLOTS)
                na=[]
                for item in changes:
                    check(isinstance(item,dict) and slot_exists(c,item.get('id')) and item.get('state') in ('free','busy','na'))
                    i=item['id']
                    r=one(c,'SELECT * FROM slots WHERE id=%s',i)
                    # Camera chỉ được đổi ô trống/có xe do camera ghi nhận, hoặc ô chính camera tạm khóa;
                    # không chạm giữ chỗ, khóa của quản lý, xe ghi nhận tại cổng hay ô vé cố định
                    camera_owned=(r['s'] in ('free','busy') and r['who'] in ('','Camera 01')) or (r['s']=='lock' and r['who']=='Camera AI')
                    check(camera_owned and r['rev']==item.get('rev') and not one(c,'SELECT plate FROM passes WHERE fixed=%s',i),'Kiểm tra lại ô '+i,409)
                    st=item['state']
                    check(not (st=='na' and r['s']=='busy'),'Không chuyển ô có xe thành không khả dụng: '+i,409)
                    if st=='na':na.append(i)
                    c.execute('UPDATE slots SET s=%s,who=%s,rev=rev+1 WHERE id=%s',
                              ('lock' if st=='na' else st,'Camera AI' if st=='na' else ('Camera 01' if st=='busy' else ''),i))
                msg=f'Đối soát camera · {len(changes)} ô'+(f" · tạm không khả dụng chờ kiểm tra: {', '.join(na[:10])}" if na else '')
            elif mode=='lotmap':
                msg=save_lotmap(c,d)
            elif mode=='geo':
                msg=save_geo(c,d)
            elif mode=='autolayout':
                msg=apply_autolayout(c,d)
            elif mode=='layout':
                z=d.get('z')
                check(isinstance(z,dict) and 0<len(z)<=MAX_SLOTS and type(d.get('ratio')) in (float,int) and 0<d['ratio']<100)
                ex=slot_ids(c)
                for k,b in z.items():
                    check(k in ex and isinstance(b,dict) and set(b)==set('xywh') and all(type(x) in (float,int) and 0<=x<=1 for x in b.values()))
                c.execute('UPDATE garage SET layout=%s WHERE id=1',(json.dumps(dict(z=z,ratio=d['ratio'])),))
                msg='Đã lưu vùng camera'
            else:
                raise HTTPException(404)
        audit(c,u['id'],msg)
    invalidate()
    return {'message':msg,'receipt':d.get('_receipt')}

def visit_row(r):
    mins=None
    if r.get('left_at'):
        mins=max(0,math.ceil((r['left_at']-r['entered']).total_seconds()/60))
    return dict(id=r.get('id'),plate=r['plate'],slot=r['slot'],kind=r['kind'],entered=r['entered'].strftime('%d/%m/%Y %H:%M'),
                left=r['left_at'].strftime('%d/%m/%Y %H:%M') if r.get('left_at') else '',minutes=mins,fee=r['fee'],method=r.get('method',''))

def manager_only(c,req):
    u=current(c,req)
    check(u['manager'],'Không có quyền',403)
    return u

def search_visits(c,q='',days=30,limit=300):
    q=re.sub(r'[^0-9A-Za-z]','',str(q)).upper()[:16]
    days=max(1,min(int(days),366))
    since=today()-timedelta(days=days-1)
    sql_q='SELECT id,plate,slot,kind,entered,left_at,fee,method FROM visits WHERE entered>=%s'
    args=[since]
    if q:
        sql_q+=' AND (plate LIKE %s OR slot=%s)'
        args+=['%'+q+'%',q[:3]]
    c.execute(sql_q+' ORDER BY id DESC LIMIT %s',(*args,limit))
    return c.fetchall()

@app.get('/api/public/summary')
def public_summary():
    with sql() as c:
        return {'free':one(c,"SELECT COUNT(*) AS n FROM slots WHERE s='free' AND active=1")['n'],'total':one(c,'SELECT COUNT(*) AS n FROM slots WHERE active=1')['n']}

@app.get('/api/visits')
def visits_api(req:Request,q:str='',days:int=7):
    with sql() as c:
        manager_only(c,req)
        return {'rows':[visit_row(r) for r in search_visits(c,q,days)]}

@app.get('/api/export/visits.csv')
def visits_csv(req:Request,q:str='',days:int=30):
    with sql() as c:
        manager_only(c,req)
        rows=search_visits(c,q,days,20000)
    out=io.StringIO()
    w=csv.writer(out)
    w.writerow(['Mã lượt','Biển số','Ô','Loại vé','Giờ vào','Giờ ra','Thời gian (phút)','Phí (đồng)','Hình thức'])
    for r in rows:
        v=visit_row(r)
        w.writerow([v['id'],v['plate'],v['slot'],'Vé tháng' if v['kind']=='thang' else 'Vé lượt',v['entered'],v['left'],v['minutes'] if v['minutes'] is not None else '',v['fee'],{'cash':'Tiền mặt','qr':'Chuyển khoản QR'}.get(v['method'],'')])
    name=f"lich-su-ra-vao-{today().isoformat()}.csv"
    return Response('\ufeff'+out.getvalue(),media_type='text/csv; charset=utf-8',
                    headers={'Content-Disposition':f'attachment; filename="{name}"','Cache-Control':'no-store'})

@app.get('/api/export/visits.xlsx')
def visits_xlsx(req:Request,q:str='',days:int=30):
    import export_xlsx
    days=max(1,min(int(days),366))
    with sql() as c:
        u=manager_only(c,req)
        rows=search_visits(c,q,days,20000)
        since=today()-timedelta(days=days-1)
        c.execute("SELECT id,name,plate,fixed,days,total,method,confirmedAt,end_date FROM orders WHERE status='paid' AND confirmedAt>=%s ORDER BY confirmedAt",(since,))
        orders=c.fetchall()
    rows=sorted(rows,key=lambda r:r['id'])
    data=export_xlsx.build(rows,orders,since,today(),u.get('email','Quản lý'),re.sub(r'[^0-9A-Za-z]','',str(q)).upper()[:16])
    name=f"BaoCao_RaVao_{since:%Y%m%d}_{today():%Y%m%d}.xlsx"
    return Response(data,media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    headers={'Content-Disposition':f'attachment; filename="{name}"','Cache-Control':'no-store'})

@app.get('/api/report')
def report(req:Request,days:int=7):
    days=max(7,min(int(days),31))
    with sql() as c:
        manager_only(c,req)
        start=today()-timedelta(days=days-1)
        c.execute('SELECT DATE(left_at) d,SUM(fee) fee,COUNT(*) n FROM visits WHERE left_at>=%s GROUP BY DATE(left_at)',(start,))
        out={r['d']:r for r in c.fetchall()}
        c.execute('SELECT DATE(entered) d,COUNT(*) n FROM visits WHERE entered>=%s GROUP BY DATE(entered)',(start,))
        ins={r['d']:r['n'] for r in c.fetchall()}
        c.execute("SELECT DATE(confirmedAt) d,SUM(total) total,COUNT(*) n FROM orders WHERE status='paid' AND confirmedAt>=%s GROUP BY DATE(confirmedAt)",(start,))
        passes={r['d']:r for r in c.fetchall()}
        c.execute('SELECT HOUR(entered) h,COUNT(*) n FROM visits WHERE DATE(entered)=%s GROUP BY HOUR(entered)',(today(),))
        hours=[0]*24
        for r in c.fetchall(): hours[int(r['h'])]=int(r['n'])
        c.execute('SELECT AVG(TIMESTAMPDIFF(MINUTE,entered,left_at)) m FROM visits WHERE left_at>=%s',(start,))
        avg=c.fetchone()['m']
        c.execute("SELECT kind,COUNT(*) n FROM visits WHERE entered>=%s GROUP BY kind",(start,))
        kinds={r['kind']:int(r['n']) for r in c.fetchall()}
        inside=one(c,'SELECT COUNT(*) n FROM visits WHERE left_at IS NULL')['n']
        c.execute("SELECT method,SUM(fee) s FROM visits WHERE left_at>=%s AND fee>0 GROUP BY method",(start,))
        methods={(r['method'] or 'cash'):int(r['s'] or 0) for r in c.fetchall()}
        c.execute("SELECT SUM(amount) s FROM payments WHERE kind='order' AND status='paid' AND paid_at>=%s",(start,))
        methods['qr']=methods.get('qr',0)+int(c.fetchone()['s'] or 0)
    series=[]
    for k in range(days):
        dd=start+timedelta(days=k)
        o=out.get(dd) or {}; p=passes.get(dd) or {}
        series.append(dict(date=dd.strftime('%d/%m'),luot=int(o.get('fee') or 0),thang=int(p.get('total') or 0),
                           exits=int(o.get('n') or 0),entries=int(ins.get(dd) or 0),passes=int(p.get('n') or 0)))
    t=series[-1]
    return dict(days=series,hours=hours,avg_minutes=round(float(avg or 0)),kinds=kinds,inside=int(inside),methods=methods,
                today=dict(revenue=t['luot']+t['thang'],luot=t['luot'],thang=t['thang'],entries=t['entries'],exits=t['exits']),
                total=sum(x['luot']+x['thang'] for x in series))

# ---------- Thanh toán chuyển khoản bằng mã QR ----------
BANK=dict(name='Ngân hàng số MindsBank',short='MindsBank',owner='CONG TY SMARTPARKING AI',account='1902 6868 2026',merchant='Bãi xe An Phú · SmartParking AI')

def pay_view(p,base=''):
    return dict(id=p['id'],token=p['token'],kind=p['kind'],ref=p['ref'],slot=p['slot'],plate=p['plate'],amount=p['amount'],content=p['content'],
                status=effective(p),expires=p['expires'],txn=p.get('txn'),paid=p['paid_at'].strftime('%d/%m/%Y %H:%M:%S') if p.get('paid_at') else '',
                link=base+'/pay/'+p['token'] if base else '',bank=BANK['short'],account=BANK['account'],owner=BANK['owner'])

def effective(p):
    return 'expired' if p['status']=='pending' and p['expires']<time.time()*1000 else p['status']

def base_url(req):
    proto=req.headers.get('x-forwarded-proto') or req.url.scheme
    return f"{proto}://{req.headers.get('host')}"

@app.post('/api/pay/create')
def pay_create(d:dict,req:Request):
    with sql() as c:
        lock(c)
        u=current(c,req)
        expire(c)
        if d.get('order'):
            o=one(c,'SELECT * FROM orders WHERE id=%s',str(d['order']))
            check(o and (u['manager'] or o['uid']==u['id']),'Không có quyền',403)
            check(o['status']=='pending','Đơn đã được xử lý',409)
            kind,ref,slot_id,plate,amount,content,ttl='order',o['id'],o['fixed'],o['plate'],o['total'],o['id'],900
        else:
            check(u['manager'],'Không có quyền',403)
            i=d.get('slot')
            check(slot_exists(c,i))
            v=one(c,'SELECT id,plate,kind,TIMESTAMPDIFF(SECOND,entered,NOW()) AS secs FROM visits WHERE slot=%s AND left_at IS NULL ORDER BY id DESC LIMIT 1',i)
            check(v and one(c,'SELECT s FROM slots WHERE id=%s',i)['s']=='busy','Ô không có xe cần thu phí',409)
            check(v['kind']!='thang','Xe có vé tháng, không cần thu phí',409)
            amount=fee(max(0,math.ceil(v['secs']/60)))
            check(amount>0,'Xe chưa phát sinh phí',409)
            kind,ref,slot_id,plate,content,ttl='visit',str(v['id']),i,v['plate'],'PX'+str(v['id']).zfill(6),600
        old=one(c,"SELECT * FROM payments WHERE kind=%s AND ref=%s AND status='pending' AND expires>%s AND amount=%s ORDER BY created DESC LIMIT 1",kind,ref,int(time.time()*1000)+60000,amount)
        if old:
            return pay_view(old,base_url(req))
        c.execute("UPDATE payments SET status='cancel' WHERE kind=%s AND ref=%s AND status='pending'",(kind,ref))
        pid='TT'+datetime.now(vn).strftime('%y%m%d')+secrets.token_hex(3).upper()
        token=secrets.token_hex(16)
        c.execute('INSERT INTO payments(id,token,kind,ref,slot,plate,amount,content,expires,uid) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',
                  (pid,token,kind,ref,slot_id,plate,amount,content,int(time.time()*1000)+ttl*1000,u['id']))
        return pay_view(one(c,'SELECT * FROM payments WHERE id=%s',pid),base_url(req))

@app.get('/api/pay/status/{pid}')
def pay_status(pid:str,req:Request):
    with sql() as c:
        u=current(c,req)
        p=one(c,'SELECT * FROM payments WHERE id=%s',pid)
        check(p and (u['manager'] or p['uid']==u['id']),'Không tìm thấy giao dịch',404)
        out=pay_view(p)
        if p['kind']=='visit' and p['status']=='paid':
            v=one(c,'SELECT * FROM visits WHERE id=%s',int(p['ref']))
            r=visit_row(v)
            out['receipt']=dict(id=v['id'],plate=v['plate'],slot=v['slot'],kind=v['kind'],entered=r['entered'],left=r['left'],minutes=r['minutes'],fee=v['fee'],method='qr',txn=p['txn'])
        return out

@app.get('/api/pay/qr/{token}.svg')
def pay_qr(token:str,req:Request):
    check(re.fullmatch('[0-9a-f]{32}',token),'Mã không hợp lệ',404)
    img=qrcode.make(base_url(req)+'/pay/'+token,image_factory=qrcode.image.svg.SvgPathImage,box_size=12,border=2,
                    error_correction=qrcode.constants.ERROR_CORRECT_M)
    return Response(img.to_string(),media_type='image/svg+xml',headers={'Cache-Control':'no-store'})

@app.get('/pay/{token}')
def bank_page(token:str):
    return FileResponse('web/bank.html',headers={'Cache-Control':'no-store'})

@app.get('/api/bank/{token}')
def bank_info(token:str):
    with sql() as c:
        p=one(c,'SELECT * FROM payments WHERE token=%s',token)
        check(p,'Không tìm thấy giao dịch',404)
        out=pay_view(p)
        out.pop('ref',None)
        out['merchant']=BANK['merchant']
        return out

@app.post('/api/bank/{token}/confirm')
def bank_confirm(token:str):
    # Cổng ngân hàng báo có: hệ thống tự đối soát theo mã giao dịch, không cần quản lý bấm xác nhận.
    with sql() as c:
        lock(c)
        expire(c)
        p=one(c,'SELECT * FROM payments WHERE token=%s',token)
        check(p,'Không tìm thấy giao dịch',404)
        state=effective(p)
        if state=='paid':
            return pay_view(p)
        check(state=='pending','Mã thanh toán đã hết hiệu lực. Vui lòng tạo mã mới.',410)
        txn='FT'+datetime.now(vn).strftime('%y%m%d%H%M')+secrets.token_hex(2).upper()
        system={'id':p['uid'],'manager':True}
        if p['kind']=='order':
            try:
                ticket(c,system,{'id':p['ref']},'pay')
            except HTTPException as e:
                raise HTTPException(409,'Giao dịch không thực hiện được: '+str(e.detail))
            msg=f"Nhận chuyển khoản {p['content']} · {p['amount']:,} đ · {txn}".replace(',','.')
        else:
            v=one(c,'SELECT * FROM visits WHERE id=%s AND left_at IS NULL',int(p['ref']))
            check(v and one(c,'SELECT s FROM slots WHERE id=%s',v['slot'])['s']=='busy','Xe đã rời bãi, giao dịch bị hủy',409)
            fixed=one(c,'SELECT plate FROM passes WHERE fixed=%s',v['slot'])
            c.execute("UPDATE slots SET s=%s,who='',deadline=0,rev=rev+1 WHERE id=%s",('lock' if fixed else 'free',v['slot']))
            c.execute("UPDATE visits SET left_at=NOW(),fee=%s,method='qr',uid_out=%s WHERE id=%s",(p['amount'],p['uid'],v['id']))
            msg=f"Xe ra · {v['slot']} · {v['plate']} · QR {p['amount']:,} đ · {txn}".replace(',','.')
        c.execute("UPDATE payments SET status='paid',paid_at=NOW(),txn=%s WHERE id=%s",(txn,p['id']))
        audit(c,None,msg)
        p=one(c,'SELECT * FROM payments WHERE id=%s',p['id'])
    invalidate()
    return pay_view(p)

def provider():
    if env.get('OPENAI_API_KEY','').strip():
        return 'OpenAI'
    if env.get('OLLAMA_URL'):
        return 'Ollama'
    return None

_last_ask={}
def _limit(name):
    """Empty, 0 or invalid means unlimited."""
    try:
        v=int(env.get(name,'').strip() or 0)
    except ValueError:
        return 0
    return max(v,0)

def reserve_request(uid, manager):
    # Chống spam: mỗi tài khoản tối đa 1 câu hỏi AI mỗi 2 giây.
    now=time.time()
    try:
        gap=float(env.get('OPENAI_MIN_INTERVAL','2'))
    except ValueError:
        gap=2
    if now-_last_ask.get(uid,0)<gap:
        raise HTTPException(429,'Bạn hỏi hơi nhanh, đợi 2 giây rồi hỏi tiếp nhé.')
    _last_ask[uid]=now
    limit=_limit('OPENAI_DAILY_LIMIT')
    per_user=_limit('OPENAI_CUSTOMER_LIMIT')
    day = today()
    with sql() as c:
        c.execute('INSERT IGNORE INTO ai_usage(usage_day) VALUES (%s)', (day,))
        if limit:
            c.execute('UPDATE ai_usage SET calls=calls+1 WHERE usage_day=%s AND calls<%s', (day,limit))
            if c.rowcount != 1:
                return False
        else:
            c.execute('UPDATE ai_usage SET calls=calls+1 WHERE usage_day=%s', (day,))
        if not manager:
            c.execute('INSERT IGNORE INTO ai_customer_usage(usage_day,uid) VALUES (%s,%s)',(day,uid))
            if per_user:
                c.execute('UPDATE ai_customer_usage SET calls=calls+1 WHERE usage_day=%s AND uid=%s AND calls<%s',(day,uid,per_user))
                if c.rowcount != 1:
                    raise HTTPException(429,f'Bạn đã dùng hết {per_user} lượt hỏi AI hôm nay. Bạn vẫn tra cứu nhanh được.')
            else:
                c.execute('UPDATE ai_customer_usage SET calls=calls+1 WHERE usage_day=%s AND uid=%s',(day,uid))
        return True

def openai_message(key, prompt, question):
    model = env.get('OPENAI_MODEL') or 'gpt-6-luna'
    payload = dict(model=model, instructions=prompt, input=question,
                   store=False, max_output_tokens=300)
    if model == 'gpt-6-luna':
        payload['reasoning'] = {'effort':'none'}
    response = httpx.post('https://api.openai.com/v1/responses',
                          headers={'Authorization':'Bearer '+key},
                          json=payload, timeout=25, trust_env=False)
    data = response.raise_for_status().json()
    answer = ' '.join(part['text'] for item in data['output']
                      if item.get('type') == 'message'
                      for part in item['content'] if part.get('type') == 'output_text').strip()
    if not answer or data.get('status') != 'completed':
        raise ValueError('Missing response')
    return {'answer':answer[:1200], 'provider':'OpenAI'}

@app.post('/api/chat')
def assistant(req:Request,d:dict):
    with sql() as c:
        account=current(c,req)
        c.execute('SELECT id,s FROM slots WHERE active=1 ORDER BY id')
        slots={r['id']:r['s'] for r in c.fetchall()}
    q=str(d.get('q','')).strip()
    check(0<len(q)<=160)
    history=d.get('history',[])
    check(isinstance(history,list) and len(history)<=2 and all(isinstance(t,str) and len(t)<=160 for t in history))
    check(not any(re.search(r'sk-[A-Za-z0-9_-]{12,}',t,re.I) for t in [q,*history]),'Không nhập khóa API vào chat.')
    if history:
        q=json.dumps(dict(previous_questions=history,question=q),ensure_ascii=False)
    role='quản lý' if account['manager'] else 'khách hàng'
    key=env.get('OPENAI_API_KEY','').strip()
    url=env.get('OLLAMA_URL')
    groups={s:[i for i,v in slots.items() if v==s] for s in ('free','held','busy','lock')}
    summary={s:{'count':len(v),'ids':v} for s,v in groups.items()}
    prompt=(f'Bạn là ParkAI. Đang hỗ trợ {role}. Trả lời câu hỏi mới nhất (question), có thể dùng previous_questions làm ngữ cảnh. '
            'Vé linh hoạt 800.000 đồng, cố định 1.200.000 đồng mỗi 30 ngày. Có kỳ 30, 90, 180 ngày và vé năm 365 ngày: linh hoạt 8.000.000 đồng, cố định 12.000.000 đồng (tặng 2 tháng, tiết kiệm 1.600.000 và 2.400.000 đồng). '
            'Khách đăng ký tại Vé xe, mở Thanh toán để quét mã QR bằng ứng dụng ngân hàng, vé kích hoạt tự động khi ngân hàng báo có; hoặc trả tiền mặt tại quầy để quản lý xác nhận. '
            'Vé lượt ô tô: miễn phí 10 phút đầu, 25.000 đồng cho 2 giờ đầu, thêm 10.000 đồng mỗi giờ, tối đa 200.000 đồng mỗi 24 giờ; xe có vé tháng còn hạn không mất phí. '
            'Vé linh hoạt giữ ô trống 15 phút, vé cố định có ô riêng. Không nhận diện danh tính qua camera. '
            'Dẫn đường: bấm "Chỉ đường đến bãi xe" để Google Maps dẫn tới cổng; tới cổng bấm "Tôi đã đến bãi xe", ParkAI kiểm tra vé, giữ ô phù hợp (vé linh hoạt) hoặc dẫn tới ô riêng (vé cố định) rồi chỉ đường từng bước, có giọng nói. '
            f'Trợ lý bãi đỗ xe ngoài trời An Phú, {len(slots)} ô, không có tầng hầm hay thang máy; không nhắc tới tầng, hầm, thang máy. ParkAI đề xuất ô theo quãng đường hợp lệ từ cổng vào, độ dễ vào ô, ô bên cạnh trống và lối đi bộ có vạch kẻ. Chỉ trả lời về vận hành bãi bằng tiếng Việt, tối đa 100 từ. '
            'Dùng số liệu hiện tại bên dưới. Không tự suy đoán lịch sử, doanh thu hay danh tính. '
            'Chỉ tư vấn, không thể thay đổi dữ liệu. free trống, held giữ, lock khóa hoặc dành riêng, busy có xe. '
            +json.dumps(summary,separators=(',',':')))
    try:
        if key:
            if not reserve_request(account["id"],account["manager"]):
                return {'notice':'Đã chạm giới hạn hoặc đã tắt OpenAI trong cấu hình.'}
            return openai_message(key,prompt,q)
        if url:
            r=httpx.post(url.rstrip('/')+'/api/chat',timeout=25,trust_env=False,json={
                'model':env.get('OLLAMA_MODEL','qwen2.5:3b'),'stream':False,
                'messages':[{'role':'system','content':prompt},{'role':'user','content':q}]})
            return {'answer':r.raise_for_status().json()['message']['content'][:1200],'provider':'Ollama'}
        return {'notice':'Chưa cấu hình dịch vụ AI.'}
    except httpx.HTTPStatusError as exc:
        code=exc.response.status_code
        return {'notice':{401:'Kiểm tra khóa API.',403:'Kiểm tra quyền API.',404:'Kiểm tra tên mô hình.',
                          429:'Kiểm tra hạn mức, số dư hoặc tốc độ gửi yêu cầu.'}.get(code,'Dịch vụ AI tạm gián đoạn.')}
    except (httpx.HTTPError,KeyError,ValueError,TypeError,AttributeError):
        return {'notice':'Chưa nhận được phản hồi AI.'}

app.mount('/',StaticFiles(directory='web',html=True))
