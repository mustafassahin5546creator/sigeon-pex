// Menüler ve oyun içi göstergeler. Kullanıcıdan gelen metinler her zaman textContent ile yazılır.
import { SLOTS, CATSLOTS, levelOf, levelXp } from './cosmetics.js';
import { api, API } from './net.js';
import { sendScore, topScores } from './board.js';
import { XP, HIDE_ON, HIDE_OFF, ARCH_T } from '../shared/util.js';

const app = window.sigeonApp || null;
const REL = 'https://github.com/mustafassahin5546creator/sigeon-pex/releases/latest/download/';
const SETUP = REL + 'Sigeon-Pex-LAN-Kurulum.exe', PORT = REL + 'Sigeon-Pex-LAN-Tasinabilir.exe';

export function h(tag, p = {}, ...ch) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(p || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  for (const c of ch.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c); return e;
}
const $ = (id) => document.getElementById(id);
const CAUSE = {
  car: ['Araba ezdi.', 'Kâğıt gibi oldun, rüzgâr aldı götürdü.'], slip: ['Terliği yedin.', 'Çocuk hedefi şaşırmadı. Rüzgârla uçup gittin.'],
  gun: ['Vuruldun.', ''], cage: ['Kafestesin.', 'İnsana ateş ettin. Gözünü bir evin salonunda, kuş kafesinde açtın.'], claw: ['Kedi seni kaptı.', 'Alçakta oyalanma, kediler görünmez de olabiliyor.'],
};
const CAUSEC = {
  slip: ['Terliği yedin.', 'Anne hedefi şaşırmadı. Kâğıt gibi yamyassı oldun, rüzgâr aldı götürdü.'], gun: ['Vuruldun.', 'Ruhun göğe yükseldi.'], claw: ['Tırmığı yedin.', 'Ruhun göğe yükseldi.'],
  vet: ['Araba çarptı.', 'Seni arabaya taşıyıp veterinere yetiştirdiler. Gözünü kedi kafesinde açtın.'], home: ['Ev kedisi oldun.', 'İnsana ateş ettin. Gözünü mutfakta, masanın üstünde açtın.'],
};
const KEYS = [['Boşluk', 'yüksel, kalk'], ['Ctrl veya C', 'alçal'], ['Fare', 'baktığın yöne uç'], ['W / S', 'hızlan / havada dur'], ['Shift + W', 'son hız'], ['A / D', 'yana kay'], ['Sol tık veya Q', 'sıç'], ['1', 'silahı çek, bırak'], ['Sağ tık / sol tık', 'nişan al / ateş et'], ['R', 'doldur'], ['E', 'çocuktan kurtul'], ['G', 'guruldan'], ['Tab', 'puan tablosu']];
const KEYSC = [['W A S D', 'yürü'], ['Shift', 'koş'], ['Boşluk', 'zıpla, duvara dayalıyken tırman'], ['F', 'ısı görüşü, 5 saniye'], ['C basılı', 'eğil, güvercinlere görünmez ol'], ['Sol tık veya Q', 'tırmala'], ['1 / 2', 'tabanca / sniper'], ['Sağ tık / sol tık', 'nişan, dürbün / ateş et'], ['Tekerlek', 'dürbünde yakınlaş'], ['R', 'doldur'], ['Havada Boşluk', 'jetpack (200 XP, KOZMETİK)'], ['G', 'miyavla'], ['Tab', 'puan tablosu']];
const MAG = [0, 8, 5], secs = (v) => Math.ceil(v) + ' sn';

export class UI {
  constructor(store, sound) { this.store = store; this.sound = sound; this.spin = 0; this.dress = false; this.dirty = true; this.toasts = $('toasts'); this.build(); addEventListener('click', (e) => { if (e.target.closest('button,.sign')) { sound.start(); sound.play('ui'); } }); }
  setGame(g) { this.g = g; }

  // ---------- menü ----------
  build() {
    const s = this.store, name = this.nameI = h('input', { id: 'name', maxLength: 16, value: s.name, autocomplete: 'off', spellcheck: false, 'aria-label': 'Oyuncu adın', oninput: (e) => { s.name = e.target.value.trim() || 'Güvercin'; s.save(); } });
    const sign = (t, sub, fn, cls = '') => h('button', { class: 'sign ' + cls, onclick: fn }, h('b', {}, t), h('span', {}, sub));
    this.main = h('section', { class: 'main' },
      h('div', { class: 'plate' }, h('div', { class: 'mah' }, 'ÇATILAR MAHALLESİ'), h('h1', {}, 'SIGEON PEX'), h('i', { class: 'no' }, '53')),
      h('label', { class: 'door' }, h('span', {}, 'İsim'), name),
      h('nav', { class: 'signs' },
        app ? null : sign('WORLDWIDE', 'İnternetten herkesle oyna', () => this.show('world')),
        sign('LAN', app ? 'Aynı ağdaki arkadaşlarla oyna' : 'Okul ağında oyna, oyunu indir', () => { this.show('lan'); if (!app) this.download(); }),
        this.dressS = sign('KOZMETİK', '', () => this.show('dress')),
        this.kindS = sign('', '', () => { s.cat = !s.cat; const m = s.name.match(/^(Güvercin|Kedi)(\d{3})$/); if (m) this.nameI.value = s.name = (s.cat ? 'Kedi' : 'Güvercin') + m[2]; s.save(); this.kind(); this.g?.setKind(); this.sound.play(s.cat ? 'meow' : 'coo'); }, 'kind'),
        h('div', { class: 'pair' }, this.leadS = sign('LİDERLİK', 'En çok XP kimde?', () => this.show('board')), sign('AYARLAR', 'Fare, ses, görüntü', () => this.show('set')))),
      h('button', { class: 'link', onclick: () => this.onPlay({ solo: true, title: 'Antrenman' }) }, 'Tek başına antrenman yap'));
    this.screen = h('div', { id: 'screen' }); $('menu').append(this.main, this.screen); this.kind(); this.show(null);
    // tarayıcıdan bir LAN kurucusuna gelindiyse
    if (!app && location.protocol === 'http:') fetch('/lan-info').then((r) => r.json()).then((j) => { if (j?.g === 'sigeon') { this.lanHost = j; const b = sign(j.name.toLocaleUpperCase('tr'), j.locked ? 'Bu ağdaki sunucuya katıl (şifreli)' : 'Bu ağdaki sunucuya katıl', () => this.join({ ...j, url: `ws://${location.host}/ws`, lan: true }), 'hot'); this.main.querySelector('.signs').replaceChildren(b, ...[...this.main.querySelector('.signs').children].slice(2)); } }).catch(() => {});
  }
  // güvercin mi kedi mi: menü ve göstergeler ona göre yazılır
  kind() {
    const c = !!this.store.cat, t = (e, a, b) => { e.children[0].textContent = a; e.children[1].textContent = b; }; document.body.classList.toggle('cat', c);
    t(this.kindS, c ? 'GÜVERCİN OL' : 'KEDİ OL', c ? 'Kanatlarını geri tak' : 'Tırmık, sniper, ısı görüşü'); t(this.dressS, 'KOZMETİK', c ? 'Tüy, şapka, gözlük, jetpack' : 'Tüy, şapka, gözlük, pelerin'); this.nameI.placeholder = c ? 'Kedi adın' : 'Güvercin adın'; $('runl').textContent = c ? 'XP bu turda' : 'XP bu uçuşta'; $('slot2').hidden = !c; $('tap').textContent = c ? 'Oynamak için ekrana tıkla' : 'Uçmak için ekrana tıkla';
  }
  async leader() { try { const r = await topScores(); if (r.length) this.leadS.children[1].textContent = `1. ${r[0].n}, ${r[0].x} XP`; } catch { this.leadS.children[1].textContent = 'En çok XP kimde?'; } }
  async board(b) {
    const s = this.store, list = h('ol', { class: 'lead' }), st = h('p', { class: 'empty' }, 'Tablo yükleniyor…'), mine = h('b', {}, `Sende ${s.xp} XP var.`); b.append(h('p', { class: 'note' }, 'Toplam XP sıralaması, antrenman dahil. ', mine), st, list);
    try {
      await sendScore(s, true); const r = await topScores(true); if (this.at !== 'board') return; st.hidden = r.length > 0; st.textContent = 'Tablo henüz boş. İlk sırayı sen kap.'; const at = r.findIndex((q) => q.i === s.sid) + 1 || s.rank; if (s.xp && at) mine.textContent = `Sende ${s.xp} XP var, ${at}. sıradasın.`;
      list.replaceChildren(...r.map((q, i) => h('li', { class: q.i === s.sid ? 'me' : i < 3 ? 'pod' : '' }, h('i', {}, String(i + 1)), h('b', {}, q.n), h('span', {}, 'Seviye ' + levelOf(q.x)), h('em', {}, q.x + ' XP')))); if (s.rank > r.length) list.append(h('li', { class: 'me' }, h('i', {}, String(s.rank)), h('b', {}, s.name), h('span', {}, 'Seviye ' + levelOf(s.xp)), h('em', {}, s.xp + ' XP')));
    } catch { if (this.at === 'board') st.textContent = 'Tabloya ulaşılamadı. İnternet yoksa XP’n bu bilgisayarda birikir, bağlanınca tabloya yazılır.'; }
  }
  download() { const a = h('a', { href: SETUP, download: '' }); document.body.append(a); a.click(); a.remove(); }

  show(k) {
    clearInterval(this.poll); this.at = k; this.dress = k === 'dress'; this.spin = 0; this.main.hidden = !!k; this.screen.replaceChildren(); if (!k) { this.leader(); return; }
    const back = h('button', { class: 'back', onclick: () => this.show(null) }, 'Geri'); const T = { world: 'WORLDWIDE', lan: 'LAN', dress: 'KOZMETİK', board: 'LİDERLİK', set: 'AYARLAR', newW: 'SUNUCU KUR', newL: 'LAN SUNUCUSU KUR' };
    if (k === 'newW') back.onclick = null, back.addEventListener('click', () => this.show('world')); if (k === 'newL') back.addEventListener('click', () => this.show('lan'));
    const body = h('div', { class: 'body' }); this.screen.append(h('section', { class: 'panel p-' + k }, h('header', {}, back, h('h2', {}, T[k])), body)); (k === 'dress' ? this.wardrobe : this[k]).call(this, body);
  }

  rows(list, onJoin, empty) {
    if (!list.length) return [h('p', { class: 'empty' }, empty)];
    return list.map((r) => h('button', { class: 'row', disabled: r.n >= r.max, onclick: () => onJoin(r) }, h('b', {}, r.name), h('span', { class: 'by' }, r.host ? 'Kurucu: ' + r.host : ''), h('span', { class: 'lock' }, r.locked ? 'Şifreli' : 'Açık'), h('span', { class: 'cnt' }, `${r.n}/${r.max}`), r.ms !== undefined ? h('span', { class: 'ms' }, r.ms + ' ms') : null));
  }
  world(b) {
    const list = h('div', { class: 'list' }, h('p', { class: 'empty' }, 'Sunucular aranıyor…')), st = h('p', { class: 'note' });
    b.append(h('div', { class: 'bar' }, h('button', { class: 'btn', onclick: () => this.show('newW') }, 'Sunucu kur')), list, st);
    const load = async () => { if (document.hidden) return; try { const r = await api('/rooms'); st.textContent = ''; list.replaceChildren(...this.rows(r, (q) => this.join({ ...q, url: API.replace(/^http/, 'ws') + '/ws/' + q.id }), 'Şu an açık sunucu yok. İlk sunucuyu sen kur.')); } catch (e) { list.replaceChildren(h('p', { class: 'empty' }, e.message)); } }; load(); this.poll = setInterval(load, 5000);
  }
  join(r) {
    if (!r.locked) return this.onPlay({ url: r.url, title: r.name, lan: r.lan });
    const inp = h('input', { type: 'password', maxLength: 20, placeholder: 'Sunucu şifresi', 'aria-label': 'Sunucu şifresi', autocomplete: 'off' }), go = () => { d.remove(); this.onPlay({ url: r.url, title: r.name, pass: inp.value, lan: r.lan }); };
    const d = h('div', { class: 'dlg' }, h('form', { class: 'box', onsubmit: (e) => { e.preventDefault(); go(); } }, h('h3', {}, r.name), h('p', {}, 'Bu sunucu şifreli.'), inp, h('div', { class: 'bar' }, h('button', { class: 'btn', type: 'submit' }, 'Katıl'), h('button', { class: 'btn ghost', type: 'button', onclick: () => d.remove() }, 'Vazgeç')))); document.body.append(d); inp.focus();
  }
  form(b, go, label) {
    const s = this.store, o = { name: s.srv?.name || `${s.name} mahallesi`.slice(0, 24), max: s.srv?.max || 8, pass: '', bots: s.srv?.bots ?? 6 };
    const rng = (k, lo, hi, l, f = (v) => v) => { const v = h('output', {}, f(o[k])); return h('label', { class: 'fld' }, h('span', {}, l), h('div', { class: 'rng' }, h('input', { type: 'range', min: lo, max: hi, value: o[k], oninput: (e) => { o[k] = +e.target.value; v.textContent = f(o[k]); } }), v)); };
    const err = h('p', { class: 'err' }), btn = h('button', { class: 'btn', type: 'submit' }, label);
    b.append(h('form', { onsubmit: async (e) => { e.preventDefault(); btn.disabled = true; err.textContent = ''; s.srv = { name: o.name, max: o.max, bots: o.bots }; s.save(); try { await go(o); } catch (x) { err.textContent = x.message; } btn.disabled = false; } },
      h('label', { class: 'fld' }, h('span', {}, 'Sunucu adı'), h('input', { value: o.name, maxLength: 24, required: true, oninput: (e) => { o.name = e.target.value; } })), rng('max', 2, 20, 'Kaç oyuncu girebilir', (v) => v + ' kişi'),
      h('label', { class: 'fld' }, h('span', {}, 'Şifre'), h('input', { maxLength: 20, placeholder: 'Boş bırakırsan herkes girer', autocomplete: 'off', oninput: (e) => { o.pass = e.target.value; } })), rng('bots', 0, 12, 'Yabani güvercin', (v) => (v ? v + ' tane' : 'Yok')), err, btn, h('p', { class: 'note' }, 'Sunucu sen oyundayken açık kalır. Çıkarsan herkes için kapanır.')));
  }
  newW(b) { this.form(b, async (o) => { const r = await api('/rooms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...o, host: this.store.name }) }); this.onPlay({ url: API.replace(/^http/, 'ws') + '/ws/' + r.id, key: r.key, title: o.name, host: true }); }, 'Sunucuyu kur ve uç'); }
  newL(b) { this.form(b, async (o) => { const r = await app.host({ ...o, host: this.store.name }); if (r.error) throw new Error(r.error); this.onPlay({ url: `ws://127.0.0.1:${r.port}/ws`, key: r.key, title: o.name, host: true, lan: true, addr: r.ips.map((i) => `${i}:${r.port}`), onLeave: () => app.stop() }); }, 'Sunucuyu kur ve uç'); }

  lan(b) {
    if (!app) {
      b.append(h('p', {}, 'LAN oyunu okul ağının içinde, internete çıkmadan döner. Ping 1-5 ms civarında olur. Bunun için küçük uygulama gerekiyor.'),
        h('ol', { class: 'steps' }, h('li', {}, 'İndirme başladı. Başlamadıysa aşağıdaki düğmeye bas.'), h('li', {}, 'Dosyayı aç. Windows “bilgisayarınızı korudu” derse “Ek bilgi”, sonra “Yine de çalıştır” de.'), h('li', {}, 'Sunucuyu kuran kişi güvenlik duvarı sorusunda “Erişime izin ver” demeli.'), h('li', {}, 'Arkadaşların uygulamadan ya da tarayıcıdan katılır. Onların kurulum yapması şart değil.')),
        h('div', { class: 'bar' }, h('a', { class: 'btn', href: SETUP }, 'Windows için indir'), h('a', { class: 'btn ghost', href: PORT }, 'Kurulumsuz sürüm')), h('p', { class: 'note' }, 'Kurulumsuz sürüm USB bellekten de çalışır.')); return;
    }
    const list = h('div', { class: 'list' }, h('p', { class: 'empty' }, 'Ağ taranıyor…')), ip = h('input', { placeholder: '192.168.1.20', 'aria-label': 'Sunucu adresi', maxLength: 40 });
    b.append(h('div', { class: 'bar' }, h('button', { class: 'btn', onclick: () => this.show('newL') }, 'Sunucu kur')), list, h('form', { class: 'ip', onsubmit: async (e) => { e.preventDefault(); const a = ip.value.trim(); if (!a) return; const r = await app.probe(a); if (r.error) { this.toast(r.error); return; } this.join({ ...r, lan: true }); } }, h('span', {}, 'Listede yoksa adresle katıl'), ip, h('button', { class: 'btn ghost', type: 'submit' }, 'Bağlan')));
    const load = async () => { const r = await app.discover(); if (this.at !== 'lan') return; list.replaceChildren(...this.rows(r, (q) => this.join({ ...q, lan: true }), 'Bu ağda açık sunucu görünmüyor. Kur ya da arkadaşının ekranındaki adresi yaz.')); }; load(); this.poll = setInterval(load, 2200);
  }

  dressUp() { this.g.setKind(); }
  wardrobe(b) {
    const s = this.store, C = s.cat ? 'ccos' : 'cos', SL = s.cat ? CATSLOTS : SLOTS, tabs = h('div', { class: 'tabs', role: 'tablist' }), grid = h('div', { class: 'grid' }), lv = h('p', { class: 'note' }, `Toplam ${s.xp} XP. Kilitli parçalar XP topladıkça açılır.`);
    const open = (S) => { [...tabs.children].forEach((t) => t.setAttribute('aria-selected', t.dataset.k === S.k)); this.spin = S.k === 'back' ? 2.4 : 0; grid.replaceChildren(...S.list.map((it, i) => { const lock = it.xp && s.xp < it.xp; return h('button', { class: 'item', disabled: lock, 'aria-pressed': (s[C][S.k] || 0) === i, onclick: () => { s[C] = { ...s[C], [S.k]: i }; s.save(); this.dressUp(); open(S); } }, S.k === 'color' ? h('i', { class: 'sw', style: `background:linear-gradient(135deg,${it.b} 0 48%,${it.bar} 48% 62%,${it.n1} 62%)` }) : null, h('b', {}, it.n), lock ? h('span', {}, it.xp + ' XP') : null, it.tip ? h('small', {}, it.tip) : null); })); };
    SL.forEach((S) => tabs.append(h('button', { role: 'tab', 'data-k': S.k, onclick: () => open(S) }, S.n))); [...tabs.children].forEach((t, i) => { t.dataset.k = SL[i].k; }); b.append(tabs, grid, lv); open(SL[0]);
  }
  set(b) {
    const s = this.store.set, up = () => { this.store.save(); this.g.applyQuality(); this.sound.setVol(s.vol); };
    const rng = (k, lo, hi, st, l, f) => { const v = h('output', {}, f(s[k])); return h('label', { class: 'fld' }, h('span', {}, l), h('div', { class: 'rng' }, h('input', { type: 'range', min: lo, max: hi, step: st, value: s[k], oninput: (e) => { s[k] = +e.target.value; v.textContent = f(s[k]); this.store.save(); this.sound.setVol(s.vol); } }), v)); };
    const chk = (k, l) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: s[k], onchange: (e) => { s[k] = e.target.checked; up(); } }), h('span', {}, l));
    b.append(rng('sens', 0.3, 4, 0.05, 'Fare hassasiyeti', (v) => v.toFixed(2)), rng('vol', 0, 1, 0.01, 'Ses', (v) => Math.round(v * 100) + '%'), rng('fov', 55, 95, 1, 'Görüş açısı', (v) => v + '°'),
      h('label', { class: 'fld' }, h('span', {}, 'Görüntü kalitesi'), h('select', { onchange: (e) => { s.quality = e.target.value; up(); } }, [['auto', 'Otomatik (bilgisayara göre)'], ['low', 'Düşük (en akıcı)'], ['mid', 'Orta'], ['high', 'Yüksek']].map(([v, l]) => h('option', { value: v, selected: s.quality === v }, l)))),
      chk('invert', 'Fareyi dikeyde ters çevir'), ...(app ? [] : [chk('full', 'Oyuna girince tam ekran yap (Ctrl+W sekmeyi kapatmasın diye önerilir)')]), chk('stat', 'Ping ve FPS göster'), this.keysHelp());
  }
  keysHelp() { const k = this.store.cat ? KEYSC : KEYS; return h('dl', { class: 'keys' }, k.map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])); }

  onPlay(o) { this.sound.start(); this.g.play(o); this.g.focus(); }
  joining(on) { $('join').hidden = !on; $('menu').hidden = on; }
  playing(o, info) {
    this.joining(false); $('menu').hidden = true; $('hud').hidden = false; $('pause').hidden = true; this.lose(null); this.info = info; this.opt = o; $('srv').textContent = o.solo ? 'Antrenman' : info.name; this.hp(100); this.gun(0, MAG, 0); this.powers(null); this.scope(false); this.dirty = true; $('feed').replaceChildren();
    const c = !!this.store.cat, K = c ? 'seenC' : 'seen';
    if (!this.store[K]) { const t = $('hint'); t.replaceChildren(h('h3', {}, c ? 'Nasıl kedi olunur' : 'Nasıl uçulur'), this.keysHelp(), h('p', {}, c ? `Güvercini tırmala ${XP.claw}, sniper ${XP.snipe}, tabanca no scope ${XP.hip}, scope ${XP.aim}, insanı tırmala ${XP.scr} XP. İnsana ateş etme, yola çıkarken bak.` : `Araba ${XP.car}, insan ${XP.ped}, güvercin ${XP.pig}, çocuk ${XP.kid}, kedi ${XP.cat} XP. Yere değme.`)); t.hidden = false; clearTimeout(this.ht); this.ht = setTimeout(() => { t.hidden = true; this.store[K] = 1; this.store.save(); }, 14000); }
  }
  left(why) { $('hud').hidden = true; $('pause').hidden = true; this.joining(false); $('menu').hidden = false; this.lose(null); this.mash(null); this.warn(null); this.arrow(null); this.powers(null); this.scope(false); $('hint').hidden = true; this.show(null); if (why) this.toast(why, 5200); }
  modal() { return !$('pause').hidden || !$('lose').hidden || !$('join').hidden || !!document.querySelector('.dlg'); }

  pause(on) {
    const p = $('pause'); p.hidden = !on; if (!on) { p.replaceChildren(); return; } const o = this.opt || {}, body = h('div', { class: 'body' }); this.set(body);
    const addr = o.addr?.length ? h('div', { class: 'addr' }, h('b', {}, 'Arkadaşların bu adrese gelsin'), ...o.addr.map((a) => h('code', {}, a)), h('span', {}, 'Uygulamadaki listede kendiliğinden çıkar. Uygulaması olmayan tarayıcıya http://' + o.addr[0] + ' yazar.')) : null;
    p.append(h('section', { class: 'panel' }, h('header', {}, h('h2', {}, 'MOLA')), h('div', { class: 'bar' }, h('button', { class: 'btn', onclick: () => this.g.pause(false) }, this.store.cat ? 'Devam et' : 'Uçmaya devam'), h('button', { class: 'btn ghost', onclick: () => this.g.leave('') }, o.host ? 'Sunucuyu kapat ve çık' : 'Çık')), addr, body));
  }
  lose(d) {
    const e = $('lose'); e.hidden = !d; $('foot').hidden = !!d; e.replaceChildren(); if (!d) return; const [a, b] = (d.cat && CAUSEC[d.c]) || CAUSE[d.c] || CAUSE.gun, l = levelOf(d.total), x0 = levelXp(l), x1 = levelXp(l + 1);
    const go = h('button', { class: 'btn big', onclick: () => this.g.respawn() }, d.cat ? 'Tekrar oyna' : 'Tekrar uç');
    e.append(h('section', { class: 'lost' }, h('h2', {}, 'KAYBETTİN'), h('p', { class: 'why' }, h('b', {}, d.by && d.c === 'gun' ? `${d.by} seni vurdu.` : d.by && d.c === 'claw' ? `${d.by} seni tırmaladı.` : a), ' ', b), h('div', { class: 'nums' }, h('div', {}, h('b', {}, String(d.run)), h('span', {}, d.rec ? 'XP, yeni rekor' : d.cat ? 'XP bu turda' : 'XP bu uçuşta')), h('div', {}, h('b', {}, String(d.best)), h('span', {}, d.cat ? 'en iyi tur' : 'en iyi uçuş')), h('div', {}, h('b', {}, String(l)), h('span', {}, 'seviye'))), h('div', { class: 'lvl' }, h('i', { style: `width:${Math.round((d.total - x0) / (x1 - x0) * 100)}%` })), h('div', { class: 'bar' }, go, h('button', { class: 'btn ghost', onclick: () => this.g.leave('') }, 'Menüye dön')), h('p', { class: 'note' }, 'Boşluk tuşu da olur.'))); go.focus({ preventScroll: true });
  }
  lids(k) { const e = $('lids'); e.hidden = k <= 0; e.style.setProperty('--k', k); }

  // ---------- oyun içi ----------
  xp(a, k) { const n = { car: 'ARABA', ped: 'İNSAN', pig: 'GÜVERCİN', kid: 'ÇOCUK', kill: 'VURDUN', cat: 'KEDİ', claw: 'TIRMIK', scr: 'TIRMIK', snipe: 'SNIPER', hip: 'NO SCOPE', aim: 'SCOPE' }[k], e = h('div', { class: 'pop k-' + k }, h('b', {}, '+' + a), h('span', {}, n)); $('pops').append(e); setTimeout(() => e.remove(), 1500); this.dirty = true; }
  // w: eldeki silah (0 yok, 1 tabanca, 2 sniper), rel: doldurulan
  gun(w, am, rel) { for (const i of [1, 2]) { $('slot' + i).classList.toggle('on', w === i); $('ammo' + i).textContent = w === i ? (rel === i ? 'dolduruyor' : `${am[i]}/${MAG[i]}`) : ''; } $('cross').classList.toggle('gun', !!w); }
  scope(on) { $('scope').hidden = !on; $('hud').classList.toggle('scoped', !!on); }
  // kedinin süreleri: ne kadar kaldı, ne zaman açılacak
  powers(p) {
    const e = $('powers'); e.hidden = !p; if (!p) return; const H = p.heat, D = p.hide, J = p.jet;
    const row = (k, on, text, w) => { const r = $('pw-' + k); r.classList.toggle('on', on); const b = r.children[1], u = r.lastElementChild.firstElementChild, W = Math.round(w * 100) + '%'; if (b.textContent !== text) b.textContent = text; if (u.style.width !== W) u.style.width = W; };
    row('heat', H.on, H.ok ? 'hazır, F bas' : H.on ? `açık, ${secs(H.left)}` : `${secs(H.left)} sonra`, H.k);
    row('hide', D.s === 1, D.s === 0 ? 'hazır, C bas' : D.s === 1 ? (D.hid ? `görünmezsin, ${secs(D.left)}` : `C bas, ${secs(D.left)} kaldı`) : `${secs(D.left)} sonra`, D.s === 0 ? 1 : D.s === 1 ? D.left / HIDE_ON : 1 - D.left / HIDE_OFF);
    $('pw-jet').hidden = !J; if (J) row('jet', J.on, J.v < 0.05 ? 'yakıt bitti' : `${secs(J.v)} yakıt`, J.k); $('pw-arch').hidden = !p.arch; if (p.arch) row('arch', true, secs(p.arch), p.arch / ARCH_T);
  }
  hp(v) { $('hp').hidden = v >= 100; $('hpv').style.width = v + '%'; }
  hurt() { this.flash($('vig')); } hitmark(k) { const e = $('hitm'); e.classList.toggle('kill', !!k); this.flash(e); }
  flash(e) { e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
  splatted(n) { this.toast(n ? `${n} üstüne sıçtı!` : 'Üstüne sıçtılar!'); const e = $('dirt'); e.replaceChildren(...Array.from({ length: 5 }, () => h('i', { style: `left:${10 + Math.random() * 80}%;top:${5 + Math.random() * 65}%;--s:${0.7 + Math.random() * 1.4};--r:${Math.random() * 360}deg` }))); this.flash(e); }
  warn(t, s = 2) { const e = $('warn'); clearTimeout(this.wt); e.hidden = !t; if (!t) return; e.textContent = t; this.wt = setTimeout(() => { e.hidden = true; }, s * 1000); }
  mash(v, left = 1) { const e = $('mash'); e.hidden = v === null; if (v === null) return; $('mashv').style.width = v * 100 + '%'; $('mashl').style.width = left * 100 + '%'; }
  mashHit() { this.flash($('mashk')); }
  arrow(a, d, roof) { const e = $('arrow'); e.hidden = a === null; if (a === null) return; e.style.setProperty('--a', a + 'rad'); $('arrowt').textContent = `${roof ? 'çatıda' : 'geliyor'} ${Math.round(d)} m`; }
  feed(n, c, by, me) { const t = { car: `${n} ezildi`, slip: `${n} terliği yedi`, gun: by ? `${by} → ${n}` : `${n} vuruldu`, cage: `${n} kafese girdi`, claw: by ? `${by} → ${n} (tırmık)` : `${n} tırmığı yedi`, vet: `${n} veterinere gitti`, home: `${n} eve alındı` }[c], e = h('div', { class: me ? 'me' : '' }, t); $('feed').prepend(e); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => e.remove(), 7000); }
  toast(t, ms = 3000) { const e = h('div', {}, t); this.toasts.append(e); while (this.toasts.children.length > 4) this.toasts.firstChild.remove(); setTimeout(() => e.remove(), ms); }
  score(on) { $('score').hidden = !on; if (on) this.dirty = true; }
  tick(g, me) {
    const now = performance.now(); if (now - (this.tt || 0) < 200) return; this.tt = now; const s = this.store, l = levelOf(s.xp); $('lv').textContent = l; $('run').textContent = g.runXp || 0; $('lvb').style.width = clampP((s.xp - levelXp(l)) / (levelXp(l + 1) - levelXp(l))) + '%'; $('alt').textContent = Math.max(0, Math.round(me.y)) + ' m'; $('hint').hidden = $('hint').hidden || !!g.dead; $('top').hidden = !$('hint').hidden; $('tap').hidden = g.locked || g.paused || !!g.dead || this.modal();
    $('stat').textContent = s.set.stat ? `${this.opt?.solo ? '' : Math.round(g.rtt || 0) + ' ms  '}${Math.round(g.fps)} FPS` : ''; const ps = [...g.world.players.values()].sort((a, b) => b.xp - a.xp); $('top').replaceChildren(...(ps.length > 1 ? ps.slice(0, 4).map((p) => h('div', { class: p.me ? 'me' : '' }, h('span', {}, p.name), h('b', {}, String(p.xp)))) : []));
    if (!$('score').hidden && this.dirty) { this.dirty = false; $('score').replaceChildren(h('h3', {}, `${this.info?.name || ''}  ${ps.length}/${this.info?.max || 1}`), h('table', {}, h('tr', {}, ['Oyuncu', 'XP', 'Avladığı', 'Ölüm', 'Ping'].map((t) => h('th', {}, t))), ...ps.map((p) => h('tr', { class: p.me ? 'me' : '' }, h('td', {}, p.name, p.cat ? h('small', {}, 'kedi') : null), h('td', {}, String(p.xp)), h('td', {}, String(p.k || 0)), h('td', {}, String(p.d || 0)), h('td', {}, p.me ? Math.round(g.rtt || 0) + '' : String(p.rtt || 0)))))); }
  }
}
const clampP = (v) => Math.max(0, Math.min(100, Math.round(v * 100)));
