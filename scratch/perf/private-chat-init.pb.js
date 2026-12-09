onBootstrap(function(e) {
 e.next();
 var users = $app.findCollectionByNameOrId('users');
 users.createRule = ''; users.listRule = '@request.auth.id != ""'; users.viewRule = '@request.auth.id != ""';
 $app.save(users);
 ['sender','recipient','stranger'].forEach(function(name) {
  var u = new Record(users);u.set('email',name+'@chat-qa.invalid');u.set('password','Synthetic-Chat-QA-87215');u.set('passwordConfirm','Synthetic-Chat-QA-87215');$app.save(u);
 });
 var c = new Collection({type:'base',name:'private_messages',listRule:'@request.auth.id != ""',viewRule:'@request.auth.id != ""',createRule:'@request.auth.id != ""',updateRule:'@request.auth.id != ""',deleteRule:'@request.auth.id != ""',fields:[{name:'gameId',type:'text'},{name:'senderId',type:'text'},{name:'recipientId',type:'text'},{name:'text',type:'text'},{name:'data',type:'json'},{name:'read',type:'bool'}]});
 $app.save(c);
});
