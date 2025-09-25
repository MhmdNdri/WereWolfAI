import { AIAgent } from "../AIAgent.js";

// Mock fetch to avoid actual API calls
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () =>
      Promise.resolve({ choices: [{ message: { content: "Mock response" } }] }),
  })
);

describe("AI Agent Behavior Tests", () => {
  let mockGameStore;
  let agent;

  beforeEach(() => {
    // Mock game store
    mockGameStore = {
      players: [
        { id: 0, name: "Alice", role: "Villager", isAlive: true },
        { id: 1, name: "Bob", role: "Mafia", isAlive: true },
        { id: 2, name: "Charlie", role: "Villager", isAlive: true },
        { id: 3, name: "Diana", role: "Doctor", isAlive: true },
        { id: 4, name: "Eve", role: "Detective", isAlive: true },
      ],
      day: 1,
      phase: "day",
      discussions: [],
      aiPlayers: [0, 1, 2, 3, 4],
    };

    // Create agent with mocked communicator
    agent = new AIAgent(0, "grok", "mock-key", mockGameStore);
  });

  describe("Discussion Prompts", () => {
    test("Day 1 discussion should include correct game setup", async () => {
      mockGameStore.day = 1;
      mockGameStore.phase = "day";

      const prompt = agent.buildDiscussionPrompt({
        type: "discussion",
        currentSpeaker: 0,
      });

      expect(prompt).toContain(
        "Day 1: Discussion only, no voting, directly to Night 1"
      );
      expect(prompt).toContain("You are Alice");
      expect(prompt).toContain("5 players without special roles");
      expect(prompt).toContain("Night 1: NO kills or eliminations");
    });

    test("Day 2 discussion should reference Night 1 correctly", async () => {
      mockGameStore.day = 2;
      mockGameStore.phase = "day";

      const prompt = agent.buildDiscussionPrompt({
        type: "discussion",
        currentSpeaker: 0,
      });

      expect(prompt).toContain(
        "From Day 2+: Normal gameplay with voting and eliminations"
      );
      expect(prompt).toContain(
        "Night 1 had no kills (this is normal - first night has no eliminations)"
      );
    });

    test("Small game (4 players) should not mention Doctor/Detective", async () => {
      mockGameStore.players = mockGameStore.players.slice(0, 4); // Only 4 players

      const prompt = agent.buildDiscussionPrompt({
        type: "discussion",
        currentSpeaker: 0,
      });

      expect(prompt).toContain("4 players without special roles");
      expect(prompt).not.toContain("Doctor can save");
      expect(prompt).not.toContain("Detective can investigate");
    });

    test("Large game (6+ players) should mention Doctor/Detective", async () => {
      // Already 5 players, should not have special roles
      const prompt = agent.buildDiscussionPrompt({
        type: "discussion",
        currentSpeaker: 0,
      });

      expect(prompt).toContain("5 players without special roles");

      // Add one more player to make it 6
      mockGameStore.players.push({
        id: 5,
        name: "Frank",
        role: "Villager",
        isAlive: true,
      });

      const promptLarge = agent.buildDiscussionPrompt({
        type: "discussion",
        currentSpeaker: 0,
      });

      expect(promptLarge).toContain(
        "6 players with Doctor and Detective roles"
      );
    });
  });

  describe("Voting Behavior", () => {
    test("AI should make voting decisions based on suspicion", async () => {
      // Set up suspicion levels
      agent.beliefState = {
        1: 0.8, // Bob - high suspicion
        2: 0.6, // Charlie - medium suspicion
        3: 0.2, // Diana - low suspicion
        4: 0.1, // Eve - very low suspicion
      };

      const targetIds = agent.makeVotingDecision();

      expect(Array.isArray(targetIds)).toBe(true);
      expect(targetIds.length).toBeGreaterThan(0);
      // Should include highly suspicious players
      expect(targetIds).toContain(1); // Bob
      expect(targetIds).toContain(2); // Charlie
    });

    test("AI should not vote for players with low suspicion", async () => {
      agent.beliefState = {
        1: 0.3, // Low suspicion
        2: 0.2, // Very low suspicion
        3: 0.1, // Very low suspicion
        4: 0.0, // No suspicion
      };

      const targetIds = agent.makeVotingDecision();

      // Should return null or empty array for low suspicion
      expect(targetIds).toBeNull();
    });
  });

  describe("Night Actions", () => {
    test("Mafia should target based on suspicion levels", async () => {
      const mafiaAgent = new AIAgent(1, "grok", "mock-key", mockGameStore); // Bob is mafia
      mafiaAgent.beliefState = {
        0: 0.8, // Alice - high suspicion
        2: 0.3, // Charlie - low suspicion
        3: 0.1, // Diana - very low suspicion
        4: 0.0, // Eve - no suspicion
      };

      const targetId = mafiaAgent.makeNightActionDecision();

      expect(targetId).toBe(0); // Should target Alice (highest suspicion)
    });

    test("Doctor should protect based on suspicion levels in large games", async () => {
      const doctorAgent = new AIAgent(3, "grok", "mock-key", mockGameStore); // Diana is doctor
      doctorAgent.beliefState = {
        0: 0.8, // Alice - high suspicion
        1: 0.6, // Bob - medium suspicion
        2: 0.3, // Charlie - low suspicion
        4: 0.1, // Eve - very low suspicion
      };

      const targetId = doctorAgent.makeNightActionDecision();

      expect(targetId).toBe(4); // Should protect Eve (lowest suspicion)
    });

    test("Detective should investigate based on suspicion levels in large games", async () => {
      const detectiveAgent = new AIAgent(4, "grok", "mock-key", mockGameStore); // Eve is detective
      detectiveAgent.beliefState = {
        0: 0.8, // Alice - high suspicion
        1: 0.6, // Bob - medium suspicion
        2: 0.3, // Charlie - low suspicion
        3: 0.1, // Diana - very low suspicion
      };

      const targetId = detectiveAgent.makeNightActionDecision();

      expect(targetId).toBe(0); // Should investigate Alice (highest suspicion)
    });

    test("Doctor should not act in small games (4 players)", async () => {
      mockGameStore.players = mockGameStore.players.slice(0, 4); // Only 4 players
      const doctorAgent = new AIAgent(3, "grok", "mock-key", mockGameStore);

      const targetId = doctorAgent.makeNightActionDecision();

      expect(targetId).toBeNull(); // Doctor doesn't exist in small games
    });

    test("Detective should not act in small games (4 players)", async () => {
      mockGameStore.players = mockGameStore.players.slice(0, 4); // Only 4 players
      const detectiveAgent = new AIAgent(4, "grok", "mock-key", mockGameStore);

      const targetId = detectiveAgent.makeNightActionDecision();

      expect(targetId).toBeNull(); // Detective doesn't exist in small games
    });
  });

  describe("Role Awareness", () => {
    test("Mafia agent should be created with correct role", async () => {
      const mafiaAgent = new AIAgent(1, "grok", "mock-key", mockGameStore);

      expect(mafiaAgent.role).toBe("Mafia");
      expect(mafiaAgent.name).toBe("Bob");
    });

    test("Doctor agent should be created with correct role", async () => {
      const doctorAgent = new AIAgent(3, "grok", "mock-key", mockGameStore);

      expect(doctorAgent.role).toBe("Doctor");
      expect(doctorAgent.name).toBe("Diana");
    });

    test("Detective agent should be created with correct role", async () => {
      const detectiveAgent = new AIAgent(4, "grok", "mock-key", mockGameStore);

      expect(detectiveAgent.role).toBe("Detective");
      expect(detectiveAgent.name).toBe("Eve");
    });
  });

  describe("Game Context", () => {
    test("AI should have access to game context", async () => {
      const context = agent.getSummarizedContext();

      expect(context.day).toBe(1);
      expect(context.phase).toBe("day");
      expect(context.myRole).toBe("Villager");
      expect(context.alivePlayers).toEqual([
        "Alice",
        "Bob",
        "Charlie",
        "Diana",
        "Eve",
      ]);
      expect(context.beliefSummary).toContain("Alice: 0.8");
    });

    test("Context should update with game state changes", async () => {
      mockGameStore.day = 2;
      const context = agent.getSummarizedContext();

      expect(context.day).toBe(2);
    });
  });

  describe("Decision Making", () => {
    test("AI should make voting decisions based on suspicion", async () => {
      agent.beliefState = { 1: 0.8, 2: 0.6 };
      const decision = agent.makeVotingDecision();

      expect(Array.isArray(decision)).toBe(true);
      expect(decision.length).toBeGreaterThan(0);
    });

    test("Villager should not make night action decisions", async () => {
      const decision = agent.makeNightActionDecision();

      // For villager, should be null
      expect(decision).toBeNull();
    });

    test("Mafia should make night action decisions based on suspicion", async () => {
      const mafiaAgent = new AIAgent(1, "grok", "mock-key", mockGameStore);
      mafiaAgent.beliefState = { 0: 0.8, 2: 0.3 };

      const decision = mafiaAgent.makeNightActionDecision();

      expect(decision).toBe(0); // Should target highest suspicion player
    });
  });
});
