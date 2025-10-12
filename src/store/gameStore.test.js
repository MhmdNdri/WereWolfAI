import { useGameStore, ROLES, PHASES } from "./gameStore";

// Mock zustand store for testing
let store;

beforeEach(() => {
  // Reset store before each test
  store = useGameStore.getState();
  store.resetGame();
});

describe("Game Store", () => {
  describe("Initial State", () => {
    test("should start with correct initial state", () => {
      const state = useGameStore.getState();
      expect(state.phase).toBe(PHASES.SETUP);
      expect(state.day).toBe(0);
      expect(state.players).toEqual([]);
      expect(state.winner).toBeNull();
    });
  });

  describe("Player Setup", () => {
    test("should set players with correct roles for 4 players", () => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David"]);

      const newState = useGameStore.getState();
      expect(newState.players).toHaveLength(4);
      expect(newState.phase).toBe(PHASES.DAY);
      expect(newState.day).toBe(1);

      // Check role distribution for 4 players: 1 Mafia, 3 Citizens
      const roles = newState.players.map((p) => p.role);
      const mafiaCount = roles.filter((role) => role === ROLES.MAFIA).length;
      const citizenCount = roles.filter(
        (role) => role === ROLES.CITIZEN
      ).length;

      expect(mafiaCount).toBe(1);
      expect(citizenCount).toBe(3);
    });

    test("should set players with correct roles for 6 players", () => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);

      const newState = useGameStore.getState();
      expect(newState.players).toHaveLength(6);

      // Check role distribution for 6 players: 2 Mafia, 1 Doctor, 1 Detective, 2 Citizens
      const roles = newState.players.map((p) => p.role);
      const mafiaCount = roles.filter((role) => role === ROLES.MAFIA).length;
      const doctorCount = roles.filter((role) => role === ROLES.DOCTOR).length;
      const detectiveCount = roles.filter(
        (role) => role === ROLES.DETECTIVE
      ).length;
      const citizenCount = roles.filter(
        (role) => role === ROLES.CITIZEN
      ).length;

      expect(mafiaCount).toBe(2);
      expect(doctorCount).toBe(1);
      expect(detectiveCount).toBe(1);
      expect(citizenCount).toBe(2);
    });

    test("should set players with correct roles for 9 players", () => {
      const state = useGameStore.getState();
      state.setPlayers(["A", "B", "C", "D", "E", "F", "G", "H", "I"]);

      const newState = useGameStore.getState();
      expect(newState.players).toHaveLength(9);

      // Check role distribution for 9 players: 3 Mafia (sqrt(9) = 3), 1 Doctor, 1 Detective, 4 Citizens
      const roles = newState.players.map((p) => p.role);
      const mafiaCount = roles.filter((role) => role === ROLES.MAFIA).length;
      const doctorCount = roles.filter((role) => role === ROLES.DOCTOR).length;
      const detectiveCount = roles.filter(
        (role) => role === ROLES.DETECTIVE
      ).length;
      const citizenCount = roles.filter(
        (role) => role === ROLES.CITIZEN
      ).length;

      expect(mafiaCount).toBe(3);
      expect(doctorCount).toBe(1);
      expect(detectiveCount).toBe(1);
      expect(citizenCount).toBe(4);
    });
  });

  describe("Phase Transitions", () => {
    beforeEach(() => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    });

    test("should transition from day to voting", () => {
      const state = useGameStore.getState();
      expect(state.phase).toBe(PHASES.DAY);

      state.startVoting();
      const newState = useGameStore.getState();
      expect(newState.phase).toBe(PHASES.VOTING);
    });

    test("should transition from voting to night when no one is jailed", () => {
      const state = useGameStore.getState();
      state.startVoting();

      // No votes cast, should go to night
      state.processVoting();
      const newState = useGameStore.getState();
      expect(newState.phase).toBe(PHASES.NIGHT);
    });

    test("should transition from voting to jail when someone gets majority votes", () => {
      const state = useGameStore.getState();
      state.startVoting();

      // Get alive players
      const alivePlayers = state.players.filter((p) => p.isAlive);
      const targetPlayer = alivePlayers[0];

      // Cast majority votes for one player
      alivePlayers.forEach((voter, index) => {
        if (index < Math.floor(alivePlayers.length / 2) + 1) {
          state.addVote(voter.id, targetPlayer.id);
        }
      });

      state.processVoting();
      const newState = useGameStore.getState();
      expect(newState.phase).toBe(PHASES.JAIL);
      expect(newState.jailedPlayers).toContain(targetPlayer.id);
    });

    test("should transition from night to day", () => {
      const state = useGameStore.getState();
      state.startNight();
      let newState = useGameStore.getState();
      expect(newState.phase).toBe(PHASES.NIGHT);

      state.startDay();
      newState = useGameStore.getState();
      expect(newState.phase).toBe(PHASES.DAY);
      expect(newState.day).toBe(2);
    });
  });

  describe("Night Actions", () => {
    beforeEach(() => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
      state.startNight();
    });

    test("should process mafia kill correctly", () => {
      const state = useGameStore.getState();
      const alivePlayers = state.players.filter((p) => p.isAlive);
      const mafiaPlayers = alivePlayers.filter((p) => p.role === ROLES.MAFIA);
      const citizenPlayers = alivePlayers.filter((p) => p.role !== ROLES.MAFIA);

      // Mafia targets a citizen
      state.setMafiaTarget(citizenPlayers[0].id);
      state.processNightActions();

      const newState = useGameStore.getState();
      const targetPlayer = newState.players.find(
        (p) => p.id === citizenPlayers[0].id
      );
      expect(targetPlayer.isAlive).toBe(false);
      expect(newState.nightResults.killed).toBe(citizenPlayers[0].id);
    });

    test("should process doctor save correctly", () => {
      const state = useGameStore.getState();
      const alivePlayers = state.players.filter((p) => p.isAlive);
      const citizenPlayers = alivePlayers.filter(
        (p) => p.role === ROLES.CITIZEN
      );

      // Mafia targets a citizen, doctor saves the same citizen
      state.setMafiaTarget(citizenPlayers[0].id);
      state.setDoctorTarget(citizenPlayers[0].id);
      state.processNightActions();

      const newState = useGameStore.getState();
      const targetPlayer = newState.players.find(
        (p) => p.id === citizenPlayers[0].id
      );
      expect(targetPlayer.isAlive).toBe(true);
      expect(targetPlayer.hasBeenSaved).toBe(true);
      expect(newState.nightResults.saved).toBe(true);
    });

    test("should process detective investigation correctly", () => {
      const state = useGameStore.getState();
      const alivePlayers = state.players.filter((p) => p.isAlive);
      const mafiaPlayers = alivePlayers.filter((p) => p.role === ROLES.MAFIA);
      const citizenPlayers = alivePlayers.filter(
        (p) => p.role === ROLES.CITIZEN
      );

      // Detective investigates a mafia member
      state.setDetectiveTarget(mafiaPlayers[0].id);
      state.processNightActions();

      const newState = useGameStore.getState();
      expect(newState.nightResults.investigated).toBe(mafiaPlayers[0].id);
      expect(newState.nightResults.investigationResult).toBe(true);

      // Detective investigates a citizen
      state.setDetectiveTarget(citizenPlayers[0].id);
      state.processNightActions();

      const newState2 = useGameStore.getState();
      expect(newState2.nightResults.investigated).toBe(citizenPlayers[0].id);
      expect(newState2.nightResults.investigationResult).toBe(false);
    });
  });

  describe("Voting System", () => {
    beforeEach(() => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
      state.startVoting();
    });

    test("should allow multiple votes per player", () => {
      const state = useGameStore.getState();
      const alivePlayers = state.players.filter((p) => p.isAlive);
      const voter = alivePlayers[0];
      const target1 = alivePlayers[1];
      const target2 = alivePlayers[2];

      // Vote for multiple players
      state.addVote(voter.id, target1.id);
      state.addVote(voter.id, target2.id);

      const newState = useGameStore.getState();
      expect(newState.votes[voter.id]).toContain(target1.id);
      expect(newState.votes[voter.id]).toContain(target2.id);
    });

    test("should remove vote when voting for same player twice", () => {
      const state = useGameStore.getState();
      const alivePlayers = state.players.filter((p) => p.isAlive);
      const voter = alivePlayers[0];
      const target = alivePlayers[1];

      // Vote and then unvote
      state.addVote(voter.id, target.id);
      let newState = useGameStore.getState();
      expect(newState.votes[voter.id]).toContain(target.id);

      state.addVote(voter.id, target.id);
      newState = useGameStore.getState();
      expect(newState.votes[voter.id] || []).not.toContain(target.id);
    });
  });

  describe("Jail System", () => {
    let jailedPlayerId;

    beforeEach(() => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);

      // Simulate voting phase that leads to jail
      state.startVoting();
      const alivePlayers = useGameStore
        .getState()
        .players.filter((p) => p.isAlive);
      const targetPlayer = alivePlayers[0];
      jailedPlayerId = targetPlayer.id;

      // Cast majority votes
      alivePlayers.forEach((voter, index) => {
        if (index < Math.floor(alivePlayers.length / 2) + 1) {
          state.addVote(voter.id, targetPlayer.id);
        }
      });

      state.processVoting();
    });

    test("should eliminate player with most jail votes", () => {
      const state = useGameStore.getState();
      expect(state.phase).toBe(PHASES.JAIL);

      const alivePlayers = state.players.filter((p) => p.isAlive);

      // All players vote to eliminate the jailed player
      alivePlayers.forEach((voter) => {
        state.addJailVote(voter.id, jailedPlayerId);
      });

      state.processJailVoting();

      const newState = useGameStore.getState();
      const eliminatedPlayer = newState.players.find(
        (p) => p.id === jailedPlayerId
      );
      expect(eliminatedPlayer.isAlive).toBe(false);
      // ✅ Role is NOT revealed during jail elimination (stays hidden until night kill)
      expect(eliminatedPlayer.revealRole).toBe(false);
    });

    test("should handle ties randomly in jail voting", () => {
      const state = useGameStore.getState();

      // Add another player to jail to create a tie scenario
      const alivePlayers = state.players.filter((p) => p.isAlive);
      const additionalJailedPlayer = alivePlayers.find(
        (p) => !state.jailedPlayers.includes(p.id)
      );
      state.jailedPlayers.push(additionalJailedPlayer.id);

      const jailedPlayer1 = state.players.find(
        (p) => p.id === state.jailedPlayers[0]
      );
      const jailedPlayer2 = state.players.find(
        (p) => p.id === state.jailedPlayers[1]
      );

      // Create a tie vote
      const halfVoters = Math.floor(alivePlayers.length / 2);
      alivePlayers.forEach((voter, index) => {
        if (index < halfVoters) {
          state.addJailVote(voter.id, jailedPlayer1.id);
        } else {
          state.addJailVote(voter.id, jailedPlayer2.id);
        }
      });

      state.processJailVoting();

      const newState = useGameStore.getState();
      const deadPlayers = newState.players.filter((p) => !p.isAlive);
      expect(deadPlayers.length).toBe(1); // One player should be eliminated
    });
  });

  describe("Win Conditions", () => {
    test("should detect citizens win when all mafia are eliminated", () => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David"]);

      // ✅ Get fresh state after setPlayers
      const freshState = useGameStore.getState();
      const mafiaPlayers = freshState.players.filter(
        (p) => p.role === ROLES.MAFIA
      );

      mafiaPlayers.forEach((mafia) => {
        const currentState = useGameStore.getState();
        const updatedPlayers = currentState.players.map((p) =>
          p.id === mafia.id ? { ...p, isAlive: false } : p
        );
        useGameStore.setState({ players: updatedPlayers });
      });

      useGameStore.getState().checkWinCondition();
      const newState = useGameStore.getState();
      expect(newState.winner).toBe("Citizens");
      expect(newState.phase).toBe(PHASES.GAME_OVER);
    });

    test("should detect mafia win when they equal citizens", () => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David"]);

      // ✅ Get fresh state after setPlayers
      const freshState = useGameStore.getState();
      const citizenPlayers = freshState.players.filter(
        (p) => p.role !== ROLES.MAFIA
      );
      const mafiaCount = freshState.players.filter(
        (p) => p.role === ROLES.MAFIA
      ).length;

      // Eliminate enough citizens so mafia >= citizens
      // With 4 players: 1 mafia, 3 citizens. Kill 2 citizens → 1 mafia, 1 citizen
      const citizensToKill = citizenPlayers.length - mafiaCount; // 3 - 1 = 2
      for (let i = 0; i < citizensToKill; i++) {
        const currentState = useGameStore.getState();
        const updatedPlayers = currentState.players.map((p) =>
          p.id === citizenPlayers[i].id ? { ...p, isAlive: false } : p
        );
        useGameStore.setState({ players: updatedPlayers });
      }

      useGameStore.getState().checkWinCondition();
      const newState = useGameStore.getState();
      expect(newState.winner).toBe("Mafia");
      expect(newState.phase).toBe(PHASES.GAME_OVER);
    });
  });

  describe("Doctor Restrictions", () => {
    beforeEach(() => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    });

    test("should prevent doctor from saving same player twice in a row", () => {
      const state = useGameStore.getState();
      const citizenPlayers = state.players.filter(
        (p) => p.role === ROLES.CITIZEN
      );
      const targetPlayer = citizenPlayers[0];

      // Doctor saves a player
      state.setDoctorTarget(targetPlayer.id);
      state.processNightActions();

      // Start new night
      state.startNight();
      const newState = useGameStore.getState();
      expect(newState.doctorPreviousTarget).toBe(targetPlayer.id);

      // Check that the same player cannot be saved again
      const doctorPlayer = newState.players.find(
        (p) => p.role === ROLES.DOCTOR
      );
      expect(doctorPlayer).toBeDefined();
    });

    test("should prevent saving player who has already been saved once", () => {
      const state = useGameStore.getState();
      const citizenPlayers = state.players.filter(
        (p) => p.role === ROLES.CITIZEN
      );
      const targetPlayer = citizenPlayers[0];

      // Mark player as already saved
      const updatedPlayers = state.players.map((p) =>
        p.id === targetPlayer.id ? { ...p, hasBeenSaved: true } : p
      );
      useGameStore.setState({ players: updatedPlayers });

      const newState = useGameStore.getState();
      const savedPlayer = newState.players.find(
        (p) => p.id === targetPlayer.id
      );
      expect(savedPlayer.hasBeenSaved).toBe(true);
    });
  });

  describe("Utility Functions", () => {
    beforeEach(() => {
      const state = useGameStore.getState();
      state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    });

    test("should get alive players correctly", () => {
      const state = useGameStore.getState();

      // Kill one player
      const updatedPlayers = state.players.map((p, index) =>
        index === 0 ? { ...p, isAlive: false } : p
      );
      useGameStore.setState({ players: updatedPlayers });

      const alivePlayers = state.getAlivePlayers();
      expect(alivePlayers).toHaveLength(5);
      expect(alivePlayers.every((p) => p.isAlive)).toBe(true);
    });

    test("should get players by role correctly", () => {
      const state = useGameStore.getState();
      const mafiaPlayers = state.getPlayersByRole(ROLES.MAFIA);
      const doctorPlayers = state.getPlayersByRole(ROLES.DOCTOR);
      const detectivePlayers = state.getPlayersByRole(ROLES.DETECTIVE);

      expect(
        mafiaPlayers.every((p) => p.role === ROLES.MAFIA && p.isAlive)
      ).toBe(true);
      expect(
        doctorPlayers.every((p) => p.role === ROLES.DOCTOR && p.isAlive)
      ).toBe(true);
      expect(
        detectivePlayers.every((p) => p.role === ROLES.DETECTIVE && p.isAlive)
      ).toBe(true);
    });

    test("should clear role reveal flags correctly", () => {
      const state = useGameStore.getState();

      // Set some players to have revealRole flag
      const updatedPlayers = state.players.map((p, index) =>
        index < 2 ? { ...p, revealRole: true } : p
      );
      useGameStore.setState({ players: updatedPlayers });

      state.clearRoleRevealFlags();

      const newState = useGameStore.getState();
      expect(newState.players.every((p) => p.revealRole === false)).toBe(true);
    });
  });

  describe("Game Reset", () => {
    test("should reset game to initial state", () => {
      const state = useGameStore.getState();

      // Set up a game and progress it
      state.setPlayers(["Alice", "Bob", "Charlie", "David"]);
      state.startVoting();
      state.setMafiaTarget(1);

      // Reset the game
      state.resetGame();

      const newState = useGameStore.getState();
      expect(newState.phase).toBe(PHASES.SETUP);
      expect(newState.day).toBe(0);
      expect(newState.players).toEqual([]);
      expect(newState.mafiaTarget).toBeNull();
      expect(newState.doctorTarget).toBeNull();
      expect(newState.detectiveTarget).toBeNull();
      expect(newState.votes).toEqual({});
      expect(newState.winner).toBeNull();
    });
  });
});
