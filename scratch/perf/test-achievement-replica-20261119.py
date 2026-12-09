import sqlite3,json,os,shutil,subprocess,time,urllib.request,urllib.error,concurrent.futures,secrets
root='/tmp/achievement-replica-20261119';os.makedirs(root,exist_ok=True)
os.chmod(root,0o700);os.makedirs(root+'/data',exist_ok=True);os.makedirs(root+'/hooks',exist_ok=True);os.makedirs(root+'/migrations',exist_ok=True)
src=sqlite3.connect('file:/opt/basingsecryptocity/pocketbase/pb_data/data.db?mode=ro',uri=True);c=sqlite3.connect(root+'/data/data.db');src.backup(c);src.close()
row=c.execute("select * from users limit 1").fetchone();cols=[r[1] for r in c.execute('pragma table_info(users)')];v=dict(zip(cols,row));v.update(tokenKey=secrets.token_hex(25),id='receiptfixture1',email='receipt-fixture@example.invalid',username='receiptfixture1',gameId='receiptfixture1',name='Проверка 🟣',rubies=0,data=json.dumps({'buildingsBuilt':1,'claimedAchievements':[],'note':'Русский текст 🟣'}))
c.execute('insert into users ('+','.join(cols)+') values ('+','.join('?' for _ in cols)+')',[v[k] for k in cols]);c.commit();c.close()
for f in ['achievement_receipts.pb.js','achievement_receipts_utils.js','achievements_server_utils.js','achievement-replica.pb.js']:shutil.copy('/tmp/'+f,root+'/hooks/'+f)
log=open(root+'/server.log','w');p=subprocess.Popen(['/opt/basingsecryptocity/pocketbase/pocketbase','serve','--dir',root+'/data','--hooksDir',root+'/hooks','--migrationsDir',root+'/migrations','--http','127.0.0.1:18191','--automigrate=false'],stdout=log,stderr=log)
def req(path,data=None,token=None,method=None):
 r=urllib.request.Request('http://127.0.0.1:18191'+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json',**({'Authorization':token} if token else {})},method=method)
 try:
  with urllib.request.urlopen(r,timeout=20) as h:return h.status,json.load(h)
 except urllib.error.HTTPError as e:return e.code,json.load(e)
try:
 for _ in range(60):
  try:
   status,t=req('/api/fixture/token')
   if status==200:break
  except Exception:time.sleep(.1)
 else:raise Exception('replica failed startup')
 token=t['token'];path='/api/collections/users/records/receiptfixture1'
 status,first=req('/api/fixture/claim',{},method='POST');assert status==200 and first['addedRubies']==5,(status,first)
 status,updated=req(path,{'data':{'buildingsBuilt':1,'claimedAchievements':[],'rubies':9999,'note':'Русский текст 🟣'}},token,'PATCH');assert status==200,(status,updated)
 assert updated['data']['claimedAchievements']==['builder_1'] and updated['data']['rubies']==5 and updated['data']['note']=='Русский текст 🟣',updated['data']
 status,again=req('/api/fixture/claim',{},method='POST');assert status==400 and again['currentRubies']==5,(status,again)
 status,bad=req(path,{'data':[]},token,'PATCH');assert status>=400,(status,bad)
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
  futures=[pool.submit(req,'/api/fixture/claim',{},None,'POST') if i%2 else pool.submit(req,path,{'data':{'buildingsBuilt':1,'claimedAchievements':[],'note':'Русский текст 🟣'}},token,'PATCH') for i in range(12)]
  results=[f.result() for f in futures]
 assert all(status in (200,400) for status,_ in results),results
 status,end=req(path,token=token);assert end['rubies']==5 and end['data']['claimedAchievements']==['builder_1'],end
 print('PASS real PocketBase: claim/stale PATCH/reclaim, JSON currency mirror, Unicode, array rejection, 12 concurrent claim/PATCH requests; final rubies=5 and receipt retained')
finally:
 p.terminate();p.wait(timeout=15);log.close()
