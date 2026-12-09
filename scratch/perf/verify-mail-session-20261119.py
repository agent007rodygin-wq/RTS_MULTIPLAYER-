import sqlite3,os,subprocess,time,json,urllib.request,urllib.error,urllib.parse,shutil
root='/tmp/mail-session-check-20261119';os.makedirs(root,exist_ok=True);os.chmod(root,0o700)
uid='uxiuqgl79m6cn0w'
def request(base,path,token=''):
 r=urllib.request.Request(base+path,headers={'Authorization':token} if token else {})
 try:
  with urllib.request.urlopen(r,timeout=10) as h:return h.status,json.load(h)
 except urllib.error.HTTPError as e:return e.code,json.load(e)
try:
 for label,path in [('revoked','/opt/basingsecryptocity/backups/achievement-replay-20261119/data-before-repair.db'),('current','/opt/basingsecryptocity/pocketbase/pb_data/data.db')]:
  folder=root+'/'+label
  for sub in ['data','hooks','migrations']:os.makedirs(folder+'/'+sub,exist_ok=True)
  a=sqlite3.connect('file:'+path+'?mode=ro',uri=True);b=sqlite3.connect(folder+'/data/data.db');a.backup(b);a.close();b.close()
  open(folder+'/hooks/fixture.pb.js','w').write("routerAdd('GET','/api/fixture/token',function(e){return e.json(200,{token:$app.findRecordById('users','"+uid+"').newAuthToken()});});")
  with open(folder+'/server.log','w') as log:
   p=subprocess.Popen(['/opt/basingsecryptocity/pocketbase/pocketbase','serve','--dir',folder+'/data','--hooksDir',folder+'/hooks','--migrationsDir',folder+'/migrations','--http','127.0.0.1:18192','--automigrate=false'],stdout=log,stderr=log)
   try:
    for _ in range(50):
     try:
      status,res=request('http://127.0.0.1:18192','/api/fixture/token');token=res['token'];break
     except:time.sleep(.1)
    else:raise Exception('startup failed')
    query=urllib.parse.urlencode({'filter':'data.participants ?~ "'+uid+'"','perPage':1})
    status,res=request('http://127.0.0.1:8090','/api/collections/private_messages/records?'+query,token)
    count=res.get('totalItems');print(label,'nativeListStatus',status,'visibleMessages',count)
    if label=='revoked':assert status==200 and count==0
    else:assert status==200 and count>=1021
   finally:p.terminate();p.wait(timeout=10)
finally:shutil.rmtree(root)
