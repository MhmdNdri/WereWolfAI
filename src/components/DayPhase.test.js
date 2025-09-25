import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import DayPhase from "./DayPhase";
import { useGameStore } from "../store/gameStore";

// Mock the game store
jest.mock("../store/gameStore");

const mockStartVoting = jest.fn();
const mockClearRoleRevealFlags = jest.fn();

const mockPlayers = [
  { id: 0, name: "Alice", role: "Citizen", isAlive: true, revealRole: false },
  { id: 1, name: "Bob", role: "Mafia", isAlive: true, revealRole: false },
  { id: 2, name: "Charlie", role: "Doctor", isAlive: true, revealRole: false },
  { id: 3, name: "David", role: "Detective", isAlive: false, revealRole: true },
];

const mockNightResults = {
  killed: 3,
  saved: false,
  investigated: null,
  investigationResult: null,
};

beforeEach(() => {
  const mockState = {
    day: 2,
    players: mockPlayers,
    nightResults: mockNightResults,
    startVoting: mockStartVoting,
    startNight: jest.fn(),
    clearRoleRevealFlags: mockClearRoleRevealFlags,
    discussions: [],
    addDiscussion: jest.fn(),
    aiPlayers: [],
  };

  useGameStore.mockImplementation((selector) => {
    if (typeof selector === "function") {
      return selector(mockState);
    }
    return mockState;
  });

  mockStartVoting.mockClear();
  mockClearRoleRevealFlags.mockClear();
  window.alert = jest.fn();
});

describe("DayPhase", () => {
  test("renders day phase with correct day number", () => {
    render(<DayPhase />);

    expect(screen.getByText("Day 2")).toBeInTheDocument();
  });

  test("displays living players correctly", () => {
    render(<DayPhase />);

    expect(screen.getByText("Living Players (3)")).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByText("Charlie")).toBeInTheDocument();
  });

  test("displays dead players correctly", () => {
    render(<DayPhase />);

    expect(screen.getByText("Dead Players (1)")).toBeInTheDocument();
    expect(screen.getByText("David")).toBeInTheDocument();
  });

  test("shows night results button on day 2+", () => {
    render(<DayPhase />);

    expect(screen.getByText("Show Night Results")).toBeInTheDocument();
  });

  test("does not show night results button on day 1", () => {
    useGameStore.mockReturnValue({
      day: 1,
      players: mockPlayers,
      nightResults: mockNightResults,
      startVoting: mockStartVoting,
      clearRoleRevealFlags: mockClearRoleRevealFlags,
    });

    render(<DayPhase />);

    expect(screen.queryByText("Show Night Results")).not.toBeInTheDocument();
  });

  test("displays night results when button is clicked", () => {
    render(<DayPhase />);

    const showResultsButton = screen.getByText("Show Night Results");
    fireEvent.click(showResultsButton);

    expect(window.alert).toHaveBeenCalledWith(
      expect.stringContaining("Night 1 Results:")
    );
    expect(window.alert).toHaveBeenCalledWith(
      expect.stringContaining("David was killed by the Mafia.")
    );
    expect(window.alert).toHaveBeenCalledWith(
      expect.stringContaining("David was a Detective")
    );

    expect(mockClearRoleRevealFlags).toHaveBeenCalled();
  });

  test("shows saved message when player was saved", () => {
    const savedNightResults = {
      killed: 0,
      saved: true,
      investigated: null,
      investigationResult: null,
    };

    useGameStore.mockReturnValue({
      day: 2,
      players: mockPlayers,
      nightResults: savedNightResults,
      startVoting: mockStartVoting,
      clearRoleRevealFlags: mockClearRoleRevealFlags,
    });

    render(<DayPhase />);

    const showResultsButton = screen.getByText("Show Night Results");
    fireEvent.click(showResultsButton);

    expect(window.alert).toHaveBeenCalledWith(
      expect.stringContaining("Alice was attacked but saved by the Doctor!")
    );
  });

  test("shows nothing happened message when no events occurred", () => {
    const emptyNightResults = {
      killed: null,
      saved: false,
      investigated: null,
      investigationResult: null,
    };

    const playersNoReveal = mockPlayers.map((p) => ({
      ...p,
      revealRole: false,
    }));

    useGameStore.mockReturnValue({
      day: 2,
      players: playersNoReveal,
      nightResults: emptyNightResults,
      startVoting: mockStartVoting,
      clearRoleRevealFlags: mockClearRoleRevealFlags,
    });

    render(<DayPhase />);

    const showResultsButton = screen.getByText("Show Night Results");
    fireEvent.click(showResultsButton);

    expect(window.alert).toHaveBeenCalledWith(
      expect.stringContaining("Nothing happened during the night.")
    );
  });

  test("starts voting when button is clicked", () => {
    render(<DayPhase />);

    const startVotingButton = screen.getByText("Start Voting Phase");
    fireEvent.click(startVotingButton);

    expect(mockStartVoting).toHaveBeenCalled();
  });

  test("disables voting button when not enough players", () => {
    const fewPlayers = mockPlayers.slice(0, 2); // Only 2 alive players

    useGameStore.mockReturnValue({
      day: 2,
      players: fewPlayers,
      nightResults: mockNightResults,
      startVoting: mockStartVoting,
      clearRoleRevealFlags: mockClearRoleRevealFlags,
    });

    render(<DayPhase />);

    const startVotingButton = screen.getByText("Start Voting Phase");
    expect(startVotingButton).toBeDisabled();

    fireEvent.click(startVotingButton);
    expect(window.alert).toHaveBeenCalledWith(
      "Not enough players left to vote!"
    );
  });

  test("displays discussion time section", () => {
    render(<DayPhase />);

    expect(screen.getByText("Discussion Time")).toBeInTheDocument();
    expect(
      screen.getByText(/Players can now discuss and share information/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Remember: You need a majority vote/)
    ).toBeInTheDocument();
  });
});
