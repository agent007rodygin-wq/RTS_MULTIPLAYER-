/**
 * DecorEditor — interactive drag, resize, flip, layer & add/delete layout editor
 * for rocks, plants, crystals, and corals in Fish Game.
 */
(function (global) {
  "use strict";

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  var UI_TARGETS = [
    { id: "title_cluster", sel: ".title-cluster", label: "Плашка «Мой аквариум»" },
    { id: "pill_coins", sel: ".res-pill.coins", label: "Баланс монет" },
    { id: "pill_crystals", sel: ".res-pill.crystals", label: "Баланс кристаллов" },
    { id: "pill_fish", sel: ".res-pill.fish", label: "Счётчик рыб" },
    { id: "pill_coll", sel: ".res-pill.coll", label: "Прогресс коллекции" },
    { id: "pill_satiety", sel: ".res-pill.satiety", label: "Шкала сытости" },
    { id: "btn_help", sel: "#bHelp", label: "Кнопка помощи (?)" },
    { id: "btn_settings", sel: "#bSet", label: "Кнопка настроек (⚙)" },
    { id: "btn_shop", sel: "#bShop", label: "Кнопка Магазин" },
    { id: "btn_collection", sel: "#bColl", label: "Кнопка Коллекция" },
    { id: "baitbar", sel: "#baitbarWrap", label: "Нижняя панель кормления" }
  ];
  var UI_SELECTOR = UI_TARGETS.map(function (u) { return u.sel; }).join(",");

  var LABELS = {
    rock_left: "Левая скала",
    rock_right: "Правая скала",
    vallisneria_01: "Валлиснерия №1",
    vallisneria_02: "Валлиснерия №2",
    plant_small_leaf: "Мелколистное растение",
    amethyst_druza: "Аметистовая друза",
    aquamarine_ridge: "Аквамарин",
    fluorite_gold: "Золотой флюорит",
    coral_pink: "Розовый коралл",
    coral_tube: "Трубчатый коралл"
  };

  function DecorEditor(api) {
    this.api = api;
    this.active = false;
    this.selected = null; // { kind: "rock"|"plant"|"crystal"|"coral", id: string, el: HTMLElement }
    this.drag = null;
    this._bar = null;
    this._bound = false;
    this._injectStyles();
  }

  DecorEditor.prototype._injectStyles = function () {
    if (document.getElementById("decorEditorStyles")) return;
    var st = document.createElement("style");
    st.id = "decorEditorStyles";
    st.textContent = [
      "body.editor-active #tank{pointer-events:none!important}",
      "body.editor-active .decorPlant,body.editor-active .decorCrystal,body.editor-active .decorCoral,body.editor-active #rockLeft,body.editor-active #rockRight,body.editor-active " + UI_SELECTOR.replace(/,/g, ",body.editor-active ") + "{pointer-events:auto!important;cursor:grab!important;transition:outline-color .12s}",
      "body.editor-active .decorPlant:hover,body.editor-active .decorCrystal:hover,body.editor-active .decorCoral:hover,body.editor-active #rockLeft:hover,body.editor-active #rockRight:hover,body.editor-active " + UI_TARGETS.map(function (u) { return u.sel + ":hover"; }).join(",body.editor-active ") + "{outline:2px dashed rgba(255,220,100,.65);outline-offset:2px}",
      ".ed-selected{outline:3px solid #ffd447!important;outline-offset:3px;filter:drop-shadow(0 0 12px rgba(255,212,71,.65))!important;cursor:grabbing!important}",
      "#editorBar{position:fixed;top:clamp(62px,8.5vh,92px);left:50%;transform:translateX(-50%);z-index:35;display:none;flex-wrap:wrap;align-items:center;gap:8px;background:rgba(8,28,46,.92);border:2px solid #e6b84c;border-radius:14px;padding:8px 12px;box-shadow:0 10px 28px rgba(0,0,0,.55);color:#fff9ec;font-family:'Roboto','Segoe UI',sans-serif;font-size:13px;max-width:94vw}",
      "#editorBar.open{display:flex}",
      "#editorBar .ed-title{font-weight:900;color:#ffd86b;margin-right:4px;white-space:nowrap}",
      "#editorBar button,#editorBar select{background:#153e61;color:#fff;border:1px solid #3c7ba8;border-radius:8px;padding:5px 9px;font-size:12px;font-weight:700;cursor:pointer}",
      "#editorBar button:hover{background:#1f5482}",
      "#editorBar button.ed-done{background:#2b8a3e;border-color:#51cf66}",
      "#editorBar button.ed-del{background:#9c2b2e;border-color:#ff6b6b}",
      "#editorBar label{display:flex;align-items:center;gap:5px;font-weight:700;color:#cbe5f8}",
      "#editorBar input[type=range]{width:92px;accent-color:#ffd447}",
      ".ed-toggle-btn{position:relative;height:clamp(34px,4.4vh,50px);padding:0 12px;border-radius:999px;border:2px solid #e6b84c;background:linear-gradient(180deg,#124a73,#092842);color:#fff9ec;font-family:'Roboto','Segoe UI',sans-serif;font-weight:900;font-size:clamp(11px,1vw,14px);cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.4);transition:transform .12s,filter .15s;white-space:nowrap}",
      ".ed-toggle-btn:hover{filter:brightness(1.14)}",
      ".ed-toggle-btn.active{background:linear-gradient(180deg,#2b8a3e,#1d632b);border-color:#8ce99a}"
    ].join("\n");
    document.head.appendChild(st);
  };

  DecorEditor.prototype.mount = function () {
    var self = this;
    if (this._bound) return;
    this._bound = true;

    // Create toolbar
    var bar = document.createElement("div");
    bar.id = "editorBar";
    bar.innerHTML = [
      '<span class="ed-title" id="edSelLabel">Редактор декора (кликни по объекту)</span>',
      '<label>Масштаб <input type="range" id="edScale" min="0.35" max="2.4" step="0.02" value="1"></label>',
      '<button type="button" id="edFlip" title="Отразить по горизонтали">⇄ Отразить</button>',
      '<button type="button" id="edLayerDown" title="На задний план">▼ Слой</button>',
      '<button type="button" id="edLayerUp" title="На передний план (над/под рыбой)">▲ Слой</button>',
      '<select id="edAddSel"><option value="">+ Добавить объект...</option></select>',
      '<button type="button" id="edDel" class="ed-del" title="Удалить выбранный">🗑 Удалить</button>',
      '<button type="button" id="edReset" title="Сбросить расстановку декора">↺ Сброс декора</button>',
      '<button type="button" id="edResetUi" title="Сбросить позиции и размеры кнопок UI">↺ Сброс UI</button>',
      '<button type="button" id="edExport" title="Скопировать расстановку (JSON) в буфер обмена">📋 Экспорт</button>',
      '<button type="button" id="edDone" class="ed-done">✓ Готово</button>'
    ].join("");
    document.body.appendChild(bar);
    this._bar = bar;

    this._populateAddSelect();
    this.applyUiLayout();

    bar.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    document.getElementById("edScale").addEventListener("input", function (e) {
      if (!self.selected) return;
      self._setItemScale(self.selected, parseFloat(e.target.value));
    });
    document.getElementById("edFlip").addEventListener("click", function () {
      if (!self.selected) return;
      self._toggleFlip(self.selected);
    });
    document.getElementById("edLayerUp").addEventListener("click", function () {
      if (!self.selected) return;
      self._stepLayer(self.selected, 1);
    });
    document.getElementById("edLayerDown").addEventListener("click", function () {
      if (!self.selected) return;
      self._stepLayer(self.selected, -1);
    });
    document.getElementById("edAddSel").addEventListener("change", function (e) {
      var v = e.target.value;
      if (!v) return;
      self._addItem(v);
      e.target.value = "";
    });
    document.getElementById("edDel").addEventListener("click", function () {
      if (!self.selected) return;
      self._deleteItem(self.selected);
    });
    document.getElementById("edReset").addEventListener("click", function () {
      self.api.resetAll();
      self.clearSelection();
      self._refreshElementsTagging();
    });
    document.getElementById("edResetUi").addEventListener("click", function () {
      if (self.api.resetUiLayout) self.api.resetUiLayout();
      self.applyUiLayout();
      self.clearSelection();
      self.api.save();
    });
    document.getElementById("edExport").addEventListener("click", function () {
      var data = {
        rocksLayout: [self.api.getRockLayout("left"), self.api.getRockLayout("right")],
        plantsDecor: self.api.getPlants(),
        crystalsDecor: self.api.getCrystals(),
        coralsDecor: self.api.getCorals(),
        uiLayout: self.api.getUiLayout ? self.api.getUiLayout() : {}
      };
      var json = JSON.stringify(data, null, 2);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(json).then(function () {
          var b = document.getElementById("edExport");
          if (b) { b.textContent = "✓ Скопировано!"; setTimeout(function () { b.textContent = "📋 Экспорт"; }, 1800); }
        }).catch(function () { prompt("Скопируй расстановку (JSON):", json); });
      } else {
        prompt("Скопируй расстановку (JSON):", json);
      }
    });
    document.getElementById("edDone").addEventListener("click", function () {
      self.toggle(false);
    });

    // Global pointer handlers for dragging (decorations + UI elements)
    window.addEventListener("pointerdown", function (e) {
      if (!self.active) return;
      if (e.target.closest("#editorBar")) return;
      var target = e.target.closest(".decorPlant,.decorCrystal,.decorCoral,#rockLeft,#rockRight," + UI_SELECTOR);
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
      var info = self._findInfoByEl(target);
      if (!info) return;
      self.select(info);
      var rect = target.getBoundingClientRect();
      self.drag = {
        info: info,
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        origCenterX: rect.left + rect.width * 0.5,
        origBottomY: rect.top + rect.height
      };
    }, true);

    window.addEventListener("pointermove", function (e) {
      if (!self.active || !self.drag) return;
      e.preventDefault();
      var dx = e.clientX - self.drag.startX;
      var dy = e.clientY - self.drag.startY;
      if (self.drag.info.kind === "ui") {
        self._moveUiTo(self.drag.info, self.drag.origLeft + dx, self.drag.origTop + dy);
      } else {
        self._moveItemTo(self.drag.info, self.drag.origCenterX + dx, self.drag.origBottomY + dy);
      }
    }, true);

    window.addEventListener("pointerup", function () {
      if (!self.active || !self.drag) return;
      self.drag = null;
      self.api.save();
    }, true);

    window.addEventListener("wheel", function (e) {
      if (!self.active || !self.selected) return;
      var target = e.target.closest(".decorPlant,.decorCrystal,.decorCoral,#rockLeft,#rockRight," + UI_SELECTOR);
      if (!target && e.target !== self.selected.el) return;
      e.preventDefault();
      var cur = self._getItemScale(self.selected);
      var next = clamp(cur + (e.deltaY < 0 ? 0.06 : -0.06), 0.35, 2.4);
      self._setItemScale(self.selected, next);
      document.getElementById("edScale").value = String(next.toFixed(2));
    }, { passive: false });

    window.addEventListener("keydown", function (e) {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.key === "e" || e.key === "E" || e.key === "у" || e.key === "У") {
        self.toggle();
      } else if (e.key === "Escape" && self.active) {
        self.toggle(false);
      }
    });
  };

  DecorEditor.prototype._populateAddSelect = function () {
    var sel = document.getElementById("edAddSel");
    if (!sel) return;
    var groups = [
      { label: "Растения", prefix: "plant:", assets: this.api.getPlantAssets() },
      { label: "Кристаллы", prefix: "crystal:", assets: this.api.getCrystalAssets() },
      { label: "Кораллы", prefix: "coral:", assets: this.api.getCoralAssets() }
    ];
    groups.forEach(function (g) {
      var og = document.createElement("optgroup");
      og.label = g.label;
      Object.keys(g.assets).forEach(function (k) {
        var op = document.createElement("option");
        op.value = g.prefix + k;
        op.textContent = LABELS[k] || k;
        og.appendChild(op);
      });
      sel.appendChild(og);
    });
  };

  DecorEditor.prototype.toggle = function (force) {
    this.active = typeof force === "boolean" ? force : !this.active;
    document.body.classList.toggle("editor-active", this.active);
    if (this._bar) this._bar.classList.toggle("open", this.active);
    var btn = document.getElementById("bEditor");
    if (btn) btn.classList.toggle("active", this.active);
    if (this.active) {
      this._refreshElementsTagging();
    } else {
      this.clearSelection();
      this.api.save();
    }
  };

  DecorEditor.prototype._refreshElementsTagging = function () {
    // Sync ensures all DOM elements exist
    this.api.syncAll();
  };

  DecorEditor.prototype._findInfoByEl = function (el) {
    if (el.id === "rockLeft") return { kind: "rock", id: "left", el: el };
    if (el.id === "rockRight") return { kind: "rock", id: "right", el: el };
    for (var u = 0; u < UI_TARGETS.length; u++) {
      if (el.matches && el.matches(UI_TARGETS[u].sel)) {
        return { kind: "ui", id: UI_TARGETS[u].id, label: UI_TARGETS[u].label, el: el };
      }
    }
    var maps = [
      { kind: "plant", map: this.api.getPlantEls(), list: this.api.getPlants() },
      { kind: "crystal", map: this.api.getCrystalEls(), list: this.api.getCrystals() },
      { kind: "coral", map: this.api.getCoralEls(), list: this.api.getCorals() }
    ];
    for (var i = 0; i < maps.length; i++) {
      var m = maps[i];
      var keys = Object.keys(m.map);
      for (var j = 0; j < keys.length; j++) {
        if (m.map[keys[j]] === el) {
          var item = m.list.find(function (x) { return x.uid === keys[j]; });
          if (item) return { kind: m.kind, id: keys[j], item: item, el: el };
        }
      }
    }
    return null;
  };

  DecorEditor.prototype.select = function (info) {
    this.clearSelection();
    this.selected = info;
    if (info && info.el) info.el.classList.add("ed-selected");
    var lbl = document.getElementById("edSelLabel");
    var name = info.kind === "ui" ? info.label : info.kind === "rock" ? LABELS["rock_" + info.id] : (LABELS[info.item.type] || info.item.type);
    if (lbl) lbl.textContent = "Выбрано: " + name;
    var sc = this._getItemScale(info);
    var sl = document.getElementById("edScale");
    if (sl) sl.value = String(sc.toFixed(2));
  };

  DecorEditor.prototype.clearSelection = function () {
    if (this.selected && this.selected.el) {
      this.selected.el.classList.remove("ed-selected");
    }
    this.selected = null;
    var lbl = document.getElementById("edSelLabel");
    if (lbl) lbl.textContent = "Редактор декора (кликни по объекту)";
  };

  DecorEditor.prototype._getItemScale = function (info) {
    if (info.kind === "ui") {
      var ul = this.api.getUiLayout ? this.api.getUiLayout() : {};
      return (ul[info.id] && ul[info.id].scale) ? ul[info.id].scale : 1;
    }
    if (info.kind === "rock") {
      var rl = this.api.getRockLayout(info.id);
      return rl.scale || 1;
    }
    return info.item.scale || 1;
  };

  DecorEditor.prototype._setItemScale = function (info, val) {
    val = clamp(val, 0.35, 2.4);
    if (info.kind === "ui") {
      var ul = this.api.getUiLayout ? this.api.getUiLayout() : {};
      if (!ul[info.id]) {
        var r = info.el.getBoundingClientRect();
        ul[info.id] = { xPct: r.left / (global.innerWidth || 800), yPct: r.top / (global.innerHeight || 600), scale: val };
      } else {
        ul[info.id].scale = val;
      }
      this.applyUiLayout();
      this.api.save();
      return;
    }
    if (info.kind === "rock") {
      var rl = this.api.getRockLayout(info.id);
      rl.scale = val;
    } else {
      info.item.scale = val;
    }
    this.api.syncAll();
    this.api.save();
  };

  DecorEditor.prototype._moveUiTo = function (info, leftPx, topPx) {
    var W = global.innerWidth || 800;
    var H = global.innerHeight || 600;
    var ul = this.api.getUiLayout ? this.api.getUiLayout() : {};
    var cur = ul[info.id] || { scale: 1 };
    ul[info.id] = {
      xPct: clamp(leftPx / W, -0.1, 0.95),
      yPct: clamp(topPx / H, -0.05, 0.95),
      scale: cur.scale || 1
    };
    this.applyUiLayout();
  };

  DecorEditor.prototype.applyUiLayout = function () {
    var ul = this.api.getUiLayout ? this.api.getUiLayout() : {};
    UI_TARGETS.forEach(function (t) {
      var el = document.querySelector(t.sel);
      if (!el) return;
      var cfg = ul[t.id];
      if (cfg && typeof cfg.xPct === "number" && typeof cfg.yPct === "number") {
        el.style.position = "fixed";
        el.style.left = (cfg.xPct * 100).toFixed(3) + "%";
        el.style.top = (cfg.yPct * 100).toFixed(3) + "%";
        el.style.right = "auto";
        el.style.bottom = "auto";
        el.style.margin = "0";
        el.style.transformOrigin = "top left";
        el.style.transform = "scale(" + (cfg.scale || 1) + ")";
        el.style.zIndex = "25";
      } else {
        el.style.position = "";
        el.style.left = "";
        el.style.top = "";
        el.style.right = "";
        el.style.bottom = "";
        el.style.margin = "";
        el.style.transformOrigin = "";
        el.style.transform = "";
        el.style.zIndex = "";
      }
    });
  };

  DecorEditor.prototype._toggleFlip = function (info) {
    if (info.kind === "ui") return;
    if (info.kind === "rock") {
      var rl = this.api.getRockLayout(info.id);
      rl.flip = !rl.flip;
    } else {
      info.item.flip = !info.item.flip;
    }
    this.api.syncAll();
    this.api.save();
  };

  DecorEditor.prototype._stepLayer = function (info, delta) {
    if (info.kind === "ui") return;
    var cur = info.kind === "rock" ? (this.api.getRockLayout(info.id).z || 1) : (typeof info.item.z === "number" ? info.item.z : (info.kind === "plant" ? 2 : 1));
    var next = clamp(cur + delta, 1, 6);
    if (next === 5) next = delta > 0 ? 6 : 4; // skip z=5 (#tank) so depth is clearly behind or in front of fish
    if (info.kind === "rock") {
      this.api.getRockLayout(info.id).z = next;
    } else {
      info.item.z = next;
    }
    this.api.syncAll();
    this.api.save();
  };

  DecorEditor.prototype._moveItemTo = function (info, centerX, bottomY) {
    var W = global.innerWidth || 800;
    var H = global.innerHeight || 600;
    var ax = clamp(centerX / W, 0.02, 0.98);
    var ay = clamp(bottomY / H, 0.15, 1.05);

    if (info.kind === "rock") {
      var rl = this.api.getRockLayout(info.id);
      rl.anchorX = ax;
      rl.baseFrac = ay;
    } else if (info.kind === "crystal") {
      info.item.kind = "free";
      info.item.anchorX = ax;
      info.item.anchorY = ay;
    } else {
      // plant or coral: store anchorX + baseFrac relative to standard sand line (0.815H)
      info.item.anchorX = ax;
      info.item.baseFrac = clamp(ay - 0.815, -0.60, 0.22);
    }
    this.api.syncAll();
  };

  DecorEditor.prototype._addItem = function (token) {
    var parts = token.split(":");
    var kind = parts[0];
    var type = parts[1];
    var uid = Math.random().toString(36).slice(2) + Date.now().toString(36);
    var item = null;
    if (kind === "plant") {
      item = { uid: uid, type: type, anchorX: 0.5, baseFrac: 0, depth: 0, scale: 1, cost: 0, comfortBonus: 0, beautyBonus: 1, flip: false };
      this.api.getPlants().push(item);
    } else if (kind === "crystal") {
      item = { uid: uid, type: type, kind: "free", anchorX: 0.5, anchorY: 0.78, hFrac: 0.12, scale: 1, depth: 1, cost: 0, rarity: "r", comfortBonus: 0, beautyBonus: 2, flip: false };
      this.api.getCrystals().push(item);
    } else if (kind === "coral") {
      item = { uid: uid, type: type, kind: "sand", anchorX: 0.5, baseFrac: 0, hFrac: 0.12, scale: 1, depth: 1, cost: 0, rarity: "r", comfortBonus: 0, beautyBonus: 2, flip: false };
      this.api.getCorals().push(item);
    }
    this.api.syncAll();
    this.api.save();
    if (item) {
      var map = kind === "plant" ? this.api.getPlantEls() : kind === "crystal" ? this.api.getCrystalEls() : this.api.getCoralEls();
      if (map[uid]) this.select({ kind: kind, id: uid, item: item, el: map[uid] });
    }
  };

  DecorEditor.prototype._deleteItem = function (info) {
    if (info.kind === "ui") return;
    if (info.kind === "rock") {
      var rl = this.api.getRockLayout(info.id);
      rl.hidden = true;
      this.clearSelection();
      this.api.syncAll();
      this.api.save();
      return;
    }
    var list = info.kind === "plant" ? this.api.getPlants() : info.kind === "crystal" ? this.api.getCrystals() : this.api.getCorals();
    var idx = list.indexOf(info.item);
    if (idx >= 0) list.splice(idx, 1);
    this.clearSelection();
    this.api.syncAll();
    this.api.save();
  };

  global.DecorEditor = DecorEditor;
})(window);
