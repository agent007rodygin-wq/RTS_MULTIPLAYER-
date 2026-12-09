#!/usr/bin/env python3
"""Summarize game incidents from PocketBase journal lines on stdin."""
import argparse
from collections import Counter, defaultdict
import datetime as dt
import json
import pathlib
import sqlite3
import sys

MARKER = '[GameIncident] '


def load_events(lines, player):
    events = {}
    for line in lines:
        if MARKER not in line:
            continue
        try:
            entry = json.loads(line.split(MARKER, 1)[1])
            if entry['player'] != player:
                continue
            for event in entry['events']:
                key = tuple(event.get(field) for field in ('session', 'at', 'area', 'stage', 'outcome', 'ms', 'status'))
                events[key] = event
        except (KeyError, ValueError, TypeError):
            continue
    return sorted(events.values(), key=lambda event: event['at'])


def classify(events):
    groups = defaultdict(list)
    for event in events:
        groups[event['area']].append(event)
    results = []
    for area, rows in sorted(groups.items()):
        alerts = [row for row in rows if row['outcome'] in ('slow', 'timeout', 'failed', 'recovered')]
        counts = Counter((row['stage'], row['outcome'], row.get('status')) for row in alerts)
        slowest = max((row.get('ms', 0) for row in alerts), default=0)
        results.append({
            'area': area,
            'events': len(rows),
            'slowest_ms': slowest or None,
            'signals': [{'stage': stage, 'outcome': outcome, 'http': status, 'count': count}
                        for (stage, outcome, status), count in counts.most_common()],
        })

    sessions = defaultdict(list)
    for row in groups['startup']:
        sessions[row['session']].append(row)
    startup = []
    for session, rows in sessions.items():
        boot = next((row for row in rows if row['stage'] == 'boot'), None)
        ready = next((row for row in rows if row['stage'] == 'ready'), None)
        if not boot and not ready and not any(row['outcome'] == 'failed' for row in rows):
            continue
        received = ['auth', 'profile', 'own_buildings', 'zone']
        confirmed = {row['stage'] for row in rows if row['outcome'] == 'ok'}
        startup.append({
            'session': session,
            'elapsed_ms': ready['at'] - boot['at'] if ready and boot and ready['at'] >= boot['at'] else None,
            'ready': bool(ready),
            'missing_checkpoints': [stage for stage in received if stage not in confirmed] if not ready else [],
        })
    return results, startup


def gold_rows(connection, player, events, anchor):
    if anchor:
        start = anchor - dt.timedelta(minutes=5)
        end = anchor + dt.timedelta(minutes=5)
    elif events:
        start = dt.datetime.fromtimestamp(max(0, events[0]['at'] - 120000) / 1000, dt.timezone.utc)
        end = dt.datetime.fromtimestamp((events[-1]['at'] + 120000) / 1000, dt.timezone.utc)
    else:
        return []
    rows = connection.execute("""
        SELECT at, source, old_value, new_value FROM economy_audit
        WHERE user_id = ? AND field = 'gold' AND at >= ? AND at <= ?
        ORDER BY id DESC LIMIT 100
        """, (player, start.isoformat(timespec='milliseconds').replace('+00:00', 'Z'),
              end.isoformat(timespec='milliseconds').replace('+00:00', 'Z')))
    return [dict(row) for row in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    identity = parser.add_mutually_exclusive_group(required=True)
    identity.add_argument('--player', help='PocketBase player ID')
    identity.add_argument('--nickname', help='Exact player name, resolved from read-only DB')
    parser.add_argument('--economy-db', type=pathlib.Path)
    parser.add_argument('--at', type=dt.datetime.fromisoformat, help='Timestamp with UTC offset for a ten-minute incident window')
    args = parser.parse_args()
    if args.at and not args.at.tzinfo:
        parser.error('--at must include a UTC offset')
    connection = None
    if args.economy_db:
        connection = sqlite3.connect(args.economy_db.resolve().as_uri() + '?mode=ro', uri=True)
        connection.row_factory = sqlite3.Row
    player = args.player
    if args.nickname:
        if not connection:
            parser.error('--nickname requires --economy-db')
        players = connection.execute('SELECT id FROM users WHERE name = ? LIMIT 2', (args.nickname,)).fetchall()
        if len(players) != 1:
            parser.error('nickname is missing or ambiguous')
        player = players[0]['id']
    events = load_events(sys.stdin, player)
    if args.at:
        anchor_ms = args.at.timestamp() * 1000
        events = [event for event in events if abs(event['at'] - anchor_ms) <= 300000]
    areas, startup = classify(events)
    result = {'player': player, 'event_count': len(events), 'areas': areas, 'startup': startup, 'timeline': events}
    if connection:
        result['gold_changes_near_events'] = gold_rows(connection, player, events, args.at.astimezone(dt.timezone.utc) if args.at else None)
        connection.close()
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
