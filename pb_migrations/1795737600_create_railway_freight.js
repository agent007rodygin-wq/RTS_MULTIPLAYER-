migrate(function(app) {
    var trains = new Collection({
        type: 'base',
        name: 'railway_trains',
        fields: [
            { name: 'ownerId', type: 'text', required: true },
            { name: 'stationId', type: 'text', required: true },
            { name: 'wagons', type: 'number', required: true, onlyInt: true, min: 3 },
        ],
        indexes: [
            'CREATE UNIQUE INDEX idx_railway_trains_station ON railway_trains (stationId)',
            'CREATE INDEX idx_railway_trains_owner ON railway_trains (ownerId)',
        ],
    });
    app.save(trains);

    var trips = new Collection({
        type: 'base',
        name: 'railway_trips',
        fields: [
            { name: 'trainId', type: 'relation', collectionId: trains.id, required: true, maxSelect: 1 },
            { name: 'phase', type: 'select', required: true, maxSelect: 1,
                values: ['travelling', 'processing', 'blocked', 'delivered'] },
            { name: 'nextAt', type: 'number', onlyInt: true, min: 0 },
            { name: 'manifest', type: 'json' },
            { name: 'route', type: 'json', required: true },
            { name: 'stopIndex', type: 'number', onlyInt: true, min: 0 },
            { name: 'cycleEndsAt', type: 'number', onlyInt: true, min: 0 },
            { name: 'blockedReason', type: 'text' },
            { name: 'created', type: 'autodate', onCreate: true },
        ],
        indexes: [
            "CREATE UNIQUE INDEX idx_railway_trips_active ON railway_trips (trainId) WHERE phase != 'delivered'",
            'CREATE INDEX idx_railway_trips_due ON railway_trips (phase, nextAt)',
        ],
    });
    app.save(trips);
}, function(app) {
    app.delete(app.findCollectionByNameOrId('railway_trips'));
    app.delete(app.findCollectionByNameOrId('railway_trains'));
});
