migrate(function(app) {
    const text = name => ({name, type:'text', required:true});
    const number = name => ({name, type:'number', onlyInt:true, min:0});
    app.save(new Collection({type:'base',name:'aquariums',
        fields:[text('ownerId'), {name:'state',type:'json',required:true}],
        indexes:['CREATE UNIQUE INDEX idx_aquarium_owner ON aquariums (ownerId)'],
    }));
    app.save(new Collection({type:'base',name:'fishing_fry',
        fields:[text('ownerId'),text('boatId'),text('speciesKey'),text('status'),number('caughtAt'),number('price')],
        indexes:['CREATE INDEX idx_fishing_fry_owner ON fishing_fry (ownerId,status)', 'CREATE INDEX idx_fishing_fry_market ON fishing_fry (status,caughtAt)'],
    }));
    app.save(new Collection({type:'base',name:'aquarium_commands',
        fields:[text('ownerId'),text('operationId'),text('signature'),{name:'result',type:'json',required:true}],
        indexes:['CREATE UNIQUE INDEX idx_aquarium_operation ON aquarium_commands (ownerId,operationId)'],
    }));
},function(app) {
    for(const name of ['aquarium_commands','fishing_fry','aquariums']) app.delete(app.findCollectionByNameOrId(name));
});
