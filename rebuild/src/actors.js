import {
  glove,
  startMotion,
  poseBot,
  turnBot,
  giveSpace,
  travel,
  startle,
} from "./bot-motion.js";
import { uniform, settleKit } from "./uniform.js";
import { headwear, outfit } from "./wardrobe.js";
import { insidePlan } from "./floorplans.js";
import { dress, followBody } from "./drape.js";
import {
  fitCharacter,
  releaseCharacter,
  selectCharacterDetail,
} from "./cast.js";
import { characterSurface } from "./infection.js";
import { loseBalance, recover } from "./recovery.js";
import { findOpponent } from "./match.js";
import {
  traceActor,
  impulseActor,
  resetPose,
  capturePose,
  updateBalance,
} from "./dynamics.js";

import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hands } from "./hands.js";
import { angleDelta, clamp, route, damp } from "./math.js";
import {
  NoiseField,
  newAwareness,
  seesPlayer,
  updateAwareness,
} from "./awareness.js";
import {
  rotateBoneWorld,
  facialPerformance,
  lookAtPlayer,
  reactionPose,
  beginCollapse,
  collapsePose,
} from "./character-performance.js";
// Seat the auditor’s
// spectacles against the neutral eye line before the mixer starts.
const rim = new THREE.TorusGeometry(1, 0.079, 5, 24);
const bar = new THREE.BoxGeometry();
function dressContact(a, id) {
  const dye = {
    motel: "#cc948e",
    diner: "#b3c5be",
    storage: "#d9b789",
    chapel: "#635962",
    studio: "#928090",
    pool: "#88b9d3",
    clinic: "#8bd5cb",
    market: "#c5cbb8",
    press: "#686a78",
    wash: "#96a08d",
    flat: "#c2b19c",
  }[id];
  a.beard =
    id === "press" ? 0.95 : id === "pool" ? 0.88 : id === "wash" ? 0.45 : 0;
  a.visual.traverse((n) => {
    if (n.material?.name !== "Fabric" || !dye) return;
    // The fabric atlas also includes bare skin. Exclude the forearms,
    // hands and neck from the uniform dye using the fitted bone weights.
    const g = n.geometry;
    if (!g.hasAttribute("garment")) {
      const { position, skinIndex, skinWeight } = g.attributes;
      const mask = new THREE.BufferAttribute(
        new Float32Array(position.count),
        1,
      );
      const exposed = n.skeleton.bones.map((b) =>
        /hand|lowerarm|finger|neck|head|thumb|index|pinky|middle|ring/.test(
          b.name,
        ),
      );
      for (let i = 0; i < position.count; i++) {
        let skin = 0;
        for (let k = 0; k < 4; k++)
          if (exposed[skinIndex.getComponent(i, k)])
            skin += skinWeight.getComponent(i, k);
        mask.setX(i, 1 - THREE.MathUtils.smoothstep(skin, 0.24, 0.72));
      }
      g.setAttribute("garment", mask);
    }
    // Markings are cut in the same neutral coordinates as the fabric. They
    // follow the shoulders and shirt folds through the full talk animation.
    if (!g.hasAttribute("cut")) return;
    n.material.customProgramCacheKey = () => "uniform-fabric";
    n.material.onBeforeCompile = (shader) => {
      shader.uniforms.job = {
        value: {
          flat: 0,
          market: 1,
          wash: 2,
          clinic: 3,
          press: 4,
          motel: 1,
          diner: 2,
          storage: 0,
          chapel: 4,
          studio: 4,
          pool: 1,
        }[id],
      };
      shader.uniforms.dye = { value: new THREE.Color(dye) };
      shader.vertexShader =
        "attribute float garment; attribute vec3 cut; varying vec3 seam; varying float clothMask;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nclothMask=garment; seam=cut;",
        );
      shader.fragmentShader =
        "uniform vec3 dye; uniform int job; varying vec3 seam; varying float clothMask;\n" +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          vec3 dyed=diffuseColor.rgb*dye;
          float warp=dot(diffuseColor.rgb,vec3(.31,.57,.12));
          float front=smoothstep(-.04,.014,seam.z);
          float x=abs(seam.x), y=seam.y+.016*sin(seam.x*12.);
          float coat=1.-smoothstep(.636,.65,y);
          if(job==0){
            float stripe=1.-smoothstep(.018,.022,min(abs(y-.48),abs(y-.55)));
            float band=1.-smoothstep(.016,.022,abs(x-.121));
            float tape=max(stripe,band*(1.-smoothstep(.46,.47,y)));
            dyed=mix(dyed,vec3(1.,.94,.76)*(.19+warp*.65),tape*coat);
          }else if(job==2){
            float bib=(1.-smoothstep(.146,.15,x))*smoothstep(.302,.307,y);
            float apron=max(bib,1.-smoothstep(.01,.013,abs(x-.097)))*front*(1.-smoothstep(.756,.767,y));
            float edge=1.-smoothstep(.002,.004,abs(y-.414));
            dyed=mix(dyed,vec3(.49,.61,.62)*(.045+warp*.38+edge*.07),apron);
          }else if(job==1||job==3){
            if(job==3)dyed=mix(dyed,vec3(.24,.69,.67)*warp,coat);
            vec2 uv=seam.xy-vec2(.089,.356);
            uv.y+=uv.x*.088;
            float tag=(1.-smoothstep(.043,.047,abs(uv.x)))*(1.-smoothstep(.017,.02,abs(uv.y)))*front;
            float rule=1.-smoothstep(.001,.003,abs(uv.y-.004));
            vec3 enamel=uv.y<-.01?vec3(.52,.096,.034):vec3(.69,.68,.56)*(1.-rule*.78);
            dyed=mix(dyed,enamel*(.39+warp),tag);
          }else{
            float tie=1.-smoothstep(.021,.024,abs(x-.004*sin(y*17.))+.048*abs(y-.52));
            dyed=mix(dyed,vec3(.092,.051,.056)*(warp+.17),tie*front*coat);
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,dyed,clothMask);`,
        );
    };
  });
  headwear(a, id);
  if (id !== "press" || !a.head) return;
  const frame = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({
    color: "#302923",
    metalness: 0.55,
    roughness: 0.36,
  });
  metal.userData.actorOwned = true;
  const part = (geo, x, y, z, w, h, d) => {
    const o = new THREE.Mesh(geo, metal);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    frame.add(o);
  };
  frame.position
    .copy(a.bones.get("face_LEye").getWorldPosition(new THREE.Vector3()))
    .lerp(a.bones.get("face_REye").getWorldPosition(new THREE.Vector3()), 0.5);
  for (const side of [-1, 1]) {
    part(rim, side * 0.032, -0.002, 0.033, 0.026, 0.019, 0.021);
    part(bar, side * 0.062, 0.004, -0.016, 0.004, 0.004, 0.102);
    part(bar, side * 0.033, 0.012, 0.033, 0.059, 0.004, 0.003);
  }
  part(bar, 0, 0.004, 0.034, 0.016, 0.004, 0.004);
  a.head.attach(frame);
}
// Measure a pristine, unposed clone once per loaded template. Repeating the
// full CPU skin walk for each member of a wave stalls the first frame.
const bindBounds = new WeakMap();
export class Actors {
  constructor(scene, library, world, sound) {
    this.scene = scene;
    this.library = library;
    this.world = world;
    this.sound = sound;
    this.list = [];
    this.ray = new THREE.Raycaster();
    this.nextId = 1;
    this.hearing = new NoiseField();
    // Soft local contact under the walk cycle, including unshadowed lamps.
    this.shade = new THREE.PlaneGeometry(0.87, 0.59);
    this.shadeMaterial = new THREE.ShaderMaterial({
      vertexShader:
        "varying vec2 at; void main(){ at=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader:
        "varying vec2 at; void main(){ gl_FragColor=vec4(0.,0.,0.,.63*(1.-smoothstep(.04,.5,length(at)))); }",
      transparent: true,
      depthWrite: false,
    });
  }
  clear() {
    this.list.forEach((a) => this.dispose(a));
    this.list = [];
    this.hearing.clear();
  }
  noise(kind, origin, owner = null) {
    return this.hearing.emit(kind, origin, owner);
  }
  dispose(a) {
    releaseCharacter(a);
    a.root.removeFromParent();
    const owned = new Set();
    if (a.flash) {
      owned.add(a.flash.geometry);
      owned.add(a.flash.material);
    }
    a.root.traverse((n) => {
      if (n.skeleton) owned.add(n.skeleton);
      if (n.isMesh)
        for (const m of [].concat(n.material))
          if (m.userData.actorOwned) owned.add(m);
    });
    owned.forEach((m) => m.dispose());
  }
  add(kind, pos, name = "", variant = "resident", slot = 0) {
    const source = this.library.models[variant] ?? this.library.models.resident;
    const visual = clone(source.scene),
      root = new THREE.Group();
    let box = bindBounds.get(source.scene);
    if (!box) {
      visual.updateMatrixWorld(true);
      visual.traverse((n) => {
        if (n.isSkinnedMesh) n.computeBoundingBox();
      });
      box = new THREE.Box3().setFromObject(visual);
      bindBounds.set(source.scene, box);
    }
    const height = box.max.y - box.min.y;
    const stature =
      variant === "female"
        ? 1.69
        : variant === "worker"
          ? 1.83
          : variant === "contact"
            ? 1.8
            : 1.76;
    visual.scale.multiplyScalar(stature / height);
    visual.position.y -= box.min.y * (stature / height);
    root.add(visual);
    root.position.copy(pos);
    this.scene.add(root);
    const mixer = new THREE.AnimationMixer(visual);
    const bank = this.library.models.motion?.animations ?? source.animations;
    const clips = Object.fromEntries(
      bank.map((c) => [c.name, mixer.clipAction(c)]),
    );
    const initial =
      variant === "female" && clips.femaleIdle ? "femaleIdle" : "idle";
    clips[initial]?.play();
    const actor = {
      id: this.nextId++,
      slot,
      kind,
      name,
      root,
      visual,
      variant,
      stature,
      fear: 0,
      lookYaw: 0,
      lookPitch: 0,
      swing: null,
      pos: root.position,
      hp: kind === "infected" ? 100 : 120,
      dead: false,
      mixer,
      clips,
      action: initial,
      head: null,
      neck: null,
      stagger: 0,
      attack: 1.3,
      phase: Math.random() * 10,
      shuffle: Math.random() * 6,
      bones: new Map(),
      faces: [],
      path: [],
      repath: 0,
      speed: kind === "infected" ? 0.85 : 1.35,
      voiceTimer: 1.2 + (this.nextId % 5) * 0.71,
      ticTimer: 2.8 + (this.nextId % 4) * 1.1,
      tic: 0,
      stepDistance: 0,
      awareness: kind === "infected" ? newAwareness(pos) : null,
      doorWait: 0,
    };
    root.traverse((n) => {
      if (n.isBone) actor.bones.set(n.name, n);
      if (n.morphTargetDictionary) actor.faces.push(n);
      if (n.isBone && n.name === "head") actor.head = n;
      if (n.isBone && n.name === "neck_01") actor.neck = n;
      if (n.isMesh) {
        n.frustumCulled = false;
        n.material = [].concat(n.material).map((m) => {
          const copy = m.clone();
          copy.userData.actorOwned = true;
          if (kind === "infected") {
            // Only replace maps authored for this rig's UV transform.
            const maps = this.library.infected?.[variant];
            if (m.name === "Face" && maps) copy.map = maps.head;
            if (m.name === "Fabric" && maps) copy.map = maps.body;
            if (m.name === "Face") copy.roughness = 0.88;
          }
          return copy;
        });
        if (n.material.length === 1) n.material = n.material[0];
      }
    });
    root.updateMatrixWorld(true);
    fitCharacter(
      actor,
      this.world.siteId,
      this.library.portraits,
      this.library,
    );
    if (kind === "contact") dressContact(actor, this.world.siteId);
    if (this.world.plan && actor.faceIndex !== undefined) {
      const h = 1 + 0.041 * Math.sin(2.07 * actor.faceIndex);
      actor.stature *= h;
      visual.scale.multiplyScalar(h);
      visual.position.y *= h;
      root.updateMatrixWorld(true);
    }
    if (kind === "bot") {
      uniform(actor, slot);
      startMotion(actor);
    } else outfit(actor, this.world.siteId);
    characterSurface(actor);
    dress(actor);
    // A conservative envelope for the whole animated body, expressed in each
    // bind space. Three's default skinned bounds capture just one pose.
    const standing = new THREE.Sphere(
      pos.clone().add(new THREE.Vector3(0, 0.98, 0)),
      1.37,
    );
    actor.bounds = [];
    visual.traverse((n) => {
      if (!n.isSkinnedMesh) return;
      n.boundingSphere = standing
        .clone()
        .applyMatrix4(n.matrixWorld.clone().invert());
      n.frustumCulled = true;
      actor.bounds.push(n);
    });
    if (actor.head)
      actor.lookAxis = new THREE.Vector3(0, 0, 1).applyQuaternion(
        actor.head.getWorldQuaternion(new THREE.Quaternion()).invert(),
      );
    // Offset clip clocks: crowds do not breathe, gesture or step in unison.
    if (clips[initial])
      clips[initial].time = actor.phase % clips[initial].getClip().duration;

    if (kind === "bot") {
      const gun = this.library.models["carbine"].scene.clone(true),
        bounds = new THREE.Box3().setFromObject(gun),
        size = bounds.getSize(new THREE.Vector3()),
        center = bounds.getCenter(new THREE.Vector3()),
        scale = 0.64 / Math.max(size.x, size.y, size.z),
        grip = new THREE.Group();
      gun.scale.multiplyScalar(scale);
      gun.position.addScaledVector(center, -scale);
      grip.add(gun);
      grip.rotation.y = Math.PI;
      actor.handholds = [
        gun.getObjectByName("GripR"),
        gun.getObjectByName("GripL"),
      ];
      grip.position.set(-0.024, stature * 0.735, 0.302);
      root.add(grip);
      actor.gear = grip;
      actor.speed = 1.62;
      actor.attack = 1.6 + Math.random() * 0.8;
      actor.flash = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.043),
        new THREE.MeshBasicMaterial({ color: 0xffd084 }),
      );
      actor.flash.position.set(0, 0.046, -0.326);
      actor.flash.visible = false;
      grip.add(actor.flash);
    }
    if (this.world.mode) {
      actor.shadow = new THREE.Mesh(this.shade, this.shadeMaterial);
      actor.shadow.rotation.x = -Math.PI / 2;
      actor.shadow.position.y = 0.024;
      actor.shadow.raycast = () => {};
      root.add(actor.shadow);
    }
    this.list.push(actor);
    return actor;
  }
  action(a, name) {
    if (a.action === name || !a.clips?.[name]) return;
    const old = a.clips[a.action],
      next = a.clips[name];
    const stride = /^(walk|femaleWalk|back|infected|stumble)$/;
    const walking = stride.test(name),
      blend = walking ? 0.157 : 0.262;
    if (old && stride.test(a.action))
      a.gait = old.time / old.getClip().duration;
    old?.fadeOut(blend);
    next.reset();
    if (walking)
      next.time = (a.gait ?? (a.id * 0.381) % 1) * next.getClip().duration;
    else if (name === "talk")
      next.time =
        ((a.id * 0.27 + a.phase * 0.103) % 1) * next.getClip().duration;
    next.fadeIn(blend).play();
    a.action = name;
    if (name === "fall") {
      a.clips[name].setLoop(THREE.LoopOnce);
      a.clips[name].clampWhenFinished = true;
    }
  }
  hit(
    a,
    damage,
    point,
    direction,
    zone = point?.y - a.pos.y > 1.4 ? "head" : "chest",
    force = 1,
  ) {
    if (a.dead) return false;
    a.hp -= damage;
    startle(a, zone, force);
    a.impact = { head: zone === "head", zone };
    a.stagger = zone.startsWith("leg") ? 0.49 : zone === "head" ? 0.45 : 0.33;
    impulseActor(a, point ?? a.pos, direction, zone, force, this.world);
    a.swing = null;
    if (a.kind === "infected") {
      loseBalance(a, zone, force);
      const kind = a.hp <= 0 ? "death" : "hurt";
      this.sound.creature?.(kind, a);
      a.vocal = { time: 0, duration: kind === "death" ? 0.85 : 0.34 };
      a.voiceTimer = 2.5;
      a.tic = a.waitToMove = a.hesitation = 0;
      // Being struck alerts this person to the incoming direction, not an unseen live position.
      if (a.awareness) {
        a.awareness.state = "investigate";
        a.awareness.target = {
          x: a.pos.x - direction.x * 3,
          z: a.pos.z - direction.z * 3,
        };
        a.awareness.remaining = 10;
        a.awareness.reaction = 0;
        a.repath = 0;
      }
    }
    if (a.hp <= 0) {
      a.dead = true;
      // Pelvis motion leaves the standing envelope during an articulated fall.
      for (const n of a.bounds ?? []) n.frustumCulled = false;
      if (a.shadow) a.shadow.visible = false;
      beginCollapse(a, direction, this.world, point ?? a.pos, force);
      if (!a.collapse) this.action(a, "fall");
    }
    return true;
  }
  lineOfSight(a, target) {
    const origin = a.pos.clone().add(new THREE.Vector3(0, 1.3, 0)),
      delta = target.clone().sub(origin),
      distance = delta.length();
    this.ray.set(origin, delta.normalize());
    const hit = this.ray.intersectObjects(this.world.root.children, true)[0];
    return !hit || hit.distance > distance - 0.35;
  }
  pathTo(a, goal) {
    const cell = 0.4,
      toGrid = (p) => ({
        x: Math.round(p.x / cell),
        z: Math.round(p.z / cell),
      }),
      grid = (x, z) =>
        (this.world.plan
          ? insidePlan(this.world.plan, x * cell, z * cell)
          : Math.abs(x * cell) < 5.4 && z * cell > -9.7) &&
        z * cell < 9 &&
        !(
          this.world.navigationBlocked?.(x * cell, z * cell, 0.23) ??
          this.world.blocked(x * cell, z * cell, 0.23)
        );
    const nearest = (p, from) => {
      const at = toGrid(p);
      if (grid(at.x, at.z)) return at;
      let best = null,
        score = Infinity;
      for (let r = 1; r <= 3; r++) {
        for (let i = -r; i <= r; i++)
          for (let j = -r; j <= r; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
            const x = at.x + i,
              z = at.z + j;
            if (!grid(x, z)) continue;
            const cost =
              Math.hypot(x * cell - p.x, z * cell - p.z) +
              0.51 * Math.hypot(x * cell - from.x, z * cell - from.z);
            if (cost < score) {
              best = { x, z };
              score = cost;
            }
          }
        if (best && r >= 2) return best;
      }
      return best ?? at;
    };
    // A solid objective can sit flush against a wall. End the search on
    // the first reachable side, never on a disconnected patch behind it.
    const end = toGrid(goal),
      start = nearest(a.pos, goal);
    const points =
      this.world.plan && !grid(end.x, end.z)
        ? route(grid, start, end, 2)
        : route(grid, start, nearest(goal, a.pos));
    return points
      .slice(1)
      .map((p) => new THREE.Vector3(p.x * cell, 0, p.z * cell));
  }
  update(
    dt,
    player,
    {
      paused = false,
      active = true,
      drawn = false,
      mode = "contracts",
      onAttack = () => {},
      playerAlive = true,
      onScore = () => {},
    } = {},
  ) {
    if (paused) return;
    this.hearing.update(dt);
    for (const a of this.list) {
      a.playerDistanceSq = player.distanceToSquared(a.pos);
      selectCharacterDetail(a, a.playerDistanceSq);
      if (!a.dead) {
        resetPose(a);
        a.mixer.update(dt);
        capturePose(a);
      }
      a.phase += dt;
      if (a.vocal) {
        a.vocal.time += dt;
        if (a.vocal.time >= a.vocal.duration) a.vocal = null;
      }
      facialPerformance(a, dt);
      if (a.dead) {
        collapsePose(a, dt, this.sound);
        followBody(a, dt);
        const body = a.collapse?.body;
        if (a.clothing && !body?.culled) settleKit(a, dt, this.world);
        if (body?.asleep && !body.culled) {
          for (const n of a.bounds ?? []) {
            n.boundingBox.getBoundingSphere(n.boundingSphere);
            n.boundingSphere.radius *= 1.08;
            n.frustumCulled = true;
          }
          body.culled = true;
        }
        if (body?.thud && !body.sounded) {
          body.sounded = true;
          this.sound.surface?.("body", body.thud);
        }
        continue;
      }
      a.stagger = Math.max(0, a.stagger - dt);
      a.attack -= dt;
      let focus = player;
      if (mode === "bots" && a.kind === "bot") {
        a.scan = (a.scan ?? 0) - dt;
        if (
          a.scan <= 0 ||
          a.rival?.dead ||
          (!playerAlive && a.rival?.pos === player)
        ) {
          const prior = a.rival;
          a.rival = findOpponent(
            a,
            this.list,
            playerAlive ? player : null,
            this.world,
          );
          if (a.rival?.pos !== prior?.pos) {
            a.attack = Math.max(a.attack, 0.41);
            a.repath = 0;
            a.path = [];
          }
          a.scan = 0.24;
        }
        a.flashTime = Math.max(0, (a.flashTime ?? 0) - dt);
        if (a.flash) a.flash.visible = a.flashTime > 0;
        if (a.rival) focus = a.rival.pos;
      }
      const delta = focus.clone().sub(a.pos),
        distance = Math.hypot(delta.x, delta.z);
      const hostile = a.kind === "infected" || a.kind === "bot";
      let target = focus,
        pursuit = hostile && active;
      const bot = a.motion;
      const seen =
        bot &&
        a.rival &&
        active &&
        distance < 8.4 &&
        this.world.sightClear(a.pos, focus);
      let travelled = false;
      if (a.awareness) {
        const brain = a.awareness;
        const previous = brain.state;
        if (active) {
          const clear =
            this.world.sightClear?.(a.pos, player) ??
            this.lineOfSight(a, player.clone().setY(player.y + 1.4));
          updateAwareness(brain, dt, {
            position: a.pos,
            heading: a.root.rotation.y,
            player,
            visible: seesPlayer(
              a.pos,
              a.root.rotation.y,
              player,
              clear,
              brain.state === "chase",
            ),
            events: this.hearing.events,
            owner: a.id,
            transmission: (from, to) =>
              this.world.soundTransmission?.(from, to) ?? 1,
          });
        }
        if (brain.state !== previous) {
          a.repath = 0;
          a.path = [];
          if (previous === "idle" && brain.state !== "idle") {
            // Turn toward the disturbance first. Only the first distant
            // encounter gets a long pause. A close threat interrupts it.
            a.waitToMove = a.hesitation ?? 0;
            a.hesitation = 0;
            if (a.waitToMove < 1) {
              this.sound.creature?.(
                "call",
                a,
                !(
                  this.world.sightClear?.(a.pos, player) ??
                  this.lineOfSight(a, player.clone().setY(player.y + 1.4))
                ),
              );
              a.vocal = { time: 0, duration: 1.22 };
              a.voiceTimer = 4.5;
            }
          }
        }
        target = brain.target
          ? new THREE.Vector3(
              brain.target.x,
              this.world.ground?.(brain.target.x, brain.target.z) ?? 0,
              brain.target.z,
            )
          : null;
        a.waitToMove =
          distance < 1.68 ? 0 : Math.max(0, (a.waitToMove ?? 0) - dt);
        pursuit =
          a.waitToMove <= 0 &&
          active &&
          !!target &&
          ["chase", "investigate"].includes(brain.state) &&
          brain.reaction <= 0;
      }
      if (a.kind === "infected") {
        a.lunge = damp(
          a.lunge ?? 0,
          active && a.awareness?.visible && !a.stagger
            ? clamp((4.35 - distance) / 2.7, 0, 1)
            : 0,
          6,
          dt,
        );
        a.tic = Math.max(0, a.tic - dt);
        a.ticTimer -= dt;
        if (
          active &&
          a.ticTimer <= 0 &&
          distance > 1.6 &&
          !a.stagger &&
          !a.swing
        ) {
          a.tic = 0.42;
          a.ticTimer = 3.5 + ((a.id * 1.73 + a.phase) % 3.7);
        }
        a.voiceTimer -= dt;
        if (distance < 11 && a.voiceTimer <= 0 && !a.swing && !a.stagger) {
          const blocked = !this.lineOfSight(
            a,
            player.clone().setY(player.y + 1.4),
          );
          const kind =
            (a.id + Math.floor(a.phase)) % 3 === 0 ? "call" : "breath";
          this.sound.creature?.(kind, a, blocked);
          a.vocal = { time: 0, duration: kind === "call" ? 1.22 : 0.92 };
          a.voiceTimer = 3.8 + ((a.id * 1.37 + a.phase) % 4.3);
        }
      }
      const before = a.pos.clone();
      let retreating = false,
        facing = a.awareness
          ? target
            ? Math.atan2(target.x - a.pos.x, target.z - a.pos.z)
            : a.awareness.heading + Math.sin(a.phase * 0.32 + a.id) * 0.04
          : Math.atan2(delta.x, delta.z);
      if (a.awareness?.state === "search")
        facing =
          a.awareness.heading + Math.sin(a.awareness.searchTime * 1.2) * 0.95;
      a.fear = damp(
        a.fear ?? 0,
        !hostile && drawn && distance < 3.2 ? 1 : 0,
        3,
        dt,
      );
      if (hostile && active && (!bot || a.rival)) {
        if (a.kind === "infected" && a.swing) {
          a.swing.time += dt;
          if (!a.swing.struck && a.swing.time >= 0.34) {
            a.swing.struck = true;
            if (
              distance < 1.45 &&
              Math.abs(player.y - a.pos.y) < 0.85 &&
              this.lineOfSight(a, player.clone().setY(player.y + 1.25))
            ) {
              onAttack(a, 15);
            }
          }
          if (a.swing.time > 0.78) {
            a.swing = null;
            a.attack = 1.05;
          }
        } else if (
          distance < 1.12 &&
          Math.abs(player.y - a.pos.y) < 0.85 &&
          a.kind === "infected" &&
          (!a.awareness || a.awareness.visible) &&
          this.lineOfSight(a, player.clone().setY(player.y + 1.25))
        ) {
          if (a.attack <= 0 && !a.stagger) {
            a.swing = { time: 0, struck: false };
            this.sound.creature?.("attack", a);
            a.vocal = { time: 0, duration: 0.47 };
            a.voiceTimer = 2.8;
          }
        } else if (
          a.kind === "bot" &&
          !a.stagger &&
          distance < 8.4 &&
          (bot
            ? seen
            : (this.world.sightClear?.(a.pos, focus) ??
              this.lineOfSight(a, focus.clone().setY(1.2))))
        ) {
          if (bot) {
            giveSpace(a, dt, this.world, delta, distance);
            travelled = true;
          }
          if (
            a.attack <= 0 &&
            (mode !== "bots" ||
              Math.abs(angleDelta(a.root.rotation.y, facing)) < 0.38)
          ) {
            a.attack = 0.64 + Math.random() * 0.52;
            a.flashTime = 0.07;
            if (a.flash) a.flash.visible = true;
            this.sound.surface?.("bot", a.pos.clone());
            if (mode !== "bots" || Math.random() < 0.8 - distance * 0.044) {
              if (a.rival?.kind === "bot") {
                const other = a.rival;
                this.hit(
                  other,
                  34,
                  other.pos.clone().setY(1.28),
                  delta.clone().normalize(),
                  "chest",
                  0.74,
                );
                if (other.dead) {
                  other.respawn = 2.5;
                  onScore(a.name, other.name);
                }
              } else onAttack(a, mode === "bots" ? 22 : 11);
            }
          }
        } else if (!a.stagger && pursuit) {
          a.repath -= dt;
          if (a.repath <= 0) {
            a.repath = 0.8 + Math.random() * 0.4;
            a.path = this.pathTo(a, target);
          }
          const goal =
              a.path[0] ?? (a.pos.distanceTo(target) < 0.65 ? target : a.pos),
            v = goal.clone().sub(a.pos).setY(0);
          if (v.length() < 0.23) a.path.shift();
          if (v.length() > 0.1) {
            v.normalize();
            let irregular = 1;
            if (a.kind === "infected") {
              const phase =
                a.phase * 4.6 + a.id + 0.51 * Math.sin(a.phase * 1.44);
              const drive =
                a.tic > 0.19
                  ? 0
                  : 0.78 +
                    0.18 * Math.sin(phase) +
                    0.09 * Math.cos(phase * 0.46);
              const turn = Math.abs(
                angleDelta(a.root.rotation.y, Math.atan2(v.x, v.z)),
              );
              a.drive = damp(
                a.drive ?? 0,
                drive * (1 - 0.61 * clamp(turn / 2, 0, 1)),
                drive ? 8 : 22,
                dt,
              );
              irregular = a.drive;
            }
            if (bot) {
              travel(a, dt, this.world, v.x * a.speed, v.z * a.speed);
              travelled = true;
            } else
              this.world.move(
                a.pos,
                v.x * a.speed * irregular * dt,
                v.z * a.speed * irregular * dt,
                0.22,
              );
            facing = Math.atan2(v.x, v.z);
          }
          if (
            v.length() > 0.1 &&
            before.distanceToSquared(a.pos) < (0.072 * dt) ** 2 &&
            !a.tic
          ) {
            const door = this.world.doors.find(
              (d) =>
                !d.open &&
                !d.locked &&
                Math.hypot(
                  d.x + Math.cos(d.base) * d.width * 0.5 - a.pos.x,
                  d.z - Math.sin(d.base) * d.width * 0.5 - a.pos.z,
                ) < 0.95,
            );
            if (door && a.kind === "infected") {
              a.doorWait += dt;
              if (a.doorWait > 1.15) {
                this.world.toggle(door, a.pos);
                this.noise(
                  "door",
                  {
                    x: door.x + Math.cos(door.base) * door.width * 0.5,
                    z: door.z - Math.sin(door.base) * door.width * 0.5,
                  },
                  a.id,
                );
                this.sound.creature?.("attack", a);
                a.doorWait = 0;
                a.repath = 0;
              }
            } else if (door) this.world.toggle(door, a.pos);
          } else a.doorWait = 0;
        }
      } else if (
        !hostile &&
        a.fear > 0.3 &&
        distance < 2.6 &&
        distance > 0.05
      ) {
        const away = delta
          .clone()
          .setY(0)
          .normalize()
          .multiplyScalar(-(a.kind === "contact" ? 0.35 : 0.56) * dt);
        this.world.move(a.pos, away.x, away.z, 0.22);
        retreating = true;
      }
      if (bot && !travelled) travel(a, dt, this.world, 0, 0);
      if (!pursuit || a.stagger) a.drive = 0;
      const actualSpeed = before.distanceTo(a.pos) / Math.max(0.001, dt),
        moved = actualSpeed > 0.025;
      if (a.kind === "infected" && moved && distance < 9) {
        a.stepDistance += before.distanceTo(a.pos);
        if (a.stepDistance > 0.68) {
          a.stepDistance %= 0.68;
          this.sound.creature?.(
            "step",
            a,
            !this.lineOfSight(a, player.clone().setY(player.y + 1.4)),
          );
        }
      }
      if (bot) {
        turnBot(a, facing, dt);
      } else if (!a.recovery)
        a.root.rotation.y +=
          angleDelta(a.root.rotation.y, facing) *
          (1 - Math.exp(-dt * (moved ? 6 : 2.2)));
      let action = moved
        ? retreating
          ? "back"
          : a.kind === "infected"
            ? (a.id ?? 0) % 3 === 0
              ? "stumble"
              : "infected"
            : a.variant === "female"
              ? "femaleWalk"
              : "walk"
        : a.speaking && a.fear < 0.3
          ? "talk"
          : a.kind === "infected"
            ? a.awareness?.state === "search"
              ? "listen"
              : (a.id + a.slot) % 3 === 0
                ? "cough"
                : a.variant === "female"
                  ? "femaleIdle"
                  : "idle"
            : a.fear > 0.3
              ? "nervous"
              : a.variant === "female"
                ? "femaleIdle"
                : "idle";
      if (bot) {
        // Boots have their own contacts. Keep the slower torso motion on side steps.
        action =
          moved && bot.stride > 0.59
            ? "walk"
            : a.variant === "female"
              ? "femaleIdle"
              : "idle";
      }
      if (!a.clips?.[action]) action = moved ? "walk" : "idle";
      this.action(a, action);
      const clip = a.clips?.[action];
      if (clip) {
        const reference =
          this.library.motionInfo?.find((m) => m.name === action)?.speed ??
          (a.kind === "infected" ? 0.8 : 1.15);
        const stride = clamp(actualSpeed / Math.max(0.3, reference), 0.35, 1.6);
        a.cadence = moved ? damp(a.cadence ?? stride, stride, 14, dt) : null;
        clip.setEffectiveTimeScale(
          moved
            ? a.cadence * (retreating ? -1 : 1)
            : a.kind === "infected"
              ? a.waitToMove > 0
                ? 0.045
                : a.awareness?.state === "idle"
                  ? 0.14 + 0.08 * Math.sin(a.phase * 0.56 + a.id)
                  : 0.65
              : 1,
        );
      }
      if (moved && !a.recovery && a.kind !== "bot" && !a.far) {
        const step = clip
          ? (clip.time / clip.getClip().duration) * Math.PI * 2
          : a.phase * 5;
        const load = Math.min(1, actualSpeed * 0.92);
        const uneven =
          a.kind === "infected" ? 0.024 * Math.sin(step + a.id) * load : 0;
        a.bones
          .get("spine_01")
          ?.rotateZ(0.019 * load * Math.sin(step) + uneven);
        a.bones
          .get("neck_01")
          ?.rotateZ(-0.015 * load * Math.sin(step - 0.34) - 0.48 * uneven);
      }
      if (!bot) followBody(a, dt, actualSpeed);
      reactionPose(a, dt);
      if (bot) {
        // Collision and separation finish before the stance is solved.
        updateBalance(a, dt, this.world, rotateBoneWorld);
        bot.facing = facing;
        bot.seen = seen;
        bot.focus = focus;
        continue;
      }
      if (!a.awareness || a.awareness.visible)
        lookAtPlayer(a, focus, distance, dt);
      else if (target) lookAtPlayer(a, target, a.pos.distanceTo(target), dt);
      updateBalance(a, dt, this.world, rotateBoneWorld);
      if (a.swing && a.bones?.size) {
        a.root.updateMatrixWorld(true);
        const rig = { root: a.root, bones: a.bones, aim: Hands.prototype.aim };
        const reach = Math.sin(Math.min(1, a.swing.time / 0.72) * Math.PI);
        for (const [side, x, y, z] of [
          ["r", -0.12, 1.13, 0.34],
          ["l", 0.12, 1.17, 0.56],
        ])
          Hands.prototype.solve.call(
            rig,
            side,
            a.root.localToWorld(
              new THREE.Vector3(x, y + reach * 0.22, z + reach * 0.24),
            ),
          );
      }
    }
    // Bodies occupy space, so a group cannot stack several faces in one place.
    for (let i = 0; i < this.list.length; i++)
      for (let j = i + 1; j < this.list.length; j++) {
        const a = this.list[i],
          b = this.list[j];
        if (a.dead || b.dead || Math.abs(a.pos.y - b.pos.y) > 0.9) continue;
        const dx = a.pos.x - b.pos.x,
          dz = a.pos.z - b.pos.z,
          d = Math.hypot(dx, dz);
        if (d >= 0.48 || d < 0.001) continue;
        const push = Math.min(0.09, (0.48 - d) * 0.5);
        this.world.move(a.pos, (dx / d) * push, (dz / d) * push, 0.22);
        this.world.move(b.pos, (-dx / d) * push, (-dz / d) * push, 0.22);
      }
    // Crowd separation must never squeeze the front row inside the wearer.
    for (const a of this.list) {
      if (a.dead) continue;
      const dx = a.pos.x - player.x,
        dz = a.pos.z - player.z;
      const d = Math.hypot(dx, dz);
      const minimum = a.kind === "infected" ? 0.98 : 0.62;
      if (d < minimum && d > 0.001 && Math.abs(a.pos.y - player.y) < 0.9)
        this.world.move(
          a.pos,
          (dx / d) * (minimum - d),
          (dz / d) * (minimum - d),
          0.22,
        );
      if (a.motion) this.poseOpponent(a, dt, active);
      if (a.recovery) recover(a, dt, this.world, rotateBoneWorld, this.sound);
    }
  }

  poseOpponent(a, dt, active) {
    const bot = a.motion,
      { facing, seen, focus } = bot;
    const distance = a.pos.distanceTo(focus);
    poseBot(a, dt, this.world, this.sound, distance, facing, seen);
    const watch = active && !seen ? a.path[0] : focus;
    if (watch) lookAtPlayer(a, watch, a.pos.distanceTo(watch), dt);

    const shoulder = a.bones
      .get("neck_01")
      .getWorldPosition(new THREE.Vector3());
    a.gear.position
      .copy(a.root.worldToLocal(shoulder))
      .add(new THREE.Vector3(-0.024, -0.13, 0.294 - (a.flashTime ?? 0) * 0.51));
    a.gear.rotation.x =
      -(a.flashTime ?? 0) * 1.3 +
      0.013 * bot.breath +
      0.23 * (1 - bot.ready) +
      0.28 * bot.flinch;
    a.gear.rotation.z =
      0.074 * bot.side + 0.21 * bot.twist.x + 0.028 * bot.shift;
    a.gear.rotation.y =
      Math.PI +
      clamp(angleDelta(a.root.rotation.y, facing) * 0.31, -0.23, 0.23) +
      0.055 * bot.twist.x;

    for (const [side, x, y, z] of [
      ["r", -0.12, 1.13, 0.34],
      ["l", 0.12, 1.17, 0.56],
    ]) {
      const goal =
        a.handholds?.[side === "r" ? 0 : 1]
          ?.getWorldPosition(new THREE.Vector3())
          .add(
            new THREE.Vector3(
              side === "r" ? -0.035 : 0.032,
              -0.035,
              -0.025,
            ).applyQuaternion(a.root.quaternion),
          ) ?? a.root.localToWorld(new THREE.Vector3(x, y, z));
      glove(a, side, goal);
    }
    followBody(a, dt, bot.speed);
    settleKit(a, dt, this.world);
  }

  rayHit(origin, direction, limit = 40) {
    let best = null;
    for (const a of this.list) {
      const hit = traceActor(a, origin, direction, best?.distance ?? limit);
      if (hit) best = hit;
    }
    return best;
  }
}
