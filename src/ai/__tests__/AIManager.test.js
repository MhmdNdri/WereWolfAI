import { AIManager, getAIManager } from "../AIManager.js";
import { AIAgent } from "../AIAgent.js";

// Mock AIAgent
jest.mock("../AIAgent.js", () => ({
  AIAgent: jest
    .fn()
    .mockImplementation((playerId, aiType, apiKey, gameStore) => ({
      playerId,
      aiType,
      apiKey,
      role: gameStore.players.find((p) => p.id === playerId)?.role || "Citizen",
      beliefState: {},
      makeDecision: jest.fn().mockResolvedValue("Test response"),
      getFallbackDecision: jest.fn().mockReturnValue("Fallback response"),
    })),
}));

describe("AIManager", () => {
  let mockGameStore;
  let aiManager;

  beforeEach(() => {
    mockGameStore = {
      players: [
        { id: 0, name: "Alice", role: "Citizen", isAlive: true },
        { id: 1, name: "Bob", role: "Mafia", isAlive: true },
        { id: 2, name: "Charlie", role: "Mafia", isAlive: true },
        { id: 3, name: "Diana", role: "Doctor", isAlive: true },
      ],
      aiPlayers: [1, 2], // Bob and Charlie are AI
      day: 1,
      phase: "day",
      discussions: [],
    };

    // Reset the singleton
    aiManager = new AIManager(mockGameStore);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("Initialization", () => {
    test("should initialize with game store", () => {
      expect(aiManager.gameStore).toBe(mockGameStore);
      expect(aiManager.agents).toBeDefined();
    });

    test("should identify AI players correctly", () => {
      expect(aiManager.isPlayerAi(1)).toBe(true); // Bob is AI
      expect(aiManager.isPlayerAi(2)).toBe(true); // Charlie is AI
      expect(aiManager.isPlayerAi(0)).toBe(false); // Alice is human
      expect(aiManager.isPlayerAi(3)).toBe(false); // Diana is human
    });

    test("should get API key for different AI types", () => {
      // Mock environment variables
      process.env.REACT_APP_GROK_API_KEY = "grok-key";
      process.env.REACT_APP_OPENAI_API_KEY = "openai-key";

      expect(aiManager.getApiKeyForType("grok")).toBe("grok-key");
      expect(aiManager.getApiKeyForType("openai")).toBe("openai-key");
      expect(aiManager.getApiKeyForType("unknown")).toBe(null);
    });
  });

  describe("Decision Handling", () => {
    test("should handle discussion turns for AI players", async () => {
      const response = await aiManager.handleDiscussionTurn(1); // Bob (AI)

      expect(response).toBe("Test response");
      expect(AIAgent).toHaveBeenCalledWith(
        1,
        expect.any(String),
        expect.any(String),
        mockGameStore
      );
    });

    test("should handle voting for AI players", async () => {
      const targetId = await aiManager.handleVoting(1); // Bob (AI)

      expect(targetId).toBe("Test response");
    });

    test("should handle night actions for AI players", async () => {
      const targetId = await aiManager.handleNightAction(3); // Diana (Doctor, AI in this test)

      expect(targetId).toBe("Test response");
    });

    test("should return null for human players", async () => {
      const response = await aiManager.handleDiscussionTurn(0); // Alice (human)

      expect(response).toBeNull();
    });
  });

  describe("Mafia Coordination", () => {
    test("should handle single mafia AI", async () => {
      const singleMafiaStore = {
        ...mockGameStore,
        aiPlayers: [1], // Only Bob is AI mafia
      };
      const singleManager = new AIManager(singleMafiaStore);

      const targetId = await singleManager.handleMafiaCoordination([1]);

      expect(targetId).toBe("Test response");
    });

    test("should coordinate multiple mafia AI", async () => {
      // Mock agents to return different suggestions
      AIAgent.mockImplementation((playerId, aiType, apiKey, gameStore) => ({
        playerId,
        aiType,
        apiKey,
        role:
          gameStore.players.find((p) => p.id === playerId)?.role || "Citizen",
        beliefState: {},
        makeDecision: jest.fn().mockResolvedValue(playerId), // Each returns their own ID as suggestion
        getFallbackDecision: jest.fn().mockReturnValue("Fallback response"),
      }));

      const targetId = await aiManager.handleMafiaCoordination([1, 2]); // Bob and Charlie

      // Should choose the most voted target (both vote for themselves, so either 1 or 2)
      expect([1, 2]).toContain(targetId);
    });

    test("should handle mafia coordination errors gracefully", async () => {
      // Mock agent to throw error
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockRejectedValue(new Error("API Error")),
        getFallbackDecision: jest.fn().mockReturnValue(null),
      }));

      const targetId = await aiManager.handleMafiaCoordination([1]);

      expect(targetId).toBeNull();
    });
  });

  describe("Error Handling", () => {
    test("should handle API failures in discussion turns", async () => {
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockRejectedValue(new Error("API Error")),
        getFallbackDecision: jest.fn().mockReturnValue("Fallback discussion"),
      }));

      const response = await aiManager.handleDiscussionTurn(1);

      expect(response).toBe("Fallback discussion");
    });

    test("should handle API failures in voting", async () => {
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockRejectedValue(new Error("API Error")),
        getFallbackDecision: jest.fn().mockReturnValue(2), // Valid target ID
      }));

      const targetId = await aiManager.handleVoting(1);

      expect(targetId).toBe(2);
    });

    test("should handle missing agents gracefully", async () => {
      const response = await aiManager.handleDiscussionTurn(999); // Non-existent player

      expect(response).toBeNull();
    });
  });

  describe("Utility Functions", () => {
    test("should get alive players excluding specified player", () => {
      const alivePlayers = aiManager.getAlivePlayersExcept(1); // Exclude Bob

      expect(alivePlayers).toEqual([0, 2, 3]); // Alice, Charlie, Diana
      expect(alivePlayers).not.toContain(1); // Not Bob
    });

    test("should provide game state summary", () => {
      const summary = aiManager.getGameStateSummary();

      expect(summary).toEqual({
        day: 1,
        phase: "day",
        alivePlayers: 4,
        totalPlayers: 4,
        discussionsCount: 0,
      });
    });

    test("should get agent for player", () => {
      const agent = aiManager.getAgentForPlayer(1);

      expect(agent).toBeDefined();
      expect(agent.playerId).toBe(1);
    });

    test("should return null for human players", () => {
      const agent = aiManager.getAgentForPlayer(0); // Alice is human

      expect(agent).toBeNull();
    });
  });

  describe("Integration Scenarios", () => {
    test("should handle complete night phase with mixed AI/human", async () => {
      // Setup: Bob (AI Mafia), Charlie (AI Mafia), Diana (AI Doctor)
      const nightStore = {
        ...mockGameStore,
        aiPlayers: [1, 2, 3],
        phase: "night",
      };
      const nightManager = new AIManager(nightStore);

      // Handle mafia coordination
      const mafiaTarget = await nightManager.handleMafiaCoordination([1, 2]);
      expect(typeof mafiaTarget).toBe("number");

      // Handle doctor action
      const doctorTarget = await nightManager.handleNightAction(3);
      expect(typeof doctorTarget).toBe("number");

      // Verify all operations completed without errors
      expect(mafiaTarget).toBeDefined();
      expect(doctorTarget).toBeDefined();
    });

    test("should handle day phase with AI discussion", async () => {
      const dayManager = new AIManager(mockGameStore);

      // AI players should be able to discuss
      const bobResponse = await dayManager.handleDiscussionTurn(1);
      const charlieResponse = await dayManager.handleDiscussionTurn(2);

      expect(bobResponse).toBeDefined();
      expect(charlieResponse).toBeDefined();

      // Human players should return null
      const aliceResponse = await dayManager.handleDiscussionTurn(0);
      expect(aliceResponse).toBeNull();
    });

    test("should handle voting phase with AI decisions", async () => {
      const votingManager = new AIManager(mockGameStore);

      // AI players should make voting decisions
      const bobVote = await votingManager.handleVoting(1);
      const charlieVote = await votingManager.handleVoting(2);

      expect(typeof bobVote).toBe("number");
      expect(typeof charlieVote).toBe("number");

      // Votes should be valid player IDs
      [bobVote, charlieVote].forEach((vote) => {
        expect([0, 1, 2, 3]).toContain(vote);
      });
    });
  });

  describe("Singleton Pattern", () => {
    test("should return same instance for same game store", () => {
      const manager1 = getAIManager(mockGameStore);
      const manager2 = getAIManager(mockGameStore);

      expect(manager1).toBe(manager2);
    });

    test("should allow destroying singleton", () => {
      const { destroyAIManager } = require("../AIManager.js");

      const manager1 = getAIManager(mockGameStore);
      destroyAIManager();

      const manager2 = getAIManager(mockGameStore);
      expect(manager1).not.toBe(manager2);
    });
  });
});
