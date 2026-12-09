onBootstrap(e => {
    e.next();
    require(`${__hooks}/economy_audit.js`).install(e.app);
});

cronAdd('prune-economy-audit', '*/10 * * * *', () => {
    $app.db().newQuery(`DELETE FROM economy_audit WHERE id IN (
        SELECT id FROM economy_audit WHERE at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-90 days')
        ORDER BY at LIMIT 5000
    )`).execute();
});
