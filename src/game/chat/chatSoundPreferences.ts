export const chatSoundLabels = {
    general: 'Общий чат',
    loot: 'Находки',
    private: 'Личные сообщения',
};

export type ChatSoundChannel = keyof typeof chatSoundLabels;
export type ChatSoundPreferences = Record<ChatSoundChannel, boolean>;

export function readChatSoundPreferences(owner: string): ChatSoundPreferences {
    try {
        const value = JSON.parse(localStorage.getItem(`chat-notification-sounds:${owner}`) || '{}');
        return { general: value?.general !== false, loot: value?.loot !== false, private: value?.private !== false };
    } catch {
        return { general: true, loot: true, private: true };
    }
}
