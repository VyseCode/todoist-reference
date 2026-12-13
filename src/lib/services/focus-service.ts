import { Types } from "mongoose";
import { connectDB } from "../db";
import { FocusSession } from "@/models/FocusSession";
import { KarmaEvent } from "@/models/KarmaEvent";
import { User } from "@/models/User";
import { conflict, notFound } from "../errors";
import { publish } from "../events";
import { dayKey } from "../domain/karma";
import { getOwnedTask } from "./task-service";

export interface FocusDTO {
  id: string;
  taskId: string | null;
  taskTitle: string | null;
  plannedMinutes: number;
  actualMinutes: number;
  status: string;
  startedAt: string;
  endedAt: string | null;
}

export async function startFocus(userId: string, taskId: string | null, plannedMinutes: number): Promise<FocusDTO> {
  await connectDB();
  let taskTitle: string | null = null;
  if (taskId) {
    const task = await getOwnedTask(userId, taskId);
    taskTitle = task.title;
  }
  const active = await FocusSession.findOne({ userId, status: "active" }).select("_id").lean();
  if (active) throw conflict("A focus session is already active");
  const session = await FocusSession.create({ userId, taskId, plannedMinutes, status: "active" });
  publish({ type: "focus.started", entity: "focus", entityId: String(session._id), actorId: userId, occurredAt: new Date().toISOString() });
  return {
    id: String(session._id),
    taskId: taskId ?? null,
    taskTitle,
    plannedMinutes: session.plannedMinutes,
    actualMinutes: 0,
    status: session.status,
    startedAt: new Date(session.startedAt).toISOString(),
    endedAt: null,
  };
}

export async function completeFocus(userId: string, sessionId: string, actualMinutes: number) {
  await connectDB();
  const session = await FocusSession.findOne({ _id: sessionId, userId }).lean<{ _id: Types.ObjectId; taskId: Types.ObjectId | null; status: string } | null>();
  if (!session) throw notFound("Focus session not found");
  if (session.status !== "active") throw conflict("Focus session is not active");
  const now = new Date();
  await FocusSession.findByIdAndUpdate(sessionId, { $set: { status: "completed", actualMinutes, endedAt: now } });
  const points = Math.max(1, Math.round(actualMinutes / 5));
  await KarmaEvent.create({ userId, taskId: session.taskId, points, reason: "focus", day: dayKey(now) });
  await User.findByIdAndUpdate(userId, { $inc: { karmaPoints: points } });
  publish({ type: "focus.completed", entity: "focus", entityId: sessionId, actorId: userId, occurredAt: now.toISOString(), payload: { points } });
  return { id: sessionId, pointsAwarded: points, actualMinutes };
}

export async function abandonFocus(userId: string, sessionId: string) {
  await connectDB();
  const session = await FocusSession.findOne({ _id: sessionId, userId }).lean<{ status: string } | null>();
  if (!session) throw notFound("Focus session not found");
  if (session.status !== "active") throw conflict("Focus session is not active");
  await FocusSession.findByIdAndUpdate(sessionId, { $set: { status: "abandoned", endedAt: new Date() } });
  return { id: sessionId };
}

export async function getActiveFocus(userId: string): Promise<FocusDTO | null> {
  await connectDB();
  const session = await FocusSession.findOne({ userId, status: "active" }).sort({ startedAt: -1 }).lean<{ _id: Types.ObjectId; taskId: Types.ObjectId | null; plannedMinutes: number; startedAt: Date } | null>();
  if (!session) return null;
  let taskTitle: string | null = null;
  if (session.taskId) {
    const task = await getOwnedTask(userId, String(session.taskId)).catch(() => null);
    taskTitle = task?.title ?? null;
  }
  return {
    id: String(session._id),
    taskId: session.taskId ? String(session.taskId) : null,
    taskTitle,
    plannedMinutes: session.plannedMinutes,
    actualMinutes: 0,
    status: "active",
    startedAt: new Date(session.startedAt).toISOString(),
    endedAt: null,
  };
}
