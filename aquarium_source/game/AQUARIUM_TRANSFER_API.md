# AquariumTransferSystem — Интерфейс передачи рыб из основной игры

Модуль [aquarium_transfer_system.js](aquarium_transfer_system.js) предоставляет единый API для будущей интеграции океанариума с инвентарём основной игры (ручная рыбалка).

## Контракт передачи (Transactional Flow)

1. Игрок в инвентаре основной игры выбирает пойманную при **ручной рыбалке** рыбку и нажимает «Отправить в океанариум».
2. Основная игра проверяет, построено ли здание океанариума, затем вызывает `AquariumTransferSystem.receiveFishFromMainGame(state, payload, opts)`.
3. **Только при возврате `result.ok === true`** основная игра удаляет рыбку из своего инвентаря и сохраняет оба состояния.
4. При `result.ok === false` (переполнен океанариум, неподдерживаемый вид, дубликат) рыбка **остаётся в инвентаре** основной игры.

## Формат `payload`

```js
{
  fishId: "inv_fish_12345",        // обязательный уникальный ID пойманной рыбы
  operationId: "op_1733400000_1",  // обязательный уникальный ID операции передачи
  speciesKey: "goldfish",          // ключ вида (сейчас поддерживается только "goldfish")
  name: "Малёк золотой рыбки",     // опционально; по умолчанию "Малёк золотой рыбки"
  rarity: "common",                // редкость ("common" | "uncommon" | "rare" | "epic" | "legendary")
  tintProfile: "golden"            // цветовой профиль малька; по умолчанию "golden"
}
```

## Начальные параметры создаваемого питомца

- `lifeStage`: `"juvenile"` (всегда поступает мальком)
- `visualKey`: `"baby_fish"`
- `growth`: `0` (0%)
- `sat`: `70` (70%)
- `mood`: `70` (70%)
- `arrivedAt`: `Date.now()` (фиксируется время поступления для расчёта возраста и бонуса к продаже)

## Методы API

- `AquariumTransferSystem.canReceiveFish(state, payload)` → `{ ok, code, reason }`
- `AquariumTransferSystem.receiveFishFromMainGame(state, payload, opts)` → `{ ok, code, reason, pet }`
- `AquariumTransferSystem.isDuplicate(state, fishId, operationId)` → `boolean`
- `AquariumTransferSystem.getAvailableCapacity(state)` → `number`

## Коды ответов (`code`)

| Код | Значение |
| :--- | :--- |
| `OK` | Рыбка успешно добавлена в океанариум |
| `AQUARIUM_FULL` | Нет свободных мест (`getAvailableCapacity(state) <= 0`) |
| `DUPLICATE_TRANSFER` | `fishId` или `operationId` уже были обработаны ранее |
| `UNSUPPORTED_SPECIES` | Вид `speciesKey` пока не поддерживается в океанариуме |
| `MISSING_IDS` | Отсутствует `fishId` или `operationId` |
| `INVALID_PAYLOAD` / `INVALID_STATE` | Некорректные аргументы вызова |
