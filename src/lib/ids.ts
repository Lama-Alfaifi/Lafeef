import { z } from "zod";

/** Firestore document ids we create: letters, digits, "_" and "-" only (no "/" that would change the path). */
export const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
export const idSchema = z.string().regex(ID_PATTERN);