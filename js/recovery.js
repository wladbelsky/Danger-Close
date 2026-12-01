'use strict';
/* ===== Recovery: the allies' M88 tows their own home =====
   A wreck of an allied vehicle by a road (a knocked-out one, before it sinks) or one of theirs that lost a track and stands
   (DAMAGED.immobile): an M88 comes out of the nearest outpost the camera is not looking at, drives along the roads to a little short
   of it, stands a few seconds to hook on, then turns for home towing it on a cable along its own trail, at a walking pace. At the
   outpost, out of sight, both are taken away. One at a time, `rest` s between them; a wreck it has claimed waits for it (no sinking).
   The M88 fires only its machine gun (its spec: `fire: null`). The scene goes on in a fight and in silence alike.            */
const RECOV = { every: 3, max: 1, rest: 20, reach: 500, road: 25, short: 3, hook: 5, tow: 5.5, gap: 3, age: [6, 110] };
const _rv = new V3(), _rw = new V3(), _ry = new V3(0, 1, 0);
const RECOVERY = {
  jobs: [], chk: 1, next: 0, cable: null, stat: { sent: 0, hooked: 0, home: 0, lost: 0 },
  init() {
    const g = new THREE.CylinderGeometry(0.06, 0.06, 1, 5); g.translate(0, 0.5, 0);
    this.cable = new THREE.Mesh(g, sensorMat(new THREE.MeshPhongMaterial({ color: 0x1c1c1a, shininess: 4 }), 0.1)); this.cable.visible = false; this.cable.castShadow = true; scene.add(this.cable);
  },
  /* what waits for it: allied wrecks by a road, before they sink, and allies standing with a lost track (stuck); nearest the
     sensor's point first, within `reach` m of it */
  pick() {
    let best = null, bd = RECOV.reach;
    const near = (x, z) => ROADNET.nearest(x, z, RECOV.road) >= 0;
    for (const w of WRECKS.list) {
      const v = w.veh; if (!v || v.side !== 'ally' || w.tow || w.roll || w.t < RECOV.age[0] || w.t > RECOV.age[1] || v.spec.id === 'm88') continue;
      const d = Math.hypot(w.obj.position.x - CAM_TGT.x, w.obj.position.z - CAM_TGT.z); if (d < bd && near(w.obj.position.x, w.obj.position.z)) { bd = d; best = { obj: w.obj, w, u: null }; }
    }
    for (const u of UNITS) {
      if (u.side !== 'ally' || !u.stuck || !u.alive || u.dead || u.towed) continue;
      const d = Math.hypot(u.pos.x - CAM_TGT.x, u.pos.z - CAM_TGT.z); if (d < bd && near(u.pos.x, u.pos.z)) { bd = d; best = { obj: u.obj, w: null, u }; }
    }
    return best;
  },
  /* an M88 out of the nearest outpost not in sight, on its way to t; false: none can go */
  send(t) {
    const p = t.obj.position, k = ROADNET.nearest(p.x, p.z, RECOV.road); if (k < 0) return false;
    const posts = ALLIES.posts.filter(P => P.gateNode >= 0 && !ALLIES.seen(P.o)).sort((a, b) => Math.hypot(a.o.x - p.x, a.o.z - p.z) - Math.hypot(b.o.x - p.x, b.o.z - p.z));
    for (const P of posts) {
      const nodes = ROADNET.route(P.gateNode, k); if (!nodes || nodes.length < RECOV.short + 3) continue;
      const v = new Vehicle('m88', 'ally'), col = new Column([v]); col.place(Path.fromNodes(nodes.slice(0, -RECOV.short), P.drive));
      const J = { P, v, col, t, state: 'go', until: 0, trail: null, D: 0, gap: 0 };
      if (t.w) { t.w.tow = J; t.w.keep = true; } else t.u.towed = J;   // (claimed: a wreck waits for it, no sinking)
      this.jobs.push(J); this.stat.sent++; return true;
    }
    return false;
  },
  update(dt) {
    if ((this.chk -= dt) <= 0) { this.chk = RECOV.every; if (this.jobs.length < RECOV.max && T > this.next) { const t = this.pick(); if (t) this.send(t); } }
    for (let i = this.jobs.length - 1; i >= 0; i--) if (!this.step(this.jobs[i], dt)) { this.jobs.splice(i, 1); this.next = T + RECOV.rest; }
    const J = this.jobs.find(j => j.state === 'tow'); this.cable.visible = !!J;
    if (J) {   // (from the M88's back to the front of what it tows)
      const v = J.v, H = v.hull, o = J.t.obj, Ht = J.t.u ? J.t.u.hull : (o.userData.veh && o.userData.veh.hull) || H;
      _rv.set(v.pos.x + Math.cos(v.yaw) * (H.c - H.l), v.pos.y + 1, v.pos.z + Math.sin(v.yaw) * (H.c - H.l));
      _rw.set(o.position.x + Math.cos(J.yaw) * (Ht.c + Ht.l), o.position.y + 1, o.position.z + Math.sin(J.yaw) * (Ht.c + Ht.l));
      this.cable.position.copy(_rw); _rv.sub(_rw); const L = _rv.length() || 0.01; this.cable.quaternion.setFromUnitVectors(_ry, _rv.multiplyScalar(1 / L)); this.cable.scale.set(1, L, 1);
    }
  },
  /* a job a step on; false: over (home, or its M88 lost) */
  step(J, dt) {
    const v = J.v, t = J.t;
    if (!v.alive || v.dead) { this.release(J); this.stat.lost++; return false; }
    if (J.state !== 'back' && !t.obj.parent) { J.state = 'back'; this.cable.visible = false; if (!J.col.reroute(J.P.gateNode, J.P.drive.slice().reverse())) { J.v.remove(); return false; } }   // (what it came for taken away meanwhile: home empty)
    if (J.state === 'back') { J.col.update(dt, true); if (J.col.done && !ALLIES.seen(J.P.o)) { J.v.remove(); return false; } return true; }
    if (J.state === 'go') {
      J.col.update(dt, true);
      this.toWreck(J);   // (knocked out on the way there: its wreck)
      if (J.col.done) { J.state = 'hook'; J.until = T + RECOV.hook; }
    } else if (J.state === 'hook') {
      J.col.update(dt, false);
      if (T > J.until) {
        if (!J.col.reroute(J.P.gateNode, J.P.drive.slice().reverse())) { J.until = T + 3; return true; }
        const p = t.obj.position, Ht = t.u ? t.u.hull : (t.obj.userData.veh && t.obj.userData.veh.hull) || v.hull; J.trail = [[p.x, p.z, 0], [v.pos.x, v.pos.z, 0]]; J.gap = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); J.trail[1][2] = J.D = J.gap;
        J.want = v.hull.l - v.hull.c + Ht.l + Ht.c + RECOV.gap; J.yaw = -t.obj.rotation.y; v.vmax = Math.min(v.vmax, RECOV.tow);   // (want: the cable's length, reeled in to it)
        if (t.u) { t.u.vmax = 0; const E = BATTLE.cols.findIndex(e => e.col === t.u.col); if (E >= 0) BATTLE.cols.splice(E, 1); t.u.col = null; t.u.tgt = null; }   // (out of its column: it moves only on the cable now)
        if (t.w) t.w.keep = true;
        J.state = 'tow'; this.stat.hooked++;
      }
    } else {
      J.col.update(dt, true);
      this.toWreck(J);   // (knocked out on the cable: it is towed on, a wreck)
      const L = J.trail[J.trail.length - 1]; if (Math.hypot(v.pos.x - L[0], v.pos.z - L[1]) > 0.8) { J.D += Math.hypot(v.pos.x - L[0], v.pos.z - L[1]); J.trail.push([v.pos.x, v.pos.z, J.D]); }
      J.gap = Math.max(J.want, J.gap - dt); this.drag(J, dt);
      if (J.col.done && !ALLIES.seen(J.P.o)) { this.home(J); this.stat.home++; return false; }
    }
    return true;
  },
  /* what it tows: along its trail, `gap` m behind it, its nose turned (gently) on the trail a little ahead */
  drag(J, dt) {
    const tr = J.trail, at = (d, out) => { let i = 0; while (i < tr.length - 2 && tr[i + 1][2] < d) i++; const a = tr[i], b = tr[i + 1], k = clamp((d - a[2]) / ((b[2] - a[2]) || 1), 0, 1); out.set(lerp(a[0], b[0], k), 0, lerp(a[1], b[1], k)); return i; };
    const i = at(J.D - J.gap, _rv); at(J.D - J.gap + 4, _rw); const x = _rv.x, z = _rv.z;
    if (Math.hypot(_rw.x - x, _rw.z - z) > 0.5) J.yaw = approachAngle(J.yaw, Math.atan2(_rw.z - z, _rw.x - x), dt * 0.9);
    if (i > 2) tr.splice(0, i - 2);
    const o = J.t.obj, c = Math.cos(J.yaw), s = Math.sin(J.yaw), f = groundH(x + c * 2.5, z + s * 2.5), bk = groundH(x - c * 2.5, z - s * 2.5);
    o.position.set(x, groundH(x, z), z); o.rotation.set(0, -J.yaw, Math.atan2(f - bk, 5), 'YZX');
    if (J.t.u) J.t.u.yaw = J.yaw;
  },
  /* what it came for knocked out (on the way there or on the cable): the job goes on for its wreck, claimed as one, so that a lost
     M88 lets it go (release); left claimed, it never sank and was never come for again */
  toWreck(J) {
    const t = J.t; if (!t.u || (t.u.alive && !t.u.dead)) return;
    const w = WRECKS.list.find(w => w.obj === t.u.obj); if (!w) return;
    t.u.towed = null; t.u = null; t.w = w; w.tow = J; w.keep = true;
  },
  /* its M88 lost: what it came for is left where it is (a wreck sinks after all) */
  release(J) {
    const t = J.t; if (t.w) { t.w.tow = null; t.w.keep = false; t.w.y0 = t.obj.position.y; }
    if (t.u) t.u.towed = null;
  },
  /* home: both taken away, out of sight */
  home(J) {
    const t = J.t; J.v.remove();
    if (t.u && t.u.alive) t.u.remove();
    const i = WRECKS.list.findIndex(w => w.obj === t.obj); if (i >= 0) WRECKS.list.splice(i, 1);
    scene.remove(t.obj); DAMAGED.drop(t.u || t.obj.userData.veh || {});
  }
};
