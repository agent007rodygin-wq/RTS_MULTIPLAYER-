import sqlite3,json,os,datetime,pathlib
source='dxo0fydewksoy2g';target='tpd4hvemr0n6wk7';name='takeitbooi111'
backup=pathlib.Path('/opt/basingsecryptocity/backups/rename-takeitbooi111-20261119')
backup.mkdir(parents=True,exist_ok=True)
c=sqlite3.connect('/opt/basingsecryptocity/pocketbase/pb_data/data.db');c.row_factory=sqlite3.Row
c.execute('begin immediate')
try:
 old=c.execute('select id,name from users where id=?',(source,)).fetchone();new=c.execute('select id,name from users where id=?',(target,)).fetchone()
 assert old['name']=='TakeItBoi' and new['name']==name,'account changed; abort'
 rows=[dict(r) for r in c.execute('select * from buildings where ownerId=?',(source,))]
 assert len(rows)==44,('source count changed',len(rows))
 assert c.execute('select count(*) from buildings where ownerId=?',(target,)).fetchone()[0]==0,'target already owns buildings'
 for row in rows:
  data=json.loads(row['data'] or '{}');assert not data.get('ownerId') or data['ownerId']==source,('conflicting owner',row['id'])
 dest=backup/'buildings-before.json'
 fd=os.open(dest,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:json.dump({'source':source,'target':target,'targetName':name,'rows':rows},f,ensure_ascii=False)
 timestamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M:%S.%f')[:-3]+'Z'
 for row in rows:
  data=json.loads(row['data'] or '{}');data.update(ownerId=target,ownerName=name)
  n=c.execute('update buildings set ownerId=?,ownerName=?,data=?,updated=? where id=? and ownerId=?',(target,name,json.dumps(data,ensure_ascii=False,separators=(',',':')),timestamp,row['id'],source)).rowcount
  assert n==1
 for row in rows:
  after=dict(c.execute('select * from buildings where id=?',(row['id'],)).fetchone())
  assert after['ownerId']==target and after['ownerName']==name
  assert {k:v for k,v in after.items() if k not in ['ownerId','ownerName','data','updated']}=={k:v for k,v in row.items() if k not in ['ownerId','ownerName','data','updated']}
  before_data=json.loads(row['data'] or '{}');after_data=json.loads(after['data'])
  for key in ['ownerId','ownerName']:before_data.pop(key,None);after_data.pop(key,None)
  assert before_data==after_data,('nonownership data changed',row['id'])
 assert c.execute('select count(*) from buildings where ownerId=?',(target,)).fetchone()[0]==44
 assert c.execute('select count(*) from buildings where ownerId=?',(source,)).fetchone()[0]==0
 c.commit();print('PASS: transferred44 buildings; IDs, coordinates, levels, timers and all other fields unchanged; backup='+str(dest))
except:
 c.rollback();raise
finally:c.close()
