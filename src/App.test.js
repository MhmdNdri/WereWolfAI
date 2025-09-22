import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "./App";
import { useGameStore, PHASES } from "./store/gameStore";

// Mock the game store
jest.mock("./store/gameStore");

// Mock all phase components
jest.mock("./components/SetupPhase", () => {
  return function MockSetupPhase() {
    return <div data-testid="setup-phase">Setup Phase</div>;
  };
});

jest.mock("./components/DayPhase", () => {
  return function MockDayPhase() {
    return <div data-testid="day-phase">Day Phase</div>;
  };
});

jest.mock("./components/NightPhase", () => {
  return function MockNightPhase() {
    return <div data-testid="night-phase">Night Phase</div>;
  };
});

jest.mock("./components/VotingPhase", () => {
  return function MockVotingPhase() {
    return <div data-testid="voting-phase">Voting Phase</div>;
  };
});

jest.mock("./components/JailPhase", () => {
  return function MockJailPhase() {
    return <div data-testid="jail-phase">Jail Phase</div>;
  };
});

jest.mock("./components/GameOverPhase", () => {
  return function MockGameOverPhase() {
    return <div data-testid="game-over-phase">Game Over Phase</div>;
  };
});

describe("App", () => {
  test("renders app title", () => {
    useGameStore.mockReturnValue(PHASES.SETUP);

    render(<App />);

    expect(screen.getByText("🐺 Werewolf Game 🐺")).toBeInTheDocument();
  });

  test("renders SetupPhase when phase is SETUP", () => {
    useGameStore.mockReturnValue(PHASES.SETUP);

    render(<App />);

    expect(screen.getByTestId("setup-phase")).toBeInTheDocument();
  });

  test("renders DayPhase when phase is DAY", () => {
    useGameStore.mockReturnValue(PHASES.DAY);

    render(<App />);

    expect(screen.getByTestId("day-phase")).toBeInTheDocument();
  });

  test("renders NightPhase when phase is NIGHT", () => {
    useGameStore.mockReturnValue(PHASES.NIGHT);

    render(<App />);

    expect(screen.getByTestId("night-phase")).toBeInTheDocument();
  });

  test("renders VotingPhase when phase is VOTING", () => {
    useGameStore.mockReturnValue(PHASES.VOTING);

    render(<App />);

    expect(screen.getByTestId("voting-phase")).toBeInTheDocument();
  });

  test("renders JailPhase when phase is JAIL", () => {
    useGameStore.mockReturnValue(PHASES.JAIL);

    render(<App />);

    expect(screen.getByTestId("jail-phase")).toBeInTheDocument();
  });

  test("renders GameOverPhase when phase is GAME_OVER", () => {
    useGameStore.mockReturnValue(PHASES.GAME_OVER);

    render(<App />);

    expect(screen.getByTestId("game-over-phase")).toBeInTheDocument();
  });

  test("renders SetupPhase for unknown phase (default case)", () => {
    useGameStore.mockReturnValue("unknown_phase");

    render(<App />);

    expect(screen.getByTestId("setup-phase")).toBeInTheDocument();
  });

  test("applies correct CSS classes", () => {
    useGameStore.mockReturnValue(PHASES.SETUP);

    render(<App />);

    const mainDiv = screen
      .getByText("🐺 Werewolf Game 🐺")
      .closest("div").parentElement;
    expect(mainDiv).toHaveClass(
      "min-h-screen",
      "bg-gray-900",
      "text-white",
      "p-4"
    );

    const containerDiv = screen.getByText("🐺 Werewolf Game 🐺").closest("div");
    expect(containerDiv).toHaveClass("max-w-4xl", "mx-auto");

    const titleElement = screen.getByText("🐺 Werewolf Game 🐺");
    expect(titleElement).toHaveClass(
      "text-4xl",
      "font-bold",
      "text-center",
      "mb-8",
      "text-red-500"
    );
  });
});
