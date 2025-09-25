import { AIManager } from "../AIManager.js";
import { AIAgent } from "../AIAgent.js";

// Mock AIAgent for controlled testing
jest.mock("../AIAgent.js");

describe("AI Integration Tests", () => {
  let mockGameStore;
  let aiManager;

  beforeEach(() => {
    // Setup comprehensive game state
    mockGameStore = {
      players: [
        { id: 0, name: "Alice", role: "Citizen", isAlive: true, isAi: false },
        {
          id: 1,
          name: "Bob",
          role: "Mafia",
          isAlive: true,
          isAi: true,
          aiType: "openai",
        },
        {
          id: 2,
          name: "Charlie",
          role: "Mafia",
          isAlive: true,
          isAi: true,
          aiType: "grok",
        },
        {
          id: 3,
          name: "Diana",
          role: "Doctor",
          isAlive: true,
          isAi: true,
          aiType: "openai",
        },
        { id: 4, name: "Eve", role: "Detective", isAlive: true, isAi: false },
        {
          id: 5,
          name: "Frank",
          role: "Citizen",
          isAlive: true,
          isAi: true,
          aiType: "grok",
        },
      ],
      aiPlayers: [1, 2, 3, 5], // Bob, Charlie, Diana, Frank are AI
      day: 2,
      phase: "day",
      discussions: [
        {
          id: 0,
          day: 2,
          phase: "day",
          playerId: 0,
          text: "I think Bob seems suspicious",
          timestamp: Date.now(),
        },
        {
          id: 1,
          day: 2,
          phase: "day",
          playerId: 1,
          text: "I agree with Alice",
          timestamp: Date.now(),
        },
      ],
    };

    aiManager = new AIManager(mockGameStore);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("Full Game Phase Integration", () => {
    test("should handle complete day phase with mixed AI/human players", async () => {
      // Mock AI responses
      AIAgent.mockImplementation((playerId) => ({
        playerId,
        makeDecision: jest.fn().mockImplementation((type) => {
          if (type === "discussion")
            return Promise.resolve(`AI player ${playerId} speaking`);
          if (type === "vote") return Promise.resolve((playerId + 1) % 6); // Vote for next player
          return Promise.resolve(null);
        }),
        getFallbackDecision: jest.fn().mockReturnValue("Fallback response"),
      }));

      // Simulate discussion phase
      const discussionPromises = mockGameStore.aiPlayers.map((playerId) =>
        aiManager.handleDiscussionTurn(playerId)
      );

      const discussionResults = await Promise.all(discussionPromises);

      expect(discussionResults).toHaveLength(4); // 4 AI players
      discussionResults.forEach((result) => {
        expect(typeof result).toBe("string");
        expect(result).toContain("speaking");
      });

      // Simulate voting phase
      const votingPromises = mockGameStore.aiPlayers.map((playerId) =>
        aiManager.handleVoting(playerId)
      );

      const votingResults = await Promise.all(votingPromises);

      expect(votingResults).toHaveLength(4);
      votingResults.forEach((result) => {
        expect(typeof result).toBe("number");
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThan(6);
      });
    });

    test("should handle night phase with role-based AI actions", async () => {
      mockGameStore.phase = "night";

      // Mock different AI behaviors based on role
      AIAgent.mockImplementation((playerId) => {
        const player = mockGameStore.players.find((p) => p.id === playerId);
        return {
          playerId,
          role: player.role,
          makeDecision: jest.fn().mockImplementation((type) => {
            if (type === "night_action") {
              // Different logic based on role
              if (player.role === "Mafia") return Promise.resolve(0); // Target Alice
              if (player.role === "Doctor") return Promise.resolve(1); // Save Bob
              if (player.role === "Detective") return Promise.resolve(2); // Investigate Charlie
            }
            return Promise.resolve(null);
          }),
          getFallbackDecision: jest.fn().mockReturnValue(null),
        };
      });

      // Test mafia coordination
      const mafiaTarget = await aiManager.handleMafiaCoordination([1, 2]); // Bob and Charlie
      expect(mafiaTarget).toBeDefined();

      // Test individual night actions
      const doctorAction = await aiManager.handleNightAction(3); // Diana (Doctor)
      const detectiveAction = await aiManager.handleNightAction(4); // Eve (Detective, but she's human so should be null)

      expect(doctorAction).toBe(1); // Should save Bob
      expect(detectiveAction).toBeNull(); // Human player
    });
  });

  describe("Edge Cases and Error Scenarios", () => {
    test("should handle API failures during critical game moments", async () => {
      // Mock AI agent that fails
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockRejectedValue(new Error("API Timeout")),
        getFallbackDecision: jest.fn().mockImplementation((type) => {
          if (type === "vote") return 0; // Fallback vote
          if (type === "discussion") return "I need to think...";
          return null;
        }),
      }));

      // Should still complete discussion turn
      const response = await aiManager.handleDiscussionTurn(1);
      expect(response).toBe("I need to think...");

      // Should still complete voting
      const vote = await aiManager.handleVoting(1);
      expect(vote).toBe(0);
    });

    test("should handle network connectivity issues", async () => {
      // Mock intermittent failures
      let callCount = 0;
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockImplementation(() => {
          callCount++;
          if (callCount % 3 === 0) {
            // Fail every 3rd call
            return Promise.reject(new Error("Network Error"));
          }
          return Promise.resolve("Success response");
        }),
        getFallbackDecision: jest.fn().mockReturnValue("Fallback"),
      }));

      // Make multiple calls to test resilience
      const results = [];
      for (let i = 0; i < 5; i++) {
        const result = await aiManager.handleDiscussionTurn(1);
        results.push(result);
      }

      // Should have mix of success and fallback responses
      expect(results.length).toBe(5);
      expect(results.some((r) => r === "Success response")).toBe(true);
      expect(results.some((r) => r === "Fallback")).toBe(true);
    });

    test("should handle invalid game states gracefully", async () => {
      // Test with corrupted game state
      const corruptedStore = {
        ...mockGameStore,
        players: null, // Invalid players array
        aiPlayers: [1, 2, 999], // Include invalid player ID
      };

      const corruptedManager = new AIManager(corruptedStore);

      // Should handle gracefully without crashing
      const result = await corruptedManager.handleDiscussionTurn(1);
      expect(result).toBeDefined(); // Either response or null
    });

    test("should handle rapid successive AI decisions", async () => {
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockResolvedValue("Quick response"),
        getFallbackDecision: jest.fn().mockReturnValue("Fallback"),
      }));

      // Simulate rapid-fire decisions (like during voting phase)
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(aiManager.handleDiscussionTurn(1));
      }

      const results = await Promise.all(promises);

      expect(results).toHaveLength(10);
      results.forEach((result) => {
        expect(result).toBe("Quick response");
      });
    });
  });

  describe("Complex Multi-Agent Scenarios", () => {
    test("should handle large games with many AI agents", async () => {
      // Create a large game with 10 players, 7 AI
      const largeGameStore = {
        players: Array.from({ length: 10 }, (_, i) => ({
          id: i,
          name: `Player${i}`,
          role:
            i < 3
              ? "Mafia"
              : i === 3
              ? "Doctor"
              : i === 4
              ? "Detective"
              : "Citizen",
          isAlive: true,
          isAi: i >= 3, // Players 3-9 are AI
          aiType: i % 2 === 0 ? "openai" : "grok",
        })),
        aiPlayers: [3, 4, 5, 6, 7, 8, 9], // 7 AI players
        day: 1,
        phase: "day",
        discussions: [],
      };

      const largeManager = new AIManager(largeGameStore);

      // Test discussion phase with many AI agents
      const discussionPromises = largeGameStore.aiPlayers.map((playerId) =>
        largeManager.handleDiscussionTurn(playerId)
      );

      const discussionResults = await Promise.all(discussionPromises);

      expect(discussionResults).toHaveLength(7);
      discussionResults.forEach((result) => {
        expect(typeof result).toBe("string");
      });
    });

    test("should coordinate complex mafia scenarios", async () => {
      // Scenario: 4 mafia AI agents with different suspicion levels
      AIAgent.mockImplementation((playerId) => ({
        playerId,
        makeDecision: jest.fn().mockResolvedValue(playerId % 3), // Different target preferences
        getFallbackDecision: jest.fn().mockReturnValue(0),
      }));

      const mafiaIds = [1, 2, 5, 6]; // 4 mafia agents
      const target = await aiManager.handleMafiaCoordination(mafiaIds);

      // Should choose a valid target based on majority voting
      expect(typeof target).toBe("number");
      expect([0, 1, 2]).toContain(target); // Based on mocked responses
    });

    test("should handle AI agent conflicts and consensus building", async () => {
      // Mock agents with conflicting opinions
      let callCount = 0;
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockImplementation(() => {
          callCount++;
          // Return different targets to create conflict
          return Promise.resolve(callCount % 4);
        }),
        getFallbackDecision: jest.fn().mockReturnValue(0),
      }));

      const target = await aiManager.handleMafiaCoordination([1, 2]);

      // Should still reach a consensus
      expect(typeof target).toBe("number");
      expect(target).toBeGreaterThanOrEqual(0);
    });
  });

  describe("Performance and Scalability", () => {
    test("should handle concurrent AI operations efficiently", async () => {
      const startTime = Date.now();

      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockImplementation(() => {
          // Simulate API delay
          return new Promise((resolve) =>
            setTimeout(() => resolve("Response"), 50)
          );
        }),
        getFallbackDecision: jest.fn().mockReturnValue("Fallback"),
      }));

      // Test concurrent operations
      const promises = Array.from({ length: 6 }, () =>
        aiManager.handleDiscussionTurn(1)
      );

      const results = await Promise.all(promises);
      const endTime = Date.now();

      expect(results).toHaveLength(6);
      // Should complete within reasonable time (allowing for sequential processing)
      expect(endTime - startTime).toBeLessThan(2000);
    });

    test("should maintain performance under sustained load", async () => {
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockResolvedValue("Consistent response"),
        getFallbackDecision: jest.fn().mockReturnValue("Fallback"),
      }));

      // Simulate sustained usage over multiple game phases
      const operations = [];

      // Simulate 3 full game phases
      for (let phase = 0; phase < 3; phase++) {
        // Discussion phase
        mockGameStore.aiPlayers.forEach((playerId) => {
          operations.push(aiManager.handleDiscussionTurn(playerId));
        });

        // Voting phase
        mockGameStore.aiPlayers.forEach((playerId) => {
          operations.push(aiManager.handleVoting(playerId));
        });

        // Night phase
        operations.push(aiManager.handleMafiaCoordination([1, 2]));
        operations.push(aiManager.handleNightAction(3));
      }

      const startTime = Date.now();
      const results = await Promise.all(operations);
      const endTime = Date.now();

      expect(results.length).toBeGreaterThan(20); // Many operations
      expect(endTime - startTime).toBeLessThan(5000); // Reasonable time limit
    });
  });

  describe("State Consistency and Synchronization", () => {
    test("should maintain consistent internal state across operations", async () => {
      AIAgent.mockImplementation((playerId) => ({
        playerId,
        beliefState: { 0: 0.5, 1: 0.5, 2: 0.5, 3: 0.5 },
        makeDecision: jest.fn().mockResolvedValue(`Response from ${playerId}`),
        getFallbackDecision: jest.fn().mockReturnValue("Fallback"),
      }));

      // Perform multiple operations on same agent
      await aiManager.handleDiscussionTurn(1);
      await aiManager.handleVoting(1);
      await aiManager.handleDiscussionTurn(1);

      const agent = aiManager.getAgentForPlayer(1);
      expect(agent).toBeDefined();
      expect(agent.makeDecision).toHaveBeenCalledTimes(3);
    });

    test("should handle game state changes during AI operations", async () => {
      // Simulate game state changing during AI decision
      AIAgent.mockImplementation(() => ({
        makeDecision: jest.fn().mockImplementation(() => {
          // Simulate state change during decision
          mockGameStore.day = 3;
          return Promise.resolve("Response with updated state");
        }),
        getFallbackDecision: jest.fn().mockReturnValue("Fallback"),
      }));

      const response = await aiManager.handleDiscussionTurn(1);

      expect(response).toBe("Response with updated state");
      expect(mockGameStore.day).toBe(3); // State should be updated
    });
  });
});
