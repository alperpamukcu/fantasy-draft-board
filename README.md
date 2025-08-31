# 🏈 Fantasy Draft Board (NFL, Half-PPR Snake)

An interactive **NFL Fantasy Draft Board** built with React + Vite.  
It allows you to run mock drafts with **customizable player data** (via FantasyPros CSV, Google Sheets CSV, or Sleeper API).

## ✨ Features
- **Player List**
  - Load player data from FantasyPros CSV / Google Sheets CSV  
  - Shows ADP, Rank, ⭐ Stars, and News/Notes  
  - Team-based color borders + official logos  
- **Draft Board (Snake Draft)**
  - Adjustable team count and round count  
  - Drag & Drop player assignment to draft slots  
  - Undo, Delete, and Reset options  
  - Highlighted “Predicted Next Player” suggestion  
- **Roster Management**
  - Team positional needs (QB/RB/WR/TE/K/DST) with colored indicators (red/orange/green)  
  - Personal roster always visible on the right panel  
  - Flex slot suggestions based on WR/RB/TE depth  
- **UI / UX**
  - Dark mode & Light mode (gray/white theme)  
  - Optimized layout for 16:9 screens  
  - Clean and professional interface  

## 🛠️ Installation
```bash
# Clone the repository
git clone https://github.com/<your-username>/fantasy-draft-board.git
cd fantasy-draft-board

# Install dependencies
npm install

# Start development server
npm run dev
