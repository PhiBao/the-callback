import { usePath } from "./router";
import { StageDoorPage } from "./pages/StageDoorPage";
import { CallPage } from "./pages/CallPage";
import { PlaybillPage } from "./pages/PlaybillPage";
import { ProofPage } from "./pages/ProofPage";

export function App() {
  const path = usePath();

  if (path === "/call") return <CallPage />;
  if (path.startsWith("/p/")) return <PlaybillPage />;
  if (path === "/proof") return <ProofPage />;
  return <StageDoorPage />;
}
