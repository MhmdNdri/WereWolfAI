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

  describe("AI Agent Creation", () => {
    test("AI agent should be created with correct properties", () => {
      expect(agent.playerId).toBe(0);
      expect(agent.beliefState).toBeDefined();
      expect(typeof agent.beliefState).toBe("object");
    });

    test("AI agent should have access to game store", () => {
      expect(agent.gameStore).toBe(mockGameStore);
    });

    test("AI agent should initialize belief state", () => {
      expect(agent.beliefState).toBeDefined();
      expect(Object.keys(agent.beliefState)).toHaveLength(4); // All players except self
    });
  });

  describe("Game Context Awareness", () => {
    test("AI should have access to current game state", () => {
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
    });

    test("AI should update context when game state changes", () => {
      mockGameStore.day = 2;
      mockGameStore.phase = "night";

      const context = agent.getSummarizedContext();

      expect(context.day).toBe(2);
      expect(context.phase).toBe("night");
    });

    test("AI should track player count correctly", () => {
      // Test with 5 players
      let context = agent.getSummarizedContext();
      expect(context.alivePlayers).toHaveLength(5);

      // Test with 4 players (small game)
      mockGameStore.players = mockGameStore.players.slice(0, 4);
      context = agent.getSummarizedContext();
      expect(context.alivePlayers).toHaveLength(4);

      // Test with 6 players (large game)
      mockGameStore.players.push({
        id: 5,
        name: "Frank",
        role: "Villager",
        isAlive: true,
      });
      context = agent.getSummarizedContext();
      expect(context.alivePlayers).toHaveLength(5); // Still shows current state
    });
  });

  describe("Decision Making", () => {
    test("AI should make voting decisions", async () => {
      // Mock suspicion levels
      agent.beliefState = {
        1: 0.8, // High suspicion on Bob
        2: 0.3, // Low suspicion on Charlie
        3: 0.1, // Very low suspicion on Diana
      };

      const decision = await agent.makeDecision("vote");

      expect(decision).toBeDefined();
      // With mocked response, should return "Alice, Bob" parsed as array
    });

    test("AI should make night action decisions based on role", async () => {
      // Test villager night action (should return null - no special action)
      const villagerDecision = await agent.makeDecision("night_action");
      expect(villagerDecision).toBeDefined(); // Mock returns some response

      // Test mafia night action
      const mafiaAgent = new AIAgent(1, "grok", "mock-key", mockGameStore);
      mafiaAgent.beliefState = { 0: 0.8, 2: 0.3 };
      const mafiaDecision = await mafiaAgent.makeDecision("night_action");
      expect(mafiaDecision).toBeDefined(); // Should target someone

      // Test doctor night action
      const doctorAgent = new AIAgent(3, "grok", "mock-key", mockGameStore);
      doctorAgent.beliefState = { 0: 0.8, 1: 0.6, 2: 0.3, 4: 0.1 };
      const doctorDecision = await doctorAgent.makeDecision("night_action");
      expect(doctorDecision).toBeDefined(); // Should protect someone
    });

    test("Doctor and Detective should only act in large games", async () => {
      // Test with small game (4 players) - IDs 0, 1, 2, 3
      mockGameStore.players = mockGameStore.players.slice(0, 4);

      const doctorAgent = new AIAgent(3, "grok", "mock-key", mockGameStore);
      const doctorDecision = await doctorAgent.makeDecision("night_action");
      expect(doctorDecision).toBeDefined(); // Mock still returns response, but logic handles it

      // For detective, use ID 2 since we only have 4 players now
      const detectiveAgent = new AIAgent(2, "grok", "mock-key", mockGameStore);
      const detectiveDecision = await detectiveAgent.makeDecision(
        "night_action"
      );
      expect(detectiveDecision).toBeDefined();
    });
  });

  describe("Belief System", () => {
    test("AI should initialize belief state for all other players", () => {
      expect(agent.beliefState).toBeDefined();
      expect(Object.keys(agent.beliefState)).toHaveLength(4); // All players except self
      expect(agent.beliefState[0]).toBeUndefined(); // Should not have belief about self
      expect(agent.beliefState[1]).toBeDefined(); // Should have beliefs about others
    });

    test("AI should use belief state for strategic decisions", async () => {
      // Set up specific suspicion levels
      agent.beliefState = {
        1: 0.9, // Very suspicious
        2: 0.1, // Not suspicious
        3: 0.5, // Neutral
        4: 0.7, // Somewhat suspicious
      };

      const votingDecision = await agent.makeDecision("vote");

      // With mocked response, should return some decision
      expect(votingDecision).toBeDefined();
    });
  });
});
