import React, { useState, useEffect, useCallback } from 'react';
import {
  AccountLogin,
  AccountLogout,
  ConnectToPartyServer,
  DisconnectFromPartyServer,
  CreateCentralParty,
  JoinCentralParty,
  LeaveCentralParty,
  GetCentralPartyStatus,
  GetCentralPartyMembers,
  GetFriends,
  AddFriend,
  RemoveFriend,
  InviteFriendToParty,
  AcceptPartyInvite,
  DeclinePartyInvite,
  CancelPartyInvite,
  GetPendingInvites,
  AcceptFriendRequest,
  DeclineFriendRequest,
  CancelFriendRequest,
  GetPendingFriendRequests,
  GetIncomingFriendRequests,
  GetOutgoingFriendRequests,
  GetConfig,
} from '../../wailsjs/go/main/App';
import { EventsOn } from '../../wailsjs/runtime/runtime';
import { Button, Card } from '../components/ui';
import { generateDisplayName } from '../utils';
import {
  UserGroupIcon,
  ClipboardDocumentIcon,
  CheckIcon,
  XMarkIcon,
  SignalIcon,
  MapPinIcon,
  UserPlusIcon,
  UserMinusIcon,
  BellIcon,
  ArrowRightOnRectangleIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import type { CentralPartyStatus, PartyMemberInfo, Friend, PartyInvite, Position } from '../types';

interface FriendRequest {
  clientId: string;
  displayName: string;
  timestamp?: string;
  sentAt?: string;
}

export default function PartyCentral() {
  const [status, setStatus] = useState<CentralPartyStatus>({
    connected: false,
    registered: false,
    inParty: false,
    partyCode: '',
    isHost: false,
    memberCount: 0,
    serverUrl: '',
    clientId: '',
    latencyMs: -1,
  });
  const [members, setMembers] = useState<PartyMemberInfo[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PartyInvite[]>([]);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequest[]>([]);
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<FriendRequest[]>([]);
  const [joinCode, setJoinCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'party' | 'friends'>('party');
  const [sentInvites, setSentInvites] = useState<Set<string>>(new Set());
  const [displayName, setDisplayName] = useState('');
  const [login,setLogin]=useState('');
  const [password,setPassword]=useState('');
  const [register,setRegister]=useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      const partyStatus = await GetCentralPartyStatus();
      setStatus(partyStatus as CentralPartyStatus);

      if (partyStatus.inParty) {
        const partyMembers = await GetCentralPartyMembers();
        setMembers(partyMembers as PartyMemberInfo[]);
      }

      if (partyStatus.registered) {
        const friendsList = await GetFriends();
        if (friendsList) {
          setFriends(friendsList as Friend[]);
        }
        const invites = await GetPendingInvites();
        if (invites) {
          setPendingInvites(invites as PartyInvite[]);
        }
        // Fetch friend requests
        const incoming = await GetIncomingFriendRequests();
        if (incoming) {
          setIncomingFriendRequests(incoming as FriendRequest[]);
        }
        const outgoing = await GetOutgoingFriendRequests();
        if (outgoing) {
          setOutgoingFriendRequests(outgoing as FriendRequest[]);
        }
        // Also request fresh data from server
        await GetPendingFriendRequests().catch(() => {});
      }
    } catch (err) {
      console.error('Failed to refresh status:', err);
    }
  }, []);

  // Load display name from config
  useEffect(() => {
    GetConfig().then((cfg: any) => {
      const saved = cfg?.partySettings?.displayName;
      if (saved && saved !== 'Player') {
        setDisplayName(saved.slice(0, 16));
      } else {
        // Unset (or legacy "Player" default): prefill a random one so users
        // don't all collide on "Player"
        setDisplayName(generateDisplayName());
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    refreshStatus();
    const interval = setInterval(refreshStatus, 3000);

    // Event listeners
    const cleanups = [
      EventsOn('centralParty:connected', refreshStatus),
      EventsOn('centralParty:disconnected', refreshStatus),
      EventsOn('centralParty:registered', refreshStatus),
      EventsOn('centralParty:created', refreshStatus),
      EventsOn('centralParty:joined', refreshStatus),
      EventsOn('centralParty:left', refreshStatus),
      EventsOn('centralParty:memberJoined', refreshStatus),
      EventsOn('centralParty:memberLeft', refreshStatus),
      EventsOn('centralParty:positionUpdate', (data: any) => {
        setMembers(prev => prev.map(m =>
          m.clientId === data.clientId
            ? { ...m, currentMap: data.map, position: data.position as Position }
            : m
        ));
      }),
      EventsOn('centralParty:friendsList', (data: Friend[]) => setFriends(data)),
      EventsOn('centralParty:friendOnline', refreshStatus),
      EventsOn('centralParty:friendOffline', refreshStatus),
      EventsOn('centralParty:friendAdded', refreshStatus),
      EventsOn('centralParty:friendRemoved', refreshStatus),
      EventsOn('centralParty:invite', (data: PartyInvite) => {
        setPendingInvites(prev => [...prev, data]);
      }),
      EventsOn('centralParty:error', (data: { code: string; message: string }) => {
        setError(data.message);
        setTimeout(() => setError(''), 5000);
      }),
      EventsOn('centralParty:inviteCancelled', (data: { fromClientId: string; partyCode: string }) => {
        // Remove the cancelled invite from the pending list
        setPendingInvites(prev => prev.filter(i => i.partyCode !== data.partyCode));
      }),
      EventsOn('centralParty:inviteAccepted', (data: { clientId: string }) => {
        // Remove from sent invites when accepted
        setSentInvites(prev => {
          const newSet = new Set(prev);
          newSet.delete(data.clientId);
          return newSet;
        });
      }),
      EventsOn('centralParty:inviteDeclined', (data: { clientId: string }) => {
        // Remove from sent invites when declined
        setSentInvites(prev => {
          const newSet = new Set(prev);
          newSet.delete(data.clientId);
          return newSet;
        });
      }),
      EventsOn('centralParty:left', () => {
        // Clear sent invites when leaving party
        setSentInvites(new Set());
      }),
      // Friend request events
      EventsOn('centralParty:friendRequest', (data: FriendRequest) => {
        setIncomingFriendRequests(prev => {
          // Avoid duplicates
          if (prev.some(r => r.clientId === data.clientId)) return prev;
          return [...prev, data];
        });
      }),
      EventsOn('centralParty:friendRequestSent', (data: FriendRequest) => {
        setOutgoingFriendRequests(prev => {
          // Avoid duplicates
          if (prev.some(r => r.clientId === data.clientId)) return prev;
          return [...prev, data];
        });
      }),
      EventsOn('centralParty:friendRequestAccepted', (data: { clientId: string }) => {
        // Remove from outgoing requests
        setOutgoingFriendRequests(prev => prev.filter(r => r.clientId !== data.clientId));
      }),
      EventsOn('centralParty:friendRequestDeclined', (data: { clientId: string }) => {
        // Remove from outgoing requests
        setOutgoingFriendRequests(prev => prev.filter(r => r.clientId !== data.clientId));
      }),
      EventsOn('centralParty:friendRequestCancelled', (data: { fromClientId: string }) => {
        // Remove from incoming requests
        setIncomingFriendRequests(prev => prev.filter(r => r.clientId !== data.fromClientId));
      }),
      EventsOn('centralParty:friendRequestsList', (data: { incoming: FriendRequest[]; outgoing: FriendRequest[] }) => {
        setIncomingFriendRequests(data.incoming || []);
        setOutgoingFriendRequests(data.outgoing || []);
      }),
    ];

    return () => {
      clearInterval(interval);
      cleanups.forEach(cleanup => {
        if (typeof cleanup === 'function') cleanup();
      });
    };
  }, [refreshStatus]);

  const handleConnect = async () => {
    setIsLoading(true);
    setError('');
    try {
      // Pass display name directly — Go side saves it to config
      if(login || password) {await AccountLogin(login,password,displayName.trim(),register);setPassword('');}
      await ConnectToPartyServer(displayName.trim() || generateDisplayName());
    } catch (err: any) {
      setError(err.message || 'Не удалось подключиться');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setIsLoading(true);
    try {
      await DisconnectFromPartyServer();
    } catch (err: any) {
      setError(err.message || 'Не удалось отключиться');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateParty = async () => {
    setIsLoading(true);
    setError('');
    try {
      await CreateCentralParty();
    } catch (err: any) {
      setError(err.message || 'Не удалось создать группу');
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinParty = async () => {
    if (!joinCode.trim()) {
      setError('Введите код группы');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      await JoinCentralParty(joinCode.trim().toUpperCase());
      setJoinCode('');
    } catch (err: any) {
      setError(err.message || 'Не удалось вступить в группу');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLeaveParty = async () => {
    setIsLoading(true);
    try {
      await LeaveCentralParty();
    } catch (err: any) {
      setError(err.message || 'Не удалось выйти из группы');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(status.partyCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleInviteFriend = async (friendId: string) => {
    try {
      await InviteFriendToParty(friendId);
      // Track that we sent an invite to this friend
      setSentInvites(prev => new Set(prev).add(friendId));
    } catch (err: any) {
      setError(err.message || 'Не удалось пригласить друга');
    }
  };

  const handleCancelInvite = async (friendId: string) => {
    try {
      await CancelPartyInvite(friendId);
      // Remove from sent invites
      setSentInvites(prev => {
        const newSet = new Set(prev);
        newSet.delete(friendId);
        return newSet;
      });
    } catch (err: any) {
      setError(err.message || 'Не удалось отменить приглашение');
    }
  };

  const handleAcceptInvite = async (partyCode: string) => {
    setIsLoading(true);
    setError('');
    try {
      await AcceptPartyInvite(partyCode);
      setPendingInvites(prev => prev.filter(i => i.partyCode !== partyCode));
    } catch (err: any) {
      setError(err.message || 'Не удалось принять приглашение');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeclineInvite = async (partyCode: string) => {
    try {
      await DeclinePartyInvite(partyCode);
      setPendingInvites(prev => prev.filter(i => i.partyCode !== partyCode));
    } catch (err: any) {
      setError(err.message || 'Не удалось отклонить приглашение');
    }
  };

  const handleAddFriend = async (clientId: string) => {
    try {
      await AddFriend(clientId);
    } catch (err: any) {
      setError(err.message || 'Не удалось отправить запрос дружбы');
    }
  };

  const handleRemoveFriend = async (clientId: string) => {
    try {
      await RemoveFriend(clientId);
    } catch (err: any) {
      setError(err.message || 'Не удалось удалить друга');
    }
  };

  const handleAcceptFriendRequest = async (clientId: string) => {
    try {
      await AcceptFriendRequest(clientId);
      setIncomingFriendRequests(prev => prev.filter(r => r.clientId !== clientId));
    } catch (err: any) {
      setError(err.message || 'Не удалось принять запрос дружбы');
    }
  };

  const handleDeclineFriendRequest = async (clientId: string) => {
    try {
      await DeclineFriendRequest(clientId);
      setIncomingFriendRequests(prev => prev.filter(r => r.clientId !== clientId));
    } catch (err: any) {
      setError(err.message || 'Не удалось отклонить запрос дружбы');
    }
  };

  const handleCancelFriendRequest = async (clientId: string) => {
    try {
      await CancelFriendRequest(clientId);
      setOutgoingFriendRequests(prev => prev.filter(r => r.clientId !== clientId));
    } catch (err: any) {
      setError(err.message || 'Не удалось отменить запрос дружбы');
    }
  };

  // Not connected to server
  if (!status.connected) {
    return (
      <div className="min-h-full p-8 animate-fade-in-up">
        <div className="mb-8">
          <h1 className="text-4xl font-bold gradient-text mb-2">Группа</h1>
          <p className="text-text-secondary">Объединяйтесь с друзьями и делитесь позициями</p>
        </div>

        <div className="max-w-lg">
          <Card className="p-8">
            <div className="text-center mb-8">
              <div className="w-16 h-16 rounded-full bg-primary-purple/20 flex items-center justify-center mx-auto mb-4">
                <SignalIcon className="h-8 w-8 text-primary-purple" />
              </div>
              <h2 className="text-xl font-bold text-text-primary mb-2">Подключение к серверу группы</h2>
              <p className="text-text-secondary text-sm">
                Укажите имя и подключитесь, чтобы создать группу или вступить в неё.
              </p>
            </div>

            <div className="space-y-4 mb-6">
              <p className="text-xs text-text-muted">Сервер: tarkov.koddona.ru · защищённое соединение WSS</p>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">Отображаемое имя</label>
                <label className="block mb-3">Логин<input aria-label="Логин" autoComplete="username" className="glass-input w-full px-3 py-2" value={login} onChange={e=>setLogin(e.target.value)}/></label>
                <label className="block mb-3">Пароль (от 12 символов)<input aria-label="Пароль" type="password" autoComplete={register?'new-password':'current-password'} className="glass-input w-full px-3 py-2" value={password} onChange={e=>setPassword(e.target.value)}/></label>
                <label className="block mb-3"><input type="checkbox" checked={register} onChange={e=>setRegister(e.target.checked)}/> Создать новый аккаунт</label>
                <p className="text-xs mb-3">Оставьте логин и пароль пустыми для подключения с сохранённой сессией Windows.</p>
                <input
                  type="text"
                  value={displayName}
                  maxLength={16}
                  onChange={(e) => setDisplayName(e.target.value.slice(0, 16))}
                  placeholder="Введите имя"
                  className="glass-input w-full px-4 py-3 text-lg"
                />
                <p className="text-xs text-text-muted mt-1">Это имя увидят другие игроки ({displayName.length}/16)</p>
              </div>
            </div>

            {error && (
              <div className="bg-red-900/30 border border-red-700 rounded p-3 mb-4">
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}

            <Button
              onClick={handleConnect}
              disabled={isLoading || !displayName.trim()}
              loading={isLoading}
              className="w-full bg-neon-green hover:bg-neon-green/90 hover:shadow-glow-green"
              size="lg"
            >
              {isLoading ? 'Подключение...' : 'Подключиться'}
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <UserGroupIcon className="h-7 w-7" />
          Группа
        </h1>

        <div className="flex items-center gap-3">
          {/* Connection Status */}
          <div className="flex items-center gap-2 text-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
            </span>
            <span className="text-green-400">Подключено {status.latencyMs >= 0 ? `· ${status.latencyMs} мс` : '· измерение задержки…'}</span>
          </div>

          <Button variant="secondary" size="sm" onClick={handleDisconnect}>
            Отключиться
          </Button>
        </div>
      </div>

      {/* Pending Invites */}
      <Card className="p-4 mb-4"><p>Карту выбирает создатель группы. Участники группы видят позиции друг друга.</p><Button variant="secondary" onClick={async()=>{try{await AccountLogout();await refreshStatus()}catch(e){setError(String(e))}}}>Выйти из аккаунта</Button></Card>
      {pendingInvites.length > 0 && (
        <div className="bg-blue-900/30 border border-blue-700 rounded-lg p-4 mb-6">
          <h3 className="font-semibold flex items-center gap-2 mb-3">
            <BellIcon className="h-5 w-5" />
            Party Invites ({pendingInvites.length})
          </h3>
          <div className="space-y-2">
            {pendingInvites.map((invite, i) => (
              <div key={i} className="flex items-center justify-between glass-panel p-3">
                <div>
                  <span className="font-medium">{invite.fromDisplayName}</span>
                  <span className="text-text-secondary text-sm ml-2">приглашает вас в группу</span>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => handleAcceptInvite(invite.partyCode)} disabled={isLoading} title="Принять приглашение в группу">
                    <CheckIcon className="h-4 w-4" />
                    Принять
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => handleDeclineInvite(invite.partyCode)} disabled={isLoading} title="Отклонить приглашение в группу">
                    <XMarkIcon className="h-4 w-4" />
                    Отклонить
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-900/30 border border-red-700 rounded p-3 mb-4">
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 glass-panel p-1 max-w-xs">
        <button
          onClick={() => setActiveTab('party')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition ${
            activeTab === 'party'
              ? 'bg-primary-purple text-white'
              : 'text-text-muted hover:text-text-primary'
          }`}
        >
          Группа
        </button>
        <button
          onClick={() => setActiveTab('friends')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition ${
            activeTab === 'friends'
              ? 'bg-primary-purple text-white'
              : 'text-text-muted hover:text-text-primary'
          }`}
        >
          Friends ({friends.filter(f => f.online).length}/{friends.length})
        </button>
      </div>

      {activeTab === 'party' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Party Controls */}
          <div className="space-y-6">
            {!status.inParty ? (
              <>
                {/* Create Party */}
                <Card>
                  <h2 className="text-lg font-semibold mb-4">Создать группу</h2>
                  <p className="text-text-secondary text-sm mb-4">
                    Создайте группу и передайте код товарищам.
                  </p>
                  <Button onClick={handleCreateParty} disabled={isLoading} className="w-full">
                    <PlusIcon className="h-5 w-5 mr-2" />
                    {isLoading ? 'Creating...' : 'Создать группу'}
                  </Button>
                </Card>

                {/* Join Party */}
                <Card>
                  <h2 className="text-lg font-semibold mb-4">Вступить в группу</h2>
                  <p className="text-text-secondary text-sm mb-4">
                    Введите код группы, полученный от товарища.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ALPHA-1234"
                      className="flex-1 glass-input px-3 py-2 text-white placeholder-text-muted"
                    />
                    <Button onClick={handleJoinParty} disabled={isLoading || !joinCode.trim()}>
                      <ArrowRightOnRectangleIcon className="h-5 w-5" />
                      Вступить
                    </Button>
                  </div>
                </Card>
              </>
            ) : (
              <>
                {/* Active Party */}
                <Card>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold">
                      {status.isHost ? 'Ваша группа' : 'В группе'}
                    </h2>
                    <span className="bg-neon-green/20 text-neon-green px-2 py-1 rounded text-sm">
                      {status.memberCount} / 5 members
                    </span>
                  </div>

                  {/* Party Code */}
                  <div className="glass-panel p-4 mb-4">
                    <div className="text-text-secondary text-sm mb-1">Код группы</div>
                    <div className="flex items-center justify-between">
                      <span className="text-2xl font-mono font-bold tracking-wider text-primary-purple">
                        {status.partyCode}
                      </span>
                      <Button size="sm" variant="secondary" onClick={handleCopyCode} title="Скопировать код группы">
                        {copied ? (
                          <>
                            <CheckIcon className="h-4 w-4 text-neon-green" />
                            Скопировано!
                          </>
                        ) : (
                          <>
                            <ClipboardDocumentIcon className="h-4 w-4" />
                            Копировать
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  <Button variant="danger" onClick={handleLeaveParty} disabled={isLoading} className="w-full">
                    {isLoading ? 'Leaving...' : 'Покинуть группу'}
                  </Button>
                </Card>
              </>
            )}
          </div>

          {/* Right: Members List */}
          <Card>
            <h2 className="text-lg font-semibold mb-4">
              Участники группы
            </h2>

            {!status.inParty ? (
              <div className="text-center py-8 text-text-muted">
                <UserGroupIcon className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>Вступите в группу или создайте её</p>
              </div>
            ) : members.length === 0 ? (
              <div className="text-center py-8 text-text-muted">
                <p>Участников пока нет</p>
              </div>
            ) : (
              <div className="space-y-3">
                {members.map((member) => (
                  <div
                    key={member.clientId}
                    className="flex items-center justify-between glass-panel p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-bg-hover rounded-full flex items-center justify-center">
                        {member.displayName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-medium flex items-center gap-2">
                          {member.displayName}
                          {member.isHost && (
                            <span className="bg-warning/20 text-warning text-xs px-1.5 py-0.5 rounded">
                              Создатель
                            </span>
                          )}
                          {member.clientId === status.clientId && (
                            <span className="text-text-muted text-xs">(Вы)</span>
                          )}
                        </div>
                        {member.currentMap && (
                          <div className="text-sm text-text-secondary flex items-center gap-1">
                            <MapPinIcon className="h-3 w-3" />
                            {member.currentMap}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Add Friend button (if not self and not already friend) */}
                    {member.clientId !== status.clientId && !friends.some(f => f.clientId === member.clientId) && (
                      outgoingFriendRequests.some(r => r.clientId === member.clientId) ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleCancelFriendRequest(member.clientId)}
                          title="Отменить запрос дружбы"
                          className="text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/20"
                        >
                          <XMarkIcon className="h-4 w-4" />
                          Отменить запрос
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleAddFriend(member.clientId)}
                          title="Отправить запрос дружбы"
                        >
                          <UserPlusIcon className="h-4 w-4" />
                          Добавить в друзья
                        </Button>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'friends' && (
        <div className="space-y-6">
          {/* Incoming Friend Requests */}
          {incomingFriendRequests.length > 0 && (
            <Card>
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <BellIcon className="h-5 w-5 text-primary-purple" />
                Friend Requests ({incomingFriendRequests.length})
              </h2>
              <div className="space-y-3">
                {incomingFriendRequests.map((request) => (
                  <div
                    key={request.clientId}
                    className="flex items-center justify-between glass-panel p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-bg-hover rounded-full flex items-center justify-center">
                        {request.displayName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-medium">{request.displayName}</div>
                        <div className="text-sm text-text-secondary">хочет добавить вас в друзья</div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => handleAcceptFriendRequest(request.clientId)} title="Принять запрос дружбы">
                        <CheckIcon className="h-4 w-4" />
                        Принять
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => handleDeclineFriendRequest(request.clientId)} title="Отклонить запрос дружбы">
                        <XMarkIcon className="h-4 w-4" />
                        Отклонить
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Outgoing Friend Requests */}
          {outgoingFriendRequests.length > 0 && (
            <Card>
              <h2 className="text-lg font-semibold mb-4 text-text-secondary">
                Pending Requests ({outgoingFriendRequests.length})
              </h2>
              <div className="space-y-3">
                {outgoingFriendRequests.map((request) => (
                  <div
                    key={request.clientId}
                    className="flex items-center justify-between glass-panel p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-bg-hover rounded-full flex items-center justify-center">
                        {request.displayName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-medium">{request.displayName}</div>
                        <div className="text-sm text-text-secondary">Запрос отправлен.</div>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleCancelFriendRequest(request.clientId)}
                      title="Отменить запрос дружбы"
                      className="text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/20"
                    >
                      <XMarkIcon className="h-4 w-4" />
                      Отменить запрос
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Friends List */}
          <Card>
            <h2 className="text-lg font-semibold mb-4">Друзья</h2>

            {friends.length === 0 ? (
            <div className="text-center py-8 text-text-muted">
              <UserGroupIcon className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Друзей пока нет</p>
              <p className="text-sm mt-2">Добавьте участников группы в друзья</p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Online friends first */}
              {friends
                .sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0))
                .map((friend) => (
                  <div
                    key={friend.clientId}
                    className="flex items-center justify-between glass-panel p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <div className="w-8 h-8 bg-bg-hover rounded-full flex items-center justify-center">
                          {friend.displayName.charAt(0).toUpperCase()}
                        </div>
                        <span
                          className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-bg-card ${
                            friend.online ? 'bg-neon-green' : 'bg-text-muted'
                          }`}
                        />
                      </div>
                      <div>
                        <div className="font-medium">{friend.displayName}</div>
                        <div className="text-sm text-text-secondary">
                          {friend.online
                            ? friend.inParty
                              ? `In Party: ${friend.partyCode}`
                              : 'Online'
                            : 'Offline'}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      {/* Invite to party button (if online and we're in a party and not already invited) */}
                      {friend.online && status.inParty && !friend.inParty && !sentInvites.has(friend.clientId) && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleInviteFriend(friend.clientId)}
                          title="Пригласить в группу"
                        >
                          <UserPlusIcon className="h-4 w-4" />
                          Пригласить
                        </Button>
                      )}

                      {/* Cancel invite button (if we've sent an invite) */}
                      {friend.online && status.inParty && !friend.inParty && sentInvites.has(friend.clientId) && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleCancelInvite(friend.clientId)}
                          title="Отменить приглашение"
                          className="text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/20"
                        >
                          <XMarkIcon className="h-4 w-4" />
                          Отменить приглашение
                        </Button>
                      )}

                      {/* Join their party button */}
                      {friend.online && friend.inParty && !status.inParty && friend.partyCode && (
                        <Button
                          size="sm"
                          onClick={async () => {
                            setIsLoading(true);
                            setError('');
                            try {
                              await JoinCentralParty(friend.partyCode!.trim().toUpperCase());
                            } catch (err: any) {
                              setError(err.message || 'Не удалось вступить в группу');
                            } finally {
                              setIsLoading(false);
                            }
                          }}
                          disabled={isLoading}
                          title="Вступить в группу"
                        >
                          <ArrowRightOnRectangleIcon className="h-4 w-4" />
                          Вступить в группу
                        </Button>
                      )}

                      {/* Remove friend */}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemoveFriend(friend.clientId)}
                        title="Удалить из друзей"
                        className="text-error hover:text-error/80"
                      >
                        <UserMinusIcon className="h-4 w-4" />
                        Удалить
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          )}
          </Card>
        </div>
      )}

      {/* Info Box */}
      <Card className="mt-6">
        <h3 className="font-semibold text-sm mb-2">Как это работает</h3>
        <ul className="text-sm text-text-secondary space-y-1">
          <li>1. Создайте группу или вступите по коду</li>
          <li>2. Ваша позиция передаётся участникам группы</li>
          <li>3. Добавьте участников в друзья для быстрых приглашений</li>
          <li>4. Друзья видят ваш статус в сети и группе</li>
        </ul>
      </Card>
    </div>
  );
}
