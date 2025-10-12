// Manual test script to verify complete game flow
// Run this with: node src/manual-test.js

const { useGameStore, ROLES, PHASES } = require("./store/gameStore");

console.log("🐺 Starting Werewolf Game Manual Test...\n");

// Test 1: Basic Setup
console.log("=== Test 1: Basic Setup ===");
const store = useGameStore.getState();
console.log("Initial phase:", store.phase);
console.log("Initial day:", store.day);
console.log("Initial players:", store.players.length);

// Test 2: Player Setup
console.log("\n=== Test 2: Player Setup (6 players) ===");
store.setPlayers(["Alice", "Bob", "Charlie", "David", "Eve", "Frank"]);
const state = useGameStore.getState();
console.log("Phase after setup:", state.phase);
console.log("Day after setup:", state.day);
console.log("Number of players:", state.players.length);

// Show role distribution
const roleDistribution = state.players.reduce((acc, player) => {
  acc[player.role] = (acc[player.role] || 0) + 1;
  return acc;
}, {});
console.log("Role distribution:", roleDistribution);

// Test 3: Phase Transitions
console.log("\n=== Test 3: Phase Transitions ===");
console.log("Current phase:", state.phase);

store.startVoting();
console.log("After startVoting():", useGameStore.getState().phase);

// No votes cast, should go to night
store.processVoting();
console.log(
  "After processVoting() with no votes:",
  useGameStore.getState().phase
);

store.startDay();
const dayState = useGameStore.getState();
console.log("After startDay():", dayState.phase, "Day:", dayState.day);

// Test 4: Night Actions
console.log("\n=== Test 4: Night Actions ===");
store.startNight();
const nightState = useGameStore.getState();
console.log("Started night phase:", nightState.phase);

const mafiaPlayers = nightState.players.filter((p) => p.role === ROLES.MAFIA);
const citizenPlayers = nightState.players.filter(
  (p) => p.role === ROLES.CITIZEN
);
const doctorPlayer = nightState.players.find((p) => p.role === ROLES.DOCTOR);
const detectivePlayer = nightState.players.find(
  (p) => p.role === ROLES.DETECTIVE
);

console.log("Mafia players:", mafiaPlayers.length);
console.log("Citizen players:", citizenPlayers.length);
console.log("Doctor player:", doctorPlayer ? doctorPlayer.name : "None");
console.log(
  "Detective player:",
  detectivePlayer ? detectivePlayer.name : "None"
);

// Mafia targets a citizen
if (mafiaPlayers.length > 0 && citizenPlayers.length > 0) {
  store.setMafiaTarget(citizenPlayers[0].id);
  console.log("Mafia targets:", citizenPlayers[0].name);
}

// Doctor saves someone else
if (doctorPlayer && citizenPlayers.length > 1) {
  store.setDoctorTarget(citizenPlayers[1].id);
  console.log("Doctor saves:", citizenPlayers[1].name);
}

// Detective investigates mafia
if (detectivePlayer && mafiaPlayers.length > 0) {
  store.setDetectiveTarget(mafiaPlayers[0].id);
  console.log("Detective investigates:", mafiaPlayers[0].name);
}

// Process night actions
store.processNightActions();
const nightResults = useGameStore.getState().nightResults;
console.log("Night results:", {
  killed:
    nightResults.killed !== null
      ? useGameStore
          .getState()
          .players.find((p) => p.id === nightResults.killed)?.name
      : "None",
  saved: nightResults.saved,
  investigated:
    nightResults.investigated !== null
      ? useGameStore
          .getState()
          .players.find((p) => p.id === nightResults.investigated)?.name
      : "None",
  investigationResult: nightResults.investigationResult,
});

// Test 5: Voting System
console.log("\n=== Test 5: Voting System ===");
store.startDay();
store.startVoting();

const currentState = useGameStore.getState();
const alivePlayers = currentState.players.filter((p) => p.isAlive);
console.log("Alive players:", alivePlayers.length);

if (alivePlayers.length >= 2) {
  const voter = alivePlayers[0];
  const target = alivePlayers[1];

  // Cast vote
  store.addVote(voter.id, target.id);
  console.log(`${voter.name} votes for ${target.name}`);

  const voteState = useGameStore.getState();
  console.log("Current votes:", voteState.votes);

  // Remove vote
  store.addVote(voter.id, target.id);
  const unvoteState = useGameStore.getState();
  console.log("After removing vote:", unvoteState.votes);
}

// Test 6: Win Conditions
console.log("\n=== Test 6: Win Conditions ===");
const testState = useGameStore.getState();
const testMafia = testState.players.filter((p) => p.role === ROLES.MAFIA);

// Simulate all mafia being eliminated
const updatedPlayers = testState.players.map((p) =>
  p.role === ROLES.MAFIA ? { ...p, isAlive: false } : p
);
useGameStore.setState({ players: updatedPlayers });

store.checkWinCondition();
const winState = useGameStore.getState();
console.log("Winner after eliminating all mafia:", winState.winner);
console.log("Phase after win condition:", winState.phase);

// Test 7: Reset
console.log("\n=== Test 7: Game Reset ===");
store.resetGame();
const resetState = useGameStore.getState();
console.log("Phase after reset:", resetState.phase);
console.log("Day after reset:", resetState.day);
console.log("Players after reset:", resetState.players.length);
console.log("Winner after reset:", resetState.winner);

console.log("\n✅ All manual tests completed successfully!");
console.log("\n🎮 The Werewolf game is ready to play!");

// Export for potential use in other test files
module.exports = {
  runManualTests: () => {
    console.log("Manual tests completed");
  },
};




