import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { aquariumAssets } from './src/game/aquarium/aquariumAssets';

const TEMP_CHAT_IMAGES_DIR = path.resolve(__dirname, 'public/temp_chat_images');
const MAX_GLOBAL_ACTIVE_IMAGES = 30; // Максимум 30 активных картинок на весь сервер
const MAX_USER_ACTIVE_IMAGES = 3;   // Максимум 3 активных картинок от одного игрока (защита от ботов)
const USER_COOLDOWN_MS = 10 * 1000; // Кулдаун 10 сек между отправками картинок
const IMAGE_LIFETIME_MS = 10 * 60 * 1000; // Срок хранения 10 минут

const lastUserUpload: Record<string, number> = {};

function ensureTempImageDir() {
  if (!fs.existsSync(TEMP_CHAT_IMAGES_DIR)) {
    fs.mkdirSync(TEMP_CHAT_IMAGES_DIR, { recursive: true });
  }
}

function cleanupExpiredImages() {
  try {
    ensureTempImageDir();
    const files = fs.readdirSync(TEMP_CHAT_IMAGES_DIR);
    const now = Date.now();
    for (const file of files) {
      if (file.startsWith('.')) continue;
      const filePath = path.join(TEMP_CHAT_IMAGES_DIR, file);
      try {
        const stat = fs.statSync(filePath);
        if (now - stat.mtimeMs > IMAGE_LIFETIME_MS) {
          fs.unlinkSync(filePath);
          console.log('[EphemeralImages] Auto-deleted expired image:', file);
        }
      } catch (_e) {}
    }
  } catch (e) {
    console.error('[EphemeralImages] Cleanup error:', e);
  }
}

// Запуск очистки устаревших картинок каждые 30 секунд
cleanupExpiredImages();
const cleanupInterval = setInterval(cleanupExpiredImages, 30 * 1000);
if (typeof cleanupInterval?.unref === 'function') {
  cleanupInterval.unref();
}

function tempChatImagesMiddleware(req: any, res: any, next: () => void) {
  const url = req.url || '';

  // Эндпоинт загрузки временного изображения
  if (req.method === 'POST' && url === '/api/chat-image-upload') {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk;
      if (body.length > 4 * 1024 * 1024) {
        res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, error: 'Файл слишком большой (максимум 2 МБ)' }));
        req.destroy();
      }
    });

    req.on('end', () => {
      try {
        cleanupExpiredImages();

        let data: any;
        try {
          data = JSON.parse(body);
        } catch (_e) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, error: 'Неверный JSON запрос' }));
          return;
        }

        const { imageBase64, senderId } = data || {};
        if (!senderId || typeof senderId !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, error: 'Требуется идентификатор отправителя' }));
          return;
        }

        const now = Date.now();

        // 1. Проверка кулдауна (защита от спам-ботов)
        if (lastUserUpload[senderId] && now - lastUserUpload[senderId] < USER_COOLDOWN_MS) {
          const waitSec = Math.ceil((USER_COOLDOWN_MS - (now - lastUserUpload[senderId])) / 1000);
          res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, error: `Слишком частая отправка картинок. Подождите ${waitSec} сек.` }));
          return;
        }

        ensureTempImageDir();
        const activeFiles = fs.readdirSync(TEMP_CHAT_IMAGES_DIR).filter(f => !f.startsWith('.'));

        // 2. Лимит на сервере: максимум 30 картинок одновременно
        if (activeFiles.length >= MAX_GLOBAL_ACTIVE_IMAGES) {
          res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({
            success: false,
            error: `Лимит картинок на сервере исчерпан (максимум ${MAX_GLOBAL_ACTIVE_IMAGES} одновременно). Дождитесь удаления старых (хранятся 10 минут).`
          }));
          return;
        }

        // 3. Лимит на одного пользователя: максимум 3 активных картинки
        const safeSenderId = senderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
        const userActiveCount = activeFiles.filter(f => f.startsWith(`img_${safeSenderId}_`)).length;
        if (userActiveCount >= MAX_USER_ACTIVE_IMAGES) {
          res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({
            success: false,
            error: `Вы не можете загрузить больше ${MAX_USER_ACTIVE_IMAGES} картинок одновременно. Дождитесь, пока удалятся ваши предыдущие (хранятся 10 минут)!`
          }));
          return;
        }

        // 4. Проверка и сохранение изображения
        if (!imageBase64 || typeof imageBase64 !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, error: 'Данные изображения отсутствуют' }));
          return;
        }

        const match = imageBase64.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/i);
        if (!match) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, error: 'Разрешены только форматы JPG, PNG, WEBP, GIF' }));
          return;
        }

        const rawExt = match[1].toLowerCase();
        const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
        const buffer = Buffer.from(match[2], 'base64');

        if (buffer.length > 2 * 1024 * 1024) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, error: 'Размер файла превышает 2 МБ' }));
          return;
        }

        const randomSuffix = crypto.randomBytes(4).toString('hex');
        const filename = `img_${safeSenderId}_${now}_${randomSuffix}.${ext}`;
        const filePath = path.join(TEMP_CHAT_IMAGES_DIR, filename);

        fs.writeFileSync(filePath, buffer);
        lastUserUpload[senderId] = now;

        const expiresAt = now + IMAGE_LIFETIME_MS;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          success: true,
          imageUrl: `/temp_chat_images/${filename}`,
          expiresAt
        }));
      } catch (err) {
        console.error('[EphemeralImages] Upload error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, error: 'Ошибка сервера при сохранении изображения' }));
      }
    });
    return;
  }

  // Защита и отдача файла картинки
  if (url.startsWith('/temp_chat_images/')) {
    const filename = path.basename(url.split('?')[0]);
    if (!filename || filename.startsWith('.')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const filePath = path.join(TEMP_CHAT_IMAGES_DIR, filename);

    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Изображение удалено (срок хранения 10 минут истек).');
      return;
    }

    try {
      const stat = fs.statSync(filePath);
      if (Date.now() - stat.mtimeMs > IMAGE_LIFETIME_MS) {
        fs.unlinkSync(filePath);
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Изображение удалено (срок хранения 10 минут истек).');
        return;
      }

      const MIME_MAP: Record<string, string> = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
        '.gif': 'image/gif'
      };
      const ext = path.extname(filename).toLowerCase();
      const contentType = MIME_MAP[ext] || 'application/octet-stream';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Cache-Control': 'private, max-age=600'
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    } catch (_e) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Ошибка чтения изображения.');
      return;
    }
  }

  next();
}

export default defineConfig(() => {
    const proxyConfig = {
      '/api': {
        target: 'http://127.0.0.1:8090',
        changeOrigin: true,
        timeout: 0,
        proxyTimeout: 0,
        configure: (proxy: any) => {
          proxy.on('proxyRes', (proxyRes: any, req: any, res: any) => {
            if (req.url && req.url.includes('/realtime')) {
              res.setHeader('X-Accel-Buffering', 'no');
              res.setHeader('Cache-Control', 'no-cache, no-transform');
            }
          });
        }
      }
    };

    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        allowedHosts: true,
        proxy: proxyConfig
      },
      preview: {
        port: 3000,
        host: '0.0.0.0',
        allowedHosts: true,
        proxy: proxyConfig
      },
      plugins: [
        react(),
        aquariumAssets(__dirname),
        {
          name: 'temp-chat-images-and-assets',
          configureServer(server) {
            server.middlewares.use(tempChatImagesMiddleware);
            server.middlewares.use((req, res, next) => {
              const url = req.url || '';
              if (url.startsWith('/temp_chat_images/')) {
                next();
                return;
              }
              if (
                url.startsWith('/buildings/') ||
                url.startsWith('/animation/') ||
                url.startsWith('/music/') ||
                url.startsWith('/last_appx/') ||
                url.startsWith('/Grid/') ||
                url.startsWith('/Gui/') ||
                url.startsWith('/Chat/') ||
                url.startsWith('/assets/') ||
                /\.(webp|png|jpg|jpeg|gif|svg|mp3|mp4|wav|ogg|woff2?)$/i.test(url)
              ) {
                res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
              }
              next();
            });
          },
          configurePreviewServer(server) {
            server.middlewares.use(tempChatImagesMiddleware);
            server.middlewares.use((req, res, next) => {
              const url = req.url || '';
              if (url.startsWith('/temp_chat_images/')) {
                next();
                return;
              }
              if (!url.startsWith('/assets/') && !url.endsWith('.webp')) {
                console.log('[REQ]', req.method, url);
              }
              if (
                url.startsWith('/buildings/') ||
                url.startsWith('/animation/') ||
                url.startsWith('/music/') ||
                url.startsWith('/last_appx/') ||
                url.startsWith('/Grid/') ||
                url.startsWith('/Gui/') ||
                url.startsWith('/Chat/') ||
                url.startsWith('/assets/') ||
                /\.(webp|png|jpg|jpeg|gif|svg|mp3|mp4|wav|ogg|woff2?)$/i.test(url)
              ) {
                res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
              }
              next();
            });
          }
        }
      ],
      // 2026-11 security pass:
      // - the previous `define` block inlined GEMINI_API_KEY into the client
      //   bundle as a compile-time constant; client code never reads
      //   process.env (verified), so it was removed — API keys must never
      //   reach the browser.
      // - `build.sourcemap: false` keeps original TS/TSX sources out of the
      //   production bundle (source maps used to ship full sourcesContent).
      // - esbuild drops debugger statements and pure console.log/info/debug
      //   calls (error/warn kept for production diagnostics). Build-time only,
      //   no runtime FPS impact.
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },
      esbuild: {
        drop: ['debugger'],
        pure: ['console.log', 'console.info', 'console.debug']
      },
      build: {
        outDir: 'dist',
        sourcemap: false,
        chunkSizeWarningLimit: 2000
      }
    };
});
