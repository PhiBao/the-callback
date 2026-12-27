import { CallPanel } from "../components/CallPanel";
import { Footer } from "../components/Footer";
import { Masthead } from "../components/Masthead";

export function CallPage() {
  return (
    <div className="stage-page">
      <main className="playbill playbill--narrow">
        <Masthead compact rightLabel="Stage door · Browser call" />
        <CallPanel />
        <Footer repoUrl="https://github.com/PhiBao/the-callback" />
      </main>
    </div>
  );
}
