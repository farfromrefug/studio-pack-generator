/**
 * Navigation of a pack as the Lunii does it : the stage nodes are the screens (image + audio),
 * the action nodes are lists of stages the wheel goes through.
 */
export type Transition = { actionNode: string; optionIndex: number };

export type Stage = {
  uuid: string;
  name: string;
  image: string | null;
  audio: string | null;
  okTransition: Transition | null;
  homeTransition: Transition | null;
  squareOne: boolean;
  controlSettings: {
    wheel: boolean;
    ok: boolean;
    home: boolean;
    pause: boolean;
    autoplay: boolean;
  };
};

export type ActionNode = { id: string; name: string; options: string[] };

export type Story = {
  uuid: string;
  title: string;
  description?: string;
  version?: number;
  podcast?: boolean;
  audiobook?: boolean;
  stageNodes: Stage[];
  actionNodes: ActionNode[];
};

/** `via` : the action node (and the option) the stage was reached from, the wheel moves in it */
export type Position = { stage: string; via: Transition | null };

export function parseStory(json: string): Story {
  const story = JSON.parse(json) as Story;
  if (!Array.isArray(story.stageNodes) || !Array.isArray(story.actionNodes)) {
    throw new Error("Not a Studio story.json");
  }
  return story;
}

export function getStage(story: Story, position: Position): Stage {
  const stage = story.stageNodes.find((s) => s.uuid === position.stage);
  if (!stage) throw new Error(`Unknown stage ${position.stage}`);
  return stage;
}

export function startPosition(story: Story): Position {
  const start = story.stageNodes.find((s) => s.squareOne) ?? story.stageNodes[0];
  return { stage: start.uuid, via: null };
}

function follow(
  story: Story,
  transition: Transition | null,
  random: () => number,
): Position | null {
  if (!transition) return null;
  const action = story.actionNodes.find((a) => a.id === transition.actionNode);
  if (!action || !action.options.length) return null;
  // a negative index is a random option
  const index = transition.optionIndex >= 0
    ? transition.optionIndex % action.options.length
    : Math.floor(random() * action.options.length);
  return { stage: action.options[index], via: { actionNode: action.id, optionIndex: index } };
}

export function ok(story: Story, position: Position, random = Math.random): Position | null {
  const stage = getStage(story, position);
  return stage.controlSettings.ok ? follow(story, stage.okTransition, random) : null;
}

export function home(story: Story, position: Position, random = Math.random): Position | null {
  const stage = getStage(story, position);
  return stage.controlSettings.home ? follow(story, stage.homeTransition, random) : null;
}

/** Called at the end of the audio of the stage */
export function audioEnded(
  story: Story,
  position: Position,
  random = Math.random,
): Position | null {
  const stage = getStage(story, position);
  return stage.controlSettings.autoplay ? follow(story, stage.okTransition, random) : null;
}

export function wheel(story: Story, position: Position, direction: 1 | -1): Position | null {
  const stage = getStage(story, position);
  if (!stage.controlSettings.wheel || !position.via) return null;
  const action = story.actionNodes.find((a) => a.id === position.via!.actionNode);
  if (!action || action.options.length < 2) return null;
  const count = action.options.length;
  const index = (position.via.optionIndex + direction + count) % count;
  return { stage: action.options[index], via: { actionNode: action.id, optionIndex: index } };
}

/** "2/4" : where the wheel is in the list of the action node */
export function wheelIndicator(story: Story, position: Position): string | null {
  if (!position.via) return null;
  const action = story.actionNodes.find((a) => a.id === position.via!.actionNode);
  if (!action || action.options.length < 2) return null;
  return `${position.via.optionIndex + 1}/${action.options.length}`;
}
