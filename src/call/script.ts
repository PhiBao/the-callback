export type DirectionId =
  | "softer"
  | "slower"
  | "faster"
  | "angrier"
  | "warmer"
  | "tired"
  | "pause";

export type TargetLineId = "refrain" | "final_line";

export interface DirectionDefinition {
  id: DirectionId;
  tag: string;
  label: string;
  prompt: string;
}

export const DIRECTIONS: DirectionDefinition[] = [
  { id: "softer", tag: "[softly]", label: "Softer", prompt: "Play it softer." },
  { id: "slower", tag: "[slowly]", label: "Slower", prompt: "Slow it down." },
  { id: "faster", tag: "[briskly]", label: "Faster", prompt: "Pick up the pace." },
  { id: "angrier", tag: "[angry]", label: "Angrier", prompt: "Play it angrier." },
  { id: "warmer", tag: "[warmly]", label: "Warmer", prompt: "Make it warmer." },
  { id: "tired", tag: "[tired]", label: "Tired", prompt: "Sound more tired." },
  { id: "pause", tag: "[slowly]", label: "Pause", prompt: "A beat before the line starts." },
];

export const DIRECTION_BY_ID: Record<DirectionId, DirectionDefinition> = Object.fromEntries(
  DIRECTIONS.map((direction) => [direction.id, direction]),
) as Record<DirectionId, DirectionDefinition>;

export const TARGET_LINES: Record<TargetLineId, string> = {
  refrain: "A watch doesn't keep time. It keeps what you're waiting for.",
  final_line: "I'm done waiting.",
};

export interface ScriptLine {
  id: string;
  speaker: "elias" | "julian";
  text: string;
  targetLineId?: TargetLineId;
  stageDirection?: string;
}

export interface ScriptScene {
  id: "scene-1" | "scene-2" | "scene-3";
  number: 1 | 2 | 3;
  title: string;
  setting: string;
  lines: ScriptLine[];
}

export const PLAY_META = {
  title: "The Second Hand",
  playwright: "Julian Marsh",
  actor: "Julian Marsh",
  character: "Elias Ward",
  tagline: "A one-man show that gets better every time you call.",
} as const;

export const SCENES: ScriptScene[] = [
  {
    id: "scene-1",
    number: 1,
    title: "The Bench",
    setting: "Ward & Son, a watch repair shop. One lamp. A pocket watch opened on the bench.",
    lines: [
      {
        id: "s1-01",
        speaker: "elias",
        text: "My father taught me that a watch is a small argument with the dark. You wind it, you set it, and for a while the dark loses.",
      },
      {
        id: "s1-02",
        speaker: "elias",
        text: "He had a rule: never fix a watch while the customer is watching. They want to see the magic, he said. What they need is to see the hands move.",
      },
      {
        id: "s1-03",
        speaker: "elias",
        text: "This is the last watch on the bench. A 1954 Zenith. The mainspring is tired. The balance wheel is fine. The case is scratched to hell.",
      },
      {
        id: "s1-04",
        speaker: "elias",
        text: "I can fix anything with a mainspring and patience. That's what I told him. He laughed. He said, Then you'll be fine, Elias. Because patience is the one part we never run out of.",
      },
      { id: "s1-05", speaker: "elias", text: "He was wrong about that." },
      {
        id: "s1-refrain",
        speaker: "elias",
        text: TARGET_LINES.refrain,
        targetLineId: "refrain",
        stageDirection: "He holds the watch up to the light.",
      },
    ],
  },
  {
    id: "scene-2",
    number: 2,
    title: "The Customer",
    setting: "Elias turns to the empty stool beside the bench, speaking to a customer who is not there.",
    lines: [
      {
        id: "s2-01",
        speaker: "elias",
        text: "She came in three days before I closed. She put a watch on the counter. A woman's watch. Small face. Stopped at four seventeen.",
      },
      {
        id: "s2-02",
        speaker: "elias",
        text: "She said, I don't need it fixed. I need to know why it stopped.",
      },
      {
        id: "s2-03",
        speaker: "elias",
        text: "I opened the back. The movement was clean. The spring was wound. Nothing was broken.",
      },
      {
        id: "s2-04",
        speaker: "elias",
        text: "It didn't stop, I said. It was waiting.",
      },
      {
        id: "s2-05",
        speaker: "elias",
        text: "She asked what for. I told her I didn't know.",
      },
      { id: "s2-06", speaker: "elias", text: "She said, Then I'll come back when you do." },
      {
        id: "s2-07",
        speaker: "elias",
        text: "I've been thinking about her watch all week. A watch that stops at four seventeen isn't broken. It's holding a place. It's saying: this is the minute I need you to come back to.",
      },
      {
        id: "s2-08",
        speaker: "elias",
        text: "I don't know what she's waiting for. I don't know what I'm waiting for either.",
      },
      {
        id: "s2-refrain",
        speaker: "elias",
        text: TARGET_LINES.refrain,
        targetLineId: "refrain",
      },
    ],
  },
  {
    id: "scene-3",
    number: 3,
    title: "The Last Watch",
    setting: "Elias stands. He takes the keys from the counter. He looks at the sign: WARD & SON. The lamp is still on.",
    lines: [
      {
        id: "s3-01",
        speaker: "elias",
        text: "The sign says Ward & Son. My father painted the ampersand himself. He said the and was the most important part. A shop is just a room, he said. The and is who you open it for.",
      },
      {
        id: "s3-02",
        speaker: "elias",
        text: "I'm closing the shop tonight. Not because the rent is too high. Not because the watches stopped coming in. Because I've been waiting for him to come back and tell me what to do with it.",
      },
      { id: "s3-03", speaker: "elias", text: "He's not coming back." },
      {
        id: "s3-04",
        speaker: "elias",
        text: "So here's what I'm going to do. I'm going to wind this watch. I'm going to set it to now. And tomorrow morning, I'm going to open the door, put the sign out, and see who comes in.",
      },
      {
        id: "s3-refrain",
        speaker: "elias",
        text: TARGET_LINES.refrain,
        targetLineId: "refrain",
        stageDirection: "He holds the watch to the light.",
      },
      {
        id: "s3-final",
        speaker: "elias",
        text: TARGET_LINES.final_line,
        targetLineId: "final_line",
        stageDirection: "He looks at the empty stool, then at the door. Lights down.",
      },
    ],
  },
];

export const SCENE_BY_ID: Record<ScriptScene["id"], ScriptScene> = Object.fromEntries(
  SCENES.map((scene) => [scene.id, scene]),
) as Record<ScriptScene["id"], ScriptScene>;

export function getScene(sceneId: ScriptScene["id"]): ScriptScene {
  return SCENE_BY_ID[sceneId];
}

export function getSceneByNumber(sceneNumber: 1 | 2 | 3): ScriptScene {
  return SCENES[sceneNumber - 1];
}
