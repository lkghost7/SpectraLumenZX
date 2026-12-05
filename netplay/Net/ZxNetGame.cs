using System;
using System.IO;

namespace Bumpy.ZX.Net
{
    /// <summary>
    /// A ZX Spectrum game for <see cref="RollbackSession"/>: the machine booted from the file (<see cref="ZxLoader"/>),
    /// the profile's input mapping, savestates. Both peers construct it from the same ROM + file + profile.
    /// </summary>
    public sealed class ZxNetGame : IRollbackGame
    {
        public readonly Spectrum Zx;
        public readonly ZxLoader Loader;
        public readonly NetGameProfile Profile;
        readonly int bootFrame;
        /// <summary>After every presented frame (draw the screen, play FeLog / AyLog).</summary>
        public Action Presented;
        /// <summary>The inputs of the last frame run (both players).</summary>
        public uint LastP1, LastP2;

        public ZxNetGame(byte[] rom, byte[] file, string fileName, NetGameProfile profile)
        {
            Profile = profile;
            Loader = ZxLoader.Boot(rom, file, fileName);
            Zx = Loader.Zx;
            Zx.LogFe = true;
            bootFrame = Zx.Frame;
        }

        /// <summary>Frames since the boot (part of the state: Spectrum.Frame is saved).</summary>
        public int GameFrame => Zx.Frame - bootFrame;

        public void RunFrame(uint p1, uint p2, bool present)
        {
            LastP1 = p1; LastP2 = p2;
            Profile.Apply(Zx, p1 | Profile.MacroInput(GameFrame), p2);
            Zx.RunFrame();
            if (present) Presented?.Invoke();
        }

        public void SaveState(MemoryStream ms)
        {
            using var w = new BinaryWriter(ms, System.Text.Encoding.UTF8, true);
            Zx.SaveState(w);
            w.Write(Loader.BlocksLoaded);
        }

        public void LoadState(MemoryStream ms)
        {
            using var r = new BinaryReader(ms, System.Text.Encoding.UTF8, true);
            Zx.LoadState(r);
            Loader.BlocksLoaded = r.ReadInt32();
        }
    }
}
