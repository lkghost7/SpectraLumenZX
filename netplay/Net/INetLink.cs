using System;
using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;

namespace Bumpy.ZX.Netplay
{
    /// <summary>
    /// The transport under <see cref="Bumpy.ZX.Net.NetPeer"/>: unreliable datagrams (&lt; 480 bytes) to the one other
    /// player. Reliability, chunking, handshake and rollback are above it, so Photon Fusion, plain UDP or anything else
    /// can carry the game.
    /// </summary>
    public interface INetLink : IDisposable
    {
        bool IsHost { get; }
        /// <summary>The other player is there (Fusion: joined the session; UDP: heard from).</summary>
        bool PeerPresent { get; }
        /// <summary>Human-readable link state for the lobby ("ожидание игрока", "напрямую", "через релей Photon"…).</summary>
        string Status { get; }
        void Send(byte[] datagram);
        /// <summary>Datagrams received since the last call (main thread).</summary>
        bool TryReceive(out byte[] datagram);
        /// <summary>Main thread, every Update.</summary>
        void Poll();
    }

    /// <summary>
    /// Direct UDP (LAN, a port forwarded on the host, tests on one PC with two builds). Host listens on a port; the client
    /// sends to host:port and the host answers to wherever the datagrams come from.
    /// </summary>
    public sealed class UdpLink : INetLink
    {
        public const int DefaultPort = 27950;
        readonly UdpClient udp;
        IPEndPoint peer;
        readonly ConcurrentQueue<byte[]> inbox = new ConcurrentQueue<byte[]>();
        volatile bool closed;
        public bool IsHost { get; }
        public bool PeerPresent => peer != null && heard;
        bool heard;
        public string Status => IsHost ? (heard ? "игрок подключён (UDP " + peer + ")" : "ожидание игрока на порту " + port) : (heard ? "подключено (UDP)" : "подключение к " + peer);
        readonly int port;

        public static UdpLink Host(int port = DefaultPort) => new UdpLink(true, new UdpClient(port), null, port);

        /// <summary>"192.168.1.5", "1.2.3.4:27950", "myhost.example". IPv4 is preferred (the host listens on IPv4).</summary>
        public static UdpLink Join(string address)
        {
            address = address.Trim();
            int port = DefaultPort;
            int colon = address.LastIndexOf(':');
            if (colon > 0 && address.IndexOf(':') == colon && int.TryParse(address.Substring(colon + 1), out var p)) { port = p; address = address.Substring(0, colon); }
            var all = Dns.GetHostAddresses(address);
            var addr = System.Array.Find(all, a => a.AddressFamily == AddressFamily.InterNetwork) ?? all[0];
            return new UdpLink(false, new UdpClient(0, addr.AddressFamily), new IPEndPoint(addr, port), port);
        }

        /// <summary>This PC's IPv4 addresses in the local networks (to tell the other player).</summary>
        public static string[] LocalAddresses()
        {
            var list = new System.Collections.Generic.List<string>();
            try
            {
                foreach (var ni in System.Net.NetworkInformation.NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (ni.OperationalStatus != System.Net.NetworkInformation.OperationalStatus.Up) continue;
                    if (ni.NetworkInterfaceType == System.Net.NetworkInformation.NetworkInterfaceType.Loopback) continue;
                    foreach (var a in ni.GetIPProperties().UnicastAddresses)
                        if (a.Address.AddressFamily == AddressFamily.InterNetwork) list.Add(a.Address.ToString());
                }
            }
            catch { }
            return list.ToArray();
        }

        UdpLink(bool isHost, UdpClient u, IPEndPoint to, int port)
        {
            IsHost = isHost; udp = u; peer = to; this.port = port;
            udp.Client.ReceiveBufferSize = 1 << 20;
            try { udp.Client.IOControl(-1744830452 /* SIO_UDP_CONNRESET */, new byte[] { 0 }, null); } catch { }   // Windows: ignore ICMP "port unreachable"
            BeginReceive();
        }

        void BeginReceive()
        {
            if (closed) return;
            try { udp.BeginReceive(OnReceive, null); } catch (ObjectDisposedException) { }
        }

        void OnReceive(IAsyncResult ar)
        {
            try
            {
                IPEndPoint from = null;
                var data = udp.EndReceive(ar, ref from);
                if (IsHost && (peer == null || !heard)) peer = from;
                if (from.Equals(peer)) { heard = true; inbox.Enqueue(data); }
            }
            catch (ObjectDisposedException) { return; }
            catch (SocketException) { }
            BeginReceive();
        }

        public void Send(byte[] datagram)
        {
            if (peer == null || closed) return;
            try { udp.Send(datagram, datagram.Length, peer); } catch (SocketException) { }
        }

        public bool TryReceive(out byte[] datagram) => inbox.TryDequeue(out datagram);
        public void Poll() { }
        public void Dispose() { closed = true; udp.Close(); }
    }
}
