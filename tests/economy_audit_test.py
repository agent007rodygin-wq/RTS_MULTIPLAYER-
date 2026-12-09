"""Exercise the production trigger SQL, including native writes outside PocketBase."""
import json
from pathlib import Path
import sqlite3
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
SQL = json.loads(subprocess.check_output([
    'node', '-e', "console.log(JSON.stringify(require('node:vm').runInNewContext(require('node:fs').readFileSync('./pb_hooks/economy_audit.js','utf8') + ';module.exports', {module:{}}).statements(['id','gold','rubies','energy','inventory','data'])))"
], cwd=ROOT))


class EconomyAuditTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.execute('CREATE TABLE users (id TEXT PRIMARY KEY, gold NUMERIC, rubies NUMERIC, energy NUMERIC, inventory JSON, data JSON)')
        for _ in range(2):
            for sql in SQL:
                self.db.execute(sql)
        self.db.execute("INSERT INTO users VALUES ('native',700,5,100,?,?)", (b'{"wood":4}', b'{"glory":9,"exp":3}'))
        self.db.commit()

    def changes(self):
        return self.db.execute("SELECT field,old_value,new_value,source,actor FROM economy_audit WHERE operation='UPDATE' ORDER BY id").fetchall()

    def test_raw_update_and_scope(self):
        self.db.execute("UPDATE users SET gold=10")
        self.db.execute("INSERT INTO economy_audit_context VALUES(1,'users.patch','adminID')")
        self.db.execute("UPDATE users SET inventory=?, data=?", (b'{}', b'{"glory":8,"exp":3}'))
        self.assertCountEqual(self.changes(), [
            ('gold','700','10','unattributed',None),
            ('inventory','{"wood":4}','{}','users.patch','adminID'),
            ('data.glory','9','8','users.patch','adminID'),
        ])

    def test_rollback_and_retry(self):
        self.db.execute("UPDATE users SET rubies=0, energy=0")
        self.db.rollback()
        self.assertEqual(self.changes(), [])
        self.db.execute("UPDATE users SET rubies=0")
        self.db.execute("UPDATE users SET rubies=0")
        self.assertEqual(len(self.changes()), 1)

    def test_private_data_and_legacy_payload(self):
        self.db.execute("UPDATE users SET data=?", (b'{"glory":9,"exp":3,"private":"not for audit"}',))
        self.assertEqual(self.changes(), [])
        self.db.execute("UPDATE users SET data='bad legacy json'")
        self.assertCountEqual([r[:3] for r in self.changes()], [('data.glory','9',None),('data.exp','3',None)])
        self.db.execute("DELETE FROM users WHERE id='native'")
        self.assertEqual(self.db.execute("SELECT old_value FROM economy_audit WHERE operation='DELETE' AND field='gold'").fetchone(), ('700',))

    def test_rejected_write_logging(self):
        command, bindings = json.loads(subprocess.check_output([
            'node', '-e', """
            const fs = require('node:fs');
            const vm = require('node:vm');
            const audit = vm.runInNewContext(fs.readFileSync('./pb_hooks/economy_audit.js', 'utf8') + ';module.exports', {module:{}, console});
            const app = {db: () => ({newQuery: sql => ({bind: args => ({execute: () => {
                console.log(JSON.stringify([sql.replace(/\\{:(\\w+)\\}/g, ':$1'), args]));
            }})})})};
            audit.recordRejected(app, {userId:'native', field:'rubies', oldValue:798,
                newValue:10, reason:'starter_reset', source:'users.patch.explosion.charge', actor:'native'});
            """
        ], cwd=ROOT))
        self.db.execute(command, bindings)
        row = self.db.execute("SELECT operation,field,old_value,new_value,source FROM economy_audit WHERE operation='REJECTED'").fetchone()
        self.assertEqual(row, ('REJECTED', 'rubies', '798', '10', 'guard.starter_reset.users.patch.explosion.charge'))


if __name__ == '__main__':
    unittest.main()
