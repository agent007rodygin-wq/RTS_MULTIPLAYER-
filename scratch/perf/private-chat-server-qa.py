import urllib.request, urllib.error,json
base='http://127.0.0.1:18095'
def req(path,body=None,token='',method=None):
 data=None if body is None else json.dumps(body).encode()
 r=urllib.request.Request(base+path,data=data,headers={'Content-Type':'application/json','Authorization':token},method=method)
 try:
  with urllib.request.urlopen(r) as f:return f.status,json.load(f)
 except urllib.error.HTTPError as e:return e.code,json.load(e)
users={}
for name in ['sender','recipient','stranger']:
 status,res=req('/api/collections/users/auth-with-password',{'identity':name+'@chat-qa.invalid','password':'Synthetic-Chat-QA-87215'})
 assert status==200,(status,res);users[name]=res
s=users['sender'];r=users['recipient'];o=users['stranger']
status,msg=req('/api/collections/private_messages/records',{'gameId':'test-message','senderId':s['record']['id'],'recipientId':r['record']['id'],'text':'synthetic','data':{'text':'synthetic','participants':[s['record']['id'],r['record']['id']],'receiverId':r['record']['id']}},s['token'])
assert status==200,(status,msg)
path='/api/basingse/private-chat/delete';body={'messageId':'test-message','scope':'self'}
assert req(path,body)[0]==401
assert req(path,body,o['token'])[0]==403
assert req(path,{'messageId':'test-message','scope':'both'},r['token'])[0]==403
# Hold a PATCH after its authoritative read, race a hide against it.
import threading,time
patch_result=[]
def patch():
 patch_result.append(req('/api/collections/private_messages/records/'+msg['id'],{'data':{'text':'synthetic','qaDelay':True}},s['token'],method='PATCH'))
t=threading.Thread(target=patch);t.start()
for _ in range(100):
 if req('/api/qa/phase')[1].get('ready'):break
 time.sleep(.01)
else:raise AssertionError('PATCH barrier never reached')
assert req(path,body,r['token'])[0]==200
t.join();assert patch_result[0][0]==200,patch_result
status,current=req('/api/collections/private_messages/records/'+msg['id'],token=r['token'])
assert r['record']['id'] in current['data']['hiddenFor'],current
# Stale read/reaction patch cannot erase hiding or impersonate sender.
status,patched=req('/api/collections/private_messages/records/'+msg['id'],{'read':True,'senderId':o['record']['id'],'data':{'text':'synthetic','reactions':{'heart':[s['record']['id']]}}},s['token'],method='PATCH')
assert status==200,(status,patched)
assert patched['senderId']==s['record']['id'],patched
assert patched['data']['hiddenFor']==[r['record']['id']],patched
assert req('/api/collections/private_messages/records/'+msg['id'],token=r['token'],method='DELETE')[0]==403
assert req(path,{'messageId':'test-message','scope':'both'},s['token'])[0]==200
assert req('/api/collections/private_messages/records/'+msg['id'],token=s['token'])[0]==404
print('PASS: real PocketBase auth, sender/recipient/stranger, hide persistence, stale PATCH protection, native delete guard, global delete')
