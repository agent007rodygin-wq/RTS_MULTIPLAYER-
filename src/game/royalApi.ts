import { pb } from '../pocketbase';

const ROYAL_API_PATH = '/api/basingse/royal';

type RoyalResponse = { success: boolean; error?: string; message?: string };

async function royalRequest(action: string, body: Record<string, unknown>): Promise<RoyalResponse> {
    const response = await fetch(`${pb.baseUrl}${ROYAL_API_PATH}/${action}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(pb.authStore.token ? { Authorization: pb.authStore.token } : {}),
        },
        body: JSON.stringify(body),
    });
    let payload: RoyalResponse;
    try { payload = await response.json(); } catch { payload = { success: false, error: 'BAD_RESPONSE' }; }
    if (!response.ok || !payload.success) {
        throw new Error(payload.error || `HTTP_${response.status}`);
    }
    return payload;
}

export async function royalPardonBan(): Promise<void> {
    await royalRequest('pardon', {});
}

export async function royalProtectBuilding(buildingId: string): Promise<number> {
    const payload = await royalRequest('protect', { buildingId });
    return Number((payload as any).protectionEndTime || 0);
}
