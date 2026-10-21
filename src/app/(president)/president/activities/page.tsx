"use client";

import { ClubGate } from "@/components/features/ClubGate";
import { ItemsManager } from "@/components/features/ItemsManager";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function Page() {
  const { user } = useAuth();
  return <ClubGate>{(club) => <ItemsManager kind="activity" clubId={club.id} uid={user!.uid} />}</ClubGate>;
}
