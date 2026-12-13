import mongoose from "mongoose";
import { env } from "./env";

type Cache = { promise: Promise<typeof mongoose> | null };
const globalCache = globalThis as unknown as { __donezoMongoose?: Cache };
const cache: Cache = (globalCache.__donezoMongoose ??= { promise: null });

export async function connectDB(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!cache.promise) {
    cache.promise = mongoose.connect(env().MONGODB_URI, {
      maxPoolSize: 20,
      bufferCommands: false,
    });
  }
  try {
    return await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
}
