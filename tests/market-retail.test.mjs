import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { matchesGeneralMarketBuyFilters, quoteMarketPurchase } from '../src/game/market/marketLogic.js';

const hook = readFileSync(new URL('../pb_hooks/market_server_utils.js', import.meta.url), 'utf8');

function marketFixture() {
    class Record {
        constructor(collection, id = '', fields = {}) {
            Object.assign(this, { collection, id, fields });
        }
        get(key) { return this.fields[key]; }
        set(key, value) { this.fields[key] = value; }
    }
    const buyer = new Record('users', 'buyer', { name: 'Покупатель', gold: 100, inventory: '{}' });
    const seller = new Record('users', 'seller', { name: 'Золотая', gold: 0, inventory: '{}' });
    const listing = new Record('market', 'flour', { sellerId: seller.id, itemId: '10052', quantity: 100, price: 100 });
    const records = new Map([buyer, seller, listing].map(record => [record.id, record]));
    const tx = {
        findRecordById(collection, id) {
            const record = records.get(id);
            if (record?.collection !== collection) throw new Error('Record not found');
            return record;
        },
        findCollectionByNameOrId: name => name,
        save() {},
        delete(record) { records.delete(record.id); },
    };
    const module = { exports: {} };
    const audited = [];
    runInNewContext(hook, {
        module, Record, __hooks: 'hooks',
        require(path) {
            assert.equal(path, 'hooks/economy_audit.js');
            return { saveAccount(tx, record, source, actor) {
                audited.push([record.id, source, actor]);
                tx.save(record);
            } };
        },
        $security: { randomString: () => 'sale-id' },
    });
    const app = { runInTransaction: callback => callback(tx) };
    return { ...module.exports, app, buyer, seller, listing, records, audited };
}

test('костяная мука видна во всех ресурсах и в разделе «Разное»', () => {
    assert.equal(matchesGeneralMarketBuyFilters(10052, 'resources', 'all'), true);
    assert.equal(matchesGeneralMarketBuyFilters(10052, 'resources', 'misc'), true);
    assert.equal(matchesGeneralMarketBuyFilters(10027, 'resources', 'all'), false);
});

test('покупка одной муки сохраняет остаток, а повтор со старой ценой отклоняется', () => {
    const { processMarketBuy, app, buyer, seller, listing, audited } = marketFixture();
    const quote = { quantity: 1, expectedAmount: 100, expectedPrice: 100 };
    assert.equal(quoteMarketPurchase(100, 100, 1), 1);
    assert.equal(quoteMarketPurchase(100, 100, 7), 7);
    const result = processMarketBuy(app, buyer, listing.id, quote);
    assert.equal(result.status, 200);
    assert.deepEqual(audited, [['buyer', 'market.buy', 'buyer'], ['seller', 'market.sale', 'buyer']]);
    assert.equal(result.body.remainingAmount, 99);
    assert.equal(listing.get('quantity'), 99);
    assert.equal(listing.get('price'), 99);
    assert.equal(buyer.get('gold'), 99);
    assert.equal(seller.get('gold'), 1);
    assert.equal(JSON.parse(buyer.get('inventory'))[10052], 1);
    const [sale] = JSON.parse(seller.get('data')).recentMarketSales;
    assert.equal(sale.amount, 1);
    assert.equal(sale.buyerName, 'Покупатель');
    assert.equal(sale.resourceId, 10052);
    assert.equal(processMarketBuy(app, buyer, listing.id, quote).status, 409);
    assert.equal(buyer.get('gold'), 99);
});

test('после частичной продажи при отмене возвращается только остаток владельцу', () => {
    const { processMarketBuy, processMarketCancel, app, buyer, seller, listing, records } = marketFixture();
    assert.equal(processMarketBuy(app, buyer, listing.id, { quantity: 1, expectedAmount: 100, expectedPrice: 100 }).status, 200);
    assert.equal(processMarketCancel(app, buyer, listing.id).status, 403);
    assert.equal(processMarketCancel(app, seller, listing.id).status, 200);
    assert.equal(JSON.parse(seller.get('inventory'))[10052], 99);
    assert.equal(records.has(listing.id), false);
    assert.equal(processMarketCancel(app, seller, listing.id).status, 404);
});

test('старая покупка целого лота сохраняет прежнюю цену', () => {
    const { processMarketBuy, app, buyer, seller, listing, records } = marketFixture();
    assert.equal(processMarketBuy(app, buyer, listing.id).status, 200);
    assert.equal(buyer.get('gold'), 0);
    assert.equal(seller.get('gold'), 100);
    assert.equal(records.has(listing.id), false);
});
