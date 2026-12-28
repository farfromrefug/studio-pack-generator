import { describe, expect, it } from "vitest";
import {
  audioEnded,
  getStage,
  home,
  ok,
  parseStory,
  startPosition,
  type Story,
  wheel,
  wheelIndicator,
} from "./player";

const controls = { wheel: true, ok: true, home: true, pause: false, autoplay: false };
const stage = (uuid: string, extra: Partial<Story["stageNodes"][number]> = {}) => ({
  uuid,
  name: uuid,
  image: null,
  audio: null,
  okTransition: null,
  homeTransition: null,
  squareOne: false,
  controlSettings: controls,
  ...extra,
});

// cover → menu (3 chapters) → chapter story
const story: Story = {
  uuid: "u",
  title: "t",
  stageNodes: [
    stage("cover", {
      squareOne: true,
      okTransition: { actionNode: "a-menu", optionIndex: 0 },
      controlSettings: { ...controls, wheel: false },
    }),
    stage("menu", { okTransition: { actionNode: "a-chapters", optionIndex: 0 } }),
    stage("c1", {
      okTransition: { actionNode: "a-play", optionIndex: 0 },
      homeTransition: { actionNode: "a-menu", optionIndex: 0 },
    }),
    stage("c2", {
      okTransition: { actionNode: "a-play", optionIndex: 0 },
      homeTransition: { actionNode: "a-menu", optionIndex: 0 },
    }),
    stage("c3"),
    stage("play", {
      controlSettings: { ...controls, autoplay: true, wheel: false },
      okTransition: { actionNode: "a-chapters", optionIndex: 1 },
    }),
  ],
  actionNodes: [
    { id: "a-menu", name: "menu", options: ["menu"] },
    { id: "a-chapters", name: "chapters", options: ["c1", "c2", "c3"] },
    { id: "a-play", name: "play", options: ["play"] },
  ],
};

describe("player", () => {
  it("starts on the square one stage", () => {
    expect(startPosition(story)).toEqual({ stage: "cover", via: null });
  });

  it("ok follows the ok transition and remembers where it comes from", () => {
    const menu = ok(story, startPosition(story))!;
    expect(menu).toEqual({ stage: "menu", via: { actionNode: "a-menu", optionIndex: 0 } });
    expect(ok(story, menu)).toEqual({
      stage: "c1",
      via: { actionNode: "a-chapters", optionIndex: 0 },
    });
  });

  it("the wheel moves in the options of the action node, and loops", () => {
    const c1 = { stage: "c1", via: { actionNode: "a-chapters", optionIndex: 0 } };
    expect(wheel(story, c1, 1)!.stage).toBe("c2");
    expect(wheel(story, c1, -1)!.stage).toBe("c3");
    expect(wheelIndicator(story, c1)).toBe("1/3");
  });

  it("the wheel does nothing where it is disabled or without a list", () => {
    expect(wheel(story, startPosition(story), 1)).toBeNull();
    expect(wheel(story, { stage: "play", via: { actionNode: "a-play", optionIndex: 0 } }, 1))
      .toBeNull();
  });

  it("home goes back to the menu", () => {
    const c2 = { stage: "c2", via: { actionNode: "a-chapters", optionIndex: 1 } };
    expect(home(story, c2)!.stage).toBe("menu");
    expect(home(story, startPosition(story))).toBeNull();
  });

  it("the end of an autoplay stage follows the ok transition", () => {
    const play = { stage: "play", via: { actionNode: "a-play", optionIndex: 0 } };
    expect(audioEnded(story, play)).toEqual({
      stage: "c2",
      via: { actionNode: "a-chapters", optionIndex: 1 },
    });
    expect(audioEnded(story, startPosition(story))).toBeNull();
  });

  it("a negative option index is a random one", () => {
    const random: Story = {
      ...story,
      stageNodes: [
        stage("r", { squareOne: true, okTransition: { actionNode: "a-chapters", optionIndex: -1 } }),
        ...story.stageNodes,
      ],
    };
    expect(ok(random, startPosition(random), () => 0.99)!.stage).toBe("c3");
  });

  it("parseStory rejects other json", () => {
    expect(() => parseStory("{}")).toThrow();
    expect(getStage(story, startPosition(story)).uuid).toBe("cover");
  });
});
