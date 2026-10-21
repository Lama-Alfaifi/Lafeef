import { addDoc, collection, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { listDocs } from "@/lib/firebase/helpers";
import type { Category } from "@/types";

export async function listCategories(): Promise<Category[]> {
  const items = await listDocs<Category>(collection(db, "categories"));
  return items.sort((a, b) => a.name.localeCompare(b.name));
}
export const createCategory = (name: string) => addDoc(collection(db, "categories"), { name: name.trim(), createdAt: Date.now() });
export const renameCategory = (id: string, name: string) => updateDoc(doc(db, "categories", id), { name: name.trim() });
export const deleteCategory = (id: string) => deleteDoc(doc(db, "categories", id));
