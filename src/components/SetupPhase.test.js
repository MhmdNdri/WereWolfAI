import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import SetupPhase from "./SetupPhase";
import { useGameStore } from "../store/gameStore";

// Mock the game store
jest.mock("../store/gameStore");

const mockSetPlayers = jest.fn();

beforeEach(() => {
  useGameStore.mockReturnValue(mockSetPlayers);
  mockSetPlayers.mockClear();
});

describe("SetupPhase", () => {
  test("renders setup phase with no initial players", () => {
    render(<SetupPhase />);

    expect(screen.getByText("Game Setup")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Add 4-12 players (mix of humans and AI) to start the game"
      )
    ).toBeInTheDocument();

    // Should have no initial input fields
    const inputs = screen.queryAllByPlaceholderText(/Enter name for Player/);
    expect(inputs).toHaveLength(0);
  });

  test("allows adding players up to 12", () => {
    render(<SetupPhase />);

    const addButton = screen.getByText("Add Player");

    // Add players until we reach 12
    for (let i = 0; i < 12; i++) {
      fireEvent.click(addButton);
    }

    const inputs = screen.getAllByPlaceholderText(/Enter name for Player/);
    expect(inputs).toHaveLength(12);

    // Add button should be disabled at 12 players
    expect(addButton).toBeDisabled();
  });

  test("allows removing players down to 0", () => {
    render(<SetupPhase />);

    const addButton = screen.getByText("Add Player");
    const removeButton = screen.getByText("Remove Player");

    // Add 4 players first
    for (let i = 0; i < 4; i++) {
      fireEvent.click(addButton);
    }

    let inputs = screen.getAllByPlaceholderText(/Enter name for Player/);
    expect(inputs).toHaveLength(4);

    // Remove players back to 0
    for (let i = 0; i < 4; i++) {
      fireEvent.click(removeButton);
    }

    inputs = screen.queryAllByPlaceholderText(/Enter name for Player/);
    expect(inputs).toHaveLength(0);

    // Remove button should be disabled at 0 players
    expect(removeButton).toBeDisabled();
  });

  test("updates player names when typing", () => {
    render(<SetupPhase />);

    const addButton = screen.getByText("Add Player");
    fireEvent.click(addButton); // Add one player first

    const inputs = screen.getAllByPlaceholderText(/Enter name for Player/);
    const firstInput = inputs[0];

    fireEvent.change(firstInput, { target: { value: "Alice" } });
    expect(firstInput.value).toBe("Alice");
  });

  test("shows alert for invalid player count", () => {
    // Mock alert
    window.alert = jest.fn();

    render(<SetupPhase />);

    const startButton = screen.getByText("Start Game");
    fireEvent.click(startButton);

    expect(window.alert).toHaveBeenCalledWith(
      "Please have 4-12 valid players (AI players are automatically valid)"
    );
  });

  test("calls setPlayers with valid names", () => {
    render(<SetupPhase />);

    const addButton = screen.getByText("Add Player");

    // Add 4 players first
    for (let i = 0; i < 4; i++) {
      fireEvent.click(addButton);
    }

    const inputs = screen.getAllByPlaceholderText(/Enter name for Player/);

    // Fill in player names
    fireEvent.change(inputs[0], { target: { value: "Alice" } });
    fireEvent.change(inputs[1], { target: { value: "Bob" } });
    fireEvent.change(inputs[2], { target: { value: "Charlie" } });
    fireEvent.change(inputs[3], { target: { value: "David" } });

    const startButton = screen.getByText("Start Game");
    fireEvent.click(startButton);

    expect(mockSetPlayers).toHaveBeenCalledWith([
      "Alice",
      "Bob",
      "Charlie",
      "David",
    ]);
  });

  test("filters out empty names", () => {
    render(<SetupPhase />);

    const addButton = screen.getByText("Add Player");

    // Add 4 players first
    for (let i = 0; i < 4; i++) {
      fireEvent.click(addButton);
    }

    const inputs = screen.getAllByPlaceholderText(/Enter name for Player/);

    // Fill in only some player names
    fireEvent.change(inputs[0], { target: { value: "Alice" } });
    fireEvent.change(inputs[1], { target: { value: "" } });
    fireEvent.change(inputs[2], { target: { value: "Charlie" } });
    fireEvent.change(inputs[3], { target: { value: "David" } });

    const startButton = screen.getByText("Start Game");
    fireEvent.click(startButton);

    // Should show alert since only 3 valid names
    expect(window.alert).toHaveBeenCalledWith(
      "Please have 4-12 valid players (AI players are automatically valid)"
    );
  });

  test("displays game rules", () => {
    render(<SetupPhase />);

    expect(screen.getByText("Game Rules:")).toBeInTheDocument();
    expect(
      screen.getByText(/Mafia count: √\(players\) rounded/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Doctor and Detective appear with 6\+ players/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Doctor can save someone each night/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Detective investigates one player per night/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Majority vote sends players to jail/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Win: Citizens eliminate all Mafia/)
    ).toBeInTheDocument();
  });
});
