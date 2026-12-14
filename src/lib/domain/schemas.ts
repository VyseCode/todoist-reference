import { z } from "zod";
import { MAX_REMINDER_OFFSET_MINUTES, MAX_REMINDERS_PER_TASK } from "./reminders";

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

export const registerSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(8).max(128),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(1).max(128),
  })
  .strict();

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    theme: z.enum(["light", "dark"]).optional(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const recurrenceSchema = z
  .object({
    freq: z.enum(["daily", "weekly", "monthly", "custom"]),
    interval: z.number().int().min(1).max(365).default(1),
    weekday: z.number().int().min(0).max(6).optional(),
  })
  .strict();

export const createProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#246fe0"),
  })
  .strict();

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const createSectionSchema = z
  .object({ name: z.string().trim().min(1).max(80) })
  .strict();

export const updateSectionSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    order: z.number().int().min(0).max(10000).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const addMemberSchema = z
  .object({ email: z.string().trim().toLowerCase().email().max(254) })
  .strict();

export const createLabelSchema = z
  .object({
    name: z.string().trim().toLowerCase().min(1).max(40),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#808080"),
  })
  .strict();

export const updateLabelSchema = z
  .object({
    name: z.string().trim().toLowerCase().min(1).max(40).optional(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

/** Simulated reminder offsets (issue #1): 0–3 unique values, 0..7 days before due. */
export const reminderOffsetsSchema = z
  .array(z.number().int().min(0).max(MAX_REMINDER_OFFSET_MINUTES))
  .max(MAX_REMINDERS_PER_TASK)
  .refine((v) => new Set(v).size === v.length, { message: "Reminder offsets must be unique" });

export const createTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(500),
    description: z.string().max(5000).default(""),
    projectId: objectId.nullable().optional(),
    sectionId: objectId.nullable().optional(),
    parentId: objectId.nullable().optional(),
    priority: z.number().int().min(1).max(4).default(4),
    dueAt: z.string().datetime().nullable().optional(),
    reminderOffsetsMinutes: reminderOffsetsSchema.optional(),
    recurrence: recurrenceSchema.nullable().optional(),
    labelIds: z.array(objectId).max(20).default([]),
    labelNames: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(20).optional(),
    assigneeId: objectId.nullable().optional(),
  })
  .strict();

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(500).optional(),
    description: z.string().max(5000).optional(),
    projectId: objectId.nullable().optional(),
    sectionId: objectId.nullable().optional(),
    priority: z.number().int().min(1).max(4).optional(),
    dueAt: z.string().datetime().nullable().optional(),
    reminderOffsetsMinutes: reminderOffsetsSchema.optional(),
    recurrence: recurrenceSchema.nullable().optional(),
    labelIds: z.array(objectId).max(20).optional(),
    assigneeId: objectId.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const snoozeNotificationSchema = z
  .object({ window: z.enum(["1h", "tomorrow9am"]) })
  .strict();

export const createCommentSchema = z
  .object({ body: z.string().trim().min(1).max(2000) })
  .strict();

export const rescheduleSchema = z
  .object({ dueAt: z.string().datetime() })
  .strict();

export const parseSchema = z.object({ text: z.string().trim().min(1).max(500) }).strict();

export const focusStartSchema = z
  .object({
    taskId: objectId.nullable().optional(),
    plannedMinutes: z.number().int().min(1).max(240).default(25),
  })
  .strict();

export const focusCompleteSchema = z
  .object({ actualMinutes: z.number().int().min(0).max(480) })
  .strict();
