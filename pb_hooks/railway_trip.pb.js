cronAdd('railway-arrivals', '* * * * *', function() {
    var now = Date.now();
    var due = $app.findRecordsByFilter('railway_trips',
        '(phase = "travelling" || phase = "processing") && nextAt <= {:now}', 'nextAt', 100, 0, {now:now});
    for (var candidate of due) {
        try {
            $app.runInTransaction(function(tx) {
                var trip = tx.findRecordById('railway_trips', candidate.id);
                require(__hooks + '/railway_trip_utils.cjs').advanceTrip(tx, trip, now, __hooks);
            });
        } catch (error) {
            console.error('Railway arrival failed', candidate.id, String(error));
        }
    }
});
