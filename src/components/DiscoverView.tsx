import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowUpRight,
  Check,
  Flag,
  Gamepad2,
  GitFork,
  MessageSquarePlus,
  Search,
  Star,
  ThumbsUp,
  Trophy,
  X,
} from 'lucide-react';
import { SHOWCASE_LEADERBOARDS } from '../data/seedCatalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { GameGenre, GameProject, GameScore, ImprovementProposal, UserPublicProfile } from '../types';
import { Hero3DShowcase } from './Hero3DShowcase';
import { Studio3DCanvas } from './Studio3DCanvas';

interface DiscoverViewProps {
  games: GameProject[];
  currentUser: UserPublicProfile | null;
  onForkToStudio: (game: GameProject) => void;
  onUnlockBadge: (badgeId: string) => void;
  onRequireAuth: () => void;
  onReportTarget: (targetType: 'game' | 'chat' | 'trade' | 'user', targetId: string, reason: string) => Promise<void>;
}

const GENRES: ('Tümü' | GameGenre)[] = ['Tümü', 'Obby', 'Tycoon', 'Arena', 'Simülasyon', 'Rol Yapma'];

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  games,
  currentUser,
  onForkToStudio,
  onUnlockBadge,
  onRequireAuth,
  onReportTarget,
}) => {
  const [selectedGenre, setSelectedGenre] = useState<'Tümü' | GameGenre>('Tümü');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGame, setActiveGame] = useState<GameProject | null>(null);
  const [proposals, setProposals] = useState<ImprovementProposal[]>([]);
  const [proposalTitle, setProposalTitle] = useState('');
  const [proposalDetails, setProposalDetails] = useState('');
  const [voteRating, setVoteRating] = useState(5);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [showReportBox, setShowReportBox] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);

  // Leaderboard Modal & Run Score states
  const [leaderboardGame, setLeaderboardGame] = useState<GameProject | null>(null);
  const [leaderboardScores, setLeaderboardScores] = useState<GameScore[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardNotice, setLeaderboardNotice] = useState<string | null>(null);
  const [sessionCrystals, setSessionCrystals] = useState(0);
  const [sessionStartedAt, setSessionStartedAt] = useState<number>(() => Date.now());
  const [scoreSubmitting, setScoreSubmitting] = useState(false);

  const publishedGames = games.filter((g) => g.visibility === 'published');
  const filteredGames = publishedGames.filter((g) => {
    const matchesGenre = selectedGenre === 'Tümü' || g.genre === selectedGenre;
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    const matchesQuery =
      !q ||
      g.title.toLocaleLowerCase('tr-TR').includes(q) ||
      g.creatorName.toLocaleLowerCase('tr-TR').includes(q) ||
      g.description.toLocaleLowerCase('tr-TR').includes(q);
    return matchesGenre && matchesQuery;
  });

  const heroWorlds = publishedGames.slice(0, 4);
  const featuredGame = heroWorlds[heroIndex % Math.max(1, heroWorlds.length)] || publishedGames[0] || null;

  useEffect(() => {
    if (!leaderboardGame) {
      setLeaderboardScores([]);
      setLeaderboardLoading(false);
      return;
    }

    if (leaderboardGame.id.startsWith('showcase_')) {
      const seeded = [...(SHOWCASE_LEADERBOARDS[leaderboardGame.id] || [])].sort(
        (a, b) => b.score - a.score,
      );
      setLeaderboardScores(seeded);
      setLeaderboardLoading(false);
      return;
    }

    setLeaderboardLoading(true);
    const path = `games/${leaderboardGame.id}/scores`;
    const q = query(collection(db, path), where('gameId', '==', leaderboardGame.id));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: GameScore[] = [];
        snap.forEach((d) => items.push(d.data() as GameScore));
        items.sort((a, b) => b.score - a.score);
        setLeaderboardScores(items);
        setLeaderboardLoading(false);
      },
      (err) => {
        setLeaderboardLoading(false);
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );
    return () => unsub();
  }, [leaderboardGame]);

  useEffect(() => {
    if (!leaderboardGame) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLeaderboardGame(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [leaderboardGame]);

  useEffect(() => {
    if (!activeGame || activeGame.id.startsWith('showcase_')) {
      setProposals([]);
      return;
    }
    const path = `games/${activeGame.id}/proposals`;
    const q = query(collection(db, path), orderBy('upvotes', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: ImprovementProposal[] = [];
        snap.forEach((d) => items.push(d.data() as ImprovementProposal));
        setProposals(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );
    return () => unsub();
  }, [activeGame]);

  const handleOpenGame = async (game: GameProject) => {
    setActiveGame(game);
    setSessionCrystals(0);
    setSessionStartedAt(Date.now());
    setStatusNote(null);
    setShowReportBox(false);
    if (!game.id.startsWith('showcase_') && currentUser) {
      try {
        await updateDoc(doc(db, 'games', game.id), {
          playsCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking play counter update
      }
    }
  };

  const handleOpenLeaderboard = (game: GameProject) => {
    setLeaderboardNotice(null);
    setLeaderboardGame(game);
  };

  const handleRecordRunScore = async (targetGame: GameProject) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (targetGame.id.startsWith('showcase_')) {
      setLeaderboardNotice(
        'Örnek vitrin dünyaları salt okunurdur. Kendi dünyanızı Stüdyoda yayınlayarak kalıcı liderlik tablosuna skor kaydedebilirsiniz.',
      );
      return;
    }
    const elapsedSec = Math.max(1, Math.round((Date.now() - sessionStartedAt) / 1000));
    const computedScore = Math.max(100, sessionCrystals * 250 + Math.min(400, elapsedSec * 5));
    const existingEntry = leaderboardScores.find((s) => s.playerId === currentUser.uid);
    if (existingEntry && existingEntry.score > computedScore) {
      setLeaderboardNotice(
        `Bu oyundaki mevcut en yüksek rekorunuz (${existingEntry.score.toLocaleString('tr-TR')} puan) bu oturumdaki skordan (${computedScore.toLocaleString('tr-TR')} puan) daha yüksek.`,
      );
      return;
    }

    setScoreSubmitting(true);
    const scorePath = `games/${targetGame.id}/scores/${currentUser.uid}`;
    try {
      await setDoc(doc(db, scorePath), {
        id: currentUser.uid,
        gameId: targetGame.id,
        playerId: currentUser.uid,
        playerName: currentUser.displayName.slice(0, 48),
        score: computedScore,
        crystalsCollected: sessionCrystals,
        clearTimeSec: elapsedSec,
        updatedAt: serverTimestamp(),
      });
      const msg = `${computedScore.toLocaleString('tr-TR')} puanlık skorunuz liderlik tablosuna kaydedildi.`;
      setLeaderboardNotice(msg);
      setStatusNote(msg);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, scorePath);
    } finally {
      setScoreSubmitting(false);
    }
  };

  const handleVoteGame = async () => {
    if (!activeGame) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (activeGame.id.startsWith('showcase_')) {
      setStatusNote('Örnek vitrin oyunları salt okunurdur. "Stüdyoda Geliştir" ile kendi sürümünüzü yayınlayıp oylayabilirsiniz.');
      return;
    }
    const votePath = `games/${activeGame.id}/votes/${currentUser.uid}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, votePath), {
        gameId: activeGame.id,
        voterId: currentUser.uid,
        rating: voteRating,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'games', activeGame.id), {
        votesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setActiveGame((prev) => (prev ? { ...prev, votesCount: prev.votesCount + 1 } : prev));
      setStatusNote(`Oyun için ${voteRating}/5 yıldız oyunuz kaydedildi.`);
      onUnlockBadge('community_voter');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        setStatusNote('Bu oyuna daha önce oy vermişsiniz veya yetki doğrulaması gerekiyor.');
      } else {
        handleFirestoreError(err, OperationType.WRITE, votePath);
      }
    }
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGame) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (activeGame.id.startsWith('showcase_')) {
      setStatusNote('Vitrin şablonlarına öneri eklemek için önce oyunu Stüdyo üzerinden yayınlayın.');
      return;
    }
    if (proposalTitle.trim().length < 3 || proposalDetails.trim().length < 5) {
      setStatusNote('Lütfen en az 3 karakter başlık ve 5 karakter açıklama girin.');
      return;
    }
    const proposalId = `prop_${Date.now().toString(36)}`;
    const path = `games/${activeGame.id}/proposals`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, path, proposalId), {
        id: proposalId,
        gameId: activeGame.id,
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        title: proposalTitle.trim(),
        details: proposalDetails.trim(),
        status: 'open',
        upvotes: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setProposalTitle('');
      setProposalDetails('');
      setStatusNote('Geliştirme öneriniz topluluk oylamasına açıldı.');
      onUnlockBadge('community_voter');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${path}/${proposalId}`);
    }
  };

  const handleUpvoteProposal = async (proposal: ImprovementProposal) => {
    if (!activeGame) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const path = `games/${activeGame.id}/proposals/${proposal.id}`;
    try {
      await updateDoc(doc(db, path), {
        upvotes: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleProposalDecision = async (
    proposal: ImprovementProposal,
    decision: 'accepted' | 'rejected',
  ) => {
    if (!activeGame || !currentUser) return;
    const path = `games/${activeGame.id}/proposals/${proposal.id}`;
    try {
      await updateDoc(doc(db, path), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSendReport = async () => {
    if (!activeGame) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (reportReason.trim().length < 3) return;
    await onReportTarget('game', activeGame.id, reportReason.trim());
    setReportReason('');
    setShowReportBox(false);
    setStatusNote('Şikayetiniz moderasyon ekibine iletildi.');
  };

  if (activeGame) {
    const isCreator = currentUser?.uid === activeGame.creatorId;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <button
              type="button"
              onClick={() => setActiveGame(null)}
              className="text-xs text-blue-400 hover:text-blue-300 mb-1 inline-flex items-center gap-1"
            >
              ← Tüm Oyunlara Dön
            </button>
            <h2 className="text-2xl font-bold text-white tracking-tight">{activeGame.title}</h2>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
              <span>{activeGame.genre}</span>
              <span aria-hidden="true">·</span>
              <span>Geliştirici: {activeGame.creatorName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{activeGame.playsCount} oynanma</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{activeGame.votesCount} oy</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Sürüm {activeGame.version}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!activeGame.id.startsWith('showcase_') && (
              <button
                type="button"
                disabled={scoreSubmitting}
                onClick={() => handleRecordRunScore(activeGame)}
                className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <Trophy className="w-3.5 h-3.5" />
                Skoru Kaydet ({sessionCrystals * 250}+)
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenLeaderboard(activeGame)}
              className="px-3.5 py-2 text-xs font-medium bg-[#131926] hover:bg-slate-800 text-amber-300 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Trophy className="w-3.5 h-3.5" />
              Liderlik Tablosu
            </button>
            <button
              type="button"
              onClick={() => onForkToStudio(activeGame)}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <GitFork className="w-3.5 h-3.5" />
              Stüdyoda Geliştir (Fork)
            </button>
            <button
              type="button"
              onClick={() => setShowReportBox((v) => !v)}
              className="px-3 py-2 text-xs font-medium bg-[#131926] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Flag className="w-3.5 h-3.5" />
              Bildir
            </button>
          </div>
        </div>

        {showReportBox && (
          <div className="bg-[#131926] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Bildirim sebebini yazın (ör. kural dışı içerik veya hata istismarı)..."
              className="flex-1 min-w-[240px] bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={handleSendReport}
              className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors"
            >
              Moderasyona İlet
            </button>
          </div>
        )}

        {statusNote && (
          <div className="bg-[#131926] border border-slate-700 rounded-lg px-4 py-2.5 text-xs text-slate-200 flex items-center justify-between">
            <span>{statusNote}</span>
            <button
              type="button"
              onClick={() => setStatusNote(null)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <Studio3DCanvas
          blocks={activeGame.blocks}
          readOnly
          initialPlayMode
          worldTitle={activeGame.title}
          onCrystalsChange={setSessionCrystals}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Description & Community Voting */}
          <div className="lg:col-span-5 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-white">Dünya Açıklaması</h3>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">{activeGame.description}</p>
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">Topluluk Oylaması</h4>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {activeGame.votesCount} toplam oy
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setVoteRating(star)}
                    className={`p-2 rounded-lg border transition-colors ${
                      voteRating >= star
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-400'
                        : 'bg-[#0B0F17] border-slate-800 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Star className="w-4 h-4 fill-current" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleVoteGame}
                  className="ml-auto px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Oy Ver
                </button>
              </div>
            </div>
          </div>

          {/* Right: Community Improvement Proposals */}
          <div className="lg:col-span-7 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Topluluk Geliştirme Önerileri
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Oyuncular yeni mekanik veya harita iyileştirmeleri önerebilir ve oylayabilir.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {proposals.length} öneri
              </span>
            </div>

            <form onSubmit={handleSubmitProposal} className="space-y-2.5 pb-4 border-b border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={proposalTitle}
                  onChange={(e) => setProposalTitle(e.target.value)}
                  placeholder="Öneri başlığı (ör. Çift zıplama rampası)"
                  maxLength={100}
                  className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={proposalDetails}
                  onChange={(e) => setProposalDetails(e.target.value)}
                  placeholder="Kısa teknik açıklama..."
                  maxLength={400}
                  className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                Geliştirme Önerisi Gönder
              </button>
            </form>

            {proposals.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Henüz geliştirme önerisi eklenmemiş. İlk öneriyi göndererek geliştiriciye yön verin.
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {proposals.map((prop) => (
                  <div key={prop.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-white text-sm">{prop.title}</span>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="text-slate-400">{prop.authorName}</span>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span
                          className={
                            prop.status === 'accepted'
                              ? 'text-emerald-400 font-medium'
                              : prop.status === 'rejected'
                                ? 'text-rose-400 font-medium'
                                : 'text-amber-400 font-medium'
                          }
                        >
                          {prop.status === 'accepted'
                            ? 'Onaylandı'
                            : prop.status === 'rejected'
                              ? 'Reddedildi'
                              : 'Oylamada'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{prop.details}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUpvoteProposal(prop)}
                        className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg inline-flex items-center gap-1"
                      >
                        <ThumbsUp className="w-3 h-3 text-blue-400" />
                        {prop.upvotes}
                      </button>
                      {isCreator && prop.status === 'open' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleProposalDecision(prop, 'accepted')}
                            title="Öneriyi Onayla"
                            className="p-1.5 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-800 rounded-lg"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProposalDecision(prop, 'rejected')}
                            title="Öneriyi Reddet"
                            className="p-1.5 bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800 rounded-lg"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {leaderboardGame && renderLeaderboardModal()}
      </div>
    );
  }

  function renderLeaderboardModal() {
    if (!leaderboardGame) return null;
    const topScore = leaderboardScores[0]?.score ?? 0;
    const avgScore =
      leaderboardScores.length > 0
        ? Math.round(
            leaderboardScores.reduce((acc, s) => acc + s.score, 0) / leaderboardScores.length,
          )
        : 0;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="leaderboard-modal-title"
        onClick={() => setLeaderboardGame(null)}
        className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl bg-[#131926] border border-slate-700 rounded-xl overflow-hidden flex flex-col max-h-[88vh]"
        >
          {/* Modal Header */}
          <div className="px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-amber-400 text-xs font-medium">
                <Trophy className="w-4 h-4" />
                <span>Liderlik Tablosu · {leaderboardGame.genre}</span>
              </div>
              <h3 id="leaderboard-modal-title" className="text-lg font-bold text-white leading-snug">
                {leaderboardGame.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setLeaderboardGame(null)}
              aria-label="Liderlik tablosunu kapat"
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Summary Row */}
          <div className="grid grid-cols-3 divide-x divide-slate-800 border-b border-slate-800 bg-[#0B0F17]/60 text-xs">
            <div className="px-5 py-3">
              <div className="text-slate-400">En Yüksek Puan</div>
              <div className="text-base font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                {topScore.toLocaleString('tr-TR')}
              </div>
            </div>
            <div className="px-5 py-3">
              <div className="text-slate-400">Ortalama Skor</div>
              <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                {avgScore.toLocaleString('tr-TR')}
              </div>
            </div>
            <div className="px-5 py-3">
              <div className="text-slate-400">Sıralanan Oyuncu</div>
              <div className="text-base font-bold font-mono tabular-nums text-blue-300 mt-0.5">
                {leaderboardScores.length}
              </div>
            </div>
          </div>

          {/* Body / Rankings */}
          <div className="p-6 overflow-y-auto space-y-4">
            {leaderboardNotice && (
              <div className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-emerald-300">
                {leaderboardNotice}
              </div>
            )}

            {leaderboardGame.id.startsWith('showcase_') && (
              <p className="text-xs text-slate-400">
                Örnek vitrin sıralaması gösteriliyor. Stüdyo üzerinden kendi sürümünüzü yayınlayarak canlı oyuncu rekorları toplayabilirsiniz.
              </p>
            )}

            {leaderboardLoading ? (
              <div className="space-y-2 py-4">
                {[1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="h-10 rounded-lg bg-[#0B0F17] border border-slate-800"
                  />
                ))}
              </div>
            ) : leaderboardScores.length === 0 ? (
              <div className="py-10 text-center space-y-2 bg-[#0B0F17] border border-slate-800 rounded-lg px-4">
                <Trophy className="w-6 h-6 text-slate-500 mx-auto" />
                <p className="text-sm font-semibold text-white">Henüz skor kaydedilmemiş</p>
                <p className="text-xs text-slate-400">
                  Bu 3D dünyayı oynayıp kristal toplayarak ilk liderlik rekorunu siz kaydedin.
                </p>
              </div>
            ) : (
              <div className="border border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0B0F17] text-slate-400 border-b border-slate-800">
                      <th className="py-2.5 px-4 font-medium w-16">Sıra</th>
                      <th className="py-2.5 px-4 font-medium">Oyuncu</th>
                      <th className="py-2.5 px-4 font-medium text-right">Kristal</th>
                      <th className="py-2.5 px-4 font-medium text-right">Süre</th>
                      <th className="py-2.5 px-4 font-medium text-right">Puan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {leaderboardScores.map((entry, idx) => {
                      const isSelf = currentUser?.uid === entry.playerId;
                      const rankColor =
                        idx === 0
                          ? 'text-amber-300 font-bold'
                          : idx === 1
                            ? 'text-slate-200 font-semibold'
                            : idx === 2
                              ? 'text-orange-300 font-semibold'
                              : 'text-slate-400';
                      return (
                        <tr
                          key={entry.id}
                          className={isSelf ? 'bg-blue-950/30' : 'hover:bg-slate-800/30'}
                        >
                          <td className={`py-2.5 px-4 font-mono tabular-nums ${rankColor}`}>
                            #{idx + 1}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="font-medium text-white">{entry.playerName}</span>
                            {isSelf && (
                              <span className="ml-2 text-[11px] text-blue-400 font-medium">
                                (Siz)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-sky-300">
                            {entry.crystalsCollected}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400">
                            {entry.clearTimeSec} sn
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-white">
                            {entry.score.toLocaleString('tr-TR')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-4 border-t border-slate-800 bg-[#0B0F17]/60 flex flex-wrap items-center justify-between gap-3">
            {!leaderboardGame.id.startsWith('showcase_') && activeGame?.id === leaderboardGame.id ? (
              <button
                type="button"
                disabled={scoreSubmitting}
                onClick={() => handleRecordRunScore(leaderboardGame)}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Oturum Skorunu Kaydet
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const target = leaderboardGame;
                  setLeaderboardGame(null);
                  handleOpenGame(target);
                }}
                className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                3D Oyna ve Rekor Kır
              </button>
            )}
            <button
              type="button"
              onClick={() => setLeaderboardGame(null)}
              className="px-4 py-2 text-xs font-medium bg-[#131926] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Hero Spotlight (2-column balanced split) */}
      {featuredGame && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#131926] border border-slate-800 rounded-xl overflow-hidden items-stretch">
          <div className="lg:col-span-6 p-6 lg:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="text-xs text-blue-400 font-medium">
                Haftanın Topluluk Seçimi · {featuredGame.genre}
              </div>
              <h1 className="text-3xl lg:text-4xl font-bold text-white tracking-tight text-balance leading-tight">
                3D Dünyaları Tasarla, Paylaş ve Birlikte Geliştir
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
                {featuredGame.title}: {featuredGame.description}
              </p>
            </div>

            <div className="space-y-4">
              {heroWorlds.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {heroWorlds.map((world, idx) => {
                    const isSelected = featuredGame.id === world.id;
                    return (
                      <button
                        key={world.id}
                        type="button"
                        onClick={() => setHeroIndex(idx)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-slate-800 text-white border border-slate-600'
                            : 'bg-[#0B0F17] text-slate-400 hover:text-slate-200 border border-slate-800'
                        }`}
                      >
                        {world.title}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleOpenGame(featuredGame)}
                  className="px-5 py-2.5 text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
                >
                  <Gamepad2 className="w-4 h-4" />
                  Hemen 3D Oyna
                </button>
                <button
                  type="button"
                  onClick={() => onForkToStudio(featuredGame)}
                  className="px-4 py-2.5 text-sm font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
                >
                  <GitFork className="w-4 h-4" />
                  Stüdyoda Düzenle
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[360px] bg-[#0B0F17]">
            <Hero3DShowcase blocks={featuredGame.blocks} title={featuredGame.title} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B0F17]/90 via-[#0B0F17]/40 to-transparent flex items-end justify-between p-4">
              <div className="text-xs text-slate-200 flex items-center gap-2">
                <span className="font-semibold text-white">{featuredGame.title}</span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{featuredGame.playsCount} oynanma</span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{featuredGame.votesCount} oy</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                Sürükle: 3D İncele
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#131926] border border-slate-800 rounded-lg">
          {GENRES.map((genre) => (
            <button
              key={genre}
              type="button"
              onClick={() => setSelectedGenre(genre)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedGenre === genre
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              {genre}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Oyun veya geliştirici ara..."
            className="w-full bg-[#131926] border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Catalog Grid */}
      {filteredGames.length === 0 ? (
        <div className="bg-[#131926] border border-slate-800 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-white">Aramanızla eşleşen oyun bulunamadı</p>
          <p className="text-xs text-slate-400">
            Farklı bir kategori seçebilir veya 3D Stüdyo bölümünden yeni bir dünya oluşturabilirsiniz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredGames.map((game) => (
            <article
              key={game.id}
              onClick={() => handleOpenGame(game)}
              className="group cursor-pointer bg-[#131926] border border-slate-800 hover:border-slate-700 rounded-xl overflow-hidden transition-colors flex flex-col"
            >
              <div className="aspect-[16/9] bg-slate-900 overflow-hidden">
                <img
                  src={game.thumbnailUrl}
                  alt={game.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-white leading-snug">
                      {game.title}
                    </h3>
                    <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 shrink-0 transition-colors" />
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {game.description}
                  </p>
                </div>

                {/* Clean unboxed metadata + Leaderboard modal trigger */}
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400 pt-2.5 border-t border-slate-800/80">
                  <div className="flex items-center gap-2 min-w-0 truncate">
                    <span className="text-slate-300 font-medium">{game.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{game.creatorName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums shrink-0">{game.votesCount} oy</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenLeaderboard(game);
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium bg-[#0B0F17] hover:bg-slate-800 text-amber-300 border border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                  >
                    <Trophy className="w-3 h-3" />
                    Liderlik Tablosu
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {leaderboardGame && renderLeaderboardModal()}
    </div>
  );
};
