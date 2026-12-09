/// <reference path="../pb_data/types.d.ts" />

function marketToInt(value, fallback) {
  var numeric = parseInt(value, 10);
  return isNaN(numeric) ? fallback : numeric;
}

function marketToPositiveNumber(value, fallback) {
  var n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function marketNormalizeString(value, fallback) {
  if (value === null || value === undefined) return fallback || "";
  var text = String(value);
  return text ? text : (fallback || "");
}

function marketIsByteArrayLike(value) {
  if (!value) return false;
  if (typeof Uint8Array !== "undefined" && value instanceof Uint8Array) return true;
  if (!Array.isArray(value)) return false;
  for (var i = 0; i < value.length; i++) {
    var item = value[i];
    if (typeof item !== "number" || !isFinite(item) || item < 0 || item > 255) {
      return false;
    }
  }
  return true;
}

function marketDecodeUtf8Bytes(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  try {
    var bytes = value;
    if (Array.isArray(value)) {
      if (typeof Uint8Array !== "undefined") {
        bytes = Uint8Array.from(value);
      }
    }
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8").decode(bytes);
    }
  } catch (error) {}

  var raw = Array.isArray(value) ? value : Array.prototype.slice.call(value || []);
  var out = "";
  var i = 0;
  var len = raw.length;
  while (i < len) {
    var c = raw[i++] & 0xff;
    if ((c & 0x80) === 0) {
      out += String.fromCharCode(c);
    } else if ((c & 0xe0) === 0xc0) {
      if (i < len) {
        var c2 = raw[i++] & 0xff;
        out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
      }
    } else if ((c & 0xf0) === 0xe0) {
      if (i + 1 < len) {
        var c2 = raw[i++] & 0xff;
        var c3 = raw[i++] & 0xff;
        out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
      }
    } else if ((c & 0xf8) === 0xf0) {
      if (i + 2 < len) {
        var c2 = raw[i++] & 0xff;
        var c3 = raw[i++] & 0xff;
        var c4 = raw[i++] & 0xff;
        var cp = (((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)) - 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      }
    } else {
      out += String.fromCharCode(c);
    }
  }
  return out;
}

function marketParseJson(raw) {
  if (!raw) return {};
  if (Array.isArray(raw) || marketIsByteArrayLike(raw)) {
    try {
      var decoded = marketDecodeUtf8Bytes(raw);
      var parsed = JSON.parse(decoded);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      return {};
    } catch (_) {
      return {};
    }
  }
  if (typeof raw === "string") {
    try {
      var parsedStr = JSON.parse(raw);
      if (parsedStr && typeof parsedStr === "object" && !Array.isArray(parsedStr)) return parsedStr;
      return {};
    } catch (_) {
      return {};
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  return {};
}

function marketParseDataField(record) {
  return marketParseJson(record ? record.get("data") : null);
}

function marketSetDataField(record, obj) {
  record.set("data", JSON.stringify(obj));
}

function marketParseInventoryField(record) {
  var inv = marketParseJson(record ? record.get("inventory") : null);
  if (Object.keys(inv).length === 0) {
    var dataObj = marketParseDataField(record);
    if (dataObj.inventory && typeof dataObj.inventory === "object") {
      return dataObj.inventory;
    }
  }
  return inv;
}

function resolveListingRecord(txApp, listingId) {
  var idStr = String(listingId || "").trim();
  if (!idStr) return null;

  try {
    return txApp.findRecordById("market", idStr);
  } catch (_) {}

  try {
    var safe = idStr.replace(/[^a-zA-Z0-9]/g, "z").toLowerCase();
    var pbId = safe.length > 15 ? safe.substring(0, 15) : safe.padEnd(15, "0").substring(0, 15);
    return txApp.findRecordById("market", pbId);
  } catch (_) {}

  try {
    var list = txApp.findRecordsByFilter(
      "market",
      "id = {:rawId} || gameId = {:rawId}",
      "-created",
      1,
      0,
      { rawId: idStr }
    );
    if (list && list.length > 0) return list[0];
  } catch (_) {}

  return null;
}

function resolveUserRecord(txApp, userId) {
  var uid = String(userId || "").trim();
  if (!uid) return null;
  try {
    return txApp.findRecordById("users", uid);
  } catch (_) {}
  try {
    var list = txApp.findRecordsByFilter(
      "users",
      "id = {:u} || gameId = {:u}",
      "-created",
      1,
      0,
      { u: uid }
    );
    if (list && list.length > 0) return list[0];
  } catch (_) {}
  return null;
}

function processMarketBuy($app, authRecord, listingId, quote) {
  if (!authRecord) {
    return {
      status: 401,
      body: { success: false, error: "AUTH_REQUIRED", message: "Необходима авторизация" },
    };
  }

  var buyerId = authRecord.id;
  var result = null;

  try {
    $app.runInTransaction(function (txApp) {
      var buyerRecord = txApp.findRecordById("users", buyerId);
      if (!buyerRecord) throw new Error("BUYER_NOT_FOUND");

      var listingRecord = resolveListingRecord(txApp, listingId);
      if (!listingRecord) throw new Error("LISTING_NOT_FOUND");

      var listingData = marketParseDataField(listingRecord);
      var price = marketToPositiveNumber(listingRecord.get("price") || listingData.price, 0);
      var amount = marketToPositiveNumber(listingRecord.get("quantity") || listingRecord.get("amount") || listingData.quantity || listingData.amount, 0);
      var resourceId = marketToInt(listingRecord.get("itemId") || listingRecord.get("resourceId") || listingData.itemId || listingData.resourceId, 0);
      var currency = String(listingRecord.get("currency") || listingData.currency || "coins").toLowerCase();
      if (currency !== "rubies") currency = "coins";

      var sellerId = String(listingRecord.get("sellerId") || listingData.sellerId || "").trim();
      var sellerName = marketNormalizeString(listingRecord.get("sellerName") || listingData.sellerName, "Игрок");
      var buyerName = marketNormalizeString(buyerRecord.get("name"), "Игрок");

      if (sellerId && sellerId === buyerId) {
        throw new Error("CANNOT_BUY_OWN_LISTING");
      }
      if (price <= 0 || amount <= 0 || resourceId <= 0) {
        throw new Error("INVALID_LISTING_DATA");
      }

      var remainingAmount = 0;
      var remainingPrice = 0;
      if (quote && quote.quantity !== undefined) {
        var quantity = quote.quantity;
        if (quote.expectedAmount !== amount || quote.expectedPrice !== price) throw new Error("LISTING_CHANGED");
        if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0 || quantity > amount) {
          throw new Error("INVALID_QUANTITY");
        }
        if (quantity < amount) {
          if (![quantity, amount, price, price * quantity].every(Number.isSafeInteger)) throw new Error("INVALID_QUANTITY");
          var cost = Math.ceil(price * quantity / amount);
          if (cost >= price) throw new Error("INVALID_QUANTITY");
          remainingAmount = amount - quantity;
          remainingPrice = price - cost;
          price = cost;
          amount = quantity;
        }
      }

      var buyerData = marketParseDataField(buyerRecord);
      var buyerInventory = marketParseInventoryField(buyerRecord);

      var buyerGold = Number(buyerRecord.get("gold") !== undefined ? buyerRecord.get("gold") : (buyerData.gold || 0));
      var buyerRubies = Number(buyerRecord.get("rubies") !== undefined ? buyerRecord.get("rubies") : (buyerData.rubies || 0));

      if (currency === "coins") {
        if (buyerGold < price) {
          throw new Error("INSUFFICIENT_GOLD|" + price + "|" + buyerGold);
        }
        var nextGold = Math.max(0, buyerGold - price);
        buyerRecord.set("gold", nextGold);
        buyerData.gold = nextGold;
      } else {
        if (buyerRubies < price) {
          throw new Error("INSUFFICIENT_RUBIES|" + price + "|" + buyerRubies);
        }
        var nextRubies = Math.max(0, buyerRubies - price);
        buyerRecord.set("rubies", nextRubies);
        buyerData.rubies = nextRubies;
      }

      // Grant items or rubies to buyer
      if (resourceId === 10014) {
        var curRubies = Number(buyerRecord.get("rubies") || buyerData.rubies || 0);
        buyerRecord.set("rubies", curRubies + amount);
        buyerData.rubies = curRubies + amount;
      } else {
        var curAmount = Math.max(0, marketToInt(buyerInventory[resourceId], 0));
        buyerInventory[resourceId] = curAmount + amount;
        buyerRecord.set("inventory", JSON.stringify(buyerInventory));
        buyerData.inventory = buyerInventory;
      }

      marketSetDataField(buyerRecord, buyerData);
      require(__hooks + "/economy_audit.js").saveAccount(txApp, buyerRecord, "market.buy", buyerId);

      // Credit seller if exists and valid
      if (sellerId && sellerId !== "0" && sellerId !== buyerId) {
        var sellerRecord = resolveUserRecord(txApp, sellerId);
        if (sellerRecord) {
          var sellerData = marketParseDataField(sellerRecord);
          if (currency === "coins") {
            var curSellerGold = Number(sellerRecord.get("gold") !== undefined ? sellerRecord.get("gold") : (sellerData.gold || 0));
            var nextSellerGold = curSellerGold + price;
            sellerRecord.set("gold", nextSellerGold);
            sellerData.gold = nextSellerGold;
          } else {
            var curSellerRubies = Number(sellerRecord.get("rubies") !== undefined ? sellerRecord.get("rubies") : (sellerData.rubies || 0));
            var nextSellerRubies = curSellerRubies + price;
            sellerRecord.set("rubies", nextSellerRubies);
            sellerData.rubies = nextSellerRubies;
          }
          var sales = Array.isArray(sellerData.recentMarketSales) ? sellerData.recentMarketSales.slice(-19) : [];
          sales.push({
            id: $security.randomString(20),
            at: Date.now(),
            resourceId: resourceId,
            amount: amount,
            buyerName: buyerName
          });
          sellerData.recentMarketSales = sales;
          marketSetDataField(sellerRecord, sellerData);
          require(__hooks + "/economy_audit.js").saveAccount(txApp, sellerRecord, "market.sale", buyerId);

          // Write history for seller
          try {
            var historyCol = txApp.findCollectionByNameOrId("history");
            var sellerHist = new Record(historyCol);
            sellerHist.set("userId", sellerRecord.id);
            sellerHist.set("message", "Игрок «" + buyerName + "» купил ваш товар (" + amount + " шт.) за " + price + " " + (currency === "coins" ? "монет" : "рубинов") + "!");
            sellerHist.set("type", "economy");
            sellerHist.set("timestamp", Date.now());
            txApp.save(sellerHist);
          } catch (_) {}
        }
      }

      if (remainingAmount) {
        listingRecord.set("quantity", remainingAmount);
        listingRecord.set("price", remainingPrice);
        listingData.quantity = listingData.amount = remainingAmount;
        listingData.price = remainingPrice;
        marketSetDataField(listingRecord, listingData);
        txApp.save(listingRecord);
      } else {
        txApp.delete(listingRecord);
      }

      // Write history for buyer
      try {
        var historyCol2 = txApp.findCollectionByNameOrId("history");
        var buyerHist = new Record(historyCol2);
        buyerHist.set("userId", buyerRecord.id);
        buyerHist.set("message", "Куплено: " + amount + " шт. за " + price + " " + (currency === "coins" ? "монет" : "рубинов") + " у игрока «" + sellerName + "»");
        buyerHist.set("type", "economy");
        buyerHist.set("timestamp", Date.now());
        txApp.save(buyerHist);
      } catch (_) {}

      result = {
        status: 200,
        body: {
          success: true,
          listingId: listingRecord.id,
          remainingAmount: remainingAmount,
          remainingPrice: remainingPrice,
          buyerGold: Number(buyerRecord.get("gold")),
          buyerRubies: Number(buyerRecord.get("rubies")),
          buyerInventory: buyerInventory,
          resourceId: resourceId,
          amount: amount,
          price: price,
          currency: currency,
          sellerName: sellerName,
        },
      };
    });

    if (!result) {
      return {
        status: 500,
        body: { success: false, error: "TRANSACTION_FAILED", message: "Не удалось провести транзакцию покупки" },
      };
    }
    return result;
  } catch (err) {
    var detail = String(err);
    if (detail.indexOf("LISTING_CHANGED") !== -1 || detail.indexOf("INVALID_QUANTITY") !== -1) {
      return { status: 409, body: { success: false, message: "Количество или цена изменились. Проверьте лот и повторите покупку." } };
    }
    if (detail.indexOf("LISTING_NOT_FOUND") !== -1) {
      return {
        status: 404,
        body: { success: false, error: "LISTING_NOT_FOUND", message: "Товар уже куплен другим игроком или снят с продажи" },
      };
    }
    if (detail.indexOf("CANNOT_BUY_OWN_LISTING") !== -1) {
      return {
        status: 400,
        body: { success: false, error: "CANNOT_BUY_OWN_LISTING", message: "Вы не можете купить свой собственный товар" },
      };
    }
    if (detail.indexOf("INSUFFICIENT_GOLD") !== -1) {
      return {
        status: 400,
        body: { success: false, error: "INSUFFICIENT_GOLD", message: "Недостаточно монет для покупки товара" },
      };
    }
    if (detail.indexOf("INSUFFICIENT_RUBIES") !== -1) {
      return {
        status: 400,
        body: { success: false, error: "INSUFFICIENT_RUBIES", message: "Недостаточно рубинов для покупки товара" },
      };
    }
    return {
      status: 500,
      body: { success: false, error: "INTERNAL_ERROR", message: "Ошибка при покупке: " + detail.substring(0, 100) },
    };
  }
}

function processMarketCancel(app, auth, listingId) {
  if (!auth) return { status: 401, body: { success: false, message: "Необходима авторизация" } };
  try {
    app.runInTransaction(function (tx) {
      var listing = resolveListingRecord(tx, listingId);
      if (!listing) throw new Error("LISTING_NOT_FOUND");
      var data = marketParseDataField(listing);
      if (String(listing.get("sellerId") || data.sellerId || "") !== auth.id) throw new Error("FORBIDDEN");
      var amount = marketToPositiveNumber(listing.get("quantity") || listing.get("amount") || data.quantity || data.amount, 0);
      var resourceId = marketToInt(listing.get("itemId") || listing.get("resourceId") || data.itemId || data.resourceId, 0);
      if (amount <= 0 || resourceId <= 0) throw new Error("INVALID_LISTING_DATA");

      var seller = tx.findRecordById("users", auth.id);
      var sellerData = marketParseDataField(seller);
      if (resourceId === 10014) {
        sellerData.rubies = Number(seller.get("rubies") || 0) + amount;
        seller.set("rubies", sellerData.rubies);
      } else {
        var inventory = marketParseInventoryField(seller);
        inventory[resourceId] = Number(inventory[resourceId] || 0) + amount;
        sellerData.inventory = inventory;
        seller.set("inventory", JSON.stringify(inventory));
      }
      marketSetDataField(seller, sellerData);
      require(__hooks + "/economy_audit.js").saveAccount(tx, seller, "market.cancel", auth.id);
      tx.delete(listing);
    });
    return { status: 200, body: { success: true } };
  } catch (error) {
    var detail = String(error);
    var status = detail.indexOf("FORBIDDEN") !== -1 ? 403 : detail.indexOf("LISTING_NOT_FOUND") !== -1 ? 404 : 500;
    return { status: status, body: { success: false, message: "Не удалось снять лот с продажи." } };
  }
}

module.exports = {
  processMarketCancel: processMarketCancel,
  processMarketBuy: processMarketBuy,
};
