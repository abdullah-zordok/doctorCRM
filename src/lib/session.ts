import { createContext, use } from "react";
import type { Me } from "../../shared/types.js";

export const SessionContext = createContext<Me | null>(null);

export function useSession() {
  const me = use(SessionContext);
  if (!me) throw new Error("signed-in pages only");
  return { ...me, isDoctor: me.user.role === "doctor" };
}
