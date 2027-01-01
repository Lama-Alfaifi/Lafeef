"use client";

import { useEffect, useState } from "react";
import { subscribeUnreadCount } from "@/services/notifications";

/** Live unread-notification count for the shell badge; 0 on error/signed-out. */
export function useUnreadCount(uid: string | undefined): number {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!uid) { setUnread(0); return; }
    return subscribeUnreadCount(uid, setUnread, () => setUnread(0));
  }, [uid]);
  return unread;
}
