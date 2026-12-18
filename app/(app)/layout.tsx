import { ConnectionRestorer } from "@/components/setup/ConnectionRestorer";
import { AppShell } from "@/components/shell/AppShell";
import { RunProvider } from "@/components/shell/RunProvider";

export default function AuthedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // RunProvider owns synthesis / generation / push, so they keep running
    // while the person moves around the app.
    <RunProvider>
      <ConnectionRestorer />
      <AppShell>{children}</AppShell>
    </RunProvider>
  );
}
