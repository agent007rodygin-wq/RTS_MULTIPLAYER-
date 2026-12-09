// Match PocketBase's JSONExtract expression so the garden worker filter can use the index.
migrate(function (app) {
    app.db().newQuery(
        "CREATE INDEX IF NOT EXISTS idx_buildings_garden_worker_deadline ON buildings (" +
        "(CASE WHEN json_valid(data) THEN JSON_EXTRACT(data, '$.gardenWorkerId') ELSE JSON_EXTRACT(json_object('pb', data), '$.pb.gardenWorkerId') END), " +
        "(CASE WHEN json_valid(data) THEN JSON_EXTRACT(data, '$.workEndTime') ELSE JSON_EXTRACT(json_object('pb', data), '$.pb.workEndTime') END))"
    ).execute();
}, function (app) {
    app.db().newQuery("DROP INDEX IF EXISTS idx_buildings_garden_worker_deadline").execute();
});
