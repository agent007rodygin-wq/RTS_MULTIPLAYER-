import sqlite3
import json
import os
import shutil

LIVE_DB = "/opt/basingsecryptocity/pocketbase/pb_data/data.db"
BACKUP_DB = "/opt/basingsecryptocity/backups/data_20261118_040009.db"
SNAPSHOT_BACKUP = "/opt/basingsecryptocity/pocketbase/pb_data/data_pre_restore_20261119.db"

# Target positions and definitions
TARGET_RESTORATIONS = {
    # Troll
    "179477021jupwkl": {"x": 994, "y": 971, "zoneId": "4_4", "monsterMode": "stand"},
    # Letter 'Я'
    "1794872648eovoo": {"x": 980, "y": 981, "zoneId": "4_4"},
    # Sunflowers at y=951
    "179478731btrqz7": {"x": 0, "y": 951, "zoneId": "0_4"},
    "179478731homi31": {"x": 1, "y": 951, "zoneId": "0_4"},
    "1794787373pgeq6": {"x": 2, "y": 951, "zoneId": "0_4"},
    "179478731m8qftp": {"x": 3, "y": 951, "zoneId": "0_4"},
    "179479137lxzb3h": {"x": 4, "y": 951, "zoneId": "0_4"},
    "179479137uioon0": {"x": 5, "y": 951, "zoneId": "0_4"},
    "179479271etukbz": {"x": 6, "y": 951, "zoneId": "0_4"},
    "179479278gzqj7r": {"x": 7, "y": 951, "zoneId": "0_4"},
    "1794791912jhysi": {"x": 8, "y": 951, "zoneId": "0_4"},
    "1794791898d5uj5": {"x": 9, "y": 951, "zoneId": "0_4"},
    "179478731gjq3ol": {"x": 999, "y": 951, "zoneId": "4_4"},
    # Beds at y=947
    "1794802519shi4k": {"x": 0, "y": 947, "zoneId": "0_4"},
    "179479551r2a5in": {"x": 1, "y": 947, "zoneId": "0_4"},
    "1794791319hzukp": {"x": 3, "y": 947, "zoneId": "0_4"},
}

def main():
    print(f"Creating pre-restore backup to {SNAPSHOT_BACKUP}...")
    shutil.copyfile(LIVE_DB, SNAPSHOT_BACKUP)
    print("Backup created successfully.")

    backup_conn = sqlite3.connect(BACKUP_DB)
    backup_cur = backup_conn.cursor()

    live_conn = sqlite3.connect(LIVE_DB)
    live_cur = live_conn.cursor()

    # Verify no collisions at target positions
    print("Checking for collisions at target coordinates...")
    target_ids = list(TARGET_RESTORATIONS.keys())
    for bid, target in TARGET_RESTORATIONS.items():
        live_cur.execute(
            "SELECT id, buildingId, ownerId FROM buildings WHERE x = ? AND y = ? AND id NOT IN ({})".format(
                ",".join(f"'{i}'" for i in target_ids)
            ),
            (target["x"], target["y"])
        )
        colliding = live_cur.fetchall()
        if colliding:
            raise RuntimeError(f"Collision detected at ({target['x']}, {target['y']}) with {colliding}")

    print("All target coordinates are clear! Proceeding with update transaction...")

    live_conn.execute("BEGIN TRANSACTION;")

    for bid, target in TARGET_RESTORATIONS.items():
        # Get historical data from backup DB
        backup_cur.execute("SELECT id, buildingId, ownerId, ownerName, data FROM buildings WHERE id = ?", (bid,))
        b_row = backup_cur.fetchone()

        live_cur.execute("SELECT id, buildingId, ownerId, ownerName, x, y, data FROM buildings WHERE id = ?", (bid,))
        l_row = live_cur.fetchone()
        if not l_row:
            print(f"WARNING: Building {bid} not found in live DB! Skipping.")
            continue

        # Prepare merged data JSON
        base_data = {}
        if b_row and b_row[4]:
            try:
                base_data = json.loads(b_row[4]) if isinstance(b_row[4], str) else b_row[4]
            except Exception:
                pass

        if not base_data and l_row[6]:
            try:
                base_data = json.loads(l_row[6]) if isinstance(l_row[6], str) else l_row[6]
            except Exception:
                pass

        base_data["x"] = target["x"]
        base_data["y"] = target["y"]
        base_data["zoneId"] = target["zoneId"]

        if "monsterMode" in target:
            base_data["monsterMode"] = target["monsterMode"]

        building_id = l_row[1] if l_row[1] else (b_row[1] if b_row else base_data.get("buildingId"))
        base_data["buildingId"] = str(building_id)

        new_data_str = json.dumps(base_data)

        live_cur.execute(
            "UPDATE buildings SET x = ?, y = ?, zoneId = ?, data = ?, updated = strftime('%Y-%m-%d %H:%M:%f', 'now') WHERE id = ?",
            (target["x"], target["y"], target["zoneId"], new_data_str, bid)
        )
        print(f"Updated {bid} (bId={building_id}) -> ({target['x']}, {target['y']}), zoneId={target['zoneId']}")

    live_conn.commit()
    print("Transaction committed successfully.")

    # Verification query
    print("\n--- Verifying Live DB State ---")
    for bid, target in TARGET_RESTORATIONS.items():
        live_cur.execute("SELECT id, buildingId, ownerId, x, y, zoneId FROM buildings WHERE id = ?", (bid,))
        row = live_cur.fetchone()
        print(f"Verified: {row}")

    backup_conn.close()
    live_conn.close()

if __name__ == "__main__":
    main()
