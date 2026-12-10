"use strict";
// ---------- Бесконечные жизни для сетевых игр ----------
// Проверенные POKE-патчи по памяти NETREADY (Z80 код).
// Формат записи:
//   p: [[bank, addr, val, orig], ...]  — патчи кода; bank=8 — активное адресное пространство, 0..7 — конкретная страница 128K (для >=0xC000).
//      Перед записью проверяем, что по адресу лежит именно orig (защита от несовпадения уровня/банка).
//   r: 1                               — многоуровневая/ленточная игра: перепроверяем патчи каждые 30 кадров после подгрузки уровней.
//   w: [[bank, addr, val, off, [sig...]], ...] — сигнатурные патчи для последующих уровней (Double Dragon Pt2..5, Altered Beast L2..5).
const NETCHEATS = {
  // ---- Plus (кооператив вдвоём) ----
  plus_exolon: { p: [[8, 0x9D1D, 0x00, 0x3D]] },                                                     // Exolon Plus: DEC A (8E7A общие жизни) -> NOP
  plus_rtype: { p: [[8, 0x91FE, 0x00, 0x35]] },                                                      // R-Type Plus: DEC (HL) (7AA0 общие жизни) -> NOP
  plus_lode: { p: [[8, 0x8A62, 0x00, 0x35]] },                                                       // Lode Runner Plus: DEC (HL) (9186 общие жизни) -> NOP

  // ---- Основные кооперативные и аркадные игры ----
  xecutor: { p: [[8, 0xD301, 0x00, 0x3D], [8, 0xD122, 0x00, 0x3D]] },                                // Xecutor (P1 + P2)
  ikari: { p: [[8, 0x9969, 0x00, 0x35]] },                                                           // Ikari Warriors (both)
  targetrenegade: { p: [[0, 0xEA07, 0xB6, 0x35]] },                                                  // Target Renegade (both)
  batty: { p: [[8, 0xBD35, 0x00, 0x3D]] },                                                           // Batty (both)
  zybex: { p: [[8, 0xB0DD, 0x00, 0x3D], [8, 0xB138, 0x00, 0x3D]] },                                  // Zybex (P1 + P2)
  doubledragon2: { p: [[8, 0x6C0A, 0x00, 0x3D], [8, 0x6C1D, 0x00, 0x3D], [8, 0x60D2, 0x00, 0x3D]], r: 1 }, // Double Dragon II (P1 + P2 + credits)
  doubledragon: {                                                                                     // Double Dragon (Pt1..Pt5)
    p: [[8, 0x933D, 0x00, 0x3D]], r: 1,
    w: [
      [8, 0x933D, 0x00, -3, [0xDD, 0x7E, 0x00, 0x3D, 0xDD, 0x77, 0x00]],
      [8, 0x93B7, 0x00, -3, [0xDD, 0x7E, 0x00, 0x3D, 0xDD, 0x77, 0x00]],
      [8, 0x93B5, 0x00, -3, [0xDD, 0x7E, 0x00, 0x3D, 0xDD, 0x77, 0x00]],
      [8, 0x93A2, 0x00, -3, [0xDD, 0x7E, 0x00, 0x3D, 0xDD, 0x77, 0x00]],
      [8, 0x93C0, 0x00, -3, [0xDD, 0x7E, 0x00, 0x3D, 0xDD, 0x77, 0x00]],
      [8, 0x93BA, 0x00, -3, [0xDD, 0x7E, 0x00, 0x3D, 0xDD, 0x77, 0x00]],
      [8, 0x945B, 0x00, -3, [0xDD, 0x7E, 0x00, 0x3D, 0xDD, 0x77, 0x00]]
    ]
  },
  goldenaxe: { p: [[8, 0xA802, 0xB6, 0x35]] },                                                       // Golden Axe (both)
  silkworm: { p: [[8, 0x94A4, 0xB6, 0x35]] },                                                        // Silkworm (both)
  turtles: { p: [[8, 0x7314, 0x00, 0x3D]] },                                                         // TMHT: The Coin-Op (both)
  victoryroad: { p: [[8, 0x87E0, 0xB6, 0x35]] },                                                     // Victory Road (P1 + P2)
  zx11: {                                                                                             // Altered Beast (credits + L1..L5 lives)
    p: [[8, 0x63F1, 0x00, 0x3D], [0, 0xEFA6, 0x00, 0x3D]], r: 1,
    w: [
      [0, 0xEFA6, 0x00, -3, [0xDD, 0x7E, 0x03, 0x3D, 0xFE, 0xFF]],
      [0, 0xF029, 0x00, -3, [0xDD, 0x7E, 0x03, 0x3D, 0xFE, 0xFF]],
      [0, 0xF136, 0x00, -3, [0xDD, 0x7E, 0x03, 0x3D, 0xFE, 0xFF]],
      [0, 0xEC0C, 0x00, -3, [0xDD, 0x7E, 0x03, 0x3D, 0xFE, 0xFF]],
      [0, 0xF05B, 0x00, -3, [0xDD, 0x7E, 0x03, 0x3D, 0xFE, 0xFF]]
    ]
  },
  zx47: { p: [[8, 0xAB5F, 0xB6, 0x35]] },                                                            // Bubble Bobble: DEC (IY+5C) -> OR (IY+5C) (both)
  zx131: { p: [[8, 0x9FA8, 0x00, 0x3D]] },                                                           // Guerrilla War (both)
  zx76: { p: [[8, 0xC8B7, 0xB6, 0x35], [8, 0xC8C7, 0xB6, 0x35]] },                                   // Double Dash (P1 + P2)
  zx99: { p: [[8, 0xC54D, 0x00, 0x3D], [8, 0xB587, 0x00, 0x3D]] },                                   // Fernandez Must Die (lives + energy)
  zx123: { p: [[8, 0x98C1, 0x3E, 0xCB], [8, 0x98C3, 0x32, 0xC2], [8, 0x98C4, 0xD7, 0x6B], [8, 0x98C5, 0x9A, 0x83]] }, // Gladiator (Never Die)
  zx307: { p: [[8, 0x8281, 0x00, 0x3D]] },                                                           // The Goonies
  zx66: { p: [[8, 0x9E42, 0x00, 0x35]] },                                                            // Crack Down (both)
  zx69: { p: [[8, 0x6BD2, 0x00, 0xED], [8, 0x6C03, 0x00, 0xED], [8, 0x8493, 0x00, 0xED], [8, 0x9DF9, 0x00, 0xED]] }, // Dandy (energy)
  zx79: { p: [[8, 0x907B, 0x00, 0x35], [8, 0x909A, 0x00, 0x35], [8, 0xA33E, 0x00, 0x01]] },          // Double Dragon III (P1 + P2 + credits)
  zx135: { p: [[8, 0x905B, 0x00, 0x35]] },                                                           // Helter Skelter
  zx241: { p: [[0, 0xC817, 0x00, 0x3D], [0, 0xE49F, 0x00, 0x3D]] },                                  // Rod-Land (P1 + P2, bank 0)
  zx248: { p: [[8, 0xB422, 0x00, 0x3D], [8, 0xB484, 0x00, 0x3D]] },                                  // Scramble Spirits (P1 + P2)
  zx356: { p: [[8, 0x6AC5, 0x00, 0x35], [8, 0xA557, 0x7E, 0x77], [0, 0xD1CD, 0x00, 0x91], [0, 0xD2FF, 0xB6, 0x35], [0, 0xD651, 0x00, 0x19]] }, // Xybots (credits + energy)
  zx92: { p: [[8, 0xA81E, 0xB6, 0x35], [8, 0xA85F, 0xB6, 0x35], [8, 0xAA78, 0xB7, 0x3D]] },          // Escape from the Planet of the Robot Monsters (P1 + P2 + credits)
  zx234: { p: [[8, 0xDD75, 0xBE, 0x35]] },                                                           // Rampage (energy)
  zx180: { p: [[8, 0x92E5, 0x00, 0x35], [8, 0x9328, 0x00, 0x35], [8, 0x9C7F, 0x00, 0x35]] },         // Last Duel (both)
  zx223: { p: [[8, 0x9394, 0x00, 0x01]] },                                                           // Pro Powerboat Simulator (both)
  zx238: { p: [[8, 0x96BB, 0xB7, 0x3D], [8, 0x9701, 0xB7, 0x3D]] },                                  // Revolver (P1 + P2)
  zx249: { p: [[8, 0x6D60, 0xC9, 0xCD]] },                                                           // Shackled (pulse)
  zx276: { p: [[8, 0xAC62, 0x00, 0x35], [8, 0xAD69, 0x00, 0x35]] },                                  // Star Pilot (P1 + P2)
  zx308: { p: [[8, 0xBCA6, 0x00, 0x35], [8, 0xC6EC, 0x00, 0x35]] },                                  // The Main Blow (jeep + helicopter)
  zx313: { p: [[0, 0xC42E, 0x00, 0x3D]] },                                                           // They Call Me Trooper (bank 0)
  zx320: { p: [[0, 0xF119, 0x00, 0x3D]] },                                                           // Toobin' (credits)
  zx339: { p: [[8, 0x8DF1, 0x00, 0x3D], [8, 0xAAD6, 0x00, 0x3D]] },                                  // Ultimate Combat Mission (P1 + P2)
  zx52: { p: [[8, 0x6398, 0x00, 0xCC], [8, 0x6399, 0x00, 0x72], [8, 0x639A, 0x00, 0x6F], [8, 0x63B3, 0x00, 0xCC], [8, 0x63B4, 0x00, 0x9E], [8, 0x63B5, 0x00, 0x6F]] }, // Captain Fizz (P1 + P2 energy)
  zx179: { p: [[8, 0xC843, 0x00, 0x3D]] },                                                           // Kung-Fu
  zx178: { p: [[8, 0xC843, 0x00, 0x3D]] },                                                           // Kung Fu
  zx291: { p: [[8, 0xCC72, 0x00, 0x35]] },                                                           // Sword Slayer
  zx325: { p: [[8, 0xD88C, 0x7E, 0x77]] },                                                           // Triple Comando
  zx17: { p: [[8, 0xEB5A, 0x00, 0x01]] },                                                            // ATV Simulator
  zx44: { p: [[8, 0xCA53, 0x00, 0x15]] },                                                            // Bruce Lee
  zx60: { p: [[8, 0xA4F6, 0xB6, 0x35]] },                                                            // CJ in the USA
  zx122: { p: [[8, 0xD85F, 0x00, 0x3D], [8, 0xD8D6, 0x00, 0x3D]] },                                  // Ghost Hunters (P1 + P2 energy)
  zx174: { p: [[8, 0xBAA4, 0xC9, 0x11]] },                                                           // Kikstart 2
  zx8: { p: [[8, 0x8EC8, 0x00, 0x3D], [8, 0x8EFF, 0x00, 0x05]], r: 1 },                              // Alien Storm (credits + energy)
  zx39: { p: [[8, 0xB6E2, 0xB7, 0x3D]], r: 1 },                                                      // Bonanza Bros.
  zx113: { p: [[8, 0xB852, 0xC9, 0x7E]], r: 1 },                                                     // Gauntlet (health)
  zx195: { p: [[8, 0xA2A9, 0x00, 0x3D], [8, 0xABD5, 0xC9, 0xB7], [8, 0xB2E5, 0xC9, 0xC8]], r: 1 },   // Mercs (credits + energy)
  zx305: { p: [[8, 0xB2B7, 0x00, 0x3D]] },                                                           // The Centurions (energy)
  zx33: { p: [[0, 0xCD39, 0x7E, 0x77], [0, 0xDE86, 0x7E, 0x77], [0, 0xE5B8, 0x7E, 0x77]] },          // Bloodwych (HP + vitality)
  zx321: { p: [[8, 0x675C, 0x00, 0x35]] },                                                           // Top Gun
  zx9: { p: [[8, 0xB98F, 0x00, 0x35]] },                                                             // Alien Syndrome (both)
  zx30: { p: [[8, 0x6F34, 0x00, 0x3D]] },                                                            // Blasteroids (credits)
  zx96: { p: [[0, 0xCB5E, 0x00, 0x3D], [0, 0xF43E, 0xB7, 0x91]] },                                   // Exterminator (credits + juice, bank 0)
  zx210: { p: [[8, 0xA7A6, 0xB7, 0x3D], [8, 0xA765, 0xB7, 0x3D]] },                                  // Operation Thunderbolt (P1 + P2 energy)
  zx228: { p: [[8, 0xF21F, 0x00, 0x0B]] },                                                           // Quadrax (Never Die)
  zx235: { p: [[8, 0x8988, 0x00, 0x3D], [8, 0x89E0, 0x00, 0x3D]] },                                  // Ramparts (P1 + P2 energy)
  zx239: { p: [[8, 0xA833, 0xB7, 0x3D], [8, 0xA846, 0xB7, 0x3D]] },                                  // Roadwars (P1 + P2)
  zx278: { p: [[8, 0xBA7F, 0xC9, 0xC8], [8, 0xBDE5, 0xC9, 0xC8]] },                                  // Storm (Agravain + Storm energy)
  zx109: { p: [[8, 0x8BB8, 0x00, 0x01], [8, 0x8BEF, 0x00, 0x01]] },                                  // Forgotten Worlds (P1 + P2)
  zx61: { p: [[8, 0xCCC9, 0xB6, 0x35]] },                                                            // CJ's Elephant Antics
  zx206: { p: [[8, 0xC0D5, 0x00, 0x2B], [8, 0xDAB9, 0x00, 0x19], [8, 0xC0FB, 0x00, 0x2B], [8, 0xDB07, 0x00, 0x19]] }, // Ninja Massacre (P1 + P2 strength)
  zx290: { p: [[1, 0xC257, 0x00, 0x35], [1, 0xC2D0, 0x00, 0x35]] },                                  // SWIV (P1 + P2, bank 1)
  zx212: { p: [[8, 0x8A6D, 0x00, 0x01], [8, 0x8A8D, 0x00, 0x01]], r: 1 },                            // Pang (P1 + P2)
  zx253: { p: [[8, 0x81A7, 0xB6, 0x35]], r: 1 },                                                     // Silent Shadow
  zx284: { p: [[0, 0xE92B, 0x00, 0x35], [0, 0xE93F, 0x00, 0x35]] },                                  // Super Space Invaders (P1 + P2)
  zx185: { p: [[8, 0xA678, 0xC9, 0x7E]] },                                                           // Line of Fire (immunity)
  zx148: { p: [[8, 0x8F20, 0x00, 0x3D], [8, 0x8FD8, 0x00, 0x3D]] },                                  // Ice Climber (P1 + P2)
  zx309: { p: [[8, 0xB733, 0x00, 0x3D]], r: 1 },                                                     // The Ninja Warriors (immunity)
  zx121: { p: [[8, 0xB391, 0x00, 0x77]] },                                                           // Ghost Castles (energy)
  zx337: { p: [[8, 0x72F2, 0x00, 0x3D], [8, 0x7241, 0xC9, 0xC8]], r: 1 },                            // U.N. Squadron (credits + energy)
  zx51: { p: [[8, 0x8F41, 0x00, 0x35]] },                                                            // Cannon Bubble (credits)
  zx114: { p: [[0, 0xE78D, 0xC9, 0x7E]] },                                                           // Gauntlet II (health)
  zx115: { p: [[3, 0xC012, 0xC9, 0x00]], r: 1 },                                                     // Gauntlet III (immunity, bank 3)
  zx28: { p: [[0, 0xE543, 0x00, 0x35], [0, 0xE826, 0x00, 0x35], [0, 0xE987, 0x00, 0x35], [0, 0xEA44, 0x00, 0x35], [0, 0xEAA5, 0x00, 0x35]] }, // Bedlam (both)
  zx24: { p: [[8, 0x7B50, 0x00, 0x3D]], r: 1 },                                                      // Battle City (both, self-modifying)
  zx31: { p: [[8, 0x9BDD, 0x00, 0xFF]] },                                                            // Blood Brothers (energy)
  zx86: { p: [[0, 0xDE38, 0x00, 0xED]] },                                                            // Dynasty Wars (energy)
  zx245: { p: [[8, 0xADFD, 0x2A, 0x22], [8, 0xAF33, 0x2A, 0x22]] },                                  // Sand Scorchers (P1 + P2)
  zx341: { p: [[0, 0xCDAA, 0x3A, 0x32], [0, 0xCDD1, 0x3A, 0x32]] }                                   // Vega Solaris (P1 + P2 energy)
};

function applyNetCheats(id, api, watchOnly) {
  const c = NETCHEATS[id];
  if (!c || !api || !api.peek || !api.poke) return 0;
  let n = 0;
  if (c.p && (!watchOnly || c.r)) {
    let allOk = true;
    for (const row of c.p) {
      const bank = row[0] === 8 ? undefined : row[0];
      const cur = api.peek(row[1], bank);
      if (row[3] !== undefined && cur !== row[3] && cur !== row[2]) {
        allOk = false;
        break;
      }
    }
    if (allOk) {
      for (const row of c.p) {
        const bank = row[0] === 8 ? undefined : row[0];
        const cur = api.peek(row[1], bank);
        if (row[3] === undefined || cur === row[3]) {
          api.poke(row[1], row[2], bank);
          n++;
        }
      }
    }
  }
  if (c.w) {
    for (const row of c.w) {
      const bank = row[0] === 8 ? undefined : row[0];
      const base = row[1] + row[3];
      const sig = row[4];
      let ok = true;
      for (let i = 0; i < sig.length; i++) {
        if (api.peek(base + i, bank) !== sig[i]) { ok = false; break; }
      }
      if (ok) { api.poke(row[1], row[2], bank); n++; }
    }
  }
  return n;
}
