// Private SQLite tables (no PocketBase collection or public API). Triggers and
// entries participate in the writer's transaction, including raw SQL writers.
const fields = ['gold', 'rubies', 'energy', 'inventory', 'glory', 'reputation', 'level', 'xp', 'exp', 'experience'];
const schema = [
    `CREATE TABLE IF NOT EXISTS economy_audit (
        id INTEGER PRIMARY KEY, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        user_id TEXT NOT NULL, operation TEXT NOT NULL, field TEXT NOT NULL,
        old_value TEXT, new_value TEXT, source TEXT NOT NULL, actor TEXT
    )`,
    'CREATE INDEX IF NOT EXISTS economy_audit_player ON economy_audit(user_id, id)',
    'CREATE INDEX IF NOT EXISTS economy_audit_time ON economy_audit(at)',
    `CREATE TABLE IF NOT EXISTS economy_audit_context (
        slot INTEGER PRIMARY KEY CHECK(slot=1), source TEXT NOT NULL, actor TEXT
    )`,
];

function fieldValue(row, key, mirror) {
    if (!row) return 'NULL';
    if (!mirror) return `CAST(${row}."${key}" AS TEXT)`;
    // Cast PocketBase's JSON BLOBs explicitly for both old and new SQLite.
    const data = `CAST(${row}.data AS TEXT)`;
    return `CAST(json_extract(CASE WHEN json_valid(${data}) THEN ${data} ELSE '{}' END, '$.${key}') AS TEXT)`;
}

function trigger(op, available, mirror) {
    const keys = mirror ? fields : fields.filter(key => available.includes(key));
    if (!keys.length || (mirror && !available.includes('data'))) return '';
    const old = op === 'INSERT' ? null : 'OLD';
    const next = op === 'DELETE' ? null : 'NEW';
    const columns = mirror ? ['data'] : keys;
    const event = op === 'UPDATE' ? 'UPDATE OF ' + columns.join(', ') : op;
    const changed = columns.map(col => `OLD."${col}" IS NOT NEW."${col}"`).join(' OR ');
    const prefix = mirror ? 'data.' : '';
    const parts = keys.map(key => `SELECT '${prefix}${key}' AS field, ${fieldValue(old, key, mirror)} AS a, ${fieldValue(next, key, mirror)} AS b`);
    return `CREATE TRIGGER IF NOT EXISTS economy_audit_${mirror ? 'mirror' : 'columns'}_${op}
        AFTER ${event} ON users ${op === 'UPDATE' ? 'WHEN ' + changed : ''} BEGIN
        INSERT INTO economy_audit(user_id,operation,field,old_value,new_value,source,actor)
        SELECT ${next || old}.id,'${op}',field,a,b,
               COALESCE((SELECT source FROM economy_audit_context WHERE slot=1),'unattributed'),
               (SELECT actor FROM economy_audit_context WHERE slot=1)
        FROM (${parts.join(' UNION ALL ')}) WHERE a IS NOT b;
    END`;
}

function statements(columns) {
    const result = schema.slice();
    for (const op of ['INSERT','UPDATE','DELETE']) {
        for (const mirror of [false,true]) {
            const sql = trigger(op, columns, mirror);
            if (sql) result.push(sql);
        }
    }
    return result;
}

function install(app) {
    app.runInTransaction(tx => {
        const columns = arrayOf(new DynamicModel({name:''}));
        tx.db().newQuery('SELECT name FROM pragma_table_info(\'users\')').all(columns);
        if (!columns.length) return; // A new instance may not yet have game collections.
        for (const sql of statements(Array.from(columns, col => col.name))) {
            tx.db().newQuery(sql).execute();
        }
    });
}

// Call inside an existing write transaction. SQLite serializes writers, so
// another connection cannot see this scope. Restore the caller on nested use.
function withContext(tx, info, fn) {
    const previous = arrayOf(new DynamicModel({source:'', actor:''}));
    tx.db().newQuery("SELECT source,coalesce(actor,'') AS actor FROM economy_audit_context WHERE slot=1").all(previous);
    const set = (source, actor) => tx.db().newQuery(
        'INSERT OR REPLACE INTO economy_audit_context(slot,source,actor) VALUES (1,{:source},{:actor})'
    ).bind({source, actor:actor || ''}).execute();
    set(info.source, info.actor);
    try { return fn(); }
    finally {
        if (previous.length) set(previous[0].source, previous[0].actor);
        else tx.db().newQuery('DELETE FROM economy_audit_context WHERE slot=1').execute();
    }
}

function recordRejected(app, info) {
    if (!app || !info) return;
    try {
        app.db().newQuery(
            'INSERT INTO economy_audit(user_id,operation,field,old_value,new_value,source,actor) VALUES ({:uid},\'REJECTED\',{:field},{:oldVal},{:newVal},{:source},{:actor})'
        ).bind({
            uid: String(info.userId || ''),
            field: String(info.field || ''),
            oldVal: info.oldValue == null ? null : String(info.oldValue),
            newVal: info.newValue == null ? null : String(info.newValue),
            source: 'guard.' + String(info.reason || 'rejected') + '.' + (info.source || 'users.patch'),
            actor: String(info.actor || '')
        }).execute();
    } catch (err) {
        console.log('[EconomyAudit] failed to record rejected write:', err);
    }
}

function saveAccount(tx, record, source, actor) {
    return withContext(tx, {source, actor}, () => tx.save(record));
}

module.exports = { statements, install, withContext, recordRejected, saveAccount };
