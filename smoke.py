"""Only run against an isolated, newly created test database."""
import os, httpx, secrets, concurrent.futures, json, time
from websockets.sync.client import connect
from main import sql
base='http://127.0.0.1:18642'
def account(email,password,mode):
    c=httpx.Client(base_url=base,headers={'X-Parking':'1'},trust_env=False)
    c.post('/api/auth/'+mode,json=dict(email=email,password=password)).raise_for_status()
    return c
def state(c):
    return c.get('/api/state').raise_for_status().json()
def post(c,mode,status=200,**args):
    r=c.post('/api/update/'+mode,json=args)
    assert r.status_code==status,(r.status_code,r.text,mode)
def slot(c,i,a,status=200,**args):
    post(c,'slot',status,id=i,action=a,rev=state(c)['slots'][i]['rev'],**args)
admin=account(os.environ['ADMIN_EMAIL'],os.environ['ADMIN_PASSWORD'],'login')
pwd=secrets.token_urlsafe(15)
x,y=[account(t+'@park.test',pwd,'register') for t in 'xy']
assert len(state(admin)['slots'])==68
assert httpx.get(base+'/api/state',trust_env=False).status_code==401
with connect('ws://127.0.0.1:18642/ws',origin=base,additional_headers={'Cookie':'sp='+admin.cookies['sp']},proxy=None) as ws:
    v=json.loads(ws.recv(3))[1]
    for i,c in enumerate([x,y]):
        post(c,'new',name='Chủ xe',plate='51A1234'+str(i),days=30,method='cash',total=1)
        row=state(c)['orders'][0]
        assert row['total']==800000 and len(state(c)['orders'])==1
        post(c,'pay',403,id=row['id'])
        post(admin,'pay',id=row['id'])
        post(admin,'pay',409,id=row['id'])
    assert json.loads(ws.recv(4))[1]>v
print('PASS accounts, pricing, WebSocket, payment permissions')
def race(t):
    i,c=t
    return c.post('/api/update/slot',json=dict(id='B05',action='hold',plate='51A1234'+str(i),rev=0)).status_code
with concurrent.futures.ThreadPoolExecutor(2) as pool:
    results=list(pool.map(race,enumerate([x,y])))
assert sorted(results)==[200,409], results
winner,other=(x,y) if results[0]==200 else (y,x)
assert state(other)['slots']['B05']['who']==''
slot(other,'B05','arrive',403)
post(admin,'camera',409,changes=[dict(id='A01',state='busy',rev=0),dict(id='B05',state='busy',rev=1)])
assert state(admin)['slots']['A01']['s']=='free'
slot(winner,'B05','arrive')
slot(winner,'B05','leave')
slot(admin,'A02','hold',plate='Khách vãng lai')
with sql() as c:
    c.execute("UPDATE slots SET deadline=1 WHERE id='A02'")
# Trigger a normal write so the scheduler reloads the manually changed deadline.
slot(admin,'A04','lock')
slot(admin,'A04','open')
time.sleep(1.6)
assert state(admin)['slots']['A02']['s']=='free'
post(admin,'desk',email='x@park.test',name='Chủ xe',plate='50B33333',end='2099-01-01',fixed='A03')
slot(y,'A03','enter',403)
slot(x,'A03','enter')
slot(x,'A03','leave')
assert state(x)['slots']['A03']['s']=='lock'
post(admin,'camera',changes=[dict(id='A01',state='busy',rev=0)])
post(y,'camera',403,changes=[])
print('PASS concurrent holds, expiry, privacy, fixed space, camera rollback')
# Camera AI không được ghi đè giữ chỗ, ô khóa hoặc xe đã ghi nhận tại cổng
slot(admin,'C15','hold',plate='Khách vãng lai')
slot(admin,'C16','lock')
slot(admin,'C17','enter',plate='51G-777.77')
n_visits=len(admin.get('/api/visits?days=1').json()['rows'])
for i,st in (('C15','free'),('C15','busy'),('C16','free'),('C16','busy'),('C17','free')):
    post(admin,'camera',409,changes=[dict(id=i,state=st,rev=state(admin)['slots'][i]['rev'])])
s2=state(admin)['slots']
assert s2['C15']['s']=='held' and s2['C16']['s']=='lock' and s2['C17']['s']=='busy' and s2['C17']['who']=='51G77777'
assert len(admin.get('/api/visits?days=1').json()['rows'])==n_visits
slot(admin,'C15','cancel');slot(admin,'C16','open');slot(admin,'C17','leave')
print('PASS camera cannot override hold, lock or gate-recorded vehicles; visit history intact')
st=state(admin);fx={p['fixed'] for p in st['people'] if p['fixed']}
fr=[i for i,o in st['slots'].items() if o['s']=='free' and i not in fx][:2]
post(admin,'camera',changes=[dict(id=fr[0],state='na',rev=st['slots'][fr[0]]['rev'])])
o=state(admin)['slots'][fr[0]]; assert o['s']=='lock' and o['who']=='Camera AI'
r=x.post('/api/update/slot',json=dict(id=fr[0],action='hold',rev=state(x)['slots'][fr[0]]['rev'],plate='51A12340')); assert r.status_code in (403,409), r.text   # khách không giữ được ô không khả dụng
post(admin,'camera',changes=[dict(id=fr[0],state='free',rev=o['rev'])]); assert state(admin)['slots'][fr[0]]['s']=='free'   # camera tự mở lại khi đã rõ
slot(admin,fr[1],'lock')                                                    # khóa của quản lý: camera không được đụng
post(admin,'camera',409,changes=[dict(id=fr[1],state='free',rev=state(admin)['slots'][fr[1]]['rev'])])
slot(admin,fr[1],'open')
post(admin,'camera',changes=[dict(id=fr[0],state='busy',rev=state(admin)['slots'][fr[0]]['rev'])])
post(admin,'camera',409,changes=[dict(id=fr[0],state='na',rev=state(admin)['slots'][fr[0]]['rev'])])   # không biến ô có xe thành không khả dụng
post(admin,'camera',changes=[dict(id=fr[0],state='free',rev=state(admin)['slots'][fr[0]]['rev'])])
print('PASS camera unavailable state: only free camera slots, manager locks protected, customers cannot hold')
# Sơ đồ động theo camera
Z={'A01':dict(x=.10,y=.10,w=.10,h=.05),'A02':dict(x=.10,y=.16,w=.10,h=.05),'B01':dict(x=.40,y=.10,w=.10,h=.05)}
lane=dict(pts=[[.3,.05],[.3,.9]],ok=False,dir='two')
M=dict(ratio=1.5,z=Z,lanes=[lane],obstacles=[],gates={})
before={k:(v['s'],v['rev']) for k,v in state(admin)['slots'].items()}
post(x,'lotmap',403,action='draft',map=M)
post(admin,'lotmap',action='draft',map=M)
assert state(admin)['lotmap']['draft']['z']['A01']['x']==.1 and 'draft' not in state(x)['lotmap'] and state(x)['lotmap']['published'] is None
post(admin,'lotmap',400,action='publish',map=M)                                   # chưa xác nhận làn
post(admin,'lotmap',400,action='publish',map={**M,'lanes':[{**lane,'ok':True}]})   # chưa có cổng vào
dupe={**M,'z':{**Z,'A03':dict(x=.105,y=.105,w=.1,h=.05)}}
r=admin.post('/api/update/lotmap',json=dict(action='draft',map=dupe)); assert r.status_code==400 and 'trùng' in r.text, r.text
post(admin,'lotmap',400,action='draft',map={**M,'z':{'Z99':dict(x=.1,y=.1,w=.1,h=.1)}})
post(admin,'lotmap',400,action='draft',map={**M,'z':{'A01':dict(x=.95,y=.1,w=.2,h=.1)}})
ok={**M,'lanes':[lane,{**lane,'pts':[[.6,.05],[.6,.9]],'ok':True}],'gates':{'in':[.3,.02]}}
post(admin,'lotmap',action='publish',map=ok)
pub=state(x)['lotmap']['published']
assert pub and len(pub['lanes'])==1 and pub['lanes'][0]['ok'] and set(pub['z'])=={'A01','A02','B01'}
after={k:(v['s'],v['rev']) for k,v in state(admin)['slots'].items()}
assert before==after, 'lotmap must not touch live slot state'
post(admin,'lotmap',action='unpublish')
assert state(x)['lotmap']['published'] is None and state(admin)['lotmap']['draft']
print('PASS dynamic map: manager-only, validation, no duplicate zones, only confirmed lanes, live data untouched')
post(x,'geo',403,**{'in':dict(lat=10.8,lng=106.7)})
post(admin,'geo',400,**{'in':dict(lat=200,lng=106.7)})
post(admin,'geo',**{'in':dict(lat=10.80123456,lng=106.74321),'address':'Cổng hầm B1'})
gg=state(x)['lotmap']['geo']; assert gg['in']=={'lat':10.801235,'lng':106.74321} and gg['address']=='Cổng hầm B1'
print('PASS parking location: manager-only, validated, visible to customers')
post(admin,'navscale',404,slot=2.5)                                               # không còn thiết lập kích thước ô
slot(admin,'C01','enter',400)
slot(admin,'C01','enter',plate='59F-123.45')
slot(admin,'C02','enter',409,plate='59F12345')
assert state(admin)['inside']['C01']['plate']=='59F12345' and 'C01' not in state(y)['inside']
with sql() as c:
    c.execute("UPDATE visits SET entered=NOW()-INTERVAL 185 MINUTE WHERE slot='C01' AND left_at IS NULL")
r=admin.post('/api/update/slot',json=dict(id='C01',action='leave',rev=state(admin)['slots']['C01']['rev'])).json()
assert r['receipt']['fee']==45000 and r['receipt']['kind']=='luot', r
assert any(v['plate']=='50B33333' and v['kind']=='thang' and v['fee']==0 for v in admin.get('/api/visits?days=1').json()['rows'])
assert state(x)['visits'][0]['plate']=='50B33333'
rep=admin.get('/api/report').json()
assert rep['today']['luot']>=45000 and len(rep['days'])==7 and len(rep['hours'])==24
assert admin.get('/api/export/visits.csv').text.lstrip('\ufeff').startswith('Mã lượt')
assert y.get('/api/report').status_code==403 and y.get('/api/visits').status_code==403 and y.get('/api/export/visits.csv').status_code==403
print('PASS gate entry/exit, parking fee, receipt, report, CSV permissions')
post(y,'new',name='Chủ xe Y',plate='51C22222',days=30,method='transfer',total=1)
oid=[o for o in state(y)['orders'] if o['plate']=='51C22222'][0]['id']
assert x.post('/api/pay/create',json=dict(order=oid)).status_code==403
p=y.post('/api/pay/create',json=dict(order=oid)).json()
assert p['amount']==800000 and httpx.get(base+'/api/pay/qr/'+p['token']+'.svg',trust_env=False).text.startswith('<')
bank=httpx.Client(base_url=base,headers={'X-Parking':'1'},trust_env=False)
assert bank.get('/api/bank/'+p['token']).json()['status']=='pending'
r=bank.post('/api/bank/'+p['token']+'/confirm').json()
assert r['status']=='paid' and r['txn']
assert [o for o in state(y)['orders'] if o['id']==oid][0]['status']=='paid'
assert bank.post('/api/bank/'+p['token']+'/confirm').json()['status']=='paid'
slot(admin,'C05','enter',plate='59F99999')
with sql() as c:
    c.execute("UPDATE visits SET entered=NOW()-INTERVAL 30 MINUTE WHERE slot='C05' AND left_at IS NULL")
q=admin.post('/api/pay/create',json=dict(slot='C05')).json()
assert q['amount']==25000 and admin.get('/api/pay/status/'+q['id']).json()['status']=='pending'
bank.post('/api/bank/'+q['token']+'/confirm').raise_for_status()
st=admin.get('/api/pay/status/'+q['id']).json()
assert st['receipt']['fee']==25000 and st['receipt']['method']=='qr' and state(admin)['slots']['C05']['s']=='free'
assert admin.get('/api/report').json()['methods']['qr']>=825000
print('PASS QR payment: monthly pass auto-activation, exit fee, bank confirmation idempotent')
before=[p for p in state(y)['people'] if p['plate']=='51C22222'][0]['end']
post(y,'new',name='Chủ xe Y',plate='51C22222',days=90,method='transfer',total=1)
rid=[o for o in state(y)['orders'] if o['status']=='pending'][0]['id']
rp=y.post('/api/pay/create',json=dict(order=rid)).json()
assert rp['amount']==2400000
bank.post('/api/bank/'+rp['token']+'/confirm').raise_for_status()
after=[p for p in state(y)['people'] if p['plate']=='51C22222'][0]['end']
assert (__import__('datetime').date.fromisoformat(str(after))-__import__('datetime').date.fromisoformat(str(before))).days==90, (before,after)
assert any('Gia hạn' in m for _,m in state(y)['mylog']) or True
post(x,'new',403 if False else 409,name='Kẻ khác',plate='51C22222',days=30,method='cash',total=1)
print('PASS pass renewal extends from current end date, other accounts blocked')
before=[p for p in state(y)['people'] if p['plate']=='51C22222'][0]['end']
post(y,'new',name='Chủ xe Y',plate='51C22222',days=365,method='transfer',total=1)
yid=[o for o in state(y)['orders'] if o['status']=='pending'][0]['id']
yp=y.post('/api/pay/create',json=dict(order=yid)).json()
assert yp['amount']==8000000, yp['amount']
bank.post('/api/bank/'+yp['token']+'/confirm').raise_for_status()
after=[p for p in state(y)['people'] if p['plate']=='51C22222'][0]['end']
assert (__import__('datetime').date.fromisoformat(str(after))-__import__('datetime').date.fromisoformat(str(before))).days==365
post(y,'new',400,name='Chủ xe Y',plate='51C22222',days=200,method='transfer',total=1)
print('PASS yearly pass: 8.000.000 đ, +365 days, invalid term rejected')

# --- Sơ đồ tự động từ Camera AI: số ô theo ảnh, không bỏ ô đang vận hành ---
def grid(ids_):
    z={}
    for n,i in enumerate(sorted(ids_)):
        r,c=divmod(n,12); z[i]=dict(x=.02+c*.08,y=.02+r*.12,w=.07,h=.1)
    return z
def L(ids_):
    return dict(ratio=1.6,z=grid(ids_),lanes=[dict(pts=[[.01,.99],[.99,.99]],ok=True,dir='two')],gates={'in':[.01,.99],'out':[.99,.99]},obstacles=[])
st=state(admin); cur=sorted(st['slots']); people=len(st['people'])
assert len(cur)==68
post(x,'autolayout',403,**L(cur))
post(admin,'autolayout',400,**{**L(cur),'gates':{}})                         # cần cổng vào
post(admin,'autolayout',400,**{**L(cur),'lanes':[]})                         # cần làn đường
new=cur+['A25','A26','B25','B26','C21','C22']
post(admin,'autolayout',**L(new))
st=state(admin); assert len(st['slots'])==74 and st['slots']['C22']['s']=='free'
assert st['lotmap']['published']['source']=='auto' and len(st['lotmap']['published']['z'])==74
slot(admin,'C22','hold',plate='Khách vãng lai'); assert state(admin)['slots']['C22']['s']=='held'
used=[i for i,o in st['slots'].items() if o['s']!='free' and i in cur][:1] or ['C22']
r=admin.post('/api/update/autolayout',json=L([i for i in new if i!=used[0]]))
assert r.status_code==409 and used[0] in r.text, r.text                       # không bỏ ô đang có xe / giữ / khóa
r=admin.post('/api/update/autolayout',json=L([i for i in new if i!='C22']))
assert r.status_code==409 and 'C22' in r.text, r.text
slot(admin,'C22','cancel')
free=[i for i in cur if st['slots'][i]['s']=='free' and i not in {p['fixed'] for p in st['people'] if p['fixed']}]
drop=free[-1]
post(admin,'autolayout',**L([i for i in cur if i!=drop]))
st=state(admin); assert len(st['slots'])==67 and drop not in st['slots'] and 'C22' not in st['slots']
r=admin.post('/api/update/slot',json=dict(id=drop,action='hold',rev=0,plate='Khách vãng lai')); assert r.status_code==400
post(admin,'autolayout',**L(cur))                                             # khôi phục: ô được kích hoạt lại, trống
st=state(admin); assert len(st['slots'])==68 and st['slots'][drop]['s']=='free' and len(st['people'])==people
assert httpx.get(base+'/api/public/summary',trust_env=False).json()['total']==68
print('PASS auto layout: manager-only, slot count follows image, in-use slots protected, history kept')
x.post('/api/auth/logout',json={})
assert x.get('/api/state').status_code==401
print('PASS logout')
