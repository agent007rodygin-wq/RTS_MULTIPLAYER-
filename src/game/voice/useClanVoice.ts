import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pb } from '../../pocketbase';

export interface ClanVoicePeer {
    id: string;
    clanId: string;
    userId: string;
    userName: string;
    selfMuted: boolean;
    leaderMuted: boolean;
    joinedAt: number;
    lastSeen: number;
}

export interface ClanVoiceRoom {
    id: string;
    clanId: string;
    leaderId: string;
    isLeader: boolean;
    enabled: boolean;
    mutedUids: string[];
    updatedAtMs: number;
}

export interface UseClanVoiceOptions {
    userId: string | null;
    userName: string;
    isInClan: boolean;
    clanId: string | number | null;
    isClanLeader: boolean;
    enabledForSession: boolean;
}

const RTC_CONFIG: RTCConfiguration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
    ],
    iceCandidatePoolSize: 4,
};

const HEARTBEAT_INTERVAL_MS = 18000;
const SIGNAL_POLL_INTERVAL_MS = 2500;
const VAD_POLL_INTERVAL_MS = 120;
const VAD_THRESHOLD = 0.022;
const RELAY_SAMPLE_RATE = 16000;
const RELAY_SILENCE_RMS = 0.0025;
const RELAY_GRACE_MS = 3500;

function normalizeRoom(raw: any, fallbackLeader: boolean): ClanVoiceRoom {
    return {
        id: String(raw?.id || ''),
        clanId: String(raw?.clanId || ''),
        leaderId: String(raw?.leaderId || ''),
        isLeader: typeof raw?.isLeader === 'boolean' ? raw.isLeader : fallbackLeader,
        enabled: raw?.enabled !== false,
        mutedUids: Array.isArray(raw?.mutedUids) ? raw.mutedUids.map((x: any) => String(x)) : [],
        updatedAtMs: Number(raw?.updatedAtMs || 0),
    };
}

function normalizePeer(raw: any): ClanVoicePeer {
    return {
        id: String(raw?.id || ''),
        clanId: String(raw?.clanId || ''),
        userId: String(raw?.userId || ''),
        userName: String(raw?.userName || 'Игрок'),
        selfMuted: Boolean(raw?.selfMuted),
        leaderMuted: Boolean(raw?.leaderMuted),
        joinedAt: Number(raw?.joinedAt || 0),
        lastSeen: Number(raw?.lastSeen || 0),
    };
}

async function apiPost<T = any>(path: string, body?: Record<string, any>): Promise<T> {
    return pb.send<T>(`/api/basingse/clan-voice/${path}`, {
        method: 'POST',
        body: body || {},
    });
}

async function apiGet<T = any>(path: string): Promise<T> {
    return pb.send<T>(`/api/basingse/clan-voice/${path}`, {
        method: 'GET',
    });
}

function resolveVoiceRelayWsUrl(token: string): string | null {
    if (typeof window === 'undefined' || !token) return null;
    try {
        const base = pb.baseUrl && /^https?:\/\//i.test(pb.baseUrl) ? pb.baseUrl : window.location.origin;
        const u = new URL(base);
        const wsProto = u.protocol === 'https:' ? 'wss:' : 'ws:';
        // Local Vite dev hits PocketBase on :8090 while relay runs on :8091; production proxies /voice-ws via Caddy on 443.
        const host = (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && u.port === '8090'
            ? `${u.hostname}:8091`
            : u.host;
        return `${wsProto}//${host}/voice-ws?token=${encodeURIComponent(token)}`;
    } catch {
        return null;
    }
}

export function useClanVoice({
    userId,
    userName,
    isInClan,
    clanId,
    isClanLeader,
    enabledForSession,
}: UseClanVoiceOptions) {
    const [room, setRoom] = useState<ClanVoiceRoom | null>(null);
    const [peers, setPeers] = useState<ClanVoicePeer[]>([]);
    const [joined, setJoined] = useState(false);
    const [joining, setJoining] = useState(false);
    const [selfMuted, setSelfMuted] = useState(false);
    const [micUnavailable, setMicUnavailable] = useState(false);
    const [micError, setMicError] = useState<string | null>(null);
    const [speakerMutedAll, setSpeakerMutedAll] = useState(false);
    const [localMutedUids, setLocalMutedUids] = useState<Record<string, boolean>>({});
    const [speakingUids, setSpeakingUids] = useState<Record<string, boolean>>({});
    const [peerStates, setPeerStates] = useState<Record<string, RTCPeerConnectionState>>({});
    const [relayConnected, setRelayConnected] = useState(false);
    const [relayActivePeers, setRelayActivePeers] = useState<Record<string, boolean>>({});
    const [audioBlocked, setAudioBlocked] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const joinedRef = useRef(false);
    const joinedAtLocalRef = useRef(0);
    const selfMutedRef = useRef(false);
    const speakerMutedAllRef = useRef(false);
    const localMutedUidsRef = useRef<Record<string, boolean>>({});
    const activeClanIdRef = useRef<string>('');
    const userIdRef = useRef<string | null>(userId);
    const peersRef = useRef<ClanVoicePeer[]>([]);
    const roomRef = useRef<ClanVoiceRoom | null>(null);
    const peerStatesRef = useRef<Record<string, RTCPeerConnectionState>>({});

    const localStreamRef = useRef<MediaStream | null>(null);
    const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
    const peerJoinedAtRef = useRef<Map<string, number>>(new Map());
    const peerCreatedAtRef = useRef<Map<string, number>>(new Map());
    const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
    const signalQueueRef = useRef<Map<string, Promise<void>>>(new Map());
    const seenSignalIdsRef = useRef<Set<string>>(new Set());
    const lastSignalMsRef = useRef<number>(0);
    const remoteAudioRef = useRef<Map<string, HTMLAudioElement>>(new Map());
    const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
    const audioCtxRef = useRef<AudioContext | null>(null);
    const analysersRef = useRef<Map<string, { analyser: AnalyserNode; source: MediaStreamAudioSourceNode; data: Uint8Array<ArrayBuffer> }>>(new Map());
    const makingOfferRef = useRef<Map<string, boolean>>(new Map());
    const iceRestartedRef = useRef<Set<string>>(new Set());

    // WSS relay fallback refs
    const relayWsRef = useRef<WebSocket | null>(null);
    const relayConnectedRef = useRef(false);
    const relayCaptureRef = useRef<{ source: MediaStreamAudioSourceNode; processor: ScriptProcessorNode; gain: GainNode } | null>(null);
    const relayPlayCursorRef = useRef<Map<string, number>>(new Map());
    const relaySpeakingUntilRef = useRef<Map<string, number>>(new Map());

    useEffect(() => { userIdRef.current = userId; }, [userId]);
    useEffect(() => { joinedRef.current = joined; }, [joined]);
    useEffect(() => { selfMutedRef.current = selfMuted; }, [selfMuted]);
    useEffect(() => { speakerMutedAllRef.current = speakerMutedAll; }, [speakerMutedAll]);
    useEffect(() => { localMutedUidsRef.current = localMutedUids; }, [localMutedUids]);
    useEffect(() => { peersRef.current = peers; }, [peers]);
    useEffect(() => { roomRef.current = room; }, [room]);
    useEffect(() => { peerStatesRef.current = peerStates; }, [peerStates]);
    useEffect(() => { relayConnectedRef.current = relayConnected; }, [relayConnected]);

    const leaderMuted = useMemo(() => {
        if (!userId) return false;
        if (room?.mutedUids?.includes(userId)) return true;
        const me = peers.find(p => p.userId === userId);
        return Boolean(me?.leaderMuted);
    }, [peers, room?.mutedUids, userId]);

    const leaderMutedRef = useRef(leaderMuted);
    useEffect(() => { leaderMutedRef.current = leaderMuted; }, [leaderMuted]);

    const ensureAudioContext = useCallback((): AudioContext | null => {
        if (typeof window === 'undefined') return null;
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return null;
        if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === 'suspended') {
            void audioCtxRef.current.resume().catch(() => {});
        }
        return audioCtxRef.current;
    }, []);

    const detachAnalyser = useCallback((uid: string) => {
        const entry = analysersRef.current.get(uid);
        if (entry) {
            try { entry.source.disconnect(); } catch (_e) {}
            analysersRef.current.delete(uid);
        }
    }, []);

    const attachAnalyser = useCallback((uid: string, stream: MediaStream) => {
        const ctx = ensureAudioContext();
        if (!ctx) return;
        try {
            detachAnalyser(uid);
            if (stream.getAudioTracks().length === 0) return;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            analyser.smoothingTimeConstant = 0.4;
            source.connect(analyser);
            const data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
            analysersRef.current.set(uid, { analyser, source, data });
        } catch (_e) {}
    }, [detachAnalyser, ensureAudioContext]);

    const teardownRelayCapture = useCallback(() => {
        const cap = relayCaptureRef.current;
        if (cap) {
            try { cap.processor.onaudioprocess = null; } catch (_e) {}
            try { cap.source.disconnect(); } catch (_e) {}
            try { cap.processor.disconnect(); } catch (_e) {}
            try { cap.gain.disconnect(); } catch (_e) {}
            relayCaptureRef.current = null;
        }
    }, []);

    const teardownRelaySocket = useCallback(() => {
        teardownRelayCapture();
        if (relayWsRef.current) {
            try {
                relayWsRef.current.onopen = null;
                relayWsRef.current.onmessage = null;
                relayWsRef.current.onclose = null;
                relayWsRef.current.onerror = null;
                relayWsRef.current.close();
            } catch (_e) {}
            relayWsRef.current = null;
        }
        relayConnectedRef.current = false;
        setRelayConnected(false);
        setRelayActivePeers({});
        relayPlayCursorRef.current.clear();
        relaySpeakingUntilRef.current.clear();
    }, [teardownRelayCapture]);

    const applyLocalTrackMute = useCallback(() => {
        const stream = localStreamRef.current;
        if (!stream) return;
        const shouldEnable = joinedRef.current && !selfMutedRef.current && !leaderMutedRef.current;
        stream.getAudioTracks().forEach(track => {
            track.enabled = shouldEnable;
        });
    }, []);

    const syncRemoteAudioElements = useCallback(() => {
        const peersByUid = new Map(peersRef.current.map(p => [p.userId, p]));
        remoteAudioRef.current.forEach((audio, remoteUid) => {
            const peer = peersByUid.get(remoteUid);
            const mutedByPeer = Boolean(peer?.selfMuted || peer?.leaderMuted);
            const mutedLocally = Boolean(speakerMutedAllRef.current || localMutedUidsRef.current[remoteUid]);
            audio.muted = mutedByPeer || mutedLocally;
        });
    }, []);

    useEffect(() => {
        applyLocalTrackMute();
        syncRemoteAudioElements();
    }, [joined, selfMuted, leaderMuted, speakerMutedAll, localMutedUids, peers, applyLocalTrackMute, syncRemoteAudioElements]);

    const cleanupPeerConnection = useCallback((remoteUid: string) => {
        const pc = pcsRef.current.get(remoteUid);
        if (pc) {
            try { pc.onicecandidate = null; pc.ontrack = null; pc.onconnectionstatechange = null; pc.close(); } catch (_e) {}
            pcsRef.current.delete(remoteUid);
        }
        peerJoinedAtRef.current.delete(remoteUid);
        peerCreatedAtRef.current.delete(remoteUid);
        pendingIceRef.current.delete(remoteUid);
        makingOfferRef.current.delete(remoteUid);
        iceRestartedRef.current.delete(remoteUid);
        relayPlayCursorRef.current.delete(remoteUid);
        relaySpeakingUntilRef.current.delete(remoteUid);
        detachAnalyser(remoteUid);
        remoteStreamsRef.current.delete(remoteUid);
        const audio = remoteAudioRef.current.get(remoteUid);
        if (audio) {
            try {
                audio.pause();
                audio.srcObject = null;
                audio.remove();
            } catch (_e) {}
            remoteAudioRef.current.delete(remoteUid);
        }
        setPeerStates(prev => {
            if (!prev[remoteUid]) return prev;
            const next = { ...prev };
            delete next[remoteUid];
            return next;
        });
        setSpeakingUids(prev => {
            if (!prev[remoteUid]) return prev;
            const next = { ...prev };
            delete next[remoteUid];
            return next;
        });
    }, [detachAnalyser]);

    const teardownAllMedia = useCallback(() => {
        teardownRelaySocket();
        Array.from(pcsRef.current.keys()).forEach(uid => cleanupPeerConnection(uid));
        signalQueueRef.current.clear();
        seenSignalIdsRef.current.clear();
        lastSignalMsRef.current = 0;
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(track => {
                try { track.stop(); } catch (_e) {}
            });
            localStreamRef.current = null;
        }
        if (userIdRef.current) {
            detachAnalyser(userIdRef.current);
        }
        setSpeakingUids({});
        setPeerStates({});
        setAudioBlocked(false);
    }, [cleanupPeerConnection, detachAnalyser, teardownRelaySocket]);

    const sendRtcSignal = useCallback(async (toUserId: string, kind: 'offer' | 'answer' | 'ice', payload: any) => {
        try {
            await apiPost('signal', { toUserId, kind, payload });
        } catch (err) {
            console.warn('[ClanVoice] signal failed:', kind, toUserId, err);
        }
    }, []);

    const getOrCreatePeerConnection = useCallback((remoteUid: string): RTCPeerConnection => {
        const existing = pcsRef.current.get(remoteUid);
        if (existing) return existing;

        const pc = new RTCPeerConnection(RTC_CONFIG);
        pcsRef.current.set(remoteUid, pc);
        peerCreatedAtRef.current.set(remoteUid, Date.now());
        setPeerStates(prev => ({ ...prev, [remoteUid]: pc.connectionState || 'new' }));

        const localStream = localStreamRef.current;
        if (localStream && localStream.getAudioTracks().length > 0) {
            localStream.getAudioTracks().forEach(track => {
                pc.addTrack(track, localStream);
            });
        } else {
            pc.addTransceiver('audio', { direction: 'recvonly' });
        }

        pc.onicecandidate = (event) => {
            if (event.candidate) {
                void sendRtcSignal(remoteUid, 'ice', event.candidate.toJSON());
            }
        };

        pc.ontrack = (event) => {
            const stream = (event.streams && event.streams[0]) ? event.streams[0] : new MediaStream([event.track]);
            remoteStreamsRef.current.set(remoteUid, stream);

            let audio = remoteAudioRef.current.get(remoteUid);
            if (!audio) {
                audio = document.createElement('audio');
                audio.autoplay = true;
                (audio as any).playsInline = true;
                audio.style.display = 'none';
                document.body.appendChild(audio);
                remoteAudioRef.current.set(remoteUid, audio);
            }
            audio.srcObject = stream;
            syncRemoteAudioElements();
            audio.play().catch((playErr) => {
                if (playErr?.name === 'NotAllowedError') {
                    setAudioBlocked(true);
                }
            });
            attachAnalyser(remoteUid, stream);
        };

        pc.onconnectionstatechange = () => {
            const state = pc.connectionState;
            setPeerStates(prev => ({ ...prev, [remoteUid]: state }));
            if (state === 'connected') {
                iceRestartedRef.current.delete(remoteUid);
            } else if (state === 'failed' && !iceRestartedRef.current.has(remoteUid)) {
                const myUid = userIdRef.current || '';
                if (myUid.localeCompare(remoteUid) < 0) {
                    iceRestartedRef.current.add(remoteUid);
                    void (async () => {
                        try {
                            makingOfferRef.current.set(remoteUid, true);
                            const offer = await pc.createOffer({ iceRestart: true });
                            await pc.setLocalDescription(offer);
                            if (pc.localDescription) {
                                await sendRtcSignal(remoteUid, 'offer', pc.localDescription.toJSON());
                            }
                        } catch (_e) {
                        } finally {
                            makingOfferRef.current.set(remoteUid, false);
                        }
                    })();
                }
            }
        };

        return pc;
    }, [attachAnalyser, sendRtcSignal, syncRemoteAudioElements]);

    const flushIceCandidates = useCallback(async (remoteUid: string, pc: RTCPeerConnection) => {
        const queue = pendingIceRef.current.get(remoteUid);
        if (!queue || queue.length === 0) return;
        pendingIceRef.current.delete(remoteUid);
        for (const candidate of queue) {
            try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch (_e) {}
        }
    }, []);

    const enqueueSignalWork = useCallback((remoteUid: string, work: () => Promise<void>) => {
        const prev = signalQueueRef.current.get(remoteUid) || Promise.resolve();
        const next = prev.then(work).catch((err) => {
            console.warn('[ClanVoice] signal handler error:', remoteUid, err);
        });
        signalQueueRef.current.set(remoteUid, next);
    }, []);

    const handleIncomingSignal = useCallback((record: any) => {
        if (!joinedRef.current) return;
        const myUid = userIdRef.current;
        if (!myUid) return;

        const sigId = String(record?.id || '');
        if (sigId) {
            if (seenSignalIdsRef.current.has(sigId)) return;
            seenSignalIdsRef.current.add(sigId);
            if (seenSignalIdsRef.current.size > 500) {
                const first = seenSignalIdsRef.current.values().next().value;
                if (first) seenSignalIdsRef.current.delete(first);
            }
        }
        const createdAtMs = Number(record?.createdAtMs || 0);
        if (createdAtMs > lastSignalMsRef.current) {
            lastSignalMsRef.current = createdAtMs;
        }

        const fromUserId = String(record?.fromUserId || '');
        const toUserId = String(record?.toUserId || '');
        const sigClanId = String(record?.clanId || '');
        const kind = String(record?.kind || '');
        const payload = record?.payload;

        if (!fromUserId || fromUserId === myUid || toUserId !== myUid) return;
        if (activeClanIdRef.current && sigClanId !== activeClanIdRef.current) return;

        enqueueSignalWork(fromUserId, async () => {
            if (!joinedRef.current) return;
            const pc = getOrCreatePeerConnection(fromUserId);

            if (kind === 'offer') {
                const polite = myUid.localeCompare(fromUserId) > 0;
                const offerCollision = Boolean(makingOfferRef.current.get(fromUserId)) || pc.signalingState !== 'stable';
                if (offerCollision && !polite) {
                    return;
                }
                if (offerCollision && polite) {
                    try {
                        await pc.setLocalDescription({ type: 'rollback' });
                    } catch (_e) {}
                }
                await pc.setRemoteDescription(new RTCSessionDescription(payload));
                await flushIceCandidates(fromUserId, pc);
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                if (pc.localDescription) {
                    await sendRtcSignal(fromUserId, 'answer', pc.localDescription.toJSON());
                }
            } else if (kind === 'answer') {
                if (pc.signalingState === 'have-local-offer') {
                    await pc.setRemoteDescription(new RTCSessionDescription(payload));
                    await flushIceCandidates(fromUserId, pc);
                }
            } else if (kind === 'ice') {
                if (pc.remoteDescription && pc.remoteDescription.type) {
                    try {
                        await pc.addIceCandidate(new RTCIceCandidate(payload));
                    } catch (_e) {}
                } else {
                    const list = pendingIceRef.current.get(fromUserId) || [];
                    list.push(payload);
                    pendingIceRef.current.set(fromUserId, list);
                }
            }
        });
    }, [enqueueSignalWork, flushIceCandidates, getOrCreatePeerConnection, sendRtcSignal]);

    const fetchMissedSignals = useCallback(async () => {
        if (!joinedRef.current) return;
        try {
            const since = lastSignalMsRef.current > 0 ? Math.max(0, lastSignalMsRef.current - 5000) : Date.now() - 15000;
            const res = await apiGet<{ signals: any[] }>(`signals?since=${since}`);
            if (Array.isArray(res?.signals)) {
                for (const sig of res.signals) {
                    handleIncomingSignal(sig);
                }
            }
        } catch (_e) {}
    }, [handleIncomingSignal]);

    const sendOfferToPeer = useCallback((remoteUid: string, pc: RTCPeerConnection, iceRestart = false) => {
        enqueueSignalWork(remoteUid, async () => {
            if (!joinedRef.current) return;
            if (!iceRestart && pc.signalingState !== 'stable') return;
            try {
                makingOfferRef.current.set(remoteUid, true);
                const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
                await pc.setLocalDescription(offer);
                if (pc.localDescription) {
                    await sendRtcSignal(remoteUid, 'offer', pc.localDescription.toJSON());
                }
            } finally {
                makingOfferRef.current.set(remoteUid, false);
            }
        });
    }, [enqueueSignalWork, sendRtcSignal]);

    const reconcileMesh = useCallback((peerList: ClanVoicePeer[]) => {
        if (!joinedRef.current) return;
        const myUid = userIdRef.current;
        if (!myUid) return;

        const remotePeers = peerList.filter(p => p.userId && p.userId !== myUid);
        const remoteIds = new Set(remotePeers.map(p => p.userId));

        for (const existingUid of Array.from(pcsRef.current.keys())) {
            if (!remoteIds.has(existingUid)) {
                cleanupPeerConnection(existingUid);
            }
        }

        for (const peer of remotePeers) {
            const remoteUid = peer.userId;
            const prevJoinedAt = peerJoinedAtRef.current.get(remoteUid);
            // If peer rejoined (new joinedAt), tear down stale RTCPeerConnection before reconnecting.
            if (prevJoinedAt !== undefined && peer.joinedAt && prevJoinedAt !== peer.joinedAt) {
                cleanupPeerConnection(remoteUid);
            }
            peerJoinedAtRef.current.set(remoteUid, peer.joinedAt || 0);

            if (!pcsRef.current.has(remoteUid)) {
                const pc = getOrCreatePeerConnection(remoteUid);
                if (myUid.localeCompare(remoteUid) < 0) {
                    sendOfferToPeer(remoteUid, pc);
                }
            }
        }
    }, [cleanupPeerConnection, getOrCreatePeerConnection, sendOfferToPeer]);

    useEffect(() => {
        if (joined) {
            reconcileMesh(peers);
        }
    }, [joined, peers, reconcileMesh]);

    const refreshState = useCallback(async () => {
        if (!enabledForSession || !isInClan) return;
        try {
            const res = await apiGet<{ room: ClanVoiceRoom; peers: ClanVoicePeer[] }>('state');
            if (res?.room) {
                const nextRoom = normalizeRoom(res.room, isClanLeader);
                activeClanIdRef.current = nextRoom.clanId;
                setRoom(nextRoom);
            }
            if (Array.isArray(res?.peers)) {
                setPeers(res.peers.map(normalizePeer));
            }
            setError(null);
        } catch (err: any) {
            const msg = String(err?.response?.error || err?.message || '');
            if (msg !== 'NOT_IN_CLAN') {
                setError(msg || 'Не удалось загрузить голосовой чат');
            }
        }
    }, [enabledForSession, isClanLeader, isInClan]);

    // Subscribe to clan voice room, peers, AND incoming signals while in a clan
    // so signals arriving immediately upon join() are never missed due to subscribe latency.
    useEffect(() => {
        if (!enabledForSession || !isInClan || !userId) {
            activeClanIdRef.current = '';
            setRoom(null);
            setPeers([]);
            if (joinedRef.current) {
                setJoined(false);
                teardownAllMedia();
                void apiPost('leave').catch(() => {});
            }
            return;
        }

        let cancelled = false;
        let unsubRooms: (() => void) | null = null;
        let unsubPeers: (() => void) | null = null;
        let unsubSignals: (() => void) | null = null;

        void (async () => {
            await refreshState();
            if (cancelled) return;

            try {
                unsubRooms = await pb.collection('clan_voice_rooms').subscribe('*', (e: any) => {
                    if (cancelled) return;
                    const rec = e?.record;
                    if (!rec) return;
                    const recClanId = String(rec.clanId || '');
                    if (activeClanIdRef.current && recClanId !== activeClanIdRef.current) return;
                    const nextRoom = normalizeRoom({
                        ...rec,
                        leaderId: roomRef.current?.leaderId || '',
                        isLeader: isClanLeader,
                    }, isClanLeader);
                    setRoom(nextRoom);
                    if (!nextRoom.enabled) {
                        setPeers([]);
                        if (joinedRef.current) {
                            joinedRef.current = false;
                            setJoined(false);
                            teardownAllMedia();
                        }
                    }
                });
            } catch (_e) {}

            try {
                unsubPeers = await pb.collection('clan_voice_peers').subscribe('*', (e: any) => {
                    if (cancelled) return;
                    const rec = e?.record;
                    if (!rec) return;
                    const recClanId = String(rec.clanId || '');
                    if (activeClanIdRef.current && recClanId !== activeClanIdRef.current) return;
                    const peer = normalizePeer(rec);
                    if (e.action === 'delete') {
                        setPeers(prev => prev.filter(p => p.userId !== peer.userId && p.id !== peer.id));
                        if (peer.userId === userIdRef.current && joinedRef.current) {
                            joinedRef.current = false;
                            setJoined(false);
                            teardownAllMedia();
                        }
                    } else {
                        setPeers(prev => {
                            const idx = prev.findIndex(p => p.userId === peer.userId);
                            if (idx >= 0) {
                                const next = prev.slice();
                                next[idx] = peer;
                                return next;
                            }
                            return [...prev, peer].sort((a, b) => a.joinedAt - b.joinedAt);
                        });
                    }
                });
            } catch (_e2) {}

            try {
                unsubSignals = await pb.collection('clan_voice_signals').subscribe('*', (e: any) => {
                    if (cancelled || e?.action !== 'create' || !e?.record) return;
                    handleIncomingSignal(e.record);
                });
            } catch (_e3) {}
        })();

        return () => {
            cancelled = true;
            if (unsubRooms) { try { unsubRooms(); } catch (_e) {} }
            if (unsubPeers) { try { unsubPeers(); } catch (_e2) {} }
            if (unsubSignals) { try { unsubSignals(); } catch (_e3) {} }
        };
    }, [clanId, enabledForSession, handleIncomingSignal, isClanLeader, isInClan, refreshState, teardownAllMedia, userId]);

    // Ensure WSS relay capture is running whenever at least one peer lacks a connected WebRTC link
    const syncRelayCapture = useCallback(() => {
        const ws = relayWsRef.current;
        const stream = localStreamRef.current;
        if (!joinedRef.current || !ws || ws.readyState !== WebSocket.OPEN || !stream || stream.getAudioTracks().length === 0) {
            teardownRelayCapture();
            return;
        }
        const myUid = userIdRef.current;
        const remotePeers = peersRef.current.filter(p => p.userId && p.userId !== myUid);
        const now = Date.now();
        const needsRelay = remotePeers.some(p => {
            const state = peerStatesRef.current[p.userId];
            if (state === 'connected') return false;
            if (state === 'failed' || state === 'disconnected') return true;
            return now - joinedAtLocalRef.current >= RELAY_GRACE_MS;
        });

        if (!needsRelay) {
            teardownRelayCapture();
            return;
        }
        if (relayCaptureRef.current) return;

        const ctx = ensureAudioContext();
        if (!ctx) return;
        try {
            const source = ctx.createMediaStreamSource(stream);
            const processor = ctx.createScriptProcessor(2048, 1, 1);
            const gain = ctx.createGain();
            gain.gain.value = 0;

            processor.onaudioprocess = (ev) => {
                if (!joinedRef.current || selfMutedRef.current || leaderMutedRef.current) return;
                const activeWs = relayWsRef.current;
                if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
                const input = ev.inputBuffer.getChannelData(0);
                if (!input || input.length === 0) return;

                let sumSq = 0;
                for (let i = 0; i < input.length; i++) {
                    sumSq += input[i] * input[i];
                }
                const rms = Math.sqrt(sumSq / input.length);
                if (rms < RELAY_SILENCE_RMS) return;

                const srcRate = ctx.sampleRate || 48000;
                const ratio = srcRate / RELAY_SAMPLE_RATE;
                const outLen = Math.max(1, Math.floor(input.length / ratio));
                const buf = new ArrayBuffer(4 + outLen * 2);
                const view = new DataView(buf);
                view.setUint32(0, RELAY_SAMPLE_RATE, false);
                for (let i = 0; i < outLen; i++) {
                    const start = Math.floor(i * ratio);
                    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
                    let acc = 0;
                    let cnt = 0;
                    for (let j = start; j < end; j++) {
                        acc += input[j];
                        cnt++;
                    }
                    const sample = cnt > 0 ? acc / cnt : input[start] || 0;
                    const clamped = Math.max(-1, Math.min(1, sample));
                    view.setInt16(4 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7FFF, true);
                }
                try {
                    activeWs.send(buf);
                } catch (_e) {}
            };

            source.connect(processor);
            processor.connect(gain);
            gain.connect(ctx.destination);
            relayCaptureRef.current = { source, processor, gain };
        } catch (_e) {}
    }, [ensureAudioContext, teardownRelayCapture]);

    const handleRelayBinaryMessage = useCallback((buffer: ArrayBuffer) => {
        if (!joinedRef.current || buffer.byteLength < 6) return;
        const bytes = new Uint8Array(buffer);
        const uidLen = bytes[0];
        if (uidLen === 0 || 1 + uidLen + 4 >= bytes.length) return;
        const fromUid = new TextDecoder().decode(bytes.subarray(1, 1 + uidLen));
        if (!fromUid || fromUid === userIdRef.current) return;

        // If WebRTC P2P is already connected for this peer, prefer direct WebRTC audio.
        if (peerStatesRef.current[fromUid] === 'connected') return;

        const peer = peersRef.current.find(p => p.userId === fromUid);
        if (!peer || peer.selfMuted || peer.leaderMuted || speakerMutedAllRef.current || localMutedUidsRef.current[fromUid]) {
            return;
        }

        const offset = 1 + uidLen;
        const view = new DataView(buffer, offset);
        const sampleRate = view.getUint32(0, false);
        if (sampleRate < 8000 || sampleRate > 48000) return;
        const sampleCount = Math.floor((buffer.byteLength - offset - 4) / 2);
        if (sampleCount <= 0) return;

        const ctx = ensureAudioContext();
        if (!ctx) return;

        const audioBuf = ctx.createBuffer(1, sampleCount, sampleRate);
        const ch = audioBuf.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < sampleCount; i++) {
            const s = view.getInt16(4 + i * 2, true) / 32768;
            ch[i] = s;
            sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / sampleCount);
        if (rms > VAD_THRESHOLD * 0.6) {
            relaySpeakingUntilRef.current.set(fromUid, Date.now() + 260);
        }

        const src = ctx.createBufferSource();
        src.buffer = audioBuf;
        src.connect(ctx.destination);

        const nowCtx = ctx.currentTime;
        let cursor = relayPlayCursorRef.current.get(fromUid) || 0;
        if (cursor < nowCtx + 0.015 || cursor > nowCtx + 0.35) {
            cursor = nowCtx + 0.03;
        }
        src.start(cursor);
        relayPlayCursorRef.current.set(fromUid, cursor + audioBuf.duration);

        setRelayActivePeers(prev => (prev[fromUid] ? prev : { ...prev, [fromUid]: true }));
    }, [ensureAudioContext]);

    // Connect WSS audio relay, signal catch-up poll, heartbeat, and VAD while joined
    useEffect(() => {
        if (!joined || !userId) return;

        let cancelled = false;
        const wsUrl = resolveVoiceRelayWsUrl(pb.authStore.token || '');
        if (wsUrl) {
            try {
                const ws = new WebSocket(wsUrl);
                ws.binaryType = 'arraybuffer';
                relayWsRef.current = ws;
                ws.onopen = () => {
                    if (cancelled) return;
                    relayConnectedRef.current = true;
                    setRelayConnected(true);
                    syncRelayCapture();
                };
                ws.onmessage = (ev) => {
                    if (cancelled) return;
                    if (ev.data instanceof ArrayBuffer) {
                        handleRelayBinaryMessage(ev.data);
                    }
                };
                ws.onclose = () => {
                    relayConnectedRef.current = false;
                    setRelayConnected(false);
                    teardownRelayCapture();
                };
                ws.onerror = () => {
                    relayConnectedRef.current = false;
                    setRelayConnected(false);
                };
            } catch (_e) {}
        }

        void fetchMissedSignals();

        const signalPollTimer = window.setInterval(() => {
            if (!joinedRef.current) return;
            const myUid = userIdRef.current || '';
            const remotePeers = peersRef.current.filter(p => p.userId && p.userId !== myUid);
            const hasUnconnected = remotePeers.some(p => peerStatesRef.current[p.userId] !== 'connected');
            if (hasUnconnected) {
                void fetchMissedSignals();
                syncRelayCapture();
                // Retry offer if stuck in 'new' / 'connecting' for > 6s
                const now = Date.now();
                for (const p of remotePeers) {
                    const pc = pcsRef.current.get(p.userId);
                    const created = peerCreatedAtRef.current.get(p.userId) || 0;
                    if (pc && (pc.connectionState === 'new' || pc.connectionState === 'connecting') && now - created > 6000 && !iceRestartedRef.current.has(p.userId)) {
                        if (myUid.localeCompare(p.userId) < 0) {
                            iceRestartedRef.current.add(p.userId);
                            sendOfferToPeer(p.userId, pc, true);
                        }
                    }
                }
            } else {
                syncRelayCapture();
            }
        }, SIGNAL_POLL_INTERVAL_MS);

        const hbTimer = window.setInterval(() => {
            void apiPost<{ ok: boolean; leaderMuted: boolean; enabled: boolean }>('heartbeat', {
                selfMuted: selfMutedRef.current,
            }).catch((err: any) => {
                const code = String(err?.response?.error || err?.message || '');
                if (code === 'VOICE_DISABLED' || code === 'NOT_IN_CLAN' || code === 'NOT_IN_VOICE') {
                    joinedRef.current = false;
                    setJoined(false);
                    teardownAllMedia();
                    void refreshState();
                }
            });
            const ws = relayWsRef.current;
            if (ws && ws.readyState === WebSocket.OPEN) {
                try { ws.send('{"type":"ping"}'); } catch (_e) {}
            }
        }, HEARTBEAT_INTERVAL_MS);

        const vadTimer = window.setInterval(() => {
            const now = Date.now();
            const nextSpeaking: Record<string, boolean> = {};
            analysersRef.current.forEach((entry, uid) => {
                const isSelf = uid === userIdRef.current;
                if (isSelf && (selfMutedRef.current || leaderMutedRef.current)) {
                    nextSpeaking[uid] = false;
                    return;
                }
                const peer = peersRef.current.find(p => p.userId === uid);
                if (!isSelf && (peer?.selfMuted || peer?.leaderMuted || speakerMutedAllRef.current || localMutedUidsRef.current[uid])) {
                    nextSpeaking[uid] = false;
                    return;
                }
                entry.analyser.getByteTimeDomainData(entry.data);
                let sum = 0;
                for (let i = 0; i < entry.data.length; i++) {
                    const v = (entry.data[i] - 128) / 128;
                    sum += v * v;
                }
                const rms = Math.sqrt(sum / entry.data.length);
                nextSpeaking[uid] = rms > VAD_THRESHOLD;
            });
            relaySpeakingUntilRef.current.forEach((until, uid) => {
                if (until > now) nextSpeaking[uid] = true;
            });
            setSpeakingUids(prev => {
                const prevKeys = Object.keys(prev);
                const nextKeys = Object.keys(nextSpeaking);
                if (prevKeys.length === nextKeys.length && nextKeys.every(k => prev[k] === nextSpeaking[k])) {
                    return prev;
                }
                return nextSpeaking;
            });
        }, VAD_POLL_INTERVAL_MS);

        const handleUnload = () => {
            if (!joinedRef.current) return;
            const token = pb.authStore.token;
            if (!token) return;
            try {
                void fetch(`${pb.baseUrl}/api/basingse/clan-voice/leave`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                    body: '{}',
                    keepalive: true,
                });
            } catch (_e) {}
        };
        window.addEventListener('pagehide', handleUnload);
        window.addEventListener('beforeunload', handleUnload);

        return () => {
            cancelled = true;
            window.clearInterval(signalPollTimer);
            window.clearInterval(hbTimer);
            window.clearInterval(vadTimer);
            window.removeEventListener('pagehide', handleUnload);
            window.removeEventListener('beforeunload', handleUnload);
            teardownRelaySocket();
        };
    }, [fetchMissedSignals, handleRelayBinaryMessage, joined, refreshState, sendOfferToPeer, syncRelayCapture, teardownAllMedia, teardownRelayCapture, teardownRelaySocket, userId]);

    useEffect(() => {
        if (joined) {
            syncRelayCapture();
        }
    }, [joined, peers, peerStates, relayConnected, selfMuted, leaderMuted, syncRelayCapture]);

    const acquireMicrophone = useCallback(async (): Promise<MediaStream | null> => {
        if (!navigator?.mediaDevices?.getUserMedia) {
            setMicUnavailable(true);
            setMicError('Браузер не поддерживает доступ к микрофону (требуется HTTPS)');
            return null;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
                video: false,
            });
            setMicUnavailable(false);
            setMicError(null);
            return stream;
        } catch (err: any) {
            const name = String(err?.name || '');
            if (name === 'OverconstrainedError') {
                try {
                    const fallback = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
                    setMicUnavailable(false);
                    setMicError(null);
                    return fallback;
                } catch (_e2) {}
            }
            setMicUnavailable(true);
            if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
                setMicError('Доступ к микрофону запрещён — вы в режиме слушателя');
            } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
                setMicError('Микрофон не найден — вы в режиме слушателя');
            } else {
                setMicError('Микрофон недоступен — вы в режиме слушателя');
            }
            return null;
        }
    }, []);

    const join = useCallback(async (options?: { listenOnly?: boolean }) => {
        if (joining || joinedRef.current || !userId || !isInClan) return;
        setJoining(true);
        setError(null);
        ensureAudioContext();
        try {
            let stream: MediaStream | null = null;
            let initialMuted = Boolean(options?.listenOnly);
            if (!options?.listenOnly) {
                stream = await acquireMicrophone();
                if (!stream) {
                    initialMuted = true;
                }
            } else {
                setMicUnavailable(false);
                setMicError(null);
            }
            localStreamRef.current = stream;
            selfMutedRef.current = initialMuted;
            setSelfMuted(initialMuted);

            const res = await apiPost<{ room: ClanVoiceRoom; peers: ClanVoicePeer[] }>('join', {
                userName: userName || 'Игрок',
                selfMuted: initialMuted,
            });

            if (res?.room) {
                const nextRoom = normalizeRoom(res.room, isClanLeader);
                activeClanIdRef.current = nextRoom.clanId;
                setRoom(nextRoom);
            }
            const peerList = Array.isArray(res?.peers) ? res.peers.map(normalizePeer) : [];
            setPeers(peerList);

            if (stream) {
                attachAnalyser(userId, stream);
            }
            joinedAtLocalRef.current = Date.now();
            joinedRef.current = true;
            setJoined(true);
            applyLocalTrackMute();
            reconcileMesh(peerList);
        } catch (err: any) {
            if (localStreamRef.current) {
                localStreamRef.current.getTracks().forEach(t => t.stop());
                localStreamRef.current = null;
            }
            const code = String(err?.response?.error || err?.message || '');
            if (code === 'VOICE_DISABLED') {
                setError('Голосовой чат отключён владельцем клана');
                await refreshState();
            } else {
                setError('Не удалось войти в голосовой чат');
            }
        } finally {
            setJoining(false);
        }
    }, [acquireMicrophone, applyLocalTrackMute, attachAnalyser, ensureAudioContext, isClanLeader, isInClan, joining, reconcileMesh, refreshState, userId, userName]);

    const leave = useCallback(async () => {
        joinedRef.current = false;
        setJoined(false);
        teardownAllMedia();
        try {
            await apiPost('leave');
        } catch (_e) {}
        await refreshState();
    }, [refreshState, teardownAllMedia]);

    const toggleSelfMute = useCallback(async () => {
        if (!joinedRef.current || !userId) return;
        if (leaderMutedRef.current) return;

        if (selfMutedRef.current && (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0)) {
            const stream = await acquireMicrophone();
            if (!stream) return;
            localStreamRef.current = stream;
            attachAnalyser(userId, stream);
            const track = stream.getAudioTracks()[0];
            if (track) {
                for (const [remoteUid, pc] of pcsRef.current.entries()) {
                    const sender = pc.getSenders().find(s => s.track?.kind === 'audio') || pc.getSenders()[0];
                    if (sender) {
                        await sender.replaceTrack(track);
                        const transceiver = pc.getTransceivers().find(t => t.sender === sender);
                        if (transceiver && transceiver.direction !== 'sendrecv') {
                            transceiver.direction = 'sendrecv';
                            sendOfferToPeer(remoteUid, pc);
                        }
                    } else {
                        pc.addTrack(track, stream);
                    }
                }
            }
            syncRelayCapture();
        }

        const nextMuted = !selfMutedRef.current;
        selfMutedRef.current = nextMuted;
        setSelfMuted(nextMuted);
        applyLocalTrackMute();
        try {
            await apiPost('self-mute', { muted: nextMuted });
        } catch (_e) {}
    }, [acquireMicrophone, applyLocalTrackMute, attachAnalyser, sendOfferToPeer, syncRelayCapture, userId]);

    const toggleSpeakerAll = useCallback(() => {
        setSpeakerMutedAll(prev => !prev);
    }, []);

    const toggleLocalMutePeer = useCallback((targetUid: string) => {
        setLocalMutedUids(prev => ({ ...prev, [targetUid]: !prev[targetUid] }));
    }, []);

    const toggleRoomEnabled = useCallback(async (enabled: boolean) => {
        try {
            const res = await apiPost<{ room: ClanVoiceRoom; peers: ClanVoicePeer[] }>('toggle-enabled', { enabled });
            if (res?.room) {
                setRoom(normalizeRoom(res.room, isClanLeader));
            }
            if (Array.isArray(res?.peers)) {
                setPeers(res.peers.map(normalizePeer));
            }
            if (!enabled && joinedRef.current) {
                joinedRef.current = false;
                setJoined(false);
                teardownAllMedia();
            }
        } catch (err: any) {
            setError(String(err?.response?.error || 'Не удалось изменить статус голосового чата'));
        }
    }, [isClanLeader, teardownAllMedia]);

    const setLeaderMute = useCallback(async (targetUserId: string, muted: boolean) => {
        try {
            const res = await apiPost<{ room: ClanVoiceRoom; peers: ClanVoicePeer[] }>('leader-mute', { targetUserId, muted });
            if (res?.room) {
                setRoom(normalizeRoom(res.room, isClanLeader));
            }
            if (Array.isArray(res?.peers)) {
                setPeers(res.peers.map(normalizePeer));
            }
        } catch (err: any) {
            setError(String(err?.response?.error || 'Не удалось изменить мут игрока'));
        }
    }, [isClanLeader]);

    const retryPlayAudio = useCallback(() => {
        ensureAudioContext();
        let blocked = false;
        remoteAudioRef.current.forEach((audio) => {
            audio.play().catch((err) => {
                if (err?.name === 'NotAllowedError') blocked = true;
            });
        });
        setAudioBlocked(blocked);
    }, [ensureAudioContext]);

    useEffect(() => {
        return () => {
            if (joinedRef.current) {
                teardownAllMedia();
            }
            if (audioCtxRef.current) {
                void audioCtxRef.current.close().catch(() => {});
                audioCtxRef.current = null;
            }
        };
    }, [teardownAllMedia]);

    return {
        room,
        peers,
        joined,
        joining,
        selfMuted,
        leaderMuted,
        micUnavailable,
        micError,
        speakerMutedAll,
        localMutedUids,
        speakingUids,
        peerStates,
        relayConnected,
        relayActivePeers,
        audioBlocked,
        error,
        refreshState,
        join,
        leave,
        toggleSelfMute,
        toggleSpeakerAll,
        toggleLocalMutePeer,
        toggleRoomEnabled,
        setLeaderMute,
        retryPlayAudio,
    };
}

export type ClanVoiceController = ReturnType<typeof useClanVoice>;
