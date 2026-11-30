import { BadgeDefinition, CloudAsset, GameProject, GameScore, SceneBlock } from '../types';

export const CREATOR_AVATAR_URL = '/src/assets/images/avatar_creator_studio_1796047636329.jpg';

export const GENRE_THUMBNAILS: Record<string, string> = {
  Obby: '/src/assets/images/game_obby_sky_1796047634618.jpg',
  Tycoon: '/src/assets/images/game_cyber_tycoon_1796047635269.jpg',
  Arena: '/src/assets/images/game_medieval_arena_1796047635634.jpg',
  Simülasyon: '/src/assets/images/game_space_colony_1796047635969.jpg',
  'Rol Yapma': '/src/assets/images/game_medieval_arena_1796047635634.jpg',
};

export const BADGE_CATALOG: BadgeDefinition[] = [
  {
    id: 'first_world',
    title: 'İlk Dünya Mimarı',
    description: '3D Stüdyo içinde ilk oyununu tasarlayıp toplulukla paylaştı.',
    xpReward: 250,
    category: 'Üretim',
  },
  {
    id: 'community_voter',
    title: 'Topluluk Seçicisi',
    description: 'Topluluk oyunlarına oy verdi veya geliştirme önerisi sundu.',
    xpReward: 120,
    category: 'Topluluk',
  },
  {
    id: 'trusted_trader',
    title: 'Güvenilir Tüccar',
    description: 'İki aşamalı güvenli takas işlemini başarıyla tamamladı.',
    xpReward: 300,
    category: 'Ticaret',
  },
  {
    id: 'social_explorer',
    title: 'Sosyal Kaşif',
    description: 'Oyun içi sohbete katıldı veya arkadaşlık ağı kurdu.',
    xpReward: 150,
    category: 'Topluluk',
  },
  {
    id: 'cloud_optimizer',
    title: 'Bulut Optimizatörü',
    description: 'SHA-256 tekilleştirme ve Draco LOD sıkıştırma ile sunucu maliyetini düşürdü.',
    xpReward: 200,
    category: 'Üretim',
  },
  {
    id: 'crypto_guardian',
    title: 'Kriptolu Kasa',
    description: 'Tüm kullanıcı verileri için AES-256-GCM şifreli yedekleme oluşturdu.',
    xpReward: 220,
    category: 'Güvenlik',
  },
];

export const DEFAULT_STUDIO_BLOCKS: SceneBlock[] = [
  { id: 'b1', kind: 'spawn', x: 0, y: 0.2, z: 8, sx: 3, sy: 0.4, sz: 3, rotY: 0, color: '#3B82F6' },
  { id: 'b2', kind: 'platform', x: 0, y: 0.5, z: 2, sx: 4, sy: 1, sz: 4, rotY: 0, color: '#334155' },
  { id: 'b3', kind: 'boost', x: 0, y: 1.15, z: 2, sx: 2, sy: 0.3, sz: 2, rotY: 0, color: '#10B981' },
  { id: 'b4', kind: 'platform', x: 0, y: 2.2, z: -4, sx: 4.5, sy: 1, sz: 4.5, rotY: 0, color: '#475569' },
  { id: 'b5', kind: 'obstacle', x: 0, y: 3.1, z: -4, sx: 3.6, sy: 0.8, sz: 0.8, rotY: 0, color: '#EF4444' },
  { id: 'b6', kind: 'platform', x: 5, y: 3.4, z: -8, sx: 4, sy: 1, sz: 4, rotY: 0, color: '#334155' },
  { id: 'b7', kind: 'crystal', x: 5, y: 4.5, z: -8, sx: 1.2, sy: 2, sz: 1.2, rotY: 0, color: '#38BDF8' },
  { id: 'b8', kind: 'tree', x: -6, y: 0, z: 4, sx: 1.4, sy: 3.6, sz: 1.4, rotY: 0.3, color: '#22C55E' },
  { id: 'b9', kind: 'tower', x: 8, y: 0, z: 6, sx: 2.6, sy: 6, sz: 2.6, rotY: 0, color: '#64748B' },
];

export const SHOWCASE_GAMES: GameProject[] = [
  {
    id: 'showcase_sky_obby',
    creatorId: 'studio_architect',
    creatorName: 'KuzeyMimar',
    title: 'Bulut Adaları Parkuru',
    description:
      'Yüksek irtifa adaları arasında hızlandırıcı pedler ve hareketli engellerle dolu çok katmanlı 3D parkur deneyimi.',
    genre: 'Obby',
    visibility: 'published',
    thumbnailUrl: '/src/assets/images/game_obby_sky_1796047634618.jpg',
    votesCount: 148,
    playsCount: 2840,
    version: 3,
    blocks: DEFAULT_STUDIO_BLOCKS,
  },
  {
    id: 'showcase_cyber_tycoon',
    creatorId: 'studio_architect',
    creatorName: 'DemirAtölye',
    title: 'Otomasyon Fabrikası Tycoon',
    description:
      'Konveyör hatları kurun, kaynak kristallerini işleyin ve enerji verimliliğini artırarak üretim imparatorluğunuzu büyütün.',
    genre: 'Tycoon',
    visibility: 'published',
    thumbnailUrl: '/src/assets/images/game_cyber_tycoon_1796047635269.jpg',
    votesCount: 112,
    playsCount: 1960,
    version: 2,
    blocks: [
      { id: 't1', kind: 'spawn', x: 0, y: 0.2, z: 10, sx: 3, sy: 0.4, sz: 3, rotY: 0, color: '#F59E0B' },
      { id: 't2', kind: 'platform', x: 0, y: 0.5, z: 2, sx: 10, sy: 1, sz: 8, rotY: 0, color: '#1E293B' },
      { id: 't3', kind: 'tower', x: -3.5, y: 1, z: 1, sx: 2.4, sy: 5, sz: 2.4, rotY: 0, color: '#475569' },
      { id: 't4', kind: 'tower', x: 3.5, y: 1, z: 1, sx: 2.4, sy: 5, sz: 2.4, rotY: 0, color: '#475569' },
      { id: 't5', kind: 'crystal', x: 0, y: 1.8, z: 0, sx: 1.5, sy: 2.2, sz: 1.5, rotY: 0, color: '#F59E0B' },
      { id: 't6', kind: 'boost', x: 0, y: 1.15, z: 4, sx: 2.2, sy: 0.3, sz: 2.2, rotY: 0, color: '#10B981' },
    ],
  },
  {
    id: 'showcase_medieval_arena',
    creatorId: 'studio_architect',
    creatorName: 'KaleSavunucusu',
    title: 'Taş Kale Kuşatma Arenası',
    description:
      'Ortaçağ surları içinde stratejik kuleler kurun, takım arkadaşlarınızla bölge kontrolü sağlayın ve arena skoruna liderlik edin.',
    genre: 'Arena',
    visibility: 'published',
    thumbnailUrl: '/src/assets/images/game_medieval_arena_1796047635634.jpg',
    votesCount: 94,
    playsCount: 1520,
    version: 4,
    blocks: [
      { id: 'm1', kind: 'spawn', x: 0, y: 0.2, z: 10, sx: 3, sy: 0.4, sz: 3, rotY: 0, color: '#3B82F6' },
      { id: 'm2', kind: 'tower', x: -7, y: 0, z: -6, sx: 3, sy: 7, sz: 3, rotY: 0, color: '#64748B' },
      { id: 'm3', kind: 'tower', x: 7, y: 0, z: -6, sx: 3, sy: 7, sz: 3, rotY: 0, color: '#64748B' },
      { id: 'm4', kind: 'platform', x: 0, y: 1.2, z: -6, sx: 11, sy: 2.4, sz: 2.5, rotY: 0, color: '#475569' },
      { id: 'm5', kind: 'crystal', x: 0, y: 3, z: -6, sx: 1.4, sy: 2, sz: 1.4, rotY: 0, color: '#EF4444' },
      { id: 'm6', kind: 'tree', x: -9, y: 0, z: 3, sx: 1.6, sy: 4, sz: 1.6, rotY: 0.5, color: '#16A34A' },
    ],
  },
  {
    id: 'showcase_space_colony',
    creatorId: 'studio_architect',
    creatorName: 'AyKolonisi',
    title: 'Krater Üssü Simülasyonu',
    description:
      'Düşük yerçekimli ay yüzeyinde güneş panelleri, kubbe modülleri ve keşif araçlarıyla sürdürülebilir bir koloni inşa edin.',
    genre: 'Simülasyon',
    visibility: 'published',
    thumbnailUrl: '/src/assets/images/game_space_colony_1796047635969.jpg',
    votesCount: 83,
    playsCount: 1310,
    version: 2,
    blocks: [
      { id: 's1', kind: 'spawn', x: 0, y: 0.2, z: 9, sx: 3, sy: 0.4, sz: 3, rotY: 0, color: '#38BDF8' },
      { id: 's2', kind: 'platform', x: 0, y: 0.4, z: 0, sx: 8, sy: 0.8, sz: 8, rotY: 0, color: '#334155' },
      { id: 's3', kind: 'crystal', x: -2.5, y: 1.5, z: -2, sx: 1.4, sy: 2.2, sz: 1.4, rotY: 0, color: '#38BDF8' },
      { id: 's4', kind: 'crystal', x: 2.5, y: 1.5, z: -2, sx: 1.4, sy: 2.2, sz: 1.4, rotY: 0, color: '#38BDF8' },
      { id: 's5', kind: 'tower', x: 0, y: 0.8, z: -5, sx: 2.8, sy: 6, sz: 2.8, rotY: 0, color: '#94A3B8' },
    ],
  },
];

export const INITIAL_SHARED_CLOUD_ASSETS: CloudAsset[] = [
  {
    id: 'asset_std_stud_tile',
    ownerId: 'studio_architect',
    name: 'Modüler Çivili Zemin Paketi',
    assetType: 'mesh',
    sha256Hash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    rawSizeKb: 4200,
    compressedSizeKb: 672,
    compressionTier: 'Ultra Sıkıştırılmış',
    dedupRefs: 42,
    isPublic: true,
  },
  {
    id: 'asset_pbr_basalt_atlas',
    ownerId: 'studio_architect',
    name: 'Bazalt ve Metal PBR Doku Atlası',
    assetType: 'texture',
    sha256Hash: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
    rawSizeKb: 8400,
    compressedSizeKb: 3192,
    compressionTier: 'Draco LOD-1',
    dedupRefs: 19,
    isPublic: true,
  },
  {
    id: 'asset_crystal_beacon_prefab',
    ownerId: 'studio_architect',
    name: 'Enerji Kristali Prefabrik Seti',
    assetType: 'prefab',
    sha256Hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    rawSizeKb: 2600,
    compressedSizeKb: 416,
    compressionTier: 'Ultra Sıkıştırılmış',
    dedupRefs: 27,
    isPublic: true,
  },
];

export const TRADEABLE_ITEM_PRESETS = [
  { name: 'Altın Stüdyo Çekici', value: 450 },
  { name: 'Turkuaz Kristal Taç', value: 820 },
  { name: 'Hızlandırıcı Bot Modülü', value: 300 },
  { name: 'Nadir Üretici Rozet Çerçevesi', value: 1200 },
  { name: '250 BloxPuan Kuponu', value: 250 },
];

export const SHOWCASE_LEADERBOARDS: Record<string, GameScore[]> = {
  showcase_sky_obby: [
    { id: 'sc_1', gameId: 'showcase_sky_obby', playerId: 'top_p1', playerName: 'BulutAtlayıcı', score: 4850, crystalsCollected: 12, clearTimeSec: 42 },
    { id: 'sc_2', gameId: 'showcase_sky_obby', playerId: 'top_p2', playerName: 'KuzeyMimar', score: 4320, crystalsCollected: 11, clearTimeSec: 49 },
    { id: 'sc_3', gameId: 'showcase_sky_obby', playerId: 'top_p3', playerName: 'RüzgarKoşucu', score: 3910, crystalsCollected: 10, clearTimeSec: 55 },
    { id: 'sc_4', gameId: 'showcase_sky_obby', playerId: 'top_p4', playerName: 'PikselliUsta', score: 3450, crystalsCollected: 9, clearTimeSec: 63 },
    { id: 'sc_5', gameId: 'showcase_sky_obby', playerId: 'top_p5', playerName: 'BlokGezgini', score: 2980, crystalsCollected: 8, clearTimeSec: 71 },
  ],
  showcase_cyber_tycoon: [
    { id: 'sc_6', gameId: 'showcase_cyber_tycoon', playerId: 'top_p6', playerName: 'DemirAtölye', score: 7420, crystalsCollected: 16, clearTimeSec: 84 },
    { id: 'sc_7', gameId: 'showcase_cyber_tycoon', playerId: 'top_p7', playerName: 'EnerjiMühendisi', score: 6890, crystalsCollected: 15, clearTimeSec: 92 },
    { id: 'sc_8', gameId: 'showcase_cyber_tycoon', playerId: 'top_p8', playerName: 'KonveyörPro', score: 6140, crystalsCollected: 13, clearTimeSec: 105 },
    { id: 'sc_9', gameId: 'showcase_cyber_tycoon', playerId: 'top_p9', playerName: 'KristalRafineri', score: 5400, crystalsCollected: 11, clearTimeSec: 118 },
  ],
  showcase_medieval_arena: [
    { id: 'sc_10', gameId: 'showcase_medieval_arena', playerId: 'top_p10', playerName: 'KaleSavunucusu', score: 5620, crystalsCollected: 14, clearTimeSec: 68 },
    { id: 'sc_11', gameId: 'showcase_medieval_arena', playerId: 'top_p11', playerName: 'ZırhlıŞövalye', score: 5180, crystalsCollected: 12, clearTimeSec: 74 },
    { id: 'sc_12', gameId: 'showcase_medieval_arena', playerId: 'top_p12', playerName: 'OkçuKule', score: 4650, crystalsCollected: 11, clearTimeSec: 82 },
    { id: 'sc_13', gameId: 'showcase_medieval_arena', playerId: 'top_p13', playerName: 'SurMuhafızı', score: 4120, crystalsCollected: 9, clearTimeSec: 95 },
  ],
  showcase_space_colony: [
    { id: 'sc_14', gameId: 'showcase_space_colony', playerId: 'top_p14', playerName: 'AyKolonisi', score: 6290, crystalsCollected: 15, clearTimeSec: 76 },
    { id: 'sc_15', gameId: 'showcase_space_colony', playerId: 'top_p15', playerName: 'YörüngePilotu', score: 5740, crystalsCollected: 13, clearTimeSec: 88 },
    { id: 'sc_16', gameId: 'showcase_space_colony', playerId: 'top_p16', playerName: 'KraterKaşifi', score: 5010, crystalsCollected: 11, clearTimeSec: 94 },
    { id: 'sc_17', gameId: 'showcase_space_colony', playerId: 'top_p17', playerName: 'GüneşPaneli', score: 4480, crystalsCollected: 10, clearTimeSec: 109 },
  ],
};
