import express from "express";
import cors from "cors";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("scores.db");

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Initialize database inside startServer to catch errors
  let db: Database.Database;
  try {
    db = new Database("scores.db");
    console.log("Database initialized successfully");

    db.exec(`
      CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE
      );

      CREATE TABLE IF NOT EXISTS games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player1_id INTEGER,
        player2_id INTEGER,
        player1_score INTEGER,
        player2_score INTEGER,
        is_final INTEGER DEFAULT 0,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(player1_id) REFERENCES players(id),
        FOREIGN KEY(player2_id) REFERENCES players(id)
      );

      CREATE TABLE IF NOT EXISTS player_badges (
        player_id INTEGER,
        badge_name TEXT,
        earned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (player_id, badge_name),
        FOREIGN KEY(player_id) REFERENCES players(id)
      );
    `);

    // Seed players if they don't exist
    const seedPlayers = db.prepare("INSERT OR IGNORE INTO players (name) VALUES (?)");
    seedPlayers.run("Ameya v c (LEO XIII ENGLISH MEDUIM SCHOOL )");
    seedPlayers.run("kleon ansil(matha senoir secondary school)");

    // Migration: Update Player 2's name if it was the old typo version
    const updatePlayer2Typo = db.prepare("UPDATE players SET name = ? WHERE name = 'kleon ansil(matha senior senoir secondary school'");
    updatePlayer2Typo.run("kleon ansil(matha senoir secondary school)");
  } catch (err) {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  }

  app.use(express.json());
  app.use(cors());

  // Request logging
  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
  });

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.get("/api/players", (req, res) => {
    try {
      const players = db.prepare("SELECT * FROM players").all();
      res.json(players);
    } catch (err) {
      console.error("Error fetching players:", err);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  app.get("/api/scores", (req, res) => {
    try {
      const scores = db.prepare(`
        SELECT 
          g.id,
          p1.name as player1_name,
          p2.name as player2_name,
          g.player1_score,
          g.player2_score,
          g.timestamp
        FROM games g
        JOIN players p1 ON g.player1_id = p1.id
        JOIN players p2 ON g.player2_id = p2.id
        ORDER BY g.timestamp DESC
        LIMIT 50
      `).all();
      res.json(scores);
    } catch (err) {
      console.error("Error fetching scores:", err);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  /**
   * Checks and awards badges to a player based on their match history.
   * A badge is only awarded once per player.
   */
  const awardBadges = (playerId: number) => {
    const playerGames = db.prepare(`
      SELECT * FROM games 
      WHERE player1_id = ? OR player2_id = ? 
      ORDER BY timestamp ASC
    `).all(playerId, playerId);

    const existingBadges = db.prepare("SELECT badge_name FROM player_badges WHERE player_id = ?")
      .all(playerId)
      .map((b: any) => b.badge_name);

    const award = (name: string) => {
      if (!existingBadges.includes(name)) {
        db.prepare("INSERT OR IGNORE INTO player_badges (player_id, badge_name) VALUES (?, ?)")
          .run(playerId, name);
        console.log(`Badge awarded to player ${playerId}: ${name}`);
      }
    };

    // 1. Brain King: Player with the highest score in a match (ever recorded)
    const maxScoreRow = db.prepare("SELECT MAX(MAX(player1_score), MAX(player2_score)) as max_score FROM games").get();
    const playerMaxScoreRow = db.prepare(`
      SELECT MAX(CASE WHEN player1_id = ? THEN player1_score ELSE player2_score END) as p_max 
      FROM games WHERE player1_id = ? OR player2_id = ?
    `).get(playerId, playerId, playerId);
    
    if (playerMaxScoreRow.p_max && playerMaxScoreRow.p_max === maxScoreRow.max_score) {
      award("Brain King");
    }

    // 2. Dominant Win: Win with difference >= 25
    const hasDominantWin = db.prepare(`
      SELECT 1 FROM games 
      WHERE (player1_id = ? AND player1_score - player2_score >= 25)
         OR (player2_id = ? AND player2_score - player1_score >= 25)
      LIMIT 1
    `).get(playerId, playerId);
    if (hasDominantWin) award("Dominant Win");

    // 3. Win Streak: 3 or more matches consecutively
    let currentStreak = 0;
    let maxStreak = 0;
    playerGames.forEach((g: any) => {
      const isP1 = g.player1_id === playerId;
      const won = isP1 ? g.player1_score > g.player2_score : g.player2_score > g.player1_score;
      if (won) {
        currentStreak++;
        maxStreak = Math.max(maxStreak, currentStreak);
      } else {
        currentStreak = 0;
      }
    });
    if (maxStreak >= 3) award("Win Streak");

    // 4. Never Gave Up: Played >= 10 matches but has 2 or fewer wins
    const totalPlayed = playerGames.length;
    const totalWins = playerGames.filter((g: any) => {
      const isP1 = g.player1_id === playerId;
      return isP1 ? g.player1_score > g.player2_score : g.player2_score > g.player1_score;
    }).length;
    if (totalPlayed >= 10 && totalWins <= 2) award("Never Gave Up");

    // 5. First Blood: Win their first-ever match
    if (playerGames.length > 0) {
      const firstGame = playerGames[0];
      const isP1 = firstGame.player1_id === playerId;
      const wonFirst = isP1 ? firstGame.player1_score > firstGame.player2_score : firstGame.player2_score > firstGame.player1_score;
      if (wonFirst) award("First Blood");
    }

    // 6. Veteran: Played at least 25 matches
    if (totalPlayed >= 25) award("Veteran");

    // 7. Champion: Win a tournament or final match
    const wonFinal = db.prepare(`
      SELECT 1 FROM games 
      WHERE is_final = 1 AND (
        (player1_id = ? AND player1_score > player2_score) OR 
        (player2_id = ? AND player2_score > player1_score)
      )
      LIMIT 1
    `).get(playerId, playerId);
    if (wonFinal) award("Champion");
  };

  app.post("/api/scores", (req, res) => {
    try {
      const { player1_id, player2_id, player1_score, player2_score, is_final } = req.body;
      const insert = db.prepare(`
        INSERT INTO games (player1_id, player2_id, player1_score, player2_score, is_final)
        VALUES (?, ?, ?, ?, ?)
      `);
      const info = insert.run(player1_id, player2_id, player1_score, player2_score, is_final ? 1 : 0);
      
      // Award badges to both players
      awardBadges(player1_id);
      awardBadges(player2_id);
      
      res.json({ id: info.lastInsertRowid });
    } catch (err) {
      console.error("Error saving score:", err);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  app.get("/api/stats", (req, res) => {
    try {
      const stats = db.prepare(`
        SELECT 
          p.id,
          p.name,
          COUNT(g.id) as games_played,
          SUM(CASE 
            WHEN (p.id = g.player1_id AND g.player1_score > g.player2_score) OR 
                 (p.id = g.player2_id AND g.player2_score > g.player1_score) THEN 1 
            ELSE 0 
          END) as wins,
          SUM(CASE 
            WHEN (p.id = g.player1_id AND g.player1_score < g.player2_score) OR 
                 (p.id = g.player2_id AND g.player2_score < g.player1_score) THEN 1 
            ELSE 0 
          END) as losses,
          SUM(CASE 
            WHEN g.id IS NOT NULL AND g.player1_score = g.player2_score THEN 1 
            ELSE 0 
          END) as draws,
          SUM(CASE WHEN p.id = g.player1_id THEN g.player1_score ELSE g.player2_score END) as total_points
        FROM players p
        LEFT JOIN games g ON p.id = g.player1_id OR p.id = g.player2_id
        GROUP BY p.id
      `).all();

      // Fetch badges for each player
      const statsWithBadges = stats.map((s: any) => {
        const badges = db.prepare("SELECT badge_name FROM player_badges WHERE player_id = ?")
          .all(s.id)
          .map((b: any) => b.badge_name);
        return { ...s, badges };
      });

      res.json(statsWithBadges);
    } catch (err) {
      console.error("Error fetching stats:", err);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
