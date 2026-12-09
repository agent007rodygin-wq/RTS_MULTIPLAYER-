import sqlite3,json,os,glob
root='/opt/basingsecryptocity/backups';current=sqlite3.connect('file:/opt/basingsecryptocity/pocketbase/pb_data/data.db?mode=ro',uri=True)
def parse(s):
 try:
  d=json.loads(s or '{}');return d if isinstance(d,dict) else {}
 except:return {}
now={r[0]:(r[1],parse(r[2])) for r in current.execute('select id,name,data from users')};found={};sources=[]
for file in glob.glob(root+'/**/*.db',recursive=True):
 if os.path.basename(file).startswith('auxiliary'):continue
 try:
  c=sqlite3.connect('file:'+file+'?mode=ro',uri=True)
  for uid,raw in c.execute('select id,data from users'):
   if uid not in now:continue
   for tier in parse(raw).get('claimedAchievements',[]) or []:
    if isinstance(tier,str):found.setdefault(uid,set()).add(tier)
  sources.append(file);c.close()
 except Exception as e:print('WARN',file,type(e).__name__)
restore={uid:sorted(ids-set(now[uid][1].get('claimedAchievements',[]) or [])) for uid,ids in found.items()}
restore={uid:ids for uid,ids in restore.items() if ids}
for uid,ids in restore.items():print(json.dumps({'name':now[uid][0],'restoreReceipts':ids},ensure_ascii=False))
out={'sources':sources,'restore':restore}
os.makedirs(root+'/achievement-replay-20261119',exist_ok=True);path=root+'/achievement-replay-20261119/receipt-recovery-evidence.json';open(path,'w').write(json.dumps(out,ensure_ascii=False));os.chmod(path,0o600)
print('receiptRecoveryProfiles',len(restore))
