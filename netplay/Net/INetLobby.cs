using System;
using System.Collections.Generic;

namespace Bumpy.ZX.Netplay
{
    /// <summary>A room in the lobby: what the host plays and what a joining player must have.</summary>
    public sealed class LobbySession
    {
        public string Name = "", HostNick = "", GameId = "", Title = "", Sha1 = "", ProfileHash = "", Region = "";
        public int Version, Players, MaxPlayers = 2;
        /// <summary>The service's own handle (Fusion SessionInfo).</summary>
        public object Handle;
    }

    /// <summary>
    /// Matchmaking service (Photon Fusion in <c>NetplayFusion/FusionLobby.cs</c>). The Netplay assembly does not reference
    /// Fusion: the Fusion assembly registers itself in <see cref="NetLobbies.Factory"/> at start-up.
    /// </summary>
    public interface INetLobby : IDisposable
    {
        string Name { get; }
        string Status { get; }
        IReadOnlyList<LobbySession> Sessions { get; }
        /// <summary>Connect to the lobby and keep the session list up to date.</summary>
        void Refresh();
        void Host(LobbySession info, Action<INetLink> ready, Action<string> failed);
        void Join(LobbySession session, Action<INetLink> ready, Action<string> failed);
    }

    public static class NetLobbies
    {
        /// <summary>Set by the matchmaking assembly (null = only direct UDP is available).</summary>
        public static Func<INetLobby> Factory;
    }
}
