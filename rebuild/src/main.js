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
  paintWiping = false,
  respawnTime = 0;
let captureWarned = false;
const ray = new THREE.Raycaster(),
  impacts = [];
const light = new THREE.SpotLight("#f3eee3", 6, 18, 0.46, 0.8, 1.8);
light.position.set(0.12, -0.07, -0.1);
light.target.position.set(0, -0.06, -5);
light.castShadow = true;
light.shadow.mapSize.set(512, 512);
light.shadow.bias = -0.001;
camera.add(light, light.target);
const names = {
  paintball: "PAINTBALL / FORCE ON FORCE",
  airsoft: "AIRSOFT / GUN GAME",
  killhouse: "KILL HOUSE / CONTAINMENT",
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
  distractions.clear();
  actors.clear();
  world.clear();
  for (const impact of impacts) {
    impact.geometry.dispose();
    impact.material.dispose();
  }
  impacts.length = 0;
  buffered = 0;
  paintWiping = false;
  sensor.uniforms.uPulse.value = sensor.uniforms.uHurt.value = 0;
  document.querySelector("#paint").classList.remove("smear");
  respawnTime = 0;
  document.querySelector("#paint").innerHTML = "";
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
    distractions.stock("site");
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
      for (const [i, p] of [
        [-2.6, 0, -3.3],
        [2.7, 0, -3.5],
        [-2.8, 0, -7.7],
        [2.7, 0, -8],
      ].entries())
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
  close();
  fade(() => {
    reset();
    game.session.begin(JOBS[1], mode);
    game.session.phase = "training";
    game.trainingName = names[mode];
    actors.practiceWeapon = mode === "paintball" ? "marker" : "carbine";
    game.wave = 0;
    game.nextWave = 3;
    game.points = 0;
    game.platform = 0;
    game.trainingTime = 0;
    player.place(world.arena(mode));
    distractions.stock("arena");
    game.exerciseEntry = player.pos.clone();
    light.visible = true;
    weapon.equip(mode === "paintball" ? "marker" : "pistol");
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
  if (a === "training") open("training");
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
  if (a === "back")
    open(
      ui.page === "training" || game.controlsFrom === "start"
        ? "start"
        : "pause",
    );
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
          ? `Clear the annex · ${s.kills} / 4`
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
      hint = "CTRL QUIET WALK · LISTEN BEFORE ENTERING";
    destination = goal;
    if (s.extraction > 0)
      text =
        "EXTRACTING · " +
        Math.min(100, Math.floor((s.extraction / 2) * 100)) +
        "%";
  } else if (s.phase === "training") {
    text =
      game.wave === 0 && ["killhouse", "zombies"].includes(s.mode)
        ? "Preparing the first release"
        : s.mode === "paintball"
          ? `Confirmed eliminations · ${s.kills} / 12`
          : s.mode === "airsoft"
            ? `Weapon platform · ${game.platform + 1} / 3`
            : `Release ${game.wave} · ${actors.list.filter((a) => !a.dead).length} active`;
    hint =
      s.mode === "zombies"
        ? "HOLD E AT BOARDS TO REBUILD"
        : s.mode === "paintball"
          ? "V WIPES THE VISOR"
          : s.mode === "airsoft"
            ? "CONFIRMED ELIMINATIONS ADVANCE YOUR PLATFORM"
            : "1 PISTOL · 2 SHOTGUN · 3 CARBINE";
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
    (s.phase === "training" && game.trainingTime > 7)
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
function splat() {
  if (paintWiping) return;
  const element = document.createElement("i");
  element.className = "splat";
  const size = 90 + Math.random() * 180;
  element.style.cssText = `left:${15 + Math.random() * 60}%;top:${10 + Math.random() * 65}%;width:${size}px;height:${size * 0.9}px;--rotation:${Math.random() * 360}deg;--paint:${["#c7a43a", "#768e3a", "#b7703d"][Math.floor(Math.random() * 3)]}`;
  const parent = document.querySelector("#paint");
  parent.append(element);
  while (parent.children.length > 8) parent.firstChild.remove();
}
function wipe() {
  if (
    game.session.mode !== "paintball" ||
    paintWiping ||
    ui.open ||
    distractions.occupied
  )
    return;
  if (
    !weapon.interact("wipe", null, () => {
      document.querySelector("#paint").classList.add("smear");
      sound.noise(0.48, 0.14, 700);
    })
  )
    return;
  paintWiping = true;
  trigger = aim = false;
  buffered = 0;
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
    paintWiping ||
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
  for (let i = 0; i < (weapon.mag.weapon.pellets ?? 1); i++) {
    const direction = player.forward.clone(),
      spread = (weapon.mag.weapon.spread ?? 0.007) * (aim ? 0.45 : 1);
    direction.x += (Math.random() - 0.5) * spread;
    direction.y += (Math.random() - 0.5) * spread;
    direction.normalize();
    ray.set(camera.position, direction);
    const geometryHit = ray.intersectObjects(world.root.children, true)[0],
      personHit = actors.rayHit(camera.position, direction);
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
      );
      hitTime = 0.13;
      document.querySelector("#crosshair").classList.add("hit");
      sound.hit();
      if (a.dead && wasAlive) {
        if (a.kind === "civilian" || a.kind === "contact") {
          s.dead = true;
          game.failure = "An uncontracted person was killed. Payment withheld.";
          open("failed");
          return;
        }
        s.kills++;
        game.points += 50;
        if (s.mode === "paintball" || s.mode === "airsoft") {
          if (s.mode === "airsoft") {
            game.platform++;
            if (game.platform >= 3) {
              open("drill-end");
              return;
            }
            weapon.swap(["pistol", "shotgun", "carbine"][game.platform]);
            weapon.drawn = true;
            ui.toast("Next  /  " + WEAPONS[weapon.swapTo].name);
          }
          if (s.kills >= 12) {
            open("drill-end");
            return;
          }
          a.respawn = 2.5;
        }
      }
    } else if (geometryHit) {
      const impact = new THREE.Mesh(
        new THREE.CircleGeometry(s.mode === "paintball" ? 0.12 : 0.018, 8),
        new THREE.MeshBasicMaterial({
          color: s.mode === "paintball" ? "#b6a23c" : "#1c211d",
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
        }),
      );
      impact.position
        .copy(geometryHit.point)
        .addScaledVector(geometryHit.face.normal, 0.002);
      impact.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        geometryHit.face.normal
          .clone()
          .transformDirection(geometryHit.object.matrixWorld),
      );
      world.root.add(impact);
      impacts.push(impact);
      if (impacts.length > 60) {
        const m = impacts.shift();
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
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
  if (s.mode === "paintball") splat();
  if (s.dead) {
    if (s.mode === "paintball" || s.mode === "airsoft") {
      respawnTime = 2;
      ui.toast("Marked out. Redeploying…", 2);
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
  if (respawnTime > 0) {
    respawnTime -= dt;
    if (respawnTime <= 0) {
      s.hp = 100;
      s.dead = false;
      player.place({ spawn: new THREE.Vector3(0, 0, 5.5) });
      distractions.clearHeld();
      trigger = aim = false;
      buffered = 0;
      weapon.equip(
        s.mode === "airsoft"
          ? ["pistol", "shotgun", "carbine"][game.platform]
          : weapon.id,
      );
      weapon.drawn = true;
      document.querySelector("#paint").innerHTML = "";
    }
    return;
  }
  if (s.mode === "paintball" || s.mode === "airsoft") {
    if (!actors.list.length && game.trainingTime > 2) {
      world.spawns.forEach((p, i) =>
        actors.add(
          "bot",
          p.clone(),
          "Trainee " + (i + 1),
          ["worker", "female", "resident"][i % 3],
        ),
      );
    }
    for (const a of actors.list) {
      if (a.dead && a.respawn) {
        a.respawn -= dt;
        if (a.respawn <= 0) {
          const at =
              world.spawns[
                Math.floor(Math.random() * world.spawns.length)
              ].clone(),
            index = actors.list.indexOf(a);
          actors.list.splice(index, 1);
          actors.dispose(a);
          actors.add(
            "bot",
            at,
            "Trainee",
            Math.random() < 0.5 ? "female" : "resident",
          );
        }
      }
    }
    return;
  }
  const active = actors.list.filter((a) => !a.dead);
  if (!active.length && !(game.spawnPending > 0)) {
    game.nextWave -= dt;
    if (game.nextWave <= 0) {
      if (game.wave >= 10 && s.mode === "killhouse") {
        open("drill-end");
        return;
      }
      game.wave++;
      game.repairsThisWave = 0;
      game.nextWave = 5;
      const n = Math.min(3 + game.wave, 9);
      for (const a of actors.list) actors.dispose(a);
      actors.list = [];
      if (s.mode === "zombies") {
        game.spawnPending = n;
        game.spawnTimer = 0.8;
      } else
        for (let i = 0; i < n; i++)
          actors.add(
            "infected",
            world.spawns[i % 3]
              .clone()
              .add(
                new THREE.Vector3((i % 2) * 0.3, 0, Math.floor(i / 3) * 0.3),
              ),
            "Infected",
            ["worker", "female", "resident"][i % 3],
          );
      ui.toast("RELEASE " + game.wave + " / " + n + " CONTACTS", 3);
      if (s.mode === "killhouse") {
        // A fixed entry buzzer draws the release into the arena, never to live player coordinates.
        actors.noise("release", game.exerciseEntry);
        sound.tone(160, 0.32, 0.1, "triangle", 95);
      }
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
        sound.latch();
      } else {
        game.spawnPending--;
        actors.add(
          "infected",
          new THREE.Vector3(w.x, 0, -5.7),
          "Infected worker",
          ["worker", "female", "resident"][game.spawnPending % 3],
        );
        actors.noise("release", game.exerciseEntry);
        sound.tone(160, 0.14, 0.035, "triangle", 95);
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
    world.update(dt, player.pos);
    if (s.phase === "arrival" && s.ready && player.pos.z < 5.5)
      s.phase = "contact";
    if (s.phase === "entry" && player.pos.z < -0.3) {
      s.phase = "inside";
      light.visible = true;
      s.time = 0;
      ui.toast(
        s.job.id === "debt"
          ? "Keep this civil. Find Daniel Voss."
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
    ambientTime -= dt;
    if (s.phase === "inside" && s.job.id === "debt" && ambientTime <= 0) {
      ambientTime = 10 + Math.random() * 8;
      sound.noise(0.25, 0.025, 220);
    }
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
  if (paintWiping && !weapon.reach) {
    const paint = document.querySelector("#paint");
    paint.innerHTML = "";
    paint.classList.remove("smear");
    paintWiping = false;
  }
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
    if (ui.page === "controls" || ui.page === "training") action("back");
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
  if (e.code === "KeyV" && !e.repeat) wipe();
  if (
    /^Digit[1-3]$/.test(e.code) &&
    !e.repeat &&
    !distractions.occupied &&
    ["killhouse", "zombies"].includes(game.session.mode)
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
    platform: 0,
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
