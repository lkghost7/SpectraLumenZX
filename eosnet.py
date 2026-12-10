# -*- coding: utf-8 -*-
"""Транспорт Epic Online Services (EOS) для Spectra Lumen ZX.

Поднимает локальный WebSocket-мост на 127.0.0.1:<случайный порт> (без прав брандмауэра)
с тем же протоколом, что и netrelay.py / ZXWsClient, а наружу работает через:
  - EOS Connect (Device ID — вход без аккаунта Epic Games);
  - EOS Lobbies (публичный список комнат в bucket "SLZX1", 2–3 игрока);
  - EOS P2P (прямое соединение с автоматическим ретранслятором Epic при строгом NAT;
    быстрый канал для нажатий/пинга, надёжный с фрагментацией для остальных событий).

Только стандартная библиотека Python + EOSSDK-Win64-Shipping.dll через ctypes.
"""
import asyncio, base64, ctypes, hashlib, json, os, pathlib, queue, socket, struct, sys, threading, time, traceback, zlib
from ctypes import (
    c_int32, c_uint32, c_int64, c_uint64, c_double, c_char, c_char_p, c_void_p, c_uint8,
    POINTER, Structure, Union, CFUNCTYPE, byref, pointer, create_string_buffer
)

GUID = b'258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
BUCKET_ID = 'SLZX1'
HUB_LOBBY_ID = 'SLZX_GLOBAL_HUB_V1'
HUB_BUCKET_ID = 'SLZX_HUB'
MAX_P2P_CHUNK = 1100        # EOS_P2P_MAX_PACKET_SIZE = 1170; запас под заголовок фрагмента
MAX_WS_MSG = 1 << 20        # 1 МБ

_P2P_CLOSE_REASONS = {
    3: 'таймаут P2P — второй игрок не ответил (проверьте VPN или брандмауэр)',
    4: 'слишком много открытых P2P-соединений Epic',
    5: 'получено некорректное сообщение P2P',
    6: 'получены повреждённые данные P2P',
    7: 'не удалось установить канал Epic P2P/ретранслятор (проверьте VPN, интернет или брандмауэр)',
    8: 'P2P-соединение оборвалось',
    9: 'ошибка согласования Epic P2P (проверьте интернет или VPN)',
    10: 'внутренняя ошибка Epic P2P',
    11: 'второй игрок не принял P2P-соединение',
}


def _lobby_err_ru(rstr):
    s = str(rstr or '')
    lo = s.lower()
    if 'notfound' in lo:
        return 'комната уже закрыта или не найдена'
    if 'toomanyplayers' in lo or 'full' in lo:
        return 'в комнате уже нет свободных мест'
    if 'noconnection' in lo or 'timedout' in lo or 'network' in lo:
        return 'нет связи с серверами Epic (проверьте интернет или VPN)'
    return 'ошибка Epic (' + s + ')'

# ---------- ctypes-описания EOS C SDK v1.20.1.2 (#pragma pack(push, 8)) ----------
EOS_Bool = c_int32
EOS_EResult = c_int32
EOS_HPlatform = c_void_p
EOS_HConnect = c_void_p
EOS_HLobby = c_void_p
EOS_HLobbyModification = c_void_p
EOS_HLobbyDetails = c_void_p
EOS_HLobbySearch = c_void_p
EOS_HP2P = c_void_p
EOS_ProductUserId = c_void_p
EOS_ContinuanceToken = c_void_p
EOS_NotificationId = c_uint64


class EOS_InitializeOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('AllocateMemoryFunction', c_void_p),
        ('ReallocateMemoryFunction', c_void_p),
        ('ReleaseMemoryFunction', c_void_p),
        ('ProductName', c_char_p),
        ('ProductVersion', c_char_p),
        ('Reserved', c_void_p),
        ('SystemInitializeOptions', c_void_p),
        ('OverrideThreadAffinity', c_void_p),
    ]


class EOS_Platform_ClientCredentials(Structure):
    _pack_ = 8
    _fields_ = [('ClientId', c_char_p), ('ClientSecret', c_char_p)]


class EOS_Platform_Options(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('Reserved', c_void_p),
        ('ProductId', c_char_p),
        ('SandboxId', c_char_p),
        ('ClientCredentials', EOS_Platform_ClientCredentials),
        ('bIsServer', EOS_Bool),
        ('EncryptionKey', c_char_p),
        ('OverrideCountryCode', c_char_p),
        ('OverrideLocaleCode', c_char_p),
        ('DeploymentId', c_char_p),
        ('Flags', c_uint64),
        ('CacheDirectory', c_char_p),
        ('TickBudgetInMilliseconds', c_uint32),
        ('RTCOptions', c_void_p),
        ('IntegratedPlatformOptionsContainerHandle', c_void_p),
        ('SystemSpecificOptions', c_void_p),
        ('TaskNetworkTimeoutSeconds', POINTER(c_double)),
    ]


class EOS_LogMessage(Structure):
    _pack_ = 8
    _fields_ = [('Category', c_char_p), ('Message', c_char_p), ('Level', c_int32)]


class EOS_Connect_CreateDeviceIdOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('DeviceModel', c_char_p)]


class EOS_Connect_CreateDeviceIdCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [('ResultCode', EOS_EResult), ('ClientData', c_void_p)]


class EOS_Connect_Credentials(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('Token', c_char_p), ('Type', c_int32)]


class EOS_Connect_UserLoginInfo(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('DisplayName', c_char_p), ('NsaIdToken', c_char_p)]


class EOS_Connect_LoginOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('Credentials', POINTER(EOS_Connect_Credentials)),
        ('UserLoginInfo', POINTER(EOS_Connect_UserLoginInfo)),
    ]


class EOS_Connect_LoginCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [
        ('ResultCode', EOS_EResult),
        ('ClientData', c_void_p),
        ('LocalUserId', EOS_ProductUserId),
        ('ContinuanceToken', EOS_ContinuanceToken),
    ]


class EOS_Connect_AddNotifyAuthExpirationOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_Connect_AuthExpirationCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [('ClientData', c_void_p), ('LocalUserId', EOS_ProductUserId)]


class EOS_Lobby_CreateLobbyOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('MaxLobbyMembers', c_uint32),
        ('PermissionLevel', c_int32),
        ('bPresenceEnabled', EOS_Bool),
        ('bAllowInvites', EOS_Bool),
        ('BucketId', c_char_p),
        ('bDisableHostMigration', EOS_Bool),
        ('bEnableRTCRoom', EOS_Bool),
        ('LocalRTCOptions', c_void_p),
        ('LobbyId', c_char_p),
        ('bEnableJoinById', EOS_Bool),
        ('bRejoinAfterKickRequiresInvite', EOS_Bool),
        ('AllowedPlatformIds', POINTER(c_uint32)),
        ('AllowedPlatformIdsCount', c_uint32),
        ('bCrossplayOptOut', EOS_Bool),
        ('RTCRoomJoinActionType', c_int32),
    ]


class EOS_Lobby_CreateLobbyCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [('ResultCode', EOS_EResult), ('ClientData', c_void_p), ('LobbyId', c_char_p)]


class EOS_Lobby_DestroyLobbyOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('LocalUserId', EOS_ProductUserId), ('LobbyId', c_char_p)]


class EOS_Lobby_DestroyLobbyCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [('ResultCode', EOS_EResult), ('ClientData', c_void_p), ('LobbyId', c_char_p)]


class EOS_Lobby_JoinLobbyByIdOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LobbyId', c_char_p),
        ('LocalUserId', EOS_ProductUserId),
        ('bPresenceEnabled', EOS_Bool),
        ('LocalRTCOptions', c_void_p),
        ('bCrossplayOptOut', EOS_Bool),
        ('RTCRoomJoinActionType', c_int32),
    ]


class EOS_Lobby_JoinLobbyByIdCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [('ResultCode', EOS_EResult), ('ClientData', c_void_p), ('LobbyId', c_char_p)]


class EOS_Lobby_LeaveLobbyOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('LocalUserId', EOS_ProductUserId), ('LobbyId', c_char_p)]


class EOS_Lobby_LeaveLobbyCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [('ResultCode', EOS_EResult), ('ClientData', c_void_p), ('LobbyId', c_char_p)]


class EOS_Lobby_UpdateLobbyModificationOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('LocalUserId', EOS_ProductUserId), ('LobbyId', c_char_p)]


class EOS_Lobby_AttributeValue(Union):
    _fields_ = [
        ('AsInt64', c_int64),
        ('AsDouble', c_double),
        ('AsBool', EOS_Bool),
        ('AsUtf8', c_char_p),
    ]


class EOS_Lobby_AttributeData(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('Key', c_char_p),
        ('Value', EOS_Lobby_AttributeValue),
        ('ValueType', c_int32),
    ]


class EOS_Lobby_Attribute(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('Data', POINTER(EOS_Lobby_AttributeData)),
        ('Visibility', c_int32),
    ]


class EOS_LobbyModification_AddAttributeOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('Attribute', POINTER(EOS_Lobby_AttributeData)),
        ('Visibility', c_int32),
    ]


class EOS_Lobby_UpdateLobbyOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('LobbyModificationHandle', EOS_HLobbyModification)]


class EOS_Lobby_UpdateLobbyCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [('ResultCode', EOS_EResult), ('ClientData', c_void_p), ('LobbyId', c_char_p)]


class EOS_Lobby_AddNotifyLobbyMemberStatusReceivedOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_Lobby_AddNotifyLobbyMemberUpdateReceivedOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_Lobby_LobbyMemberUpdateReceivedCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [
        ('ClientData', c_void_p),
        ('LobbyId', c_char_p),
        ('TargetUserId', EOS_ProductUserId),
    ]


class EOS_LobbyDetails_GetMemberAttributeCountOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('TargetUserId', EOS_ProductUserId)]


class EOS_LobbyDetails_CopyMemberAttributeByIndexOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('TargetUserId', EOS_ProductUserId), ('AttrIndex', c_uint32)]


class EOS_Lobby_LobbyMemberStatusReceivedCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [
        ('ClientData', c_void_p),
        ('LobbyId', c_char_p),
        ('TargetUserId', EOS_ProductUserId),
        ('CurrentStatus', c_int32),
    ]


class EOS_Lobby_CopyLobbyDetailsHandleOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('LobbyId', c_char_p), ('LocalUserId', EOS_ProductUserId)]


class EOS_Lobby_CreateLobbySearchOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('MaxResults', c_uint32)]


class EOS_LobbySearch_SetParameterOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('Parameter', POINTER(EOS_Lobby_AttributeData)),
        ('ComparisonOp', c_int32),
    ]


class EOS_LobbySearch_FindOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('LocalUserId', EOS_ProductUserId)]


class EOS_LobbySearch_FindCallbackInfo(Structure):
    _pack_ = 8
    _fields_ = [('ResultCode', EOS_EResult), ('ClientData', c_void_p)]


class EOS_LobbySearch_GetSearchResultCountOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_LobbySearch_CopySearchResultByIndexOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('LobbyIndex', c_uint32)]


class EOS_LobbyDetails_Info(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LobbyId', c_char_p),
        ('LobbyOwnerUserId', EOS_ProductUserId),
        ('PermissionLevel', c_int32),
        ('AvailableSlots', c_uint32),
        ('MaxMembers', c_uint32),
        ('bAllowInvites', EOS_Bool),
        ('BucketId', c_char_p),
        ('bAllowHostMigration', EOS_Bool),
        ('bRTCRoomEnabled', EOS_Bool),
        ('bAllowJoinById', EOS_Bool),
        ('bRejoinAfterKickRequiresInvite', EOS_Bool),
        ('bPresenceEnabled', EOS_Bool),
        ('AllowedPlatformIds', POINTER(c_uint32)),
        ('AllowedPlatformIdsCount', c_uint32),
    ]


class EOS_LobbyDetails_CopyInfoOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_LobbyDetails_GetLobbyOwnerOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_LobbyDetails_GetAttributeCountOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_LobbyDetails_CopyAttributeByIndexOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('AttrIndex', c_uint32)]


class EOS_LobbyDetails_GetMemberCountOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_LobbyDetails_GetMemberByIndexOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('MemberIndex', c_uint32)]


class EOS_P2P_SocketId(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('SocketName', c_char * 33)]


class EOS_P2P_SendPacketOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('RemoteUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
        ('Channel', c_uint8),
        ('DataLengthBytes', c_uint32),
        ('Data', c_void_p),
        ('bAllowDelayedDelivery', EOS_Bool),
        ('Reliability', c_int32),
        ('bDisableAutoAcceptConnection', EOS_Bool),
    ]


class EOS_P2P_GetNextReceivedPacketSizeOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('RequestedChannel', POINTER(c_uint8)),
    ]


class EOS_P2P_ReceivePacketOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('MaxDataSizeBytes', c_uint32),
        ('RequestedChannel', POINTER(c_uint8)),
    ]


class EOS_P2P_AddNotifyPeerConnectionRequestOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
    ]


class EOS_P2P_OnIncomingConnectionRequestInfo(Structure):
    _pack_ = 8
    _fields_ = [
        ('ClientData', c_void_p),
        ('LocalUserId', EOS_ProductUserId),
        ('RemoteUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
    ]


class EOS_P2P_AddNotifyPeerConnectionEstablishedOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
    ]


class EOS_P2P_OnPeerConnectionEstablishedInfo(Structure):
    _pack_ = 8
    _fields_ = [
        ('ClientData', c_void_p),
        ('LocalUserId', EOS_ProductUserId),
        ('RemoteUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
        ('ConnectionType', c_int32),
        ('NetworkType', c_int32),
    ]


class EOS_P2P_AddNotifyPeerConnectionClosedOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
    ]


class EOS_P2P_OnRemoteConnectionClosedInfo(Structure):
    _pack_ = 8
    _fields_ = [
        ('ClientData', c_void_p),
        ('LocalUserId', EOS_ProductUserId),
        ('RemoteUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
        ('Reason', c_int32),
    ]


class EOS_P2P_AcceptConnectionOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('RemoteUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
    ]


class EOS_P2P_CloseConnectionOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('RemoteUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
    ]


class EOS_P2P_CloseConnectionsOptions(Structure):
    _pack_ = 8
    _fields_ = [
        ('ApiVersion', c_int32),
        ('LocalUserId', EOS_ProductUserId),
        ('SocketId', POINTER(EOS_P2P_SocketId)),
    ]


class EOS_P2P_QueryNATTypeOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32)]


class EOS_P2P_OnQueryNATTypeCompleteInfo(Structure):
    _pack_ = 8
    _fields_ = [('ResultCode', EOS_EResult), ('ClientData', c_void_p), ('NATType', c_int32)]


class EOS_P2P_SetRelayControlOptions(Structure):
    _pack_ = 8
    _fields_ = [('ApiVersion', c_int32), ('RelayControl', c_int32)]


LOG_CB_T = CFUNCTYPE(None, POINTER(EOS_LogMessage))
CREATE_DEV_CB_T = CFUNCTYPE(None, POINTER(EOS_Connect_CreateDeviceIdCallbackInfo))
LOGIN_CB_T = CFUNCTYPE(None, POINTER(EOS_Connect_LoginCallbackInfo))
AUTH_EXP_CB_T = CFUNCTYPE(None, POINTER(EOS_Connect_AuthExpirationCallbackInfo))
CREATE_LOBBY_CB_T = CFUNCTYPE(None, POINTER(EOS_Lobby_CreateLobbyCallbackInfo))
DESTROY_LOBBY_CB_T = CFUNCTYPE(None, POINTER(EOS_Lobby_DestroyLobbyCallbackInfo))
JOIN_LOBBY_CB_T = CFUNCTYPE(None, POINTER(EOS_Lobby_JoinLobbyByIdCallbackInfo))
LEAVE_LOBBY_CB_T = CFUNCTYPE(None, POINTER(EOS_Lobby_LeaveLobbyCallbackInfo))
UPDATE_LOBBY_CB_T = CFUNCTYPE(None, POINTER(EOS_Lobby_UpdateLobbyCallbackInfo))
MEMBER_STATUS_CB_T = CFUNCTYPE(None, POINTER(EOS_Lobby_LobbyMemberStatusReceivedCallbackInfo))
MEMBER_UPDATE_CB_T = CFUNCTYPE(None, POINTER(EOS_Lobby_LobbyMemberUpdateReceivedCallbackInfo))
FIND_LOBBY_CB_T = CFUNCTYPE(None, POINTER(EOS_LobbySearch_FindCallbackInfo))
P2P_REQ_CB_T = CFUNCTYPE(None, POINTER(EOS_P2P_OnIncomingConnectionRequestInfo))
P2P_EST_CB_T = CFUNCTYPE(None, POINTER(EOS_P2P_OnPeerConnectionEstablishedInfo))
P2P_CLS_CB_T = CFUNCTYPE(None, POINTER(EOS_P2P_OnRemoteConnectionClosedInfo))
NAT_CB_T = CFUNCTYPE(None, POINTER(EOS_P2P_OnQueryNATTypeCompleteInfo))


def _bind_dll(eos):
    eos.EOS_EResult_ToString.argtypes = [EOS_EResult]; eos.EOS_EResult_ToString.restype = c_char_p
    eos.EOS_EResult_IsOperationComplete.argtypes = [EOS_EResult]; eos.EOS_EResult_IsOperationComplete.restype = EOS_Bool
    eos.EOS_Initialize.argtypes = [POINTER(EOS_InitializeOptions)]; eos.EOS_Initialize.restype = EOS_EResult
    eos.EOS_Shutdown.argtypes = []; eos.EOS_Shutdown.restype = EOS_EResult
    eos.EOS_Platform_Create.argtypes = [POINTER(EOS_Platform_Options)]; eos.EOS_Platform_Create.restype = EOS_HPlatform
    eos.EOS_Platform_Release.argtypes = [EOS_HPlatform]
    eos.EOS_Platform_Tick.argtypes = [EOS_HPlatform]
    eos.EOS_Platform_GetConnectInterface.argtypes = [EOS_HPlatform]; eos.EOS_Platform_GetConnectInterface.restype = EOS_HConnect
    eos.EOS_Platform_GetLobbyInterface.argtypes = [EOS_HPlatform]; eos.EOS_Platform_GetLobbyInterface.restype = EOS_HLobby
    eos.EOS_Platform_GetP2PInterface.argtypes = [EOS_HPlatform]; eos.EOS_Platform_GetP2PInterface.restype = EOS_HP2P
    eos.EOS_ProductUserId_ToString.argtypes = [EOS_ProductUserId, c_char_p, POINTER(c_int32)]; eos.EOS_ProductUserId_ToString.restype = EOS_EResult
    eos.EOS_ProductUserId_FromString.argtypes = [c_char_p]; eos.EOS_ProductUserId_FromString.restype = EOS_ProductUserId
    eos.EOS_Logging_SetCallback.argtypes = [LOG_CB_T]; eos.EOS_Logging_SetCallback.restype = EOS_EResult
    eos.EOS_Logging_SetLogLevel.argtypes = [c_int32, c_int32]; eos.EOS_Logging_SetLogLevel.restype = EOS_EResult

    eos.EOS_Connect_CreateDeviceId.argtypes = [EOS_HConnect, POINTER(EOS_Connect_CreateDeviceIdOptions), c_void_p, CREATE_DEV_CB_T]
    eos.EOS_Connect_Login.argtypes = [EOS_HConnect, POINTER(EOS_Connect_LoginOptions), c_void_p, LOGIN_CB_T]
    eos.EOS_Connect_AddNotifyAuthExpiration.argtypes = [EOS_HConnect, POINTER(EOS_Connect_AddNotifyAuthExpirationOptions), c_void_p, AUTH_EXP_CB_T]
    eos.EOS_Connect_AddNotifyAuthExpiration.restype = EOS_NotificationId
    eos.EOS_Connect_RemoveNotifyAuthExpiration.argtypes = [EOS_HConnect, EOS_NotificationId]

    eos.EOS_Lobby_CreateLobby.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_CreateLobbyOptions), c_void_p, CREATE_LOBBY_CB_T]
    eos.EOS_Lobby_DestroyLobby.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_DestroyLobbyOptions), c_void_p, DESTROY_LOBBY_CB_T]
    eos.EOS_Lobby_JoinLobbyById.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_JoinLobbyByIdOptions), c_void_p, JOIN_LOBBY_CB_T]
    eos.EOS_Lobby_LeaveLobby.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_LeaveLobbyOptions), c_void_p, LEAVE_LOBBY_CB_T]
    eos.EOS_Lobby_UpdateLobbyModification.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_UpdateLobbyModificationOptions), POINTER(EOS_HLobbyModification)]
    eos.EOS_Lobby_UpdateLobbyModification.restype = EOS_EResult
    eos.EOS_LobbyModification_AddAttribute.argtypes = [EOS_HLobbyModification, POINTER(EOS_LobbyModification_AddAttributeOptions)]
    eos.EOS_LobbyModification_AddAttribute.restype = EOS_EResult
    eos.EOS_LobbyModification_AddMemberAttribute.argtypes = [EOS_HLobbyModification, POINTER(EOS_LobbyModification_AddAttributeOptions)]
    eos.EOS_LobbyModification_AddMemberAttribute.restype = EOS_EResult
    eos.EOS_LobbyModification_Release.argtypes = [EOS_HLobbyModification]
    eos.EOS_Lobby_UpdateLobby.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_UpdateLobbyOptions), c_void_p, UPDATE_LOBBY_CB_T]
    eos.EOS_Lobby_AddNotifyLobbyMemberStatusReceived.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_AddNotifyLobbyMemberStatusReceivedOptions), c_void_p, MEMBER_STATUS_CB_T]
    eos.EOS_Lobby_AddNotifyLobbyMemberStatusReceived.restype = EOS_NotificationId
    eos.EOS_Lobby_RemoveNotifyLobbyMemberStatusReceived.argtypes = [EOS_HLobby, EOS_NotificationId]
    eos.EOS_Lobby_AddNotifyLobbyMemberUpdateReceived.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_AddNotifyLobbyMemberUpdateReceivedOptions), c_void_p, MEMBER_UPDATE_CB_T]
    eos.EOS_Lobby_AddNotifyLobbyMemberUpdateReceived.restype = EOS_NotificationId
    eos.EOS_Lobby_RemoveNotifyLobbyMemberUpdateReceived.argtypes = [EOS_HLobby, EOS_NotificationId]
    eos.EOS_Lobby_CopyLobbyDetailsHandle.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_CopyLobbyDetailsHandleOptions), POINTER(EOS_HLobbyDetails)]
    eos.EOS_Lobby_CopyLobbyDetailsHandle.restype = EOS_EResult
    eos.EOS_Lobby_CreateLobbySearch.argtypes = [EOS_HLobby, POINTER(EOS_Lobby_CreateLobbySearchOptions), POINTER(EOS_HLobbySearch)]
    eos.EOS_Lobby_CreateLobbySearch.restype = EOS_EResult
    eos.EOS_LobbySearch_SetParameter.argtypes = [EOS_HLobbySearch, POINTER(EOS_LobbySearch_SetParameterOptions)]
    eos.EOS_LobbySearch_SetParameter.restype = EOS_EResult
    eos.EOS_LobbySearch_Find.argtypes = [EOS_HLobbySearch, POINTER(EOS_LobbySearch_FindOptions), c_void_p, FIND_LOBBY_CB_T]
    eos.EOS_LobbySearch_GetSearchResultCount.argtypes = [EOS_HLobbySearch, POINTER(EOS_LobbySearch_GetSearchResultCountOptions)]
    eos.EOS_LobbySearch_GetSearchResultCount.restype = c_uint32
    eos.EOS_LobbySearch_CopySearchResultByIndex.argtypes = [EOS_HLobbySearch, POINTER(EOS_LobbySearch_CopySearchResultByIndexOptions), POINTER(EOS_HLobbyDetails)]
    eos.EOS_LobbySearch_CopySearchResultByIndex.restype = EOS_EResult
    eos.EOS_LobbySearch_Release.argtypes = [EOS_HLobbySearch]
    eos.EOS_LobbyDetails_CopyInfo.argtypes = [EOS_HLobbyDetails, POINTER(EOS_LobbyDetails_CopyInfoOptions), POINTER(POINTER(EOS_LobbyDetails_Info))]
    eos.EOS_LobbyDetails_CopyInfo.restype = EOS_EResult
    eos.EOS_LobbyDetails_Info_Release.argtypes = [POINTER(EOS_LobbyDetails_Info)]
    eos.EOS_LobbyDetails_GetLobbyOwner.argtypes = [EOS_HLobbyDetails, POINTER(EOS_LobbyDetails_GetLobbyOwnerOptions)]
    eos.EOS_LobbyDetails_GetLobbyOwner.restype = EOS_ProductUserId
    eos.EOS_LobbyDetails_GetAttributeCount.argtypes = [EOS_HLobbyDetails, POINTER(EOS_LobbyDetails_GetAttributeCountOptions)]
    eos.EOS_LobbyDetails_GetAttributeCount.restype = c_uint32
    eos.EOS_LobbyDetails_CopyAttributeByIndex.argtypes = [EOS_HLobbyDetails, POINTER(EOS_LobbyDetails_CopyAttributeByIndexOptions), POINTER(POINTER(EOS_Lobby_Attribute))]
    eos.EOS_LobbyDetails_CopyAttributeByIndex.restype = EOS_EResult
    eos.EOS_Lobby_Attribute_Release.argtypes = [POINTER(EOS_Lobby_Attribute)]
    eos.EOS_LobbyDetails_GetMemberCount.argtypes = [EOS_HLobbyDetails, POINTER(EOS_LobbyDetails_GetMemberCountOptions)]
    eos.EOS_LobbyDetails_GetMemberCount.restype = c_uint32
    eos.EOS_LobbyDetails_GetMemberByIndex.argtypes = [EOS_HLobbyDetails, POINTER(EOS_LobbyDetails_GetMemberByIndexOptions)]
    eos.EOS_LobbyDetails_GetMemberByIndex.restype = EOS_ProductUserId
    eos.EOS_LobbyDetails_GetMemberAttributeCount.argtypes = [EOS_HLobbyDetails, POINTER(EOS_LobbyDetails_GetMemberAttributeCountOptions)]
    eos.EOS_LobbyDetails_GetMemberAttributeCount.restype = c_uint32
    eos.EOS_LobbyDetails_CopyMemberAttributeByIndex.argtypes = [EOS_HLobbyDetails, POINTER(EOS_LobbyDetails_CopyMemberAttributeByIndexOptions), POINTER(POINTER(EOS_Lobby_Attribute))]
    eos.EOS_LobbyDetails_CopyMemberAttributeByIndex.restype = EOS_EResult
    eos.EOS_LobbyDetails_Release.argtypes = [EOS_HLobbyDetails]

    eos.EOS_P2P_SendPacket.argtypes = [EOS_HP2P, POINTER(EOS_P2P_SendPacketOptions)]
    eos.EOS_P2P_SendPacket.restype = EOS_EResult
    eos.EOS_P2P_GetNextReceivedPacketSize.argtypes = [EOS_HP2P, POINTER(EOS_P2P_GetNextReceivedPacketSizeOptions), POINTER(c_uint32)]
    eos.EOS_P2P_GetNextReceivedPacketSize.restype = EOS_EResult
    eos.EOS_P2P_ReceivePacket.argtypes = [EOS_HP2P, POINTER(EOS_P2P_ReceivePacketOptions), POINTER(EOS_ProductUserId), POINTER(EOS_P2P_SocketId), POINTER(c_uint8), c_void_p, POINTER(c_uint32)]
    eos.EOS_P2P_ReceivePacket.restype = EOS_EResult
    eos.EOS_P2P_AddNotifyPeerConnectionRequest.argtypes = [EOS_HP2P, POINTER(EOS_P2P_AddNotifyPeerConnectionRequestOptions), c_void_p, P2P_REQ_CB_T]
    eos.EOS_P2P_AddNotifyPeerConnectionRequest.restype = EOS_NotificationId
    eos.EOS_P2P_RemoveNotifyPeerConnectionRequest.argtypes = [EOS_HP2P, EOS_NotificationId]
    eos.EOS_P2P_AddNotifyPeerConnectionEstablished.argtypes = [EOS_HP2P, POINTER(EOS_P2P_AddNotifyPeerConnectionEstablishedOptions), c_void_p, P2P_EST_CB_T]
    eos.EOS_P2P_AddNotifyPeerConnectionEstablished.restype = EOS_NotificationId
    eos.EOS_P2P_RemoveNotifyPeerConnectionEstablished.argtypes = [EOS_HP2P, EOS_NotificationId]
    eos.EOS_P2P_AddNotifyPeerConnectionClosed.argtypes = [EOS_HP2P, POINTER(EOS_P2P_AddNotifyPeerConnectionClosedOptions), c_void_p, P2P_CLS_CB_T]
    eos.EOS_P2P_AddNotifyPeerConnectionClosed.restype = EOS_NotificationId
    eos.EOS_P2P_RemoveNotifyPeerConnectionClosed.argtypes = [EOS_HP2P, EOS_NotificationId]
    eos.EOS_P2P_AcceptConnection.argtypes = [EOS_HP2P, POINTER(EOS_P2P_AcceptConnectionOptions)]
    eos.EOS_P2P_AcceptConnection.restype = EOS_EResult
    eos.EOS_P2P_CloseConnection.argtypes = [EOS_HP2P, POINTER(EOS_P2P_CloseConnectionOptions)]
    eos.EOS_P2P_CloseConnection.restype = EOS_EResult
    eos.EOS_P2P_CloseConnections.argtypes = [EOS_HP2P, POINTER(EOS_P2P_CloseConnectionsOptions)]
    eos.EOS_P2P_CloseConnections.restype = EOS_EResult
    eos.EOS_P2P_QueryNATType.argtypes = [EOS_HP2P, POINTER(EOS_P2P_QueryNATTypeOptions), c_void_p, NAT_CB_T]
    eos.EOS_P2P_SetRelayControl.argtypes = [EOS_HP2P, POINTER(EOS_P2P_SetRelayControlOptions)]
    eos.EOS_P2P_SetRelayControl.restype = EOS_EResult


def _find_dll():
    cands = []
    if getattr(sys, 'frozen', False):
        cands.append(pathlib.Path(sys._MEIPASS) / 'EOSSDK-Win64-Shipping.dll')
        cands.append(pathlib.Path(sys.executable).resolve().parent / 'EOSSDK-Win64-Shipping.dll')
    here = pathlib.Path(__file__).resolve().parent
    cands.append(here / 'EOSSDK-Win64-Shipping.dll')
    cands.append(here.parent / 'work' / 'eos_sdk' / 'SDK' / 'Bin' / 'EOSSDK-Win64-Shipping.dll')
    for p in cands:
        if p.is_file():
            return p
    return None


def _load_creds():
    cands = []
    if getattr(sys, 'frozen', False):
        cands.append(pathlib.Path(sys._MEIPASS) / 'eos_creds.json')
        cands.append(pathlib.Path(sys.executable).resolve().parent / 'eos_creds.json')
    here = pathlib.Path(__file__).resolve().parent
    cands.append(here / 'eos_creds.json')
    cands.append(here.parent / 'work' / 'eos_creds.json')
    for p in cands:
        if p.is_file():
            try:
                d = json.loads(p.read_text(encoding='utf-8'))
                if all(d.get(k) for k in ('product_id', 'sandbox_id', 'deployment_id', 'client_id', 'client_secret')):
                    return d
            except Exception:
                pass
    return None


def _actor_nr(puid_str, owner_puid_str):
    if puid_str == owner_puid_str:
        return 1
    return (zlib.crc32(puid_str.encode('utf-8')) % 30000) + 2


def _make_socket_id(name):
    sid = EOS_P2P_SocketId(ApiVersion=1)
    b = name.encode('ascii', 'ignore')[:32]
    sid.SocketName = b
    return sid


# ---------- Лёгкий локальный WebSocket (только 127.0.0.1) ----------
class _WsConn:
    def __init__(self, w, ws_id=0):
        self.w = w
        self.ws_id = ws_id
        self.alive = True
        self.uid = ''
        self.nick = ''

    def send(self, obj):
        if not self.alive:
            return
        data = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        n = len(data)
        hdr = bytes([0x81, n]) if n < 126 else bytes([0x81, 126]) + struct.pack('>H', n) if n < 65536 else bytes([0x81, 127]) + struct.pack('>Q', n)
        try:
            self.w.write(hdr + data)
        except Exception:
            self.close()

    def close(self):
        if self.alive:
            self.alive = False
            try:
                self.w.close()
            except Exception:
                pass


class EosHost:
    """Управляет EOS SDK и локальным WebSocket-мостом для ZXWsClient."""

    def __init__(self, log=None):
        self.log = log or (lambda m: None)
        self._lock = threading.Lock()
        self._cmd_q = queue.Queue()
        self._eos_thread = None
        self._ws_thread = None
        self._ws_loop = None
        self._ws_server = None
        self._ws_conn = None
        self._hub_ws_conn = None
        self._ws_port = 0
        self._ws_seq = 0
        self._active_ws_id = 0
        self._room_seq = 0
        self._hub_seq = 0
        self._eos_inited = False
        self._deferred_cmds = []
        self._auth_refresh_at = 0.0
        self._stop_evt = threading.Event()
        self._ready_evt = threading.Event()

        # EOS state (только из _eos_thread!)
        self.eos = None
        self.plat = None
        self.h_conn = None
        self.h_lobby = None
        self.h_p2p = None
        self.local_puid = None
        self.local_puid_str = ''
        self.nat_type = 0               # 0=unknown, 1=open, 2=moderate, 3=strict
        self.conn_type = ''             # '' | 'direct' | 'relay'
        self.err = ''
        self.ready = False

        # Текущее лобби и список комнат
        self.rooms_cache = []           # [{name, n, props, lobby_id, owner_puid}]
        self.code_to_lobby = {}         # code -> lobby_id
        self.lobby_id = ''
        self.lobby_code = ''
        self.lobby_props = {}
        self.lobby_host = False
        self.owner_puid_str = ''
        self.socket_name = ''
        self.peers = {}                 # puid_str -> EOS_ProductUserId
        self._seen_peers = {}           # puid_str -> EOS_ProductUserId (для полной очистки P2P при выходе)
        self.peers_conn = {}            # puid_str -> 'direct' | 'relay'
        self._announced_peers = set()   # puid_str, для которых уже отправили 'aj' в JS
        self._search_busy = False
        self._last_search = 0.0
        self._msg_seq = 0
        self._reasm = {}                # (puid_str, msg_id) -> {parts: {}, total: int, ts: float}

        # Общий хаб (чат и онлайн-статусы игроков, до 64 чел. в одном EOS-лобби)
        self.hub_want = False
        self.hub_joined = False
        self.hub_joining = False
        self.hub_nick = ''
        self.hub_st = {'s': 'idle'}
        self.hub_members = {}           # puid_str -> {'puid', 'nick', 'st'}
        self.hub_seen_msg = {}          # puid_str -> last msg id
        self.hub_msg_seq = 0
        self.hub_msg_queue = []         # исходящие сообщения общего чата
        self.hub_attr_dirty = False
        self.hub_updating = False
        self.hub_last_push = 0.0
        self.hub_last_sync = 0.0
        self.hub_rejoin_at = 0.0

        # Удерживаем ссылки на CFUNCTYPE-колбэки, чтобы GC их не освободил
        self._cbs = []
        self._pending_cbs = {}
        self._cb_seq = 0
        self._notif_ids = []
        self._recv_buf = (c_uint8 * 2048)()

    def available(self):
        return _find_dll() is not None and _load_creds() is not None

    def info(self):
        return {
            'ok': not self.err,
            'available': self.available(),
            'running': bool(self._ws_port and self._eos_thread and self._eos_thread.is_alive()),
            'ready': self.ready,
            'port': self._ws_port,
            'puid': self.local_puid_str,
            'nat': self.nat_type,
            'connType': self.conn_type,
            'err': self.err,
        }

    def start(self):
        with self._lock:
            if self._eos_thread and self._eos_thread.is_alive() and self._ws_port:
                if not self.ready and self.err:
                    self.err = ''
                    self._ready_evt.clear()
                    self._cmd_q.put(('retry_login', None))
                    self._ready_evt.wait(12.0)
                    if not self.ready and not self.err:
                        self.err = 'Таймаут подключения к Epic Online Services'
                return self.info()
            dll_p = _find_dll()
            creds = _load_creds()
            if not dll_p:
                self.err = 'Не найден EOSSDK-Win64-Shipping.dll'
                return self.info()
            if not creds:
                self.err = 'Не найден файл ключей eos_creds.json'
                return self.info()

            self.err = ''
            self._stop_evt.clear()
            self._ready_evt.clear()

            if not self._ws_thread or not self._ws_thread.is_alive():
                ws_ready = threading.Event()
                self._ws_thread = threading.Thread(target=self._run_ws, args=(ws_ready,), daemon=True)
                self._ws_thread.start()
                ws_ready.wait(5.0)
            if not self._ws_port:
                self.err = 'Не удалось запустить локальный WebSocket-мост EOS'
                return self.info()

            if not self._eos_thread or not self._eos_thread.is_alive():
                self._eos_thread = threading.Thread(target=self._run_eos, args=(dll_p, creds), daemon=True)
                self._eos_thread.start()
                self._ready_evt.wait(12.0)
                if not self.ready and not self.err:
                    self.err = 'Таймаут подключения к Epic Online Services'

            return self.info()

    def stop_room(self):
        """Выйти из лобби (при смене способа связи), оставив EOS SDK инициализированным."""
        if self._eos_thread and self._eos_thread.is_alive():
            self._cmd_q.put(('stop_room', {'_ws_seq': self._ws_seq}))
        return {'ok': True}

    def shutdown(self):
        """Полная остановка при закрытии программы."""
        self._stop_evt.set()
        loop = self._ws_loop
        srv = self._ws_server
        if loop and not loop.is_closed():
            def _close_ws():
                for conn in (self._ws_conn, self._hub_ws_conn):
                    if conn:
                        conn.close()
                self._ws_conn = None
                self._hub_ws_conn = None
                if srv:
                    srv.close()
            try:
                loop.call_soon_threadsafe(_close_ws)
            except Exception:
                pass
        if self._eos_thread and self._eos_thread.is_alive():
            self._eos_thread.join(timeout=2.0)
        if self._ws_thread and self._ws_thread.is_alive():
            self._ws_thread.join(timeout=2.0)
        self._ws_port = 0
        self._ws_server = None
        self._ws_loop = None
        return {'ok': True}

    # ---------- Локальный WebSocket-сервер ----------
    def _send_ws(self, obj):
        c = self._ws_conn
        loop = self._ws_loop
        if c and c.alive and loop:
            try:
                loop.call_soon_threadsafe(c.send, obj)
            except Exception:
                pass

    def _send_hub_ws(self, obj):
        c = self._hub_ws_conn
        loop = self._ws_loop
        if c and c.alive and loop:
            try:
                loop.call_soon_threadsafe(c.send, obj)
            except Exception:
                pass

    def _run_ws(self, ready_evt):
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        self._ws_loop = loop
        try:
            loop.run_until_complete(self._serve_ws(ready_evt))
        except Exception as e:
            self.log('EOS WS: ' + str(e))
            ready_evt.set()
        finally:
            try:
                loop.close()
            except Exception:
                pass

    async def _serve_ws(self, ready_evt):
        self._ws_server = await asyncio.start_server(self._handle_ws, '127.0.0.1', 0)
        self._ws_port = self._ws_server.sockets[0].getsockname()[1]
        ready_evt.set()
        try:
            async with self._ws_server:
                await self._ws_server.serve_forever()
        except asyncio.CancelledError:
            pass

    async def _handle_ws(self, reader, writer):
        try:
            writer.get_extra_info('socket').setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except Exception:
            pass
        c = None
        is_hub = False
        try:
            head = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), 10)
            lines = head.decode('latin-1').split('\r\n')
            req_parts = lines[0].split(' ') if lines else []
            path = req_parts[1] if len(req_parts) >= 2 else '/'
            is_hub = path.startswith('/hub')
            hdr = {}
            for ln in lines[1:]:
                if ':' in ln:
                    k, v = ln.split(':', 1); hdr[k.strip().lower()] = v.strip()
            key = hdr.get('sec-websocket-key')
            if not key or 'websocket' not in hdr.get('upgrade', '').lower():
                writer.write(b'HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nOK')
                await writer.drain(); writer.close(); return
            acc = base64.b64encode(hashlib.sha1((key + GUID.decode()).encode()).digest()).decode()
            writer.write(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n' % acc).encode())
            await writer.drain()

            if is_hub:
                c = _WsConn(writer, 0)
                old = self._hub_ws_conn
                self._hub_ws_conn = c
            else:
                self._ws_seq += 1
                c = _WsConn(writer, self._ws_seq)
                old = self._ws_conn
                self._ws_conn = c
            if old and old is not c:
                old.close()

            frag_buf = bytearray()
            frag_op = 0
            while c.alive:
                h = await reader.readexactly(2)
                fin = h[0] & 0x80
                op = h[0] & 0x0F
                mask = h[1] & 0x80
                ln = h[1] & 0x7F
                if ln == 126:
                    ln = struct.unpack('>H', await reader.readexactly(2))[0]
                elif ln == 127:
                    ln = struct.unpack('>Q', await reader.readexactly(8))[0]
                if ln > MAX_WS_MSG:
                    break
                mkey = await reader.readexactly(4) if mask else None
                pay = bytearray(await reader.readexactly(ln)) if ln else bytearray()
                if mkey:
                    for i in range(ln):
                        pay[i] ^= mkey[i & 3]
                if op == 8:
                    break
                if op == 9:
                    p = bytes(pay[:125])
                    writer.write(bytes([0x8A, len(p)]) + p)
                    continue
                if op == 10:
                    continue
                if op in (1, 2):
                    frag_op = op
                    frag_buf = pay
                elif op == 0:
                    if not frag_op:
                        continue
                    if len(frag_buf) + len(pay) > MAX_WS_MSG:
                        break
                    frag_buf.extend(pay)
                else:
                    continue
                if not fin:
                    continue
                full_op, full_pay = frag_op, bytes(frag_buf)
                frag_op = 0
                frag_buf = bytearray()
                if full_op == 1:
                    try:
                        m = json.loads(full_pay.decode('utf-8'))
                    except Exception:
                        continue
                    if not isinstance(m, dict):
                        continue
                    if is_hub:
                        self._on_hub_ws_msg(c, m)
                    else:
                        self._on_ws_msg(c, m)
        except (asyncio.IncompleteReadError, ConnectionResetError, BrokenPipeError, OSError, asyncio.TimeoutError):
            pass
        except Exception as e:
            self.log('EOS WS conn: ' + str(e))
        finally:
            if c:
                c.close()
                if is_hub:
                    if self._hub_ws_conn is c:
                        self._hub_ws_conn = None
                        self._cmd_q.put(('hub_leave', {}))
                else:
                    if self._ws_conn is c:
                        self._ws_conn = None
                        self._cmd_q.put(('ws_closed', {'_ws_id': c.ws_id}))

    def _on_hub_ws_msg(self, c, m):
        if not isinstance(m, dict):
            return
        op = m.get('op')
        if op == 'hb':
            c.send({'op': 'hb'})
            return
        if op in ('hub_join', 'hub_leave', 'hub_status', 'hub_msg'):
            self._cmd_q.put((op, m))

    def _on_ws_msg(self, c, m):
        if not isinstance(m, dict):
            return
        op = m.get('op')
        if op == 'hb':
            c.send({'op': 'hb'})
            return
        if op == 'hello':
            c.uid = str(m.get('uid') or '')[:64]
            c.nick = str(m.get('nick') or '')[:40]
            self._cmd_q.put(('hello', {'uid': c.uid, 'nick': c.nick, '_ws_id': c.ws_id}))
        elif op == 'name':
            c.nick = str(m.get('nick') or '')[:40]
        elif op in ('create', 'join', 'leave', 'ev', 'reset'):
            d = dict(m)
            d['_ws_id'] = c.ws_id
            self._cmd_q.put((op, d))

    # ---------- Поток EOS SDK ----------
    def _rstr(self, r):
        try:
            return self.eos.EOS_EResult_ToString(r).decode('utf-8', 'replace')
        except Exception:
            return str(r)

    def _puid_str(self, puid):
        if not puid:
            return ''
        buf = create_string_buffer(64)
        n = c_int32(64)
        if self.eos.EOS_ProductUserId_ToString(puid, buf, byref(n)) == 0:
            return buf.value.decode('utf-8', 'replace')
        return ''

    def _pin_cb(self, cb_type, fn):
        self._cb_seq += 1
        cid = self._cb_seq
        def wrapped(info_ptr):
            try:
                if info_ptr and self.eos:
                    rc = ctypes.cast(info_ptr, POINTER(c_int32)).contents.value
                    if self.eos.EOS_EResult_IsOperationComplete(rc) == 0:
                        return
            except Exception:
                pass
            try:
                fn(info_ptr)
            except Exception:
                self.log('EOS cb:\n' + traceback.format_exc())
            finally:
                self._pending_cbs.pop(cid, None)
        c_fn = cb_type(wrapped)
        self._pending_cbs[cid] = c_fn
        return c_fn

    def _run_eos(self, dll_path, creds):
        try:
            eos = ctypes.CDLL(str(dll_path))
            _bind_dll(eos)
            self.eos = eos

            init_opt = EOS_InitializeOptions(ApiVersion=5, ProductName=b'SpectraLumenZX', ProductVersion=b'0.88')
            r = eos.EOS_Initialize(byref(init_opt))
            if r not in (0, 15):  # EOS_Success or EOS_AlreadyConfigured
                self.err = 'EOS_Initialize: ' + self._rstr(r)
                self._ready_evt.set()
                return
            self._eos_inited = True

            @LOG_CB_T
            def _on_log(msg_ptr):
                try:
                    if not msg_ptr:
                        return
                    m = msg_ptr.contents
                    if m.Level <= 200:
                        cat = m.Category.decode('utf-8', 'replace') if m.Category else ''
                        msg = m.Message.decode('utf-8', 'replace') if m.Message else ''
                        self.log('EOS %s: %s' % (cat, msg))
                except Exception:
                    pass
            self._cbs.append(_on_log)
            eos.EOS_Logging_SetCallback(_on_log)
            eos.EOS_Logging_SetLogLevel(0x7FFFFFFF, 200)

            cache_dir = pathlib.Path(os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')) / 'SpectraLumenZX' / 'eos_cache'
            cache_dir.mkdir(parents=True, exist_ok=True)
            plat_opt = EOS_Platform_Options(
                ApiVersion=15,
                ProductId=creds['product_id'].encode('utf-8'),
                SandboxId=creds['sandbox_id'].encode('utf-8'),
                ClientCredentials=EOS_Platform_ClientCredentials(
                    ClientId=creds['client_id'].encode('utf-8'),
                    ClientSecret=creds['client_secret'].encode('utf-8'),
                ),
                bIsServer=0,
                DeploymentId=creds['deployment_id'].encode('utf-8'),
                Flags=0x00002 | 0x00004,    # DISABLE_OVERLAY | DISABLE_SOCIAL_OVERLAY
                CacheDirectory=str(cache_dir).encode('utf-8'),
                TickBudgetInMilliseconds=0,
            )
            self.plat = eos.EOS_Platform_Create(byref(plat_opt))
            if not self.plat:
                self.err = 'EOS_Platform_Create вернул NULL'
                self._ready_evt.set()
                return

            self.h_conn = eos.EOS_Platform_GetConnectInterface(self.plat)
            self.h_lobby = eos.EOS_Platform_GetLobbyInterface(self.plat)
            self.h_p2p = eos.EOS_Platform_GetP2PInterface(self.plat)

            # Разрешаем прямой P2P с автоматическим переходом на ретрансляторы Epic при строгом NAT
            eos.EOS_P2P_SetRelayControl(self.h_p2p, byref(EOS_P2P_SetRelayControlOptions(ApiVersion=1, RelayControl=1)))

            self._start_device_login()

            while not self._stop_evt.is_set():
                eos.EOS_Platform_Tick(self.plat)
                self._drain_cmds()
                if self.ready:
                    if self._auth_refresh_at and time.monotonic() >= self._auth_refresh_at:
                        self._auth_refresh_at = 0.0
                        self._do_connect_login(is_refresh=True)
                    if self.lobby_id:
                        self._drain_p2p()
                    else:
                        self._discard_p2p()
                if self.ready and not self.lobby_id and self._ws_conn and not self._search_busy:
                    now = time.monotonic()
                    if now - self._last_search >= 2.5:
                        self._start_search()
                if self.ready and self.hub_want:
                    now = time.monotonic()
                    if not self.hub_joined and not self.hub_joining and now >= self.hub_rejoin_at:
                        self._hub_enter()
                    elif self.hub_joined:
                        if (self.hub_attr_dirty or self.hub_msg_queue) and not self.hub_updating and now - self.hub_last_push >= 0.35:
                            self._hub_flush_attrs()
                        if now - self.hub_last_sync >= 8.0:
                            self._hub_sync_members(emit_msgs=True)
                time.sleep(0.005 if self.lobby_id else 0.02)
        except Exception as e:
            self.err = str(e) or e.__class__.__name__
            self.log('EOS fatal:\n' + traceback.format_exc())
            self._ready_evt.set()
        finally:
            self._cleanup_eos()

    def _cleanup_eos(self):
        self._room_seq += 1
        self._hub_seq += 1
        try:
            if self.plat and self.eos:
                need_tick = False
                if self.lobby_id and self.local_puid:
                    self._leave_or_destroy_lobby(quiet=True)
                    need_tick = True
                if self.hub_joined and self.local_puid:
                    self._hub_leave_eos()
                    need_tick = True
                if need_tick:
                    for _ in range(25):
                        self.eos.EOS_Platform_Tick(self.plat)
                        time.sleep(0.02)
                for kind, nid in self._notif_ids:
                    if not nid:
                        continue
                    try:
                        if kind == 'auth': self.eos.EOS_Connect_RemoveNotifyAuthExpiration(self.h_conn, nid)
                        elif kind == 'member': self.eos.EOS_Lobby_RemoveNotifyLobbyMemberStatusReceived(self.h_lobby, nid)
                        elif kind == 'member_upd': self.eos.EOS_Lobby_RemoveNotifyLobbyMemberUpdateReceived(self.h_lobby, nid)
                        elif kind == 'p2p_req': self.eos.EOS_P2P_RemoveNotifyPeerConnectionRequest(self.h_p2p, nid)
                        elif kind == 'p2p_est': self.eos.EOS_P2P_RemoveNotifyPeerConnectionEstablished(self.h_p2p, nid)
                        elif kind == 'p2p_cls': self.eos.EOS_P2P_RemoveNotifyPeerConnectionClosed(self.h_p2p, nid)
                    except Exception:
                        pass
                self._notif_ids.clear()
                try:
                    self.eos.EOS_Logging_SetCallback(LOG_CB_T(0))
                except Exception:
                    pass
                self.eos.EOS_Platform_Release(self.plat)
                self.plat = None
            if self._eos_inited and self.eos:
                try:
                    self.eos.EOS_Logging_SetCallback(LOG_CB_T(0))
                except Exception:
                    pass
                try:
                    self.eos.EOS_Shutdown()
                except Exception:
                    pass
                self._eos_inited = False
        except Exception:
            pass
        finally:
            self.ready = False
            self.h_conn = None
            self.h_lobby = None
            self.h_p2p = None
            self.local_puid = None
            self.local_puid_str = ''
            self._pending_cbs.clear()
            self._cbs.clear()

    def _start_device_login(self):
        def on_dev(info_ptr):
            if self._stop_evt.is_set():
                return
            rc = info_ptr.contents.ResultCode
            if rc not in (0, 24):  # EOS_Success | EOS_DuplicateNotAllowed
                self.err = 'EOS CreateDeviceId: ' + self._rstr(rc)
                self._ready_evt.set()
                return
            self._do_connect_login()

        cb = self._pin_cb(CREATE_DEV_CB_T, on_dev)
        opt = EOS_Connect_CreateDeviceIdOptions(ApiVersion=1, DeviceModel=b'Windows PC')
        self.eos.EOS_Connect_CreateDeviceId(self.h_conn, byref(opt), None, cb)

    def _do_connect_login(self, is_refresh=False):
        def on_login(info_ptr):
            if self._stop_evt.is_set():
                return
            c = info_ptr.contents
            if c.ResultCode != 0 or not c.LocalUserId:
                if not is_refresh:
                    self.err = 'EOS Login: ' + self._rstr(c.ResultCode)
                    self._ready_evt.set()
                else:
                    self.log('EOS auth refresh failed: ' + self._rstr(c.ResultCode) + ' (retry in 10s)')
                    self._auth_refresh_at = time.monotonic() + 10.0
                return
            self._auth_refresh_at = 0.0
            self.local_puid = c.LocalUserId
            self.local_puid_str = self._puid_str(c.LocalUserId)
            if not is_refresh:
                if self.ready:
                    self._ready_evt.set()
                    return
                self.ready = True
                self.err = ''
                self._register_notifs()
                self._query_nat()
                self._ready_evt.set()

        cb = self._pin_cb(LOGIN_CB_T, on_login)
        creds = EOS_Connect_Credentials(ApiVersion=1, Token=None, Type=10)   # EOS_ECT_DEVICEID_ACCESS_TOKEN
        uinfo = EOS_Connect_UserLoginInfo(ApiVersion=2, DisplayName=b'SpectraLumenZX', NsaIdToken=None)
        lopt = EOS_Connect_LoginOptions(ApiVersion=2, Credentials=pointer(creds), UserLoginInfo=pointer(uinfo))
        self.eos.EOS_Connect_Login(self.h_conn, byref(lopt), None, cb)

    def _register_notifs(self):
        # 1. Продление токена Connect до истечения (для долгих партий > 1 ч)
        @AUTH_EXP_CB_T
        def on_auth_exp(_info):
            if self._stop_evt.is_set():
                return
            self._do_connect_login(is_refresh=True)
        self._cbs.append(on_auth_exp)
        nid = self.eos.EOS_Connect_AddNotifyAuthExpiration(self.h_conn, byref(EOS_Connect_AddNotifyAuthExpirationOptions(ApiVersion=1)), None, on_auth_exp)
        self._notif_ids.append(('auth', nid))

        # 2. Статусы участников лобби (вошёл / вышел / пропал / закрыто)
        @MEMBER_STATUS_CB_T
        def on_member_status(info_ptr):
            if self._stop_evt.is_set() or not info_ptr:
                return
            c = info_ptr.contents
            lid = c.LobbyId.decode('utf-8', 'replace') if c.LobbyId else ''
            tp = self._puid_str(c.TargetUserId)
            st = c.CurrentStatus
            if not tp:
                return
            if lid == HUB_LOBBY_ID:
                self._on_hub_member_status(tp, st)
                return
            if lid != self.lobby_id:
                return
            if tp == self.local_puid_str:
                if st in (1, 2, 3, 5):  # LEFT / DISCONNECTED / KICKED / CLOSED
                    owner_nr = 1
                    self._reset_room_state()
                    self._send_ws({'op': 'al', 'nr': owner_nr, 'n': 1})
                return
            nr = _actor_nr(tp, self.owner_puid_str)
            if st == 0:  # JOINED
                self.peers[tp] = c.TargetUserId
                self._seen_peers[tp] = c.TargetUserId
                self._accept_p2p(c.TargetUserId)
                if tp not in self._announced_peers:
                    self._announced_peers.add(tp)
                    self._send_ws({'op': 'aj', 'nr': nr, 'n': len(self.peers) + 1})
            elif st == 2:  # DISCONNECTED
                self._send_ws({'op': 'as', 'nr': nr})
            elif st in (1, 3, 5):  # LEFT / KICKED / CLOSED
                rp_h = self.peers.pop(tp, None)
                self.peers_conn.pop(tp, None)
                self._announced_peers.discard(tp)
                if rp_h and self.h_p2p and self.local_puid:
                    try:
                        self.eos.EOS_P2P_CloseConnection(self.h_p2p, byref(EOS_P2P_CloseConnectionOptions(ApiVersion=1, LocalUserId=self.local_puid, RemoteUserId=rp_h, SocketId=None)))
                    except Exception:
                        pass
                self._update_conn_type()
                self._send_ws({'op': 'al', 'nr': nr, 'n': len(self.peers) + 1})
        self._cbs.append(on_member_status)
        nid = self.eos.EOS_Lobby_AddNotifyLobbyMemberStatusReceived(self.h_lobby, byref(EOS_Lobby_AddNotifyLobbyMemberStatusReceivedOptions(ApiVersion=1)), None, on_member_status)
        self._notif_ids.append(('member', nid))

        # 2b. Обновления атрибутов участников общего хаба (ники, статусы игр, сообщения чата)
        @MEMBER_UPDATE_CB_T
        def on_member_update(info_ptr):
            if self._stop_evt.is_set() or not info_ptr:
                return
            c = info_ptr.contents
            lid = c.LobbyId.decode('utf-8', 'replace') if c.LobbyId else ''
            if lid == HUB_LOBBY_ID:
                tp = self._puid_str(c.TargetUserId)
                if tp:
                    self._on_hub_member_update(tp, c.TargetUserId)
        self._cbs.append(on_member_update)
        nid = self.eos.EOS_Lobby_AddNotifyLobbyMemberUpdateReceived(self.h_lobby, byref(EOS_Lobby_AddNotifyLobbyMemberUpdateReceivedOptions(ApiVersion=1)), None, on_member_update)
        self._notif_ids.append(('member_upd', nid))

        # 3. Входящие P2P-запросы: принимаем, если совпадает SocketName текущей комнаты
        @P2P_REQ_CB_T
        def on_p2p_req(info_ptr):
            if self._stop_evt.is_set() or not info_ptr:
                return
            c = info_ptr.contents
            sname = c.SocketId.contents.SocketName.decode('ascii', 'ignore') if c.SocketId else ''
            if self.socket_name and sname == self.socket_name:
                rp = self._puid_str(c.RemoteUserId)
                if rp and rp != self.local_puid_str:
                    self.peers[rp] = c.RemoteUserId
                    self._seen_peers[rp] = c.RemoteUserId
                    self._accept_p2p(c.RemoteUserId)
        self._cbs.append(on_p2p_req)
        nid = self.eos.EOS_P2P_AddNotifyPeerConnectionRequest(self.h_p2p, byref(EOS_P2P_AddNotifyPeerConnectionRequestOptions(ApiVersion=1, LocalUserId=self.local_puid, SocketId=None)), None, on_p2p_req)
        self._notif_ids.append(('p2p_req', nid))

        # 4. Установленное P2P-соединение (прямое или через ретранслятор Epic)
        @P2P_EST_CB_T
        def on_p2p_est(info_ptr):
            if self._stop_evt.is_set() or not info_ptr:
                return
            c = info_ptr.contents
            sname = c.SocketId.contents.SocketName.decode('ascii', 'ignore') if c.SocketId else ''
            if not self.socket_name or sname != self.socket_name:
                return
            rp = self._puid_str(c.RemoteUserId)
            if rp:
                self.peers_conn[rp] = 'direct' if c.NetworkType == 1 else 'relay' if c.NetworkType == 2 else ''
                self._update_conn_type()
        self._cbs.append(on_p2p_est)
        nid = self.eos.EOS_P2P_AddNotifyPeerConnectionEstablished(self.h_p2p, byref(EOS_P2P_AddNotifyPeerConnectionEstablishedOptions(ApiVersion=1, LocalUserId=self.local_puid, SocketId=None)), None, on_p2p_est)
        self._notif_ids.append(('p2p_est', nid))

        # 5. Закрытие P2P-соединения (и передача причины сбоя в интерфейс)
        @P2P_CLS_CB_T
        def on_p2p_cls(info_ptr):
            if self._stop_evt.is_set() or not info_ptr:
                return
            c = info_ptr.contents
            sname = c.SocketId.contents.SocketName.decode('ascii', 'ignore') if c.SocketId else ''
            if not self.socket_name or sname != self.socket_name:
                return
            rp = self._puid_str(c.RemoteUserId)
            if rp:
                self.peers_conn.pop(rp, None)
                self._update_conn_type()
            reason = int(c.Reason)
            if self.lobby_id and reason in _P2P_CLOSE_REASONS:
                self.log('EOS P2P closed: reason=%d peer=%s sock=%s' % (reason, rp, sname))
                self._send_ws({'op': 'p2p_err', 'code': reason, 'msg': _P2P_CLOSE_REASONS[reason], 'puid': rp})
        self._cbs.append(on_p2p_cls)
        nid = self.eos.EOS_P2P_AddNotifyPeerConnectionClosed(self.h_p2p, byref(EOS_P2P_AddNotifyPeerConnectionClosedOptions(ApiVersion=1, LocalUserId=self.local_puid, SocketId=None)), None, on_p2p_cls)
        self._notif_ids.append(('p2p_cls', nid))

    def _query_nat(self):
        def on_nat(info_ptr):
            if self._stop_evt.is_set():
                return
            if info_ptr.contents.ResultCode == 0:
                self.nat_type = info_ptr.contents.NATType
                self._push_eos_info()
        cb = self._pin_cb(NAT_CB_T, on_nat)
        self.eos.EOS_P2P_QueryNATType(self.h_p2p, byref(EOS_P2P_QueryNATTypeOptions(ApiVersion=1)), None, cb)

    def _update_conn_type(self):
        vals = [v for v in self.peers_conn.values() if v]
        if not vals:
            ct = ''
        elif all(v == 'direct' for v in vals):
            ct = 'direct'
        else:
            ct = 'relay'
        if ct != self.conn_type:
            self.conn_type = ct
            self._push_eos_info()

    def _push_eos_info(self):
        self._send_ws({
            'op': 'eos',
            'puid': self.local_puid_str,
            'nat': self.nat_type,
            'conn': self.conn_type,
        })

    def _accept_p2p(self, remote_puid):
        if not self.socket_name or not remote_puid:
            return
        sid = _make_socket_id(self.socket_name)
        opt = EOS_P2P_AcceptConnectionOptions(ApiVersion=1, LocalUserId=self.local_puid, RemoteUserId=remote_puid, SocketId=pointer(sid))
        self.eos.EOS_P2P_AcceptConnection(self.h_p2p, byref(opt))

    def _discard_p2p(self):
        if not self.h_p2p or not self.local_puid:
            return
        sz = c_uint32(0)
        sz_opt = EOS_P2P_GetNextReceivedPacketSizeOptions(ApiVersion=2, LocalUserId=self.local_puid, RequestedChannel=None)
        rx_opt = EOS_P2P_ReceivePacketOptions(ApiVersion=2, LocalUserId=self.local_puid, MaxDataSizeBytes=2048, RequestedChannel=None)
        for _ in range(64):
            if self.eos.EOS_P2P_GetNextReceivedPacketSize(self.h_p2p, byref(sz_opt), byref(sz)) != 0 or sz.value == 0:
                break
            peer_id = EOS_ProductUserId()
            sid = EOS_P2P_SocketId(ApiVersion=1)
            ch = c_uint8(0)
            written = c_uint32(0)
            if self.eos.EOS_P2P_ReceivePacket(self.h_p2p, byref(rx_opt), byref(peer_id), byref(sid), byref(ch), ctypes.cast(self._recv_buf, c_void_p), byref(written)) != 0:
                break

    def _reset_room_state(self):
        self._room_seq += 1
        if self.h_p2p and self.local_puid:
            if self.socket_name:
                try:
                    sid = _make_socket_id(self.socket_name)
                    self.eos.EOS_P2P_CloseConnections(self.h_p2p, byref(EOS_P2P_CloseConnectionsOptions(ApiVersion=1, LocalUserId=self.local_puid, SocketId=pointer(sid))))
                except Exception:
                    pass
            # Закрываем все старые P2P-связи с прошлыми игроками (с SocketId=None), чтобы при переключении режима не оставалось «хвостов»
            all_peers = dict(self._seen_peers)
            all_peers.update(self.peers)
            for rp_h in all_peers.values():
                try:
                    self.eos.EOS_P2P_CloseConnection(self.h_p2p, byref(EOS_P2P_CloseConnectionOptions(ApiVersion=1, LocalUserId=self.local_puid, RemoteUserId=rp_h, SocketId=None)))
                except Exception:
                    pass
            self._seen_peers.clear()
            self._discard_p2p()
        self.lobby_id = ''
        self.lobby_code = ''
        self.lobby_props = {}
        self.lobby_host = False
        self.owner_puid_str = ''
        self.socket_name = ''
        self.peers.clear()
        self.peers_conn.clear()
        self._announced_peers.clear()
        self._reasm.clear()
        self.conn_type = ''
        self._push_eos_info()

    def _drain_cmds(self):
        if not self.ready:
            while True:
                try:
                    op, m = self._cmd_q.get_nowait()
                except queue.Empty:
                    break
                if op == 'retry_login':
                    if self.h_conn:
                        self._start_device_login()
                else:
                    self._deferred_cmds.append((op, m))
            return
        pending = []
        if self._deferred_cmds:
            pending.extend(self._deferred_cmds)
            self._deferred_cmds.clear()
        while True:
            try:
                pending.append(self._cmd_q.get_nowait())
            except queue.Empty:
                break
        for op, m in pending:
            if op == 'retry_login':
                self._ready_evt.set()
                continue
            ws_id = m.get('_ws_id') if isinstance(m, dict) else None
            if op == 'hello':
                cur_c = self._ws_conn
                if ws_id is not None and (not cur_c or cur_c.ws_id != ws_id):
                    continue
                self._active_ws_id = ws_id or 0
                if self.lobby_id:
                    self._leave_or_destroy_lobby(quiet=True)
                else:
                    self._discard_p2p()
                self._send_ws({'op': 'hello', 'rooms': self._public_rooms(), 'v': 1})
                self._push_eos_info()
                self._last_search = 0.0
                self._start_search()
            elif op == 'stop_room':
                # Не трогаем комнату, если после вызова stop_room уже успел открыться новый WebSocket
                if m.get('_ws_seq', 0) != self._ws_seq:
                    continue
                if self.lobby_id or self._seen_peers:
                    self._leave_or_destroy_lobby(quiet=True)
                self.rooms_cache = []
                self.code_to_lobby = {}
                self._last_search = 0.0
                self._query_nat()
            elif op in ('create', 'join', 'leave', 'ev', 'reset', 'ws_closed'):
                if ws_id is not None and self._active_ws_id and ws_id != self._active_ws_id:
                    continue
                if op == 'create':
                    self._cmd_create(m)
                elif op == 'join':
                    self._cmd_join(m)
                elif op in ('leave', 'reset'):
                    self._leave_or_destroy_lobby(quiet=(op == 'reset'))
                    self.rooms_cache = []
                    self.code_to_lobby = {}
                    self._last_search = 0.0
                    self._query_nat()
                    self._start_search()
                elif op == 'ws_closed':
                    if self.lobby_id or self._seen_peers:
                        self._leave_or_destroy_lobby(quiet=True)
                elif op == 'ev':
                    self._cmd_send_ev(m)
            elif op == 'hub_join':
                self.hub_nick = str(m.get('nick') or 'Игрок')[:24]
                if isinstance(m.get('st'), dict):
                    self.hub_st = m['st']
                self.hub_want = True
                self.hub_attr_dirty = True
                if self.hub_joined:
                    self._hub_sync_members(emit_msgs=False)
                    self._send_hub_ws({'op': 'hub_state', 'joined': True, 'puid': self.local_puid_str, 'members': self._hub_roster_list()})
                elif not self.hub_joining:
                    self._hub_enter()
            elif op == 'hub_leave':
                self.hub_want = False
                self._hub_leave_eos()
                self._send_hub_ws({'op': 'hub_state', 'joined': False, 'puid': self.local_puid_str, 'members': []})
            elif op == 'hub_status':
                nn = str(m.get('nick') or self.hub_nick or 'Игрок')[:24]
                ns = m.get('st') if isinstance(m.get('st'), dict) else self.hub_st
                if nn != self.hub_nick or ns != self.hub_st:
                    self.hub_nick = nn
                    self.hub_st = ns
                    self.hub_attr_dirty = True
                    if self.local_puid_str and self.hub_joined:
                        self.hub_members[self.local_puid_str] = {'puid': self.local_puid_str, 'nick': nn, 'st': ns}
                        self._send_hub_ws({'op': 'hub_roster', 'members': self._hub_roster_list()})
            elif op == 'hub_msg':
                txt = str(m.get('t') or '').strip()[:200]
                nn = str(m.get('nick') or self.hub_nick or 'Игрок')[:24]
                if nn != self.hub_nick:
                    self.hub_nick = nn
                    self.hub_attr_dirty = True
                if txt and self.hub_want:
                    self.hub_msg_queue.append(txt)
                    if len(self.hub_msg_queue) > 20:
                        self.hub_msg_queue.pop(0)

    # ---------- Поиск и чтение лобби ----------
    def _public_rooms(self):
        return [{'name': r['name'], 'n': r['n'], 'props': r['props']} for r in self.rooms_cache]

    def _read_lobby_details(self, det):
        inf = POINTER(EOS_LobbyDetails_Info)()
        if self.eos.EOS_LobbyDetails_CopyInfo(det, byref(EOS_LobbyDetails_CopyInfoOptions(ApiVersion=1)), byref(inf)) != 0 or not inf:
            return None
        try:
            lid = inf.contents.LobbyId.decode('utf-8', 'replace') if inf.contents.LobbyId else ''
            owner_puid = self._puid_str(inf.contents.LobbyOwnerUserId)
            max_m = inf.contents.MaxMembers
        finally:
            self.eos.EOS_LobbyDetails_Info_Release(inf)

        mc = self.eos.EOS_LobbyDetails_GetMemberCount(det, byref(EOS_LobbyDetails_GetMemberCountOptions(ApiVersion=1)))
        ac = self.eos.EOS_LobbyDetails_GetAttributeCount(det, byref(EOS_LobbyDetails_GetAttributeCountOptions(ApiVersion=1)))
        attrs = {}
        for ai in range(ac):
            ap = POINTER(EOS_Lobby_Attribute)()
            if self.eos.EOS_LobbyDetails_CopyAttributeByIndex(det, byref(EOS_LobbyDetails_CopyAttributeByIndexOptions(ApiVersion=1, AttrIndex=ai)), byref(ap)) == 0 and ap:
                try:
                    if not ap.contents.Data:
                        continue
                    d = ap.contents.Data.contents
                    k = d.Key.decode('utf-8', 'replace').lower() if d.Key else ''
                    if d.ValueType == 3:
                        val = d.Value.AsUtf8.decode('utf-8', 'replace') if d.Value.AsUtf8 else ''
                    elif d.ValueType == 1:
                        val = int(d.Value.AsInt64)
                    elif d.ValueType == 0:
                        val = bool(d.Value.AsBool)
                    else:
                        val = d.Value.AsDouble
                    if k:
                        attrs[k] = val
                finally:
                    self.eos.EOS_Lobby_Attribute_Release(ap)

        code = str(attrs.get('code') or lid[:8])
        v_raw = attrs.get('v', 0)
        try:
            v_int = int(v_raw)
        except Exception:
            v_int = 0
        props = {
            'g': str(attrs.get('g') or ''),
            'n': str(attrs.get('n') or ''),
            'p': str(attrs.get('p') or ''),
            'v': v_int,
            'm': str(attrs.get('m') or ''),
        }
        members = []
        for mi in range(mc):
            mp = self.eos.EOS_LobbyDetails_GetMemberByIndex(det, byref(EOS_LobbyDetails_GetMemberByIndexOptions(ApiVersion=1, MemberIndex=mi)))
            if mp:
                members.append((self._puid_str(mp), mp))
        return {
            'name': code,
            'n': mc,
            'max': max_m,
            'props': props,
            'lobby_id': lid,
            'owner_puid': owner_puid,
            'members': members,
        }

    def _start_search(self, on_done=None):
        if self._search_busy and not on_done:
            return
        self._search_busy = True
        self._last_search = time.monotonic()
        search = EOS_HLobbySearch()
        if self.eos.EOS_Lobby_CreateLobbySearch(self.h_lobby, byref(EOS_Lobby_CreateLobbySearchOptions(ApiVersion=1, MaxResults=50)), byref(search)) != 0:
            self._search_busy = False
            if on_done:
                on_done()
            return
        ad = EOS_Lobby_AttributeData(ApiVersion=1, Key=b'bucket', ValueType=3)
        ad.Value.AsUtf8 = BUCKET_ID.encode('ascii')
        self.eos.EOS_LobbySearch_SetParameter(search, byref(EOS_LobbySearch_SetParameterOptions(ApiVersion=1, Parameter=pointer(ad), ComparisonOp=0)))

        def on_find(info_ptr):
            if info_ptr and self.eos and self.eos.EOS_EResult_IsOperationComplete(info_ptr.contents.ResultCode) == 0:
                return
            if self._stop_evt.is_set():
                self._search_busy = False
                return
            try:
                if info_ptr.contents.ResultCode == 0:
                    cnt = self.eos.EOS_LobbySearch_GetSearchResultCount(search, byref(EOS_LobbySearch_GetSearchResultCountOptions(ApiVersion=1)))
                    found = []
                    cmap = {}
                    for idx in range(cnt):
                        det = EOS_HLobbyDetails()
                        if self.eos.EOS_LobbySearch_CopySearchResultByIndex(search, byref(EOS_LobbySearch_CopySearchResultByIndexOptions(ApiVersion=1, LobbyIndex=idx)), byref(det)) == 0 and det:
                            try:
                                item = self._read_lobby_details(det)
                                if item and item['props']['g']:
                                    found.append(item)
                                    cmap[item['name']] = item
                            finally:
                                self.eos.EOS_LobbyDetails_Release(det)
                    self.rooms_cache = found
                    self.code_to_lobby = cmap
                    if not self.lobby_id:
                        self._send_ws({'op': 'rooms', 'list': self._public_rooms()})
            finally:
                self.eos.EOS_LobbySearch_Release(search)
                self._search_busy = False
                if on_done and not self._stop_evt.is_set():
                    on_done()

        cb = self._pin_cb(FIND_LOBBY_CB_T, on_find)
        self.eos.EOS_LobbySearch_Find(search, byref(EOS_LobbySearch_FindOptions(ApiVersion=1, LocalUserId=self.local_puid)), None, cb)

    # ---------- Создание / вход / выход из лобби ----------
    def _destroy_or_leave_id(self, lid, is_host):
        if not lid or not self.local_puid or not self.h_lobby:
            return
        if is_host:
            cb = self._pin_cb(DESTROY_LOBBY_CB_T, lambda _i: None)
            self.eos.EOS_Lobby_DestroyLobby(self.h_lobby, byref(EOS_Lobby_DestroyLobbyOptions(ApiVersion=1, LocalUserId=self.local_puid, LobbyId=lid.encode('utf-8'))), None, cb)
        else:
            cb = self._pin_cb(LEAVE_LOBBY_CB_T, lambda _i: None)
            self.eos.EOS_Lobby_LeaveLobby(self.h_lobby, byref(EOS_Lobby_LeaveLobbyOptions(ApiVersion=1, LocalUserId=self.local_puid, LobbyId=lid.encode('utf-8'))), None, cb)

    def _cmd_create(self, m):
        if self.lobby_id:
            self._leave_or_destroy_lobby(quiet=True)
        else:
            self._reset_room_state()
        seq = self._room_seq
        code = str(m.get('code') or '')[:16]
        props = dict(m.get('props') or {})
        max_m = max(2, min(8, int(m.get('max') or 2)))

        def on_created(info_ptr):
            if self._stop_evt.is_set():
                return
            c = info_ptr.contents
            if c.ResultCode != 0 or not c.LobbyId:
                if seq == self._room_seq:
                    self._send_ws({'op': 'err', 'err': 32766, 'msg': _lobby_err_ru(self._rstr(c.ResultCode)), 'req': 'create'})
                return
            lid = c.LobbyId.decode('utf-8', 'replace')
            if seq != self._room_seq:
                self._destroy_or_leave_id(lid, True)
                return
            mod = EOS_HLobbyModification()
            if self.eos.EOS_Lobby_UpdateLobbyModification(self.h_lobby, byref(EOS_Lobby_UpdateLobbyModificationOptions(ApiVersion=1, LocalUserId=self.local_puid, LobbyId=lid.encode('utf-8'))), byref(mod)) != 0:
                self._destroy_or_leave_id(lid, True)
                self._send_ws({'op': 'err', 'err': 32766, 'msg': 'EOS: не удалось задать атрибуты комнаты', 'req': 'create'})
                return
            attrs = [
                ('code', code),
                ('g', str(props.get('g') or '')),
                ('n', str(props.get('n') or '')),
                ('v', str(props.get('v') or 0)),
                ('m', str(props.get('m') or 'epic')),
            ]
            if props.get('p'):
                attrs.append(('p', str(props['p'])))
            for k, v in attrs:
                if not v:
                    continue
                ad = EOS_Lobby_AttributeData(ApiVersion=1, Key=k.encode('utf-8'), ValueType=3)
                ad.Value.AsUtf8 = v.encode('utf-8')
                self.eos.EOS_LobbyModification_AddAttribute(mod, byref(EOS_LobbyModification_AddAttributeOptions(ApiVersion=2, Attribute=pointer(ad), Visibility=0)))

            def on_updated(u_ptr):
                if self._stop_evt.is_set():
                    return
                if seq != self._room_seq:
                    self._destroy_or_leave_id(lid, True)
                    return
                if u_ptr.contents.ResultCode != 0:
                    self._destroy_or_leave_id(lid, True)
                    self._send_ws({'op': 'err', 'err': 32766, 'msg': _lobby_err_ru(self._rstr(u_ptr.contents.ResultCode)), 'req': 'create'})
                    return
                self.lobby_id = lid
                self.lobby_code = code
                self.lobby_props = props
                self.lobby_host = True
                self.owner_puid_str = self.local_puid_str
                self.socket_name = 'SLZX_' + lid[:16]
                self.peers.clear()
                self.peers_conn.clear()
                self._announced_peers.clear()
                self._send_ws({'op': 'joined', 'code': code, 'props': props, 'nr': 1, 'n': 1, 'created': True})
                self._push_eos_info()

            ucb = self._pin_cb(UPDATE_LOBBY_CB_T, on_updated)
            self.eos.EOS_Lobby_UpdateLobby(self.h_lobby, byref(EOS_Lobby_UpdateLobbyOptions(ApiVersion=1, LobbyModificationHandle=mod)), None, ucb)
            self.eos.EOS_LobbyModification_Release(mod)

        cb = self._pin_cb(CREATE_LOBBY_CB_T, on_created)
        clopt = EOS_Lobby_CreateLobbyOptions(
            ApiVersion=10,
            LocalUserId=self.local_puid,
            MaxLobbyMembers=max_m,
            PermissionLevel=0,              # EOS_LPL_PUBLICADVERTISED
            bPresenceEnabled=0,
            bAllowInvites=0,
            BucketId=BUCKET_ID.encode('ascii'),
            bDisableHostMigration=1,
            bEnableRTCRoom=0,
            LobbyId=None,
            bEnableJoinById=1,
        )
        self.eos.EOS_Lobby_CreateLobby(self.h_lobby, byref(clopt), None, cb)

    def _cmd_join(self, m, tried_search=False, seq=None):
        if seq is None:
            if self.lobby_id:
                self._leave_or_destroy_lobby(quiet=True)
            else:
                self._reset_room_state()
            seq = self._room_seq
        elif seq != self._room_seq:
            return
        code = str(m.get('code') or '')[:16]
        entry = self.code_to_lobby.get(code)
        if not entry:
            if not tried_search:
                self._start_search(on_done=lambda: self._cmd_join(m, tried_search=True, seq=seq))
                return
            self._send_ws({'op': 'err', 'err': 32758, 'msg': 'комната уже закрыта или не найдена', 'req': 'join'})
            return
        if entry.get('owner_puid') == self.local_puid_str:
            self._send_ws({'op': 'err', 'err': 32746, 'msg': 'Нельзя войти в свою комнату Epic с того же ПК', 'req': 'join'})
            return
        lid = entry['lobby_id']

        def on_joined(info_ptr):
            if self._stop_evt.is_set():
                return
            c = info_ptr.contents
            if seq != self._room_seq:
                if c.ResultCode == 0:
                    self._destroy_or_leave_id(lid, False)
                return
            if c.ResultCode != 0:
                if not tried_search:
                    # Кэш комнат мог содержать старый lobby_id после переключения режима — обновляем поиск и пробуем ещё раз
                    self._start_search(on_done=lambda: self._cmd_join(m, tried_search=True, seq=seq))
                    return
                code_err = 32765 if c.ResultCode == 9004 else 32758
                self._send_ws({'op': 'err', 'err': code_err, 'msg': _lobby_err_ru(self._rstr(c.ResultCode)), 'req': 'join'})
                return
            det = EOS_HLobbyDetails()
            props = dict(entry['props'])
            owner_s = entry.get('owner_puid') or ''
            members = []
            if self.eos.EOS_Lobby_CopyLobbyDetailsHandle(self.h_lobby, byref(EOS_Lobby_CopyLobbyDetailsHandleOptions(ApiVersion=1, LobbyId=lid.encode('utf-8'), LocalUserId=self.local_puid)), byref(det)) == 0 and det:
                try:
                    item = self._read_lobby_details(det)
                    if item:
                        props = item['props']
                        owner_s = item['owner_puid'] or owner_s
                        members = item['members']
                finally:
                    self.eos.EOS_LobbyDetails_Release(det)

            self.lobby_id = lid
            self.lobby_code = code
            self.lobby_props = props
            self.lobby_host = False
            self.owner_puid_str = owner_s
            self.socket_name = 'SLZX_' + lid[:16]
            self.peers.clear()
            self.peers_conn.clear()
            self._announced_peers.clear()
            for ps, ph in members:
                if ps and ps != self.local_puid_str:
                    self.peers[ps] = ph
                    self._seen_peers[ps] = ph
                    self._announced_peers.add(ps)
                    self._accept_p2p(ph)
            if owner_s and owner_s not in self.peers and owner_s != self.local_puid_str:
                oh = self.eos.EOS_ProductUserId_FromString(owner_s.encode('utf-8'))
                if oh:
                    self.peers[owner_s] = oh
                    self._seen_peers[owner_s] = oh
                    self._announced_peers.add(owner_s)
                    self._accept_p2p(oh)
            my_nr = _actor_nr(self.local_puid_str, self.owner_puid_str)
            self._send_ws({'op': 'joined', 'code': code, 'props': props, 'nr': my_nr, 'n': len(self.peers) + 1, 'created': False})
            self._push_eos_info()

        cb = self._pin_cb(JOIN_LOBBY_CB_T, on_joined)
        jopt = EOS_Lobby_JoinLobbyByIdOptions(
            ApiVersion=3,
            LobbyId=lid.encode('utf-8'),
            LocalUserId=self.local_puid,
            bPresenceEnabled=0,
            LocalRTCOptions=None,
            bCrossplayOptOut=0,
            RTCRoomJoinActionType=0,
        )
        self.eos.EOS_Lobby_JoinLobbyById(self.h_lobby, byref(jopt), None, cb)

    def _leave_or_destroy_lobby(self, quiet=False):
        lid = self.lobby_id
        was_host = self.lobby_host
        self._reset_room_state()
        if not lid or not self.local_puid:
            return
        if was_host:
            cb = self._pin_cb(DESTROY_LOBBY_CB_T, lambda _i: None)
            self.eos.EOS_Lobby_DestroyLobby(self.h_lobby, byref(EOS_Lobby_DestroyLobbyOptions(ApiVersion=1, LocalUserId=self.local_puid, LobbyId=lid.encode('utf-8'))), None, cb)
        else:
            cb = self._pin_cb(LEAVE_LOBBY_CB_T, lambda _i: None)
            self.eos.EOS_Lobby_LeaveLobby(self.h_lobby, byref(EOS_Lobby_LeaveLobbyOptions(ApiVersion=1, LocalUserId=self.local_puid, LobbyId=lid.encode('utf-8'))), None, cb)

    # ---------- EOS P2P отправка и приём с фрагментацией ----------
    def _send_p2p_raw(self, remote_puid, payload, channel, reliability):
        sid = _make_socket_id(self.socket_name)
        buf = (c_uint8 * len(payload)).from_buffer_copy(payload)
        opt = EOS_P2P_SendPacketOptions(
            ApiVersion=3,
            LocalUserId=self.local_puid,
            RemoteUserId=remote_puid,
            SocketId=pointer(sid),
            Channel=channel,
            DataLengthBytes=len(payload),
            Data=ctypes.cast(buf, c_void_p),
            bAllowDelayedDelivery=1,
            Reliability=reliability,
            bDisableAutoAcceptConnection=0,
        )
        r = self.eos.EOS_P2P_SendPacket(self.h_p2p, byref(opt))
        if r != 0:
            self.log('EOS_P2P_SendPacket failed: ' + self._rstr(r))

    def _cmd_send_ev(self, m):
        if not self.lobby_id or not self.socket_name or not self.peers:
            return
        raw = json.dumps([m.get('ev'), m.get('d')], ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        fast = bool(m.get('f'))
        if len(raw) <= MAX_P2P_CHUNK:
            pkt = b'\x00' + raw
            ch = 1 if fast else 0
            rel = 0 if fast else 2      # UnreliableUnordered | ReliableOrdered
            for rp in list(self.peers.values()):
                self._send_p2p_raw(rp, pkt, ch, rel)
        else:
            self._msg_seq = (self._msg_seq + 1) & 0xFFFF
            mid = self._msg_seq
            parts = [raw[i:i + MAX_P2P_CHUNK] for i in range(0, len(raw), MAX_P2P_CHUNK)]
            total = len(parts)
            if total > 255:
                self.log('EOS P2P: message too large (%d bytes, %d parts > 255), dropped' % (len(raw), total))
                return
            for idx, part in enumerate(parts):
                pkt = struct.pack('>BHBB', 1, mid, idx, total) + part
                for rp in list(self.peers.values()):
                    self._send_p2p_raw(rp, pkt, 0, 2)

    def _drain_p2p(self):
        sz = c_uint32(0)
        sz_opt = EOS_P2P_GetNextReceivedPacketSizeOptions(ApiVersion=2, LocalUserId=self.local_puid, RequestedChannel=None)
        rx_opt = EOS_P2P_ReceivePacketOptions(ApiVersion=2, LocalUserId=self.local_puid, MaxDataSizeBytes=2048, RequestedChannel=None)
        for _ in range(128):
            if self.eos.EOS_P2P_GetNextReceivedPacketSize(self.h_p2p, byref(sz_opt), byref(sz)) != 0 or sz.value == 0:
                break
            peer_id = EOS_ProductUserId()
            sid = EOS_P2P_SocketId(ApiVersion=1)
            ch = c_uint8(0)
            written = c_uint32(0)
            r = self.eos.EOS_P2P_ReceivePacket(self.h_p2p, byref(rx_opt), byref(peer_id), byref(sid), byref(ch), ctypes.cast(self._recv_buf, c_void_p), byref(written))
            if r != 0 or written.value < 2:
                break
            sname = sid.SocketName.decode('ascii', 'ignore')
            if not self.socket_name or sname != self.socket_name:
                continue
            data = bytes(self._recv_buf[:written.value])
            ps = self._puid_str(peer_id)
            if ps and ps != self.local_puid_str:
                if ps not in self.peers:
                    self.peers[ps] = peer_id
                    self._seen_peers[ps] = peer_id
                    self._accept_p2p(peer_id)
                if ps not in self._announced_peers:
                    self._announced_peers.add(ps)
                    self._send_ws({'op': 'aj', 'nr': _actor_nr(ps, self.owner_puid_str), 'n': len(self.peers) + 1})
            self._on_p2p_packet(ps, data)

        # Очищаем зависшие неполные фрагменты старше 15 с
        if self._reasm:
            now = time.monotonic()
            for k in [k for k, v in self._reasm.items() if now - v['ts'] > 15.0]:
                self._reasm.pop(k, None)

    def _on_p2p_packet(self, puid_str, data):
        tag = data[0]
        raw = None
        if tag == 0:
            raw = data[1:]
        elif tag == 1 and len(data) >= 5:
            _, mid, idx, total = struct.unpack('>BHBB', data[:5])
            if total == 0 or not (0 <= idx < total):
                return
            key = (puid_str, mid)
            slot = self._reasm.get(key)
            if not slot or slot['total'] != total:
                slot = {'parts': {}, 'total': total, 'ts': time.monotonic()}
                self._reasm[key] = slot
            slot['parts'][idx] = data[5:]
            slot['ts'] = time.monotonic()
            if len(slot['parts']) >= slot['total']:
                raw = b''.join(slot['parts'].get(i, b'') for i in range(slot['total']))
                self._reasm.pop(key, None)
        if not raw:
            return
        try:
            arr = json.loads(raw.decode('utf-8'))
            if isinstance(arr, list) and len(arr) >= 2:
                nr = _actor_nr(puid_str, self.owner_puid_str)
                self._send_ws({'op': 'ev', 'ev': arr[0], 'd': arr[1], 'from': nr})
        except Exception:
            pass

    # ---------- Общий хаб (EOS Lobby на 64 игрока: чат + онлайн-статусы) ----------
    def _hub_roster_list(self):
        out = []
        for puid, info in self.hub_members.items():
            out.append({'puid': puid, 'nick': info.get('nick') or 'Игрок', 'st': info.get('st') or {'s': 'idle'}, 'me': puid == self.local_puid_str})
        out.sort(key=lambda x: (0 if x['me'] else 1, x['nick'].lower()))
        return out

    def _hub_read_member_attrs(self, det, target_puid):
        cnt = self.eos.EOS_LobbyDetails_GetMemberAttributeCount(det, byref(EOS_LobbyDetails_GetMemberAttributeCountOptions(ApiVersion=1, TargetUserId=target_puid)))
        attrs = {}
        for ai in range(cnt):
            ap = POINTER(EOS_Lobby_Attribute)()
            if self.eos.EOS_LobbyDetails_CopyMemberAttributeByIndex(det, byref(EOS_LobbyDetails_CopyMemberAttributeByIndexOptions(ApiVersion=1, TargetUserId=target_puid, AttrIndex=ai)), byref(ap)) == 0 and ap:
                try:
                    if not ap.contents.Data:
                        continue
                    d = ap.contents.Data.contents
                    k = d.Key.decode('utf-8', 'replace').lower() if d.Key else ''
                    if d.ValueType == 3:
                        val = d.Value.AsUtf8.decode('utf-8', 'replace') if d.Value.AsUtf8 else ''
                    elif d.ValueType == 1:
                        val = str(int(d.Value.AsInt64))
                    else:
                        val = ''
                    if k:
                        attrs[k] = val
                finally:
                    self.eos.EOS_Lobby_Attribute_Release(ap)
        return attrs

    def _hub_apply_member(self, puid_s, attrs, emit_msgs=True):
        nick = (attrs.get('nick') or '').strip()[:24]
        if not nick:
            prev = self.hub_members.get(puid_s)
            nick = (prev.get('nick') if prev else '') or ('Игрок#' + puid_s[-4:])
        st = {'s': 'idle'}
        if attrs.get('st'):
            try:
                parsed = json.loads(attrs['st'])
                if isinstance(parsed, dict):
                    st = parsed
            except Exception:
                pass
        prev = self.hub_members.get(puid_s)
        changed = not prev or prev.get('nick') != nick or prev.get('st') != st
        self.hub_members[puid_s] = {'puid': puid_s, 'nick': nick, 'st': st}

        if attrs.get('msg'):
            try:
                mo = json.loads(attrs['msg'])
                mid = int(mo.get('id') or 0)
                txt = str(mo.get('t') or '').strip()[:200]
                prev_id = self.hub_seen_msg.get(puid_s, -1)
                if not emit_msgs:
                    self.hub_seen_msg[puid_s] = max(prev_id, mid)
                elif mid > prev_id and txt:
                    self.hub_seen_msg[puid_s] = mid
                    if puid_s != self.local_puid_str:
                        self._send_hub_ws({'op': 'hub_msg', 'puid': puid_s, 'nick': nick, 't': txt, 'ts': int(mo.get('ts') or time.time())})
            except Exception:
                pass
        return changed

    def _hub_sync_members(self, emit_msgs=True):
        self.hub_last_sync = time.monotonic()
        if not self.hub_joined or not self.local_puid:
            return
        det = EOS_HLobbyDetails()
        if self.eos.EOS_Lobby_CopyLobbyDetailsHandle(self.h_lobby, byref(EOS_Lobby_CopyLobbyDetailsHandleOptions(ApiVersion=1, LobbyId=HUB_LOBBY_ID.encode('ascii'), LocalUserId=self.local_puid)), byref(det)) != 0 or not det:
            return
        try:
            mc = self.eos.EOS_LobbyDetails_GetMemberCount(det, byref(EOS_LobbyDetails_GetMemberCountOptions(ApiVersion=1)))
            alive = set()
            changed = False
            for mi in range(mc):
                mp = self.eos.EOS_LobbyDetails_GetMemberByIndex(det, byref(EOS_LobbyDetails_GetMemberByIndexOptions(ApiVersion=1, MemberIndex=mi)))
                if not mp:
                    continue
                ps = self._puid_str(mp)
                if not ps:
                    continue
                alive.add(ps)
                attrs = self._hub_read_member_attrs(det, mp)
                if ps == self.local_puid_str and self.hub_nick:
                    attrs.setdefault('nick', self.hub_nick)
                if self._hub_apply_member(ps, attrs, emit_msgs=emit_msgs):
                    changed = True
            for stale in [k for k in list(self.hub_members.keys()) if k not in alive]:
                self.hub_members.pop(stale, None)
                self.hub_seen_msg.pop(stale, None)
                changed = True
            if changed:
                self._send_hub_ws({'op': 'hub_roster', 'members': self._hub_roster_list()})
        finally:
            self.eos.EOS_LobbyDetails_Release(det)

    def _hub_leave_lobby_raw(self):
        if self.local_puid and self.h_lobby and self.eos:
            cb = self._pin_cb(LEAVE_LOBBY_CB_T, lambda _i: None)
            self.eos.EOS_Lobby_LeaveLobby(self.h_lobby, byref(EOS_Lobby_LeaveLobbyOptions(ApiVersion=1, LocalUserId=self.local_puid, LobbyId=HUB_LOBBY_ID.encode('ascii'))), None, cb)

    def _hub_enter(self, retry_after_create=False):
        if self.hub_joining or self.hub_joined or not self.local_puid:
            return
        self.hub_joining = True
        hseq = self._hub_seq

        def on_joined(info_ptr):
            if self._stop_evt.is_set():
                return
            rc = info_ptr.contents.ResultCode
            if hseq != self._hub_seq:
                if rc == 0:
                    self._hub_leave_lobby_raw()
                return
            if rc == 0:
                self.hub_joining = False
                self._hub_on_entered()
                return
            if retry_after_create:
                self.hub_joining = False
                self.hub_rejoin_at = time.monotonic() + 3.0
                return
            # Хаб ещё не создан — создаём общий хаб с авто-миграцией хоста (bDisableHostMigration=0)
            def on_created(c_ptr):
                if self._stop_evt.is_set():
                    return
                crc = c_ptr.contents.ResultCode
                if hseq != self._hub_seq:
                    if crc == 0:
                        self._hub_leave_lobby_raw()
                    return
                self.hub_joining = False
                if crc == 0:
                    self._hub_on_entered()
                elif crc == 9002:  # EOS_Lobby_LobbyAlreadyExists (кто-то создал на миллисекунду раньше)
                    self._hub_enter(retry_after_create=True)
                else:
                    self.hub_rejoin_at = time.monotonic() + 3.0

            ccb = self._pin_cb(CREATE_LOBBY_CB_T, on_created)
            clopt = EOS_Lobby_CreateLobbyOptions(
                ApiVersion=10,
                LocalUserId=self.local_puid,
                MaxLobbyMembers=64,
                PermissionLevel=0,
                bPresenceEnabled=0,
                bAllowInvites=0,
                BucketId=HUB_BUCKET_ID.encode('ascii'),
                bDisableHostMigration=0,
                bEnableRTCRoom=0,
                LobbyId=HUB_LOBBY_ID.encode('ascii'),
                bEnableJoinById=1,
            )
            self.eos.EOS_Lobby_CreateLobby(self.h_lobby, byref(clopt), None, ccb)

        jcb = self._pin_cb(JOIN_LOBBY_CB_T, on_joined)
        jopt = EOS_Lobby_JoinLobbyByIdOptions(
            ApiVersion=3,
            LobbyId=HUB_LOBBY_ID.encode('ascii'),
            LocalUserId=self.local_puid,
            bPresenceEnabled=0,
            LocalRTCOptions=None,
            bCrossplayOptOut=0,
            RTCRoomJoinActionType=0,
        )
        self.eos.EOS_Lobby_JoinLobbyById(self.h_lobby, byref(jopt), None, jcb)

    def _hub_on_entered(self):
        if not self.hub_want:
            self._hub_leave_eos()
            return
        self.hub_joined = True
        self.hub_members.clear()
        self.hub_seen_msg.clear()
        self._hub_sync_members(emit_msgs=False)
        if self.local_puid_str:
            self.hub_members[self.local_puid_str] = {'puid': self.local_puid_str, 'nick': self.hub_nick or 'Игрок', 'st': self.hub_st}
        self.hub_attr_dirty = True
        self._send_hub_ws({'op': 'hub_state', 'joined': True, 'puid': self.local_puid_str, 'members': self._hub_roster_list()})
        self._hub_flush_attrs()

    def _hub_leave_eos(self):
        self._hub_seq += 1
        was = self.hub_joined
        self.hub_joined = False
        self.hub_joining = False
        self.hub_updating = False
        self.hub_attr_dirty = False
        self.hub_msg_queue.clear()
        self.hub_members.clear()
        self.hub_seen_msg.clear()
        if was and self.local_puid and self.h_lobby:
            self._hub_leave_lobby_raw()

    def _hub_flush_attrs(self):
        if not self.hub_joined or self.hub_updating or not self.local_puid:
            return
        mod = EOS_HLobbyModification()
        if self.eos.EOS_Lobby_UpdateLobbyModification(self.h_lobby, byref(EOS_Lobby_UpdateLobbyModificationOptions(ApiVersion=1, LocalUserId=self.local_puid, LobbyId=HUB_LOBBY_ID.encode('ascii'))), byref(mod)) != 0:
            self.hub_last_push = time.monotonic()
            return
        attrs = [
            ('nick', self.hub_nick or 'Игрок'),
            ('st', json.dumps(self.hub_st or {'s': 'idle'}, ensure_ascii=False, separators=(',', ':'))),
        ]
        if self.hub_msg_queue:
            txt = self.hub_msg_queue.pop(0)
            self.hub_msg_seq += 1
            attrs.append(('msg', json.dumps({'id': self.hub_msg_seq, 'ts': int(time.time()), 't': txt}, ensure_ascii=False, separators=(',', ':'))))
        for k, v in attrs:
            ad = EOS_Lobby_AttributeData(ApiVersion=1, Key=k.encode('ascii'), ValueType=3)
            ad.Value.AsUtf8 = v.encode('utf-8')
            self.eos.EOS_LobbyModification_AddMemberAttribute(mod, byref(EOS_LobbyModification_AddAttributeOptions(ApiVersion=2, Attribute=pointer(ad), Visibility=0)))

        self.hub_updating = True
        self.hub_attr_dirty = False
        self.hub_last_push = time.monotonic()
        hseq = self._hub_seq

        def on_upd(_u_ptr):
            if self._stop_evt.is_set():
                return
            if hseq == self._hub_seq:
                self.hub_updating = False

        ucb = self._pin_cb(UPDATE_LOBBY_CB_T, on_upd)
        self.eos.EOS_Lobby_UpdateLobby(self.h_lobby, byref(EOS_Lobby_UpdateLobbyOptions(ApiVersion=1, LobbyModificationHandle=mod)), None, ucb)
        self.eos.EOS_LobbyModification_Release(mod)

    def _on_hub_member_status(self, tp, st):
        if tp == self.local_puid_str:
            if st in (1, 2, 3, 5):
                self.hub_joined = False
                self.hub_members.clear()
                self._send_hub_ws({'op': 'hub_state', 'joined': False, 'puid': self.local_puid_str, 'members': []})
                if self.hub_want:
                    self.hub_rejoin_at = time.monotonic() + 2.0
            return
        if st == 0:  # JOINED
            self._hub_sync_members(emit_msgs=True)
        elif st in (1, 2, 3, 5):
            if tp in self.hub_members:
                self.hub_members.pop(tp, None)
                self.hub_seen_msg.pop(tp, None)
                self._send_hub_ws({'op': 'hub_roster', 'members': self._hub_roster_list()})

    def _on_hub_member_update(self, tp, target_handle):
        if not self.hub_joined:
            return
        det = EOS_HLobbyDetails()
        if self.eos.EOS_Lobby_CopyLobbyDetailsHandle(self.h_lobby, byref(EOS_Lobby_CopyLobbyDetailsHandleOptions(ApiVersion=1, LobbyId=HUB_LOBBY_ID.encode('ascii'), LocalUserId=self.local_puid)), byref(det)) != 0 or not det:
            return
        try:
            attrs = self._hub_read_member_attrs(det, target_handle)
            if self._hub_apply_member(tp, attrs, emit_msgs=True):
                self._send_hub_ws({'op': 'hub_roster', 'members': self._hub_roster_list()})
        finally:
            self.eos.EOS_LobbyDetails_Release(det)
