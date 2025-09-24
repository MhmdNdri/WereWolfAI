# 🐺 Werewolf Game

A digital implementation of the classic Werewolf (Mafia) party game using React, Tailwind CSS, and Zustand for state management. The app acts as the game moderator and supports hot-seat gameplay for 4-12 players.

## 🎮 How to Play

### Game Setup

- Enter 4-12 players (mix of humans and AI)
- **AI Players**: Add intelligent AI agents powered by Grok or OpenAI
  - Click "🤖 Add Player (Grok)" or "🤖 Add Player (OpenAI)" to add AI players
  - AI players get random names and participate fully in the game
  - AI agents make strategic decisions based on game state and discussion
- **API Configuration**: Set up `REACT_APP_GROK_API_KEY` and `REACT_APP_OPENAI_API_KEY` in `.env` file
- Roles are automatically assigned:
  - **Mafia**: √(players) rounded (special case: 4 players = 1 Mafia)
  - **Doctor**: Available with 6+ players
  - **Detective**: Available with 6+ players
  - **Citizens**: Fill remaining slots

### Game Flow

#### Day 1 (Special Rules)

- Players discuss and share information
- Each living player must submit exactly one text message (pass-device flow)
- Messages appear immediately in the Discussion panel (left side)
- **No voting phase** - after discussion, proceed directly to Night 1

#### Day Phase (Day 2 onwards)

- Players discuss and share information
- Each living player must submit exactly one text message (pass-device flow)
- Messages appear immediately in the Discussion panel (left side)
- Proceed to voting is disabled until all living players have submitted
- Vote to send suspected players to jail
- Majority vote (more than half) sends players to jail

#### Voting Phase

- Each player can vote for multiple people
- Players with majority votes go to jail
- If no one gets majority, proceed to night

#### Jail Phase

- Before voting, each jailed player must submit exactly one text message
- Discussion panel remains visible and updates live during Jail
- After all jailed players have spoken, all living players vote to eliminate one jailed player
- Ties are resolved randomly
- Eliminated player's role is revealed after the next night

#### Night 1 (Special Rules)

- **Mafia**: Only team reveal - mafia members learn who their teammates are
- **No target selection** - no eliminations occur on the first night
- **No Doctor or Detective actions** - these roles do not act on the first night

#### Night Phase (Night 2 onwards)

- **Mafia**: Choose one player to eliminate
- **Doctor**: Save one player (restrictions apply)
  - Cannot save same person on consecutive nights
  - Each player can only be saved once during the entire game
- **Detective**: Investigate one player (learns if they're Mafia)

### Win Conditions

- **Citizens win**: All Mafia eliminated
- **Mafia wins**: Mafia equal or outnumber Citizens

## 🤖 AI System Architecture

The AI system implements a five-module architecture for intelligent gameplay:

### **Modules Overview**

1. **Observer** - Monitors game events and discussion in real-time
2. **Memory** - Maintains probabilistic beliefs about player roles (0-1 suspicion levels)
3. **Deduction Engine** - Updates beliefs based on voting patterns and discussion analysis
4. **Strategist** - Makes strategic decisions for voting, night actions, and discussion
5. **Communicator** - Generates natural language responses using LLM APIs

### **AI Capabilities**

- **Probabilistic Reasoning**: Maintains suspicion levels for each player being Mafia
- **Strategic Voting**: Votes based on accumulated evidence and risk assessment
- **Role-Appropriate Discussion**: Generates contextually relevant discussion messages
- **Night Action Logic**: Doctor protects likely innocents, Detective investigates suspicious players
- **Mafia Coordination**: Multiple AI mafia coordinate their strategies (when implemented)

### **Technical Implementation**

- **Sequential Discussion**: AI responds on their turn like human players
- **Real-time Processing**: Processes discussion and makes decisions with 1-second delays
- **Fallback Handling**: Graceful degradation when API calls fail
- **Multi-Provider Support**: Both Grok (xAI) and OpenAI GPT models supported

### **API Configuration**

Create a `.env` file with your API keys:

```bash
REACT_APP_GROK_API_KEY=your_grok_api_key_here
REACT_APP_OPENAI_API_KEY=your_openai_api_key_here
```

The system will automatically detect configured APIs and enable corresponding AI player options.

## 🚀 Getting Started

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn

### Installation

```bash
# Clone or download the project
cd WereWolfNonAi

# Install dependencies
npm install

# Start the development server
npm start
```

The game will open at [http://localhost:3000](http://localhost:3000)

## 🎯 Features

- **Hot-seat gameplay**: Pass device between players for private actions
- **Role-based actions**: Different abilities for Mafia, Doctor, and Detective
- **Complex voting system**: Multi-vote elimination with jail mechanics
- **Discussion system**: Per-day and per-jail text submissions with a live log panel
- **Automatic moderation**: App handles all game logic and rule enforcement
- **Responsive design**: Works on desktop and mobile devices
- **Visual feedback**: Clear indicators for player status and game state

## 🛠️ Technology Stack

- **React**: Frontend framework
- **Zustand**: State management
- **Tailwind CSS**: Styling and UI components
- **JavaScript**: Game logic and interactions

## 📱 Game Interface

The game features a dark theme optimized for group play with:

- Clear phase indicators
- Player status tracking (alive/dead)
- Vote tallying and results
- Discussion panel (left side) showing current day and jail discussions
- Role-based action screens
- Game results and statistics

## 🎲 Game Rules Details

### Mafia Count Calculation

- 4 players: 1 Mafia (special case)
- 5+ players: √(player count) rounded
  - If √ ≤ 2.5: round down
  - If √ > 2.5: round up

### Doctor Restrictions

- Cannot save the same person on consecutive nights
- Each player can only be saved once per game
- Can save themselves (with same restrictions)

### Voting Mechanics

- First round: Multiple votes allowed per player
- Majority threshold: More than half of living players
- Jail round: Single vote per player for elimination
- Ties in jail resolved randomly

## 📝 Discussion System

- During each Day, every living player submits exactly one text message (max 500 characters). Messages appear immediately in a persistent Discussion panel visible during Day.
- During Jail, each jailed player submits exactly one text message before the jail voting begins. The Discussion panel is also visible and updates live.
- Progression is gated until all required speakers have submitted (all living players in Day; all jailed players in Jail).

### Data Model

The state includes a `discussions` log and a `jailRound` counter:

```json
{
  "discussions": [
    {
      "id": "string",
      "day": 1,
      "phase": "day" | "jail",
      "jailRound": 1, // null for day entries
      "playerId": 3,
      "text": "What the player said...", // up to 500 chars
      "timestamp": "2025-09-20T12:34:56.789Z"
    }
  ],
  "jailRound": 0
}
```

Notes:

- `jailRound` increments each time a new Jail phase starts within a day; it resets to 0 when a new Day starts.
- Messages are immutable (no edits/deletes) to keep logs consistent for future AI agent features.

Enjoy your game of Werewolf! 🐺
