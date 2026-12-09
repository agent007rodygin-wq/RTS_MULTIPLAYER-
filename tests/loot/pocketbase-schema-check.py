import tempfile, pathlib, shutil, subprocess, time, urllib.request, json, socket, os
# Run on the Oracle host; creates only an isolated temporary database.
with socket.socket() as listener:
 listener.bind(("127.0.0.1", 0))
 port = listener.getsockname()[1]
root=pathlib.Path(tempfile.mkdtemp(prefix='basingse-loot-check-'))
hooks=root/'hooks'; hooks.mkdir(); migrations=root/'migrations'; migrations.mkdir()
for name in ['monster_loot.pb.js','monster_loot_utils.cjs','monster_loot_catalog.cjs','building_loot_utils.cjs','building_loot_catalog.cjs']:
 shutil.copy(pathlib.Path(os.environ.get('BASING_LOOT_HOOKS','/opt/basingsecryptocity/pocketbase/pb_hooks'))/name,hooks/name)
(migrations/'1700000000_test.js').write_text('''migrate(function(app) {
 for (var name of ['buildings','dropped_items']) app.save(new Collection({name:name,type:'base',createRule:'',deleteRule:'',listRule:'',viewRule:'',fields:[{name:'gameId',type:'text'},{name:'buildingId',type:'text'},{name:'itemId',type:'text'},{name:'x',type:'number'},{name:'y',type:'number'},{name:'data',type:'json'},{name:'created',type:'autodate',onCreate:true},{name:'updated',type:'autodate',onCreate:true,onUpdate:true}]}));
},function(app){});''')
log=open(root/'server.log','w')
p=subprocess.Popen(['/opt/basingsecryptocity/pocketbase/pocketbase','serve','--http=127.0.0.1:'+str(port),'--dir='+str(root/'data'),'--hooksDir='+str(hooks),'--migrationsDir='+str(migrations)],stdout=log,stderr=log)
def req(path,method='GET',data=None):
 r=urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:'+str(port)+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'},method=method),timeout=4)
 b=r.read(); return json.loads(b) if b else None
try:
 for i in range(60):
  if p.poll() is not None: raise RuntimeError((root/"server.log").read_text())
  try: req('/api/health');break
  except Exception: time.sleep(.1)
 else: raise Exception((root/'server.log').read_text())
 for case,data in [('dead',{'hp':0,'timestamp':1,'destructionCharge':{'commandId':'test'}}),('healthy',{'hp':5032}),('missing',{})]:
  before=req('/api/collections/dropped_items/records')['totalItems']
  b=req('/api/collections/buildings/records','POST',{'buildingId':'313','x':989,'y':933,'data':data})
  req('/api/collections/buildings/records/'+b['id'],'DELETE')
  drops=req('/api/collections/dropped_items/records?perPage=100')
  if case=='dead':
   assert drops['totalItems']>=3, drops
   for item,amount in [(10016,2),(10021,2),(999,7132)]: assert any(d['data']['itemId']==item and d['data']['amount']==amount and d['data']['zoneId']=='4_4' for d in drops['items']),drops
  else: assert drops['totalItems']==before,drops
  print('PASS real PocketBase DELETE:',case)
 for monster_id,resources,coins in [(70001,{10001:20,10008:10,10009:5},303),(70006,{10026:250,10045:132,10040:230},816502),(70007,{10026:22,10045:12,10040:21},13538),(70008,{10026:5,10022:61,10023:12},13538),(70009,{10035:4,10011:2,10003:6},3260),(70010,{10044:16,10036:5,10040:7},13538)]:
  before={d['id'] for d in req('/api/collections/dropped_items/records?perPage=100')['items']}
  monster=req('/api/collections/buildings/records','POST',{'buildingId':str(monster_id),'x':989,'y':933,'data':{'hp':0}})
  req('/api/collections/buildings/records/'+monster['id'],'DELETE')
  drops=req('/api/collections/dropped_items/records?perPage=100')
  new=[d for d in drops['items'] if d['id'] not in before]
  assert any(d['data']['itemId']==999 and d['data']['amount']==coins for d in new),new
  assert any(d['data']['itemId'] in resources and d['data']['amount']==resources[d['data']['itemId']] for d in new),new
  print('PASS real PocketBase monster DELETE:',monster_id)
 for monster_id in (70011, 70012):
  before={d['id'] for d in req('/api/collections/dropped_items/records?perPage=100')['items']}
  monster=req('/api/collections/buildings/records','POST',{'buildingId':str(monster_id),'x':989,'y':933,'data':{'hp':0}})
  req('/api/collections/buildings/records/'+monster['id'],'DELETE')
  new=[d for d in req('/api/collections/dropped_items/records?perPage=100')['items'] if d['id'] not in before]
  assert len(new)<=1 and all(d['data']['itemId']==10051 and d['data']['amount']==1 for d in new),new
  print('PASS real PocketBase bone-only monster DELETE:',monster_id)
 for building_id,coins,resources in [(146,0,{10026:7,10033:14,10045:4}),(27,50,{}),(5,504,{10006:2,10010:2}),(205,0,{10026:50,10033:21,10045:26}),(397,13538,{10026:15,10045:8}),(13701,13538,{10044:21,10036:6}),(801,3788,{10035:5,10011:2}),(26401,20997,{10026:40,10023:96}),(20045,0,{10001:1}),(500091,0,{10002:5}),(7980051,1500000,{10002:20})]:
  before={d['id'] for d in req('/api/collections/dropped_items/records?perPage=100')['items']}
  building=req('/api/collections/buildings/records','POST',{'buildingId':str(building_id),'x':989,'y':933,'data':{'hp':0}})
  req('/api/collections/buildings/records/'+building['id'],'DELETE')
  new=[d for d in req('/api/collections/dropped_items/records?perPage=100')['items'] if d['id'] not in before]
  if coins: assert any(d['data']['itemId']==999 and d['data']['amount']==coins for d in new),new
  if resources: assert any(d['data']['itemId'] in resources and d['data']['amount']==resources[d['data']['itemId']] for d in new),new
  print('PASS real PocketBase building DELETE:',building_id)
finally:
 p.terminate(); p.wait(timeout=10); log.close()
 print('Isolated test artifacts:',root)
