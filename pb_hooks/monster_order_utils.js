// Orders change only through an explicit owner command, never a stale full JSON write.
function decodeUtf8(raw) {
  if (typeof raw === 'string') return raw;
  if (!Array.isArray(raw)) return '';
  var out = '';
  var i = 0;
  while (i < raw.length) {
    var c = Number(raw[i++]);
    if (c < 0x80) {
      out += String.fromCharCode(c);
    } else if (c > 0xbf && c < 0xe0) {
      var c2 = Number(raw[i++]);
      out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
    } else if (c > 0xdf && c < 0xf0) {
      var c2 = Number(raw[i++]);
      var c3 = Number(raw[i++]);
      out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
    } else {
      var c2 = Number(raw[i++]);
      var c3 = Number(raw[i++]);
      var c4 = Number(raw[i++]);
      var cp = ((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f);
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

function object(raw){
 if(Array.isArray(raw)){
   try { raw = JSON.parse(decodeUtf8(raw)); } catch(_e){ return {}; }
 }
 if(typeof raw==='string'){
   try { raw = JSON.parse(raw); } catch(_e){ return {}; }
 }
 return raw && typeof raw==='object' && !Array.isArray(raw) ? raw : {};
}

function mergeOrders(current,incoming,command,isOwner){
 current=object(current);incoming=object(incoming);command=object(command);
 var next=Object.assign({},current,incoming);
 ['monsterMode','kotofeySettings','trollSettings','monsterWalkBridges'].forEach(function(key){
  if(Object.prototype.hasOwnProperty.call(current,key))next[key]=current[key];else delete next[key];
 });
 if(isOwner){
  if(typeof command.monsterWalkBridges==='boolean')next.monsterWalkBridges=command.monsterWalkBridges;
  if(command.monsterMode==='stand'||command.monsterMode==='patrol')next.monsterMode=command.monsterMode;
  ['kotofeySettings','trollSettings'].forEach(function(key){if(command[key]&&typeof command[key]==='object'&&!Array.isArray(command[key]))next[key]=command[key];});
 }
 return next;
}
module.exports={mergeOrders:mergeOrders, decodeUtf8:decodeUtf8, object:object};

