#!/usr/bin/env python3
"""
Lightweight RFC 6455 WebSocket audio relay for BaSingSe clan voice chat.
Runs behind Caddy (/voice-ws*) on 127.0.0.1:8091 as an automatic fallback
when two players' WebRTC P2P ICE fails behind symmetric NAT/CGNAT/VPN.
"""

import asyncio
import base64
import hashlib
import json
import os
import struct
import urllib.error
import urllib.parse
import urllib.request

HOST = os.environ.get("VOICE_RELAY_HOST", "127.0.0.1")
PORT = int(os.environ.get("VOICE_RELAY_PORT", "8091"))
PB_URL = os.environ.get("VOICE_RELAY_PB_URL", "http://127.0.0.1:8090")
WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_FRAME_BYTES = 16384

# rooms[clan_id][user_id] = ClientConn
rooms: dict[str, dict[str, "ClientConn"]] = {}


class ClientConn:
    def __init__(self, user_id: str, clan_id: str, writer: asyncio.StreamWriter):
        self.user_id = user_id
        self.uid_bytes = user_id.encode("utf-8")[:255]
        self.clan_id = clan_id
        self.writer = writer
        self.closed = False
        self.send_lock = asyncio.Lock()

    async def send_frame(self, opcode: int, payload: bytes) -> None:
        if self.closed:
            return
        frame = encode_ws_frame(opcode, payload)
        async with self.send_lock:
            if self.closed:
                return
            try:
                self.writer.write(frame)
                await self.writer.drain()
            except Exception:
                self.closed = True


def encode_ws_frame(opcode: int, payload: bytes) -> bytes:
    length = len(payload)
    header = bytearray()
    header.append(0x80 | (opcode & 0x0F))
    if length < 126:
        header.append(length)
    elif length < 65536:
        header.append(126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", length))
    return bytes(header) + payload


async def read_ws_frame(reader: asyncio.StreamReader) -> tuple[int, bytes] | None:
    try:
        head = await reader.readexactly(2)
    except (asyncio.IncompleteReadError, ConnectionError):
        return None
    b1, b2 = head[0], head[1]
    opcode = b1 & 0x0F
    masked = bool(b2 & 0x80)
    length = b2 & 0x7F

    if length == 126:
        length = struct.unpack("!H", await reader.readexactly(2))[0]
    elif length == 127:
        length = struct.unpack("!Q", await reader.readexactly(8))[0]

    if length > MAX_FRAME_BYTES:
        return None

    mask_key = await reader.readexactly(4) if masked else b""
    payload = bytearray(await reader.readexactly(length))
    if masked:
        for i in range(length):
            payload[i] ^= mask_key[i & 3]
    return opcode, bytes(payload)


def verify_pb_token(token: str) -> tuple[str, str] | None:
    if not token or len(token) > 2048:
        return None
    req = urllib.request.Request(
        f"{PB_URL}/api/basingse/clan-voice/state",
        headers={"Authorization": f"Bearer {token}"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if not data.get("success"):
            return None
        user_id = str(data.get("userId") or "").strip()
        room = data.get("room") or {}
        clan_id = str(room.get("clanId") or "").strip()
        if not user_id or not clan_id or not room.get("enabled", True):
            return None
        return user_id, clan_id
    except Exception:
        return None


async def handle_client(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    conn: ClientConn | None = None
    try:
        raw_head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=5.0)
        lines = raw_head.decode("latin1").split("\r\n")
        if not lines or " " not in lines[0]:
            writer.close()
            return

        method, target, *_ = lines[0].split(" ")
        if method != "GET":
            writer.write(b"HTTP/1.1 405 Method Not Allowed\r\n\r\n")
            await writer.drain()
            writer.close()
            return

        headers: dict[str, str] = {}
        for line in lines[1:]:
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()

        ws_key = headers.get("sec-websocket-key", "")
        if not ws_key:
            writer.write(b"HTTP/1.1 400 Bad Request\r\n\r\n")
            await writer.drain()
            writer.close()
            return

        parsed = urllib.parse.urlparse(target)
        qs = urllib.parse.parse_qs(parsed.query)
        token = (qs.get("token") or [""])[0]
        if not token:
            auth_h = headers.get("authorization", "")
            if auth_h.lower().startswith("bearer "):
                token = auth_h[7:].strip()

        verified = await asyncio.to_thread(verify_pb_token, token)
        if not verified:
            writer.write(b"HTTP/1.1 401 Unauthorized\r\n\r\n")
            await writer.drain()
            writer.close()
            return

        user_id, clan_id = verified
        accept = base64.b64encode(hashlib.sha1((ws_key + WS_MAGIC).encode("latin1")).digest()).decode("ascii")
        handshake = (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
        )
        writer.write(handshake.encode("latin1"))
        await writer.drain()

        clan_peers = rooms.setdefault(clan_id, {})
        prev = clan_peers.get(user_id)
        if prev:
            prev.closed = True
            try:
                prev.writer.close()
            except Exception:
                pass
        conn = ClientConn(user_id, clan_id, writer)
        clan_peers[user_id] = conn

        await conn.send_frame(0x1, json.dumps({"type": "ready", "userId": user_id, "clanId": clan_id}).encode("utf-8"))

        while not conn.closed:
            frame = await read_ws_frame(reader)
            if frame is None:
                break
            opcode, payload = frame
            if opcode == 0x8:  # Close
                await conn.send_frame(0x8, b"")
                break
            if opcode == 0x9:  # Ping
                await conn.send_frame(0xA, payload)
                continue
            if opcode == 0x1:  # Text control
                if payload == b'{"type":"ping"}' or payload == b"ping":
                    await conn.send_frame(0x1, b'{"type":"pong"}')
                continue
            if opcode == 0x2 and payload:  # Binary audio frame
                packet = bytes([len(conn.uid_bytes)]) + conn.uid_bytes + payload
                targets = [c for uid, c in list(rooms.get(clan_id, {}).items()) if uid != user_id and not c.closed]
                if targets:
                    await asyncio.gather(*(c.send_frame(0x2, packet) for c in targets), return_exceptions=True)
    except Exception:
        pass
    finally:
        if conn is not None:
            conn.closed = True
            clan_peers = rooms.get(conn.clan_id)
            if clan_peers and clan_peers.get(conn.user_id) is conn:
                del clan_peers[conn.user_id]
                if not clan_peers:
                    del rooms[conn.clan_id]
        try:
            writer.close()
            await writer.wait_closed()
        except Exception:
            pass


async def main() -> None:
    server = await asyncio.start_server(handle_client, HOST, PORT)
    print(f"[VoiceRelay] listening on {HOST}:{PORT} -> {PB_URL}", flush=True)
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
