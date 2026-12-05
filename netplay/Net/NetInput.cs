using System;
using System.Collections.Generic;

namespace Bumpy.ZX.Net
{
    /// <summary>
    /// What one player sends per frame: one 32-bit word, independent of his keyboard/gamepad and of the game.
    /// Low bits — logical buttons (the game profile turns them into Spectrum keys / Kempston for this player);
    /// bits 16-23 — one raw Spectrum key (menus, "press 2 for two players", typing a name), so any game is usable
    /// even without a profile.
    /// </summary>
    public static class NetInput
    {
        public const uint Up = 1 << 0, Down = 1 << 1, Left = 1 << 2, Right = 1 << 3, Fire = 1 << 4, Fire2 = 1 << 5,
            Fire3 = 1 << 6, Start = 1 << 7, Pause = 1 << 8;
        public static readonly string[] ButtonNames = { "up", "down", "left", "right", "fire", "fire2", "fire3", "start", "pause" };
        public const int ButtonCount = 9;

        /// <summary>The 40 Spectrum keys in matrix order (half-row by half-row); a raw key is sent as index + 1.</summary>
        public static readonly string[] ZxKeys =
        {
            "CAPS", "Z", "X", "C", "V",  "A", "S", "D", "F", "G",  "Q", "W", "E", "R", "T",  "1", "2", "3", "4", "5",
            "0", "9", "8", "7", "6",  "P", "O", "I", "U", "Y",  "ENTER", "L", "K", "J", "H",  "SPACE", "SYM", "M", "N", "B",
        };
        const int RawShift = 16;
        const uint RawMask = 0x3Fu << RawShift, RawCaps = 1u << 22, RawSym = 1u << 23;

        public static int KeyIndex(string zxKey) => Array.IndexOf(ZxKeys, zxKey.ToUpperInvariant());

        /// <summary>Adds a raw Spectrum key (one per frame; CAPS / SYM can be held with it).</summary>
        public static uint WithRaw(uint input, string zxKey, bool caps = false, bool sym = false)
        {
            int i = KeyIndex(zxKey);
            if (i < 0) throw new ArgumentException("unknown Spectrum key " + zxKey);
            input = (input & ~RawMask) | ((uint)(i + 1) << RawShift);
            if (caps) input |= RawCaps;
            if (sym) input |= RawSym;
            return input;
        }

        public static void ApplyRaw(Spectrum zx, uint input)
        {
            int k = (int)((input & RawMask) >> RawShift);
            if (k >= 1 && k <= 40) zx.SetKey(ZxKeys[k - 1], true);
            if ((input & RawCaps) != 0) zx.SetKey("CAPS", true);
            if ((input & RawSym) != 0) zx.SetKey("SYM", true);
        }
    }

    /// <summary>How one player's logical buttons reach the Spectrum: the Spectrum keys (or K_* Kempston) per button.</summary>
    public sealed class PlayerMap
    {
        public readonly List<string>[] Keys = new List<string>[NetInput.ButtonCount];
        public string Scheme = "none";

        public PlayerMap() { for (int i = 0; i < Keys.Length; i++) Keys[i] = new List<string>(); }

        /// <summary>
        /// Standard ZX controls: kempston; sinclair1 (Interface 2 port 1 = keys 6 7 8 9 0: left right down up fire);
        /// sinclair2 (port 2 = keys 1 2 3 4 5); cursor (5 8 6 7 0: left right down up fire); qaop (Q A O P, fire SPACE);
        /// none. A per-button line of the profile adds/overrides keys.
        /// </summary>
        public static PlayerMap FromScheme(string scheme)
        {
            var m = new PlayerMap { Scheme = scheme };
            string[] k;   // up, down, left, right, fire
            switch (scheme)
            {
                case "kempston": k = new[] { "K_UP", "K_DOWN", "K_LEFT", "K_RIGHT", "K_FIRE" }; break;
                case "sinclair1": k = new[] { "9", "8", "6", "7", "0" }; break;
                case "sinclair2": k = new[] { "4", "3", "1", "2", "5" }; break;
                case "cursor": k = new[] { "7", "6", "5", "8", "0" }; break;
                case "qaop": k = new[] { "Q", "A", "O", "P", "SPACE" }; break;
                case "none": return m;
                default: throw new ArgumentException("unknown control scheme " + scheme);
            }
            for (int i = 0; i < 5; i++) m.Keys[i].Add(k[i]);
            return m;
        }

        public void Apply(Spectrum zx, uint input)
        {
            for (int b = 0; b < NetInput.ButtonCount; b++)
                if ((input & (1u << b)) != 0)
                    foreach (var key in Keys[b]) zx.SetKey(key, true);
        }
    }
}
