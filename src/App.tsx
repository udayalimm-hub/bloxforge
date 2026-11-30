import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { LogOut } from 'lucide-react';
import { CommunityTradeView } from './components/CommunityTradeView';
import { DeveloperHubView } from './components/DeveloperHubView';
import { DiscoverView } from './components/DiscoverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SecuritySyncView } from './components/SecuritySyncView';
import { StudioWorkspaceView } from './components/StudioWorkspaceView';
import { BADGE_CATALOG, CREATOR_AVATAR_URL, SHOWCASE_GAMES } from './data/seedCatalog';
import { computeSyncDigest } from './lib/cryptoSync';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { GameProject, UserPrivateVault, UserPublicProfile } from './types';

type ActiveSection = 'discover' | 'studio' | 'community' | 'developer' | 'security';

function MainApp() {
  const [section, setSection] = useState<ActiveSection>('discover');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserPublicProfile | null>(null);
  const [privateVault, setPrivateVault] = useState<UserPrivateVault | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [publishedGames, setPublishedGames] = useState<GameProject[]>([]);
  const [ownDraftGames, setOwnDraftGames] = useState<GameProject[]>([]);
  const [allUsers, setAllUsers] = useState<UserPublicProfile[]>([]);
  const [editingGame, setEditingGame] = useState<GameProject | null>(null);
  const [authPromptMessage, setAuthPromptMessage] = useState<string | null>(null);
  const [securitySubTabReq, setSecuritySubTabReq] = useState<{
    tab: 'backup' | 'sync' | 'profile';
    key: number;
  }>({ tab: 'backup', key: 0 });

  // Auth listener & profile bootstrapping
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setCurrentUserProfile(null);
        setPrivateVault(null);
        setIsAdmin(false);
        return;
      }

      const publicRef = doc(db, 'users_public', user.uid);
      const privateRef = doc(db, 'users_private', user.uid);

      try {
        const pubSnap = await getDoc(publicRef);
        if (!pubSnap.exists()) {
          const initialName = (user.displayName || 'BloxGeliştirici').slice(0, 48);
          await setDoc(publicRef, {
            uid: user.uid,
            displayName: initialName,
            bio: 'BloxForge 3D oyun stüdyosu geliştiricisi.',
            avatarUrl: CREATOR_AVATAR_URL,
            level: 1,
            xp: 0,
            bloxCoins: 500,
            badges: [],
            showcaseBadges: [],
            syncRevision: 1,
            activePlatform: 'Web',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const privSnap = await getDoc(privateRef);
        if (!privSnap.exists()) {
          await setDoc(privateRef, {
            uid: user.uid,
            email: user.email || 'unknown@example.com',
            backupFingerprint: '',
            linkedPlatforms: ['Web'],
            updatedAt: serverTimestamp(),
          });
        }

        const cpId = `${user.uid}_Web`;
        const cpSnap = await getDoc(doc(db, 'sync_checkpoints', cpId));
        if (!cpSnap.exists()) {
          const digest = await computeSyncDigest({ uid: user.uid, platform: 'Web', rev: 1 });
          await setDoc(doc(db, 'sync_checkpoints', cpId), {
            id: cpId,
            ownerId: user.uid,
            platform: 'Web',
            revision: 1,
            stateDigest: digest,
            status: 'synced',
            updatedAt: serverTimestamp(),
          });
        }

        if (user.email === 'udayalimm@gmail.com' && user.emailVerified) {
          setIsAdmin(true);
        } else {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          setIsAdmin(adminSnap.exists());
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users_public/${user.uid}`);
      }
    });

    return () => unsub();
  }, []);

  // Subscribe to current user's public & private docs
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const u1 = onSnapshot(
      doc(db, 'users_public', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) setCurrentUserProfile(snap.data() as UserPublicProfile);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users_public/${firebaseUser.uid}`),
    );
    const u2 = onSnapshot(
      doc(db, 'users_private', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) setPrivateVault(snap.data() as UserPrivateVault);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users_private/${firebaseUser.uid}`),
    );
    return () => {
      u1();
      u2();
    };
  }, [authReady, firebaseUser]);

  // Subscribe to published games (publicly readable)
  useEffect(() => {
    const q = query(collection(db, 'games'), where('visibility', '==', 'published'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: GameProject[] = [];
        snap.forEach((d) => list.push(d.data() as GameProject));
        setPublishedGames(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'games'),
    );
    return () => unsub();
  }, []);

  // Subscribe to user's own draft/all games when signed in
  useEffect(() => {
    if (!firebaseUser) {
      setOwnDraftGames([]);
      return;
    }
    const q = query(collection(db, 'games'), where('creatorId', '==', firebaseUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: GameProject[] = [];
        snap.forEach((d) => list.push(d.data() as GameProject));
        setOwnDraftGames(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'games'),
    );
    return () => unsub();
  }, [firebaseUser]);

  // Subscribe to public user directory
  useEffect(() => {
    const q = query(collection(db, 'users_public'), where('level', '>=', 1));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: UserPublicProfile[] = [];
        snap.forEach((d) => list.push(d.data() as UserPublicProfile));
        setAllUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users_public'),
    );
    return () => unsub();
  }, []);

  const mergedGames: GameProject[] = React.useMemo(() => {
    const map = new Map<string, GameProject>();
    SHOWCASE_GAMES.forEach((g) => map.set(g.id, g));
    publishedGames.forEach((g) => map.set(g.id, g));
    ownDraftGames.forEach((g) => map.set(g.id, g));
    return Array.from(map.values()).sort((a, b) => b.votesCount - a.votesCount);
  }, [publishedGames, ownDraftGames]);

  const handleSignIn = async () => {
    setAuthPromptMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthPromptMessage(
        err instanceof Error ? `Giriş tamamlanamadı: ${err.message}` : 'Giriş iptal edildi.',
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleUnlockBadge = async (badgeId: string) => {
    if (!currentUserProfile || currentUserProfile.badges.includes(badgeId)) return;
    const def = BADGE_CATALOG.find((b) => b.id === badgeId);
    const xpGain = def?.xpReward || 100;
    try {
      await updateDoc(doc(db, 'users_public', currentUserProfile.uid), {
        badges: arrayUnion(badgeId),
        xp: increment(xpGain),
        bloxCoins: increment(150),
        level: Math.min(999, Math.floor((currentUserProfile.xp + xpGain) / 350) + 1),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Badge reward is best-effort
    }
  };

  const handleReportTarget = async (
    targetType: 'game' | 'chat' | 'trade' | 'user',
    targetId: string,
    reason: string,
  ) => {
    if (!currentUserProfile) {
      setAuthPromptMessage('Bildirim göndermek için lütfen Google hesabınızla giriş yapın.');
      return;
    }
    const cleanTargetId = targetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'unknown_target';
    const reportId = `rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    try {
      await setDoc(doc(db, 'moderation_reports', reportId), {
        id: reportId,
        reporterId: currentUserProfile.uid,
        targetType,
        targetId: cleanTargetId,
        reason: reason.slice(0, 240),
        status: 'open',
        resolutionNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `moderation_reports/${reportId}`);
    }
  };

  const navItems: { id: ActiveSection; label: string }[] = [
    { id: 'discover', label: 'Keşfet' },
    { id: 'studio', label: '3D Stüdyo' },
    { id: 'community', label: 'Topluluk' },
    { id: 'developer', label: 'Geliştirici' },
    { id: 'security', label: 'Güvenlik' },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-800 bg-[#0B0F17]/95 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => setSection('discover')}
            className="text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            BloxForge
          </button>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  section === item.id
                    ? 'text-white border-blue-500'
                    : 'text-slate-400 hover:text-slate-100 border-transparent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {currentUserProfile ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2 text-xs font-semibold bg-[#131926] hover:bg-slate-800 text-slate-100 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
              >
                <span className="max-w-[140px] truncate">{currentUserProfile.displayName}</span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Google ile Giriş Yap
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                section === item.id ? 'bg-blue-600 text-white' : 'text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {authPromptMessage && (
        <div className="max-w-[1440px] w-full mx-auto px-6 pt-4">
          <div className="bg-amber-950/50 border border-amber-800 rounded-lg px-4 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-3">
            <span>{authPromptMessage}</span>
            <div className="flex items-center gap-2 shrink-0">
              {!currentUserProfile && (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-semibold"
                >
                  Şimdi Giriş Yap
                </button>
              )}
              <button
                type="button"
                onClick={() => setAuthPromptMessage(null)}
                className="text-amber-300 hover:text-white"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-8">
        {section === 'discover' && (
          <DiscoverView
            games={mergedGames}
            currentUser={currentUserProfile}
            onForkToStudio={(game) => {
              setEditingGame(game);
              setSection('studio');
            }}
            onUnlockBadge={handleUnlockBadge}
            onRequireAuth={handleSignIn}
            onReportTarget={handleReportTarget}
          />
        )}

        {section === 'studio' && (
          <StudioWorkspaceView
            currentUser={currentUserProfile}
            editingGame={editingGame}
            onClearEditing={() => setEditingGame(null)}
            onUnlockBadge={handleUnlockBadge}
            onRequireAuth={handleSignIn}
          />
        )}

        {section === 'community' && (
          <CommunityTradeView
            currentUser={currentUserProfile}
            allUsers={allUsers}
            games={mergedGames}
            onUnlockBadge={handleUnlockBadge}
            onRequireAuth={handleSignIn}
            onReportTarget={handleReportTarget}
          />
        )}

        {section === 'developer' && (
          <DeveloperHubView
            currentUser={currentUserProfile}
            games={mergedGames}
            onUnlockBadge={handleUnlockBadge}
            onRequireAuth={handleSignIn}
          />
        )}

        {section === 'security' && (
          <SecuritySyncView
            currentUser={currentUserProfile}
            privateVault={privateVault}
            isAdmin={isAdmin}
            games={mergedGames}
            requestedSubTab={securitySubTabReq}
            onUnlockBadge={handleUnlockBadge}
            onRequireAuth={handleSignIn}
            onReportTarget={handleReportTarget}
          />
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-6 px-6 text-xs text-slate-500">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>BloxForge — Topluluk Destekli 3D Oyun Üretim ve Senkronizasyon Platformu</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setSection('studio')}
              className="hover:text-slate-300 transition-colors"
            >
              3D Stüdyo
            </button>
            <button
              type="button"
              onClick={() => setSection('developer')}
              className="hover:text-slate-300 transition-colors"
            >
              Geliştirici Analizi
            </button>
            <button
              type="button"
              onClick={() => {
                setSecuritySubTabReq((prev) => ({ tab: 'profile', key: prev.key + 1 }));
                setSection('security');
              }}
              className="hover:text-slate-300 transition-colors"
            >
              Profil ve Rozet Vitrini
            </button>
            <button
              type="button"
              onClick={() => {
                setSecuritySubTabReq((prev) => ({ tab: 'backup', key: prev.key + 1 }));
                setSection('security');
              }}
              className="hover:text-slate-300 transition-colors"
            >
              Şifreli Yedekleme
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
