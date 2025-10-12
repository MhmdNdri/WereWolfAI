import { useGameStore, ROLES, PHASES } from "../store/gameStore";

describe("Complete Game Flow Integration Test", () => {
  let store;

  beforeEach(() => {
    // Reset store before each test
    store = useGameStore.getState();
    store.resetGame();
  });

  test("complete 4-player game flow - Citizens win", () => {
    // 1. Setup Phase
    expect(store.phase).toBe(PHASES.SETUP);

    // Start game with 4 players
    store.setPlayers(["Alice", "Bob", "Charlie", "David"]);
    store = useGameStore.getState();

    expect(store.phase).toBe(PHASES.DAY);
    expect(store.day).toBe(1);
    expect(store.players).toHaveLength(4);

    // Verify role distribution (1 Mafia, 3 Citizens for 4 players)
    const mafiaPlayers = store.players.filter((p) => p.role === ROLES.MAFIA);
    const citizenPlayers = store.players.filter(
      (p) => p.role === ROLES.CITIZEN
    );
    expect(mafiaPlayers).toHaveLength(1);
    expect(citizenPlayers).toHaveLength(3);

    // 2. First Day Phase - no night results to show
    expect(store.phase).toBe(PHASES.DAY);

    // 3. Voting Phase
    store.startVoting();
    store = useGameStore.getState();
    expect(store.phase).toBe(PHASES.VOTING);

    // All citizens vote for the mafia (assuming they know somehow)
    const mafia = mafiaPlayers[0];
    citizenPlayers.forEach((citizen) => {
      store.addVote(citizen.id, mafia.id);
    });

    // Process voting - mafia should go to jail
    store.processVoting();
    store = useGameStore.getState();
    expect(store.phase).toBe(PHASES.JAIL);
    expect(store.jailedPlayers).toContain(mafia.id);

    // 4. Jail Phase
    // All players vote to eliminate the mafia
    store.players
      .filter((p) => p.isAlive)
      .forEach((player) => {
        store.addJailVote(player.id, mafia.id);
      });

    store.processJailVoting();
    store = useGameStore.getState();

    // Mafia should be eliminated and game should end with Citizens win
    const eliminatedMafia = store.players.find((p) => p.id === mafia.id);
    expect(eliminatedMafia.isAlive).toBe(false);
    expect(store.winner).toBe("Citizens");
    expect(store.phase).toBe(PHASES.GAME_OVER);
  });

  test("complete 6-player game flow with night actions", () => {
    // Start game with 6 players (includes Doctor and Detective)
    store.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    store = useGameStore.getState();

    expect(store.players).toHaveLength(6);

    // Verify role distribution (2 Mafia, 1 Doctor, 1 Detective, 2 Citizens)
    const mafiaPlayers = store.players.filter((p) => p.role === ROLES.MAFIA);
    const doctorPlayer = store.players.find((p) => p.role === ROLES.DOCTOR);
    const detectivePlayer = store.players.find(
      (p) => p.role === ROLES.DETECTIVE
    );
    const citizenPlayers = store.players.filter(
      (p) => p.role === ROLES.CITIZEN
    );

    expect(mafiaPlayers).toHaveLength(2);
    expect(doctorPlayer).toBeDefined();
    expect(detectivePlayer).toBeDefined();
    expect(citizenPlayers).toHaveLength(2);

    // 1. First Day - skip to voting with no elimination
    store.startVoting();
    store.processVoting(); // No votes cast, should go to night
    store = useGameStore.getState();
    expect(store.phase).toBe(PHASES.NIGHT);

    // 2. First Night
    const targetCitizen = citizenPlayers[0];

    // Mafia targets a citizen
    store.setMafiaTarget(targetCitizen.id);

    // Doctor saves the same citizen
    store.setDoctorTarget(targetCitizen.id);

    // Detective investigates a mafia member
    store.setDetectiveTarget(mafiaPlayers[0].id);

    store.processNightActions();
    store = useGameStore.getState();

    // Verify night results
    expect(store.nightResults.killed).toBe(targetCitizen.id);
    expect(store.nightResults.saved).toBe(true);
    expect(store.nightResults.investigated).toBe(mafiaPlayers[0].id);
    expect(store.nightResults.investigationResult).toBe(true); // Investigated a mafia

    // Target should be alive (saved by doctor)
    const savedPlayer = store.players.find((p) => p.id === targetCitizen.id);
    expect(savedPlayer.isAlive).toBe(true);
    expect(savedPlayer.hasBeenSaved).toBe(true);

    // 3. Second Day
    store.startDay();
    store = useGameStore.getState();
    expect(store.phase).toBe(PHASES.DAY);
    expect(store.day).toBe(2);

    // 4. Vote to eliminate a mafia based on detective info
    store.startVoting();

    // Detective and citizens vote for the investigated mafia
    const suspectedMafia = mafiaPlayers[0];
    const alivePlayers = store.players.filter((p) => p.isAlive);
    const nonMafiaPlayers = alivePlayers.filter((p) => p.role !== ROLES.MAFIA);

    nonMafiaPlayers.forEach((player) => {
      store.addVote(player.id, suspectedMafia.id);
    });

    store.processVoting();
    store = useGameStore.getState();
    expect(store.phase).toBe(PHASES.JAIL);

    // Eliminate the mafia in jail
    alivePlayers.forEach((player) => {
      store.addJailVote(player.id, suspectedMafia.id);
    });

    store.processJailVoting();
    store = useGameStore.getState();

    const eliminatedMafia = store.players.find(
      (p) => p.id === suspectedMafia.id
    );
    expect(eliminatedMafia.isAlive).toBe(false);

    // Game should continue (1 mafia left)
    expect(store.phase).toBe(PHASES.NIGHT);

    // 5. Second Night - remaining mafia kills someone
    const remainingMafia = mafiaPlayers.find((p) => p.id !== suspectedMafia.id);
    const remainingCitizen = citizenPlayers.find(
      (p) => p.id !== targetCitizen.id
    );

    store.setMafiaTarget(remainingCitizen.id);
    // Doctor can't save the same person again, and remaining citizen hasn't been saved
    store.setDoctorTarget(detectivePlayer.id); // Save detective instead

    store.processNightActions();
    store = useGameStore.getState();

    // Remaining citizen should be killed
    const killedCitizen = store.players.find(
      (p) => p.id === remainingCitizen.id
    );
    expect(killedCitizen.isAlive).toBe(false);

    // 6. Continue until win condition
    // With 1 mafia and multiple citizens, citizens should still be able to win
    const currentAlivePlayers = store.players.filter((p) => p.isAlive);
    const currentMafia = currentAlivePlayers.filter(
      (p) => p.role === ROLES.MAFIA
    );
    const currentCitizens = currentAlivePlayers.filter(
      (p) => p.role !== ROLES.MAFIA
    );

    expect(currentMafia).toHaveLength(1);
    expect(currentCitizens.length).toBeGreaterThan(currentMafia.length);

    // Game should continue
    expect(store.winner).toBeNull();
  });

  test("mafia wins when they equal citizens", () => {
    // Start with 4 players
    store.setPlayers(["Alice", "Bob", "Charlie", "David"]);
    store = useGameStore.getState();

    const mafiaPlayers = store.players.filter((p) => p.role === ROLES.MAFIA);
    const citizenPlayers = store.players.filter(
      (p) => p.role === ROLES.CITIZEN
    );

    // Kill 2 citizens to make mafia equal citizens (1 mafia vs 1 citizen)
    const playersToKill = citizenPlayers.slice(0, 2);
    playersToKill.forEach((player) => {
      const updatedPlayers = store.players.map((p) =>
        p.id === player.id ? { ...p, isAlive: false } : p
      );
      useGameStore.setState({ players: updatedPlayers });
    });

    store.checkWinCondition();
    store = useGameStore.getState();

    expect(store.winner).toBe("Mafia");
    expect(store.phase).toBe(PHASES.GAME_OVER);
  });

  test("doctor restrictions work correctly", () => {
    store.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    store = useGameStore.getState();

    const doctorPlayer = store.players.find((p) => p.role === ROLES.DOCTOR);
    const citizenPlayers = store.players.filter(
      (p) => p.role === ROLES.CITIZEN
    );
    const targetPlayer = citizenPlayers[0];

    // First night - doctor saves target
    store.startNight();
    store.setDoctorTarget(targetPlayer.id);
    store.processNightActions();
    store = useGameStore.getState();

    expect(store.doctorPreviousTarget).toBe(targetPlayer.id);
    const savedPlayer = store.players.find((p) => p.id === targetPlayer.id);
    expect(savedPlayer.hasBeenSaved).toBe(true);

    // Second night - doctor cannot save same player again
    store.startNight();
    store = useGameStore.getState();

    // Verify the restriction is in place
    expect(store.doctorPreviousTarget).toBe(targetPlayer.id);

    // Try to save a different player
    const otherPlayer = citizenPlayers[1];
    store.setDoctorTarget(otherPlayer.id);
    store.processNightActions();
    store = useGameStore.getState();

    expect(store.doctorPreviousTarget).toBe(otherPlayer.id);
  });

  test("voting system with multiple votes works correctly", () => {
    store.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
    store.startVoting();
    store = useGameStore.getState();

    const alivePlayers = store.players.filter((p) => p.isAlive);
    const voter = alivePlayers[0];
    const target1 = alivePlayers[1];
    const target2 = alivePlayers[2];

    // Vote for multiple players
    store.addVote(voter.id, target1.id);
    store.addVote(voter.id, target2.id);
    store = useGameStore.getState();

    expect(store.votes[voter.id]).toContain(target1.id);
    expect(store.votes[voter.id]).toContain(target2.id);
    expect(store.votes[voter.id]).toHaveLength(2);

    // Unvote one player
    store.addVote(voter.id, target1.id);
    store = useGameStore.getState();

    expect(store.votes[voter.id]).not.toContain(target1.id);
    expect(store.votes[voter.id]).toContain(target2.id);
    expect(store.votes[voter.id]).toHaveLength(1);
  });

  test("tie handling in jail voting", () => {
    store.setPlayers(["Alice", "Bob", "Charlie", "David"]);
    store.startVoting();
    store = useGameStore.getState();

    const alivePlayers = store.players.filter((p) => p.isAlive);

    // Create a scenario where 2 players go to jail
    const target1 = alivePlayers[0];
    const target2 = alivePlayers[1];

    // Give both targets majority votes
    alivePlayers.forEach((voter) => {
      store.addVote(voter.id, target1.id);
      store.addVote(voter.id, target2.id);
    });

    store.processVoting();
    store = useGameStore.getState();

    expect(store.phase).toBe(PHASES.JAIL);
    expect(store.jailedPlayers).toHaveLength(2);
    expect(store.jailedPlayers).toContain(target1.id);
    expect(store.jailedPlayers).toContain(target2.id);

    // Create tie in jail voting
    const halfVoters = Math.floor(alivePlayers.length / 2);
    alivePlayers.forEach((voter, index) => {
      if (index < halfVoters) {
        store.addJailVote(voter.id, target1.id);
      } else {
        store.addJailVote(voter.id, target2.id);
      }
    });

    store.processJailVoting();
    store = useGameStore.getState();

    // One player should be eliminated (randomly chosen from tie)
    const deadPlayers = store.players.filter((p) => !p.isAlive);
    expect(deadPlayers).toHaveLength(1);

    const eliminatedPlayer = deadPlayers[0];
    expect([target1.id, target2.id]).toContain(eliminatedPlayer.id);
  });

  test("game reset works correctly", () => {
    // Set up a complex game state
    store.setPlayers(["Alice", "Bob", "Charlie", "David"]);
    store.startVoting();
    store.setMafiaTarget(1);
    store.setDoctorTarget(2);
    store.addVote(0, 1);

    // Reset the game
    store.resetGame();
    store = useGameStore.getState();

    // Verify everything is reset
    expect(store.phase).toBe(PHASES.SETUP);
    expect(store.day).toBe(0);
    expect(store.players).toEqual([]);
    expect(store.currentPlayerIndex).toBe(0);
    expect(store.mafiaTarget).toBeNull();
    expect(store.doctorTarget).toBeNull();
    expect(store.detectiveTarget).toBeNull();
    expect(store.doctorPreviousTarget).toBeNull();
    expect(store.votes).toEqual({});
    expect(store.jailedPlayers).toEqual([]);
    expect(store.jailVotes).toEqual({});
    expect(store.winner).toBeNull();
    expect(store.nightResults.killed).toBeNull();
    expect(store.nightResults.saved).toBe(false);
    expect(store.nightResults.investigated).toBeNull();
    expect(store.nightResults.investigationResult).toBeNull();
  });
});




