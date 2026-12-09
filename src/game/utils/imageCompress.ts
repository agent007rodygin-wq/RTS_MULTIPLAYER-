export const compressImageFile = (
    file: File,
    options?: { maxWidth?: number; maxHeight?: number; maxLength?: number }
): Promise<string> => {
    const maxWidth = options?.maxWidth ?? 256;
    const maxHeight = options?.maxHeight ?? 256;
    const maxLength = options?.maxLength ?? 350000;

    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > maxWidth) {
                        height *= maxWidth / width;
                        width = maxWidth;
                    }
                } else if (height > maxHeight) {
                    width *= maxHeight / height;
                    height = maxHeight;
                }

                canvas.width = Math.max(1, Math.round(width));
                canvas.height = Math.max(1, Math.round(height));
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error('Canvas context unavailable'));
                    return;
                }

                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                const attempts = [
                    { width: canvas.width, height: canvas.height, quality: 0.82 },
                    { width: canvas.width, height: canvas.height, quality: 0.72 },
                    { width: Math.max(128, Math.round(canvas.width * 0.85)), height: Math.max(128, Math.round(canvas.height * 0.85)), quality: 0.68 },
                    { width: Math.max(128, Math.round(canvas.width * 0.75)), height: Math.max(128, Math.round(canvas.height * 0.75)), quality: 0.6 },
                ];

                let bestDataUrl = '';
                for (const attempt of attempts) {
                    const tempCanvas = document.createElement('canvas');
                    tempCanvas.width = attempt.width;
                    tempCanvas.height = attempt.height;
                    const tempCtx = tempCanvas.getContext('2d');
                    if (!tempCtx) continue;
                    tempCtx.drawImage(img, 0, 0, attempt.width, attempt.height);
                    const dataUrl = tempCanvas.toDataURL('image/jpeg', attempt.quality);
                    if (!bestDataUrl || dataUrl.length < bestDataUrl.length) {
                        bestDataUrl = dataUrl;
                    }
                    if (dataUrl.length <= maxLength) {
                        resolve(dataUrl);
                        return;
                    }
                }

                if (bestDataUrl) {
                    resolve(bestDataUrl);
                } else {
                    reject(new Error('Failed to compress image within bounds'));
                }
            };
            img.onerror = () => reject(new Error('Failed to load image for compression'));
            img.src = e.target?.result as string;
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
    });
};

const AVATAR_OPTIONS = { maxWidth: 220, maxHeight: 220, maxLength: 420000 };
export const MAX_ANIMATED_AVATAR_BYTES = 300 * 1024;

export const prepareAvatarImage = async (file: File): Promise<string> => {
    const header = new Uint8Array(await file.slice(0, 21).arrayBuffer());
    const signature = String.fromCharCode(...header);
    const isGif = signature.startsWith('GIF87a') || signature.startsWith('GIF89a');
    const isAnimatedWebP = signature.startsWith('RIFF') &&
        signature.slice(8, 16) === 'WEBPVP8X' && (header[20] & 0x02) !== 0;
    if (!isGif && !isAnimatedWebP) return compressImageFile(file, AVATAR_OPTIONS);

    if (file.size > MAX_ANIMATED_AVATAR_BYTES) throw new Error('Анимированный аватар должен весить не больше 300 КБ.');

    const image = file.slice(0, file.size, isGif ? 'image/gif' : 'image/webp');
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = reader.result as string;
            const preview = new Image();
            preview.onload = () => resolve(dataUrl);
            preview.onerror = () => reject(new Error('Не удалось обработать аватар.'));
            preview.src = dataUrl;
        };
        reader.onerror = () => reject(new Error('Не удалось обработать аватар.'));
        reader.readAsDataURL(image);
    });
};

// Profile images can be much larger than the snapshots carried in realtime records.
export const compactAvatarSnapshot = (avatar?: string | null): string =>
    avatar && avatar.length <= 64 * 1024 ? avatar : '';
