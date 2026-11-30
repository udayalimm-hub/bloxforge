import React, { useEffect, useState } from 'react';
import { doc, increment, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Layers, RotateCcw, Save, UploadCloud } from 'lucide-react';
import { DEFAULT_STUDIO_BLOCKS, GENRE_THUMBNAILS } from '../data/seedCatalog';
import { computeSyncDigest, enqueueOfflineMutation } from '../lib/cryptoSync';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { GameGenre, GameProject, GameVisibility, SceneBlock, UserPublicProfile } from '../types';
import { Studio3DCanvas } from './Studio3DCanvas';

interface StudioWorkspaceViewProps {
  currentUser: UserPublicProfile | null;
  editingGame: GameProject | null;
  onClearEditing: () => void;
  onUnlockBadge: (badgeId: string) => void;
  onRequireAuth: () => void;
}

const GENRE_OPTIONS: GameGenre[] = ['Obby', 'Tycoon', 'Arena', 'Simülasyon', 'Rol Yapma'];

export const StudioWorkspaceView: React.FC<StudioWorkspaceViewProps> = ({
  currentUser,
  editingGame,
  onClearEditing,
  onUnlockBadge,
  onRequireAuth,
}) => {
  const [title, setTitle] = useState('Yeni 3D Parkur Dünyası');
  const [description, setDescription] = useState(
    'Oyuncuların hızlandırıcı pedlerle zıplayıp kristalleri topladığı 3D dünya.',
  );
  const [genre, setGenre] = useState<GameGenre>('Obby');
  const [visibility, setVisibility] = useState<GameVisibility>('published');
  const [blocks, setBlocks] = useState<SceneBlock[]>(DEFAULT_STUDIO_BLOCKS);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isOwnExistingGame =
    editingGame && !editingGame.id.startsWith('showcase_') && editingGame.creatorId === currentUser?.uid;

  useEffect(() => {
    if (editingGame) {
      setTitle(
        editingGame.creatorId === currentUser?.uid && !editingGame.id.startsWith('showcase_')
          ? editingGame.title
          : `${editingGame.title} (Geliştirilmiş)`,
      );
      setDescription(editingGame.description);
      setGenre(editingGame.genre);
      setVisibility('published');
      setBlocks(editingGame.blocks.length > 0 ? editingGame.blocks : DEFAULT_STUDIO_BLOCKS);
      setFeedback(
        editingGame.creatorId !== currentUser?.uid
          ? `"${editingGame.title}" şablonu stüdyoya aktarıldı. Düzenleyip kendi oyununuz olarak yayınlayabilirsiniz.`
          : null,
      );
    }
  }, [editingGame, currentUser?.uid]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (title.trim().length < 3 || description.trim().length < 5) {
      setFeedback('Oyun başlığı en az 3, açıklama en az 5 karakter olmalıdır.');
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const targetId = isOwnExistingGame && editingGame
        ? editingGame.id
        : `game_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const thumbnailUrl = GENRE_THUMBNAILS[genre] || GENRE_THUMBNAILS.Obby;
      const cleanBlocks = blocks.slice(0, 120).map((b) => ({
        id: b.id,
        kind: b.kind,
        x: Number(b.x.toFixed(2)),
        y: Number(b.y.toFixed(2)),
        z: Number(b.z.toFixed(2)),
        sx: Number(b.sx.toFixed(2)),
        sy: Number(b.sy.toFixed(2)),
        sz: Number(b.sz.toFixed(2)),
        rotY: Number(b.rotY.toFixed(3)),
        color: b.color,
      }));

      if (isOwnExistingGame && editingGame) {
        await updateDoc(doc(db, 'games', targetId), {
          title: title.trim(),
          description: description.trim(),
          genre,
          visibility: visibility === 'quarantined' ? 'draft' : visibility,
          thumbnailUrl,
          blocks: cleanBlocks,
          version: editingGame.version + 1,
          updatedAt: serverTimestamp(),
        });
        setFeedback(`"${title.trim()}" (Sürüm ${editingGame.version + 1}) güncellendi.`);
      } else {
        await setDoc(doc(db, 'games', targetId), {
          id: targetId,
          creatorId: currentUser.uid,
          creatorName: currentUser.displayName,
          title: title.trim(),
          description: description.trim(),
          genre,
          visibility: visibility === 'quarantined' ? 'published' : visibility,
          thumbnailUrl,
          votesCount: 0,
          playsCount: 0,
          blocks: cleanBlocks,
          version: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`"${title.trim()}" başarıyla toplulukla paylaşıldı!`);
        onUnlockBadge('first_world');
      }

      // Cross-platform sync checkpoint update
      const digest = await computeSyncDigest({ targetId, count: cleanBlocks.length, title });
      const checkpointId = `${currentUser.uid}_Web`;
      await setDoc(
        doc(db, 'sync_checkpoints', checkpointId),
        {
          id: checkpointId,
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
        xp: increment(50),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      await enqueueOfflineMutation({
        id: `mut_${Date.now()}`,
        platform: 'Web',
        action: 'Oyun Kaydetme',
        payloadSummary: title.trim(),
        timestamp: Date.now(),
      });
      handleFirestoreError(err, OperationType.WRITE, 'games');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">3D Oyun Stüdyosu</h2>
          <p className="text-xs text-slate-400 mt-1">
            3B parçalar yerleştirin, avatarınızla canlı test edin ve dünyanızı tek tıkla yayınlayın.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {editingGame && (
            <button
              type="button"
              onClick={() => {
                onClearEditing();
                setTitle('Yeni 3D Parkur Dünyası');
                setBlocks(DEFAULT_STUDIO_BLOCKS);
              }}
              className="px-3 py-2 text-xs font-medium bg-[#131926] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg transition-colors"
            >
              Yeni Proje Başlat
            </button>
          )}
          <button
            type="button"
            onClick={() => setBlocks(DEFAULT_STUDIO_BLOCKS)}
            className="px-3 py-2 text-xs font-medium bg-[#131926] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Şablonu Sıfırla
          </button>
        </div>
      </div>

      {/* Main 3D Studio Viewport */}
      <Studio3DCanvas blocks={blocks} onChangeBlocks={setBlocks} worldTitle={title} />

      {/* Publish & Metadata Panel below the viewport */}
      <form
        onSubmit={handlePublish}
        className="bg-[#131926] border border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-400" />
            <h3 className="text-base font-semibold text-white">Yayınlama ve Dünya Yapılandırması</h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {blocks.length}/120 Maksimum Blok
          </span>
        </div>

        {feedback && (
          <div className="bg-[#0B0F17] border border-slate-700 rounded-lg px-4 py-2.5 text-xs text-emerald-300">
            {feedback}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Oyun Başlığı</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              required
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Kategori</label>
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value as GameGenre)}
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {GENRE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Görünürlük</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as GameVisibility)}
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              <option value="published">Herkese Açık (Keşfet)</option>
              <option value="draft">Taslak (Sadece Ben)</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">Oyun Açıklaması</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            rows={2}
            required
            className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-slate-400">
            Kaydettiğinizde değişiklikler bulut senkronizasyonuna ve platformlar arası revizyon geçmişine işlenir.
          </span>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
          >
            {isOwnExistingGame ? <Save className="w-4 h-4" /> : <UploadCloud className="w-4 h-4" />}
            {saving
              ? 'Kaydediliyor...'
              : isOwnExistingGame
                ? 'Değişiklikleri Yayınla'
                : 'Dünyayı Toplulukla Paylaş'}
          </button>
        </div>
      </form>
    </div>
  );
};
