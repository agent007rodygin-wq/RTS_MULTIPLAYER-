import sqlite3,os,subprocess,time,json,urllib.request,urllib.error,urllib.parse,shutil
root='/tmp/public-chat-check-20261119';os.makedirs(root,exist_ok=True);os.chmod(root,0o700)
for sub in ['data','hooks','migrations']:os.makedirs(root+'/'+sub,exist_ok=True)
a=sqlite3.connect('file:/opt/basingsecryptocity/pocketbase/pb_data/data.db?mode=ro',uri=True);b=sqlite3.connect(root+'/data/data.db');a.backup(b);a.close();b.close()
open(root+'/hooks/fixture.pb.js','w').write("routerAdd('GET','/api/fixture/token',function(e){var r=$app.findRecordById('users','uxiuqgl79m6cn0w');if(e.request.url.query().get('revoked'))r.set('tokenKey','revoked-fixture-key');return e.json(200,{token:r.newAuthToken()});});")
def req(path,token='',data=None):
 r=urllib.request.Request('http://127.0.0.1:18193'+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json',**({'Authorization':token} if token else {})})
 try:
  with urllib.request.urlopen(r,timeout=10) as h:return h.status,json.load(h)
 except urllib.error.HTTPError as e:return e.code,json.load(e)
with open(root+'/server.log','w') as log:
 p=subprocess.Popen(['/opt/basingsecryptocity/pocketbase/pocketbase','serve','--dir',root+'/data','--hooksDir',root+'/hooks','--migrationsDir',root+'/migrations','--http','127.0.0.1:18193','--automigrate=false'],stdout=log,stderr=log)
 try:
  for _ in range(50):
   try:status,res=req('/api/fixture/token');valid=res['token'];break
   except:time.sleep(.1)
  else:raise Exception('startup failed')
  status,res=req('/api/fixture/token?revoked=1');revoked=res['token']
  payload={'id':'chatsmoke0000001'[:15],'gameId':'chat-network-smoke-20261119','text':'synthetic chat fixture','timestamp':int(time.time()*1000),'data':{'senderId':'uxiuqgl79m6cn0w','sender':'fixture','tab':'general','text':'synthetic chat fixture'}}
  status,res=req('/api/collections/chat_messages/records',revoked,payload);print('revokedCreateStatus',status);assert status in (400,401,403)
  status,res=req('/api/collections/chat_messages/records',valid,payload);print('validCreateStatus',status);assert status==200,(status,res)
  id=res['id'];status,reloaded=req('/api/collections/chat_messages/records/'+id,valid);assert status==200 and reloaded['text']==payload['text'];print('PASS valid send survives fresh GET; rejected send not represented as persisted')
 finally:p.terminate();p.wait(timeout=10);shutil.rmtree(root)
