import { RoleShell } from "@/components/layout/RoleShell";

export default function PresidentLayout({ children }: { children: React.ReactNode }) {
  return <RoleShell role="president">{children}</RoleShell>;
}
