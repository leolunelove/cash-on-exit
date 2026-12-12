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
import { lensHalf, sourceFov } from "./optics.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { World } from "./world.js";
import { Library } from "./library.js";
import { Player } from "./camera.js";
import { Actors } from "./actors.js";
import { Weapon } from "./weapon.js";

import { Utterance } from "./utterance.js";
import { Distractions } from "./distractions.js";
import { THROWABLES } from "./throw-physics.js";
import { Session, JOBS, WEAPONS, loadProfile, saveProfile } from "./state.js";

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
scene.add(new THREE.HemisphereLight("#b9c9dc", "#625548", 0.09));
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
const pmrem = new THREE.PMREMGenerator(renderer),
  environment = pmrem.fromScene(new RoomEnvironment(), 0.06);
scene.environment = environment.texture;
scene.environmentIntensity = 0.15;
pmrem.dispose();
const camera = new THREE.PerspectiveCamera(sourceFov(1), 1, 0.04, 80);
scene.add(camera);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// Contact occlusion grounds furniture and preserves the building's depth at rest.
const contactAO = new GTAOPass(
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
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.085, 0.3, 1.9);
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
  ambientTime = 0,
  hitTime = 0,
  respawnTime = 0;
let captureWarned = false;
const ray = new THREE.Raycaster(),
  impacts = new Impacts(scene);
const light = new THREE.SpotLight("#f3eee3", 6, 18, 0.46, 0.8, 1.8);
light.position.set(0.12, -0.07, -0.1);
light.target.position.set(0, -0.06, -5);
light.castShadow = true;
light.shadow.mapSize.set(512, 512);
light.shadow.bias = -0.001;
camera.add(light, light.target);
const names = {
  bots: "BOT MATCH / FREE FOR ALL",
  zombies: "CLASSIC ZOMBIES / BLACKOUT",
};
function resize() {
  const w = innerWidth,
    h = innerHeight;
  // Cap internal resolution on high-DPI displays. Text stays at native resolution.
  const ratio = Math.min(
    devicePixelRatio,
    1.5,
    Math.sqrt((2560 * 1440) / (w * h)),
  );
  renderer.setPixelRatio(ratio);
  composer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  contactAO.setSize(
    Math.ceil(w * renderer.getPixelRatio() * 0.7),
    Math.ceil(h * renderer.getPixelRatio() * 0.7),
  );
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
addEventListener("resize", resize);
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
function fade(action) {
  if (transitioning) return;
  transitioning = true;
  keys.clear();
  trigger = aim = false;
  document.querySelector("#curtain").classList.add("on");
  setTimeout(() => {
    action();
    ui.update(0, game);
    setTimeout(() => {
      document.querySelector("#curtain").classList.remove("on");
      transitioning = false;
    }, 100);
  }, 250);
}
function reset() {
  sound.stopCharacters();
  scene.fog.color.set("#687780");
  scene.fog.density = 0.008;
  distractions.clear();
  actors.clear();
  world.clear();
  impacts.reset();
  buffered = 0;
  respawnTime = 0;
  game.match = null;
  ambientTime = 1.5;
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
  game.offer = JOBS[game.profile.jobs % JOBS.length];
  player.place(world.safehouse());
  distractions.stock("safehouse");
  weapon.equip(game.profile.weapon);
  weapon.drawn = false;
  game.session.phase = "safehouse";
  light.visible = false;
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
    player.place(world.site(game.accepted));
    distractions.stock(game.accepted.location ?? "site");
    light.visible = false;
    weapon.equip(game.profile.weapon);
    weapon.drawn = false;
    weapon.stow(world.items.find((i) => i.id === "kit"));
    game.contact = actors.add(
      "contact",
      world.contactAt,
      game.accepted.contact,
      "contact",
    );
    if (game.accepted.id === "debt")
      game.debtor = actors.add(
        "civilian",
        new THREE.Vector3(-2.7, 0, -3.5),
        "Daniel Voss",
      );
    else {
      for (const [i, p] of (
        game.accepted.spawns ?? [
          [-2.6, 0, -3.3],
          [2.7, 0, -3.5],
          [-2.8, 0, -7.7],
          [2.7, 0, -8],
        ]
      ).entries())
        actors.add(
          "infected",
          new THREE.Vector3(...p),
          "Infected worker",
          ["worker", "female", "resident"][i % 3],
        );
    }
    sound.gear("fabric");
  });
}
function startTraining(mode) {
  if (!Object.hasOwn(names, mode)) return;
  close();
  fade(() => {
    reset();
    game.session.begin(JOBS[1], mode);
    game.session.phase = "training";
    game.trainingName = names[mode];
    if (mode === "bots") game.match = new Match();
    game.wave = 0;
    game.nextWave = 3;
    game.points = 0;

    game.trainingTime = 0;
    player.place(world.arena(mode));
    scene.fog.color.set(mode === "zombies" ? "#354747" : "#566667");
    scene.fog.density = mode === "zombies" ? 0.049 : 0.017;
    distractions.stock("arena");
    game.exerciseEntry = player.pos.clone();
    light.visible = true;
    weapon.equip(mode === "bots" ? "carbine" : "pistol");
    weapon.drawn = true;
    game.session.ready = true;
    sound.gear("catch");
  });
}
function conversation(actor, line, final, after) {
  sound.stopCharacters("dialogue");
  if (ui.page !== "dialogue") {
    game.resumeDrawn = weapon.drawn;
    weapon.holster();
  }
  game.dialogueActor = actor;
  game.speaker = actor.name;
  game.line = line;
  game.dialogueFinal = final;
  game.afterDialogue = after;
  game.utterance = new Utterance(line, actor.name + ":" + actor.variant);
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
      if (s.job.id === "clear" && game.resumeDrawn && !distractions.occupied)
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

  if (a === "enter") {
    close();
  }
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
    game.offer = JOBS[(JOBS.indexOf(game.offer) + 1) % JOBS.length];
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
      : { x: 0, z: 5.85 };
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
    text = s.complete
      ? "Return to the entrance"
      : s.job.id === "debt"
        ? s.step
          ? "Collect the case from the utility room"
          : "Find Daniel Voss in the front room"
        : s.kills < 4
          ? `Clear the ${s.job.location === "market" ? "market" : "annex"} · ${s.kills} / 4`
          : s.job.location === "market"
            ? "Collect the file in the stockroom"
            : "Recover the rear-office incident file";
    const goal = s.complete
      ? new THREE.Vector3(0, 0, -0.4)
      : s.job.id === "debt"
        ? s.step
          ? new THREE.Vector3(-2.65, 0, -7.7)
          : game.debtor.pos
        : s.kills < 4
          ? null
          : new THREE.Vector3(2.9, 0, -8.9);
    if (!goal && s.job.id === "clear")
      hint =
        s.job.location === "market"
          ? "F FLASHLIGHT · CTRL QUIET WALK"
          : "CTRL QUIET WALK · LISTEN BEFORE ENTERING";
    destination = goal;
    if (s.extraction > 0)
      text =
        "EXTRACTING · " +
        Math.min(100, Math.floor((s.extraction / 2) * 100)) +
        "%";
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
    if (s.complete && near(new THREE.Vector3(0, 1, -0.4), 1.6))
      return { label: "Extract · keep still", hold: true, use: () => {} };
    if (s.job.id === "debt" && s.step === 0 && near(game.debtor.pos, 2.2))
      return {
        label: "Speak to Daniel Voss",
        at: game.debtor.pos,
        use: () =>
          conversation(
            game.debtor,
            "The payment is in the utility room at the back, on the left. Take the case. Leave me out of it.",
            true,
            () => {
              s.step = 1;
              close();
              ui.toast("Collect the payment case from the utility room.");
            },
          ),
      };
    const item = world.items.find(
      (i) => i.id === (s.job.id === "debt" ? "payment" : "file"),
    );
    if (
      item?.active &&
      ((s.job.id === "debt" && s.step === 1) ||
        (s.job.id === "clear" && s.kills >= 4)) &&
      (s.job.location !== "market" || p.z < -7.85) &&
      near(item.pos, 1.8)
    )
      return {
        label:
          s.job.id === "debt" ? "Collect payment case" : "Secure incident file",
        at: item.pos,
        use: () =>
          reach("collect", item.pos, () => {
            sound.latch();
            item.active = false;
            item.group.visible = false;
            s.complete = true;
            ui.toast("Job complete. Return to the entrance and hold E.", 5);
          }),
      };
  }
  if (s.mode === "zombies" && s.phase === "training") {
    const window = world.windows.find(
      (w) =>
        Math.hypot(p.x - w.x, p.z - w.z) < 1.7 &&
        w.boards.some((b) => !b.visible),
    );
    if (window && !distractions.occupied)
      return {
        label: "Rebuild barrier · +10 points per plank",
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
  weapon.interact(kind, target, () => {
    if (from.distanceTo(player.pos) < 0.95) commit();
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
function shoot(held = false) {
  if (weapon.reach || weapon.swapTo) return;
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
  if (!weapon.fire()) {
    if (!weapon.mag.ammo) trigger = false;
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
  hudTime = 0.1;
  buffered = 0;
  player.bump(
    { pistol: 0.43, carbine: 0.37, shotgun: 0.91, marker: 0.075 }[weapon.id],
  );
  sensor.uniforms.uPulse.value =
    player.reduced || weapon.id === "marker"
      ? 0
      : weapon.id === "shotgun"
        ? 1
        : 0.52;
  actors.noise(weapon.id, player.pos);
  camera.getWorldDirection(player.forward);
  const force = { pistol: 1, shotgun: 0.44, carbine: 0.78 }[weapon.id];
  let confirmed = false,
    scuff = false;
  world.root.updateMatrixWorld(true);
  for (let i = 0; i < (weapon.mag.weapon.pellets ?? 1); i++) {
    const direction = player.forward.clone(),
      spread = (weapon.mag.weapon.spread ?? 0.007) * (aim ? 0.45 : 1);
    direction.x += (Math.random() - 0.5) * spread;
    direction.y += (Math.random() - 0.5) * spread;
    direction.normalize();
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
        a.awareness.target = game.exerciseEntry.clone();
      }
  }
  if (s.mode === "zombies" && game.spawnPending > 0) {
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) {
      game.spawnTimer = 0.6;
      const w = world.windows[game.spawnPending % 2],
        board = w.boards.find((b) => b.visible);
      if (board) {
        board.visible = false;
        sound.surface("wood", board.position);
        sound.latch();
      } else {
        game.spawnPending--;
        const entrant = actors.add(
          "infected",
          new THREE.Vector3(w.x, 0, -5.7),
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
  if (game.interaction?.window && keys.has("KeyE")) {
    const w = game.interaction.window;
    if (!weapon.reach && !w.progress)
      weapon.interact("board", new THREE.Vector3(w.x, 1.28, w.z));
    w.progress += dt;
    if (w.progress >= 0.65) {
      w.progress = 0;
      const b = w.boards.find((b) => !b.visible);
      if (b) {
        b.visible = true;
        if (game.repairsThisWave < 6) {
          game.points += 10;
          game.repairsThisWave++;
        }
        sound.latch();
        actors.noise("repair", { x: w.x, z: w.z });
      }
    }
  } else for (const w of world.windows) w.progress = 0;
}
function ambience(dt, s) {
  if (s.mode === "bots" || s.phase === "safehouse") return;
  const t = game.recordTime;
  for (const [i, lamp] of world.lights.entries()) {
    if (lamp.broken || !lamp.tube) continue;
    if (lamp.position.z > 0 && s.mode === "contracts") continue;
    const slow = 0.5 + 0.5 * Math.sin(t * 1.17 + i * 7.2);
    const dip = player.reduced
      ? 0
      : Math.pow(slow, 19) * (0.42 + 0.16 * Math.sin(t * 12.7));
    const gain = (s.mode === "zombies" ? 0.86 : 0.74) * (1 - dip);
    lamp.intensity = lamp.powerLevel * gain;
    lamp.tube.material.emissiveIntensity = 2 * gain;
  }
  ambientTime -= dt;
  if (ambientTime > 0) return;
  ambientTime = 5 + Math.random() * 5.5;
  const source = player.pos
    .clone()
    .add(new THREE.Vector3(Math.random() < 0.5 ? -2.8 : 2.8, 2.4, -2));
  sound.unease(source, s.phase === "arrival" || s.phase === "contact");
}
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.16, (now - last) / 1000);
  last = now;

  if (!game || document.hidden || (ui.paused && !transitioning)) return;
  const s = game.session,
    paused = ui.paused || transitioning || document.hidden;
  if (!paused) {
    elapsed += dt;
    game.recordTime += dt;
  }
  player.marker = weapon.id === "marker";
  player.aiming =
    aim && weapon.drawn && !weapon.mag.plan && !weapon.reach && !weapon.swapTo;
  player.update(dt, keys, paused || s.dead || !!distractions.bending);
  weapon.advanceGesture(paused ? 0 : dt);
  player.reach(weapon.reach);
  distractions.update(paused ? 0 : dt, player.pos, { paused });
  sound.listen(player.pos, player.viewYaw, paused);
  if (!paused) {
    world.update(dt, player.pos, actors.list);
    impacts.update(dt, world, sound);
    if (s.phase === "arrival" && s.ready && player.pos.z < 5.5)
      s.phase = "contact";
    if (s.phase === "entry" && player.pos.z < -0.3) {
      s.phase = "inside";
      if (s.job.location !== "market") light.visible = true;
      s.time = 0;
      ui.toast(
        s.job.id === "debt"
          ? "Keep this civil. Find Daniel Voss."
          : s.job.location === "market"
            ? "Cold chain  /  F   Flashlight   ·   Ctrl   Quiet walk"
            : "Containment live. Sound carries. Hold Ctrl to move quietly.",
        4,
      );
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
    game.interaction = offer();
    if (
      s.extract(
        dt,
        keys.has("KeyE"),
        game.interaction?.hold &&
          !game.interaction?.window &&
          player.speed < 0.35,
      )
    ) {
      game.profile.cash += s.payout;
      game.profile.jobs++;
      saveProfile(game.profile);
      sound.tone(660, 0.16, 0.06, "sine", 880);
      open("settled");
    }
    if (s.phase === "training") training(dt);
    if (buffered > 0) {
      buffered = Math.max(0, buffered - dt);
      if (weapon.mag.cooldown <= 0 && weapon.switching <= 0) {
        buffered = 0;
        shoot();
      }
    } else if (trigger) shoot(true);
    if (player.footfall) {
      sound.step(
        s.phase === "contact" ? "outside" : world.floorSound,
        player.speed > 2.3,
        player.quiet,
      );
      actors.noise(
        player.quiet ? "quiet" : player.speed > 2.3 ? "sprint" : "walk",
        player.pos,
      );
    }
    ambience(dt, s);
  }
  weapon.root.visible = !distractions.occupied;
  let wall = 0;
  if (weapon.drawn && !weapon.reach && !paused) {
    const tip = camera.position
      .clone()
      .addScaledVector(player.forward, weapon.id === "pistol" ? 0.52 : 0.94);
    const hit = sweepObject(world, camera.position, tip, 0.055);
    if (hit) wall = clamp((1 - hit.time) * 1.45, 0, 1);
  }
  weapon.update(paused ? 0 : dt, {
    gestureAdvanced: true,
    wall,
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
  sensor.uniforms.uHalf.value = lensHalf(camera.aspect, player.focus);
  sensor.uniforms.uSourceTan.value =
    Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
  sensor.uniforms.uExposure.value = meter.exposure;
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
    )
      close();
    else if (!ui.open) open("pause");
    return;
  }

  if (e.code === "KeyE" && !e.repeat) {
    e.preventDefault();
    use();
  }
  if (ui.paused || game.session.dead) return;
  keys.add(e.code);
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
  if (weapon.reach || weapon.swapTo || game.session.dead) return;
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
  if (e.code === "KeyF" && !e.repeat) light.visible = !light.visible;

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
export async function launch(menu, audio, choice) {
  ui = menu;
  sound = audio;
  library.progress = (p) => ui.progress(p);
  await Promise.all([library.load(), library.surfaces()]);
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
    offer: JOBS[0],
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
  if (choice.startsWith("train:")) startTraining(choice.slice(6));
  else {
    safehouse();
    ui.update(0, game);
    lockMouse();
  }
  last = performance.now();
  requestAnimationFrame(tick);
}
