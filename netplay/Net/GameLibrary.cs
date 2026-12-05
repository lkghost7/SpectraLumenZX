using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Bumpy.ZX.Net;

namespace Bumpy.ZX.Netplay
{
    /// <summary>
    /// The player's own game files (folder "Games" next to the build / the project, plus persistentDataPath/Games):
    /// .tap / .tzx / .z80 / .sna, each with its SHA-1 and the matching profile from netgames.txt. The lobby shows a session as
    /// playable only when this library has a file with the host's SHA-1 — the file itself is never sent.
    /// </summary>
    public sealed class GameLibrary
    {
        public sealed class Entry
        {
            public string Path, FileName, Sha1;
            public NetGameProfile Profile;
            /// <summary>Profile found by the file's hash (exact) or guessed from the file name.</summary>
            public bool ProfileByHash;
            public string Title => Profile.Id == "any" ? System.IO.Path.GetFileNameWithoutExtension(FileName) : Profile.Title;
        }

        public readonly List<Entry> Entries = new List<Entry>();
        public readonly List<NetGameProfile> Profiles;
        public readonly List<string> Folders = new List<string>();

        public GameLibrary(List<NetGameProfile> profiles, params string[] folders)
        {
            Profiles = profiles;
            Folders.AddRange(folders.Where(f => !string.IsNullOrEmpty(f)));
        }

        public void Scan()
        {
            Entries.Clear();
            foreach (var dir in Folders)
            {
                if (!Directory.Exists(dir)) continue;
                foreach (var f in Directory.GetFiles(dir, "*.*", SearchOption.AllDirectories))
                {
                    string ext = System.IO.Path.GetExtension(f).ToLowerInvariant();
                    if (!IsGameFile(f)) continue;
                    var e = EntryFor(f);
                    if (e != null) Entries.Add(e);
                }
            }
            Entries.Sort((a, b) => string.Compare(a.Title, b.Title, StringComparison.OrdinalIgnoreCase));
        }

        public static bool IsGameFile(string f)
        {
            string ext = System.IO.Path.GetExtension(f).ToLowerInvariant();
            return ext == ".tap" || ext == ".tzx" || ext == ".z80" || ext == ".sna";
        }

        /// <summary>Any file (also outside the folders: opened, dropped on the window): SHA-1 and profile. null = unreadable.</summary>
        public Entry EntryFor(string f)
        {
            byte[] data;
            try { data = File.ReadAllBytes(f); } catch { return null; }
            var e = new Entry { Path = f, FileName = System.IO.Path.GetFileName(f), Sha1 = NetFiles.Sha1(data) };
            e.Profile = Profiles.FirstOrDefault(p => p.Files.Contains(e.Sha1));
            e.ProfileByHash = e.Profile != null;
            e.Profile ??= Guess(e.FileName) ?? NetGameProfile.Default(System.IO.Path.GetFileNameWithoutExtension(f));
            return e;
        }

        /// <summary>"Bubble Bobble (1987)(Firebird).tap" → [bubble-bobble]: every word of the profile id is in the file name.</summary>
        NetGameProfile Guess(string fileName)
        {
            string n = Normalize(fileName);
            return Profiles.Where(p => p.Id.Split('-').All(w => n.Contains(w))).OrderByDescending(p => p.Id.Length).FirstOrDefault();
        }

        static string Normalize(string s) => new string(s.ToLowerInvariant().Select(c => char.IsLetterOrDigit(c) ? c : ' ').ToArray());

        public Entry FindBySha1(string sha1) => Entries.FirstOrDefault(e => e.Sha1.StartsWith(sha1, StringComparison.OrdinalIgnoreCase));
        public NetGameProfile ProfileById(string id) => Profiles.FirstOrDefault(p => p.Id == id);
    }
}
