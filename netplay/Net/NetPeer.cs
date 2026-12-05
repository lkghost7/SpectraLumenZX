using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

namespace Bumpy.ZX.Net
{
    /// <summary>What a peer tells the other before the game starts: both must have the same file, profile and core.</summary>
    public sealed class HelloInfo
    {
        public const int Protocol = 1;
        /// <summary>Raise when the core / savestate / input format changes: old and new builds must not play together.</summary>
        public const int Core = 1;
        public int ProtocolVersion = Protocol, CoreVersion = Core;
        public string FileSha1 = "", ProfileHash = "", GameId = "", Nick = "";

        public void Write(BinaryWriter w) { w.Write(ProtocolVersion); w.Write(CoreVersion); w.Write(FileSha1); w.Write(ProfileHash); w.Write(GameId); w.Write(Nick); }
        public static HelloInfo Read(BinaryReader r) => new HelloInfo
        { ProtocolVersion = r.ReadInt32(), CoreVersion = r.ReadInt32(), FileSha1 = r.ReadString(), ProfileHash = r.ReadString(), GameId = r.ReadString(), Nick = r.ReadString() };

        /// <summary>null = compatible, else why not (Russian, for the lobby).</summary>
        public string Mismatch(HelloInfo o)
        {
            if (o.ProtocolVersion != ProtocolVersion || o.CoreVersion != CoreVersion) return "разные версии эмулятора — обновите оба";
            if (o.FileSha1 != FileSha1) return "файлы игры разные (контрольная сумма не совпала)";
            if (o.ProfileHash != ProfileHash) return "разные профили игры (netgames.txt)";
            return null;
        }
    }

    /// <summary>
    /// One end of a netplay connection over any unreliable datagram link (Photon Fusion unreliable RPC, UDP…):
    /// handshake (same file / profile / core), start, the rollback session's input packets, reliable control messages
    /// (resent until acknowledged) and the resync transfer in chunks after a desync. Datagrams stay under 480 bytes
    /// (Fusion RPCs are limited to 512).
    /// </summary>
    public sealed class NetPeer
    {
        public enum Phase { Handshake, Running, Failed, Closed }
        const byte MInput = 1, MRel = 2, MAck = 3;
        const byte KHello = 1, KStart = 2, KResyncReq = 3, KChunk = 4, KBye = 5;
        const int ChunkSize = 400, MaxInFlight = 64;
        const double MinResendMs = 120, TimeoutMs = 8000;

        public readonly bool IsHost;
        public HelloInfo Me { get; private set; }
        public HelloInfo Peer { get; private set; }
        public Phase State { get; private set; } = Phase.Handshake;
        public string Error { get; private set; }
        public RollbackSession Session { get; private set; }
        /// <summary>Raised once when both sides agreed: create nothing more, just start advancing the session.</summary>
        public event Action Started;
        /// <summary>
        /// Client without a game yet (joined by IP): the host's offer — which file (SHA-1) and profile. Answer with
        /// <see cref="SetGame"/> (found the file) or <see cref="Decline"/> (no such file).
        /// </summary>
        public event Action<HelloInfo> Offer;
        bool offered;
        public int Resyncs { get; private set; }

        readonly Action<byte[]> send;
        ushort nextSeq;
        readonly List<(ushort seq, byte[] data, double sentAt)> pending = new List<(ushort, byte[], double)>();
        readonly Queue<(ushort seq, byte[] data)> waiting = new Queue<(ushort, byte[])>();
        readonly HashSet<ushort> seen = new HashSet<ushort>();
        readonly Queue<ushort> seenOrder = new Queue<ushort>();
        double lastHeard = -1, helloSentAt = -1e9, firstTick = -1;
        bool startSent;
        // resync receive
        int rxFrame = -1, rxTotal; byte[][] rxParts; int rxHave;

        /// <summary>
        /// game may be null on a client that joins by IP and learns the game from the host (<see cref="Offer"/>).
        /// The host always has its game; me.FileSha1 / ProfileHash describe it.
        /// </summary>
        public NetPeer(bool isHost, HelloInfo me, IRollbackGame game, Action<byte[]> sendDatagram)
        {
            IsHost = isHost; Me = me; send = sendDatagram;
            if (game != null) MakeSession(game);
            else if (isHost) throw new ArgumentException("the host needs a game");
        }

        void MakeSession(IRollbackGame game)
        {
            Session = new RollbackSession(game, IsHost ? 0 : 1);
            Session.Desync += OnDesync;
        }

        /// <summary>Client: the game for the host's offer (same file, same profile); the handshake continues.</summary>
        public void SetGame(IRollbackGame game, HelloInfo me, double now)
        {
            if (Session != null) throw new InvalidOperationException("game already set");
            Me = me;
            MakeSession(game);
            helloSentAt = -1e9;
            Tick(now);
        }

        /// <summary>Client: cannot play the offered game (no file…): tells the host why and stops.</summary>
        public void Decline(string why, double now)
        {
            Reliable(now, KBye, w => w.Write(why));
            Tick(now);
            Fail(why);
        }

        /// <summary>Resend after 1.5 ping (not sooner than 120 ms): a shorter timer floods a slow link with copies.</summary>
        double ResendMs => Math.Max(MinResendMs, (Session?.RttMs ?? 0) * 1.5);
        readonly HashSet<ushort> chunkSeqs = new HashSet<ushort>();
        bool ResyncInFlight => pending.Exists(p => chunkSeqs.Contains(p.seq)) || waiting.Count > 0;

        /// <summary>Call every Update: hello until answered, resends, timeout.</summary>
        public void Tick(double now)
        {
            if (State == Phase.Failed || State == Phase.Closed) return;
            // the client knocks until the host starts the game; the host only answers (it may not know the address yet)
            if (State == Phase.Handshake && !IsHost && now - helloSentAt > 500) { helloSentAt = now; SendHello(now, false); }
            for (int i = 0; i < pending.Count; i++)
                if (now - pending[i].sentAt > ResendMs) { send(pending[i].data); pending[i] = (pending[i].seq, pending[i].data, now); }
            while (pending.Count < MaxInFlight && waiting.Count > 0) { var (s, d) = waiting.Dequeue(); pending.Add((s, d, now)); send(d); }
            if (firstTick < 0) firstTick = now;
            if (lastHeard >= 0 && now - lastHeard > TimeoutMs) Fail("нет связи с другим игроком");
            else if (lastHeard < 0 && !IsHost && now - firstTick > 10000) Fail("хост не отвечает: неверный адрес, брандмауэр или нет проброса порта");
        }

        /// <summary>After <see cref="RollbackSession.Advance"/>: the input packet (send every frame).</summary>
        public void SendInputs(double now)
        {
            if (State == Phase.Running) send(Session.MakePacket(now));
        }

        public void Close(double now)
        {
            if (State == Phase.Running || State == Phase.Handshake) Reliable(now, KBye, w => w.Write("другой игрок вышел"));
            State = Phase.Closed;
        }

        void Fail(string why) { Error = why; State = Phase.Failed; }

        // hello is sent unreliably and repeated (it is idempotent); the answer to a hello is the hello itself
        void SendHello(double now, bool reply)
        {
            var ms = new MemoryStream(); var w = new BinaryWriter(ms);
            w.Write(MRel); w.Write((ushort)0xFFFF); w.Write(KHello); w.Write(reply); Me.Write(w);
            send(ms.ToArray());
        }

        void Reliable(double now, byte kind, Action<BinaryWriter> body)
        {
            var ms = new MemoryStream(); var w = new BinaryWriter(ms);
            w.Write(MRel); w.Write(nextSeq); w.Write(kind); body(w);
            if (kind == KChunk) chunkSeqs.Add(nextSeq);
            waiting.Enqueue((nextSeq, ms.ToArray()));
            nextSeq = (ushort)((nextSeq + 1) % 0xFFFF);
            Tick(now);
        }

        public void Receive(byte[] data, double now)
        {
            if (data.Length == 0 || State == Phase.Closed) return;
            lastHeard = now;
            switch (data[0])
            {
                case MInput:
                    if (State == Phase.Running) Session.OnPacket(data, now);
                    else if (State == Phase.Handshake && !IsHost && Session != null) { Begin(); Session.OnPacket(data, now); }   // start was lost, inputs came
                    return;
                case MAck:
                {
                    ushort seq = (ushort)(data[1] | data[2] << 8);
                    pending.RemoveAll(p => p.seq == seq);
                    chunkSeqs.Remove(seq);
                    return;
                }
                case MRel:
                {
                    var r = new BinaryReader(new MemoryStream(data, 1, data.Length - 1));
                    ushort seq = r.ReadUInt16();
                    byte kind = r.ReadByte();
                    if (seq != 0xFFFF)
                    {
                        send(new byte[] { MAck, (byte)seq, (byte)(seq >> 8) });
                        if (seen.Contains(seq)) return;
                        seen.Add(seq); seenOrder.Enqueue(seq);
                        if (seenOrder.Count > 2000) seen.Remove(seenOrder.Dequeue());
                    }
                    OnReliable(kind, r, now);
                    return;
                }
            }
        }

        void OnReliable(byte kind, BinaryReader r, double now)
        {
            switch (kind)
            {
                case KHello:
                {
                    bool reply = r.ReadBoolean();
                    var h = HelloInfo.Read(r);
                    Peer = h;
                    if (State != Phase.Handshake) { if (!reply && IsHost) SendHello(now, true); return; }   // late copies
                    if (!reply) SendHello(now, true);
                    if (h.ProtocolVersion != Me.ProtocolVersion || h.CoreVersion != Me.CoreVersion) { Fail("разные версии эмулятора — обновите оба"); return; }
                    if (IsHost)
                    {
                        if (h.FileSha1.Length == 0) return;          // a client that does not know the game yet: it got our offer
                        var why = Me.Mismatch(h);
                        if (why != null) { Fail(why); return; }
                        if (!startSent)
                        {
                            startSent = true;
                            Reliable(now, KStart, w => w.Write(Session.InputDelay));
                            Begin();
                        }
                        return;
                    }
                    if (Session == null)
                    {
                        if (!offered) { offered = true; Offer?.Invoke(h); }
                        return;
                    }
                    var bad = Me.Mismatch(h);
                    if (bad != null) Fail(bad);
                    return;
                }
                case KStart:
                    if (!IsHost && State == Phase.Handshake && Session != null) Begin();
                    return;
                case KResyncReq:
                    if (IsHost) SendResync(now);
                    return;
                case KChunk:
                {
                    int frame = r.ReadInt32(), total = r.ReadInt32(), idx = r.ReadInt32(), len = r.ReadInt32();
                    var part = r.ReadBytes(len);
                    if (frame != rxFrame) { rxFrame = frame; rxTotal = total; rxParts = new byte[(total + ChunkSize - 1) / ChunkSize][]; rxHave = 0; }
                    if (rxParts[idx] == null) { rxParts[idx] = part; rxHave++; }
                    if (rxHave == rxParts.Length)
                    {
                        var packed = new MemoryStream(rxTotal);
                        foreach (var p in rxParts) packed.Write(p, 0, p.Length);
                        packed.Position = 0;
                        var all = new MemoryStream();
                        using (var z = new System.IO.Compression.DeflateStream(packed, System.IO.Compression.CompressionMode.Decompress)) z.CopyTo(all);
                        Session.ApplyResync(rxFrame, all.ToArray());
                        Resyncs++;
                        rxParts = null; rxFrame = -1;
                    }
                    return;
                }
                case KBye:
                {
                    string why = "другой игрок вышел";
                    try { why = r.ReadString(); } catch (EndOfStreamException) { }
                    Fail(IsHost && State == Phase.Handshake ? "второй игрок не может войти: " + why : why);
                    return;
                }
            }
        }

        void Begin()
        {
            if (State != Phase.Handshake) return;
            State = Phase.Running;
            Started?.Invoke();
        }

        void OnDesync(int frame)
        {
            // the host is the authority: it sends its state; the client asks for it
            double now = lastHeard;
            if (IsHost) SendResync(now); else Reliable(now, KResyncReq, w => { });
        }

        void SendResync(double now)
        {
            if (ResyncInFlight) return;   // one transfer at a time; hashes of frames before it are not compared
            var (frame, raw) = Session.MakeResync();
            var packed = new MemoryStream();
            using (var z = new System.IO.Compression.DeflateStream(packed, System.IO.Compression.CompressionLevel.Fastest, true)) z.Write(raw, 0, raw.Length);
            var state = packed.ToArray();
            Resyncs++;
            for (int i = 0, idx = 0; i < state.Length; i += ChunkSize, idx++)
            {
                int len = Math.Min(ChunkSize, state.Length - i), at = i, ix = idx;
                Reliable(now, KChunk, w => { w.Write(frame); w.Write(state.Length); w.Write(ix); w.Write(len); w.Write(state, at, len); });
            }
        }
    }
}
