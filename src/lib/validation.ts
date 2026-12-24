import { z } from 'zod';

export const idSchema = z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/);
export const pairingCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(6)
  .max(8)
  .regex(/^[A-Z0-9]+$/, 'Pairing code must contain only letters and numbers.');

export const childProfileFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(60),
  age: z.coerce.number().int().min(4, 'Age must be between 4 and 14.').max(14, 'Age must be between 4 and 14.'),
  avatarKey: z.enum(['panda', 'fox', 'owl', 'astronaut', 'hiker', 'spark']),
  interests: z.array(z.string().max(40)).max(8),
  deviceName: z.string().trim().max(80).default('Android Phone'),
  managementMode: z.enum(['UNMANAGED_MONITORING', 'MANAGED_DEVICE_OWNER']).default('UNMANAGED_MONITORING'),
  dailyScreenLimitMins: z.coerce.number().int().min(15).max(480).default(90),
  consentGranted: z.boolean().refine((val) => val === true, {
    message: 'Parental consent is required before adding a child profile.',
  }),
});

export const policyFormSchema = z.object({
  dailyScreenLimitMins: z.coerce.number().int().min(15).max(480),
  bedtimeStart: z.string().regex(/^\d{2}:\d{2}$/),
  bedtimeEnd: z.string().regex(/^\d{2}:\d{2}$/),
  studyScheduleEnabled: z.boolean(),
  studyStart: z.string().regex(/^\d{2}:\d{2}$/),
  studyEnd: z.string().regex(/^\d{2}:\d{2}$/),
  allowedApps: z.array(z.string().max(60)).max(20),
  restrictedApps: z.array(z.string().max(60)).max(20),
  emergencyExceptionActive: z.boolean(),
  paused: z.boolean(),
  continuousUsageLimitMins: z.coerce.number().int().min(5).max(180).optional(),
  breakIntervalMins: z.coerce.number().int().min(5).max(60).optional(),
  cooldownMins: z.coerce.number().int().min(5).max(120).optional(),
  permittedStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  permittedEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  overlayInterruptionEnabled: z.boolean().optional(),
  monitoredPackages: z.array(z.string().max(120)).max(30).optional(),
  deviceOwnerSuspendEnabled: z.boolean().optional(),
});

export const submissionFormSchema = z.object({
  proofNote: z.string().trim().max(500),
});

export const missionFormSchema = z.object({
  title: z.string().trim().min(2).max(100),
  category: z.enum([
    'Reading',
    'Creativity',
    'Fitness',
    'Outdoor play',
    'Learning',
    'Family activities',
    'Nature',
    'Personal responsibility',
  ]),
  ageGroups: z.array(z.enum(['LITTLE_EXPLORERS', 'ADVENTURE_SEEKERS', 'CHALLENGE_MASTERS'])).min(1).max(3),
  description: z.string().trim().min(5).max(400),
  voicePrompt: z.string().trim().max(240),
  rewardCoins: z.coerce.number().int().min(5).max(500),
  estimatedMinutes: z.coerce.number().int().min(5).max(180),
  proofType: z.enum(['PHOTO', 'PARENT_CONFIRM', 'REFLECTION']),
  difficulty: z.enum(['EASY', 'MEDIUM', 'CHALLENGE']),
  active: z.boolean(),
});

export const productFormSchema = z.object({
  name: z.string().trim().min(2, 'Gift name is required.').max(100),
  description: z.string().trim().min(5, 'Add a short gift description.').max(800),
  category: z.string().trim().min(2).max(60),
  ageSuitability: z.array(z.enum(['LITTLE_EXPLORERS', 'ADVENTURE_SEEKERS', 'CHALLENGE_MASTERS'])).min(1).max(3),
  priceCoins: z.coerce.number().int().min(10).max(10000),
  stockQuantity: z.coerce.number().int().min(0).max(10000),
  imageUrl: z.string().trim().max(500),
  imageUrls: z.array(z.string().trim().max(500)).max(6).default([]),
  artworkKey: z.string().trim().max(40),
  rewardType: z.enum(['PHYSICAL', 'EXPERIENCE', 'VOUCHER']).default('PHYSICAL'),
  fulfillmentDetails: z.string().trim().max(400).default(''),
  redemptionConditions: z.string().trim().max(400).default(''),
  expiryDate: z.string().trim().max(10).default(''),
  voucherProvider: z.string().trim().max(100).default(''),
  featured: z.boolean().default(false),
  active: z.boolean(),
});

export const subscriptionPlanSchema = z.object({
  planId: z.enum(['EXPLORER_FREE', 'FAMILY_PLUS', 'FAMILY_PRO']),
  planName: z.string().trim().min(2).max(60),
  audience: z.string().trim().min(2).max(120),
  monthlyPriceUsd: z.coerce.number().min(0).max(999),
  monthlyCoinAllowance: z.coerce.number().int().min(0).max(20000),
  maxChildren: z.coerce.number().int().min(1).max(20),
  monthlyEarningLimit: z.coerce.number().int().min(50).max(50000),
  monthlyRedemptionLimit: z.coerce.number().int().min(50).max(50000),
  reportingLevel: z.enum(['BASIC', 'STANDARD', 'ADVANCED']),
  premiumMissionsEnabled: z.boolean(),
  highlights: z.array(z.string().trim().min(2).max(140)).min(1).max(8),
  active: z.boolean(),
});

export const supportTicketSchema = z.object({
  subject: z.string().trim().min(3, 'Enter a short subject.').max(120),
  message: z.string().trim().min(5, 'Describe your issue.').max(600),
});

export const assignedTaskFormSchema = z.object({
  title: z.string().trim().min(2, 'Enter a task title.').max(100),
  category: z.enum([
    'Reading',
    'Creativity',
    'Fitness',
    'Outdoor play',
    'Learning',
    'Family activities',
    'Nature',
    'Personal responsibility',
  ]),
  description: z.string().trim().min(4, 'Add a short instruction for your child.').max(400),
  voicePrompt: z.string().trim().max(240).optional(),
  rewardCoins: z.coerce.number().int().min(5, 'Minimum 5 coins.').max(500, 'Maximum 500 coins.'),
  estimatedMinutes: z.coerce.number().int().min(5).max(180),
  proofType: z.enum(['PHOTO', 'PARENT_CONFIRM', 'REFLECTION']),
  dueDate: z.string().trim().max(10),
  priority: z.enum(['NORMAL', 'TODAY', 'PRIORITY']),
  parentNote: z.string().trim().max(240),
});
