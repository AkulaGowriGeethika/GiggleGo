import { Timestamp } from 'firebase/firestore';

export type UserRole = 'PARENT' | 'CHILD' | 'ADMIN';

export type AgeGroup = 'LITTLE_EXPLORERS' | 'ADVENTURE_SEEKERS' | 'CHALLENGE_MASTERS';

export type MissionCategory =
  | 'Reading'
  | 'Creativity'
  | 'Fitness'
  | 'Outdoor play'
  | 'Learning'
  | 'Family activities'
  | 'Nature'
  | 'Personal responsibility';

export const MISSION_CATEGORIES: MissionCategory[] = [
  'Reading',
  'Creativity',
  'Fitness',
  'Outdoor play',
  'Learning',
  'Family activities',
  'Nature',
  'Personal responsibility',
];

export type GiftCategory =
  | 'Toys & Games'
  | 'Books & Stationery'
  | 'Creative Kits'
  | 'Sports & Outdoor'
  | 'Gaming & Entertainment'
  | 'Adventure & Experiences'
  | 'Learning Experiences'
  | 'Family Experiences'
  | 'Special Surprises';

export const GIFT_CATEGORIES: GiftCategory[] = [
  'Toys & Games',
  'Books & Stationery',
  'Creative Kits',
  'Sports & Outdoor',
  'Gaming & Entertainment',
  'Adventure & Experiences',
  'Learning Experiences',
  'Family Experiences',
  'Special Surprises',
];

export type RewardType = 'PHYSICAL' | 'EXPERIENCE' | 'VOUCHER';

export const REWARD_TYPE_LABELS: Record<RewardType, string> = {
  PHYSICAL: 'Physical gift',
  EXPERIENCE: 'Experience pass',
  VOUCHER: 'Voucher / ticket',
};

export type ProofType = 'PHOTO' | 'PARENT_CONFIRM' | 'REFLECTION';
export type Difficulty = 'EASY' | 'MEDIUM' | 'CHALLENGE';
export type SubmissionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type OrderStatus =
  | 'REQUESTED_BY_CHILD'
  | 'PARENT_APPROVED'
  | 'PARENT_REJECTED'
  | 'PACKING'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'CANCELLED_REFUNDED';

export type ManagementMode = 'UNMANAGED_MONITORING' | 'MANAGED_DEVICE_OWNER';

export type AvatarKey = 'panda' | 'fox' | 'owl' | 'astronaut' | 'hiker' | 'spark';

export type PlanId = 'EXPLORER_FREE' | 'FAMILY_PLUS' | 'FAMILY_PRO';
export type ReportingLevel = 'BASIC' | 'STANDARD' | 'ADVANCED';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'a.geethika1507@gmail.com';

export const GENERATED_ASSETS = {
  mascot: '/src/assets/images/mascot_little_explorer_1798122095008.jpg',
  adventureHero: '/src/assets/images/hero_kids_adventure_1798122096625.jpg',
  giftWatercolor: '/src/assets/images/gift_watercolor_kit_1798122095617.jpg',
  giftRover: '/src/assets/images/gift_lego_rover_1798122096574.jpg',
  giftTelescope: '/src/assets/images/gift_telescope_kids_1798122097883.jpg',
  giftBackpack: '/src/assets/images/gift_adventure_backpack_1798122094987.jpg',
  giftPlushToys: '/src/assets/images/gift_plush_toys_1798127905850.jpg',
  giftStoryBooks: '/src/assets/images/gift_story_books_1798127904698.jpg',
  giftSoccerSports: '/src/assets/images/gift_soccer_sports_1798127905114.jpg',
  giftScienceMuseum: '/src/assets/images/gift_science_museum_1798127907118.jpg',
  giftFamilyPicnic: '/src/assets/images/gift_family_picnic_1798127905354.jpg',
  giftMysteryBox: '/src/assets/images/gift_mystery_box_1798127906186.jpg',
  giftCinemaGaming: '/src/assets/images/gift_cinema_gaming_1798127922231.jpg',
  giftAdventurePark: '/src/assets/images/gift_adventure_park_1798127921915.jpg',
} as const;

export function getAgeGroupFromAge(age: number): AgeGroup {
  if (age <= 6) return 'LITTLE_EXPLORERS';
  if (age <= 10) return 'ADVENTURE_SEEKERS';
  return 'CHALLENGE_MASTERS';
}

export const AGE_GROUP_LABELS: Record<AgeGroup, string> = {
  LITTLE_EXPLORERS: 'Little Explorers (4–6)',
  ADVENTURE_SEEKERS: 'Adventure Seekers (7–10)',
  CHALLENGE_MASTERS: 'Challenge Masters (11–14)',
};

export interface UserAccount {
  uid: string;
  displayName: string;
  role: UserRole;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PairingCode {
  code: string;
  parentId: string;
  childId: string;
  childName: string;
  used: boolean;
  usedByChildUid: string;
  expiresAt?: Timestamp;
  createdAt?: Timestamp;
}

export interface ChildLink {
  childUid: string;
  parentId: string;
  childId: string;
  pairingCode: string;
  pairedAt?: Timestamp;
}

export interface ChildProfile {
  childId: string;
  parentId: string;
  name: string;
  age: number;
  ageGroup: AgeGroup;
  avatarKey: AvatarKey;
  interests: string[];
  pairedChildUid: string;
  deviceName: string;
  managementMode: ManagementMode;
  usageAccessGranted: boolean;
  overlayPermissionGranted?: boolean;
  deviceOwnerEnrolled?: boolean;
  consentGranted: boolean;
  coinBalance: number;
  pendingCoins: number;
  redeemedCoins: number;
  streakDays: number;
  xpPoints: number;
  dailyScreenLimitMins: number;
  paused: boolean;
  pauseReason: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RestrictionPolicy {
  dailyScreenLimitMins: number;
  bedtimeStart: string;
  bedtimeEnd: string;
  studyScheduleEnabled: boolean;
  studyStart: string;
  studyEnd: string;
  allowedApps: string[];
  restrictedApps: string[];
  emergencyExceptionActive: boolean;
  paused: boolean;
  continuousUsageLimitMins?: number;
  breakIntervalMins?: number;
  cooldownMins?: number;
  permittedStart?: string;
  permittedEnd?: string;
  overlayInterruptionEnabled?: boolean;
  monitoredPackages?: string[];
  deviceOwnerSuspendEnabled?: boolean;
  policyVersion: number;
  updatedAt?: Timestamp;
}

export type InterruptionReason =
  | 'DAILY_LIMIT'
  | 'CONTINUOUS_LIMIT'
  | 'OUTSIDE_PERMITTED_HOURS'
  | 'BEDTIME'
  | 'STUDY_TIME'
  | 'MANUAL_PAUSE';

export type InterruptionMode = 'OVERLAY' | 'DEVICE_OWNER_SUSPEND' | 'NOTIFICATION_FALLBACK';

export type InterruptionAction =
  | 'PENDING'
  | 'START_MISSION'
  | 'TAKE_BREAK'
  | 'PLAY_OUTSIDE'
  | 'ASK_PARENT'
  | 'DISMISSED'
  | 'SUSPENDED';

export interface InterruptionEvent {
  eventId: string;
  parentId: string;
  childId: string;
  packageName: string;
  appLabel: string;
  reason: InterruptionReason;
  mode: InterruptionMode;
  actionTaken: InterruptionAction;
  minutesUsed: number;
  cooldownUntilMs: number;
  createdAt?: Timestamp;
}

export interface RecreationalAppPreset {
  packageName: string;
  label: string;
  category: 'Social' | 'Video' | 'Short video' | 'Games';
}

export const RECREATIONAL_APPS_CATALOG: RecreationalAppPreset[] = [
  { packageName: 'com.instagram.android', label: 'Instagram', category: 'Social' },
  { packageName: 'com.google.android.youtube', label: 'YouTube', category: 'Video' },
  { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', category: 'Short video' },
  { packageName: 'com.snapchat.android', label: 'Snapchat', category: 'Social' },
  { packageName: 'com.roblox.client', label: 'Roblox', category: 'Games' },
  { packageName: 'com.mojang.minecraftpe', label: 'Minecraft', category: 'Games' },
  { packageName: 'com.dts.freefireth', label: 'Free Fire', category: 'Games' },
  { packageName: 'com.kiloo.subwaysurf', label: 'Subway Surfers', category: 'Games' },
  { packageName: 'com.supercell.brawlstars', label: 'Brawl Stars', category: 'Games' },
  { packageName: 'com.google.android.apps.youtube.kids', label: 'YouTube Kids', category: 'Video' },
];

export interface UsageLog {
  dateKey: string;
  totalMinutes: number;
  educationalMinutes: number;
  entertainmentMinutes: number;
  offlineMissionMinutes: number;
  updatedAt?: Timestamp;
}

export interface TaskSubmission {
  submissionId: string;
  parentId: string;
  childId: string;
  childName: string;
  childUid: string;
  missionId: string;
  missionTitle: string;
  missionCategory: MissionCategory;
  rewardCoins: number;
  proofType: ProofType;
  proofNote: string;
  hasPhoto: boolean;
  status: SubmissionStatus;
  parentFeedback: string;
  reviewedBy: string;
  reviewedAt?: Timestamp;
  idempotencyKey: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AssignedTaskStatus = 'ASSIGNED' | 'SUBMITTED' | 'APPROVED' | 'CANCELLED';
export type AssignedTaskPriority = 'NORMAL' | 'TODAY' | 'PRIORITY';

export interface AssignedTask {
  assignmentId: string;
  parentId: string;
  childId: string;
  missionId: string;
  title: string;
  category: MissionCategory;
  description: string;
  voicePrompt: string;
  rewardCoins: number;
  estimatedMinutes: number;
  proofType: ProofType;
  dueDate: string;
  priority: AssignedTaskPriority;
  parentNote: string;
  status: AssignedTaskStatus;
  submissionId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ProofPhoto {
  submissionId: string;
  parentId: string;
  childId: string;
  childUid: string;
  mimeType: 'image/jpeg' | 'image/webp';
  dataUrl: string;
  createdAt?: Timestamp;
}

export interface WalletLedgerEntry {
  entryId: string;
  parentId: string;
  childId: string;
  type:
    | 'MISSION_REWARD'
    | 'REDEMPTION_DEBIT'
    | 'REDEMPTION_REFUND'
    | 'PARENT_BONUS'
    | 'SUBSCRIPTION_ALLOWANCE';
  amount: number;
  balanceAfter: number;
  referenceId: string;
  note: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface SubscriptionPlanConfig {
  planId: PlanId;
  planName: string;
  audience: string;
  monthlyPriceUsd: number;
  monthlyCoinAllowance: number;
  maxChildren: number;
  monthlyEarningLimit: number;
  monthlyRedemptionLimit: number;
  reportingLevel: ReportingLevel;
  premiumMissionsEnabled: boolean;
  highlights: string[];
  active: boolean;
  updatedAt?: Timestamp;
}

export interface Subscription {
  parentId: string;
  planId: PlanId;
  planName: string;
  monthlyPriceUsd: number;
  monthlyCoinAllowance: number;
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
  billingProviderStatus: string;
  nextRenewalDate: string;
  maxChildren?: number;
  monthlyEarningLimit?: number;
  monthlyRedemptionLimit?: number;
  allowanceUsed?: number;
  allowanceRemaining?: number;
  cycleStartDate?: string;
  cycleEndDate?: string;
  reportingLevel?: ReportingLevel;
  premiumMissionsEnabled?: boolean;
  updatedAt?: Timestamp;
}

export type CreditTransactionType =
  | 'ALLOWANCE_RESET'
  | 'ALLOWANCE_GRANTED'
  | 'PLAN_CHANGE'
  | 'ALLOWANCE_REVERSAL';

export interface CreditTransaction {
  txId: string;
  parentId: string;
  type: CreditTransactionType;
  amount: number;
  balanceAfter: number;
  planId: PlanId;
  referenceId: string;
  note: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface WishlistItem {
  productId: string;
  parentId: string;
  childId: string;
  createdAt?: Timestamp;
}

export type ParentNotificationKind =
  | 'SUBMISSION'
  | 'REDEMPTION'
  | 'DEVICE'
  | 'SYSTEM'
  | 'SCREEN_TIME'
  | 'SUBSCRIPTION'
  | 'SECURITY';

export interface ParentNotification {
  notificationId: string;
  parentId: string;
  title: string;
  body: string;
  kind: ParentNotificationKind;
  deepLink?: string;
  eventKey?: string;
  lockScreenSummary?: string;
  read: boolean;
  createdAt?: Timestamp;
}

export type ChildNotificationKind =
  | 'MISSION_INVITE'
  | 'MISSION_REMINDER'
  | 'MISSION_APPROVED'
  | 'MISSION_FEEDBACK'
  | 'COINS_EARNED'
  | 'ACHIEVEMENT'
  | 'GIFT_STATUS'
  | 'GIFT_DELIVERY'
  | 'DEVICE_NOTICE';

export interface ChildNotification {
  notificationId: string;
  parentId: string;
  childId: string;
  ageGroup: AgeGroup;
  title: string;
  body: string;
  kind: ChildNotificationKind;
  deepLink: string;
  eventKey: string;
  read: boolean;
  createdAt?: Timestamp;
}

export type AdminNotificationKind =
  | 'NEW_ORDER'
  | 'LOW_INVENTORY'
  | 'FAILED_PAYMENT'
  | 'SUBSCRIPTION_ISSUE'
  | 'DELIVERY_EXCEPTION'
  | 'OPERATIONAL_ALERT';

export interface AdminNotification {
  notificationId: string;
  title: string;
  body: string;
  kind: AdminNotificationKind;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  deepLink: string;
  eventKey: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface DeviceToken {
  tokenId: string;
  uid: string;
  role: UserRole;
  platform: 'ANDROID_KIDS' | 'ANDROID_PARENT' | 'WEB_ADMIN' | 'WEB_PARENT' | 'WEB_KIDS';
  token: string;
  appId: string;
  active: boolean;
  updatedAt?: Timestamp;
  createdAt?: Timestamp;
}

export interface NotificationPreferences {
  uid: string;
  pushEnabled: boolean;
  missionReminders: boolean;
  approvalsAndCoins: boolean;
  giftUpdates: boolean;
  screenTimeAlerts: boolean;
  billingAndSecurity: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  hideSensitiveLockScreen: boolean;
  updatedAt?: Timestamp;
}

export interface Mission {
  missionId: string;
  title: string;
  category: MissionCategory;
  ageGroups: AgeGroup[];
  description: string;
  voicePrompt: string;
  rewardCoins: number;
  estimatedMinutes: number;
  proofType: ProofType;
  difficulty: Difficulty;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Product {
  productId: string;
  name: string;
  description: string;
  category: string;
  ageSuitability: AgeGroup[];
  priceCoins: number;
  stockQuantity: number;
  reservedQuantity: number;
  imageUrl: string;
  artworkKey: string;
  active: boolean;
  imageUrls?: string[];
  rewardType?: RewardType;
  fulfillmentDetails?: string;
  redemptionConditions?: string;
  expiryDate?: string;
  voucherProvider?: string;
  featured?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GiftOrder {
  orderId: string;
  parentId: string;
  childId: string;
  childName: string;
  childUid: string;
  productId: string;
  productName: string;
  priceCoins: number;
  status: OrderStatus;
  parentNote: string;
  courierName: string;
  trackingNumber: string;
  rewardType?: RewardType;
  bookingRef?: string;
  voucherCode?: string;
  billingSource?: 'EARNED_COINS' | 'SUBSCRIPTION_ALLOWANCE';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  logId: string;
  actorUid: string;
  actorRole: UserRole;
  action: string;
  targetPath: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface SupportTicket {
  ticketId: string;
  parentId: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  adminReply: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const SUBSCRIPTION_PLANS: Array<Omit<SubscriptionPlanConfig, 'updatedAt'>> = [
  {
    planId: 'EXPLORER_FREE',
    planName: 'Explorer Free',
    audience: 'For families getting started',
    monthlyPriceUsd: 0,
    monthlyCoinAllowance: 0,
    maxChildren: 1,
    monthlyEarningLimit: 350,
    monthlyRedemptionLimit: 300,
    reportingLevel: 'BASIC',
    premiumMissionsEnabled: false,
    active: true,
    highlights: [
      '1 linked child profile',
      'Full offline mission catalog',
      '350/mo GiggleCoin earning cap',
      '300/mo redemption limit',
      'Basic usage reminders on unmanaged phones',
    ],
  },
  {
    planId: 'FAMILY_PLUS',
    planName: 'Family Plus',
    audience: 'For growing households',
    monthlyPriceUsd: 9.99,
    monthlyCoinAllowance: 150,
    maxChildren: 3,
    monthlyEarningLimit: 1000,
    monthlyRedemptionLimit: 900,
    reportingLevel: 'STANDARD',
    premiumMissionsEnabled: true,
    active: true,
    highlights: [
      'Up to 3 linked children',
      '150 monthly reward allowance (separate wallet)',
      '1,000/mo GiggleCoin earning cap',
      '900/mo redemption limit',
      'Remote Device Owner policy sync & standard reports',
    ],
  },
  {
    planId: 'FAMILY_PRO',
    planName: 'Family Pro',
    audience: 'For multi-device families',
    monthlyPriceUsd: 16.99,
    monthlyCoinAllowance: 350,
    maxChildren: 6,
    monthlyEarningLimit: 2500,
    monthlyRedemptionLimit: 2200,
    reportingLevel: 'ADVANCED',
    premiumMissionsEnabled: true,
    active: true,
    highlights: [
      'Up to 6 linked children',
      '350 monthly reward allowance (separate wallet)',
      '2,500/mo GiggleCoin earning cap',
      '2,200/mo redemption limit',
      'Priority gift dispatch & full offline trend analytics',
    ],
  },
];
