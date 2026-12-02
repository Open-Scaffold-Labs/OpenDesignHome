// Input schemas for every write route. All objects are .strict(): unknown keys are rejected.
import { z } from 'zod';
import { dollarsToCents } from './money.js';

const short = (n = 255) => z.string().trim().min(1).max(n);
const text = z.string().max(20000);
const id = z.coerce.number().int().positive();
const nullableId = id.nullable();

// Dollar amounts at the API edge -> integer cents (null/absent preserved).
export const money = z
  .union([z.number(), z.string()])
  .transform((v, ctx) => {
    try {
      return dollarsToCents(v);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Invalid amount' });
      return z.NEVER;
    }
  });

export const registerBody = z.object({
  username: short(100),
  password: z.string().min(1).max(200),
  displayName: short(200).optional(),
}).strict();

export const loginBody = z.object({
  username: short(100),
  password: z.string().min(1).max(200),
}).strict();

export const challengeCreateBody = z.object({
  title: short(255),
  description: text.optional().nullable(),
  room_type: short(100),
  difficulty: short(20).optional().nullable(),
  theme: short(255).optional().nullable(),
  ends_at: z.coerce.date(),
}).strict();

export const designCreateBody = z.object({
  title: short(255).optional().nullable(),
  challenge_id: id,
  design_data: z.record(z.string(), z.unknown()),
}).strict();

export const designPatchBody = z.object({
  title: short(255).optional(),
  design_data: z.record(z.string(), z.unknown()).optional(),
}).strict();

export const voteBody = z.object({
  design_id: id,
  stars: z.coerce.number().int().min(1).max(5),
}).strict();

export const profilePatchBody = z.object({
  display_name: short(100).optional(),
  bio: text.optional(),
  avatar_url: z.string().max(2000).optional(),
  favorite_style: short(100).optional(),
}).strict();

export const vendorBody = z.object({
  vendorCode: short(50).optional().nullable(),
  name: short(255),
  type: short(50).optional(),
  website: z.string().max(2000).optional().nullable(),
  email: z.string().max(255).optional().nullable(),
  phone: z.string().max(50).optional().nullable(),
  status: short(20).optional(),
  notes: text.optional().nullable(),
}).strict();
export const vendorPatchBody = vendorBody.partial().strict();

export const productBody = z.object({
  name: short(255),
  category: short(100).optional().nullable(),
  subcategory: short(100).optional().nullable(),
  description: text.optional().nullable(),
  imageUrl: z.string().max(2000).optional().nullable(),
  basePrice: money.optional().nullable(),
  retailPrice: money.optional().nullable(),
  vendorId: nullableId.optional(),
  leadTime: short(100).optional().nullable(),
  status: short(20).optional(),
}).strict();
export const productPatchBody = productBody.partial().strict();

export const productCodesBody = z.object({
  codes: z.array(short(100)).min(1).max(500),
}).strict();

export const productManualBody = z.object({
  name: short(255),
  furnitureType: short(100).optional().nullable(),
  vendorId: nullableId.optional(),
  category: short(100).optional().nullable(),
  widthInches: z.coerce.number().nonnegative().optional().nullable(),
  depthInches: z.coerce.number().nonnegative().optional().nullable(),
  heightInches: z.coerce.number().nonnegative().optional().nullable(),
  colorHex: z.string().max(7).optional().nullable(),
  materialName: short(255).optional().nullable(),
  basePrice: money.optional().nullable(),
  description: text.optional().nullable(),
  imageUrl: z.string().max(2000).optional().nullable(),
}).strict();

export const productImportUrlBody = z.object({
  url: z.string().url().max(2000),
  projectId: nullableId.optional(),
  floorPlanId: nullableId.optional(),
}).strict();

export const selectionBody = z.object({
  projectId: id,
  productId: nullableId.optional(),
  room: short(100).optional().nullable(),
  quantity: z.coerce.number().int().positive().optional(),
  selectedPrice: money.optional().nullable(),
  specStatus: short(30).optional(),
  notes: text.optional().nullable(),
}).strict();
export const selectionPatchBody = z.object({
  room: short(100).optional(),
  quantity: z.coerce.number().int().positive().optional(),
  selectedPrice: money.optional().nullable(),
  specStatus: short(30).optional(),
  notes: text.optional(),
}).strict();

export const sampleBody = z.object({
  name: short(255),
  material: short(255).optional().nullable(),
  finish: short(255).optional().nullable(),
  colorHex: z.string().max(7).optional().nullable(),
  productId: nullableId.optional(),
  imageUrl: z.string().max(2000).optional().nullable(),
}).strict();
export const samplePatchBody = z.object({
  name: short(255).optional(),
  material: short(255).optional(),
  finish: short(255).optional(),
}).strict();

export const favoriteToggleBody = z.object({
  productId: id,
  scope: z.literal('personal').optional(),
}).strict();

export const thumbnailBody = z.object({ width: z.coerce.number().int().min(16).max(2000).optional() }).strict();
// Routes that take no body (DELETE, analyze): any key is rejected.
export const emptyBody = z.object({}).strict();
export const analyzeBody = emptyBody;
export const approvalEmailBody = z.object({
  productName: short(255),
  productId: nullableId.optional(),
  clientName: short(255).optional(),
  recipientEmail: z.string().email().max(255),
  approvalLink: z.string().url().max(2000).optional(),
}).strict();

export const floorPlanCreateBody = z.object({
  projectId: nullableId.optional(),
  name: short(255),
  room: short(100).optional().nullable(),
  canvasData: z.union([z.record(z.string(), z.unknown()), z.string()]).optional(),
  width: z.coerce.number().positive().max(100000).optional(),
  height: z.coerce.number().positive().max(100000).optional(),
}).strict();
export const floorPlanUpdateBody = z.object({
  name: short(255).optional(),
  room: short(100).optional(),
  canvasData: z.union([z.record(z.string(), z.unknown()), z.string()]).optional(),
  width: z.coerce.number().positive().max(100000).optional(),
  height: z.coerce.number().positive().max(100000).optional(),
}).strict();
export const floorPlanImportBody = z.object({
  floorPlanId: id,
  name: short(255).optional(),
  roomHeight: z.coerce.number().positive().max(1000).optional(),
}).strict();
export const floorPlanPreviewBody = z.object({ floorPlanId: id }).strict();
export const processImagesBody = z.object({
  imageUrl: z.string().url().max(2000),
  maxWidth: z.coerce.number().int().min(16).max(4000).optional(),
}).strict();

// Express middleware factory: validates and replaces req.body, or answers 400.
export const body = (schema) => (req, res, next) => {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid request body',
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  req.body = parsed.data;
  next();
};

// Positive integer path/query id, or null.
export const intId = (v) => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
