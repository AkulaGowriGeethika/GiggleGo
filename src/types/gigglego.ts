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

export const BOOTSTRAPPED_ADMIN_EMAIL = 'a.geethika1507@gmail.com';

export const GENERATED_ASSETS = {
  mascot: '/src/assets/images/mascot_little_explorer_1798122095008.jpg',
  adventureHero: '/src/assets/images/hero_kids_adventure_1798122096625.jpg',
  giftWatercolor: '/src/assets/images/gift_watercolor_kit_1798122095617.jpg',
  giftRover: '/src/assets/images/gift_lego_rover_1798122096574.jpg',
  giftTelescope: '/src/assets/images/gift_telescope_kids_1798122097883.jpg',
  giftBackpack: '/src/assets/images/gift_adventure_backpack_1798122094987.jpg',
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
  policyVersion: number;
  updatedAt?: Timestamp;
}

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

export interface Subscription {
  parentId: string;
  planId: 'EXPLORER_FREE' | 'FAMILY_PLUS' | 'FAMILY_PRO';
  planName: string;
  monthlyPriceUsd: number;
  monthlyCoinAllowance: number;
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
  billingProviderStatus: string;
  nextRenewalDate: string;
  updatedAt?: Timestamp;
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

export const SUBSCRIPTION_PLANS: Array<{
  planId: Subscription['planId'];
  planName: string;
  audience: string;
  monthlyPriceUsd: number;
  monthlyCoinAllowance: number;
  maxChildren: number;
  highlights: string[];
}> = [
  {
    planId: 'EXPLORER_FREE',
    planName: 'Explorer Free',
    audience: 'For families getting started',
    monthlyPriceUsd: 0,
    monthlyCoinAllowance: 0,
    maxChildren: 1,
    highlights: [
      '1 linked child profile',
      'Full offline mission catalog',
      'Parent task approval workflow',
      'Basic usage reminders on unmanaged phones',
    ],
  },
  {
    planId: 'FAMILY_PLUS',
    planName: 'Family Plus',
    audience: 'For growing households',
    monthlyPriceUsd: 9.99,
    monthlyCoinAllowance: 100,
    maxChildren: 3,
    highlights: [
      'Up to 3 linked children',
      '100 monthly GiggleCoin allowance',
      'Remote Device Owner policy sync',
      'Private photo evidence archive (90 days)',
    ],
  },
  {
    planId: 'FAMILY_PRO',
    planName: 'Family Pro',
    audience: 'For multi-device families',
    monthlyPriceUsd: 16.99,
    monthlyCoinAllowance: 250,
    maxChildren: 6,
    highlights: [
      'Up to 6 linked children',
      '250 monthly GiggleCoin allowance',
      'Priority gift fulfillment dispatch',
      'Full screen-time and offline trend reports',
    ],
  },
];
