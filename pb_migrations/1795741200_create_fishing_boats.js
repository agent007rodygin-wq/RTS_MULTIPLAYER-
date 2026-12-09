migrate(function(app) {
    var yards = new Collection({
        type:'base',name:'fishing_yards',
        fields:[
            {name:'ownerId',type:'text',required:true},
            {name:'buildingId',type:'text',required:true},
            {name:'level',type:'number',required:true,onlyInt:true,min:1,max:2},
        ],
        indexes:[
            'CREATE UNIQUE INDEX idx_fishing_yards_building ON fishing_yards (buildingId)',
            'CREATE INDEX idx_fishing_yards_owner ON fishing_yards (ownerId)',
        ],
    });
    app.save(yards);
    var boats = new Collection({
        type:'base',name:'fishing_boats',
        fields:[
            {name:'ownerId',type:'text',required:true},
            {name:'yard',type:'relation',required:true,collectionId:yards.id,maxSelect:1},
            {name:'placement',type:'select',required:true,maxSelect:1,values:['water','shipyard']},
            {name:'phase',type:'select',required:true,maxSelect:1,values:['idle','auto','manual','returning','waiting']},
            {name:'hp',type:'number',required:true,onlyInt:true,min:1,max:3000},
            {name:'capacity',type:'number',required:true,onlyInt:true,min:30},
            {name:'x',type:'number',onlyInt:true},
            {name:'y',type:'number',onlyInt:true},
            {name:'cargo',type:'json'},
            {name:'nextAt',type:'number',onlyInt:true,min:0},
            {name:'lastCastAt',type:'number',onlyInt:true,min:0},
            {name:'voyage',type:'json'},
            {name:'lastSale',type:'json'},
            {name:'attackAt',type:'number',onlyInt:true,min:0},
            {name:'attack',type:'json'},
            {name:'created',type:'autodate',onCreate:true},
        ],
        indexes:[
            'CREATE INDEX idx_fishing_boats_owner ON fishing_boats (ownerId)',
            'CREATE INDEX idx_fishing_boats_yard ON fishing_boats (yard)',
            'CREATE INDEX idx_fishing_boats_due ON fishing_boats (phase,nextAt)',
            'CREATE INDEX idx_fishing_boats_attack_at ON fishing_boats (attackAt)',
            'CREATE INDEX idx_fishing_boats_position ON fishing_boats (placement,x,y)',
        ],
    });
    app.save(boats);
    app.save(new Collection({
        type:'base',name:'fishing_boat_commands',
        fields:[
            {name:'ownerId',type:'text',required:true},
            {name:'requestId',type:'text',required:true},
            {name:'response',type:'json',required:true},
            {name:'created',type:'autodate',onCreate:true},
        ],
        indexes:['CREATE UNIQUE INDEX idx_fishing_commands_request ON fishing_boat_commands (ownerId,requestId)'],
    }));
},function(app) {
    app.delete(app.findCollectionByNameOrId('fishing_boat_commands'));
    app.delete(app.findCollectionByNameOrId('fishing_boats'));
    app.delete(app.findCollectionByNameOrId('fishing_yards'));
});
