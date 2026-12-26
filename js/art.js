"use strict";

const INK = "#20180f";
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
  }).then(() => c.decode());
  c.src = "img/" + name + ".webp";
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

function line(g, points, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.beginPath();
  points.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y));
  g.stroke();
}

async function loadArt() {
  const art = { birds: {}, cars: {}, shadows: {} };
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
    branch: picture("branch", 260, 120)
  };
  const loaded = [art.plate, ...Object.values(art.guns).flat(), ...birds, ...Object.values(art.cars), ...Object.values(art.shadows), ...Object.values(art.props).flat()];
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
    bubble: glow(36, [[0, "rgba(255,255,255,0.12)"], [0.72, "rgba(214,240,255,0.32)"], [0.88, "rgba(255,255,255,0.85)"], [1, "rgba(255,255,255,0)"]])
  });
  return art;
}
