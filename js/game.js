"use strict";

const $ = id => document.getElementById(id);
const WORLD = { w: 1600, h: 900 };
const CAR_X = [215, 605, 995, 1385];
const CAR_Y = 806;
const FONT = '"Baloo 2", system-ui, sans-serif';
const LEVEL_SECONDS = 70;
const CAR_SCALE = 2;
const MAX_BITS = TOUCH ? 260 : 520;
const MAX_BLOOD = TOUCH ? 150 : 320;

// Pigeon types: health, points, dirt per dropping, straining time and size.
const KINDS = {
  normal: { hp: 1, points: 10, dirt: 13, strain: 1.25, size: 1.3, speed: 1 },
  fast: { hp: 1, points: 20, dirt: 9, strain: 0.7, size: 1.12, speed: 1.7 },
  fat: { hp: 2, points: 30, dirt: 27, strain: 1.7, size: 1.6, speed: 0.75 }
};
const BOSS = { hp: [24, 34, 46, 60], points: 500, size: 3.1, dirt: 11 };

// Weapons: points to unlock, seconds between shots, damage, damage to a car, lost points, spread, recoil and barrel length.
const WEAPONS = [
  { id: "sling", need: 0, gap: 0.16, damage: 1, harm: 4, fine: 10, spread: 0, kick: 0 },
  { id: "rifle", need: 40, gap: 0.42, damage: 2, harm: 12, fine: 30, spread: 0, kick: 1, barrel: 446 },
  { id: "sniper", need: 250, gap: 0.26, damage: 3, harm: 14, fine: 30, spread: 0, kick: 1.25, barrel: 401 },
  { id: "smg", need: 700, gap: 0.09, damage: 1, harm: 4, fine: 10, spread: 15, kick: 0.45, barrel: 318, auto: true }
];
const GUN_SIZE = 620;
const GUN_PIVOT = { x: 800, y: 985 };
const TREE_LIMIT = 10;
const LAMPS = [20, 800, 1580];

// Bigger pigeons sit higher, so that their feet stay on the branch.
const perchY = (perch, k) => perch.y - 28 * (k.size - 1);

// Branch places above each car.
const PERCHES = CAR_X.flatMap((x, car) => [[-128, 330], [118, 290], [-92, 196], [132, 420]].map(([dx, y]) => ({ x: x + dx, y, car, bird: null })));

// Later some pigeons sit right on the car roofs.
CAR_X.forEach((x, car) => {
  const dx = [-20, -10, -5, 10][car];
  PERCHES.push({ x: x + dx, y: CAR_Y + CAR_TOPS[CARS[car]][180 + dx] - 48, car, roof: true, bird: null });
});

// People: which ones are women, and the two paths in front of the cars and behind them.
const WOMEN = [true, false, true, false];
const PATHS = [{ front: true, y: 866, size: 1.08 }, { front: false, y: 771, size: 0.97 }];
const STEP = { walk: 108, run: 115 };

const format = (text, ...values) => text.replace(/\{(\d)\}/g, (_, i) => values[i]);

class Game {
  constructor(art) {
    this.back = $("back");
    this.canvas = $("view");
    this.g = this.canvas.getContext("2d");
    this.sound = new Sound();
    this.birds = art.birds;
    this.props = art.props;
    this.carArt = art.cars;
    this.shadows = art.shadows;
    this.wrecks = art.wrecks;
    this.scraps = art.scraps;
    this.plate = art.plate;
    this.guns = art.guns;
    this.mouse = { x: 800, y: 400 };
    this.quality = 1;
    this.breeze = 0;
    this.frameTime = 1 / 60;
    this.slow = 0;
    this.best = Number(localStorage.getItem("pigeonBest")) || 0;
    this.mode = "menu";
    this.time = 0;
    this.last = performance.now();
    document.querySelectorAll("[data-text]").forEach(el => {
      el.textContent = TEXT[TOUCH && el.dataset.touch || el.dataset.text];
    });
    $("halt").ariaLabel = TEXT.paused;
    document.body.classList.toggle("is-touch", TOUCH);
    this.showBest();
    this.showTip();
    this.carTop = CAR_TOPS;
    this.reset();
    this.poseForMenu();
    this.resize();
    this.warm = 12;
    this.bindEvents();
    requestAnimationFrame(now => this.loop(now));
  }

  showBest() {
    $("best").textContent = this.best ? format(TEXT.best, this.best) : "";
  }

  // Phones where the page cannot be full screen get advice how to open the game better.
  showTip() {
    const inside = /FBAN|FBAV|FB_IAB|Messenger|Instagram/i.test(navigator.userAgent);
    const installed = navigator.standalone || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
    const wanted = inside || /iPhone|iPod/.test(navigator.userAgent) && !installed && !localStorage.getItem("pigeonTip");

    if (!TOUCH || !wanted) return;

    $("tipTitle").textContent = inside ? TEXT.insideTitle : TEXT.homeTitle;
    $("tipText").textContent = inside ? TEXT.insideText : TEXT.homeText;
    $("copy").classList.toggle("is-hidden", !inside);
    $("tip").classList.remove("is-hidden");
    $("tipClose").addEventListener("click", () => {
      if (!inside) localStorage.setItem("pigeonTip", "1");

      $("tip").classList.add("is-hidden");
    });
    $("copy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(location.href.split(/[?#]/)[0]);
        $("copy").textContent = TEXT.copied;
      } catch {
        $("copy").textContent = TEXT.copyFailed;
      }
    });
  }

  // A few pigeons sit around while the menu is open.
  poseForMenu() {
    [[0, "sit", "normal"], [3, "strain", "fat"], [5, "relief", "fast"], [10, "strain", "normal"], [13, "sit", "fat"], [15, "strain", "fast"]].forEach(([i, state, kind]) => {
      const k = KINDS[kind];
      this.flock.push({ kind, k, state, x: PERCHES[i].x, y: perchY(PERCHES[i], k), dir: i % 2 ? -1 : 1, clock: k.strain * 0.5, flap: i, flinch: 0, turn: 0, perch: null });
    });
  }

  // Shows every picture almost invisibly, so the graphics card has them ready.
  warmUp() {
    const g = this.g;
    g.globalAlpha = 0.01;

    for (const set of Object.values(this.birds)) for (const s of Object.values(set)) this.stamp(s, 800, 450);

    for (const s of [...Object.values(this.props), ...Object.values(this.guns)].flat()) this.stamp(s, 800, 450);

    for (const s of [...Object.values(this.carArt), ...Object.values(this.shadows), ...Object.values(this.wrecks), ...Object.values(this.scraps).flat()]) this.stamp(s, 800, 450);

    this.useWorld();

    for (const size of [26, 32, 38, 40, 62, 74, 76, 80]) this.write("0123456789+x " + TEXT.start + TEXT.miss + TEXT.midAir + TEXT.lastMoment, 800, 450, size, "#fff");

    g.globalAlpha = 1;
  }

  reset() {
    this.cars = CARS.map((type, i) => {
      const art = this.carArt[type];
      const paint = document.createElement("canvas");
      paint.width = art.w * CAR_SCALE;
      paint.height = art.h * CAR_SCALE;
      paint.getContext("2d").drawImage(art.c, 0, 0, paint.width, paint.height);
      return { type, x: CAR_X[i], paint, dirt: 0, harm: 0, holes: [], shown: 0, bump: 0, lost: 0, shine: 0, shout: "" };
    });

    for (const p of PERCHES) p.bird = null;

    Object.assign(this, { flock: [], drops: [], stones: [], bits: [], labels: [], blood: [], marks: [], lens: [], rings: [], slowTime: 0, boss: null, score: 0, weapon: 0, unlocked: 0, swap: 0, held: false, queued: false, flash: 0, tracer: null, branches: [], people: [], nextPerson: 3, booms: [], trees: CAR_X.map(() => 0), lamps: LAMPS.map(x => ({ x, broken: false })), hits: 0, streak: 0, bucket: 0, timer: 0, spawn: 0.1, cooldown: 0, pull: 0, shake: 0, ending: 0, over: 0, bossWarned: false });
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;

    // A phone held upright shows a request to turn it.
    if (TOUCH && h > w && this.mode === "play") this.show("pause");

    const sharp = Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / (w * h)));
    // The still background is always sharp; only the moving layer may get simpler.
    const ratio = sharp * this.quality;
    this.back.width = Math.round(w * sharp);
    this.back.height = Math.round(h * sharp);
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);

    // The 1600 x 900 playfield is always fully visible; scenery fills the rest.
    this.fit = Math.min(w / WORLD.w, h / WORLD.h);
    this.offX = (w - WORLD.w * this.fit) / 2;
    this.offY = h - WORLD.h * this.fit;
    // Edges for the controls; phones with a cutout in the display need a margin.
    const safe = getComputedStyle($("safe"));
    this.left = (parseFloat(safe.paddingLeft) - this.offX) / this.fit;
    this.right = (w - parseFloat(safe.paddingRight) - this.offX) / this.fit;
    this.k = this.fit * ratio;
    this.ratio = ratio;
    const g = this.back.getContext("2d");
    const art = this.plate;
    // On tall or very wide windows the picture grows just enough to cover everything.
    const grow = Math.max(1, (w / this.fit) / art.w, (h / this.fit) / art.h);
    g.imageSmoothingQuality = "high";
    g.setTransform(this.fit * sharp, 0, 0, this.fit * sharp, this.offX * sharp, this.offY * sharp);
    g.drawImage(art.c, 800 - (800 - PLATE.x) * grow, 900 - art.h * grow, art.w * grow, art.h * grow);
  }

  bindEvents() {
    addEventListener("resize", () => this.resize());
    addEventListener("pointermove", e => {
      // Only the finger that aims moves the gun.
      if (!TOUCH || e.pointerId === this.finger) this.point(e);
    });
    addEventListener("pointerdown", e => {
      if (e.target.closest("button")) return;

      const before = { ...this.mouse };
      this.point(e);

      if (this.mode === "play" && e.button === 0) {
        const picked = this.weaponAt(this.mouse.x, this.mouse.y);

        if (picked >= 0 || this.bucketAt(this.mouse.x, this.mouse.y)) {
          if (picked >= 0) this.choose(picked);
          else this.wash();

          if (TOUCH) this.mouse = before;

          return;
        }

        this.finger = e.pointerId;

        this.held = true;
        this.shoot();
      }
    });

    for (const name of ["pointerup", "pointercancel"]) {
      addEventListener(name, e => {
        if (!TOUCH || e.pointerId === this.finger) this.held = false;
      });
    }

    addEventListener("contextmenu", e => {
      if (TOUCH) e.preventDefault();
    });
    addEventListener("wheel", e => {
      if (this.mode === "play") this.choose(clamp(this.weapon + Math.sign(e.deltaY), 0, this.unlocked));
    });
    addEventListener("keydown", e => {
      if (e.repeat) return;

      if (e.code === "Space" && this.mode === "play") {
        e.preventDefault();
        this.wash();
      }

      const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);

      if (digit && this.mode === "play") this.choose(digit[1] - 1);

      if (e.code === "Escape") {
        if (this.mode === "play") this.show("pause");
        else if (this.mode === "pause") this.show("play");
      }
    });
    // Turning on full screen may take the focus away on phones, so only leaving the page counts there.
    (TOUCH ? document : window).addEventListener(TOUCH ? "visibilitychange" : "blur", () => {
      if (this.mode === "play") this.show("pause");
    });
    $("play").addEventListener("click", () => this.start());
    $("again").addEventListener("click", () => this.start());
    $("resume").addEventListener("click", () => {
      this.sound.init();
      this.fillScreen();
      this.show("play");
    });
    $("halt").addEventListener("click", () => this.show("pause"));
    $("turn").addEventListener("click", () => this.fillScreen());
  }

  // Phones that allow it switch to full screen and turn the picture themselves.
  async fillScreen() {
    if (!TOUCH) return;

    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: "hide" });

      await screen.orientation.lock("landscape");
    } catch {
      // The game works without it too.
    }
  }

  point(e) {
    this.mouse.x = (e.clientX - this.offX) / this.fit;
    this.mouse.y = (e.clientY - this.offY) / this.fit;
  }

  show(mode) {
    this.mode = mode;
    this.held = false;

    for (const id of ["menu", "pause", "end"]) $(id).classList.toggle("is-hidden", id !== mode);

    document.body.classList.toggle("is-playing", mode === "play");
  }

  start() {
    this.sound.init();
    this.fillScreen();
    this.reset();
    this.show("play");
    this.label(800, 470, TEXT.start, "#ffe45c", 76, 1.6);
    this.sound.tune([392, 523, 659]);
  }

  // Without a single car left it is a loss, even when the giant pigeon is dead.
  finish() {
    const bossDead = this.boss && this.boss.hp <= 0;
    const saved = this.cars.filter(c => !c.lost).length;
    const wrecks = this.cars.filter(c => c.wreck).length;
    const won = bossDead && saved > 0;

    if (won) this.score += saved * 100;

    const isBest = this.score > this.best;

    if (isBest) {
      this.best = this.score;
      localStorage.setItem("pigeonBest", this.best);
      this.showBest();
    }

    $("endTitle").textContent = won ? (saved === 4 ? TEXT.win : TEXT.winPart) : TEXT.gameOver;
    $("endScore").textContent = this.score;
    $("endText").textContent = format(won ? TEXT.winText : bossDead ? TEXT.loseLateText : wrecks > 1 ? TEXT.loseBoomText : TEXT.loseText, saved, this.hits) + (isBest ? " " + TEXT.newBest : "");
    this.sound.tune(won ? [523, 659, 784, 1046] : [392, 330, 262, 196]);
    this.show("end");
  }

  // ---------- Player actions ----------

  choose(index) {
    if (index === this.weapon || index > this.unlocked) return;

    this.weapon = index;
    this.swap = 1;
    this.cooldown = 0.25;
    this.queued = false;

    if (index) this.sound.play("bolt", 0.7);
  }

  // New weapons stay available even when points are lost later.
  checkUnlock() {
    const next = WEAPONS[this.unlocked + 1];

    if (!next || this.score < next.need) return;

    this.unlocked++;
    this.choose(this.unlocked);
    this.label(800, 400, format(TEXT.unlocked, TEXT[next.id]), "#ffd34d", 60, 2.6);
    this.label(800, 460, TOUCH ? TEXT.howToSwitchTouch : TEXT.howToSwitch, "#ffffff", 34, 2.6);
    this.sound.tune([523, 659, 784]);
  }

  shoot() {
    const weapon = WEAPONS[this.weapon];

    if (this.over > 0) return;

    if (this.cooldown > 0) {
      // A click made slightly too early is fired as soon as possible.
      this.queued = this.cooldown < 0.2;
      return;
    }

    this.queued = false;
    this.cooldown = weapon.gap;

    if (TOUCH) this.assist();

    this.pull = 1;
    const { x, y } = this.mouse;

    if (!this.weapon) {
      const time = 0.02 + Math.hypot(x - 800, y - 800) / 14000;
      this.stones.push({ x0: 800, y0: 800, x1: x, y1: y, t: 0, time, aimed: this.birdAt(x, y) });
      this.sound.shoot();
      return;
    }

    const tx = x + rand(-1, 1) * weapon.spread;
    const ty = y + rand(-1, 1) * weapon.spread;
    const tip = this.muzzle();
    this.flash = 0.055;
    this.flashTurn = rand(0, 6);
    this.tracer = { x: tip.x, y: tip.y, tx, ty };
    this.shake = Math.max(this.shake, weapon.kick * 5);
    this.sound.gun(weapon.id);
    this.bit(this.props.puff, tip.x, tip.y, Math.sin(tip.a) * 60, -Math.cos(tip.a) * 60 - 20, 0.7, 0.8 * weapon.kick + 0.3, -30);
    this.bit(this.props.casing, 800 + Math.sin(tip.a) * 170, 985 - Math.cos(tip.a) * 170, rand(190, 330), rand(-420, -300), 0.9, 0.9, 1300, rand(8, 18));
    this.land(tx, ty);
  }

  // Direction of the gun and position of the end of its barrel.
  muzzle() {
    const a = clamp(Math.atan2(this.mouse.x - GUN_PIVOT.x, GUN_PIVOT.y - this.mouse.y), -1.25, 1.25);
    const length = WEAPONS[this.weapon].barrel;
    return { a, x: GUN_PIVOT.x + Math.sin(a) * length, y: GUN_PIVOT.y - Math.cos(a) * length };
  }

  // A finger is less exact than a mouse, so a close miss is moved onto the pigeon.
  assist() {
    const { x, y } = this.mouse;

    if (this.birdAt(x, y) || this.personAt(x, y, true)) return;

    const bird = this.birdAt(x, y, 36);

    if (bird && !this.personAt(bird.x, bird.y, true)) this.mouse = { x: bird.x, y: bird.y };
  }

  // Nearest pigeon under the crosshair; wings and tail count too.
  birdAt(x, y, slack = 8) {
    let target = null;
    let near = 1;

    for (const b of this.flock) {
      const wide = b.state === "fly" || b.state === "leave" ? 1.15 : 1;
      const d = Math.hypot((x - b.x) / (62 * b.k.size * wide + slack), (y - b.y) / (50 * b.k.size * wide + slack));

      if (b.state !== "hit" && d < near) {
        near = d;
        target = b;
      }
    }

    return target;
  }

  // The shot hits whatever is under the crosshair when it arrives.
  land(x, y, aimed = null) {
    const boss = this.boss;

    if (boss && boss.hp > 0 && Math.hypot((x - boss.x) / 1.15, y - boss.y) < 118) {
      this.hitBoss(x, y);
      return;
    }

    const target = aimed && this.flock.includes(aimed) && aimed.state !== "hit" ? aimed : this.birdAt(x, y);

    const person = this.personAt(x, y, true);

    // People in front cover everything behind them.
    if (person) {
      this.hitPerson(person);
      return;
    }

    if (target) {
      this.hitBird(target);
      return;
    }

    const drop = this.drops.find(d => Math.hypot(x - d.x, y - d.y) < (TOUCH ? 62 : 44));

    if (drop) {
      drop.dead = true;
      this.reward(20, drop.x, drop.y, TEXT.midAir);
      this.spray(drop.x, drop.y, 14, 260);
      this.sound.splat();
      return;
    }

    this.streak = 0;
    this.hitAround(x, y);
  }

  // ---------- Stray shots ----------

  hitAround(x, y) {
    const weapon = WEAPONS[this.weapon];
    const car = this.cars.find(c => {
      const top = c.lost ? null : this.carTop[c.type][Math.round(x - c.x + 180)];
      return top !== null && top !== undefined && y > CAR_Y + top && y < CAR_Y - 4;
    });

    if (car) {
      const hole = { x: x - car.x + 180, y: y - CAR_Y + 180.5, size: this.weapon ? rand(0.85, 1.15) : 0.7 };
      car.holes.push(hole);
      this.drawHole(car, hole);
      this.fine(weapon.fine, x, y, TEXT.hitCar);
      this.sparks(x, y);
      this.sound.play("metal", 0.6);
      this.hurtCar(car, weapon.harm);
      return;
    }

    const person = this.personAt(x, y, false);

    if (person) {
      this.hitPerson(person);
      return;
    }

    const lamp = this.lamps.find(l => !l.broken && Math.abs(x - l.x) < 22 && Math.abs(y - 457) < 34);

    if (lamp) {
      lamp.broken = true;
      this.fine(50, x, y, TEXT.hitLamp);

      for (let i = 0; i < 26; i++) this.bit(this.props.shard, lamp.x + rand(-14, 14), 457 + rand(-20, 20), rand(-190, 190), rand(-240, 60), rand(0.6, 1), rand(0.5, 1.3), 1100, rand(-14, 14));

      this.sound.play("glass", 0.7);
      return;
    }

    const row = TREES[Math.floor((y - PLATE.y) / 10)];

    if (row && row[Math.floor((x - PLATE.x) / 10)] === "1") {
      this.hitTree(x, y, weapon.damage);
      return;
    }

    this.bit(this.props.puff, x, y, 0, -20, 0.35, 0.7);

    if (y > 690) this.sparks(x, y, 4);

    this.label(x, y - 20, TEXT.miss, "#ffffff", 26, 0.5);
  }

  // ---------- People ----------

  personAt(x, y, front) {
    return this.people.find(p => p.front === front && !p.panic && Math.abs(x - p.x) < 25 * p.size && y < p.y && y > p.y - 128 * p.size);
  }

  hitPerson(person) {
    this.streak = 0;
    this.fine(100, person.x, person.y - 175, TEXT.hitPerson);
    this.shake = Math.max(this.shake, 8);
    this.scare(person);
    person.shout = pick(TEXT.ouch);
    person.hop = 1;
  }

  // A scared person screams and runs away.
  scare(person) {
    if (person.panic) return;

    person.panic = true;
    person.shout = pick(TEXT.scared);
    person.shoutTime = 1.6;
    this.sound.play(person.woman ? "woman" : "man", 0.55, rand(0, 0.15));
  }

  updatePeople(dt) {
    this.nextPerson -= dt;
    const edge = this.offX / this.fit + 90;

    if (this.nextPerson < 0) {
      this.nextPerson = rand(2.5, 5.5);

      if (this.people.length < 4 && !this.ending) {
        const look = Math.floor(rand(0, 4));
        const dir = Math.random() < 0.5 ? -1 : 1;
        this.people.push({ ...pick(PATHS), look, woman: WOMEN[look], dir, x: dir > 0 ? -edge : WORLD.w + edge, speed: rand(80, 105), phase: rand(0, 1), panic: false, hop: 0, shoutTime: 0 });
      }
    }

    for (const p of this.people) {
      const speed = p.panic ? 340 : p.speed;
      p.x += p.dir * speed * dt;
      p.phase = (p.phase + speed * dt / (p.panic ? STEP.run : STEP.walk) / p.size) % 1;
      p.hop = Math.max(0, p.hop - dt * 2.4);
      p.shoutTime -= dt;
    }

    this.people = this.people.filter(p => p.dir > 0 ? p.x < WORLD.w + edge + 10 : p.x > -edge - 10);
  }

  drawPerson(p) {
    const frame = p.panic ? 12 + Math.floor(p.phase * 10) : Math.floor(p.phase * 12);
    this.stamp(this.props.soot, p.x, p.y - 2, 0.75, 0.13);
    // The pictures look to the left.
    this.stampFrame(this.props.people[p.look], frame, p.x, p.y - Math.sin(p.hop * Math.PI) * 46, -p.dir * p.size, p.size);
  }

  hitTree(x, y, damage) {
    for (let i = 0; i < 6; i++) this.bit(this.props.leaf, x + rand(-14, 14), y + rand(-14, 14), rand(-120, 120), rand(-120, 60), rand(1, 2), rand(0.35, 0.65), 140, rand(-6, 6));

    for (let i = 0; i < 5; i++) this.bit(this.props.splinter, x, y, rand(-240, 240), rand(-300, 40), rand(0.4, 0.8), rand(0.5, 1.1), 1000, rand(-16, 16));

    this.sound.thud();
    this.fine(5, x, y, "");
    const index = CAR_X.findIndex(cx => Math.abs(cx - x) < 195);

    if (index < 0) return;

    this.trees[index] += damage;

    if (this.trees[index] < TREE_LIMIT) return;

    // Too many hits: a branch breaks off above the car.
    this.trees[index] = 0;
    this.branches.push({ x: CAR_X[index] + rand(-50, 50), y: Math.min(y, 430), vy: 20, turn: 0, spin: rand(-1.4, 1.4), life: 0 });
    this.label(x, y - 60, TEXT.branch, "#ff9d8a", 38, 1.3);
    this.sound.play("snap", 1);
  }

  updateBranches(dt) {
    for (const b of this.branches) {
      if (b.down) {
        b.life -= dt;
        continue;
      }

      b.vy += 1000 * dt;
      b.y += b.vy * dt;
      b.turn += b.spin * dt;
      const car = this.cars.find(c => !c.lost && Math.abs(c.x - b.x) < 150);
      const ground = car ? CAR_Y + (this.carTop[car.type][Math.round(b.x - car.x + 180)] || -60) - 12 : CAR_Y - 4;

      if (b.y < ground) continue;

      b.y = ground;
      b.down = true;
      b.life = 1.4;
      this.shake = 12;
      this.sound.play("snap", 0.8);

      for (let i = 0; i < 16; i++) this.bit(this.props.leaf, b.x + rand(-80, 80), b.y, rand(-240, 240), rand(-280, -40), rand(0.8, 1.6), rand(0.4, 0.7), 300, rand(-6, 6));

      if (car) {
        this.sound.play("metal", 0.9);
        this.hurtCar(car, 18);
      }
    }

    this.branches = this.branches.filter(b => !b.down || b.life > 0);
  }

  fine(points, x, y, text) {
    const lost = Math.min(this.score, points);
    this.score -= lost;

    if (lost) this.label(x, y - 24, "\u2212" + lost, "#ff7a5c", 34, 0.8);

    if (text) this.label(x, y - 62, text, "#ffffff", 28, 0.9);
  }

  sparks(x, y, count = 12, force = 1) {
    for (let i = 0; i < count; i++) this.bit(this.props.spark, x, y, rand(-380, 380) * force, rand(-420, 60) * force, rand(0.15, 0.4) * force, rand(0.4, 1), 900);
  }

  drawHole(car, hole) {
    const g = car.paint.getContext("2d");
    const art = this.props.hole;
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.scale(CAR_SCALE, CAR_SCALE);
    g.drawImage(art.c, hole.x - art.ox * hole.size, hole.y - art.oy * hole.size, art.w * hole.size, art.h * hole.size);
    g.restore();
  }

  hurtCar(car, harm) {
    car.harm += harm;
    car.bump = 1;

    if (!car.lost && car.dirt + car.harm >= 100) this.explode(car);
  }

  // A car shot to pieces blows up and only a burnt wreck stays.
  explode(car) {
    const y = CAR_Y - 70;
    car.lost = 0.001;
    car.wreck = true;
    car.rise = 0;
    car.lift = -520;
    car.turn = 0;
    car.spin = rand(-0.5, 0.5);
    car.shout = pick(TEXT.angry);
    this.shake = 30;
    this.slowTime = 0.14;
    this.booms.push({ art: 0, x: car.x, y: y - 60, t: 0, size: 1.25 }, { art: 1, x: car.x - 90, y: y + 10, t: -0.12, size: 1 }, { art: 1, x: car.x + 100, y: y - 20, t: -0.22, size: 1.1 });
    this.rings.push({ x: car.x, y, t: 0, size: 420, color: "255,214,150" });
    this.bit(this.props.flash, car.x, y, 0, 0, 0.3, 7);
    this.sound.play("boom", 1);
    this.sound.play("glass", 0.5, 0.05);
    this.sparks(car.x, y, 40, 2.2);
    const pieces = this.scraps[car.type];

    for (let i = 0; i < 20; i++) this.bit(pieces[i % 9], car.x + rand(-110, 110), y, rand(-620, 620), rand(-1000, -250), rand(1.2, 1.9), rand(0.6, 1.25), 1300, rand(-14, 14));

    for (let i = 0; i < 24; i++) this.bit(this.props.shard, car.x + rand(-80, 80), y - 30, rand(-520, 520), rand(-760, -100), rand(0.7, 1.3), rand(0.6, 1.3), 1200, rand(-14, 14));

    this.people.forEach(p => this.scare(p));
    this.clearRoof(car, true);
  }

  // Pigeons leave the roof of a lost car; an explosion takes those nearby.
  clearRoof(car, blast) {
    for (const b of this.flock) {
      if (b.state === "hit" || b.state === "leave") continue;

      if (blast && Math.hypot(b.x - car.x, b.y - CAR_Y + 80) < 230) {
        this.leavePerch(b);
        b.state = "hit";
        this.blowUp(b);
      } else if (b.perch && b.perch.roof && CAR_X[b.perch.car] === car.x) {
        this.leavePerch(b);
        b.state = "leave";
        b.vx = b.dir * 420;
        b.vy = -330;
      }
    }
  }

  // Flying wreck, fire and smoke of damaged cars.
  updateCar(c, dt) {
    if (c.wreck && c.lift !== null) {
      c.lift += 1500 * dt;
      c.rise += c.lift * dt;
      c.turn += c.spin * dt;

      if (c.rise > 0) {
        c.rise = 0;
        c.turn = 0;
        c.lift = null;
        c.bump = 1;
        this.shake = Math.max(this.shake, 14);
        this.sound.play("metal", 0.9);
        this.sound.thud();

        for (let i = 0; i < 8; i++) this.bit(this.props.puff, c.x + rand(-150, 150), CAR_Y, rand(-90, 90), -20, 0.7, rand(0.8, 1.5));
      }
    }

    const heat = c.wreck ? Math.max(0.15, 1 - c.lost / 9) : c.lost ? 0 : clamp((c.harm - 40) / 60, 0, 1);

    if (Math.random() < heat * dt * 9) this.bit(this.props.smoke, c.x + (c.wreck ? rand(-90, 90) : 110), CAR_Y + (c.wreck ? -115 : -80), rand(-14, 26), rand(-80, -45), rand(1.2, 2.2), rand(0.5, 1.1) * (c.wreck ? 1.4 : 0.8), -30);
  }

  drawFire(x, y, size, shift) {
    this.stampFrame(this.props.fire, Math.floor(this.time * 26 + shift) % 30, x, y, size, size);
  }

  // A car leaves when dirt and damage together are too much.
  checkCar(car) {
    if (car.lost || car.dirt + car.harm < 100) return;

    car.lost = 0.001;
    car.shout = TEXT.angry[this.cars.filter(c => c.lost).length - 1];
    this.shake = 14;
    this.clearRoof(car, false);
    this.sound.alarm();
  }

  get multiplier() {
    return Math.min(5, 1 + Math.floor(this.streak / 5));
  }

  reward(points, x, y, text) {
    this.streak++;
    const gained = points * this.multiplier;
    this.score += gained;
    this.checkUnlock();
    this.label(x, y - 46, "+" + gained, "#ffe45c", 38, 0.8);

    if (text) this.label(x, y - 88, text, "#ffffff", 32, 0.9);

    const before = this.bucket;
    this.bucket = Math.min(1, this.bucket + 1 / 14);

    if (before < 1 && this.bucket === 1) this.sound.tune([660, 880]);
  }

  hitBird(b) {
    b.hp -= WEAPONS[this.weapon].damage;
    this.feathers(b.x, b.y, b.hp > 0 ? 6 : 16, b.kind);
    this.bit(this.props.flash, b.x, b.y, 0, 0, 0.14, 1.3);

    if (b.hp > 0) {
      b.flinch = 0.25;
      b.hurt = true;
      this.bleed(b.x, b.y, 14, 330);
      this.sound.squawk(true);
      return;
    }

    this.hits++;
    const late = b.state === "strain" && b.clock < b.k.strain * 0.4;
    this.reward(b.k.points * (late ? 2 : 1), b.x, b.y, late ? TEXT.lastMoment : "");
    this.leavePerch(b);
    b.state = "hit";
    this.blowUp(b);
  }

  // Every hit ends in one of several ways; guns are wilder than the slingshot.
  blowUp(b) {
    const gun = this.weapon > 0;
    const roll = Math.random();
    b.vx = clamp((b.x - 800) * 0.4 + rand(-160, 160), -420, 420);
    b.vy = -560;
    b.spin = rand(-11, 11);
    b.age = 0;
    b.fate = "fall";
    b.ground = rand(822, 868);

    if (roll < (gun ? 0.26 : 0.36)) {
      // All feathers fly off and the bare pigeon drops to the ground.
      b.fate = "bare";
    } else if (roll < (gun ? 0.32 : 0.46)) {
      b.fate = "far";
      b.vy = -330;
      b.spin = rand(14, 20) * (Math.random() < 0.5 ? -1 : 1);
    } else if (gun && roll < 0.42 && !this.flock.some(o => o.fate === "glass")) {
      b.fate = "glass";
      b.spin = rand(-9, 9);
      b.x0 = b.x;
      b.y0 = b.y;
      b.x1 = clamp(b.x, 330, 1270);
      b.y1 = rand(300, 400);
    } else if (roll < (gun ? 0.86 : 0.62)) {
      b.fate = "burst";
      b.dead = true;
    }

    const burst = b.fate === "burst";
    this.bleed(b.x, b.y, (burst ? 62 : 30) * (gun ? 1 : 0.7), burst ? 620 : 430, burst ? 9 : 2);

    if (burst && gun && Math.random() < 0.45) this.splashLens(b.x + rand(-160, 160), clamp(b.y + rand(-60, 160), 130, 620), rand(0.9, 1.7), 2.2);

    const count = (b.fate === "burst" ? 30 : b.fate === "bare" ? 34 : 16) * (gun ? 1 : 0.7);
    this.feathers(b.x, b.y, count, b.kind);

    for (let i = 0; i < count; i++) {
      const a = rand(0, 6.28);
      const v = rand(60, 430);
      this.bit(i % 3 ? this.props.blood : this.props.fluff, b.x, b.y, Math.cos(a) * v, Math.sin(a) * v, rand(0.35, 0.9), rand(0.4, 1.3), 60);
    }

    this.bit(this.props.flash, b.x, b.y, 0, 0, 0.18, gun ? 2.6 : 1.7);
    this.rings.push({ x: b.x, y: b.y, t: 0, size: b.fate === "burst" ? 230 : 140 });
    this.shake = Math.max(this.shake, gun ? 9 : 6);
    this.slowTime = this.weapon === 3 ? 0.03 : 0.07;
    this.sound.pop(burst ? 1 : 0.6);
    this.sound.splat();
    this.sound.squawk(b.kind === "fat");
  }

  // Movement of a pigeon after it was hit.
  updateHit(b, dt) {
    b.age += dt;

    if (b.fate === "glass") {
      // Smacks into the screen, then slides down.
      const t = Math.min(1, b.age / 0.22);
      b.x = b.x0 + (b.x1 - b.x0) * t;
      b.y = b.y0 + (b.y1 - b.y0) * t;
      b.zoom = 1 + t * t * 1.7;

      if (t < 1) {
        b.turn += b.spin * dt;
      } else {
        if (!b.smacked) {
          b.smacked = true;
          b.turn = rand(-0.35, 0.35);
          this.shake = 16;
          this.sound.splat();
          this.splashLens(b.x, b.y, 4.2, 3);
          this.splashLens(b.x + rand(-190, 190), b.y + rand(-110, 110), 1.7, 2.6);
        }

        b.y1 += Math.max(0, b.age - 0.55) * 1500 * dt;
      }

      b.dead = b.y > 1250;
      return;
    }

    if (b.fate === "far") {
      // Shrinks into the distance and ends as a twinkle.
      b.zoom = Math.max(0, 1 - b.age / 0.95);
      b.x += b.vx * dt;
      b.y += b.vy * dt * b.zoom;
      b.turn += b.spin * dt;

      if (Math.random() < 0.5) this.bit(this.props.fluff, b.x, b.y, 0, 0, 0.5, b.zoom, 0);

      if (b.zoom < 0.08) {
        b.dead = true;
        this.bit(this.props.flash, b.x, b.y, 0, 0, 0.35, 0.7);
        this.sound.twinkle();
      }

      return;
    }

    if (b.landed) {
      // Stands ashamed for a moment, then runs away.
      b.landed += dt;

      if (b.landed > 0.75) b.x += b.dir * 560 * dt;

      b.y = b.ground - 48 * b.k.size - (b.landed > 0.75 ? Math.abs(Math.sin(b.landed * 17)) * 24 : 0);
      b.turn = b.landed > 0.75 ? Math.sin(b.landed * 17) * 0.13 : 0;
      b.dead = Math.abs(b.x - 800) > 1500;
      return;
    }

    // Leaves a trail of blood in the air.
    b.drip = (b.drip || 0) - dt;

    if (b.drip < 0) {
      b.drip = 0.03;
      this.bleed(b.x, b.y, 1, 70);
    }

    b.vy += 1500 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.turn += b.spin * dt;

    if (b.fate === "bare" && b.vy > 0 && b.y > b.ground - 34 * b.k.size) {
      if (!b.bounced) {
        b.bounced = true;
        b.vy = -330;
        b.vx *= 0.4;
        this.sound.thud();
        this.bleed(b.x, b.ground - 20, 14, 260);
      } else {
        b.landed = 0.001;
        b.dir = b.x < 800 ? -1 : 1;
      }
    }

    if (b.fate === "fall" && b.vy > 0 && b.y > b.ground) {
      // Bursts on the ground.
      b.dead = true;
      this.bleed(b.x, b.ground - 14, 34, 420, 6);
      this.sound.splat();
      return;
    }

    b.dead = b.y > 1050 || Math.abs(b.x - 800) > 1500;
  }

  hitBoss(x, y) {
    const boss = this.boss;
    boss.hp -= WEAPONS[this.weapon].damage;
    boss.flinch = 0.12;
    this.feathers(x, y, 5);
    this.bleed(x, y, this.weapon === 3 ? 13 : 24, 400, this.weapon === 3 ? 0 : 1);
    this.bit(this.props.flash, x, y, 0, 0, 0.14, 1.6);
    this.reward(5 + WEAPONS[this.weapon].damage * 3, x, y, "");
    this.sound.squawk(true);

    if (boss.hp > 0) return;

    this.score += BOSS.points;
    this.hits++;
    this.label(boss.x, boss.y - 130, "+" + BOSS.points, "#ffe45c", 74, 1.6);
    this.shake = 22;
    this.ending = 2.6;
    boss.vy = -500;

    for (let i = 0; i < 4; i++) {
      this.feathers(boss.x + rand(-90, 90), boss.y + rand(-70, 70), 14);
      this.bleed(boss.x + rand(-90, 90), boss.y + rand(-70, 70), 60, 800, 7);
      this.splashLens(rand(250, 1350), rand(140, 560), rand(1.4, 3), 2.8);
    }

    this.sound.splat();

    this.drops = [];
    this.sound.tune([262, 392, 523, 784]);
  }

  get dirtiest() {
    return this.cars.filter(c => !c.lost && c.dirt > 0).sort((a, b) => b.dirt - a.dirt)[0];
  }

  // Cleans the dirtiest car, or says why it is not possible.
  wash() {
    const dirty = this.dirtiest;

    if (this.bucket < 1 || !dirty) {
      this.labels = this.labels.filter(l => !l.advice);
      this.label(800, 520, this.bucket < 1 ? TEXT.washEmpty : TEXT.washClean, "#bff3ff", 38, 1.4);
      this.labels.at(-1).advice = true;
      return;
    }

    this.bucket = 0;
    dirty.dirt = 0;
    dirty.shine = 1;
    const g = dirty.paint.getContext("2d");
    g.clearRect(0, 0, dirty.paint.width, dirty.paint.height);
    g.drawImage(this.carArt[dirty.type].c, 0, 0, dirty.paint.width, dirty.paint.height);
    dirty.holes.forEach(hole => this.drawHole(dirty, hole));

    for (let i = 0; i < 26; i++) this.bit(this.props.bubble, dirty.x + rand(-150, 150), CAR_Y - rand(10, 130), rand(-40, 40), rand(-150, -30), rand(0.6, 1.3), rand(0.4, 1.2), -20);

    this.label(dirty.x, CAR_Y - 175, TEXT.washed, "#bff3ff", 40, 1.2);
    this.sound.wash();
  }

  // ---------- Effects ----------

  bit(art, x, y, vx, vy, life, size, gravity = 0, spin = 0) {
    if (this.bits.length < MAX_BITS) this.bits.push({ art, x, y, vx, vy, life, max: life, size, gravity, spin, frame: art.cols ? Math.floor(rand(0, art.cols * art.rows)) : 0, turn: rand(0, 6) * (spin ? 1 : 0) });
  }

  feathers(x, y, count, kind = "normal") {
    const clean = this.props.feathers;
    const red = this.props.redFeathers;

    for (let i = 0; i < count; i++) this.bit((i % 2 ? red : clean)[kind === "fast" ? 2 : i % 4 < 2 ? 0 : 1], x, y, rand(-330, 330), rand(-380, 120), rand(0.8, 1.9), rand(0.4, 0.95), 240, rand(-6, 6));
  }

  spray(x, y, count, speed) {
    for (let i = 0; i < count; i++) this.bit(this.props.drop, x, y, rand(-speed, speed), rand(-speed * 1.3, 0), rand(0.3, 0.6), rand(0.4, 1.1), 900);
  }

  label(x, y, text, color, size, life) {
    this.labels.push({ x: clamp(x, 120, 1480), y: Math.max(70, y), text, color, size, life, max: life });
  }

  // ---------- Blood ----------

  // Splash which soon disappears; flat ones lie on the ground.
  mark(art, x, y, size, flat = 0.38, life = rand(1.2, 2.2)) {
    if (this.marks.length > 140) this.marks.shift();

    this.marks.push({ art, x, y, size, flat, life, max: life, turn: rand(-0.3, 0.3) });
  }

  // Throws blood and pieces of meat around and stains the leaves behind.
  bleed(x, y, count, speed, pieces = 0) {
    const { blood, meat, gore, mist } = this.props;

    for (let i = 0; i < count + pieces; i++) {
      if (this.blood.length >= MAX_BLOOD) break;

      const a = rand(0, 6.28);
      const v = speed * Math.sqrt(rand(0.02, 1));
      const solid = i >= count;
      this.blood.push({ art: solid ? pick(meat) : blood, solid, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, size: solid ? rand(0.8, 1.6) : rand(0.35, 1.15), turn: rand(0, 6), spin: rand(-14, 14), ground: rand(818, 884), trail: 0 });
    }

    if (count < 12) return;

    for (let i = 0; i < 3; i++) this.bit(mist, x + rand(-24, 24), y + rand(-24, 24), rand(-50, 50), rand(-50, 30), rand(0.35, 0.7), rand(0.7, 1.4), 50);

    for (let i = 0; i < count / 3; i++) {
      const px = x + (rand(-1, 1) + rand(-1, 1)) * speed * 0.16;
      const py = y + (rand(-1, 1) + rand(-1, 1)) * speed * 0.14;
      const row = TREES[Math.floor((py - PLATE.y) / 10)];

      if (row && row[Math.floor((px - PLATE.x) / 10)] === "1") this.mark(i % 4 ? blood : pick(gore), px, py, i % 4 ? rand(0.2, 0.7) : rand(0.12, 0.34), rand(0.6, 1));
    }
  }

  updateBlood(dt) {
    for (const p of this.blood) {
      p.vy += 1250 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.turn += p.spin * dt;

      if (p.solid) {
        p.trail -= dt;

        if (p.trail < 0) {
          p.trail = 0.035;
          this.bit(this.props.blood, p.x, p.y, 0, 0, 0.35, rand(0.3, 0.7), 500);
        }
      }

      // Blood disappears as soon as it lands; nothing stays on cars or on the ground.
      p.dead = p.vy > 0 && p.y > p.ground;
    }

    this.blood = this.blood.filter(p => !p.dead);

    for (const m of this.marks) m.life -= dt;

    this.marks = this.marks.filter(m => m.life > 0);

    for (const s of this.lens) {
      s.life -= dt;
      s.runs.forEach(run => {
        run.length += run.speed * dt * Math.min(1, s.life / s.max);
      });
    }

    this.lens = this.lens.filter(s => s.life > 0);
  }

  // Blood on the screen slowly runs down and disappears.
  splashLens(x, y, size, life) {
    if (this.lens.length > 7) this.lens.shift();

    const runs = Array.from({ length: Math.ceil(size * 1.6) }, () => ({ x: rand(-17, 17) * size, length: 0, speed: rand(25, 95), width: rand(3, 7) }));
    this.lens.push({ art: pick(this.props.gore), x, y, size, turn: rand(0, 6.28), life, max: life, runs });
  }

  drawLens() {
    const g = this.g;

    for (const s of this.lens) {
      g.globalAlpha = 0.88 * Math.min(1, s.life / s.max * 2.2);
      this.useWorld();

      for (const run of s.runs) line(g, [[s.x + run.x, s.y], [s.x + run.x, s.y + 10 * s.size + run.length]], "#5f0507", run.width);

      this.stamp(s.art, s.x, s.y, s.size, s.size, s.turn);
    }

    g.globalAlpha = 1;
  }

  // ---------- Pigeons ----------

  leavePerch(b) {
    if (b.perch) b.perch.bird = null;

    b.perch = null;
  }

  spawnBird(progress) {
    const free = PERCHES.filter(p => !p.bird && (!p.roof || progress > 0.1) && !this.cars[p.car].lost);

    if (!free.length) return;

    const roll = Math.random();
    const kind = progress > 0.3 && roll < 0.2 ? "fat" : progress > 0.15 && roll < 0.45 ? "fast" : "normal";
    const k = KINDS[kind];
    const perch = pick(free);
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side < 0 ? -120 : WORLD.w + 120;
    const y = rand(60, 330);
    const time = Math.hypot(perch.x - x, perchY(perch, k) - y) / (620 * k.speed);
    const bird = { kind, k, perch, x, y, x0: x, y0: y, state: "fly", t: 0, time: Math.max(0.6, time), clock: 0, hp: k.hp, dir: -side, left: kind === "fast" ? 3 : 2, flap: rand(0, 6), flinch: 0, spin: 0, turn: 0 };
    perch.bird = bird;
    this.flock.push(bird);

    if (Math.random() < 0.4) this.sound.coo();
  }

  updateBird(b, dt) {
    b.flap += dt * 22 * b.k.speed;
    b.flinch = Math.max(0, b.flinch - dt);

    if (b.state === "fly") {
      b.t = Math.min(1, b.t + dt / b.time);
      const t = b.t * b.t * (3 - 2 * b.t);
      b.x = b.x0 + (b.perch.x - b.x0) * t;
      b.y = b.y0 + (perchY(b.perch, b.k) - b.y0) * t - Math.sin(t * Math.PI) * 60;

      if (b.t >= 1) {
        b.state = "sit";
        b.clock = rand(0.35, 1.1) / b.k.speed;
        b.dir = Math.random() < 0.5 ? -1 : 1;
      }
    } else if (b.state === "hit") {
      this.updateHit(b, dt);
    } else if (b.state === "leave") {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.turn += b.spin * dt;
      b.dead = b.y > 1000 || b.y < -140 || Math.abs(b.x - 800) > 1500;
    } else {
      b.clock -= dt;

      if (b.clock > 0) return;

      if (b.state === "sit" && this.cars[b.perch.car].lost) {
        b.left = 0;
      }

      if (b.state === "sit" && b.left > 0) {
        b.state = "strain";
        b.clock = b.k.strain;
      } else if (b.state === "strain") {
        b.state = "relief";
        b.clock = 0.55;
        b.left--;
        this.release(b.x - b.dir * 22 * b.k.size, b.y + 34 * b.k.size, b.k.dirt, b.kind === "fat" ? 1.6 : b.kind === "fast" ? 0.8 : 1);
      } else if (b.left > 0) {
        b.state = "sit";
        b.clock = rand(0.6, 1.5) / b.k.speed;
      } else {
        this.leavePerch(b);
        b.state = "leave";
        b.vx = b.dir * 520;
        b.vy = -260;
      }
    }
  }

  release(x, y, dirt, size) {
    this.drops.push({ x, y, vy: 60, dirt, size });
    this.sound.release(size > 1.3);
  }

  updateBoss(dt) {
    const b = this.boss;
    b.flap += dt * 13;
    b.flinch = Math.max(0, b.flinch - dt);

    if (b.hp <= 0) {
      b.vy += 900 * dt;
      b.y += b.vy * dt;

      if (b.y < 1000) this.bleed(b.x + rand(-60, 60), b.y + rand(-50, 50), 3, 260);

      b.turn += dt * 3.5;
      return;
    }

    b.x += b.dir * (230 + (1 - b.hp / b.full) * 215) * dt;
    b.y = 285 + Math.sin(this.time * 2.1) * 70;

    if (b.x < 150) b.dir = 1;

    if (b.x > 1450) b.dir = -1;

    b.clock -= dt;
    b.strain = b.clock < 0.4;

    if (b.clock <= 0) {
      b.clock = rand(0.95, 1.35);

      for (let i = -1; i <= 1; i++) this.drops.push({ x: b.x + i * 52, y: b.y + 95 + rand(-16, 16), vy: 40, dirt: BOSS.dirt, size: 1.15 });

      this.sound.release(true);
    }
  }

  // ---------- Droppings and cars ----------

  updateDrops(dt) {
    for (const d of this.drops) {
      d.vy += 760 * dt;
      d.y += d.vy * dt;

      for (const car of this.cars) {
        const local = Math.round(d.x - car.x + 180);
        const top = car.lost ? null : this.carTop[car.type][local];

        if (top !== null && top !== undefined && d.y > CAR_Y + top) {
          this.dirtyCar(car, d, top);
          break;
        }
      }

      if (!d.dead && d.y > CAR_Y + 20) {
        d.dead = true;
        this.mark(pick(this.props.splats), d.x, CAR_Y + 22, 0.8 * d.size, 0.42, 3);
        this.spray(d.x, CAR_Y + 14, 6, 180);
        this.sound.splat();
      }
    }

    this.drops = this.drops.filter(d => !d.dead);
  }

  dirtyCar(car, d, top) {
    d.dead = true;
    car.dirt = Math.min(100, car.dirt + d.dirt);
    car.bump = 1;
    this.shake = Math.max(this.shake, 4 * d.size);
    this.spray(d.x, CAR_Y + top, 12, 280);
    this.sound.splat();

    // The splat becomes a permanent part of the car picture.
    const art = pick(this.props.splats);
    const g = car.paint.getContext("2d");
    const size = d.size * rand(0.95, 1.3);
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.scale(CAR_SCALE, CAR_SCALE);
    g.translate(d.x - car.x + 180, top + 180.5 + 12);
    g.drawImage(art.c, -art.ox * size, -art.oy * size, art.w * size, art.h * size);
    g.restore();

    this.checkCar(car);
  }

  // ---------- Frame ----------

  updatePlay(dt) {
    this.timer += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.cooldown <= 0 && (this.queued || this.held && WEAPONS[this.weapon].auto)) this.shoot();

    this.updateBranches(dt);
    this.updatePeople(dt);
    const progress = this.timer / LEVEL_SECONDS;
    this.spawn -= dt;

    if (progress < 1 && this.spawn <= 0) {
      this.spawn = Math.max(0.48, 1.05 - progress * 0.6) * rand(0.75, 1.25);
      this.spawnBird(progress);
    }

    if (progress >= 1 && !this.bossWarned) {
      this.bossWarned = true;
      this.bossIn = 2.6;
      this.label(800, 470, TEXT.bossComing, "#ff9d8a", 80, 2.2);
      this.sound.tune([196, 185, 175, 131]);

      for (const b of this.flock) b.left = Math.min(b.left, 1);
    }

    if (this.bossWarned && !this.boss) {
      this.bossIn -= dt;

      if (this.bossIn <= 0) this.boss = { x: -220, y: 245, dir: 1, hp: BOSS.hp[this.unlocked], full: BOSS.hp[this.unlocked], flap: 0, clock: 1.6, flinch: 0, vy: 0, turn: 0, strain: false };
    }

    for (const b of this.flock) this.updateBird(b, dt);

    this.flock = this.flock.filter(b => !b.dead);

    if (this.boss) this.updateBoss(dt);

    this.updateDrops(dt);

    if (this.over > 0) {
      this.over -= dt;

      if (this.over <= 0) this.finish();
    } else if (this.cars.every(c => c.lost)) {
      // The last car is gone: no more shooting, only a moment to see it.
      this.over = 2.2;
      this.held = false;
      this.labels = [];
      this.label(800, 440, TEXT.gameOver, "#ff5a48", 130, 2.4);
    } else if (this.ending > 0) {
      this.ending -= dt;

      if (this.ending <= 0) this.finish();
    }
  }

  step(real) {
    // A short slow motion gives every hit more weight.
    const dt = this.slowTime > 0 ? real * 0.22 : real;
    this.slowTime = Math.max(0, this.slowTime - real);
    this.time += dt;
    this.pull *= Math.exp(-(this.weapon ? 13 : 9) * dt);
    this.swap = Math.max(0, this.swap - dt * 5);
    this.flash = Math.max(0, this.flash - dt);
    this.shake *= Math.exp(-9 * dt);

    if (this.mode === "play") this.updatePlay(dt);

    for (const s of this.stones) {
      s.t += dt / s.time;

      if (s.t >= 1 && this.mode === "play") this.land(s.x1, s.y1, s.aimed);
    }

    this.stones = this.stones.filter(s => s.t < 1);

    for (const c of this.cars) {
      c.shown += (c.dirt + c.harm - c.shown) * Math.min(1, dt * 8);
      c.bump *= Math.exp(-7 * dt);
      c.shine = Math.max(0, c.shine - dt);

      if (c.lost) c.lost += dt;

      this.updateCar(c, dt);
    }

    this.breeze -= dt;

    if (this.breeze < 0) {
      this.breeze = rand(0.5, 1.4);
      this.bit(this.props.leaf, rand(-300, 1900), rand(60, 330), rand(20, 90), 20, rand(4, 6), rand(0.3, 0.6), 22, rand(-2.5, 2.5));
    }

    for (const b of this.bits) {
      b.life -= dt;
      b.vy += b.gravity * dt;
      b.vx *= Math.exp(-1.6 * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.turn += b.spin * dt;
    }

    this.updateBlood(dt);

    for (const ring of this.rings) ring.t += dt / 0.38;

    this.rings = this.rings.filter(ring => ring.t < 1);

    for (const boom of this.booms) boom.t += dt / 1.15;

    this.booms = this.booms.filter(boom => boom.t < 1);

    for (const l of this.labels) l.life -= dt;

    this.bits = this.bits.filter(b => b.life > 0);
    this.labels = this.labels.filter(l => l.life > 0);
  }

  stamp(art, x, y, sx = 1, sy = 1, turn = 0) {
    const g = this.g;
    const k = this.k;
    const c = Math.cos(turn) * k;
    const s = Math.sin(turn) * k;
    g.setTransform(c * sx, s * sx, -s * sy, c * sy, this.viewX + x * k, this.viewY + y * k);
    g.drawImage(art.c || art, -art.ox, -art.oy, art.w, art.h);
  }

  // Draws one frame of a picture with many frames.
  stampFrame(art, index, x, y, sx = 1, sy = 1) {
    const g = this.g;
    const k = this.k;
    const w = art.c.width / art.cols;
    const h = art.c.height / art.rows;
    g.setTransform(k * sx, 0, 0, k * sy, this.viewX + x * k, this.viewY + y * k);
    g.drawImage(art.c, index % art.cols * w, Math.floor(index / art.cols) * h, w, h, -art.ox, -art.oy, art.w, art.h);
  }

  write(text, x, y, size, color, align = "center") {
    const g = this.g;
    g.font = "800 " + size + "px " + FONT;
    g.textAlign = align;
    g.lineWidth = Math.max(3, size * 0.11);
    g.strokeStyle = "rgba(24,18,14,0.78)";
    g.strokeText(text, x, y);
    g.fillStyle = color;
    g.fillText(text, x, y);
  }

  useWorld() {
    this.g.setTransform(this.k, 0, 0, this.k, this.viewX, this.viewY);
  }

  draw() {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.lineJoin = "round";
    this.viewX = this.offX * this.ratio + rand(-1, 1) * this.shake * this.k;
    this.viewY = this.offY * this.ratio + rand(-1, 1) * this.shake * this.k;

    for (const m of this.marks) {
      g.globalAlpha = 0.9 * Math.min(1, m.life / m.max * 1.8);
      this.stamp(m.art, m.x, m.y, m.size, m.size * m.flat, m.turn);
    }

    g.globalAlpha = 1;

    for (const p of this.people) if (!p.front) this.drawPerson(p);

    this.cars.forEach(c => this.drawCar(c));

    for (const p of this.people) if (p.front) this.drawPerson(p);

    for (const b of this.branches) {
      g.globalAlpha = b.down ? Math.min(1, b.life * 2) : 1;
      this.stamp(this.props.branch, b.x, b.y, 1, 1, b.turn);
    }

    g.globalAlpha = 1;

    for (const b of this.flock) if (b.fate !== "glass") this.drawBird(b);

    if (this.boss) this.drawBoss();

    this.useWorld();

    for (const ring of this.rings) {
      const out = 1 - (1 - ring.t) ** 3;
      g.strokeStyle = "rgba(" + (ring.color || "214,40,36") + "," + 0.6 * (1 - ring.t) + ")";
      g.lineWidth = 8 * (1 - ring.t) + 1;
      g.beginPath();
      g.arc(ring.x, ring.y, ring.size * out, 0, 7);
      g.stroke();
    }

    for (const d of this.drops) this.stamp(this.props.poop, d.x, d.y, d.size, d.size * (0.9 + d.vy / 2600));

    // Fast drops are stretched in the direction of flight.
    for (const p of this.blood) {
      if (p.solid) this.stamp(p.art, p.x, p.y, p.size, p.size, p.turn);
      else this.stamp(p.art, p.x, p.y, p.size * (1 + Math.hypot(p.vx, p.vy) / 260), p.size, Math.atan2(p.vy, p.vx));
    }

    for (const b of this.bits) {
      g.globalAlpha = Math.min(1, b.life / b.max * 2);

      if (b.art.cols) this.stampFrame(b.art, b.frame, b.x, b.y, b.size * (2 - b.life / b.max), b.size * (2 - b.life / b.max));
      else this.stamp(b.art, b.x, b.y, b.size, b.size, b.turn);
    }

    for (const boom of this.booms) {
      if (boom.t < 0) continue;

      g.globalAlpha = Math.min(1, (1 - boom.t) * 4);
      this.stampFrame(this.props.booms[boom.art], Math.floor(boom.t * 25), boom.x, boom.y - boom.t * 70, boom.size, boom.size);
    }

    g.globalAlpha = 1;

    if (this.warm > 0) {
      this.warm--;
      this.warmUp();
    }

    if (this.mode === "play" || this.mode === "pause") {
      if (this.weapon) this.drawGun();
      else this.drawSling();

      this.drawLens();

      for (const b of this.flock) if (b.fate === "glass") this.drawBird(b);

      this.drawHud();
    }
  }

  drawCar(c) {
    const art = this.carArt[c.type];
    let x = c.x;
    let y = CAR_Y;

    if (c.wreck) {
      this.drawWreck(c);
      return;
    }

    if (c.lost) {
      // The owner appears, shouts and drives away.
      const t = c.lost;
      const go = Math.max(0, t - 1.9);
      x += (c.x < 800 ? -1 : 1) * go * go * 900;

      if (Math.abs(x - 800) > 1700) return;

      if (t < 2) {
        const up = Math.min(1, t * 5) * Math.min(1, (2 - t) * 5);
        this.stamp(this.props.owner, x, y - 40 - up * 150 + Math.sin(t * 28) * 3, 1, 1, Math.sin(t * 20) * 0.06);
      } else if (Math.random() < 0.5) {
        this.bit(this.props.puff, x, y - 20, rand(-60, 60), -40, 0.5, rand(0.5, 1));
      }

      y += Math.sin(t * 50) * 1.5;
    }

    const squash = 1 - Math.sin(c.bump * Math.PI) * 0.05;
    const paint = Object.assign(c.paint, { w: art.w, h: art.h, ox: art.ox, oy: art.oy });
    this.stamp(this.shadows[c.type], x, CAR_Y);
    this.stampCar(paint, x, y, squash);

    if (c.lost) {
      if (c.lost < 2) {
        this.useWorld();
        this.write(c.shout, clamp(x, 180, 1420), y - 300, 38, "#ff9d8a");
      }

      return;
    }

    // A badly damaged car already burns a little.
    if (c.harm > 70) this.drawFire(x + 110, y - 58, 0.35 + (c.harm - 70) / 60, 0);

    if (c.shine > 0) this.stamp(this.props.flash, x + 90 - c.shine * 180, y - 90, c.shine, c.shine);

    if (this.mode === "play" || this.mode === "pause") {
      this.useWorld();
      this.bar(x - 80, y + 36, 160, 12, c.shown / 100, c.shown > 66 ? "#e8533f" : c.shown > 33 ? "#f3a53a" : "#7cc96b");

      // Damage which cannot be washed off is darker.
      if (c.harm) this.bar(x - 80, y + 36, 160, 12, Math.min(c.shown, c.harm) / 100, "#7d2a22", false);
    }
  }

  drawWreck(c) {
    const g = this.g;
    const t = c.lost - 1.5;
    this.stamp(this.props.soot, c.x, CAR_Y + 4, 2.3, 0.4);
    this.stamp(this.shadows[c.type], c.x, CAR_Y);

    // The owner looks at what is left.
    if (t > 0 && t < 2) this.stamp(this.props.owner, c.x, CAR_Y - 40 - Math.min(1, t * 5, (2 - t) * 5) * 150 + Math.sin(t * 28) * 3, 1, 1, Math.sin(t * 20) * 0.06);

    this.stamp(this.wrecks[c.type], c.x, CAR_Y + c.rise, 1, 1 - Math.sin(c.bump * Math.PI) * 0.06, c.turn);
    const heat = Math.max(0, 1 - c.lost / 9);

    if (c.lift === null && heat > 0.05) {
      g.globalAlpha = Math.min(1, heat * 2);
      [[-105, -40, 0.75], [-30, -62, 1.05], [48, -56, 0.95], [112, -36, 0.7]].forEach(([dx, dy, size], i) => this.drawFire(c.x + dx, CAR_Y + dy, size * (0.5 + heat * 0.6), i * 9));
      g.globalAlpha = 1;
    }

    if (t > 0 && t < 2) {
      this.useWorld();
      this.write(c.shout, clamp(c.x, 180, 1420), CAR_Y - 300, 38, "#ff9d8a");
    }
  }

  stampCar(paint, x, y, squash) {
    const g = this.g;
    g.setTransform(this.k * (2 - squash), 0, 0, this.k * squash, this.viewX + x * this.k, this.viewY + y * this.k);
    g.drawImage(paint, -paint.ox, -paint.oy, 360, 190);
  }

  bar(x, y, w, h, value, color, back = true) {
    const g = this.g;

    if (back) {
      g.fillStyle = "rgba(15,18,24,0.62)";
      g.beginPath();
      g.roundRect(x - 3, y - 3, w + 6, h + 6, h / 2 + 3);
      g.fill();
    }

    if (value > 0.01) {
      const fw = Math.max(h, w * Math.min(1, value));
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(x, y, fw, h, h / 2);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.28)";
      g.beginPath();
      g.roundRect(x + h * 0.3, y + h * 0.16, fw - h * 0.6, h * 0.26, h * 0.13);
      g.fill();
    }
  }

  drawBird(b) {
    const s = b.k.size;
    const art = this.birds[b.hurt && b.kind === "fat" ? "fatHurt" : b.kind];

    if (b.state === "hit") {
      const picture = b.fate === "bare" ? this.birds.bare[b.landed ? "sit" : "hit"] : art.hit;
      const zoom = s * (b.zoom || 1);
      const flat = b.smacked ? 1.12 : 1;
      this.stamp(picture, b.x, b.y, zoom * b.dir * flat, zoom, b.turn);
      return;
    }

    if (b.state === "strain") {
      // Shakes harder and harder before letting go.
      const t = 1 - b.clock / b.k.strain;
      const j = 1.5 + t * 5;
      this.stamp(art.strain, b.x + rand(-j, j), b.y + 6 * t, s * b.dir * (1 + t * 0.08), s * (1 - t * 0.1));

      return;
    }

    let pose = b.state;

    if (b.state === "fly" || b.state === "leave") {
      pose = "fly" + Math.floor(b.flap) % 6;

      if (b.state === "fly") b.dir = b.perch.x > b.x0 ? 1 : -1;
    }

    const bob = b.state === "sit" ? Math.sin(this.time * 5 + b.flap * 0.02) * 1.5 : 0;
    const flinch = 1 + b.flinch * 0.6;
    this.stamp(art[pose], b.x, b.y + bob, s * b.dir * flinch, s * flinch, b.turn);
  }

  drawBoss() {
    const b = this.boss;
    const pose = b.hp <= 0 ? "hit" : "fly" + Math.floor(b.flap) % 6;
    const j = b.strain && b.hp > 0 ? 6 : 0;
    const size = BOSS.size * (1 + b.flinch * 0.5);
    const set = b.hp < b.full * 0.4 ? "bossTorn" : b.hp < b.full * 0.85 ? "bossHurt" : "boss";
    this.stamp(this.birds[set][pose], b.x + rand(-j, j), b.y + rand(-j, j), size * b.dir, size, b.turn);
  }

  drawGun() {
    const g = this.g;
    const weapon = WEAPONS[this.weapon];
    const { a, x, y } = this.muzzle();
    const back = this.pull * 34 * weapon.kick + this.swap * 330;
    const px = GUN_PIVOT.x - Math.sin(a) * back;
    const py = GUN_PIVOT.y + Math.cos(a) * back;

    if (this.flash > 0) {
      const t = this.tracer;
      this.useWorld();
      line(g, [[t.x + (t.tx - t.x) * 0.25, t.y + (t.ty - t.y) * 0.25], [t.tx, t.ty]], "rgba(255,226,150,0.55)", 3);
      const fx = x - Math.sin(a) * (back - 4);
      const fy = y + Math.cos(a) * (back - 4);
      this.stamp(this.props.flash, fx, fy, 1.5 * weapon.kick + 0.7, 1.5 * weapon.kick + 0.7);
      this.stamp(this.props.flame, fx, fy, 0.8 + weapon.kick * 0.5, 1 + weapon.kick * 0.5, a);
    }

    const frame = clamp(Math.round(a / (Math.PI / 18)) + 6, 0, 12);
    this.stamp(this.guns[weapon.id][frame], px, py, 1, 1, a - this.pull * 0.02 * weapon.kick);
  }

  drawSling() {
    const g = this.g;
    const x = 800;
    const y = 842;
    const a = Math.atan2(this.mouse.y - y, this.mouse.x - x);
    const px = x - Math.cos(a) * 40 * (1 - this.pull);
    const py = y - 48 - Math.sin(a) * 40 * (1 - this.pull);
    this.useWorld();
    line(g, [[x + 36, y - 58], [px, py]], "#5c120c", 8);
    this.stamp(this.props.sling, x, y + this.swap * 200);
    this.useWorld();
    line(g, [[x - 36, y - 58], [px, py]], "#a3241a", 8);
    line(g, [[x - 36, y - 60], [px, py - 2]], "rgba(255,170,150,0.5)", 2);

    if (this.cooldown <= 0.08) this.stamp(this.props.stone, px, py, 1.1, 1.1);

    for (const s of this.stones) {
      const t = Math.min(1, s.t);
      const size = 1.5 - t * 0.7;
      this.stamp(this.props.stone, s.x0 + (s.x1 - s.x0) * t, s.y0 + (s.y1 - s.y0) * t, size, size, t * 4);
    }
  }

  drawHud() {
    const g = this.g;
    const { left, right } = this;
    this.useWorld();
    this.write(String(this.score), left + 30, 66, 62, "#fff8e7", "left");

    if (this.multiplier > 1) this.write("x" + this.multiplier, left + 32, 116, 42, "#ffe45c", "left");

    if (this.boss && this.boss.hp > 0) {
      this.write(TEXT.boss, 800, 44, 34, "#fff8e7");
      this.bar(560, 60, 480, 18, this.boss.hp / this.boss.full, "#e8533f");
    } else if (!this.bossWarned) {
      this.bar(600, 32, 400, 12, this.timer / LEVEL_SECONDS, "#f3a53a");
      this.stamp(this.birds.boss.sit, 600 + 400 * Math.min(1, this.timer / LEVEL_SECONDS), 40, 0.5, 0.5);
    }

    this.drawWeapons();

    // Bucket fills with every hit.
    const dirty = this.dirtiest;
    const full = this.bucket >= 1;
    const ready = full && dirty;
    const pulse = (ready ? 1 + Math.sin(this.time * 9) * 0.07 : 0.9) * (TOUCH ? 1.35 : 1);
    g.globalAlpha = full ? 1 : 0.75;
    this.stamp(this.props.bucket, right - (TOUCH ? 80 : 60), TOUCH ? 80 : 62, pulse, pulse);
    g.globalAlpha = 1;
    this.useWorld();
    this.bar(right - (TOUCH ? 290 : 250), 54, 130, 14, this.bucket, "#5cc3ec");

    if (ready) {
      this.write(TOUCH ? TEXT.washReadyTouch : TEXT.washReady, right - 25, TOUCH ? 182 : 136, 28, "#bff3ff", "right");
      // A bucket also stands at the car which will be washed.
      this.stamp(this.props.bucket, dirty.x + 118, CAR_Y + 34 - Math.abs(Math.sin(this.time * 4)) * 10, pulse * 0.72, pulse * 0.72);
      this.useWorld();
    }

    // The finger covers the target, so automatic fire shows where it aims.
    if (TOUCH && this.held && WEAPONS[this.weapon].auto) {
      g.strokeStyle = "rgba(255,255,255,0.85)";
      g.lineWidth = 5;
      g.beginPath();
      g.arc(this.mouse.x, this.mouse.y, 78, 0, 7);
      g.stroke();
    }

    for (const p of this.people) if (p.shoutTime > 0) this.write(p.shout, clamp(p.x, 180, 1420), p.y - 150 * p.size, 30, "#ffffff");

    for (const l of this.labels) {
      const t = 1 - l.life / l.max;
      const pop = t < 0.15 ? 0.6 + t / 0.15 * 0.4 : 1;
      g.globalAlpha = Math.min(1, l.life / l.max * 3);
      this.write(l.text, l.x, l.y - t * 34, Math.round(l.size * pop), l.color);
    }

    g.globalAlpha = 1;
  }

  // Full bucket works as a button, in the corner and at the car which needs it.
  bucketAt(x, y) {
    if (this.bucket < 1 || !this.dirtiest) return false;

    return Math.hypot(x - this.right + 70, y - 66) < (TOUCH ? 100 : 60) || Math.hypot(x - this.dirtiest.x - 118, y - CAR_Y - 34) < (TOUCH ? 58 : 36);
  }

  // Place of a weapon name: a row of small names, or a column of big buttons for fingers.
  weaponBox(i) {
    const left = this.left;

    if (TOUCH) return { x: left + 14, y: 820 - i * 70, w: 196, h: 62 };

    return { x: left + 22 + i * 158, y: 864, w: 150, h: 28 };
  }

  // Index of the weapon whose name is under the mouse, or -1.
  weaponAt(x, y) {
    return WEAPONS.findIndex((_, i) => {
      const box = this.weaponBox(i);
      return i <= this.unlocked && x > box.x && x < box.x + box.w && y > box.y - 4 && y < box.y + box.h + 4;
    });
  }

  // Weapon list with keys and points needed.
  drawWeapons() {
    const g = this.g;
    this.useWorld();
    g.textAlign = "center";
    g.font = "800 " + (TOUCH ? 23 : 19) + "px " + FONT;

    WEAPONS.forEach((weapon, i) => {
      // Fingers need space, so only the next locked weapon is shown.
      if (TOUCH && i > this.unlocked + 1) return;

      const { x, y, w, h } = this.weaponBox(i);
      const open = i <= this.unlocked;
      const active = i === this.weapon;
      g.fillStyle = active ? "rgba(255,176,46,0.95)" : open ? "rgba(15,18,24,0.72)" : "rgba(15,18,24,0.42)";
      g.beginPath();
      g.roundRect(x, y, w, h, h * 0.32);
      g.fill();

      if (!open && i === this.unlocked + 1) {
        g.fillStyle = "rgba(255,176,46,0.45)";
        g.beginPath();
        g.roundRect(x, y, Math.max(h * 0.64, w * Math.min(1, this.score / weapon.need)), h, h * 0.32);
        g.fill();
      }

      g.fillStyle = active ? "#2a1303" : open ? "#fff" : "rgba(255,255,255,0.72)";
      g.fillText(open ? (TOUCH ? "" : i + 1 + "  ") + TEXT[weapon.id] : format(TEXT.locked, TEXT[weapon.id], weapon.need), x + w / 2, y + h / 2 + (TOUCH ? 8 : 6));
    });
  }

  // Slow machines get a lower resolution automatically.
  watchSpeed(dt) {
    this.frameTime += (dt - this.frameTime) * 0.06;
    this.slow = this.frameTime > 1 / 48 ? this.slow + dt : 0;

    if (this.slow > 2.5 && this.quality > (TOUCH ? 0.5 : 0.75)) {
      this.quality *= 0.86;
      this.slow = 0;
      this.frameTime = 1 / 60;
      this.resize();
    }
  }

  loop(now) {
    requestAnimationFrame(next => this.loop(next));
    const dt = (now - this.last) / 1000;
    this.last = now;

    if (this.mode === "pause") return;

    // The first seconds of a game are loading, not a slow machine.
    if (dt < 0.1 && this.mode === "play" && this.timer > 4) this.watchSpeed(dt);

    this.step(clamp(dt, 0, 0.04));
    this.draw();
  }
}

let game;
Promise.all([loadArt(), document.fonts.load("800 40px " + FONT, "Až")]).then(([art]) => {
  game = new Game(art);
  document.body.classList.add("is-ready");
}).catch(error => {
  $("loading").textContent = TEXT.failed;
  console.error(error);
});
