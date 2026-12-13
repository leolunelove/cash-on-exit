import {
  returnRoute,
  returnObjective,
  updateReturn,
  rollOut,
} from "./extraction.js";
import { Headlight } from "./headlight.js";
import { updateReflections } from "./practicals.js";
import { loosen, refit, detached, animateBoards } from "./barricades.js";
import { FrameBudget } from "./performance.js";
import { RoomTone, dustField } from "./atmosphere.js";
import { Match, roster } from "./match.js";
import { Impacts, visibleHit } from "./impacts.js";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ExposureMeter, createBodycam } from "./bodycam.js";
import {
  callPager,
  fieldObjective,
  recordEvidence,
  unlockBlock,
  updateField,
} from "./field-work.js";
import { VisorFilm, coverage } from "./visor-film.js";
import { Dispatch, sample } from "./dispatch.js";
import { switchSupply } from "./field-equipment.js";
import { lensHalf, sourceFov } from "./optics.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { World } from "./world.js";
import { Library } from "./library.js";
import { Player } from "./camera.js";
import { Actors } from "./actors.js";
import { shotDirection } from "./shot-response.js";
import { Weapon } from "./weapon.js";

import { Utterance } from "./utterance.js";
import { Distractions } from "./distractions.js";
import { THROWABLES } from "./throw-physics.js";
import {
  Session,
  JOBS,
  readyForPickup,
  WEAPONS,
  loadProfile,
  saveProfile,
} from "./state.js";

import { sweepObject } from "./throw-physics.js";
import { clamp, angleDelta } from "./math.js";

const canvas = document.querySelector("#game"),
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#687780");
scene.fog = new THREE.FogExp2("#687780", 0.008);
const sky = new THREE.HemisphereLight("#b9c9dc", "#625548", 0.09);
scene.add(sky);
const streetFog = new THREE.Color();
const moon = new THREE.DirectionalLight("#d6e4f2", 1.8);
moon.position.set(-7, 10, 8);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, {
  left: -12,
  right: 12,
  top: 12,
  bottom: -12,
  near: 0.1,
  far: 40,
});
moon.shadow.normalBias = 0.025;
moon.shadow.bias = -0.0002;
scene.add(moon);
// The courtyard moon only sees roof and masonry in the enclosed arenas.
moon.shadow.autoUpdate = false;
const pmrem = new THREE.PMREMGenerator(renderer),
  environment = pmrem.fromScene(new RoomEnvironment(), 0.06);
scene.environment = environment.texture;
scene.environmentIntensity = 0.15;
pmrem.dispose();
const camera = new THREE.PerspectiveCamera(sourceFov(1), 1, 0.04, 80);
scene.add(camera);
const atmosphere = new RoomTone();
const dust = dustField();
scene.add(dust);
const budget = new FrameBudget();
const composer = new EffectComposer(renderer);
// The composer swaps its buffers. Both can receive the scene on the next
// frame, so each needs its own sampleable depth attachment.
for (const target of [composer.renderTarget1, composer.renderTarget2]) {
  target.depthTexture = new THREE.DepthTexture(target.width, target.height);
}
class SceneAO extends GTAOPass {
  render(renderer, write, read, ...args) {
    // Reconstruct normals from the opaque depth buffer. This also avoids
    // transparent glass, smoke and the shadow decals occluding the room.
    if (read.depthTexture !== this.depthTexture)
      this.setGBuffer(read.depthTexture);
    super.render(renderer, write, read, ...args);
  }
}
composer.addPass(new RenderPass(scene, camera));
// Contact occlusion grounds furniture and preserves the building's depth at rest.
const contactAO = new SceneAO(
  scene,
  camera,
  512,
  512,
  undefined,
  { radius: 0.4, thickness: 0.7, distanceFallOff: 0.7, scale: 1, samples: 8 },
  { radius: 5, samples: 8 },
);
contactAO.blendIntensity = 0.8;
composer.addPass(contactAO);
const meter = new ExposureMeter();
composer.addPass(meter);
const bloom = new UnrealBloomPass(
  new THREE.Vector2(512, 512),
  0.085,
  0.31,
  1.48,
);
composer.addPass(bloom);
const sensor = createBodycam();
composer.addPass(sensor);
const antialias = new ShaderPass(FXAAShader);
composer.addPass(antialias);
const library = new Library(),
  world = new World(scene, library),
  player = new Player(camera, world),
  keys = new Set();
let weapon,
  actors,
  distractions,
  game,
  ui,
  sound,
  trigger = false,
  aim = false,
  wasLocked = false,
  transitioning = false,
  elapsed = 0,
  last = performance.now(),
  hudTime = 0,
  buffered = 0,
  hitTime = 0,
  respawnTime = 0;
let captureWarned = false;
const ray = new THREE.Raycaster(),
  impacts = new Impacts(scene);
import { nightWatch } from "./night-watch.js";
import { Visor, danger } from "./visor.js";
const visor = new Visor();
const film = new VisorFilm(sensor.uniforms);
const headlight = new Headlight(camera);
const names = { bots: "BOT MATCH", zombies: "CLASSIC ZOMBIES" };
let assets,
  title,
  playing = false,
  prevTitle = 0;
function resize() {
  const w = Math.max(1, innerWidth),
    h = Math.max(1, innerHeight);
  budget.reset();
  const ratio = Math.min(
    title ? 1280 / w : Infinity,
    budget.ratio(w, h, devicePixelRatio),
  );
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
  const scale = 0.7 - budget.level * 0.05;
  contactAO.setSize(Math.ceil(w * ratio * scale), Math.ceil(h * ratio * scale));
  antialias.uniforms.resolution.value.set(
    1 / (w * renderer.getPixelRatio()),
    1 / (h * renderer.getPixelRatio()),
  );
  camera.aspect = w / h;
  camera.fov = sourceFov(camera.aspect);
  camera.updateProjectionMatrix();
  sensor.uniforms.uAspect.value = w / h;
  sensor.uniforms.uResolution.value.set(
    w * renderer.getPixelRatio(),
    h * renderer.getPixelRatio(),
  );
}
addEventListener("resize", () => {
  resize();
  title?.redraw?.();
});
resize();
function lockMouse() {
  if (document.pointerLockElement === canvas) {
    wasLocked = true;
    canvas.focus({ preventScroll: true });
    return;
  }
  try {
    canvas.requestPointerLock?.()?.catch(() => {
      if (!captureWarned) {
        captureWarned = true;
        ui.toast(
          "Mouse capture unavailable. Right-drag to look. Arrow keys also turn.",
          4,
        );
      }
    });
  } catch {}
  canvas.focus({ preventScroll: true });
}
function open(page) {
  if (page === "brief") game.offer ??= game.dispatch.next();
  if (page === "pause" && game.session.phase === "settled") page = "settled";
  if (ui.page === "dialogue" && page !== "dialogue") endConversation();
  keys.clear();
  trigger = aim = false;
  buffered = 0;
  ui.show(page, game);
  if (ui.paused) sound.listen(player.pos, player.viewYaw, true);
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}
function close(capture = true) {
  if (ui.page === "dialogue") endConversation();
  ui.close();
  ui.update(0, game);
  if (capture) lockMouse();
}
function endConversation() {
  sound.stopCharacters("dialogue");
  if (game.dialogueActor) {
    game.dialogueActor.speech = null;
    game.dialogueActor.engaged = game.dialogueActor.speaking = false;
  }
  game.utterance = null;
}
// Include hidden glove, prop and effect materials while the curtain is up.
// Compile against the compositor target, with the final number of lights.
function prepareScene() {
  world.update(0, player.pos, actors.list);
  moon.visible = world.mode === "site";
  const target = renderer.getRenderTarget();
  // Upload the glove maps before the first interaction.
  weapon.photoHands.root.traverse((n) => {
    if (n.isMesh && n.visible)
      for (const t of [
        n.material.map,
        n.material.normalMap,
        n.material.roughnessMap,
      ])
        if (t) renderer.initTexture(t);
  });
  renderer.setRenderTarget(composer.readBuffer);
  try {
    for (const group of [
      weapon.hands,
      weapon.pistolRig.root,
      weapon.gun,
      weapon.discharge.card,
      impacts.brass,
      impacts.pieces,
      impacts.spray.drops,
      impacts.spray.marks,
    ])
      renderer.compile(group, camera, scene);
  } finally {
    renderer.setRenderTarget(target);
  }
}
function fade(action) {
  if (transitioning) return;
  transitioning = true;
  keys.clear();
  trigger = aim = false;
  document.querySelector("#curtain").classList.add("on");
  setTimeout(() => {
    action();
    // Set the final light and shadow counts before the first covered
    // frame. Otherwise entering a site compiles two sets of PBR shaders.
    prepareScene();
    ui.update(0, game);
    setTimeout(() => {
      if (!ui.launching)
        document.querySelector("#curtain").classList.remove("on");
      transitioning = false;
    }, 100);
  }, 250);
}
function reset() {
  document.querySelector("#hud").hidden = false;
  sound.stopCharacters();
  scene.fog.color.set("#687780");
  scene.background.set("#485353");
  scene.fog.density = 0.008;
  distractions.clear();
  actors.clear();
  world.clear();
  impacts.reset();
  buffered = 0;
  respawnTime = 0;
  game.match = null;
  budget.reset();
  atmosphere.reset();
  visor.reset();
  film.reset();
  sensor.uniforms.uVisor.value = 0;
  sensor.uniforms.uLamp.value = 0;
  meter.exposure = meter.want = 1.25;
  meter.balance = meter.tint = 0;
  moon.shadow.needsUpdate = true;
  dust.visible = false;
  sensor.uniforms.uPulse.value = sensor.uniforms.uHurt.value = 0;
  game.recordTime = 0;
  game.failure = null;
  game.spawnPending = 0;
  game.spawnTimer = 0;
  game.interaction = null;
  game.briefed = false;
  game.contact = null;
  game.debtor = null;
  game.dialogueActor = null;
  game.dialogueFinal = false;
  game.utterance = null;
}
function safehouse(title = false) {
  reset();
  game.session = new Session();
  game.accepted = null;
  game.offer = null;
  player.place(world.safehouse());
  distractions.stock("safehouse");
  weapon.equip(game.profile.weapon);
  weapon.drawn = false;
  game.session.phase = "safehouse";
  headlight.reset(false);
  ui.close();
  if (title) open("start");
}
function depart() {
  if (!game.accepted) {
    ui.toast("Accept a contract at the desk first.");
    return;
  }
  close();
  sound.door();
  fade(() => {
    reset();
    game.session.begin(game.accepted);
    sound.prepareRoom(game.accepted.location);
    player.place(world.site(game.accepted));
    const street = world.street;
    scene.background.set(street.sky);
    moon.position.set(street.angle, 11, 7);
    moon.intensity = street.intensity;
    moon.color.set(street.moon);
    distractions.stock(game.accepted.location ?? "site");
    headlight.reset(false);
    weapon.equip(game.profile.weapon);
    weapon.drawn = false;
    weapon.stow(world.items.find((i) => i.id === "kit"));
    game.contact = actors.add(
      "contact",
      world.contactAt,
      game.accepted.contact,
      street.person,
    );
    const job = game.accepted;
    if (job.block) {
      for (const [index, [x, z, role]] of [
        [-2.82, -8.75, "female"],
        [-2.82, -4.97, "resident"],
      ].entries()) {
        const a = actors.add(
          "infected",
          new THREE.Vector3(x, 0, z),
          "Resident",
          role,
          index,
        );
        a.hesitation = 1.25;
        a.voiceTimer = 5 + index * 6;
        a.root.rotation.y = a.awareness.heading = 1.54;
      }
    }
    if (job.person)
      game.debtor = actors.add(
        "civilian",
        new THREE.Vector3(job.personAt[0], 0, job.personAt[1]),
        job.person,
        job.location === "press"
          ? "worker"
          : job.location === "diner"
            ? "female"
            : "resident",
      );
    for (const [i, [x, z]] of (job.spawns ?? []).entries()) {
      const person = actors.add(
        "infected",
        new THREE.Vector3(x, 0, z),
        "Infected",
        job.cast?.[i] ?? ["worker", "female", "resident"][i % 3],
        job.slots?.[i] ?? i,
      );
      person.root.rotation.y = person.awareness.heading = job.headings[i];
      person.hesitation = job.timing[i];
      person.voiceTimer = 3.2 + 4.78 * i;
    }
    sound.gear("fabric");
  });
}
function startTraining(mode) {
  if (!Object.hasOwn(names, mode)) return;
  close();
  fade(() => loadTraining(mode));
}
function loadTraining(mode) {
  reset();
  game.session.begin(JOBS[1], mode);
  sound.prepareRoom(mode === "bots" ? "bots" : "relay");
  game.session.phase = "training";
  if (mode === "bots") game.match = new Match();
  game.wave = 0;
  game.repairsThisWave = 0;
  game.nextWave = 3;
  game.points = 0;

  game.trainingTime = 0;
  player.place(world.arena(mode));
  scene.fog.color.set(mode === "zombies" ? "#354747" : "#566667");
  scene.fog.density = mode === "zombies" ? 0.024 : 0.013;
  game.trainingName = names[mode] + " / " + world.arenaName;
  distractions.stock("arena");
  game.exerciseEntry = player.pos.clone();
  headlight.reset(true);
  weapon.equip(mode === "bots" ? "carbine" : "pistol");
  weapon.drawn = true;
  game.session.ready = true;
  sound.gear("catch");
}
function speakerName(actor) {
  const names = {
    caretaker: "Marlon",
    manager: "Evan",
    attendant: "Idris",
    nurse: "Nina",
    auditor: "Arthur",
  };
  if (!actor.name.startsWith("The ")) return actor.name.replace(", ", " · ");
  return names[actor.identity] + " · " + actor.name.slice(4);
}
function conversation(actor, line, final, after) {
  sound.stopCharacters("dialogue");
  if (ui.page !== "dialogue") {
    game.resumeDrawn = weapon.drawn;
    weapon.holster();
  }
  game.dialogueActor = actor;
  game.speaker = actor === game.contact ? speakerName(actor) : actor.name;
  game.line = line;
  game.dialogueFinal = final;
  game.afterDialogue = after;
  game.utterance = new Utterance(line, game.speaker + ":" + actor.variant);
  actor.response = 0.35;
  open("dialogue");
}
function contactTalk() {
  const s = game.session,
    lines = s.job.lines,
    index = s.talking;
  conversation(game.contact, lines[index], index === lines.length - 1, () => {
    s.talking++;
    if (s.talking < lines.length) contactTalk();
    else {
      game.briefed = true;
      s.phase = "entry";
      close();
      if (
        (s.job.spawns || s.job.block) &&
        game.resumeDrawn &&
        !distractions.occupied
      )
        weapon.drawn = true;
    }
  });
}
function station(page) {
  open(page);
}
function action(a) {
  if (transitioning) return;
  sound.start();

  if (a === "close" || a === "resume") {
    close();
  }
  if (a === "title") fade(() => safehouse(true));
  if (a === "home") {
    lockMouse();
    fade(() => safehouse(false));
  }
  if (a === "deploy") {
    game.accepted = game.offer;
    depart();
  }
  if (a === "accept") {
    game.accepted = game.offer;
    close();
  }
  if (a === "next-contract") {
    game.offer = game.dispatch.next();
    open("brief");
  }
  if (a === "controls") {
    game.controlsFrom = ui.page;
    open("controls");
  }
  if (a === "back") open(game.controlsFrom === "start" ? "start" : "pause");
  if (a === "talk-next") {
    if (weapon.drawn) ui.toast("Holster your weapon to continue.", 2);
    else if (game.utterance && !game.utterance.finished) {
      game.utterance.finish();
      sound.stopCharacters("dialogue");
      if (game.dialogueActor) game.dialogueActor.response = 1;
    } else game.afterDialogue?.();
  }
  if (a === "retry") {
    if (game.session.mode === "contracts") {
      game.accepted = game.session.job;
      depart();
    } else startTraining(game.session.mode);
  }
  if (a.startsWith("train:")) startTraining(a.slice(6));
  if (a.startsWith("equip:")) {
    const id = a.slice(6),
      w = WEAPONS[id];
    if (!w) return;
    if (!game.profile.owned.includes(id)) {
      if (game.profile.cash < w.price) return;
      game.profile.cash -= w.price;
      game.profile.owned.push(id);
    }
    game.profile.weapon = id;
    saveProfile(game.profile);
    weapon.equip(id);
    weapon.drawn = false;
    open("kit");
  }
}
function objective() {
  const s = game.session;
  let text = "",
    hint = "",
    label =
      s.mode === "contracts" ? s.job.name : game.trainingName.split(" / ")[1];
  let destination;
  if (s.phase === "safehouse") {
    destination = game.accepted ? { x: 0, z: 4.05 } : { x: 0, z: -3.3 };
    label = game.accepted ? game.accepted.name : "Contract desk";
    text = game.accepted
      ? "Leave through the street door"
      : "Review your next job";
    hint = game.accepted ? "" : "WASD  MOVE    /    E  USE";
  } else if (s.phase === "arrival") {
    destination = !s.ready
      ? world.items.find((i) => i.id === "kit").pos
      : { x: world.street.park, z: 5.85 };
    text = !s.ready
      ? "Take your weapon from the van case"
      : !world.doors.find((d) => d.id === "van").open
        ? "Open the van’s rear doors"
        : "Step outside and meet your contact";
  } else if (s.phase === "contact") {
    destination = game.contact.pos;
    text = "Speak with " + s.job.contact;
  } else if (s.phase === "entry") {
    destination = { x: 0, z: 0 };
    text = "Enter the building";
  } else if (s.phase === "inside") {
    const ready = readyForPickup(s);
    const device = world.instruments[s.step];
    text = s.complete
      ? returnObjective(s.route, s)
      : device
        ? (s.job.checkpoints?.[s.step].label ?? s.job.objective)
        : ready
          ? s.job.objective
          : s.job.person
            ? s.job.find
            : `Clear the ${s.job.area} · ${s.kills} / ${s.job.spawns.length}`;
    const goal = s.complete
      ? s.route.destination
      : device
        ? device.pos
        : ready
          ? world.items.find((i) => i.id === s.job.item).pos
          : s.job.person
            ? game.debtor.pos
            : null;
    if (!goal || (s.job.id === "recover" && !s.complete))
      hint = "F HEADLIGHT · CTRL QUIET WALK";
    destination = goal;
    const field = fieldObjective(s, world);
    if (field) [text, destination] = field;
    if (s.hasFob && !s.recall && !s.complete) text += "  ·  T  Recall pager";
    if (s.complete) {
      label =
        (s.job.item
          ? s.extraction > 0.42
            ? "Case secured"
            : "Case recovered"
          : "Job complete") +
        "  /  " +
        s.job.name;
      if (!goal)
        hint = distractions.occupied
          ? "X  Set object down"
          : s.extraction
            ? "Release E to cancel"
            : "";
    }
  } else if (s.phase === "training") {
    if (s.mode === "bots") {
      const [leader, score] = game.match.table.filter(([n]) => n !== "You")[0];
      text = "You " + s.kills + "   /   " + leader + " " + score;
      hint = "First to " + game.match.limit + "   ·   1 2 3  Switch";
    } else {
      const count = actors.list.filter((a) => !a.dead).length;
      text =
        game.wave === 0
          ? "Listen at the windows"
          : "Wave " +
            game.wave +
            "   /   " +
            (count + game.spawnPending) +
            " left";
      hint = "Hold E at boards to rebuild";
    }
  }
  if (destination) {
    const dx = destination.x - player.pos.x,
      dz = destination.z - player.pos.z;
    const meters = Math.hypot(dx, dz),
      turn = angleDelta(player.viewYaw, Math.atan2(-dx, -dz));
    if (meters > 1.45 || Math.abs(turn) > 0.7) {
      const direction =
        Math.abs(turn) < 0.48
          ? "Ahead"
          : Math.abs(turn) > 2.55
            ? "Behind"
            : turn > 0
              ? "Left"
              : "Right";
      hint = direction + "  /  " + Math.max(1, Math.round(meters)) + " m";
    }
  }
  if (weapon.reach?.kind === "case") text = "Preparing equipment";
  if (
    game.interaction ||
    weapon.reach ||
    (s.mode === "zombies" && game.trainingTime > 7)
  )
    hint = "";
  return { label, text, hint };
}
function distance(p) {
  return Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
}
function finishTask(s, message) {
  s.complete = true;
  s.route = returnRoute(world, player.pos, actors.list);
  ui.toast(message + " Return to the van.", 2.1);
}
function offer() {
  const s = game.session,
    p = player.pos,
    front = player.forward,
    near = (pos, max = 1.8) => {
      const d = pos.clone().sub(p),
        n = Math.hypot(d.x, d.z);
      return (
        n < max && (n < 0.65 || (d.x * front.x + d.z * front.z) / n > 0.25)
      );
    };
  if (s.dead || ui.paused || transitioning) return null;
  if (
    ui.open ||
    weapon.swapTo ||
    (weapon.reach && weapon.reach.kind !== "board") ||
    distractions.busy
  )
    return null;
  if (s.phase === "safehouse") {
    for (const [id, x, z, label] of [
      ["brief", 0, -3.3, "Read contract"],
      ["kit", -2.5, -0.4, "Use workbench"],
      [
        "depart",
        0,
        4.05,
        game.accepted ? "Leave for " + game.accepted.site : "Street door",
      ],
    ]) {
      if (near(new THREE.Vector3(x, 1, z), 1.8))
        return {
          label,
          at: new THREE.Vector3(x, 1, z),
          use: () => (id === "depart" ? depart() : station(id)),
        };
    }
  }
  if (["arrival", "contact", "entry"].includes(s.phase)) {
    const kit = world.items.find((i) => i.id === "kit");
    if (!s.ready && !distractions.occupied && kit.active && near(kit.pos, 1.65))
      return {
        label: "Take " + WEAPONS[game.profile.weapon].name,
        at: kit.pos,
        use: () =>
          reach(
            "case",
            () => kit.lid.localToWorld(new THREE.Vector3(0.075, 0.053, -0.335)),
            () => {
              sound.latch();
              s.ready = true;
              weapon.drawn = true;
              kit.active = false;
              kit.lidTarget = 1.35;
            },
          ),
      };
    if (s.phase === "contact" && game.contact && near(game.contact.pos, 2.25))
      return {
        label: "Speak with " + s.job.contact,
        at: game.contact.pos,
        use: contactTalk,
      };
  }
  if (s.phase === "inside") {
    if (s.complete && s.route?.stage === "aboard" && !distractions.occupied)
      return {
        label:
          s.extraction > 1.14
            ? "Departing"
            : s.extraction > 0
              ? "Stay aboard"
              : "Secure van and leave",
        hold: true,
        departure: true,
      };
    if (!s.complete && !distractions.occupied) {
      const check = (at, r = 1.52) => near(at, r) && world.sightClear(p, at);
      const b = world.block,
        field = world.field;
      if (b?.entry.locked) {
        if (!s.logRead && !s.spare && check(b.book))
          return {
            label: "Check the key register",
            at: b.book,
            use: () =>
              reach("collect", b.book, () => {
                s.logRead = true;
                sound.gear("fabric");
                ui.toast(
                  "3B spare signed out to " + s.job.keyRoom + ". Orange tag.",
                  4,
                );
              }),
          };
        if (!s.spare && check(b.keys.position))
          return {
            label: "Take the 3B spare",
            at: b.keys.position,
            use: () =>
              reach("collect", b.keys.position, () => {
                b.keys.visible = false;
                s.spare = true;
                sound.gear("catch");
                ui.toast("3B · End of the corridor");
              }),
          };
      }
      if (field?.pager && !s.hasFob && check(field.pager.at)) {
        const pager = field.pager;
        return {
          label: "Detach the release fob",
          at: pager.at,
          use: () =>
            reach("collect", pager.at, () => {
              s.hasFob = true;
              pager.fob.visible = false;
              sound.latch();
              ui.toast(
                "T   Ring the pager remotely once to draw them back here.",
                4,
              );
            }),
        };
      }
      if (field?.proof && s.step === 1 && check(field.proof, 1.92)) {
        const dir = field.proof.clone().sub(camera.position).normalize();
        const centred =
          dir.dot(camera.getWorldDirection(new THREE.Vector3())) > 0.961;
        const aligned = centred && headlight.on;
        return {
          label: !centred
            ? "Centre the evidence in frame"
            : !headlight.on
              ? "F  Light the evidence"
              : "Record " + s.job.proof.toLowerCase(),
          at: field.proof,
          hold: aligned,
          film: aligned,
          use: () =>
            ui.toast("Look down at the evidence and switch on your headlight."),
        };
      }
      if (s.verifying) {
        for (const [i, feed] of field.feeds.entries())
          if (check(feed.at)) {
            return {
              label:
                "Confirm " +
                feed.code +
                "   /   Ticket " +
                field.feeds[s.job.feed].code,
              at: feed.at,
              use: () =>
                reach("collect", feed.at, () => {
                  if (i !== s.job.feed) {
                    sound.tone(292, 0.74, 0.08, "triangle", 168);
                    actors.noise("release", feed.at);
                    ui.toast("Circuit mismatch. Alarm triggered.");
                    return;
                  }
                  feed.led.emissive.set("#78cb8a");
                  sound.latch();
                  s.verifying = false;
                  finishTask(s, "Circuit confirmed.");
                }),
            };
          }
      }
    }
    if (
      (s.job.id === "debt" || s.job.id === "statement") &&
      s.step === 0 &&
      near(game.debtor.pos, 2.2) &&
      world.sightClear(p, game.debtor.pos)
    )
      return {
        label: "Speak to " + s.job.person,
        at: game.debtor.pos,
        use: () =>
          conversation(game.debtor, s.job.answer, true, () => {
            s.step = 1;
            close();
            if (s.job.id === "statement")
              ui.toast(
                "Statement logged. Film the " +
                  s.job.proof.toLowerCase() +
                  " in the " +
                  s.job.proofRoom +
                  ".",
                4,
              );
            else ui.toast(s.job.objective);
          }),
      };
    const device = world.instruments[s.step];
    if (
      !s.complete &&
      !s.verifying &&
      device &&
      !distractions.occupied &&
      near(device.pos, 1.56) &&
      world.sightClear(p, device.pos)
    ) {
      if (s.job.id === "survey")
        return {
          label: "Copy reading " + (s.step + 1) + " / 2",
          hold: true,
          monitor: device,
          at: device.pos,
        };
      return {
        label: s.job.objective,
        at: device.pos,
        use: () =>
          reach("door", device.pos, () => {
            device.lamp.emissive.set("#7bcc8e");
            switchSupply(world, s.job.restore);
            sound.latch();
            sound.gear("catch");
            actors.noise("door", device.pos);
            s.verifying = true;
            const code = world.field.feeds[s.job.feed].code;
            ui.toast("Relay switched. Confirm " + code + " on the way out.", 4);
          }),
      };
    }
    const item = world.items.find((i) => i.id === s.job.item);
    if (
      item?.active &&
      readyForPickup(s) &&
      near(item.pos, 1.65) &&
      world.sightClear(p, item.pos)
    )
      return {
        label: s.job.objective,
        at: item.pos,
        use: () =>
          reach("collect", item.pos, (a) => {
            sound.latch();
            item.active = false;
            a.parcel = item.group;
            s.complete = true;
            s.route = returnRoute(world, player.pos, actors.list);
            sound.gear("fabric");
            ui.toast("Case recovered. Payment on departure.", 2.1);
          }),
      };
  }
  if (s.mode === "zombies" && s.phase === "training") {
    const window = world.windows.find(
      (w) =>
        Math.hypot(p.x - w.x, p.z - w.z, p.y - w.spawn.y) < 1.7 &&
        (w.x - p.x) * front.x + (w.z - p.z) * front.z > 0 &&
        w.boards.some(detached),
    );
    if (window && !distractions.occupied)
      return {
        label:
          game.repairsThisWave < 6
            ? "Rebuild barrier · +10 points per plank"
            : "Rebuild barrier",
        hold: true,
        use: () => {},
        window,
      };
  }
  const d = world.nearestDoor(p, front);
  const loose =
    front.y < -0.16 && (!d || front.y < -0.45)
      ? distractions.candidate(p)
      : null;
  if (loose)
    return {
      label: "Pick up " + THROWABLES[loose.kind].name.toLowerCase(),
      at: loose.mesh.position,
      use: () => {
        trigger = aim = false;
        distractions.pick(loose, p);
      },
    };
  if (d) {
    if (d.door.locked) {
      if (d.door.id !== "3B")
        return { label: "Lift jammed", use: () => sound.latch() };
      return {
        label: s.spare ? "Unlock 3B with the spare" : "Buzz 3B · Loud",
        at: d.at,
        use: () =>
          reach(
            "door",
            () => world.handlePoint(d.door, p),
            () => {
              unlockBlock(world, s, actors, sound);
              world.toggle(d.door, p);
              sound.door();
            },
          ),
      };
    }
    if (d.door.id === "van" && !s.ready)
      return {
        label: "Prepare your equipment first",
        use: () => ui.toast("Take your weapon from the case first."),
      };
    if (d.door.id === "entry" && !game.briefed)
      return {
        label: "Speak to your contact first",
        use: () => ui.toast("Your contact is waiting outside."),
      };
    return {
      label: d.door.blocked
        ? "Step clear of the door’s swing"
        : d.door.open
          ? "Close door"
          : "Open door",
      at: d.at,
      use: () =>
        reach(
          "door",
          () => world.handlePoint(d.door, p),
          () => {
            sound.latch();
            const wasOpen = d.door.open;
            world.toggle(d.door, p);
            if (d.door.open !== wasOpen) {
              sound.door();
              actors.noise("door", d.at);
            }
          },
        ),
    };
  }
  return null;
}
function reach(kind, target, commit) {
  trigger = aim = false;
  buffered = 0;
  const from = player.pos.clone();
  weapon.interact(kind, target, (a) => {
    const point = typeof target === "function" ? target() : target;
    const local = camera.worldToLocal(point.clone());
    if (
      from.distanceTo(player.pos) >= 0.95 ||
      local.length() > 0.635 ||
      Math.abs(local.x) > 0.43 ||
      local.z > -0.06
    ) {
      ui.toast("Move closer and face it.", 1.4);
      return;
    }
    commit(a);
  });
}
function use() {
  if (
    distractions.busy ||
    weapon.reach ||
    weapon.swapTo ||
    transitioning ||
    game.session.dead
  )
    return;
  if (ui.page === "dialogue") {
    action("talk-next");
    return;
  }
  if (ui.open) {
    if (!ui.modal) close();
    return;
  }
  game.interaction = offer();
  if (game.interaction && !game.interaction.hold) game.interaction.use();
}
function score(name, victim) {
  const match = game.match;
  if (!match || match.winner) return;
  match.point(name);
  if (match.winner) {
    open("drill-end");
    return;
  }
  if (name === "You")
    ui.toast(
      victim + " down   /   " + game.session.kills + " of " + match.limit,
      1.25,
    );
}
function splash(kind, distance = 0, side = 0) {
  const amount = coverage(kind, distance, visor.position);
  if (amount <= 0.04) return;
  if (!game.session.wipeHint && amount > 0.32) {
    ui.toast("H   Wipe visor", 2.25);
    game.session.wipeHint = true;
  }
  film.hit(kind, amount, side);
  if (amount > 0.35)
    sound.noise(0.063, 0.035 * amount, kind === "dust" ? 4170 : 980);
}
function shoot(held = false) {
  if (weapon.reach || weapon.swapTo || game.session.extraction) return;
  const s = game.session;
  if (distractions.occupied) {
    trigger = aim = false;
    if (!ui.open && !transitioning && !s.dead && !held) distractions.throw();
    return;
  }
  if (
    ui.open ||
    transitioning ||
    s.dead ||
    (!["inside", "training"].includes(s.phase) &&
      !(s.phase === "entry" && game.briefed)) ||
    (held && !weapon.mag.weapon.auto)
  )
    return;
  weapon.space =
    s.mode === "contracts" && player.pos.z >= -0.18
      ? "street"
      : s.mode === "zombies"
        ? "hall"
        : "room";
  if (!weapon.fire(held)) {
    const plan = weapon.mag.plan;
    const nearEnd =
      weapon.id === "carbine" && plan && plan.duration - plan.elapsed <= 0.15;
    if (!weapon.mag.ammo && !nearEnd) trigger = false;
    if (!held && nearEnd) buffered = 0.19;
    if (
      !held &&
      weapon.drawn &&
      !weapon.reach &&
      !weapon.swapTo &&
      !weapon.mag.plan &&
      weapon.mag.ammo > 0 &&
      Math.max(weapon.mag.cooldown, weapon.switching) <= 0.105
    )
      buffered = 0.11;
    return;
  }
  if (!weapon.mag.ammo && weapon.mag.weapon.auto) trigger = false;
  hudTime = 0.1;
  buffered = 0;
  player.bump(
    { pistol: 0.54, carbine: 0.58, shotgun: 1.21, marker: 0.075 }[weapon.id],
  );
  sensor.uniforms.uPulse.value =
    player.reduced || weapon.id === "marker"
      ? 0
      : weapon.id === "shotgun"
        ? 1
        : weapon.id === "carbine"
          ? 0.33
          : 0.52;
  actors.noise(weapon.id, player.pos);
  camera.getWorldDirection(player.forward);
  const force = { pistol: 1, shotgun: 0.44, carbine: 0.78 }[weapon.id];
  let confirmed = false,
    scuff = false;
  world.root.updateMatrixWorld(true);
  const spec = weapon.mag.weapon;
  const spin = spec.pellets ? Math.random() * Math.PI * 2 : 0;
  for (let i = 0; i < (spec.pellets ?? 1); i++) {
    const direction = shotDirection(
      player.forward.clone(),
      camera.quaternion,
      spec,
      i,
      spin,
      aim,
    );
    ray.set(camera.position, direction);
    const geometryHit = visibleHit(ray, world),
      personHit = actors.rayHit(
        camera.position,
        direction,
        geometryHit?.distance,
      );
    if (
      personHit &&
      (!geometryHit || personHit.distance < geometryHit.distance)
    ) {
      const a = personHit.actor,
        wasAlive = !a.dead;
      if (wasAlive && (a.kind === "infected" || a.kind === "bot"))
        impacts.spray.burst(
          personHit.point,
          direction,
          weapon.id,
          personHit.distance,
          confirmed,
          a.kind === "bot",
        );
      if (!confirmed && wasAlive && a.kind === "infected")
        splash("blood", personHit.distance);
      actors.hit(
        a,
        weapon.mag.weapon.damage * personHit.multiplier,
        personHit.point,
        direction,
        personHit.zone,
        force,
      );
      hitTime = 0.13;
      document.querySelector("#crosshair").classList.add("hit");
      if (!confirmed) {
        sound.hit();
        sound.surface("body", personHit.point);
        confirmed = true;
      }
      if (a.dead && wasAlive) {
        if (a.kind === "civilian" || a.kind === "contact") {
          s.dead = true;
          game.failure = "An uncontracted person was killed. Payment withheld.";
          open("failed");
          return;
        }
        s.kills++;
        game.points += 50;
        if (s.mode === "bots") {
          a.respawn = 2.5;
          score("You", a.name);
          if (game.match.winner) return;
        }
      }
    } else if (geometryHit) {
      if (!scuff) splash("dust", geometryHit.distance);
      impacts.strike(
        geometryHit,
        direction,
        force,
        world,
        distractions,
        sound,
        !scuff,
      );
      scuff = true;
    }
  }
}
function onAttack(actor, damage) {
  const s = game.session;
  if (s.dead || (s.complete && s.phase === "settled")) return;
  visor.set(true, sound, player.reduced, true);
  const side =
    (actor.pos.x - player.pos.x) * Math.cos(player.viewYaw) -
    (actor.pos.z - player.pos.z) * Math.sin(player.viewYaw);
  splash(actor.kind === "infected" ? "contact" : "dust", 0, side);
  s.hit(damage);
  sensor.uniforms.uHurt.value = 1;
  document.querySelector("#damage").style.opacity = ".6";
  setTimeout(
    () => (document.querySelector("#damage").style.opacity = "0"),
    150,
  );
  sound.hit();

  if (s.dead) {
    if (s.mode === "bots") {
      respawnTime = 2;
      game.match.deaths++;
      score(actor.name, "You");
      if (!game.match.winner)
        ui.toast(actor.name + " got you   /   Returning in 2", 2);
      trigger = aim = false;
      buffered = 0;
      weapon.holster();
    } else {
      game.failure =
        s.mode === "contracts"
          ? "Operator signal lost. The job is unpaid."
          : "Containment lost. Your exercise has ended.";
      open("failed");
    }
  }
}
function training(dt) {
  const s = game.session;
  game.trainingTime += dt;
  if (s.mode === "bots") {
    const match = game.match;
    if (match.winner) return;
    const alive = () => actors.list.filter((a) => !a.dead).map((a) => a.pos);
    if (respawnTime > 0) {
      respawnTime -= dt;
      if (respawnTime <= 0) {
        s.hp = 100;
        film.reset();
        s.dead = false;
        const spawn = match.spawn(world, alive());
        player.place({ spawn, yaw: Math.atan2(spawn.x, spawn.z) });
        distractions.clearHeld();
        trigger = aim = false;
        buffered = 0;
        weapon.equip(weapon.id);
        weapon.drawn = true;
      }
    }
    const add = (name, pos) =>
      actors.add(
        "bot",
        pos,
        name,
        ["worker", "female", "resident", "contact"][roster.indexOf(name) - 1],
        roster.indexOf(name) - 1,
      );
    if (!actors.list.length)
      roster.slice(1).forEach((name, i) => add(name, world.spawns[i].clone()));
    for (const a of [...actors.list]) {
      if (!a.dead || (a.respawn -= dt) > 0) continue;
      actors.list.splice(actors.list.indexOf(a), 1);
      actors.dispose(a);
      add(a.name, match.spawn(world, [...alive(), player.pos]));
    }
    return;
  }
  const active = actors.list.filter((a) => !a.dead);
  if (!active.length && !(game.spawnPending > 0)) {
    game.nextWave -= dt;
    if (game.nextWave <= 0) {
      game.wave++;
      game.repairsThisWave = 0;
      game.nextWave = 5;
      const n = Math.min(3 + game.wave, 9);
      for (const a of actors.list) actors.dispose(a);
      actors.list = [];
      game.spawnPending = n;
      game.spawnTimer = 0.8;
      ui.toast("WAVE " + game.wave, 2);
      if (game.wave > 1)
        weapon.mag.reserve = Math.min(
          weapon.mag.weapon.reserve,
          weapon.mag.reserve + weapon.mag.weapon.capacity,
        );
    }
  }
  if (s.mode === "zombies") {
    for (const a of active)
      if (a.awareness?.state === "idle") {
        a.awareness.state = "investigate";
        a.awareness.remaining = 22;
        a.awareness.target = player.pos.clone();
      }
  }
  if (s.mode === "zombies" && game.spawnPending > 0) {
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) {
      game.spawnTimer = 0.6;
      const w =
          world.windows[(game.wave + game.spawnPending) % world.windows.length],
        board = w.boards.find((b) => !detached(b));
      if (board) {
        loosen(w, board);
        sound.surface("wood", board.position);
        sound.latch();
      } else {
        game.spawnPending--;
        const entrant = actors.add(
          "infected",
          w.spawn.clone(),
          "Infected worker",
          ["worker", "female", "resident"][game.spawnPending % 3],
        );
        // The breach gives a first destination even across several sound-occluding walls.
        const brain = entrant.awareness;
        brain.state = "investigate";
        brain.target = game.exerciseEntry.clone();
        brain.remaining = 26;
        entrant.speed = 1.08 + Math.min(0.64, game.wave * 0.065);
        sound.creature("call", entrant, true);
      }
      game.nextWave = 5;
    }
  }
  const repairing = keys.has("KeyE") ? game.interaction?.window : null;
  for (const w of world.windows) if (w !== repairing) w.progress = 0;
  if (repairing) {
    const w = repairing;
    if (!weapon.reach && !w.progress) {
      const board = w.boards.find(detached);
      // Aim the camera at the opening, but let the glove follow the moving timber.
      if (board && weapon.interact("board", board.userData.plank.origin))
        weapon.reach.board = board;
    }
    w.progress += dt;
    if (w.progress >= 0.65) {
      w.progress = 0;
      const b = w.boards.find(detached);
      if (b && refit(b)) {
        if (game.repairsThisWave < 6) {
          game.points += 10;
          game.repairsThisWave++;
        }
        sound.latch();
        actors.noise("repair", { x: w.x, z: w.z });
      }
    }
  }
  for (const w of world.windows)
    animateBoards(w, dt, (p) => sound.surface("wood", p));
}
function ambience(dt, s) {
  atmosphere.update(
    dt,
    s,
    player,
    world,
    sound,
    !ui.open && weapon.shotAge > 1.1,
    actors,
    headlight.on,
  );
  updateReflections(world);
  headlight.update(dt, player, actors.list);
  sensor.uniforms.uLamp.value = headlight.glint;
  const site = world.mode === "site",
    bunker = s.mode === "zombies";
  moon.visible = site;

  if (
    site &&
    (player.pos.z > -1.5 ||
      world.doors.some(
        (d) => d.id === "entry" && Math.abs(d.angle - d.target) > 0.01,
      ))
  )
    moon.shadow.needsUpdate = true;
  const fill = site
    ? 1 - atmosphere.shade * (s.job.location === "market" ? 1.26 : 1.03)
    : bunker
      ? 0.27
      : world.mode === "safehouse"
        ? 0.53
        : 0.87;
  if (site) {
    const outside = 1 - THREE.MathUtils.smoothstep(-player.pos.z, 0, 2);
    scene.fog.density = 0.008 + outside * world.street.mist;
    scene.fog.color
      .set("#687780")
      .lerp(streetFog.set(world.street.sky), outside);
  }
  sky.intensity = 0.09 * fill;
  scene.environmentIntensity = 0.15 * fill;
  dust.visible = atmosphere.indoor && !player.reduced;
  dust.material.uniforms.clock.value = elapsed;
  dust.material.uniforms.beam.value = headlight.gain;
}
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.16, (now - last) / 1000);
  last = now;

  if (!game || document.hidden || (ui.paused && !transitioning)) return;
  const s = game.session,
    paused = ui.paused || transitioning || document.hidden;
  if (s.phase === "settled" && !paused) {
    const stopped = rollOut(s, world, camera, dt, player.reduced);
    sensor.uniforms.uTime.value += dt;
    sensor.uniforms.uExposure.value =
      meter.exposure *
      (player.reduced
        ? 1
        : 1 - 0.74 * THREE.MathUtils.smoothstep(s.departure, 0.72, 1.18));
    composer.render(dt);
    if (stopped) open("settled");
    return;
  }
  if (!paused && !ui.open && game.recordTime > 1 && budget.sample(dt)) resize();
  if (!paused) {
    elapsed += dt;
    game.recordTime += dt;
  }
  player.marker = weapon.id === "marker";
  player.aiming =
    aim && weapon.drawn && !weapon.mag.plan && !weapon.reach && !weapon.swapTo;
  player.listening = ui.page === "dialogue";
  if (!paused && !s.dead) player.approach(weapon.reach, dt, actors.list);
  player.update(dt, keys, paused || s.dead || !!distractions.bending);
  weapon.advanceGesture(paused ? 0 : dt, (a) => player.reach(a));
  distractions.update(paused ? 0 : dt, player.pos, { paused });
  sound.listen(player.pos, player.viewYaw, paused, world);
  if (!paused) {
    world.update(dt, player.pos, actors.list);
    distractions.brushDoors(dt);
    impacts.update(dt, world, sound);
    if (s.phase === "arrival" && s.ready && player.pos.z < 5.5)
      s.phase = "contact";
    if (s.phase === "entry" && player.pos.z < -0.3) {
      s.phase = "inside";
      s.time = 0;
      if (s.job.id === "recover") ui.toast("Avoid contact.", 2);
    }
    if (s.phase === "inside" || s.phase === "training") s.time += dt;
    if (
      ui.page === "dialogue" &&
      game.dialogueActor &&
      distance(game.dialogueActor.pos) > 2.8
    ) {
      close(false);
      ui.toast("Conversation ended.");
    }
    if (ui.page === "brief" && distance(new THREE.Vector3(0, 0, -3.3)) > 2.7)
      close(false);
    if (ui.page === "kit" && distance(new THREE.Vector3(-2.5, 0, -0.4)) > 2.7)
      close(false);
    if (ui.page === "dialogue" && game.utterance) {
      const line = game.utterance,
        actor = game.dialogueActor;
      const wasDone = line.finished;
      if (!weapon.drawn)
        line.advance(dt, (cue, tone) =>
          sound.syllable(cue, tone, actor.pos, actor.fear),
        );
      else sound.stopCharacters("dialogue");
      if (!wasDone && line.finished) actor.response = 1;
      ui.dialogue(line, weapon.drawn, game.dialogueFinal);
    }
    for (const a of actors.list) {
      a.engaged = ui.page === "dialogue" && game.dialogueActor === a;
      a.speech = a.engaged && !weapon.drawn ? game.utterance?.pose : null;
      a.speaking = a.engaged && !weapon.drawn && !game.utterance?.finished;
    }
    actors.update(dt, player.pos, {
      active: ["entry", "inside", "training"].includes(s.phase),
      drawn: weapon.drawn,
      mode: s.mode,
      onAttack,
      playerAlive: !s.dead,
      onScore: score,
    });
    const prepared =
      s.phase === "training" ||
      (game.briefed && weapon.drawn && ["entry", "inside"].includes(s.phase));
    const threat = danger(actors.list, player.pos);
    if (!s.dead && ((prepared && !visor.ready) || (threat && !visor.threat)))
      visor.set(true, sound, player.reduced, threat);
    visor.ready = prepared;
    visor.threat = threat;
    visor.update(dt, sound);
    sensor.uniforms.uVisor.value = visor.position;
    film.update(weapon.reach, player.reduced);
    if (
      s.phase === "inside" &&
      !s.complete &&
      !s.dead &&
      s.job.id === "sweep" &&
      s.kills >= s.job.spawns.length
    )
      finishTask(s, "Site clear.");
    const returning = s.complete && s.phase === "inside" && !s.dead;
    if (returning) s.route = returnRoute(world, player.pos, actors.list);
    game.interaction = offer();
    if (s.phase === "inside" && !s.dead) {
      updateField(s, world, actors, player, sound, dt);
      if (
        s.job.proof &&
        !s.complete &&
        recordEvidence(
          s,
          game.interaction?.film && keys.has("KeyE") && player.speed < 0.25,
          dt,
        )
      ) {
        sound.tone(785, 0.093, 0.037);
        finishTask(s, "Evidence saved.");
        game.interaction = null;
      }
    }
    if (s.job.id === "survey" && !s.complete) {
      const monitor = game.interaction?.monitor;
      if (sample(s, monitor && keys.has("KeyE") && player.speed < 0.32, dt)) {
        monitor.lamp.emissive.set("#7bcc8e");
        sound.tone(648, 0.086, 0.043, "sine", 820);
        if (s.step === s.job.checkpoints.length)
          finishTask(s, "Readings copied.");
        else
          ui.toast(
            "First reading saved. " + s.job.checkpoints[s.step].label,
            2.8,
          );
        game.interaction = null;
      }
    }
    if (
      returning &&
      updateReturn(
        s,
        world,
        keys.has("KeyE") &&
          game.interaction?.departure &&
          !keys.has("KeyW") &&
          !keys.has("KeyS") &&
          !keys.has("KeyA") &&
          !keys.has("KeyD"),
        dt,
        player,
        sound,
        weapon,
      )
    ) {
      game.profile.cash += s.payout;
      game.profile.jobs++;
      saveProfile(game.profile);
      sound.tone(68, 0.64, 0.12, "triangle", 49);
      keys.clear();
      game.interaction = null;
      trigger = aim = false;
      sound.noise(1.06, 0.11, 210);
      sound.tone(51, 1.18, 0.095, "triangle", 128);
      document.querySelector("#hud").hidden = true;
    }
    if (s.phase === "training") training(dt);
    if (buffered > 0) {
      buffered = Math.max(0, buffered - dt);
      if (
        weapon.mag.cooldown <= 0 &&
        weapon.switching <= 0 &&
        !weapon.mag.plan
      ) {
        buffered = 0;
        shoot();
      }
    } else if (trigger && !weapon.mag.plan) shoot(true);
    if (player.footfall) {
      sound.step(
        world.mode === "site" && player.pos.z > 0
          ? player.pos.z > 5.76
            ? "van"
            : "outside"
          : world.floorSound,
        player.speed > 2.3,
        player.quiet,
      );
      actors.noise(
        player.quiet ? "quiet" : player.speed > 2.3 ? "sprint" : "walk",
        player.pos,
      );
    }
    if (s.phase !== "settled") ambience(dt, s);
  }
  weapon.root.visible = !distractions.occupied;
  let wall = 0;
  if (weapon.drawn && !weapon.reach && !paused) {
    const tip = camera.position
      .clone()
      .addScaledVector(player.forward, weapon.id === "pistol" ? 0.52 : 0.94);
    const hit = sweepObject(world, camera.position, tip, 0.055);
    if (hit) wall = clamp((1 - hit.time) * 1.45, 0, 1);
    // A person can occupy the same near field as a wall. Pull the
    // viewmodel back as they crowd the lens, without delaying input.
    for (const a of actors.list) {
      if (a.dead || Math.abs(a.pos.y - player.pos.y) > 1.1) continue;
      const x = a.pos.x - camera.position.x,
        z = a.pos.z - camera.position.z;
      const depth = x * player.forward.x + z * player.forward.z;
      if (depth > 0 && depth < 1.4) {
        const lateral = Math.abs(x * player.forward.z - z * player.forward.x);
        wall = Math.max(
          wall,
          clamp((1.36 - depth) * 1.45, 0, 0.68) *
            (1 - THREE.MathUtils.smoothstep(lateral, 0.13, 0.42)),
        );
      }
    }
  }
  if (!paused && s.extraction > 1.38 && !player.reduced) {
    // Suspension compresses as the engine takes up the load.
    const travel = s.extraction - 1.38;
    const lean = Math.sin(travel * 7.8) * Math.exp(-2.8 * travel);
    camera.position.z -= lean * 0.086;
    camera.position.y += 0.017 * lean + 0.002 * Math.sin(travel * 97);
    camera.rotation.z += 0.031 * lean;
    camera.rotation.x -= 0.063 * lean;
  }
  weapon.update(paused ? 0 : dt, {
    gestureAdvanced: true,
    visor: !distractions.occupied && !trigger && !aim ? visor.gesture : null,
    wall,
    breathing: player.chest,
    turn: player.turn,
    pitch: player.tilt,
    forward: player.travel,
    strafe: player.strafe,
    stride: player.phase,
    quiet: player.quiet,
    reduced: player.reduced,
    aim,
    speed: player.speed,
    moving: player.speed > 0.2,
    lean: player.lean,
    phase: s.phase,
  });
  hitTime -= dt;
  if (hitTime <= 0)
    document.querySelector("#crosshair").classList.remove("hit");
  sensor.uniforms.uTime.value = elapsed;
  sensor.uniforms.uHalf.value =
    lensHalf(camera.aspect, player.focus) * (1 - 0.16 * player.attention);
  sensor.uniforms.uSourceTan.value =
    Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
  sensor.uniforms.uExposure.value = meter.exposure;
  sensor.uniforms.uBalance.value = meter.balance;
  sensor.uniforms.uRoom.value.set(atmosphere.shade, atmosphere.signal);
  sensor.uniforms.uAfter.value = player.reduced
    ? 0
    : Math.min(1, weapon.shotAge * 22) * Math.exp(-weapon.shotAge * 6);
  sensor.uniforms.uVelocity.value.set(player.shutterYaw, player.shutterPitch);
  sensor.uniforms.uHurt.value *= Math.exp(-dt * 4);
  hudTime += dt;
  if (hudTime > 0.09) {
    ui.update(hudTime, game);
    hudTime = 0;
  }
  composer.render(dt);
  sensor.uniforms.uPulse.value *= Math.exp(-dt * 39);
}
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("click", () => {
  if (game && !ui.open && !document.pointerLockElement) lockMouse();
});
canvas.addEventListener("mousedown", (e) => {
  if (!game || ui.open || transitioning) return;
  sound.start();
  if (e.button === 0) {
    trigger = true;
    shoot();
  }
  if (e.button === 2) aim = true;
});
addEventListener("mouseup", (e) => {
  if (e.button === 0) trigger = false;
  if (e.button === 2) aim = false;
});
addEventListener("mousemove", (e) => {
  if (!game || ui.paused || transitioning) return;
  if (
    document.pointerLockElement === canvas ||
    (e.buttons & 2 && e.target === canvas)
  )
    player.look(e.movementX, e.movementY);
});
document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  if (wasLocked && !locked && game && !ui.open) open("pause");
  wasLocked = locked;
});
addEventListener("keydown", (e) => {
  if (
    e.defaultPrevented ||
    ui?.launching ||
    !game ||
    transitioning ||
    e.target instanceof HTMLInputElement
  )
    return;
  if (
    [
      "Space",
      "Tab",
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "PageUp",
      "PageDown",
      "Home",
    ].includes(e.code) &&
    !ui.open
  )
    e.preventDefault();
  if (e.code === "Escape" && !e.repeat) {
    e.preventDefault();
    if (ui.page === "controls") action("back");
    else if (
      ui.open &&
      !["start", "settled", "failed", "drill-end"].includes(ui.page)
    ) {
      sound.panel.play("back");
      close();
    } else if (!ui.open) open("pause");
    return;
  }

  if (game.session.phase === "settled") return;
  if (e.code === "KeyE" && !e.repeat) {
    e.preventDefault();
    use();
  }
  if (ui.paused || game.session.dead) return;
  keys.add(e.code);
  if (game.session.extraction) return;
  if (e.code === "Tab" && !ui.open) ui.recall = 3.5;
  if (e.code === "Home") player.pitch = 0;
  if (
    e.code === "KeyR" &&
    !ui.open &&
    !e.repeat &&
    !distractions.occupied &&
    weapon.reload()
  ) {
    buffered = 0;
    trigger = false;
  }
  if (
    e.code === "KeyH" &&
    !e.repeat &&
    !ui.open &&
    visor.down &&
    !visor.gesture &&
    !distractions.occupied &&
    !weapon.mag.plan &&
    !weapon.switching
  ) {
    if (weapon.interact("wipe", null, () => film.start(sound))) {
      if (document.querySelector("#toast").textContent.includes("Wipe visor"))
        ui.toastTime = 0.001;
      trigger = aim = false;
      buffered = 0;
    }
    return;
  }
  if (
    e.code === "KeyV" &&
    !e.repeat &&
    !ui.open &&
    !game.session.dead &&
    weapon.reach?.kind !== "wipe"
  )
    visor.set(!visor.down, sound, player.reduced);
  if (weapon.reach || weapon.swapTo || game.session.dead) return;
  if (
    !ui.open &&
    e.code === "KeyT" &&
    !e.repeat &&
    callPager(game.session, world)
  )
    ui.toast("Recall sent.");
  if (!ui.open && e.code === "KeyG" && !e.repeat) {
    trigger = aim = false;
    distractions.throw();
  }
  if (!ui.open && e.code === "KeyX" && !e.repeat) {
    trigger = aim = false;
    distractions.place(player.pos);
  }
  if (e.code === "KeyB" && !e.repeat && game.session.ready) {
    if (distractions.held) {
      distractions.restoreDrawn = true;
      distractions.place(player.pos);
    } else if (!distractions.busy) {
      buffered = 0;
      trigger = false;
      if (weapon.drawn) weapon.holster();
      else {
        weapon.drawn = true;
        sound.gear("fabric");
      }
    }
  }
  if (e.code === "KeyF" && !ui.open && !e.repeat && !distractions.busy) {
    const tap = () => {
      headlight.switch();
      sound.gear(headlight.on ? "lampOn" : "lampOff");
    };
    if (player.reduced || weapon.mag.plan) tap();
    else weapon.interact("headlight", null, tap);
  }

  if (
    /^Digit[1-3]$/.test(e.code) &&
    !e.repeat &&
    !distractions.occupied &&
    ["bots", "zombies"].includes(game.session.mode)
  ) {
    buffered = 0;
    trigger = false;
    weapon.swap(["pistol", "shotgun", "carbine"][Number(e.code.slice(-1)) - 1]);
    weapon.drawn = true;
  }
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => {
  keys.clear();
  trigger = aim = false;
  if (game && !ui.open) open("pause");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    keys.clear();
    trigger = aim = false;
    if (game && !ui.open) open("pause");
  }
});
function preload() {
  return (assets ??= Promise.all([library.load(), library.surfaces()]).catch(
    (error) => {
      assets = null;
      throw error;
    },
  ));
}
function stopTitle() {
  if (!title) return;
  title.dispose();
  title = null;
  delete document.body.dataset.watching;
  resize();
  sensor.uniforms.uGrain.value = player.reduced ? 0.012 : 0.034;
}
export async function titleScene(menu) {
  await preload();
  if (menu.page !== "start" || playing || title) return;
  title = nightWatch(library, scene.environment, menu.sound.panel);
  resize();
  const active = title;
  prevTitle = 0;
  let clock = 1.12,
    second = -1;
  const draw = (now) => {
    if (title !== active) return;
    if (menu.page !== "start" && menu.page !== "controls") {
      stopTitle();
      return;
    }
    if (document.hidden || (prevTitle && now - prevTitle < 48)) {
      requestAnimationFrame(draw);
      return;
    }
    const dt = prevTitle ? Math.min(0.078, (now - prevTitle) * 0.001) : 0;
    prevTitle = now;
    clock += dt;
    if (Math.floor(clock) !== second) {
      second = Math.floor(clock);
      menu.clock?.(second);
    }
    const shot = title;
    const gain = shot.frame(
      clock,
      dt,
      camera.aspect,
      !player.reduced && !menu.launching,
    );
    const pass = composer.passes[0],
      u = sensor.uniforms;
    pass.scene = shot.stage;
    pass.camera = shot.camera;
    meter.enabled = contactAO.enabled = false;
    u.uHalf.value = 0.41;
    u.uSourceTan.value = 0.427;
    u.uTime.value = clock;
    u.uGrain.value = 0.029;
    u.uRoom.value.set(0.64, 0);
    u.uExposure.value = gain * 1.31;
    u.uBalance.value = 0;
    u.uVisor.value =
      u.uHurt.value =
      u.uLamp.value =
      u.uPulse.value =
      u.uAfter.value =
        0;
    u.uVelocity.value.set(0, 0);
    try {
      composer.render(dt);
    } finally {
      meter.enabled = contactAO.enabled = true;
      pass.scene = scene;
      pass.camera = camera;
    }
    if (!document.body.hasAttribute("data-watching"))
      document.body.dataset.watching = "";
    if (!player.reduced) requestAnimationFrame(draw);
  };
  if (player.reduced)
    active.redraw = () => {
      prevTitle = 0;
      draw(performance.now());
    };
  draw(performance.now());
}
export function dismissTitle() {
  stopTitle();
}
export async function launch(menu, audio, choice) {
  if (game) return enterField(choice, true);
  ui = menu;
  sound = audio;
  library.progress = (p) => ui.progress(p);
  playing = true;
  stopTitle();
  try {
    await preload();
  } finally {
    playing = false;
  }
  weapon = new Weapon(camera, library, sound);
  weapon.onEject = (kind, origin) =>
    impacts.eject(kind, origin, camera.quaternion);
  actors = new Actors(scene, library, world, sound);
  distractions = new Distractions(
    world,
    camera,
    library,
    weapon,
    sound,
    (kind, at) => actors.noise(kind, at),
  );
  ui.action = action;
  game = {
    profile: loadProfile(),
    session: new Session(),
    accepted: null,
    offer: null,
    dispatch: new Dispatch(JOBS),
    weapon,
    distractions,
    objective,
    heading: () => player.yaw,
    interaction: null,
    wave: 0,
    nextWave: 3,
    points: 0,

    trainingName: "",
    spawnPending: 0,
    spawnTimer: 0,
  };
  enterField(choice);
  last = performance.now();
  requestAnimationFrame(tick);
}

// Both the first visit and a return from the pause menu arrive with the
// camera already covered. Avoid a second fade or a frame of the old scene.
function enterField(choice, returning = false) {
  if (choice.startsWith("train:")) {
    loadTraining(choice.slice(6));
    ui.close();
  } else if (returning) {
    ui.close();
  } else safehouse();
  prepareScene();
  ui.update(0, game);
  lockMouse();
}
