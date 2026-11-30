import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Cloud,
  Compass,
  Download,
  GripVertical,
  Hammer,
  Handshake,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { BADGE_CATALOG, CREATOR_AVATAR_URL } from '../data/seedCatalog';
import {
  clearOfflineQueue,
  computeSyncDigest,
  decryptVaultAesGcm,
  encryptVaultAesGcm,
  enqueueOfflineMutation,
  OfflineMutation,
  readOfflineQueue,
} from '../lib/cryptoSync';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  EncryptedBackup,
  GameProject,
  ModerationReport,
  PlatformName,
  SyncCheckpoint,
  UserPrivateVault,
  UserPublicProfile,
} from '../types';
import { Model3DPreview } from './Model3DPreview';

interface SecuritySyncViewProps {
  currentUser: UserPublicProfile | null;
  privateVault: UserPrivateVault | null;
  isAdmin: boolean;
  games: GameProject[];
  requestedSubTab?: { tab: 'backup' | 'sync' | 'profile'; key: number };
  onUnlockBadge: (badgeId: string) => void;
  onRequireAuth: () => void;
  onReportTarget: (
    targetType: 'game' | 'chat' | 'trade' | 'user',
    targetId: string,
    reason: string,
  ) => Promise<void>;
}

const PLATFORMS: PlatformName[] = ['Web', 'PC Studio', 'Mobil', 'Konsol'];

function renderBadgeEmblem(badgeId: string) {
  switch (badgeId) {
    case 'first_world':
      return <Hammer className="w-4 h-4 text-blue-400" />;
    case 'community_voter':
      return <Award className="w-4 h-4 text-amber-400" />;
    case 'trusted_trader':
      return <Handshake className="w-4 h-4 text-emerald-400" />;
    case 'social_explorer':
      return <Compass className="w-4 h-4 text-sky-400" />;
    case 'cloud_optimizer':
      return <Cloud className="w-4 h-4 text-indigo-400" />;
    case 'crypto_guardian':
      return <Lock className="w-4 h-4 text-emerald-400" />;
    default:
      return <Trophy className="w-4 h-4 text-blue-400" />;
  }
}

export const SecuritySyncView: React.FC<SecuritySyncViewProps> = ({
  currentUser,
  privateVault,
  isAdmin,
  games,
  requestedSubTab,
  onUnlockBadge,
  onRequireAuth,
  onReportTarget,
}) => {
  const [subTab, setSubTab] = useState<'backup' | 'sync' | 'profile'>(
    requestedSubTab?.tab || 'backup',
  );

  // Encrypted backup states
  const [backupLabel, setBackupLabel] = useState('Tam Hesap ve Oyun Yedeği');
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [backups, setBackups] = useState<EncryptedBackup[]>([]);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [decryptedPreview, setDecryptedPreview] = useState<{
    label: string;
    exportedAt: string;
    displayName: string;
    gamesCount: number;
    badgesCount: number;
    syncRevision: number;
  } | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  // Sync states
  const [checkpoints, setCheckpoints] = useState<SyncCheckpoint[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineMutation[]>([]);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Profile & moderation states
  const [editName, setEditName] = useState(currentUser?.displayName || '');
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [manualReportType, setManualReportType] = useState<'game' | 'chat' | 'trade' | 'user'>('game');
  const [manualReportTarget, setManualReportTarget] = useState('');
  const [manualReportReason, setManualReportReason] = useState('');
  const [avatarJacketColor, setAvatarJacketColor] = useState('#3B82F6');
  const [avatarVisorColor, setAvatarVisorColor] = useState('#38BDF8');

  // Badge Showcase (Rozet Vitrini) drag-and-drop states
  const [showcaseSlots, setShowcaseSlots] = useState<string[]>([]);
  const [dragPayload, setDragPayload] = useState<{
    source: 'catalog' | 'slot';
    badgeId: string;
    fromIndex?: number;
  } | null>(null);
  const [hoverSlotIndex, setHoverSlotIndex] = useState<number | null>(null);
  const [showcaseNotice, setShowcaseNotice] = useState<string | null>(null);

  useEffect(() => {
    if (requestedSubTab && requestedSubTab.key > 0) {
      setSubTab(requestedSubTab.tab);
    }
  }, [requestedSubTab]);

  useEffect(() => {
    if (currentUser) {
      setEditName(currentUser.displayName);
      setEditBio(currentUser.bio);
      const validEarned = (currentUser.showcaseBadges || [])
        .filter((id) => currentUser.badges.includes(id))
        .slice(0, 4);
      setShowcaseSlots(validEarned);
    } else {
      setShowcaseSlots([]);
    }
  }, [currentUser]);

  useEffect(() => {
    readOfflineQueue().then(setOfflineQueue);
  }, []);

  // Encrypted backups subscription
  useEffect(() => {
    if (!currentUser) {
      setBackups([]);
      return;
    }
    const q = query(collection(db, 'encrypted_backups'), where('ownerId', '==', currentUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: EncryptedBackup[] = [];
        snap.forEach((d) => list.push(d.data() as EncryptedBackup));
        setBackups(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'encrypted_backups'),
    );
    return () => unsub();
  }, [currentUser?.uid]);

  // Sync checkpoints subscription
  useEffect(() => {
    if (!currentUser) {
      setCheckpoints([]);
      return;
    }
    const q = query(collection(db, 'sync_checkpoints'), where('ownerId', '==', currentUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SyncCheckpoint[] = [];
        snap.forEach((d) => list.push(d.data() as SyncCheckpoint));
        setCheckpoints(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sync_checkpoints'),
    );
    return () => unsub();
  }, [currentUser?.uid]);

  // Moderation reports subscription
  useEffect(() => {
    if (!currentUser) {
      setReports([]);
      return;
    }
    const q = isAdmin
      ? collection(db, 'moderation_reports')
      : query(collection(db, 'moderation_reports'), where('reporterId', '==', currentUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ModerationReport[] = [];
        snap.forEach((d) => list.push(d.data() as ModerationReport));
        setReports(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'moderation_reports'),
    );
    return () => unsub();
  }, [currentUser?.uid, isAdmin]);

  const handleCreateEncryptedBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (backupPassphrase.length < 6) {
      setBackupNotice('Güçlü şifreleme için en az 6 karakterli bir kurtarma parolası girin.');
      return;
    }

    try {
      const userGames = games.filter((g) => g.creatorId === currentUser.uid);
      const bundlePayload = {
        schema: 'bloxforge-vault-v1',
        exportedAt: new Date().toISOString(),
        profile: currentUser,
        privateMeta: privateVault,
        games: userGames,
        checkpoints,
      };
      const encrypted = await encryptVaultAesGcm(bundlePayload, backupPassphrase);
      const id = `bak_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;

      await setDoc(doc(db, 'encrypted_backups', id), {
        id,
        ownerId: currentUser.uid,
        label: backupLabel.trim() || 'Şifreli Yedek',
        algorithm: encrypted.algorithm,
        saltB64: encrypted.saltB64,
        ivB64: encrypted.ivB64,
        ciphertextB64: encrypted.ciphertextB64,
        checksum: encrypted.checksum,
        createdAt: serverTimestamp(),
      });

      if (privateVault) {
        await updateDoc(doc(db, 'users_private', currentUser.uid), {
          backupFingerprint: encrypted.checksum,
          updatedAt: serverTimestamp(),
        });
      }

      // Download local .bloxbak encrypted file
      const blob = new Blob(
        [
          JSON.stringify(
            {
              id,
              label: backupLabel.trim(),
              ...encrypted,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bloxforge_yedek_${id}.bloxbak`;
      a.click();
      URL.revokeObjectURL(url);

      setBackupPassphrase('');
      setBackupNotice(
        `AES-256-GCM şifreli yedek oluşturuldu, bulut kasasına kaydedildi ve .bloxbak dosyası indirildi (Doğrulama: ${encrypted.checksum.slice(0, 10)}...).`,
      );
      onUnlockBadge('crypto_guardian');
    } catch (err) {
      if (err instanceof Error && !err.message.includes('{')) {
        setBackupNotice(err.message);
      } else {
        handleFirestoreError(err, OperationType.CREATE, 'encrypted_backups');
      }
    }
  };

  const handleDecryptCloudBackup = async (bak: EncryptedBackup) => {
    if (!restorePassphrase) {
      setBackupNotice('Çözümlemek için önce kurtarma parolanızı yazın.');
      return;
    }
    try {
      const data = await decryptVaultAesGcm<{
        exportedAt: string;
        profile: UserPublicProfile;
        games: GameProject[];
      }>(bak, restorePassphrase);
      setDecryptedPreview({
        label: bak.label,
        exportedAt: data.exportedAt,
        displayName: data.profile.displayName,
        gamesCount: data.games.length,
        badgesCount: data.profile.badges.length,
        syncRevision: data.profile.syncRevision,
      });
      setBackupNotice(`"${bak.label}" yedeği başarıyla çözüldü ve SHA-256 bütünlüğü doğrulandı.`);
    } catch (err) {
      setDecryptedPreview(null);
      setBackupNotice(err instanceof Error ? err.message : 'Yedek çözümlenemedi.');
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!restorePassphrase) {
      setBackupNotice('Dosyayı çözümlemeden önce kurtarma parolasını girin.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const data = await decryptVaultAesGcm<{
        exportedAt: string;
        profile: UserPublicProfile;
        games: GameProject[];
      }>(parsed, restorePassphrase);
      setDecryptedPreview({
        label: parsed.label || file.name,
        exportedAt: data.exportedAt,
        displayName: data.profile.displayName,
        gamesCount: data.games.length,
        badgesCount: data.profile.badges.length,
        syncRevision: data.profile.syncRevision,
      });
      setBackupNotice(`Yerel "${file.name}" dosyası çözümlendi ve doğrulandı.`);
    } catch (err) {
      setDecryptedPreview(null);
      setBackupNotice(err instanceof Error ? err.message : 'Dosya çözümlenemedi.');
    }
  };

  const handleSwitchPlatform = async (platform: PlatformName) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const digest = await computeSyncDigest({
        uid: currentUser.uid,
        platform,
        rev: currentUser.syncRevision + 1,
      });
      const cpId = `${currentUser.uid}_${platform.replace(/\s+/g, '_')}`;
      await setDoc(
        doc(db, 'sync_checkpoints', cpId),
        {
          id: cpId,
          ownerId: currentUser.uid,
          platform,
          revision: (currentUser.syncRevision || 1) + 1,
          stateDigest: digest,
          status: 'synced',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await updateDoc(doc(db, 'users_public', currentUser.uid), {
        activePlatform: platform,
        syncRevision: increment(1),
        updatedAt: serverTimestamp(),
      });
      setSyncNotice(`Aktif platform "${platform}" olarak güncellendi ve bulut kontrol noktası eşitlendi.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sync_checkpoints');
    }
  };

  const handleSimulateOfflineEdit = async () => {
    const mutation: OfflineMutation = {
      id: `off_${Date.now().toString(36)}`,
      platform: currentUser?.activePlatform || 'Mobil',
      action: 'Çevrimdışı Sahne Düzenlemesi',
      payloadSummary: 'Yerel blok pozisyonları IndexedDB kuyruğuna yazıldı',
      timestamp: Date.now(),
    };
    await enqueueOfflineMutation(mutation);
    setOfflineQueue(await readOfflineQueue());
    setSyncNotice('Çevrimdışı değişiklik IndexedDB kuyruğuna eklendi. Bağlantı sağlandığında eşitleyebilirsiniz.');
  };

  const handleSimulateConflict = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const cpId = `${currentUser.uid}_Mobil`;
    const digest = await computeSyncDigest({ conflict: Date.now() });
    try {
      await setDoc(
        doc(db, 'sync_checkpoints', cpId),
        {
          id: cpId,
          ownerId: currentUser.uid,
          platform: 'Mobil',
          revision: (currentUser.syncRevision || 1) + 2,
          stateDigest: digest,
          status: 'conflict',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setSyncNotice('Mobil cihazda sürüm çakışması oluşturuldu. Aşağıdaki tablodan çözüm stratejisi seçin.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sync_checkpoints/${cpId}`);
    }
  };

  const handleFlushSyncAndResolve = async (cp?: SyncCheckpoint, strategy?: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      await clearOfflineQueue();
      setOfflineQueue([]);

      if (cp) {
        const digest = await computeSyncDigest({ resolved: strategy, rev: cp.revision + 1 });
        await updateDoc(doc(db, 'sync_checkpoints', cp.id), {
          revision: cp.revision + 1,
          stateDigest: digest,
          status: 'synced',
          updatedAt: serverTimestamp(),
        });
        setSyncNotice(`${cp.platform} çakışması "${strategy}" stratejisi ile çözüldü.`);
      } else {
        const digest = await computeSyncDigest({ flushed: Date.now() });
        const cpId = `${currentUser.uid}_${(currentUser.activePlatform || 'Web').replace(/\s+/g, '_')}`;
        await setDoc(
          doc(db, 'sync_checkpoints', cpId),
          {
            id: cpId,
            ownerId: currentUser.uid,
            platform: currentUser.activePlatform || 'Web',
            revision: (currentUser.syncRevision || 1) + 1,
            stateDigest: digest,
            status: 'synced',
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        await updateDoc(doc(db, 'users_public', currentUser.uid), {
          syncRevision: increment(1),
          updatedAt: serverTimestamp(),
        });
        setSyncNotice('Çevrimdışı IndexedDB kuyruğu tüm cihazlarla senkronize edildi.');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'sync_checkpoints');
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (editName.trim().length < 2) return;
    try {
      await updateDoc(doc(db, 'users_public', currentUser.uid), {
        displayName: editName.trim().slice(0, 48),
        bio: editBio.trim().slice(0, 280),
        updatedAt: serverTimestamp(),
      });
      setProfileNotice('Profil bilgileriniz güncellendi.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_public/${currentUser.uid}`);
    }
  };

  const persistShowcaseBadges = async (nextRaw: string[], noticeMsg: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const deduped: string[] = [];
    for (const id of nextRaw) {
      if (currentUser.badges.includes(id) && !deduped.includes(id) && deduped.length < 4) {
        deduped.push(id);
      }
    }
    setShowcaseSlots(deduped);
    setShowcaseNotice(noticeMsg);
    try {
      await updateDoc(doc(db, 'users_public', currentUser.uid), {
        showcaseBadges: deduped,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_public/${currentUser.uid}`);
    }
  };

  const handleCatalogDragStart = (e: React.DragEvent, badgeId: string) => {
    setDragPayload({ source: 'catalog', badgeId });
    e.dataTransfer.setData('text/plain', badgeId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleSlotDragStart = (e: React.DragEvent, badgeId: string, fromIndex: number) => {
    setDragPayload({ source: 'slot', badgeId, fromIndex });
    e.dataTransfer.setData('text/plain', badgeId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleSlotDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    setHoverSlotIndex(null);

    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const transferredId = e.dataTransfer.getData('text/plain');
    const badgeId = dragPayload?.badgeId || transferredId;
    if (!badgeId || !currentUser.badges.includes(badgeId)) {
      setShowcaseNotice('Yalnızca kazandığınız rozetleri Rozet Vitrinine yerleştirebilirsiniz.');
      setDragPayload(null);
      return;
    }

    const next = [...showcaseSlots];
    if (dragPayload?.source === 'slot' && typeof dragPayload.fromIndex === 'number') {
      const fromIdx = dragPayload.fromIndex;
      if (fromIdx === targetIndex || fromIdx >= next.length) {
        setDragPayload(null);
        return;
      }
      if (targetIndex < next.length) {
        const temp = next[targetIndex];
        next[targetIndex] = next[fromIdx];
        next[fromIdx] = temp;
      } else {
        const [moved] = next.splice(fromIdx, 1);
        next.push(moved);
      }
      setDragPayload(null);
      persistShowcaseBadges(next, 'Vitrin sırası güncellendi.');
      return;
    }

    const existingIdx = next.indexOf(badgeId);
    if (existingIdx !== -1) {
      next.splice(existingIdx, 1);
    }
    if (targetIndex < next.length) {
      if (next.length >= 4) {
        next[targetIndex] = badgeId;
      } else {
        next.splice(targetIndex, 0, badgeId);
      }
    } else if (next.length < 4) {
      next.push(badgeId);
    } else {
      next[3] = badgeId;
    }

    const def = BADGE_CATALOG.find((b) => b.id === badgeId);
    setDragPayload(null);
    persistShowcaseBadges(
      next,
      `"${def?.title || badgeId}" Rozet Vitrinine yerleştirildi.`,
    );
  };

  const handleQuickAddToShowcase = (badgeId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!currentUser.badges.includes(badgeId)) return;
    if (showcaseSlots.includes(badgeId)) {
      setShowcaseNotice('Bu rozet zaten vitrinde sergileniyor.');
      return;
    }
    if (showcaseSlots.length >= 4) {
      setShowcaseNotice('Vitrin dolu (4/4). Değiştirmek için yeni rozeti dolu bir yuvanın üzerine sürükleyip bırakın.');
      return;
    }
    const def = BADGE_CATALOG.find((b) => b.id === badgeId);
    persistShowcaseBadges(
      [...showcaseSlots, badgeId],
      `"${def?.title || badgeId}" vitrine eklendi.`,
    );
  };

  const handleMoveShowcaseSlot = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= showcaseSlots.length) return;
    const next = [...showcaseSlots];
    const tmp = next[target];
    next[target] = next[index];
    next[index] = tmp;
    persistShowcaseBadges(next, 'Vitrin sırası güncellendi.');
  };

  const handleRemoveShowcaseSlot = (badgeId: string) => {
    const next = showcaseSlots.filter((id) => id !== badgeId);
    persistShowcaseBadges(next, 'Rozet vitrinden kaldırıldı.');
  };

  const handleModerateReport = async (
    report: ModerationReport,
    action: 'resolved' | 'dismissed',
    enforceAction?: boolean,
  ) => {
    if (!isAdmin) return;
    try {
      if (enforceAction && report.targetType === 'game') {
        await updateDoc(doc(db, 'games', report.targetId), {
          visibility: 'quarantined',
          updatedAt: serverTimestamp(),
        });
      } else if (enforceAction && report.targetType === 'chat') {
        await updateDoc(doc(db, 'chat_messages', report.targetId), {
          isModerated: true,
        });
      }
      await updateDoc(doc(db, 'moderation_reports', report.id), {
        status: action,
        resolutionNote: enforceAction
          ? 'İçerik moderasyon tarafından gizlendi/karantinaya alındı.'
          : action === 'resolved'
            ? 'İncelendi ve işlem tamamlandı.'
            : 'İhlal tespit edilmedi.',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `moderation_reports/${report.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Şifreli Yedekleme, Senkronizasyon ve Güvenlik
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            AES-256-GCM veri kasası, platformlar arası durum senkronizasyonu, rozetler ve moderasyon araçları.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#131926] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('backup')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              subTab === 'backup' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            Şifreli Yedekleme
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sync')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              subTab === 'sync' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Platform Senkronu
          </button>
          <button
            type="button"
            onClick={() => setSubTab('profile')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              subTab === 'profile' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Profil, Rozetler ve Moderasyon
          </button>
        </div>
      </div>

      {subTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Create AES-256-GCM Encrypted Backup */}
          <form
            onSubmit={handleCreateEncryptedBackup}
            className="lg:col-span-5 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <KeyRound className="w-4 h-4 text-emerald-400" />
              <h3 className="text-base font-semibold text-white">AES-256-GCM Şifreli Yedek Oluştur</h3>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Tüm profiliniz, oyun dünyalarınız, rozetleriniz ve senkronizasyon kayıtlarınız tarayıcı içinde PBKDF2 + AES-256-GCM ile şifrelenir. Parolanız asla sunucuya gönderilmez.
            </p>

            {backupNotice && (
              <div className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-emerald-300 leading-relaxed">
                {backupNotice}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Yedek Etiketi</label>
              <input
                type="text"
                value={backupLabel}
                onChange={(e) => setBackupLabel(e.target.value)}
                maxLength={80}
                className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Kurtarma Parolası (En az 6 karakter)
              </label>
              <input
                type="password"
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
                placeholder="Şifreli kasa parolası..."
                className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Şifrele, Buluta Yaz ve İndir (.bloxbak)
            </button>
          </form>

          {/* Restore & Verify */}
          <div className="lg:col-span-7 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-white">Kayıtlı Şifreli Yedekler ve Geri Yükleme</h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {backups.length} bulut yedeği
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                value={restorePassphrase}
                onChange={(e) => setRestorePassphrase(e.target.value)}
                placeholder="Çözümlemek için parolayı girin..."
                className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              />
              <label className="cursor-pointer bg-[#0B0F17] hover:bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 inline-flex items-center justify-center gap-2 transition-colors">
                <Upload className="w-3.5 h-3.5 text-blue-400" />
                Yerel .bloxbak Dosyası Çözümle
                <input
                  type="file"
                  accept=".bloxbak,.json"
                  onChange={handleFileImport}
                  className="hidden"
                />
              </label>
            </div>

            {decryptedPreview && (
              <div className="bg-emerald-950/30 border border-emerald-800/70 rounded-lg p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  Çözümlenen Yedek Bütünlüğü Doğrulandı: {decryptedPreview.label}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-slate-300 pt-1 font-mono tabular-nums">
                  <div>Hesap: {decryptedPreview.displayName}</div>
                  <div>Oyunlar: {decryptedPreview.gamesCount}</div>
                  <div>Rozetler: {decryptedPreview.badgesCount}</div>
                  <div>Revizyon: #{decryptedPreview.syncRevision}</div>
                </div>
              </div>
            )}

            {backups.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Henüz bulut kasanızda şifreli yedek bulunmuyor. Soldaki formdan ilk şifreli yedeğinizi oluşturabilirsiniz.
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {backups.map((bak) => (
                  <div key={bak.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-white">{bak.label}</p>
                      <p className="text-xs font-mono text-slate-400">
                        {bak.algorithm} · Sağlama: {bak.checksum.slice(0, 14)}...
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDecryptCloudBackup(bak)}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg"
                    >
                      Parola ile Çözümle
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'sync' && (
        <div className="space-y-6">
          {syncNotice && (
            <div className="bg-[#131926] border border-slate-700 rounded-lg px-4 py-2.5 text-xs text-emerald-300">
              {syncNotice}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Device Switcher & Offline Queue Controls */}
            <div className="lg:col-span-5 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-5">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                <Smartphone className="w-4 h-4 text-blue-400" />
                <h3 className="text-base font-semibold text-white">Platformlar Arası Senkron Mimarisi</h3>
              </div>

              <div className="space-y-2">
                <p className="text-xs text-slate-400">Aktif Oturum Cihazı Seçin:</p>
                <div className="grid grid-cols-2 gap-2">
                  {PLATFORMS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleSwitchPlatform(p)}
                      className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                        currentUser?.activePlatform === p
                          ? 'bg-blue-600 text-white border-blue-500'
                          : 'bg-[#0B0F17] text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">IndexedDB Çevrimdışı Kuyruk</span>
                  <span className="font-mono tabular-nums text-blue-300">
                    {offlineQueue.length} bekleyen işlem
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSimulateOfflineEdit}
                    className="px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg"
                  >
                    Çevrimdışı Değişiklik Ekle
                  </button>
                  <button
                    type="button"
                    onClick={handleSimulateConflict}
                    className="px-3 py-1.5 text-xs font-medium bg-amber-950/60 hover:bg-amber-900 text-amber-200 border border-amber-800 rounded-lg"
                  >
                    Çakışma Testi Oluştur
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlushSyncAndResolve()}
                    className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg"
                  >
                    Tüm Cihazları Eşitle
                  </button>
                </div>
              </div>
            </div>

            {/* Platform Revision Matrix */}
            <div className="lg:col-span-7 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-semibold text-white">Cihaz Revizyon ve Çakışma Çözüm Tablosu</h3>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  Genel Revizyon #{currentUser?.syncRevision ?? 1}
                </span>
              </div>

              {checkpoints.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Platform kontrol noktaları oluşturmak için giriş yapın veya yukarıdan bir cihaz seçin.
                </p>
              ) : (
                <div className="divide-y divide-slate-800">
                  {checkpoints.map((cp) => (
                    <div key={cp.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-sm font-semibold text-white">{cp.platform}</span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-400">
                            Rev #{cp.revision}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span
                            className={
                              cp.status === 'conflict'
                                ? 'text-rose-400 font-medium'
                                : 'text-emerald-400 font-medium'
                            }
                          >
                            {cp.status === 'conflict' ? 'Sürüm Çakışması' : 'Eşitlendi'}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-slate-500">
                          Durum Özeti: {cp.stateDigest}
                        </p>
                      </div>

                      {cp.status === 'conflict' && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleFlushSyncAndResolve(cp, 'Yerel Sürüm')}
                            className="px-2.5 py-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-lg"
                          >
                            Yereli Tut
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFlushSyncAndResolve(cp, 'Bulut Birleştirme')}
                            className="px-2.5 py-1.5 text-xs bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg"
                          >
                            Birleştir
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'profile' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Profile & Edit */}
            <form
              onSubmit={handleUpdateProfile}
              className="lg:col-span-5 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center gap-4 border-b border-slate-800 pb-4">
                <img
                  src={currentUser?.avatarUrl || CREATOR_AVATAR_URL}
                  alt="Geliştirici Avatarı"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-xl object-cover border border-slate-700"
                />
                <div>
                  <h3 className="text-base font-bold text-white">
                    {currentUser?.displayName || 'Misafir Geliştirici'}
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                    <span>Seviye {currentUser?.level ?? 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{currentUser?.xp ?? 0} XP</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300">{currentUser?.bloxCoins ?? 500} BP</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="h-52 w-full">
                  <Model3DPreview
                    mode="avatar"
                    primaryColor={avatarJacketColor}
                    accentColor={avatarVisorColor}
                    label="3D BloxAvatar Önizleme"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 bg-[#0B0F17] border border-slate-800 rounded-lg p-3">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-slate-400">Ceket Rengi</span>
                    <div className="flex flex-wrap gap-1.5">
                      {['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#6366F1'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setAvatarJacketColor(hex)}
                          aria-label={`Ceket rengi ${hex}`}
                          className={`w-5 h-5 rounded-md border ${
                            avatarJacketColor === hex ? 'border-white scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-slate-400">Vizör Rengi</span>
                    <div className="flex flex-wrap gap-1.5">
                      {['#38BDF8', '#34D399', '#FBBF24', '#F87171', '#E2E8F0'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setAvatarVisorColor(hex)}
                          aria-label={`Vizör rengi ${hex}`}
                          className={`w-5 h-5 rounded-md border ${
                            avatarVisorColor === hex ? 'border-white scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {profileNotice && (
                <div className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-emerald-300">
                  {profileNotice}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Görünen Ad</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={48}
                  className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Geliştirici Biyografisi</label>
                <textarea
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  maxLength={280}
                  rows={2}
                  className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg"
              >
                Profili Güncelle
              </button>

              {showcaseSlots.length > 0 && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">Profilde Sergilenen Rozetler</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {showcaseSlots.length}/4
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-200">
                    {showcaseSlots.map((badgeId) => {
                      const def = BADGE_CATALOG.find((b) => b.id === badgeId);
                      if (!def) return null;
                      return (
                        <span key={badgeId} className="inline-flex items-center gap-1.5">
                          {renderBadgeEmblem(badgeId)}
                          <span className="font-medium">{def.title}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </form>

            {/* Interactive Rozet Vitrini + Achievement Badges */}
            <div className="lg:col-span-7 bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-5">
              {/* Rozet Vitrini (4 Drag & Drop Slots) */}
              <div className="space-y-3 border-b border-slate-800 pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <h3 className="text-base font-semibold text-white">Rozet Vitrini</h3>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Kazandığınız rozetleri aşağıdaki vitrin yuvalarına sürükleyip bırakarak profilinizde sergileyin veya sıralayın.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {showcaseSlots.length}/4 yuva dolu
                    </span>
                    {showcaseSlots.length > 0 && (
                      <button
                        type="button"
                        onClick={() => persistShowcaseBadges([], 'Rozet Vitrini temizlendi.')}
                        className="text-xs text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        Vitrini Temizle
                      </button>
                    )}
                  </div>
                </div>

                {showcaseNotice && (
                  <div className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-blue-300">
                    {showcaseNotice}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const badgeId = showcaseSlots[slotIdx];
                    const badgeDef = badgeId
                      ? BADGE_CATALOG.find((b) => b.id === badgeId)
                      : null;
                    const isOver = hoverSlotIndex === slotIdx;

                    if (badgeDef) {
                      return (
                        <div
                          key={`slot-${slotIdx}`}
                          draggable
                          onDragStart={(e) => handleSlotDragStart(e, badgeDef.id, slotIdx)}
                          onDragEnd={() => {
                            setDragPayload(null);
                            setHoverSlotIndex(null);
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (hoverSlotIndex !== slotIdx) setHoverSlotIndex(slotIdx);
                          }}
                          onDragLeave={() => {
                            if (hoverSlotIndex === slotIdx) setHoverSlotIndex(null);
                          }}
                          onDrop={(e) => handleSlotDrop(e, slotIdx)}
                          className={`p-3 rounded-lg border transition-colors cursor-grab active:cursor-grabbing flex flex-col justify-between gap-2.5 min-h-[116px] ${
                            isOver
                              ? 'bg-blue-950/35 border-blue-400'
                              : 'bg-[#0B0F17] border-blue-500/60 hover:border-blue-400'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="w-8 h-8 rounded-lg bg-[#131926] border border-slate-700 flex items-center justify-center shrink-0">
                              {renderBadgeEmblem(badgeDef.id)}
                            </div>
                            <div className="flex items-center gap-1">
                              <GripVertical className="w-3.5 h-3.5 text-slate-500" />
                              <button
                                type="button"
                                onClick={() => handleRemoveShowcaseSlot(badgeDef.id)}
                                aria-label={`${badgeDef.title} rozetini vitrinden kaldır`}
                                className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-0.5">
                            <div className="text-xs font-semibold text-white leading-snug">
                              {badgeDef.title}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {badgeDef.category} · <span className="font-mono tabular-nums">Yuva {slotIdx + 1}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                            <button
                              type="button"
                              disabled={slotIdx === 0}
                              onClick={() => handleMoveShowcaseSlot(slotIdx, -1)}
                              aria-label="Sola taşı"
                              className="p-1 text-slate-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-[11px] font-mono tabular-nums text-emerald-400">
                              +{badgeDef.xpReward} XP
                            </span>
                            <button
                              type="button"
                              disabled={slotIdx === showcaseSlots.length - 1}
                              onClick={() => handleMoveShowcaseSlot(slotIdx, 1)}
                              aria-label="Sağa taşı"
                              className="p-1 text-slate-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={`slot-empty-${slotIdx}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (hoverSlotIndex !== slotIdx) setHoverSlotIndex(slotIdx);
                        }}
                        onDragLeave={() => {
                          if (hoverSlotIndex === slotIdx) setHoverSlotIndex(null);
                        }}
                        onDrop={(e) => handleSlotDrop(e, slotIdx)}
                        className={`p-3 rounded-lg border border-dashed transition-colors flex flex-col items-center justify-center text-center gap-1.5 min-h-[116px] ${
                          isOver
                            ? 'bg-blue-950/35 border-blue-400 text-blue-200'
                            : 'bg-[#0B0F17]/50 border-slate-700 text-slate-500'
                        }`}
                      >
                        <Trophy className="w-4 h-4 opacity-60" />
                        <span className="text-xs font-medium text-slate-300">
                          Yuva {slotIdx + 1}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Rozeti buraya bırakın
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Earned & Locked Badges Catalog */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-white">Başarı Rozetleri</h3>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {currentUser?.badges.length ?? 0}/{BADGE_CATALOG.length} kazanıldı
                  </span>
                </div>

                {!currentUser && (
                  <p className="text-xs text-amber-300 bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2">
                    Rozet kazanmak ve Rozet Vitrinini profilinize kaydetmek için Google hesabınızla giriş yapın.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {BADGE_CATALOG.map((badge) => {
                    const earned = Boolean(currentUser?.badges.includes(badge.id));
                    const inShowcase = showcaseSlots.includes(badge.id);
                    return (
                      <div
                        key={badge.id}
                        draggable={earned}
                        onDragStart={(e) => {
                          if (!earned) {
                            e.preventDefault();
                            return;
                          }
                          handleCatalogDragStart(e, badge.id);
                        }}
                        onDragEnd={() => {
                          setDragPayload(null);
                          setHoverSlotIndex(null);
                        }}
                        className={`p-3.5 rounded-lg border space-y-2 transition-colors ${
                          earned
                            ? 'bg-[#0B0F17] border-blue-500/50 hover:border-blue-400 cursor-grab active:cursor-grabbing'
                            : 'bg-[#0B0F17]/50 border-slate-800 opacity-70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            {earned && <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                            {renderBadgeEmblem(badge.id)}
                            <span className="font-semibold text-white">{badge.title}</span>
                          </div>
                          <span className={earned ? 'text-emerald-400 font-medium shrink-0' : 'text-slate-500 shrink-0'}>
                            {earned ? 'Kazanıldı' : `+${badge.xpReward} XP`}
                          </span>
                        </div>

                        <p className="text-xs text-slate-400 leading-relaxed">{badge.description}</p>

                        <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                          <span>
                            {badge.category} · <span className="font-mono tabular-nums">+{badge.xpReward} XP</span>
                          </span>
                          {earned && (
                            inShowcase ? (
                              <button
                                type="button"
                                onClick={() => handleRemoveShowcaseSlot(badge.id)}
                                className="text-blue-400 hover:text-rose-400 font-medium transition-colors whitespace-nowrap shrink-0"
                              >
                                Vitrinden Çıkar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleQuickAddToShowcase(badge.id)}
                                className="text-blue-400 hover:text-blue-300 font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                              >
                                <Plus className="w-3 h-3" />
                                Vitrine Ekle
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Moderation Center */}
          <div className="bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <h3 className="text-base font-semibold text-white">
                  Moderasyon ve Topluluk Güvenliği Merkezi
                </h3>
              </div>
              <span className="text-xs text-slate-400">
                {isAdmin ? 'Yetkili Moderatör Görünümü' : 'Kişisel Bildirim Geçmişi'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={manualReportType}
                onChange={(e) =>
                  setManualReportType(e.target.value as 'game' | 'chat' | 'trade' | 'user')
                }
                className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="game">Oyun İhlali</option>
                <option value="chat">Sohbet İhlali</option>
                <option value="trade">Takas Şüphesi</option>
                <option value="user">Kullanıcı Davranışı</option>
              </select>
              <input
                type="text"
                value={manualReportTarget}
                onChange={(e) => setManualReportTarget(e.target.value)}
                placeholder="Hedef ID (ör. game_123)"
                className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono"
              />
              <input
                type="text"
                value={manualReportReason}
                onChange={(e) => setManualReportReason(e.target.value)}
                placeholder="İhlal açıklaması..."
                className="bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!currentUser) {
                    onRequireAuth();
                    return;
                  }
                  const cleanTarget = manualReportTarget.trim().replace(/[^a-zA-Z0-9_-]/g, '');
                  if (!cleanTarget || manualReportReason.trim().length < 3) return;
                  await onReportTarget(manualReportType, cleanTarget, manualReportReason.trim());
                  setManualReportTarget('');
                  setManualReportReason('');
                }}
                className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg"
              >
                Bildirim Oluştur
              </button>
            </div>

            {reports.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Açık veya geçmiş moderasyon bildirimi bulunmuyor.
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {reports.map((rep) => (
                  <div key={rep.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white uppercase">{rep.targetType}</span>
                        <span className="font-mono text-slate-400">{rep.targetId}</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span
                          className={
                            rep.status === 'resolved'
                              ? 'text-emerald-400'
                              : rep.status === 'dismissed'
                                ? 'text-slate-400'
                                : 'text-amber-400'
                          }
                        >
                          {rep.status === 'resolved'
                            ? 'Çözüldü'
                            : rep.status === 'dismissed'
                              ? 'Reddedildi'
                              : 'İnceleniyor'}
                        </span>
                      </div>
                      <p className="text-slate-300">{rep.reason}</p>
                    </div>

                    {isAdmin && rep.status === 'open' && (
                      <div className="flex items-center gap-2">
                        {(rep.targetType === 'game' || rep.targetType === 'chat') && (
                          <button
                            type="button"
                            onClick={() => handleModerateReport(rep, 'resolved', true)}
                            className="px-2.5 py-1.5 bg-rose-700 hover:bg-rose-600 text-white rounded-lg"
                          >
                            İçeriği Karantinaya Al
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleModerateReport(rep, 'resolved', false)}
                          className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg"
                        >
                          Çözümle
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModerateReport(rep, 'dismissed', false)}
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                        >
                          Reddet
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
