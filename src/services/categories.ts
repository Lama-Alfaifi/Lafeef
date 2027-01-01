import { addDoc, collection, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { collectDocs, listDocsPage } from "@/lib/firebase/helpers";
import type { PageRequest } from "@/lib/pagination";
import type { Category } from "@/types";
import { categorySchema } from "@/lib/data/schemas";

export const listCategoriesPage = (req: PageRequest = {}) =>
  listDocsPage<Category>(collection(db, "categories"), "categories", [{ field: "name" }], req);
export const listCategories = () =>
  collectDocs<Category>(collection(db, "categories"), "categories", [{ field: "name" }]);
export const createCategory = (name: string) => {
  const data = { name: name.trim(), createdAt: Date.now() };
  categorySchema.parse({ id: "new", ...data });
  return addDoc(collection(db, "categories"), data);
};
export const renameCategory = (id: string, name: string) => {
  categorySchema.pick({ name: true }).parse({ name: name.trim() });
  return updateDoc(doc(db, "categories", id), { name: name.trim() });
};
export const deleteCategory = (id: string) => deleteDoc(doc(db, "categories", id));
