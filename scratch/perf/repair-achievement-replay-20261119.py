"""Run only while production PocketBase is stopped. Owner-authorized one-time repair."""
import sqlite3,json,secrets,os,datetime,hashlib
ROOT='/opt/basingsecryptocity';BACKUP=ROOT+'/backups/achievement-replay-20261119';DB=ROOT+'/pocketbase/pb_data/data.db'
os.makedirs(BACKUP,exist_ok=True);os.chmod(BACKUP,0o700)
backup_path=BACKUP+'/data-before-repair.db'
if os.path.exists(backup_path):raise RuntimeError('Backup exists; refuse to repeat repair')
c=sqlite3.connect(DB);backup=sqlite3.connect(backup_path);c.backup(backup);backup.close();os.chmod(backup_path,0o600)
columns=[r[1] for r in c.execute('pragma table_info(users)')]
before={r[columns.index('id')]:dict(zip(columns,r)) for r in c.execute('select * from users')}
evidence=json.load(open(BACKUP+'/receipt-recovery-evidence.json'));restores=evidence['restore']
def data(row):
 d=json.loads(row['data'] or '{}')
 if d is None:return {}
 if not isinstance(d,dict):raise RuntimeError('Invalid user JSON')
 return d
aelita=[uid for uid,r in before.items() if r['name']=='Aelita Sun'];assert aelita==['p8iucnosiz8cm7c'],aelita
changed={};report=[]
try:
 c.execute('begin immediate')
 for uid,row in before.items():
  balance=200 if uid==aelita[0] else (1500 if row['rubies']>1500 else None)
  recovered=restores.get(uid,[])
  if balance is None and not recovered:continue
  d=data(row);paid=list(d.get('claimedAchievements',[]) or [])
  for receipt in recovered:
   if receipt not in paid:paid.append(receipt)
  if recovered:d['claimedAchievements']=paid
  if balance is not None:
   d['rubies']=balance
   c.execute('update users set rubies=?,data=?,tokenKey=? where id=?',(balance,json.dumps(d,ensure_ascii=False,separators=(',',':')),secrets.token_hex(25),uid))
  else:c.execute('update users set data=? where id=?',(json.dumps(d,ensure_ascii=False,separators=(',',':')),uid))
  changed[uid]=(balance,recovered)
  report.append({'id':uid,'name':row['name'],'beforeRubies':row['rubies'],'afterRubies':balance if balance is not None else row['rubies'],'restoredReceipts':recovered,'sessionInvalidated':balance is not None})
 after={r[columns.index('id')]:dict(zip(columns,r)) for r in c.execute('select * from users')}
 assert before.keys()==after.keys()
 for uid,row in before.items():
  target,recovered=changed.get(uid,(None,[]))
  for key in columns:
   if key=='data' and uid in changed:continue
   if target is not None and key in ('rubies','tokenKey'):continue
   assert row[key]==after[uid][key],(uid,key)
  if uid in changed:
   old,new=data(row),data(after[uid]);expected=dict(old)
   if target is not None:expected['rubies']=target;assert after[uid]['rubies']==target
   if recovered:expected['claimedAchievements']=list(dict.fromkeys((old.get('claimedAchievements',[]) or [])+recovered))
   assert new==expected,(uid,'JSON unexpected change')
 c.commit()
except:
 c.rollback();raise
finally:c.close()
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'backup':backup_path,'usersVerified':len(before),'balancesChanged':sum(1 for target,_ in changed.values() if target is not None),'profilesWithRecoveredReceipts':len(restores),'changes':report,'verification':'PASS: all other fields and completed achievement progress unchanged'}
path=BACKUP+'/repair-result.json';open(path,'w').write(json.dumps(result,ensure_ascii=False,indent=2));os.chmod(path,0o600)
print(json.dumps(result,ensure_ascii=False,indent=2))
