"use strict";

// All user-visible texts in one place.
const TEXT = {
  title: "Holuby nad parkoviskom",
  intro: "Autá stoja pod stromami a na konároch si to holuby práve chystajú. Zostreľ ich skôr, než to pustia. Za body dostaneš pušku, lepšiu pušku a nakoniec samopal.",
  controls: "Myšou mieriš a strieľaš. Za body dostaneš novú zbraň automaticky. Zbrane prepínaš kolieskom myši alebo kliknutím na názov dole. Plným vedrom umyješ auto, stlač medzerník. Pozor, trafiť sa dá aj auto, strom a lampa!",
  sling: "Prak",
  rifle: "Puška",
  sniper: "Lepšia puška",
  smg: "Samopal",
  locked: "{0} {1}",
  unlocked: "Nová zbraň: {0}",
  howToSwitch: "Zbrane prepneš kolieskom myši",
  hitCar: "Pozor na auto!",
  hitLamp: "Rozbitá lampa!",
  branch: "Padá konár!",
  loading: "Načítavam…",
  failed: "Obrázky hry sa nenačítali. Skontroluj, či je v priečinku hry aj priečinok img.",
  play: "Hrať",
  again: "Ešte raz",
  paused: "Pauza",
  resume: "Pokračovať",
  best: "Rekord: {0}",
  score: "Body",
  boss: "Obrí holub",
  bossComing: "Letí obrí holub!",
  start: "Chráň autá!",
  lastMoment: "Na poslednú chvíľu!",
  midAir: "Vo vzduchu!",
  miss: "Vedľa",
  washReady: "Medzerník: umyť auto",
  washed: "Ako nové!",
  win: "Parkovisko zachránené!",
  lose: "Všetko je zasrané",
  winText: "Zachránené autá: {0} zo 4. Trafené holuby: {1}.",
  loseText: "Holuby vyhrali. Trafené holuby: {1}.",
  newBest: "Nový rekord!",
  angry: ["Moje auto!", "Včera umyté!", "Ja vás všetkých!", "Kto to zaplatí?!"]
};

document.getElementById("loading").textContent = TEXT.loading;
