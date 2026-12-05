using System;
using System.Collections.Generic;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Bumpy.ZX.Net
{
    /// <summary>
    /// A game that can be played over the network: how each player's buttons map to the Spectrum, which model, notes.
    /// Read from netgames.txt (sections [id], "key = value"). The profile is part of the session: both peers must use the
    /// same one (its <see cref="Hash"/> goes into the lobby with the file's hash).
    /// </summary>
    public sealed class NetGameProfile
    {
        public string Id = "", Title = "", Year = "", Publisher = "", Genre = "", Notes = "";
        /// <summary>
        /// 48 or 128: which ROM a tape boots with (snapshots decide by themselves). 128K by default: it runs 48K tapes too
        /// (48 BASIC is paged) and has the AY music; "model = 48" for the rare game that breaks on a 128K.
        /// </summary>
        public int Model = 128;
        public readonly PlayerMap[] Players = { PlayerMap.FromScheme("kempston"), PlayerMap.FromScheme("sinclair2") };
        /// <summary>Raw Spectrum keys from: both / host / none (a game where a stray key restarts the match: host).</summary>
        public string RawKeys = "both";
        /// <summary>unverified → tested (2P works in the emulator) → netplay (played over the network without desyncs).</summary>
        public string Status = "unverified";
        /// <summary>SHA-1 (hex) of known good files; empty = any file, as long as both peers have the same one.</summary>
        public readonly List<string> Files = new List<string>();
        /// <summary>Optional: frames after boot and the raw keys pressed then, e.g. "300:2 330:0" (choose 2 players, start).</summary>
        public string Macro = "";

        /// <summary>Default for a game without a profile: P1 Kempston, P2 Sinclair 2 (keys 1-5), raw keys from both.</summary>
        public static NetGameProfile Default(string title) => new NetGameProfile { Id = "any", Title = title };

        /// <summary>Applies both players' input words for one frame (keys are released first).</summary>
        public void Apply(Spectrum zx, uint p1, uint p2)
        {
            zx.ReleaseAll();
            Players[0].Apply(zx, p1);
            Players[1].Apply(zx, p2);
            if (RawKeys != "none") NetInput.ApplyRaw(zx, p1);
            if (RawKeys == "both") NetInput.ApplyRaw(zx, p2);
        }

        /// <summary>The raw keys the macro presses at this frame after boot (0 = none).</summary>
        public uint MacroInput(int frame)
        {
            if (string.IsNullOrWhiteSpace(Macro)) return 0;
            foreach (var part in Macro.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries))
            {
                var kv = part.Split(':');
                int f = int.Parse(kv[0], CultureInfo.InvariantCulture);
                if (frame >= f && frame < f + 3) return NetInput.WithRaw(0, kv[1]);
            }
            return 0;
        }

        /// <summary>Short hash of everything that changes the game's behaviour (maps, raw keys, model, macro).</summary>
        public string Hash()
        {
            var sb = new StringBuilder();
            sb.Append(Id).Append('|').Append(Model).Append('|').Append(RawKeys).Append('|').Append(Macro);
            foreach (var p in Players)
                foreach (var k in p.Keys) sb.Append('|').Append(string.Join(",", k));
            return NetFiles.Sha1(Encoding.UTF8.GetBytes(sb.ToString())).Substring(0, 8);
        }
    }

    public static class NetGames
    {
        /// <summary>
        /// Parses netgames.txt:
        /// <code>
        /// [exploding-fist]
        /// title = The Way of the Exploding Fist
        /// model = 48
        /// p1 = kempston          ; scheme: kempston / sinclair1 / sinclair2 / cursor / qaop / none
        /// p2 = sinclair2
        /// p2.fire2 = M           ; extra keys for a button (several: "M, N")
        /// </code>
        /// Lines starting with # or ; are comments.
        /// </summary>
        public static List<NetGameProfile> Parse(string text)
        {
            var list = new List<NetGameProfile>();
            NetGameProfile g = null;
            int n = 0;
            foreach (var raw in text.Split('\n'))
            {
                n++;
                string line = raw.Trim();
                int c = line.IndexOf(" ;", StringComparison.Ordinal);
                if (c >= 0) line = line.Substring(0, c).Trim();
                if (line.Length == 0 || line[0] == '#' || line[0] == ';') continue;
                if (line[0] == '[')
                {
                    g = new NetGameProfile { Id = line.Trim('[', ']').Trim() };
                    list.Add(g);
                    continue;
                }
                int eq = line.IndexOf('=');
                if (g == null || eq < 0) throw new FormatException($"netgames.txt line {n}: {raw}");
                string key = line.Substring(0, eq).Trim().ToLowerInvariant(), val = line.Substring(eq + 1).Trim();
                try { Set(g, key, val); }
                catch (Exception e) { throw new FormatException($"netgames.txt line {n} ({g.Id}): {e.Message}"); }
            }
            return list;
        }

        static void Set(NetGameProfile g, string key, string val)
        {
            switch (key)
            {
                case "title": g.Title = val; return;
                case "year": g.Year = val; return;
                case "publisher": g.Publisher = val; return;
                case "genre": g.Genre = val; return;
                case "notes": g.Notes = val; return;
                case "status": g.Status = val; return;
                case "model": g.Model = int.Parse(val, CultureInfo.InvariantCulture); return;
                case "rawkeys": g.RawKeys = val; return;
                case "macro": g.Macro = val; return;
                case "file": g.Files.Add(val.ToLowerInvariant()); return;
                case "p1": g.Players[0] = PlayerMap.FromScheme(val); return;
                case "p2": g.Players[1] = PlayerMap.FromScheme(val); return;
            }
            if ((key.StartsWith("p1.") || key.StartsWith("p2.")) && key.Length > 3)
            {
                int p = key[1] - '1';
                int b = Array.IndexOf(NetInput.ButtonNames, key.Substring(3));
                if (b < 0) throw new FormatException("unknown button " + key);
                var keys = g.Players[p].Keys[b];
                keys.Clear();
                foreach (var k in val.Split(','))
                {
                    string name = k.Trim().ToUpperInvariant();
                    if (name.Length == 0) continue;
                    if (!name.StartsWith("K_")) Spectrum.KeyPos(name);   // throws on a typo
                    keys.Add(name);
                }
                return;
            }
            throw new FormatException("unknown key " + key);
        }
    }

    public static class NetFiles
    {
        public static string Sha1(byte[] data)
        {
            using var s = SHA1.Create();
            var h = s.ComputeHash(data);
            var sb = new StringBuilder(40);
            foreach (var b in h) sb.Append(b.ToString("x2"));
            return sb.ToString();
        }
    }
}
