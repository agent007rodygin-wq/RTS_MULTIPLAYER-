/**
 * Grant gold / rubies to a player by name (PocketBase superuser script).
 *
 * Usage:
 *   PB_URL=http://185.126.114.231:8090 \
 *   PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... \
 *   PLAYER_NAME="СЕВЕРЯНИН" GRANT_GOLD=3000000 GRANT_RUBIES=1000 MODE=set \
 *   node grant_currency.mjs
 *
 * MODE:
 *   set — balance becomes exactly GRANT_GOLD / GRANT_RUBIES (default)
 *   add — amounts are ADDED to the current balance
 *
 * Dry-run by default: shows the found player and the planned change.
 * Set APPLY=1 to actually write.
 */
const PB_URL = process.env.PB_URL || 'http://185.126.114.231:8090';
const ADMIN_EMAIL = process.env.PB_ADMIN_EMAIL || '';
const ADMIN_PASS = process.env.PB_ADMIN_PASSWORD || '';
const PLAYER_NAME = process.env.PLAYER_NAME || 'СЕВЕРЯНИН';
const GRANT_GOLD = Number(process.env.GRANT_GOLD ?? 3000000);
const GRANT_RUBIES = Number(process.env.GRANT_RUBIES ?? 1000);
const MODE = (process.env.MODE || 'set').toLowerCase();
const APPLY = process.env.APPLY === '1';

if (!ADMIN_EMAIL || !ADMIN_PASS) {
  console.error('❌ Нужны PB_ADMIN_EMAIL и PB_ADMIN_PASSWORD (см. .env.example)');
  process.exit(1);
}
if (!['set', 'add'].includes(MODE)) {
  console.error('❌ MODE должен быть set или add');
  process.exit(1);
}

const api = async (path, options = {}, token) => {
  const res = await fetch(PB_URL + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: token } : {}),
      ...(options.headers || {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(json).slice(0, 300)}`);
  return json;
};

async function main() {
  // 1. Auth
  const auth = await api('/api/collections/_superusers/auth-with-password', {
    method: 'POST',
    body: JSON.stringify({ identity: ADMIN_EMAIL, password: ADMIN_PASS }),
  });
  const token = auth.token;
  console.log('✅ Авторизован как суперпользователь');

  // 2. Find player by name
  const filter = encodeURIComponent(`name ~ "${PLAYER_NAME.replace(/"/g, '')}"`);
  const found = await api(`/api/collections/users/records?filter=${filter}&perPage=10`, {}, token);
  if (!found.items?.length) {
    console.error(`❌ Игрок "${PLAYER_NAME}" не найден`);
    process.exit(1);
  }
  if (found.items.length > 1) {
    console.log(`⚠️ Найдено ${found.items.length} совпадений:`);
    found.items.forEach(u => console.log(`   - id=${u.id} name="${u.name}" gold=${u.gold} rubies=${u.rubies}`));
    console.error('❌ Уточните имя, чтобы не ошибиться');
    process.exit(1);
  }
  const user = found.items[0];
  const currentGold = Number(user.gold ?? 0);
  const currentRubies = Number(user.rubies ?? 0);

  const nextGold = MODE === 'set' ? GRANT_GOLD : currentGold + GRANT_GOLD;
  const nextRubies = MODE === 'set' ? GRANT_RUBIES : currentRubies + GRANT_RUBIES;

  console.log(`👤 Игрок: "${user.name}" (id=${user.id})`);
  console.log(`   Текущий баланс: gold=${currentGold}, rubies=${currentRubies}`);
  console.log(`   Режим: ${MODE === 'set' ? 'установить точно' : 'добавить к текущему'}`);
  console.log(`   Итог:        gold=${nextGold}, rubies=${nextRubies}`);

  if (!APPLY) {
    console.log('🟡 DRY-RUN: изменения не применены. Запустите с APPLY=1 для записи.');
    return;
  }

  // 3. Write
  await api(`/api/collections/users/records/${user.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ gold: nextGold, rubies: nextRubies }),
  }, token);
  console.log(`✅ Готово: "${user.name}" → gold=${nextGold}, rubies=${nextRubies}`);
}

main().catch(err => {
  console.error('❌ Ошибка:', err.message);
  process.exit(1);
});
