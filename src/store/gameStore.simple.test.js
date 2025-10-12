import { useGameStore, ROLES, PHASES } from "./gameStore";

describe("Game Store - Core Functionality", () => {
  beforeEach(() => {
    // Reset store before each test
    const state = useGameStore.getState();
    state.resetGame();
  });

  test("should initialize with correct default state", () => {
    const state = useGameStore.getState();
    expect(state.phase).toBe(PHASES.SETUP);
    expect(state.day).toBe(0);
    expect(state.players).toEqual([]);
    expect(state.winner).toBeNull();
  });

  test("should set players and assign roles correctly for 4 players", () => {
    const state = useGameStore.getState();
    state.setPlayers(["Alice", "Bob", "Charlie", "David"]);

    const newState = useGameStore.getState();
    expect(newState.players).toHaveLength(4);
    expect(newState.phase).toBe(PHASES.DAY);
    expect(newState.day).toBe(1);

    // Check role distribution
    const roles = newState.players.map((p) => p.role);
    const mafiaCount = roles.filter((role) => role === ROLES.MAFIA).length;
    const citizenCount = roles.filter((role) => role === ROLES.CITIZEN).length;

    expect(mafiaCount).toBe(1); // Special case for 4 players
    expect(citizenCount).toBe(3);
  });

  test("should set players and assign roles correctly for 6 players", () => {
    const state = useGameStore.getState();
    state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);

    const newState = useGameStore.getState();
    expect(newState.players).toHaveLength(6);

    // Check role distribution
    const roles = newState.players.map((p) => p.role);
    const mafiaCount = roles.filter((role) => role === ROLES.MAFIA).length;
    const doctorCount = roles.filter((role) => role === ROLES.DOCTOR).length;
    const detectiveCount = roles.filter(
      (role) => role === ROLES.DETECTIVE
    ).length;
    const citizenCount = roles.filter((role) => role === ROLES.CITIZEN).length;

    expect(mafiaCount).toBe(2); // sqrt(6) ≈ 2.45, rounds down to 2
    expect(doctorCount).toBe(1);
    expect(detectiveCount).toBe(1);
    expect(citizenCount).toBe(2);
  });

  test("should transition between phases correctly", () => {
    const state = useGameStore.getState();
    state.setPlayers(["Alice", "Bob", "Charlie", "David"]);

    // Should start in DAY phase after setup
    expect(useGameStore.getState().phase).toBe(PHASES.DAY);

    // Transition to voting
    state.startVoting();
    expect(useGameStore.getState().phase).toBe(PHASES.VOTING);

    // Transition to night (no votes cast)
    state.processVoting();
    expect(useGameStore.getState().phase).toBe(PHASES.NIGHT);

    // Transition back to day
    state.startDay();
    const newState = useGameStore.getState();
    expect(newState.phase).toBe(PHASES.DAY);
    expect(newState.day).toBe(2);
  });

  test("should handle voting correctly", () => {
    const state = useGameStore.getState();
    state.setPlayers(["Alice", "Bob", "Charlie", "David"]);
    state.startVoting();

    const players = useGameStore.getState().players;
    const voter = players[0];
    const target = players[1];

    // Cast vote
    state.addVote(voter.id, target.id);

    const newState = useGameStore.getState();
    expect(newState.votes[voter.id]).toContain(target.id);

    // Remove vote by voting again
    state.addVote(voter.id, target.id);

    const finalState = useGameStore.getState();
    expect(finalState.votes[voter.id] || []).not.toContain(target.id);
  });

  test("should process night actions correctly", () => {
    const state = useGameStore.getState();
    state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    state.startNight();

    const players = useGameStore.getState().players;
    const mafiaPlayers = players.filter((p) => p.role === ROLES.MAFIA);
    const citizenPlayers = players.filter((p) => p.role === ROLES.CITIZEN);

    // Mafia kills a citizen
    state.setMafiaTarget(citizenPlayers[0].id);
    state.processNightActions();

    const newState = useGameStore.getState();
    const targetPlayer = newState.players.find(
      (p) => p.id === citizenPlayers[0].id
    );
    expect(targetPlayer.isAlive).toBe(false);
    expect(newState.nightResults.killed).toBe(citizenPlayers[0].id);
  });

  test("should handle doctor save correctly", () => {
    const state = useGameStore.getState();
    state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    state.startNight();

    const players = useGameStore.getState().players;
    const citizenPlayers = players.filter((p) => p.role === ROLES.CITIZEN);

    // Mafia targets citizen, doctor saves same citizen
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

  test("should handle detective investigation correctly", () => {
    const state = useGameStore.getState();
    state.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    state.startNight();

    const players = useGameStore.getState().players;
    const mafiaPlayers = players.filter((p) => p.role === ROLES.MAFIA);

    // Detective investigates mafia
    state.setDetectiveTarget(mafiaPlayers[0].id);
    state.processNightActions();

    const newState = useGameStore.getState();
    expect(newState.nightResults.investigated).toBe(mafiaPlayers[0].id);
    expect(newState.nightResults.investigationResult).toBe(true);
  });

  test("should detect win conditions correctly", () => {
    const state = useGameStore.getState();
    state.setPlayers(["Alice", "Bob", "Charlie", "David"]);

    const players = useGameStore.getState().players;
    const mafiaPlayers = players.filter((p) => p.role === ROLES.MAFIA);

    // Kill all mafia
    const updatedPlayers = players.map((p) =>
      p.role === ROLES.MAFIA ? { ...p, isAlive: false } : p
    );
    useGameStore.setState({ players: updatedPlayers });

    state.checkWinCondition();
    const newState = useGameStore.getState();
    expect(newState.winner).toBe("Citizens");
    expect(newState.phase).toBe(PHASES.GAME_OVER);
  });

  test("should reset game correctly", () => {
    const state = useGameStore.getState();

    // Set up game state
    state.setPlayers(["Alice", "Bob", "Charlie", "David"]);
    state.startVoting();
    state.addVote(0, 1);

    // Reset
    state.resetGame();

    const newState = useGameStore.getState();
    expect(newState.phase).toBe(PHASES.SETUP);
    expect(newState.day).toBe(0);
    expect(newState.players).toEqual([]);
    expect(newState.votes).toEqual({});
    expect(newState.winner).toBeNull();
  });
});




