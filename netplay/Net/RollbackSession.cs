using System;
using System.Collections.Generic;
using System.IO;

namespace Bumpy.ZX.Net
{
    /// <summary>A game the session can rewind: savestates between frames + one frame from both players' inputs.</summary>
    public interface IRollbackGame
    {
        /// <summary>Writes the whole state into ms (ms is emptied by the caller, position 0).</summary>
        void SaveState(MemoryStream ms);
        void LoadState(MemoryStream ms);
        /// <summary>One frame. present = false: a re-simulation after a rollback (no sound, no picture).</summary>
        void RunFrame(uint p1, uint p2, bool present);
    }

    /// <summary>
    /// Two-player rollback netplay (GGPO-style), transport-agnostic: the emulator runs locally on both machines from the
    /// same file; only inputs travel (4 bytes per player per frame).
    /// <list type="number">
    /// <item>Local input is scheduled <see cref="InputDelay"/> frames ahead (hides part of the ping without rollbacks).</item>
    /// <item>The remote input not yet received is predicted (= its last known one); the frame runs at once.</item>
    /// <item>When the real remote input arrives and differs, the session loads the savestate of that frame and re-runs
    ///   the frames up to now silently (a ZX frame costs ~0.1 ms, so 10 frames of rollback are nothing).</item>
    /// <item>If the remote falls more than <see cref="MaxPrediction"/> frames behind, the session waits (stall).</item>
    /// <item>Time sync: the peer that runs ahead gets <see cref="SpeedHint"/> &lt; 1 (slow down 2-3 % until even).</item>
    /// <item>Desync check: every <see cref="HashInterval"/> frames both hash a confirmed state and compare.</item>
    /// </list>
    /// Packets (<see cref="MakePacket"/>) are small (&lt; 300 bytes), sent unreliably every frame and carry every
    /// not-yet-acknowledged input, so a lost packet costs nothing.
    /// </summary>
    public sealed class RollbackSession
    {
        public const int Ring = 128;
        public const int MaxSendInputs = 64;

        readonly IRollbackGame game;
        /// <summary>0 = player 1 (host), 1 = player 2.</summary>
        public readonly int Me;

        /// <summary>Frames between pressing and the frame the press is used in (0-8). Can change during play.</summary>
        public int InputDelay = 2;
        /// <summary>Most frames run with a predicted remote input before waiting.</summary>
        public int MaxPrediction = 10;
        public int HashInterval = 30;

        /// <summary>Next frame to run.</summary>
        public int Frame { get; private set; }

        readonly uint[] local = new uint[Ring], remote = new uint[Ring], usedRemote = new uint[Ring];
        int localLast = -1;          // last frame with a local input
        int remoteConfirmed = -1;    // last contiguous frame with the real remote input
        int peerAck = -1;            // last frame of ours the peer has confirmed
        int pendingRollback = int.MaxValue;
        readonly MemoryStream[] states = new MemoryStream[Ring];
        readonly int[] stateFrame = new int[Ring];

        // time / ping
        double lastRemoteSend = -1, lastRemoteRecvAt;
        int remoteFrame;
        float remoteAdvantage;
        double lastPacketAt = -1;
        public double RttMs { get; private set; } = 0;
        /// <summary>Multiply the emulation speed by this (1 normally, about 0.97 while this side runs ahead).</summary>
        public double SpeedHint { get; private set; } = 1;
        public float LocalAdvantage { get; private set; }

        // stats
        public int RollbackFrames { get; private set; }
        public int Rollbacks { get; private set; }
        public int LastRollbackDepth { get; private set; }
        public int Stalls { get; private set; }
        public int RemoteConfirmed => remoteConfirmed;
        public int PredictedFrames => Math.Max(0, Frame - 1 - remoteConfirmed);

        // desync check
        int nextHashFrame;
        readonly Dictionary<int, ulong> myHashes = new Dictionary<int, ulong>();
        readonly Dictionary<int, ulong> peerHashes = new Dictionary<int, ulong>();
        int lastHashFrame = -1; ulong lastHash;
        int lastPeerHashFrame = -1;
        int resyncFloor;     // hashes of frames before a resync are not compared
        /// <summary>Raised once per mismatch: the frame whose state differs. The host should send a resync.</summary>
        public event Action<int> Desync;
        /// <summary>A frame both inputs of which are final (replays, spectators, tests): frame, input P1, input P2.</summary>
        public event Action<int, uint, uint> Confirmed;
        int nextConfirmed;
        /// <summary>Raised for every confirmed state hash (frame, hash) — tests.</summary>
        public event Action<int, ulong> Hashed;

        public RollbackSession(IRollbackGame game, int me)
        {
            this.game = game;
            Me = me;
            for (int i = 0; i < Ring; i++) { states[i] = new MemoryStream(); stateFrame[i] = -1; }
        }

        public enum Result { Ran, Stalled }

        /// <summary>
        /// One emulator tick (call 50 times a second, scaled by <see cref="SpeedHint"/>): takes the local input,
        /// applies a pending rollback, runs the next frame (or stalls). now: a monotonic clock in ms.
        /// </summary>
        public Result Advance(uint localInput, double now)
        {
            int target = Frame + Math.Clamp(InputDelay, 0, 8);
            while (localLast < target) { localLast++; local[localLast % Ring] = localInput; }

            if (pendingRollback < Frame) DoRollback(pendingRollback);
            pendingRollback = int.MaxValue;
            CheckHashes();
            ReportConfirmed();

            if (Frame - remoteConfirmed > MaxPrediction) { Stalls++; return Result.Stalled; }
            Save(Frame);
            uint r = RemoteFor(Frame);
            usedRemote[Frame % Ring] = r;
            Run(Frame, r, true);
            Frame++;
            UpdateSpeed();
            return Result.Ran;
        }

        uint RemoteFor(int f) => f <= remoteConfirmed ? remote[f % Ring] : remoteConfirmed >= 0 ? remote[remoteConfirmed % Ring] : 0;

        void Run(int f, uint r, bool present)
        {
            uint l = local[f % Ring];
            if (Me == 0) game.RunFrame(l, r, present); else game.RunFrame(r, l, present);
        }

        void Save(int f)
        {
            var ms = states[f % Ring];
            ms.SetLength(0); ms.Position = 0;
            game.SaveState(ms);
            stateFrame[f % Ring] = f;
        }

        void Load(int f)
        {
            if (stateFrame[f % Ring] != f) throw new InvalidOperationException($"no savestate for frame {f} (rollback too deep)");
            var ms = states[f % Ring];
            ms.Position = 0;
            game.LoadState(ms);
        }

        void DoRollback(int from)
        {
            Load(from);
            for (int f = from; f < Frame; f++)
            {
                if (f != from) Save(f);
                uint r = RemoteFor(f);
                usedRemote[f % Ring] = r;
                Run(f, r, false);
            }
            Rollbacks++;
            LastRollbackDepth = Frame - from;
            RollbackFrames += Frame - from;
        }

        /// <summary>The state at the start of frame f is final once the remote inputs of all frames before it are known.</summary>
        void CheckHashes()
        {
            while (nextHashFrame <= remoteConfirmed + 1 && nextHashFrame < Frame)
            {
                int f = nextHashFrame;
                nextHashFrame += HashInterval;
                if (stateFrame[f % Ring] != f) continue;
                var ms = states[f % Ring];
                ulong h = 14695981039346656037UL;
                var buf = ms.GetBuffer();
                for (int i = 0, n = (int)ms.Length; i < n; i++) { h ^= buf[i]; h *= 1099511628211UL; }
                myHashes[f] = h;
                lastHashFrame = f; lastHash = h;
                Hashed?.Invoke(f, h);
                Compare(f);
                myHashes.Remove(f - HashInterval * 20);
            }
        }

        void Compare(int f)
        {
            if (f < resyncFloor) { peerHashes.Remove(f); return; }
            if (myHashes.TryGetValue(f, out var a) && peerHashes.TryGetValue(f, out var b))
            {
                peerHashes.Remove(f);
                myHashes.Remove(f);
                if (a != b) Desync?.Invoke(f);
            }
        }

        void ReportConfirmed()
        {
            int last = Math.Min(remoteConfirmed, Math.Min(localLast, Frame - 1));
            for (; nextConfirmed <= last; nextConfirmed++)
            {
                uint l = local[nextConfirmed % Ring], r = remote[nextConfirmed % Ring];
                if (Me == 0) Confirmed?.Invoke(nextConfirmed, l, r); else Confirmed?.Invoke(nextConfirmed, r, l);
            }
        }

        void UpdateSpeed()
        {
            // estimated remote frame now = its last reported frame + half the ping (in frames)
            double remoteNow = remoteFrame + RttMs / 2 / 20.0;
            LocalAdvantage = (float)(Frame - remoteNow);
            double diff = (LocalAdvantage - remoteAdvantage) / 2;   // > 0: we are ahead
            SpeedHint = diff > 0.75 ? Math.Max(0.95, 1 - 0.01 * diff) : 1;
        }

        // ---------- packets ----------
        const byte TypeInput = 1;

        /// <summary>An input packet for the peer (send unreliably, every frame / network tick).</summary>
        public byte[] MakePacket(double now)
        {
            var ms = new MemoryStream(320);
            var w = new BinaryWriter(ms);
            int start = Math.Max(peerAck + 1, localLast - MaxSendInputs + 1);
            int count = Math.Max(0, localLast - start + 1);
            w.Write(TypeInput);
            w.Write(remoteConfirmed);
            w.Write(Frame);
            w.Write((short)Math.Round(LocalAdvantage * 100));
            w.Write((uint)now);
            w.Write(lastRemoteSend < 0 ? uint.MaxValue : (uint)lastRemoteSend);
            w.Write((ushort)Math.Min(65535, lastRemoteSend < 0 ? 0 : now - lastRemoteRecvAt));
            w.Write(lastHashFrame);
            w.Write(lastHash);
            w.Write(start);
            w.Write((byte)count);
            for (int i = 0; i < count; i++) w.Write(local[(start + i) % Ring]);
            return ms.ToArray();
        }

        /// <summary>A packet from the peer (any order, duplicates and losses are fine).</summary>
        public void OnPacket(byte[] data, double now)
        {
            var r = new BinaryReader(new MemoryStream(data));
            if (r.ReadByte() != TypeInput) return;
            int ack = r.ReadInt32();
            int frame = r.ReadInt32();
            float adv = r.ReadInt16() / 100f;
            uint sent = r.ReadUInt32();
            uint echo = r.ReadUInt32();
            ushort held = r.ReadUInt16();
            int hashFrame = r.ReadInt32();
            ulong hash = r.ReadUInt64();
            int start = r.ReadInt32();
            int count = r.ReadByte();

            lastPacketAt = now;
            if (ack > peerAck) peerAck = Math.Min(ack, localLast);
            if (sent >= lastRemoteSend || lastRemoteSend < 0)
            {
                lastRemoteSend = sent; lastRemoteRecvAt = now;
                remoteFrame = frame; remoteAdvantage = adv;
            }
            if (echo != uint.MaxValue)
            {
                double rtt = Math.Max(0, now - echo - held);
                RttMs = RttMs <= 0 ? rtt : RttMs * 0.9 + rtt * 0.1;
            }
            if (hashFrame > lastPeerHashFrame)
            {
                lastPeerHashFrame = hashFrame;
                peerHashes[hashFrame] = hash;
                Compare(hashFrame);
                if (peerHashes.Count > 40) peerHashes.Clear();
            }
            for (int i = 0; i < count; i++)
            {
                uint v = r.ReadUInt32();
                int f = start + i;
                if (f != remoteConfirmed + 1) continue;   // already have it, or a gap (a later packet fills it)
                if (f >= Frame + Ring - MaxPrediction) break;   // far in the future: wait (never happens with sane delays)
                remote[f % Ring] = v;
                remoteConfirmed = f;
                if (f < Frame && usedRemote[f % Ring] != v && f < pendingRollback) pendingRollback = f;
            }
        }

        /// <summary>Milliseconds since the last packet from the peer (-1 = none yet): disconnect after a few seconds.</summary>
        public double SilenceMs(double now) => lastPacketAt < 0 ? -1 : now - lastPacketAt;

        // ---------- resync after a desync (host → client, over a reliable channel) ----------

        /// <summary>Host: a confirmed savestate to send to the client (frame, bytes).</summary>
        public (int frame, byte[] state) MakeResync()
        {
            int f = Math.Min(remoteConfirmed + 1, Frame - 1);
            while (f > 0 && stateFrame[f % Ring] != f) f--;
            var ms = states[f % Ring];
            resyncFloor = f + 1;
            return (f, ms.ToArray());
        }

        /// <summary>Client: replaces its state at that frame with the host's and re-runs to the present.</summary>
        public void ApplyResync(int f, byte[] state)
        {
            if (Frame - f >= Ring - 1) return;   // arrived too late to rewind to: the next hash check asks again
            var ms = states[f % Ring];
            ms.SetLength(0); ms.Position = 0; ms.Write(state, 0, state.Length);
            stateFrame[f % Ring] = f;
            peerHashes.Clear(); myHashes.Clear();
            resyncFloor = f + 1;
            if (f < Frame) pendingRollback = Math.Min(pendingRollback, f);
            else { Load(f); Frame = f; }
        }
    }
}
