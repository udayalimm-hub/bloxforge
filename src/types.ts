export type GameGenre = 'Obby' | 'Tycoon' | 'Arena' | 'Simülasyon' | 'Rol Yapma';
export type GameVisibility = 'published' | 'draft' | 'quarantined';
export type PlatformName = 'Web' | 'PC Studio' | 'Mobil' | 'Konsol';
export type CompressionTier = 'Ham' | 'Draco LOD-1' | 'Ultra Sıkıştırılmış';
export type BlockKind =
  | 'platform'
  | 'spawn'
  | 'boost'
  | 'obstacle'
  | 'crystal'
  | 'tower'
  | 'tree'
  | 'ramp';

export interface SceneBlock {
  id: string;
  kind: BlockKind;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  color: string;
}

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  category: 'Üretim' | 'Topluluk' | 'Ticaret' | 'Güvenlik';
}

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  level: number;
  xp: number;
  bloxCoins: number;
  badges: string[];
  showcaseBadges?: string[];
  syncRevision: number;
  activePlatform: PlatformName;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateVault {
  uid: string;
  email: string;
  backupFingerprint: string;
  linkedPlatforms: PlatformName[];
  updatedAt?: unknown;
}

export interface GameProject {
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  description: string;
  genre: GameGenre;
  visibility: GameVisibility;
  thumbnailUrl: string;
  votesCount: number;
  playsCount: number;
  blocks: SceneBlock[];
  version: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ImprovementProposal {
  id: string;
  gameId: string;
  authorId: string;
  authorName: string;
  title: string;
  details: string;
  status: 'open' | 'accepted' | 'rejected';
  upvotes: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  isModerated: boolean;
  createdAt?: unknown;
}

export interface Friendship {
  id: string;
  requesterId: string;
  requesterName: string;
  recipientId: string;
  recipientName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TradeOffer {
  id: string;
  senderId: string;
  senderName: string;
  receiverId: string;
  receiverName: string;
  offeredItemName: string;
  offeredValue: number;
  requestedItemName: string;
  requestedValue: number;
  senderConfirmed: boolean;
  receiverConfirmed: boolean;
  status: 'pending' | 'locked' | 'completed' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  targetType: 'game' | 'chat' | 'trade' | 'user';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CloudAsset {
  id: string;
  ownerId: string;
  name: string;
  assetType: 'mesh' | 'texture' | 'audio' | 'prefab';
  sha256Hash: string;
  rawSizeKb: number;
  compressedSizeKb: number;
  compressionTier: CompressionTier;
  dedupRefs: number;
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EncryptedBackup {
  id: string;
  ownerId: string;
  label: string;
  algorithm: 'AES-256-GCM+PBKDF2';
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  checksum: string;
  createdAt?: unknown;
}

export interface SyncCheckpoint {
  id: string;
  ownerId: string;
  platform: PlatformName;
  revision: number;
  stateDigest: string;
  status: 'synced' | 'pending' | 'conflict';
  updatedAt?: unknown;
}

export interface GameScore {
  id: string;
  gameId: string;
  playerId: string;
  playerName: string;
  score: number;
  crystalsCollected: number;
  clearTimeSec: number;
  updatedAt?: unknown;
}
