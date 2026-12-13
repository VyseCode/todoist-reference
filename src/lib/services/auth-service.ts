import { Types } from "mongoose";
import { connectDB } from "../db";
import { User } from "@/models/User";
import { KarmaEvent } from "@/models/KarmaEvent";
import { hashPassword, verifyPassword } from "../auth";
import { badRequest, conflict, unauthorized } from "../errors";
import { computeStreak, karmaLevelFor } from "../domain/karma";
import type { PublicUser } from "../domain/types";

type UserLean = {
  _id: Types.ObjectId;
  name: string;
  email: string;
  color: string;
  theme: "light" | "dark";
  karmaPoints: number;
  createdAt: Date;
};

export async function toPublicUser(u: UserLean): Promise<PublicUser> {
  await connectDB();
  const days = await KarmaEvent.distinct("day", { userId: u._id }).lean<string[]>();
  const { level, next, progress } = karmaLevelFor(u.karmaPoints);
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    color: u.color,
    theme: u.theme,
    karmaPoints: u.karmaPoints,
    karmaLevel: level.name,
    karmaNext: next?.name ?? null,
    karmaProgress: progress,
    streak: computeStreak(days),
    createdAt: new Date(u.createdAt).toISOString(),
  };
}

export async function registerUser(name: string, email: string, password: string) {
  await connectDB();
  const existing = await User.findOne({ email }).select("_id").lean();
  if (existing) throw conflict("An account with this email already exists");
  const passwordHash = await hashPassword(password);
  const user = await User.create({ name, email, passwordHash });
  return toPublicUser(user.toObject() as UserLean);
}

export async function loginUser(email: string, password: string) {
  await connectDB();
  const user = await User.findOne({ email }).select("+passwordHash").lean<UserLean & { passwordHash: string }>();
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw unauthorized("Invalid email or password");
  }
  return toPublicUser(user);
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  await connectDB();
  const user = await User.findById(id).lean<UserLean | null>();
  if (!user) return null;
  return toPublicUser(user);
}

export async function updateMe(id: string, patch: { name?: string; theme?: "light" | "dark"; color?: string }) {
  await connectDB();
  const user = await User.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean<UserLean | null>();
  if (!user) throw unauthorized();
  return toPublicUser(user);
}

export { badRequest };
