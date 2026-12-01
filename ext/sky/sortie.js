// Sortie demo (?sortie=demo): a mock-up of the post-driven group game, all
// local and made up. Nothing is posted anywhere.
//
// The game is the posts; the sky just acts them out:
//  - a sortie post opens the round; replying to it launches your craft
//  - an @mention tags a craft (highlighted, not a lock); you then have to fly
//    within LOCK_NEAR of it to lock, and clicking posts a missile
//  - the target has TIMER to find that missile's post in the group feed and
//    reply to it: the reply is a flare. "Reply! Reply!" warnings until then
//  - when the timer runs out the referee rolls: flared -> decoyed P_DECOY of
//    the time; no flare -> hit P_HIT of the time
// The odds are placeholders. ?speed=N runs the clock N times faster (testing).

import * as THREE from './vendor/three.module.js';
import { missileGeometry } from './combat.js';
import { makeJetMaterial } from './jetmodel.js';
import { LIT, GLOW } from './particles.js';

const SPEED = Math.max(1, +new URLSearchParams(location.search).get('speed') || 1);
const TIMER = 3 * 60;           // flare window, seconds (decided: 3 minutes)
const P_DECOY = 0.8;            // flared in time: missile decoyed (placeholder)
const P_HIT = 0.9;              // no flare: missile hits (placeholder)
const LOCK_NEAR = 3000;         // must be this close (m) to lock a tagged craft
const ME = 'did:demo:me';

const CHATTER = [
  'Lovely clouds today ☁️', 'Anyone else lost? 🧭', 'brb, refuelling ☕', 'Those towers to the west are huge',
  'Flying low over the forest, come find me 🌲', 'Who keeps flaring everything 😂', 'gg everyone', 'Nice roll earlier!',
  'Sun in my eyes 😎', 'This sortie is chaos', 'Heading for the coast 🌊', 'Is that a storm? ⛈️', 'Waves at @%',
  'Watch your six @%', '@% is behind the big cloud', 'Missed me 😛', 'One more round then dinner', 'Contrails look great up here',
];
const FLARES = ['🎆 Flares!', 'Not today 🎆', 'Chaff and flares!', '🎆🎆🎆', 'Nope 🎆', 'Dodge! 🎆'];
const TAUNTS = ['Fox two @% 🚀', 'Incoming, @% 😄', 'Got you in my sights @%', 'Catch @% 🚀', 'Special delivery for @% 📦🚀'];

const css = `
  #sortie { position: fixed; top: 12px; right: 12px; bottom: 12px; width: 340px; display: none; flex-direction: column;
    border-radius: 16px; background: rgba(14, 16, 22, .84); backdrop-filter: blur(10px); color: #eceef4; cursor: auto;
    font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; box-shadow: 0 0 0 1px rgba(255,255,255,.08), 0 10px 40px rgba(0,0,0,.4); overflow: hidden; }
  body.fly #sortie { display: flex; }
  body.fly #sortie * { cursor: auto; }
  body.fly #sortie button { cursor: pointer; }
  #sortie header { padding: 12px 14px 10px; border-bottom: 1px solid rgba(255,255,255,.08); }
  #sortie header b { font-size: 14px; }
  #sortie header .sub { opacity: .6; font-size: 12px; margin-top: 2px; }
  #sortie header .score { display: flex; gap: 12px; margin-top: 6px; font-size: 12px; }
  #sortie .feed { flex: 1; overflow: auto; padding: 4px 0; }
  #sortie .post { padding: 8px 14px 6px; border-bottom: 1px solid rgba(255,255,255,.05); }
  #sortie .post.mine-target { box-shadow: inset 3px 0 0 rgba(255, 120, 90, .55); }
  #sortie .replies .post { padding: 4px 14px 4px 34px; border-bottom: 0; }
  #sortie .who { display: flex; align-items: center; gap: 7px; font-size: 12.5px; }
  #sortie .dot { width: 18px; height: 18px; border-radius: 50%; flex: none; }
  #sortie .who span { opacity: .55; }
  #sortie .text { margin: 3px 0 0 25px; white-space: pre-wrap; }
  #sortie .row { display: flex; align-items: center; gap: 8px; margin: 4px 0 0 25px; }
  #sortie .badge { font-size: 11px; padding: 1px 7px; border-radius: 8px; }
  #sortie .t-run { background: rgba(255, 207, 115, .16); color: #ffcf73; }
  #sortie .t-hit { background: rgba(255, 110, 90, .18); color: #ff8a70; }
  #sortie .t-ok { background: rgba(130, 220, 160, .16); color: #9fe6b4; }
  #sortie .reply-btn { border: 0; background: none; color: #9fb4c8; font: inherit; font-size: 12px; padding: 0; }
  #sortie .reply-btn:hover { color: #fff; text-decoration: underline; }
  #sortie .compose { display: flex; gap: 6px; margin: 6px 0 2px 25px; }
  #sortie .compose input { flex: 1; min-width: 0; padding: 5px 8px; border-radius: 8px; border: 1px solid rgba(255,255,255,.2);
    background: rgba(255,255,255,.06); color: inherit; font: inherit; }
  #sortie .compose button { border: 0; border-radius: 8px; padding: 5px 10px; background: #3f6f9d; color: #fff; font: 600 12px system-ui, sans-serif; }
  #sortie footer { padding: 8px 14px 10px; font-size: 11.5px; opacity: .6; border-top: 1px solid rgba(255,255,255,.08); }
  #sortie kbd { font: inherit; padding: 0 4px; border: 1px solid rgba(255,255,255,.3); border-radius: 4px; }
  #sortie-warn { position: fixed; top: 50px; left: calc(50% - 170px); transform: translateX(-50%); display: none; flex-direction: column; gap: 6px; align-items: center; pointer-events: none; }
  body.fly #sortie-warn { display: flex; }
  #sortie-warn .call { font: 800 26px/1 system-ui, sans-serif; letter-spacing: .12em; color: #ff6a50; text-shadow: 0 0 12px rgba(255, 80, 50, .7); }
  #sortie-warn .call.off { visibility: hidden; }
  #sortie-warn div.line { padding: 5px 14px; border-radius: 999px; background: rgba(60, 10, 8, .72); color: #ffb4a0; font: 13px system-ui, sans-serif;
    border: 1px solid rgba(255, 120, 90, .5); }
  #sortie-warn div.line.flared { background: rgba(10, 40, 20, .7); color: #a8f0c0; border-color: rgba(120, 220, 150, .5); }
  #sortie-toast { position: fixed; left: calc(50% - 170px); top: 40%; transform: translate(-50%, -50%); padding: 10px 18px; border-radius: 14px;
    background: rgba(14, 16, 22, .85); color: #fff; font: 600 15px system-ui, sans-serif; opacity: 0; transition: opacity .3s; pointer-events: none; }
  #sortie-toast.on { opacity: 1; }
`;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmt = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

export class Sortie {
  constructor({ scene, camera, player, traffic, combat, particles, hud, audio, people, colours }) {
    Object.assign(this, { scene, camera, player, traffic, combat, particles, hud, audio, people, colours });
    this.t = 0;
    this.missiles = [];
    this.tagged = new Set();
    this.score = { hits: 0, taken: 0, dodged: 0 };
    this.nextAi = 25 / SPEED;
    this.nextChat = 4;
    this.nextCall = 0;
    this.geo = missileGeometry();
    this.mat = makeJetMaterial(new THREE.Color(0.85, 0.86, 0.88));
    hud.tagged = this.tagged;
    traffic.stay = Infinity;
    combat.canLock = (j, d) => this.tagged.has(j) && d < LOCK_NEAR;
    people[ME] = ['you', 'You', ''];

    const style = el('style');
    style.textContent = css;
    document.head.append(style);
    this.panel = el('div');
    this.panel.id = 'sortie';
    const head = el('header');
    head.append(el('b', '', '✈ fightskyone group'), el('div', 'sub', 'Sortie demo: made-up players, nothing is posted'));
    this.scoreEl = el('div', 'score');
    head.append(this.scoreEl);
    this.feed = el('div', 'feed');
    const foot = el('footer');
    foot.innerHTML = '<kbd>T</kbd> tag (@) the craft under the cursor · fly within 3 km to lock · <kbd>Click</kbd> post a missile<br>' +
      'Missile on you? Find its post here and <b>Reply</b> to it: that\'s your flare. You have 3 minutes.' +
      (SPEED > 1 ? `<br>Clock ×${SPEED} (testing)` : '');
    this.panel.append(head, this.feed, foot);
    this.warn = el('div');
    this.warn.id = 'sortie-warn';
    this.call = el('div', 'call off', 'REPLY! REPLY!');
    this.lines = el('div');
    this.lines.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:center';
    this.warn.append(this.call, this.lines);
    this.toastEl = el('div');
    this.toastEl.id = 'sortie-toast';
    document.body.append(this.panel, this.warn, this.toastEl);

    // The round opens, and the demo players reply to launch over the first seconds.
    this.sortie = this.post({ who: 'did:demo:0', kind: 'sortie', text: 'SORTIE: Dusk patrol over the ridge 🌄\nReply to launch. 3 min to flare a missile. Be silly, be kind.' });
    this.launchRow = el('div', 'post');
    this.launchWho = el('div', 'who');
    this.launchCount = el('span');
    this.launchWho.append(this.launchCount);
    this.launchRow.append(this.launchWho);
    this.sortie.repliesEl.append(this.launchRow);
    this.launched = 0;
    const ids = Object.keys(people).filter(d => d.startsWith('did:demo:') && d !== ME).slice(0, 5);
    setTimeout(() => this.launch(ME), 300);
    ids.forEach((did, i) => setTimeout(() => {
      this.launch(did);
      traffic.arrive({ did, rkey: `launch${i}`, text: 'in the sortie', media: null, at: Date.now(), demo: true });
    }, 600 + i * 1800));
    this.badgeTimer = setInterval(() => this.updateBadges(), 250);
  }

  launch(did) {
    const d = el('div', 'dot');
    d.style.background = this.colourOf(did);
    d.title = `@${this.handle(did)}`;
    this.launchWho.insertBefore(d, this.launchCount);
    this.launched++;
    this.launchCount.textContent = `${this.launched} launched (replied to the sortie)`;
  }

  // ---------------------------------------------------------------- posts
  // Each post is built once; new top-level posts go just under the sortie
  // (newest first), replies under their parent; only badges update after.
  post(p) {
    p.at = this.t;
    p.el = this.postEl(p);
    p.el.__post = p;
    if (p.parent) p.parent.repliesEl.append(p.el);
    else if (!this.sortie) this.feed.append(p.el);
    else this.sortie.el.after(p.el);
    return p;
  }

  postEl(p) {
    const e = el('div', 'post');
    const who = el('div', 'who');
    const dot = el('div', 'dot');
    dot.style.background = this.colourOf(p.who);
    const name = p.who === 'referee' ? 'referee' : (this.people[p.who]?.[1] || this.handle(p.who));
    who.append(dot, el('b', '', name), el('span', '', p.who === 'referee' ? 'fightskyone' : `@${this.handle(p.who)}`));
    e.append(who, el('div', 'text', p.text));
    const row = el('div', 'row');
    if (p.missile) { p.badge = el('span', 'badge'); row.append(p.badge); }
    if (p.who !== ME && p.who !== 'referee' && !p.parent) {
      const b = el('button', 'reply-btn', '↩ Reply');
      b.addEventListener('click', ev => { ev.stopPropagation(); this.compose(p); });
      row.append(b);
    }
    if (row.childNodes.length) e.append(row);
    if (p.missile?.to === ME) e.classList.add('mine-target');
    p.repliesEl = el('div', 'replies');
    e.append(p.repliesEl);
    return e;
  }

  // An inline reply box under a post. Replying to a missile aimed at you is
  // your flare; any other reply is just chatter.
  compose(p) {
    if (p.composeEl) { p.composeEl.querySelector('input').focus(); return; }
    const box = el('div', 'compose');
    const input = el('input');
    input.value = p.missile?.to === ME ? pick(FLARES) : '';
    input.placeholder = 'Reply…';
    const send = el('button', '', 'Send');
    const go = () => {
      const text = input.value.trim();
      box.remove();
      p.composeEl = null;
      if (!text) return;
      const m = p.missile;
      if (m && m.to === ME && m.state === 'inbound' && !m.flared) this.doFlare(m, text);
      else this.post({ who: ME, kind: 'reply', parent: p, text });
    };
    send.addEventListener('click', go);
    input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') go();
      if (e.key === 'Escape') { box.remove(); p.composeEl = null; }
    });
    box.append(input, send);
    p.el.insertBefore(box, p.repliesEl);
    p.composeEl = box;
    input.focus();
    input.select();
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('on'), 1800);
  }

  handle(did) { return (this.people[did] || [did])[0]; }
  jetOf(did) { return this.traffic.jets.find(j => j.post.did === did); }
  craftOf(who) { return who === ME ? this.player.craft : this.jetOf(who)?.craft; }
  players() { return this.traffic.jets.filter(j => j.post.did.startsWith('did:demo:')); }

  // ---------------------------------------------------------------- actions
  // T: tag the craft nearest the cursor (an @mention).
  tag() {
    let best = null, bd = 90;
    for (const j of this.traffic.jets) {
      const s = this.hud.project(j.craft.pos, this.camera);
      if (!s || s.edge) continue;
      const d = Math.hypot(s.x - this.hud.mouse.x, s.y - this.hud.mouse.y);
      if (d < bd) { bd = d; best = j; }
    }
    if (!best) { this.toast('Point at a craft to tag it'); return; }
    if (this.tagged.has(best)) return;
    this.tagged.add(best);
    this.post({ who: ME, kind: 'tag', text: `Eyes on you @${this.handle(best.post.did)} 👀` });
    this.audio.lockTick();
    this.toast(`Tagged @${this.handle(best.post.did)}: get within 3 km to lock`);
  }

  // Click/Space: post a missile at the locked craft.
  fire() {
    const j = this.combat.locked;
    if (!j) {
      this.toast(this.tagged.size ? 'Get within 3 km of a tagged craft and point at it to lock' : 'Tag a craft first (T)');
      return;
    }
    if (this.missiles.some(m => m.from === ME && m.to === j.post.did && m.state === 'inbound')) { this.toast('Already a missile on them'); return; }
    this.launchMissile(ME, j.post.did, pick(TAUNTS).replace('%', this.handle(j.post.did)));
    this.audio.launch(1);
  }

  doFlare(m, text = pick(FLARES)) {
    m.flared = true;
    this.post({ who: m.to, kind: 'flare', parent: m.post, text });
    const c = this.craftOf(m.to);
    if (c) for (let i = 0; i < 14; i++) this.traffic.flare(c);
    if (m.to === ME) { this.audio.flare(0); this.toast('🎆 Flares out! The referee rolls when the timer ends'); }
  }

  launchMissile(from, to, text) {
    const src = this.craftOf(from), dst = this.craftOf(to);
    if (!src || !dst) return;
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.frustumCulled = false;
    mesh.scale.setScalar(2.2);
    this.scene.add(mesh);
    const m = {
      from, to, born: this.t, due: this.t + TIMER / SPEED, flared: false, state: 'inbound', mesh,
      dir: src.pos.clone().sub(dst.pos).normalize(), d0: Math.min(src.pos.distanceTo(dst.pos), 6000),
      pos: src.pos.clone(), trail: 0,
    };
    m.post = this.post({ who: from, kind: 'missile', text, missile: m });
    this.missiles.push(m);
    // Demo players flare some of the missiles aimed at them, some time before they're due.
    if (to !== ME && Math.random() < 0.65) m.aiFlareAt = this.t + rnd(0.15, 0.9) * (m.due - m.born);
    if (to === ME) { this.nextCall = 0; this.toast(`⚠ Missile from @${this.handle(from)}! Find its post and reply`); }
  }

  resolve(m) {
    const roll = Math.floor(Math.random() * 100) + 1;
    let text;
    if (m.flared) {
      if (roll <= P_DECOY * 100) { m.state = 'decoyed'; text = `🎲 ${roll} (needed ≤ ${P_DECOY * 100}): decoyed by the flares`; }
      else { m.state = 'hit'; text = `🎲 ${roll} (needed ≤ ${P_DECOY * 100}): flares failed, hit!`; }
    } else if (roll <= P_HIT * 100) { m.state = 'hit'; text = `🎲 ${roll} (≤ ${P_HIT * 100} hits): no flare, hit!`; }
    else { m.state = 'missed'; text = `🎲 ${roll} (≤ ${P_HIT * 100} hits): no flare, but it missed`; }
    this.post({ who: 'referee', kind: 'roll', parent: m.post, text });
    const c = this.craftOf(m.to);
    if (m.state === 'hit' && c) {
      const paint = m.to === ME ? this.player.mat.uniforms.uPaint.value : this.jetOf(m.to)?.paint;
      this.combat.burst(c.pos.clone(), { craft: c, paint: paint || new THREE.Color(1, 1, 1) });
      this.audio.impact(c.pos.distanceTo(this.camera.position));
      if (m.to === ME) { this.score.taken++; this.toast('💥 Hit! (in the real game: a silly hit post)'); }
      if (m.from === ME) { this.score.hits++; this.toast(`💥 You hit @${this.handle(m.to)}!`); }
      const j = this.jetOf(m.to);
      if (j) { j.rollT = 0; j.craft.roll = 0; }
    } else {
      if (m.to === ME) { this.score.dodged++; this.toast(m.state === 'decoyed' ? '🎆 Decoyed!' : 'It missed!'); }
      if (m.from === ME) this.toast(m.state === 'decoyed' ? `@${this.handle(m.to)} flared it off` : 'Your missile missed');
      m.away = new THREE.Vector3(rnd(-1, 1), rnd(-0.2, 0.4), rnd(-1, 1)).normalize();
    }
    m.doneAt = this.t;
  }

  // Demo players: missiles at you or each other now and then, and plenty of
  // chatter, so the missile posts sink down the feed and have to be found.
  ai() {
    const players = this.players();
    if (players.length < 2) return;
    const from = pick(players);
    const atMe = Math.random() < 0.5 && this.missiles.filter(m => m.to === ME && m.state === 'inbound').length < 2;
    const target = atMe ? ME : pick(players.filter(j => j !== from))?.post.did;
    if (target) this.launchMissile(from.post.did, target, pick(TAUNTS).replace('%', this.handle(target)));
  }

  chat() {
    const players = this.players();
    if (!players.length) return;
    const from = pick(players).post.did;
    const other = pick([...players.map(j => j.post.did).filter(d => d !== from), ME]);
    const p = { who: from, kind: 'chat', text: pick(CHATTER).replace('%', this.handle(other)) };
    // Sometimes it's a reply to a recent post instead.
    const recent = [...this.feed.children].slice(1, 6).map(e => e.__post).filter(x => x && x.who !== from && x.kind !== 'sortie');
    if (recent.length && Math.random() < 0.3) { p.parent = pick(recent); p.text = pick(['😂', 'Ha!', 'Nice one', 'Oof', '👀', 'gg']); }
    this.post(p);
  }

  // "Reply! Reply!": spoken (if sound is on) and flashing, while a missile
  // on you hasn't been answered; more urgent in the last 30 seconds.
  callout(urgent) {
    this.call.classList.remove('off');
    clearTimeout(this.callTimer);
    this.callTimer = setTimeout(() => this.call.classList.add('off'), 1400);
    this.audio.lockTick();
    const a = this.audio;
    if (!a.on || !a.active || typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance('Reply. Reply.');
    u.rate = urgent ? 1.35 : 1.1;
    u.pitch = 0.7;
    u.volume = Math.min(1, a.vol * 1.4);
    const v = speechSynthesis.getVoices().find(x => /en(-|_)(GB|US)/i.test(x.lang) && /male|david|george|daniel/i.test(x.name)) ||
      speechSynthesis.getVoices().find(x => /^en/i.test(x.lang));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }

  // ---------------------------------------------------------------- frame
  update(dt, active) {
    if (!active) return;
    this.t += dt;
    if (this.t > this.nextAi) { this.ai(); this.nextAi = this.t + rnd(30, 60) / SPEED; }
    if (this.t > this.nextChat) { this.chat(); this.nextChat = this.t + rnd(4, 9) / Math.sqrt(SPEED); }
    const unanswered = this.missiles.filter(m => m.to === ME && m.state === 'inbound' && !m.flared);
    if (unanswered.length && this.t > this.nextCall) {
      const left = Math.min(...unanswered.map(m => (m.due - this.t) * SPEED));
      this.callout(left < 30);
      this.nextCall = this.t + (left < 30 ? 2.5 : 7) / Math.sqrt(SPEED);
    }
    const tmp = new THREE.Vector3();
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i], c = this.craftOf(m.to);
      if (m.state === 'inbound') {
        if (m.aiFlareAt && !m.flared && this.t > m.aiFlareAt) this.doFlare(m);
        if (!c) { m.state = 'missed'; m.doneAt = this.t; continue; }
        // Closes in over the flare window: far behind at first, on the tail at the end.
        const k = Math.min(1, (this.t - m.born) / (m.due - m.born));
        const back = c.fwd.clone().negate().lerp(m.dir, 0.4).normalize();
        const target = c.pos.clone().addScaledVector(back, 40 + m.d0 * Math.pow(1 - k, 1.6) * 0.8);
        m.pos.lerp(target, Math.min(1, dt * 2));
        m.mesh.position.copy(m.pos);
        m.mesh.quaternion.setFromUnitVectors(tmp.set(0, 0, 1), c.pos.clone().sub(m.pos).normalize());
        if (this.t >= m.due) this.resolve(m);
      } else if (m.away) {
        m.pos.addScaledVector(m.away, 500 * dt);
        m.mesh.position.copy(m.pos);
        m.mesh.quaternion.setFromUnitVectors(tmp.set(0, 0, 1), m.away);
      }
      if (m.state !== 'inbound') {
        if (m.mesh.parent && (m.state === 'hit' || this.t - m.doneAt > 3)) { this.scene.remove(m.mesh); if (m.state !== 'hit') this.combat.fizzle(m.pos); }
        if (this.t - m.doneAt > 3) { this.missiles.splice(i, 1); continue; }
        if (!m.mesh.parent) continue;
      }
      m.trail -= dt;
      if (m.trail <= 0) {
        m.trail = 0.04;
        this.particles.spawn(m.pos, new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6),
          { life: 3, size0: 2, size1: 10, drag: 1, kind: LIT, col0: new THREE.Color(0.85, 0.85, 0.85), col1: new THREE.Color(0.6, 0.6, 0.62), alpha: 0.8 });
        this.particles.spawn(m.pos, new THREE.Vector3(), { life: 0.12, size0: 3, size1: 1, kind: GLOW, col0: new THREE.Color(1, 0.9, 0.6), col1: new THREE.Color(1, 0.45, 0.1) });
      }
    }
    for (const j of this.tagged) if (!this.traffic.jets.includes(j)) this.tagged.delete(j);
    this.renderWarn();
  }

  renderWarn() {
    const inbound = this.missiles.filter(m => m.to === ME && m.state === 'inbound');
    const html = inbound.map(m => {
      const left = (m.due - this.t) * SPEED;
      return m.flared
        ? `<div class="line flared">🎆 Flared @${this.handle(m.from)}'s missile · referee rolls in ${fmt(left)}</div>`
        : `<div class="line">⚠ MISSILE from @${this.handle(m.from)} · ${fmt(left)} · find its post and reply</div>`;
    }).join('');
    if (html !== this.lastWarn) { this.lines.innerHTML = html; this.lastWarn = html; }
  }

  colourOf(did) {
    if (did === ME) { const c = this.player.mat.uniforms.uPaint.value; return `rgb(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0})`; }
    if (did === 'referee') return '#8a8f9a';
    const c = this.colours[did];
    return Array.isArray(c) ? `rgb(${c.join(',')})` : '#668';
  }

  updateBadges() {
    this.scoreEl.textContent = `Hits ${this.score.hits} · Hit by ${this.score.taken} · Dodged ${this.score.dodged}`;
    for (const m of this.missiles) {
      const b = m.post.badge;
      if (!b) continue;
      const left = (m.due - this.t) * SPEED;
      const [cls, text] = m.state === 'inbound' ? ['badge t-run', `🚀 → @${this.handle(m.to)} · ${m.flared ? 'flared · ' : ''}${fmt(left)}`]
        : m.state === 'hit' ? ['badge t-hit', `💥 hit @${this.handle(m.to)}`]
          : ['badge t-ok', m.state === 'decoyed' ? '🎆 decoyed' : '💨 missed'];
      if (b.className !== cls) b.className = cls;
      if (b.textContent !== text) b.textContent = text;
    }
  }
}
