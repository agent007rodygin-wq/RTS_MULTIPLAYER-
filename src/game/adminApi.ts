import { pb } from '../pocketbase';

const ADMIN_API_PATH = '/api/basingse/admin';

export type AdminPlayer = {
    id: string;
    uid: string;
    name: string;
    level: number;
    gold: number;
    rubies: number;
    energy: number;
    inventory: Record<string, number>;
    bannedUntil: number;
};

export type AdminChatMessage = {
    id: string;
    sender: string;
    senderId: string;
    type: string;
    text: string;
    timestamp: number;
};

export type AdminWorldObject = {
    id: string;
    collection: 'buildings' | 'map_resources' | 'dropped_items';
    kind: string;
    ownerId: string;
    x: number;
    y: number;
};

type AdminResponse<T> = { success: boolean; error?: string; message?: string } & T;

async function adminRequest<T>(action: string, body: Record<string, unknown>, adminToken?: string): Promise<AdminResponse<T>> {
    const response = await fetch(`${pb.baseUrl}${ADMIN_API_PATH}/${action}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(pb.authStore.token ? { Authorization: pb.authStore.token } : {}),
        },
        body: JSON.stringify({ ...body, ...(adminToken ? { adminToken } : {}) }),
    });
    if (response.status === 403 && adminToken) window.sessionStorage.removeItem('basingse-admin-token');
    const payload = await response.json().catch(() => ({})) as AdminResponse<T>;
    if (!response.ok || !payload.success) {
        throw new Error(payload.message || payload.error || `Admin request failed (${response.status})`);
    }
    return payload;
}

export async function adminLogin(password: string): Promise<string> {
    const result = await adminRequest<{ adminToken: string }>('login', { password });
    window.sessionStorage.setItem('basingse-admin-token', result.adminToken);
    return result.adminToken;
}

export async function adminChangePassword(adminToken: string, currentPassword: string, newPassword: string): Promise<void> {
    await adminRequest('change-password', { currentPassword, newPassword }, adminToken);
    window.sessionStorage.removeItem('basingse-admin-token');
}

export async function adminListUsers(adminToken: string): Promise<AdminPlayer[]> {
    const result = await adminRequest<{ users: AdminPlayer[] }>('users', {}, adminToken);
    return result.users || [];
}

export async function adminUpdatePlayer(adminToken: string, input: { targetId: string; field: string; operation: 'add' | 'remove' | 'set'; amount: number }): Promise<void> {
    await adminRequest('player-update', input, adminToken);
}

export async function adminListChat(adminToken: string): Promise<AdminChatMessage[]> {
    const result = await adminRequest<{ messages: AdminChatMessage[] }>('chat-list', {}, adminToken);
    return result.messages || [];
}

export async function adminDeleteChatMessage(adminToken: string, messageId: string): Promise<void> {
    await adminRequest('chat-delete', { messageId }, adminToken);
}

export async function adminBanPlayer(adminToken: string, targetId: string, durationMinutes: number, reason: string): Promise<void> {
    await adminRequest('ban', { targetId, durationMinutes, reason }, adminToken);
}

export async function adminRestartServer(adminToken: string, delayMinutes: number, warningMinutes: number, message: string): Promise<void> {
    await adminRequest('restart', { delayMinutes, warningMinutes, message }, adminToken);
}

export async function adminCancelRestart(adminToken: string): Promise<void> {
    await adminRequest('restart-cancel', {}, adminToken);
}

export async function adminWorldList(adminToken: string, query: string): Promise<AdminWorldObject[]> {
    const result = await adminRequest<{ objects: AdminWorldObject[] }>('world-list', { query }, adminToken);
    return result.objects || [];
}

export async function adminWorldCommand(adminToken: string, command: Record<string, unknown>): Promise<void> {
    await adminRequest('world-command', command, adminToken);
}

export async function adminAcceleratePlayer(adminToken: string, targetId: string, mode: 'construction' | 'production' | 'all'): Promise<number> {
    const result = await adminRequest<{ result: { updated: number } }>('player-accelerate', { targetId, mode }, adminToken);
    return result.result.updated;
}

export async function adminSendSystemMessage(adminToken: string, text: string): Promise<void> {
    await adminRequest('system-message', { text }, adminToken);
}
