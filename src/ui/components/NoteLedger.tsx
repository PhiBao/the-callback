import type { PublicPlaybillNote } from "../../api/playbill";
import { DIRECTION_BY_ID, TARGET_LINES, type DirectionId, type TargetLineId } from "../../call/script";

function sceneLabel(sceneId: string): string {
  if (sceneId === "scene-1") return "Scene 1 — The Bench";
  if (sceneId === "scene-2") return "Scene 2 — The Customer";
  if (sceneId === "scene-3") return "Scene 3 — The Last Watch";
  return "Reprise";
}

export function NoteLedger({ notes }: { notes: PublicPlaybillNote[] }) {
  if (!notes.length) {
    return (
      <div className="ledger-empty">
        <p className="eyebrow">Director&apos;s notes · applied</p>
        <h2 className="section-title section-title--small">No notes yet.</h2>
        <p>
          Call the stage door and give Julian one direction. Softer, slower, angrier, warmer, more
          tired, or where to pause.
        </p>
      </div>
    );
  }

  return (
    <div className="ledger">
      <div className="ledger__head">
        <p className="eyebrow">Director&apos;s notes · applied</p>
        <h2 className="section-title section-title--small">The notes you gave</h2>
      </div>
      <ol className="ledger__list">
        {notes.map((note, index) => {
          const direction = DIRECTION_BY_ID[note.direction as DirectionId];
          const baseLine = TARGET_LINES[note.targetLineId as TargetLineId] || "";
          return (
            <li className="note-row" key={note.id}>
              <div className="note-row__top">
                <span className="note-row__number">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <p className="note-row__scene">{sceneLabel(note.sceneId)}</p>
                  <p className="note-row__raw">&ldquo;{note.rawText}&rdquo;</p>
                </div>
                <span className={`note-row__status${note.appliedText ? " note-row__status--applied" : ""}`}>
                  {note.appliedText ? "Applied" : "Waiting"}
                </span>
              </div>
              <div className="note-row__grid">
                <div>
                  <p className="note-row__label">Before</p>
                  <p className="note-row__line">{baseLine}</p>
                </div>
                <div className="note-row__arrow" aria-hidden="true">
                  →
                </div>
                <div>
                  <p className="note-row__label">
                    After{" "}
                    <span className="note-row__tag">
                      {note.audioTag} · {direction?.label || note.direction}
                    </span>
                  </p>
                  <p className="note-row__line note-row__line--after">
                    {note.appliedText || "Waiting for the next call."}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
