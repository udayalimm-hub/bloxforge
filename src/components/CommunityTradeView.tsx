import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Flag,
  MessageSquare,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { TRADEABLE_ITEM_PRESETS } from '../data/seedCatalog';
import { evaluateModerationFilter } from '../lib/cryptoSync';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ChatMessage,
  Friendship,
  GameProject,
  TradeOffer,
  UserPublicProfile,
} from '../types';

interface CommunityTradeViewProps {
  currentUser: UserPublicProfile | null;
  allUsers: UserPublicProfile[];
  games: GameProject[];
  onUnlockBadge: (badgeId: string) => void;
  onRequireAuth: () => void;
  onReportTarget: (
    targetType: 'game' | 'chat' | 'trade' | 'user',
    targetId: string,
    reason: string,
  ) => Promise<void>;
}

export const CommunityTradeView: React.FC<CommunityTradeViewProps> = ({
  currentUser,
  allUsers,
  games,
  onUnlockBadge,
  onRequireAuth,
  onReportTarget,
}) => {
  const [subTab, setSubTab] = useState<'social' | 'trade'>('social');

  // Chat state
  const [selectedRoom, setSelectedRoom] = useState('global_lobby');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatWarning, setChatWarning] = useState<string | null>(null);

  // Friends state
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [userSearch, setUserSearch] = useState('');

  // Trade state
  const [trades, setTrades] = useState<TradeOffer[]>([]);
  const [tradePartnerId, setTradePartnerId] = useState('');
  const [offeredItemName, setOfferedItemName] = useState(TRADEABLE_ITEM_PRESETS[0].name);
  const [offeredValue, setOfferedValue] = useState(TRADEABLE_ITEM_PRESETS[0].value);
  const [requestedItemName, setRequestedItemName] = useState(TRADEABLE_ITEM_PRESETS[1].name);
  const [requestedValue, setRequestedValue] = useState(TRADEABLE_ITEM_PRESETS[1].value);
  const [tradeFeedback, setTradeFeedback] = useState<string | null>(null);

  // Subscribe to moderated-clean chat messages
  useEffect(() => {
    const q = query(collection(db, 'chat_messages'), where('isModerated', '==', false));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChatMessage[] = [];
        snap.forEach((d) => list.push(d.data() as ChatMessage));
        list.sort((a, b) => {
          const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          return ta - tb;
        });
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chat_messages'),
    );
    return () => unsub();
  }, []);

  // Subscribe to user friendships
  useEffect(() => {
    if (!currentUser) {
      setFriendships([]);
      return;
    }
    const map = new Map<string, Friendship>();
    const syncList = () => setFriendships(Array.from(map.values()));

    const q1 = query(
      collection(db, 'friendships'),
      where('requesterId', '==', currentUser.uid),
    );
    const q2 = query(
      collection(db, 'friendships'),
      where('recipientId', '==', currentUser.uid),
    );

    const u1 = onSnapshot(
      q1,
      (snap) => {
        snap.docChanges().forEach((c) => {
          if (c.type === 'removed') map.delete(c.doc.id);
          else map.set(c.doc.id, c.doc.data() as Friendship);
        });
        syncList();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendships'),
    );

    const u2 = onSnapshot(
      q2,
      (snap) => {
        snap.docChanges().forEach((c) => {
          if (c.type === 'removed') map.delete(c.doc.id);
          else map.set(c.doc.id, c.doc.data() as Friendship);
        });
        syncList();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendships'),
    );

    return () => {
      u1();
      u2();
    };
  }, [currentUser?.uid]);

  // Subscribe to user trades
  useEffect(() => {
    if (!currentUser) {
      setTrades([]);
      return;
    }
    const map = new Map<string, TradeOffer>();
    const syncTrades = () => {
      const sorted = Array.from(map.values()).sort((a, b) => {
        const ta = (a.updatedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const tb = (b.updatedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return tb - ta;
      });
      setTrades(sorted);
    };

    const q1 = query(collection(db, 'trades'), where('senderId', '==', currentUser.uid));
    const q2 = query(collection(db, 'trades'), where('receiverId', '==', currentUser.uid));

    const u1 = onSnapshot(
      q1,
      (snap) => {
        snap.docChanges().forEach((c) => {
          if (c.type === 'removed') map.delete(c.doc.id);
          else map.set(c.doc.id, c.doc.data() as TradeOffer);
        });
        syncTrades();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'trades'),
    );

    const u2 = onSnapshot(
      q2,
      (snap) => {
        snap.docChanges().forEach((c) => {
          if (c.type === 'removed') map.delete(c.doc.id);
          else map.set(c.doc.id, c.doc.data() as TradeOffer);
        });
        syncTrades();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'trades'),
    );

    return () => {
      u1();
      u2();
    };
  }, [currentUser?.uid]);

  const otherUsers = allUsers.filter((u) => u.uid !== currentUser?.uid);
  const filteredDirectory = otherUsers.filter((u) =>
    u.displayName.toLocaleLowerCase('tr-TR').includes(userSearch.trim().toLocaleLowerCase('tr-TR')),
  );

  useEffect(() => {
    if (!tradePartnerId && otherUsers.length > 0) {
      setTradePartnerId(otherUsers[0].uid);
    }
  }, [otherUsers, tradePartnerId]);

  const roomMessages = messages.filter((m) => m.roomId === selectedRoom);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = chatInput.trim();
    if (!text) return;

    const filter = evaluateModerationFilter(text);
    if (!filter.allowed) {
      setChatWarning(filter.reason || 'Mesaj güvenlik filtresine takıldı.');
      return;
    }

    setChatWarning(null);
    const id = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    try {
      await setDoc(doc(db, 'chat_messages', id), {
        id,
        roomId: selectedRoom,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        text: text.slice(0, 300),
        isModerated: false,
        createdAt: serverTimestamp(),
      });
      setChatInput('');
      onUnlockBadge('social_explorer');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chat_messages/${id}`);
    }
  };

  const handleAddFriend = async (target: UserPublicProfile) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const id = `fr_${[currentUser.uid, target.uid].sort().join('_').slice(0, 40)}`;
    try {
      await setDoc(doc(db, 'friendships', id), {
        id,
        requesterId: currentUser.uid,
        requesterName: currentUser.displayName,
        recipientId: target.uid,
        recipientName: target.displayName,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onUnlockBadge('social_explorer');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `friendships/${id}`);
    }
  };

  const handleFriendshipDecision = async (fr: Friendship, status: 'accepted' | 'declined') => {
    try {
      await updateDoc(doc(db, 'friendships', fr.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      if (status === 'accepted') onUnlockBadge('social_explorer');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `friendships/${fr.id}`);
    }
  };

  const valueDisparity =
    Math.max(offeredValue, requestedValue) > 0
      ? Math.abs(offeredValue - requestedValue) / Math.max(offeredValue, requestedValue)
      : 0;
  const hasScamWarning = valueDisparity > 0.4;

  const handleCreateTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const partner = otherUsers.find((u) => u.uid === tradePartnerId);
    if (!partner) {
      setTradeFeedback('Takas için başka bir kayıtlı oyuncu seçin.');
      return;
    }
    const id = `trd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    try {
      await setDoc(doc(db, 'trades', id), {
        id,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        receiverId: partner.uid,
        receiverName: partner.displayName,
        offeredItemName: offeredItemName.trim(),
        offeredValue: Number(offeredValue),
        requestedItemName: requestedItemName.trim(),
        requestedValue: Number(requestedValue),
        senderConfirmed: true,
        receiverConfirmed: false,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTradeFeedback(`${partner.displayName} kullanıcısına emanet (escrow) takas teklifi gönderildi.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `trades/${id}`);
    }
  };

  const handleTradeAction = async (
    trade: TradeOffer,
    action: 'lock' | 'complete' | 'cancel',
  ) => {
    if (!currentUser) return;
    try {
      if (action === 'cancel') {
        await updateDoc(doc(db, 'trades', trade.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        return;
      }
      if (action === 'lock' && trade.receiverId === currentUser.uid) {
        await updateDoc(doc(db, 'trades', trade.id), {
          receiverConfirmed: true,
          status: trade.senderConfirmed ? 'completed' : 'locked',
          updatedAt: serverTimestamp(),
        });
        if (trade.senderConfirmed) onUnlockBadge('trusted_trader');
        return;
      }
      if (action === 'complete' && trade.senderId === currentUser.uid && trade.receiverConfirmed) {
        await updateDoc(doc(db, 'trades', trade.id), {
          senderConfirmed: true,
          status: 'completed',
          updatedAt: serverTimestamp(),
        });
        onUnlockBadge('trusted_trader');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `trades/${trade.id}`);
    }
  };

  const getFriendshipWith = (uid: string) =>
    friendships.find(
      (f) =>
        (f.requesterId === currentUser?.uid && f.recipientId === uid) ||
        (f.recipientId === currentUser?.uid && f.requesterId === uid),
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Topluluk ve Güvenli Takas</h2>
          <p className="text-xs text-slate-400 mt-1">
            Oyun içi odalarda sohbet edin, arkadaş ekleyin ve iki aşamalı emanet korumasıyla ticaret yapın.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#131926] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('social')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              subTab === 'social' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Sohbet ve Arkadaşlar
          </button>
          <button
            type="button"
            onClick={() => setSubTab('trade')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              subTab === 'trade' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Güvenli Ticaret
          </button>
        </div>
      </div>

      {subTab === 'social' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Real-Time In-Game Chat */}
          <div className="lg:col-span-7 bg-[#131926] border border-slate-800 rounded-xl flex flex-col h-[560px]">
            <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-semibold text-white">Oyun İçi Sohbet Kanalı</h3>
              </div>

              <select
                value={selectedRoom}
                onChange={(e) => setSelectedRoom(e.target.value)}
                className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="global_lobby">Genel Topluluk Lobisi</option>
                {games
                  .filter((g) => g.visibility === 'published')
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      Oyun Odası: {g.title}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {roomMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 text-xs">
                  <p className="font-medium text-slate-300">Bu odada henüz mesaj yok</p>
                  <p className="mt-1">İlk mesajı göndererek sohbeti başlatabilirsiniz.</p>
                </div>
              ) : (
                roomMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="flex items-start justify-between gap-3 bg-[#0B0F17] border border-slate-800/80 rounded-lg px-3.5 py-2.5"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-blue-300">{msg.senderName}</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-[11px] text-slate-500 font-mono">Doğrulanmış</span>
                      </div>
                      <p className="text-sm text-slate-200">{msg.text}</p>
                    </div>
                    {currentUser && msg.senderId !== currentUser.uid && (
                      <button
                        type="button"
                        title="Mesajı Moderasyona Bildir"
                        onClick={() =>
                          onReportTarget('chat', msg.id, `Sohbet bildirimi: "${msg.text.slice(0, 60)}"`)
                        }
                        className="text-slate-500 hover:text-rose-400 p-1 transition-colors shrink-0"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-800 space-y-2">
              {chatWarning && (
                <div className="text-xs text-amber-300 bg-amber-950/50 border border-amber-800 rounded-lg px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{chatWarning}</span>
                </div>
              )}
              <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={300}
                  placeholder={
                    currentUser
                      ? 'Mesajınızı yazın (otomatik güvenlik filtresi aktif)...'
                      : 'Mesaj göndermek için Google ile giriş yapın...'
                  }
                  className="flex-1 bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Gönder
                </button>
              </form>
            </div>
          </div>

          {/* Right: Friend Requests & Player Directory */}
          <div className="lg:col-span-5 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-5 h-[560px] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-semibold text-white">Arkadaşlar ve Oyuncular</h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {friendships.filter((f) => f.status === 'accepted').length} arkadaş
              </span>
            </div>

            {/* Incoming Pending Friend Requests */}
            {currentUser &&
              friendships.filter((f) => f.status === 'pending' && f.recipientId === currentUser.uid)
                .length > 0 && (
                <div className="space-y-2 pb-3 border-b border-slate-800">
                  <p className="text-xs font-medium text-amber-300">Gelen Arkadaşlık İstekleri</p>
                  {friendships
                    .filter((f) => f.status === 'pending' && f.recipientId === currentUser.uid)
                    .map((fr) => (
                      <div
                        key={fr.id}
                        className="flex items-center justify-between bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-white">{fr.requesterName}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleFriendshipDecision(fr, 'accepted')}
                            className="p-1.5 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-800 rounded"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFriendshipDecision(fr, 'declined')}
                            className="p-1.5 bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800 rounded"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}

            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Oyuncu adına göre ara..."
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />

            <div className="flex-1 overflow-y-auto divide-y divide-slate-800">
              {filteredDirectory.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  Henüz başka kayıtlı oyuncu listelenmiyor. Giriş yapan diğer geliştiriciler burada görünür.
                </p>
              ) : (
                filteredDirectory.map((user) => {
                  const relation = getFriendshipWith(user.uid);
                  return (
                    <div key={user.uid} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{user.displayName}</p>
                        <p className="text-xs text-slate-400 font-mono tabular-nums">
                          Seviye {user.level} · {user.activePlatform}
                        </p>
                      </div>

                      {!relation ? (
                        <button
                          type="button"
                          onClick={() => handleAddFriend(user)}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Ekle
                        </button>
                      ) : relation.status === 'accepted' ? (
                        <span className="text-xs text-emerald-400 inline-flex items-center gap-1 shrink-0">
                          <UserCheck className="w-3.5 h-3.5" />
                          Arkadaş
                        </span>
                      ) : (
                        <span className="text-xs text-amber-400 shrink-0">Bekliyor</span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Create Secure Trade Form */}
          <form
            onSubmit={handleCreateTrade}
            className="lg:col-span-5 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h3 className="text-base font-semibold text-white">Yeni Emanet (Escrow) Takas Teklifi</h3>
            </div>

            {tradeFeedback && (
              <div className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-emerald-300">
                {tradeFeedback}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Alıcı Oyuncu</label>
              <select
                value={tradePartnerId}
                onChange={(e) => setTradePartnerId(e.target.value)}
                className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {otherUsers.length === 0 ? (
                  <option value="">Kayıtlı başka oyuncu bekleniyor</option>
                ) : (
                  otherUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} (Seviye {u.level})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Teklif Edilen Öğe</label>
                <select
                  value={offeredItemName}
                  onChange={(e) => {
                    const preset = TRADEABLE_ITEM_PRESETS.find((p) => p.name === e.target.value);
                    setOfferedItemName(e.target.value);
                    if (preset) setOfferedValue(preset.value);
                  }}
                  className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {TRADEABLE_ITEM_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Değer (BloxPuan)</label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={offeredValue}
                  onChange={(e) => setOfferedValue(Number(e.target.value))}
                  className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">İstenen Öğe</label>
                <select
                  value={requestedItemName}
                  onChange={(e) => {
                    const preset = TRADEABLE_ITEM_PRESETS.find((p) => p.name === e.target.value);
                    setRequestedItemName(e.target.value);
                    if (preset) setRequestedValue(preset.value);
                  }}
                  className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {TRADEABLE_ITEM_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Değer (BloxPuan)</label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={requestedValue}
                  onChange={(e) => setRequestedValue(Number(e.target.value))}
                  className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white"
                />
              </div>
            </div>

            {hasScamWarning && (
              <div className="bg-amber-950/50 border border-amber-800 rounded-lg p-3 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Değer Dengesi Uyarısı: Öğe değerleri arasında %{Math.round(valueDisparity * 100)} fark
                  bulunuyor. Göndermeden önce değerleri doğrulayın.
                </span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
            >
              Güvenli Takas Teklifi Başlat
            </button>
          </form>

          {/* Active & Historical Trades */}
          <div className="lg:col-span-7 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-white">Takas Emanet Defteri</h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {trades.length} kayıt
              </span>
            </div>

            {!currentUser ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-slate-300">
                  Takas geçmişinizi ve gelen teklifleri görmek için Google hesabınızla bağlanın.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg"
                >
                  Google ile Giriş Yap
                </button>
              </div>
            ) : trades.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Henüz aktif veya tamamlanmış bir takas işleminiz yok.
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {trades.map((tr) => {
                  const isReceiver = tr.receiverId === currentUser.uid;
                  const statusLabel =
                    tr.status === 'completed'
                      ? 'Tamamlandı (Kilitli)'
                      : tr.status === 'cancelled'
                        ? 'İptal Edildi'
                        : tr.status === 'locked'
                          ? 'Emanette Kilitli'
                          : 'Onay Bekliyor';

                  return (
                    <div key={tr.id} className="py-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">
                            {tr.senderName} → {tr.receiverName}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span
                            className={
                              tr.status === 'completed'
                                ? 'text-emerald-400 font-medium'
                                : tr.status === 'cancelled'
                                  ? 'text-rose-400 font-medium'
                                  : 'text-amber-400 font-medium'
                            }
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-slate-400">
                          {tr.offeredValue} BP ↔ {tr.requestedValue} BP
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg p-3">
                        <div>
                          <span className="text-slate-400">Verilen: </span>
                          <span className="text-slate-100 font-medium">{tr.offeredItemName}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Alınan: </span>
                          <span className="text-slate-100 font-medium">{tr.requestedItemName}</span>
                        </div>
                      </div>

                      {(tr.status === 'pending' || tr.status === 'locked') && (
                        <div className="flex flex-wrap items-center gap-2">
                          {isReceiver && !tr.receiverConfirmed && (
                            <button
                              type="button"
                              onClick={() => handleTradeAction(tr, 'lock')}
                              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg"
                            >
                              Kabul Et ve Emaneti Onayla
                            </button>
                          )}
                          {!isReceiver && tr.status === 'locked' && tr.receiverConfirmed && (
                            <button
                              type="button"
                              onClick={() => handleTradeAction(tr, 'complete')}
                              className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg"
                            >
                              Takası Kesinleştir
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleTradeAction(tr, 'cancel')}
                            className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                          >
                            İptal Et
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
