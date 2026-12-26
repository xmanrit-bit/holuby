"use strict";

const INK = "#20180f";

// Phones and tablets are recognised by the finger being the main way of control.
const TOUCH = matchMedia("(pointer: coarse)").matches;
const MAX_PIXELS = TOUCH ? 1800000 : 5200000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];

const CARS = ["youngtimer", "sport", "wedding", "offroad"];
const POSES = ["sit", "strain", "relief", "hit", "fly0", "fly1", "fly2", "fly3", "fly4", "fly5"];
const PLATE = { x: -575, y: -300, w: 2750, h: 1200 };

// Loads one picture; w and h are its size in game units, ox and oy its anchor.
function picture(name, w, h, ox = w / 2, oy = h / 2) {
  const c = new Image();
  const art = { c, w, h, ox, oy };
  art.ready = new Promise((resolve, reject) => {
    c.onload = resolve;
    c.onerror = () => reject(new Error("Missing picture: " + name));
  }).then(() => c.decode()).then(() => {
    if (TOUCH) shrink(art, name);
  });
  c.src = "img/" + name + ".webp";
  return art;
}

// Unpacked copy of a picture in the given size.
function unpack(art, width, height) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(art.c, 0, 0, width, height);
  art.c = c;
}

// Small screens get smaller pictures, which saves memory and time.
function shrink(art, name) {
  if (name === "plate") return;

  const wide = Math.max(innerWidth, innerHeight);
  const tall = Math.min(innerWidth, innerHeight);
  const ratio = Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / (wide * tall)));
  const zoom = name.startsWith("boss") ? 3.1 : name.startsWith("boom") ? 1.1 : /^(rifle|sniper|smg|person|car|wreck)/.test(name) ? 1.15 : 1.7;
  const need = Math.min(wide / 1600, tall / 900) * ratio * zoom * art.w * (art.cols || 1) / art.c.width;

  if (need < 0.85) unpack(art, Math.round(art.c.width * need), Math.round(art.c.height * need));
}

// Picture with many frames of the same size.
function frames(name, cols, rows, w, h, ox, oy) {
  const art = Object.assign(picture(name, w, h, ox, oy), { cols, rows });
  // Kept unpacked, so that the first use during the game does not stop it.
  art.ready = art.ready.then(() => unpack(art, art.c.width, art.c.height));
  return art;
}

// Torn piece of a car cut out of its picture.
function scrap(source) {
  const art = sheet(rand(26, 60), rand(18, 34));
  const g = art.g;
  g.beginPath();

  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    g.lineTo(Math.cos(a) * art.ox * rand(0.45, 1), Math.sin(a) * art.oy * rand(0.45, 1));
  }

  g.clip();
  const k = source.width / 360;
  g.drawImage(source, rand(40, 250) * k, rand(100, 140) * k, art.w * k, art.h * k, -art.ox, -art.oy, art.w, art.h);
  g.fillStyle = "rgba(20,14,10,0.35)";
  g.fillRect(-art.ox, -art.oy, art.w, art.h);
  return art;
}

// Soft round picture made of one gradient.
function glow(size, stops) {
  const c = document.createElement("canvas");
  c.width = c.height = size * 2;
  const g = c.getContext("2d");
  const fill = g.createRadialGradient(size, size, 0, size, size, size);
  stops.forEach(([at, color]) => fill.addColorStop(at, color));
  g.fillStyle = fill;
  g.fillRect(0, 0, size * 2, size * 2);
  return { c, w: size, h: size, ox: size / 2, oy: size / 2 };
}

// Small pointed piece of wood or glass.
function chip(w, h, light, dark) {
  const c = document.createElement("canvas");
  c.width = w * 3;
  c.height = h * 3;
  const g = c.getContext("2d");
  g.scale(3, 3);
  const fill = g.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, light);
  fill.addColorStop(1, dark);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(0, h * 0.6);
  g.lineTo(w * 0.35, 0);
  g.lineTo(w, h * 0.35);
  g.lineTo(w * 0.55, h);
  g.fill();
  return { c, w, h, ox: w / 2, oy: h / 2 };
}

// Muzzle fire with long tongues.
function flame() {
  const c = document.createElement("canvas");
  c.width = 180;
  c.height = 260;
  const g = c.getContext("2d");
  g.translate(90, 190);

  for (const [size, color] of [[1, "rgba(255,120,20,0.55)"], [0.72, "rgba(255,196,70,0.85)"], [0.42, "#fffbe6"]]) {
    g.fillStyle = color;
    g.filter = "blur(" + 5 * size + "px)";

    for (const [turn, length, width] of [[0, 170, 26], [-0.7, 90, 16], [0.7, 90, 16], [-1.5, 66, 12], [1.5, 66, 12]]) {
      g.save();
      g.rotate(turn);
      g.beginPath();
      g.moveTo(-width * size, 0);
      g.quadraticCurveTo(-width * size, -length * size * 0.5, 0, -length * size);
      g.quadraticCurveTo(width * size, -length * size * 0.5, width * size, 0);
      g.arc(0, 0, width * size, 0, Math.PI);
      g.fill();
      g.restore();
    }
  }

  return { c, w: 90, h: 130, ox: 45, oy: 95 };
}

// Empty picture with a drawing surface; three pixels per game unit.
function sheet(w, h) {
  const c = document.createElement("canvas");
  c.width = w * 3;
  c.height = h * 3;
  const g = c.getContext("2d");
  g.scale(3, 3);
  g.translate(w / 2, h / 2);
  return { c, g, w, h, ox: w / 2, oy: h / 2 };
}

// Uneven round shape.
function blob(g, x, y, r, rough) {
  const count = 14;
  const at = Array.from({ length: count }, (_, i) => {
    const a = i / count * Math.PI * 2;
    const d = r * rand(1 - rough, 1 + rough);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  });
  g.beginPath();
  at.forEach(([px, py], i) => {
    const [nx, ny] = at[(i + 1) % count];
    g[i ? "quadraticCurveTo" : "moveTo"](...(i ? [px, py, (px + nx) / 2, (py + ny) / 2] : [(px + nx) / 2, (py + ny) / 2]));
  });
  g.quadraticCurveTo(at[0][0], at[0][1], (at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2);
  g.fill();
}

// Blood splash with thin rays, separate drops and wet highlights.
function bloodSplat(rays) {
  const mask = sheet(120, 120);
  const m = mask.g;
  m.fillStyle = "#000";
  blob(m, 0, 0, 15, 0.16);

  for (let i = 0; i < 7; i++) {
    const a = rand(0, 6.28);
    blob(m, Math.cos(a) * rand(9, 17), Math.sin(a) * rand(9, 17), rand(3.5, 9), 0.2);
  }

  for (let i = 0; i < rays; i++) {
    const a = rand(0, 6.28);
    const far = rand(20, 30 + 24 * Math.random());
    const wide = rand(0.9, 3);
    m.save();
    m.rotate(a);
    m.beginPath();
    m.moveTo(8, -wide);
    m.quadraticCurveTo(far * 0.6, -wide * 0.3, far, 0);
    m.quadraticCurveTo(far * 0.6, wide * 0.3, 8, wide);
    m.fill();
    m.beginPath();
    m.ellipse(far, 0, wide * rand(0.7, 1.5), wide * rand(0.4, 0.8), 0, 0, 7);
    m.fill();
    m.restore();
  }

  for (let i = 0; i < 34; i++) {
    const a = rand(0, 6.28);
    const d = rand(20, 57);
    m.beginPath();
    m.arc(Math.cos(a) * d, Math.sin(a) * d, rand(0.3, 1.9), 0, 7);
    m.fill();
  }

  const art = sheet(120, 120);
  const g = art.g;
  const lay = (x, y) => g.drawImage(mask.c, x - 60, y - 60, 120, 120);
  lay(0, 0);
  g.globalCompositeOperation = "source-in";
  const fill = g.createRadialGradient(0, 0, 4, 0, 0, 58);
  fill.addColorStop(0, "#4f0406");
  fill.addColorStop(0.3, "#74070a");
  fill.addColorStop(1, "#560406");
  g.fillStyle = fill;
  g.fillRect(-60, -60, 120, 120);
  g.globalCompositeOperation = "source-atop";
  g.lineCap = "round";
  g.filter = "blur(2px)";

  for (let i = 0; i < 4; i++) {
    const a = rand(3.4, 4.9);
    g.strokeStyle = "rgba(255,170,160," + rand(0.2, 0.45) + ")";
    g.lineWidth = rand(0.8, 2);
    g.beginPath();
    g.arc(0, 0, rand(7, 15), a, a + rand(0.2, 0.7));
    g.stroke();
  }

  return art;
}

// Wet piece of meat, some with a bone.
function meat(bone) {
  const art = sheet(34, 30);
  const g = art.g;

  if (bone) {
    line(g, [[0, 0], [12, -7]], "#d9cdb4", 4);
    line(g, [[12, -9], [14, -6]], "#efe6d2", 4.5);
  }

  g.fillStyle = "#5e0709";
  blob(g, -2, 1, 9.5, 0.3);
  g.fillStyle = "#a3191b";
  blob(g, -2.6, 0, 7.4, 0.3);
  g.fillStyle = "#cf4a45";
  blob(g, -4, -2, 3.6, 0.35);
  line(g, [[-6, 2], [0, 3]], "rgba(240,190,170,0.75)", 1.2);
  line(g, [[-6, -4], [-3, -5]], "rgba(255,235,230,0.85)", 1.3);
  return art;
}

// Copy of a pigeon or feather picture with blood only on its visible part.
function bloodied(source, splats, spots) {
  const c = document.createElement("canvas");
  c.width = source.c.width;
  c.height = source.c.height;
  const g = c.getContext("2d");
  g.scale(c.width / source.w, c.height / source.h);
  g.drawImage(source.c, 0, 0, source.w, source.h);
  g.globalCompositeOperation = "source-atop";

  for (const [x, y, size] of spots) {
    const s = pick(splats);
    g.drawImage(s.c, source.ox + x - s.ox * size, source.oy + y - s.oy * size, s.w * size, s.h * size);
  }

  return { ...source, c };
}

function line(g, points, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.beginPath();
  points.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y));
  g.stroke();
}

// Prepares wounded versions of pigeons that survive a hit, and of all dead ones.
function addBlood(art) {
  const splats = art.props.gore;
  const light = [[4, 6, 0.55], [-22, 16, 0.3]];
  const heavy = [[4, 6, 0.8], [-26, 14, 0.6], [30, -22, 0.5], [12, 34, 0.5]];

  for (const kind of ["normal", "fast", "fat"]) art.birds[kind].hit = bloodied(art.birds[kind].hit, splats, heavy);

  for (const pose of ["hit", "sit"]) art.birds.bare[pose] = bloodied(art.birds.bare[pose], splats, light);

  const wound = (kind, spots) => Object.fromEntries(Object.entries(art.birds[kind]).map(([pose, picture]) => [pose, pose === "hit" && kind === "fat" ? picture : bloodied(picture, splats, spots)]));
  art.birds.fatHurt = wound("fat", light);
  art.birds.bossHurt = wound("boss", light);
  art.birds.bossTorn = wound("boss", heavy);
  art.props.redFeathers = art.props.feathers.map(f => bloodied(f, splats, [[-12, 0, 0.5], [10, 2, 0.35]]));
}

async function loadArt() {
  const art = { birds: {}, cars: {}, shadows: {}, wrecks: {} };
  const birds = [];

  for (const kind of ["normal", "fast", "fat", "boss"]) {
    art.birds[kind] = {};

    for (const pose of POSES) {
      if (kind === "boss" && (pose === "strain" || pose === "relief")) continue;

      birds.push(art.birds[kind][pose] = picture(kind + "_" + pose, 200, 200));
    }
  }

  art.birds.bare = { hit: picture("bare_hit", 200, 200), sit: picture("bare_sit", 200, 200) };
  birds.push(art.birds.bare.hit, art.birds.bare.sit);
  CARS.forEach((type, i) => {
    art.cars[type] = picture("car" + i, 360, 190, 180, 180.5);
    art.shadows[type] = picture("shadow" + i, 480, 200, 240, 120.5);
    art.wrecks[type] = picture("wreck" + i, 360, 210, 180, 180.5);
  });
  art.guns = Object.fromEntries([["rifle", 0.512], ["sniper", 0.515], ["smg", 0.544]].map(([id, axis]) => [id, Array.from({ length: 13 }, (_, i) => picture(id + i, 620, 620, 620 * axis, 620))]));
  art.plate = picture("plate", PLATE.w, PLATE.h, 0, 0);
  art.props = {
    splats: [0, 1, 2, 3, 4].map(i => picture("splat" + i, 110, 140, 55, 50.4)),
    feathers: [0, 1, 2].map(i => picture("feather" + i, 60, 30)),
    poop: picture("poop", 50, 70),
    stone: picture("stone", 40, 40),
    sling: picture("sling", 140, 210, 70, 96.6),
    bucket: picture("bucket", 90, 100, 45, 56),
    owner: picture("owner", 170, 210),
    leaf: picture("leaf", 50, 30),
    casing: picture("casing", 34, 20),
    branch: picture("branch", 260, 120),
    people: [0, 1, 2, 3].map(i => frames("person" + i, 8, 3, 153, 153, 76.5, 148)),
    booms: [frames("boom0", 5, 5, 640, 640, 320, 320), frames("boom1", 5, 5, 420, 420, 210, 210)],
    fire: frames("fire", 6, 5, 80, 150, 40, 142),
    smoke: frames("smoke", 8, 1, 120, 120, 60, 60)
  };
  const loaded = [art.plate, ...Object.values(art.guns).flat(), ...birds, ...Object.values(art.cars), ...Object.values(art.shadows), ...Object.values(art.wrecks), ...Object.values(art.props).flat()];
  await Promise.all(loaded.map(a => a.ready));
  Object.assign(art.props, {
    drop: glow(14, [[0, "#fffdf2"], [0.7, "#f1eee0"], [1, "rgba(241,238,224,0)"]]),
    puff: glow(90, [[0, "rgba(236,232,222,0.55)"], [0.5, "rgba(236,232,222,0.28)"], [1, "rgba(236,232,222,0)"]]),
    flash: glow(130, [[0, "rgba(255,255,255,0.95)"], [0.25, "rgba(255,240,190,0.6)"], [1, "rgba(255,220,130,0)"]]),
    fluff: glow(26, [[0, "rgba(250,250,252,0.95)"], [0.45, "rgba(226,230,238,0.6)"], [1, "rgba(220,226,236,0)"]]),
    spark: glow(16, [[0, "#fff6cf"], [0.4, "#ffb63a"], [1, "rgba(255,120,20,0)"]]),
    hole: glow(20, [[0, "#050505"], [0.3, "#0c0b0b"], [0.38, "#c9cbd0"], [0.56, "#77797f"], [0.72, "rgba(30,30,32,0.45)"], [1, "rgba(30,30,32,0)"]]),
    splinter: chip(22, 5, "#b98a58", "#5b3a20"),
    shard: chip(13, 9, "rgba(235,248,255,0.95)", "rgba(150,190,205,0.8)"),
    flame: flame(),
    bubble: glow(36, [[0, "rgba(255,255,255,0.12)"], [0.72, "rgba(214,240,255,0.32)"], [0.88, "rgba(255,255,255,0.85)"], [1, "rgba(255,255,255,0)"]]),
    soot: glow(100, [[0, "rgba(8,7,6,0.85)"], [0.5, "rgba(10,9,8,0.5)"], [1, "rgba(10,9,8,0)"]]),
    blood: glow(11, [[0, "#a01012"], [0.45, "#7c080a"], [0.8, "#5c0507"], [1, "rgba(90,4,6,0)"]]),
    mist: glow(110, [[0, "rgba(140,10,12,0.7)"], [0.45, "rgba(120,8,11,0.34)"], [1, "rgba(130,8,12,0)"]]),
    gore: [9, 12, 15, 10, 18].map(bloodSplat),
    meat: [false, true, false, true].map(meat)
  });
  art.scraps = Object.fromEntries(CARS.map(type => [type, Array.from({ length: 9 }, () => scrap(art.cars[type].c))]));
  addBlood(art);
  return art;
}
