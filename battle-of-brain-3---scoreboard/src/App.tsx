import React, { useState, useEffect } from 'react';
import { 
  Trophy, 
  Users, 
  History, 
  TrendingUp, 
  Plus, 
  Minus, 
  Save, 
  RefreshCw,
  Brain,
  Zap,
  Target,
  Info,
  X
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface Player {
  id: number;
  name: string;
}

interface Game {
  id: number;
  player1_name: string;
  player2_name: string;
  player1_score: number;
  player2_score: number;
  timestamp: string;
}

interface Stat {
  id: number;
  name: string;
  games_played: number;
  wins: number;
  losses: number;
  draws: number;
  total_points: number;
  badges: string[];
}

const AVAILABLE_BADGES = [
  { name: 'Brain King', description: 'Player with the highest score in a match' },
  { name: 'Dominant Win', description: 'Win a match with a point difference of 25 or more' },
  { name: 'Win Streak', description: 'Win 3 or more matches consecutively' },
  { name: 'Never Gave Up', description: 'Play at least 10 matches with 2 or fewer wins' },
  { name: 'First Blood', description: 'Win your first-ever match' },
  { name: 'Veteran', description: 'Play at least 25 matches' },
  { name: 'Champion', description: 'Win a tournament or final match' },
];

const CLICK_SOUND_URL = 'https://www.soundjay.com/buttons/sounds/button-16.mp3';

const Logo = () => (
  <div className="flex items-center gap-2 group cursor-pointer">
    <div className="relative w-10 h-10 md:w-12 md:h-12">
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_0_8px_rgba(16,185,129,0.3)]">
        {/* Left Side - Blue/Circuitry */}
        <path 
          d="M50 10 C30 10 15 25 15 45 C15 65 30 80 50 80 L50 10" 
          fill="#3b82f6" 
          className="opacity-90"
        />
        {/* Right Side - Red/Organic */}
        <path 
          d="M50 10 C70 10 85 25 85 45 C85 65 70 80 50 80 L50 10" 
          fill="#ef4444" 
          className="opacity-90"
        />
        {/* Circuit lines on left */}
        <path d="M25 40 H35 M25 50 H40 M30 60 H45" stroke="white" strokeWidth="2" strokeLinecap="round" />
        {/* Organic curves on right */}
        <path d="M65 35 Q75 45 65 55 M70 45 Q80 55 70 65" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
      <div className="absolute inset-0 bg-emerald-500/20 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
    </div>
    <div className="flex flex-col -space-y-1">
      <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-[0.2em] leading-none">Battle of</span>
      <span className="text-xl font-black tracking-tighter text-white leading-none">BRAIN</span>
    </div>
  </div>
);

export default function App() {
  const [view, setView] = useState<'dashboard' | 'profiles'>('dashboard');
  const [showBadgeInfo, setShowBadgeInfo] = useState(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [stats, setStats] = useState<Stat[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [p1Score, setP1Score] = useState(0);
  const [p2Score, setP2Score] = useState(0);
  const [isFinal, setIsFinal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeWinStreakTip, setActiveWinStreakTip] = useState<number | null>(null);

  const playClick = () => {
    const audio = new Audio(CLICK_SOUND_URL);
    audio.volume = 0.4;
    audio.play().catch(e => console.log('Audio play blocked:', e));
  };

  const fetchData = async (retries = 3) => {
    try {
      console.log('Fetching data from API...');
      const [playersRes, gamesRes, statsRes] = await Promise.all([
        fetch('/api/players').then(r => {
          if (!r.ok) throw new Error(`Players API failed: ${r.status}`);
          return r.json();
        }),
        fetch('/api/scores').then(r => {
          if (!r.ok) throw new Error(`Scores API failed: ${r.status}`);
          return r.json();
        }),
        fetch('/api/stats').then(r => {
          if (!r.ok) throw new Error(`Stats API failed: ${r.status}`);
          return r.json();
        })
      ]);
      
      setPlayers(playersRes);
      setGames(gamesRes);
      setStats(statsRes);
      console.log('Data fetched successfully');
      setLoading(false);
    } catch (error) {
      console.error('Error fetching data:', error);
      if (retries > 0) {
        console.log(`Retrying... (${retries} attempts left)`);
        setTimeout(() => fetchData(retries - 1), 1000);
      } else {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchData(5);
  }, []);

  const handleSubmitScore = async () => {
    if (players.length < 2) return;
    setIsSubmitting(true);
    try {
      await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          player1_id: players[0].id,
          player2_id: players[1].id,
          player1_score: p1Score,
          player2_score: p2Score,
          is_final: isFinal
        })
      });
      setP1Score(0);
      setP2Score(0);
      setIsFinal(false);
      await fetchData();
    } catch (error) {
      console.error('Error submitting score:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const chartData = [...games].reverse().map((g, i) => ({
    name: `Game ${i + 1}`,
    p1: g.player1_score,
    p2: g.player2_score,
  }));

  const parseName = (fullName: string) => {
    const match = fullName.match(/(.*?)\s*\((.*)\)/);
    if (match) {
      return { name: match[1].trim(), school: match[2].trim() };
    }
    return { name: fullName, school: 'Unknown Academy' };
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0a0a]">
        <div className="flex flex-col items-center gap-4">
          <RefreshCw className="w-8 h-8 text-emerald-500 animate-spin" />
          <p className="text-zinc-400 font-mono text-xs uppercase tracking-widest">Initializing Neural Link...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-8 max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800 pb-8">
        <div className="flex flex-col gap-6">
          <Logo />
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-emerald-500/10 rounded-lg">
                <Brain className="w-6 h-6 text-emerald-500" />
              </div>
              <span className="text-xs font-mono text-emerald-500 uppercase tracking-[0.3em]">Neural Combat System</span>
            </div>
            <h1 className="text-4xl md:text-6xl font-bold tracking-tighter text-white">
              BATTLE OF BRAIN <span className="text-emerald-500">3</span>
            </h1>
          </div>
          
          <nav className="flex items-center gap-4 mt-6">
            <button 
              onClick={() => { playClick(); setView('dashboard'); }}
              className={cn(
                "px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-widest transition-all",
                view === 'dashboard' ? "bg-emerald-500 text-black font-bold" : "text-zinc-500 hover:text-white"
              )}
            >
              Dashboard
            </button>
            <button 
              onClick={() => { playClick(); setView('profiles'); }}
              className={cn(
                "px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-widest transition-all",
                view === 'profiles' ? "bg-emerald-500 text-black font-bold" : "text-zinc-500 hover:text-white"
              )}
            >
              Player Profiles
            </button>
            <button 
              onClick={() => { playClick(); setShowBadgeInfo(true); }}
              className="ml-auto flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-widest text-zinc-500 hover:text-emerald-500 transition-all border border-zinc-800 hover:border-emerald-500/50"
            >
              <Info className="w-3 h-3" />
              Badge Guide
            </button>
          </nav>
        </div>
        <div className="flex items-center gap-6 text-zinc-500 font-mono text-xs uppercase tracking-wider">
          <div className="flex flex-col items-end">
            <span className="opacity-50">System Status</span>
            <span className="text-emerald-500">Operational</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="opacity-50">Active Session</span>
            <span className="text-white">#{games.length + 1}</span>
          </div>
        </div>
      </header>

      {view === 'dashboard' ? (
        /* Main Grid */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Score Entry & Stats */}
          <div className="lg:col-span-4 space-y-8">
            {/* Score Entry Card */}
            <section className="glass rounded-2xl p-6 neon-border">
              <div className="flex items-center gap-2 mb-6">
                <Zap className="w-4 h-4 text-emerald-500" />
                <h2 className="text-sm font-semibold uppercase tracking-wider">Record Match</h2>
              </div>
              
              <div className="space-y-6">
                {[0, 1].map((idx) => (
                  <div key={idx} className="space-y-3">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-mono text-zinc-500 uppercase">{players[idx]?.name || `Player ${idx + 1}`}</label>
                      <span className="text-2xl font-mono font-bold text-white">
                        {idx === 0 ? p1Score : p2Score}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => { playClick(); idx === 0 ? setP1Score(Math.max(0, p1Score - 1)) : setP2Score(Math.max(0, p2Score - 1)); }}
                        className="flex-1 h-12 flex items-center justify-center rounded-xl bg-zinc-800 hover:bg-zinc-700 transition-colors"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => { playClick(); idx === 0 ? setP1Score(p1Score + 1) : setP2Score(p2Score + 1); }}
                        className="flex-1 h-12 flex items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                <button 
                  onClick={() => { playClick(); handleSubmitScore(); }}
                  disabled={isSubmitting}
                  className="w-full h-14 bg-emerald-500 text-black font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-emerald-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-4 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                >
                  {isSubmitting ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                  SUBMIT RESULTS
                </button>

                <div className="flex items-center gap-2 mt-4 px-1">
                  <input 
                    type="checkbox" 
                    id="isFinal" 
                    checked={isFinal}
                    onChange={(e) => setIsFinal(e.target.checked)}
                    className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-emerald-500 focus:ring-emerald-500"
                  />
                  <label htmlFor="isFinal" className="text-[10px] font-mono text-zinc-500 uppercase cursor-pointer">Tournament / Final Match</label>
                </div>
              </div>
            </section>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 gap-4">
              {stats.map((stat, i) => (
                <div key={i} className="glass rounded-2xl p-4 border-l-4 border-emerald-500">
                  <p className="text-[10px] font-mono text-zinc-500 uppercase mb-1">{parseName(stat.name).name}</p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-white">{stat.wins}</span>
                    <span className="text-[10px] text-zinc-500 uppercase">Wins</span>
                  </div>
                  <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-emerald-500" 
                      style={{ width: `${(stat.wins / (stat.games_played || 1)) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Analytics & History */}
          <div className="lg:col-span-8 space-y-8">
            {/* Performance Chart */}
            <section className="glass rounded-2xl p-6">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                  <h2 className="text-sm font-semibold uppercase tracking-wider">Performance Analytics</h2>
                </div>
                <div className="flex items-center gap-4 text-[10px] font-mono uppercase">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="text-zinc-400">Player 1</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-zinc-600" />
                    <span className="text-zinc-400">Player 2</span>
                  </div>
                </div>
              </div>
              
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorP1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis 
                      dataKey="name" 
                      stroke="#52525b" 
                      fontSize={10} 
                      tickLine={false} 
                      axisLine={false} 
                    />
                    <YAxis 
                      stroke="#52525b" 
                      fontSize={10} 
                      tickLine={false} 
                      axisLine={false}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px' }}
                      itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="p1" 
                      stroke="#10b981" 
                      strokeWidth={2}
                      fillOpacity={1} 
                      fill="url(#colorP1)" 
                    />
                    <Area 
                      type="monotone" 
                      dataKey="p2" 
                      stroke="#52525b" 
                      strokeWidth={2}
                      fill="transparent" 
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Recent History Table */}
            <section className="glass rounded-2xl overflow-hidden">
              <div className="p-6 border-b border-zinc-800 flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-500" />
                <h2 className="text-sm font-semibold uppercase tracking-wider">Match History</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-zinc-900/50">
                      <th className="px-6 py-4 text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Timestamp</th>
                      <th className="px-6 py-4 text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Matchup</th>
                      <th className="px-6 py-4 text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Score</th>
                      <th className="px-6 py-4 text-[10px] font-mono text-zinc-500 uppercase tracking-wider text-right">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/50">
                    {games.map((game) => {
                      const p1Won = game.player1_score > game.player2_score;
                      const p2Won = game.player2_score > game.player1_score;
                      const isDraw = game.player1_score === game.player2_score;

                      return (
                        <tr key={game.id} className="hover:bg-zinc-800/30 transition-colors group">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="text-xs font-mono text-zinc-500">
                              {format(new Date(game.timestamp), 'MMM d, HH:mm')}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2 text-sm">
                              <span className={cn(p1Won ? "text-emerald-500 font-bold" : "text-zinc-400")}>{parseName(game.player1_name).name}</span>
                              <span className="text-zinc-600 text-[10px] font-mono">VS</span>
                              <span className={cn(p2Won ? "text-emerald-500 font-bold" : "text-zinc-400")}>{parseName(game.player2_name).name}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-1 font-mono text-sm">
                              <span className={cn(p1Won && "text-emerald-500")}>{game.player1_score}</span>
                              <span className="text-zinc-700">-</span>
                              <span className={cn(p2Won && "text-emerald-500")}>{game.player2_score}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className={cn(
                              "text-[10px] font-mono px-2 py-1 rounded uppercase tracking-tighter",
                              isDraw ? "bg-zinc-800 text-zinc-400" : "bg-emerald-500/10 text-emerald-500"
                            )}>
                              {isDraw ? "Draw" : p1Won ? "P1 Victory" : "P2 Victory"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {games.length === 0 && (
                <div className="p-12 text-center">
                  <Target className="w-12 h-12 text-zinc-800 mx-auto mb-4" />
                  <p className="text-zinc-500 font-mono text-sm">No combat data recorded yet.</p>
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* Profiles View */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {stats.map((stat, i) => {
            const { name, school } = parseName(stat.name);
            return (
              <section key={i} className="glass rounded-3xl p-8 neon-border relative overflow-hidden group">
                {/* Background Accent */}
                <div className="absolute -right-12 -top-12 w-48 h-48 bg-emerald-500/5 rounded-full blur-3xl group-hover:bg-emerald-500/10 transition-all" />
                
                <div className="relative z-10 space-y-8">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Users className="w-4 h-4 text-emerald-500" />
                        <span className="text-[10px] font-mono text-emerald-500 uppercase tracking-widest">Player Profile</span>
                      </div>
                      <h2 className="text-3xl font-bold text-white tracking-tight">{name}</h2>
                      <p className="text-zinc-500 font-mono text-xs uppercase mt-1">{school}</p>
                    </div>
                    <div className="w-16 h-16 rounded-2xl bg-zinc-800 flex items-center justify-center border border-zinc-700">
                      <Trophy className={cn("w-8 h-8", i === 0 ? "text-emerald-500" : "text-zinc-600")} />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="bg-zinc-900/50 rounded-2xl p-4 border border-zinc-800">
                      <p className="text-[10px] font-mono text-zinc-500 uppercase mb-1">Wins</p>
                      <p className="text-2xl font-bold text-emerald-500">{stat.wins}</p>
                    </div>
                    <div className="bg-zinc-900/50 rounded-2xl p-4 border border-zinc-800">
                      <p className="text-[10px] font-mono text-zinc-500 uppercase mb-1">Losses</p>
                      <p className="text-2xl font-bold text-red-500/80">{stat.losses}</p>
                    </div>
                    <div className="bg-zinc-900/50 rounded-2xl p-4 border border-zinc-800">
                      <p className="text-[10px] font-mono text-zinc-500 uppercase mb-1">Draws</p>
                      <p className="text-2xl font-bold text-zinc-400">{stat.draws}</p>
                    </div>
                  </div>

                  {/* Badges Section */}
                  <div className="space-y-3 relative">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Trophy className="w-3 h-3 text-emerald-500" />
                        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Neural Achievements</span>
                      </div>
                      <button 
                        onClick={() => { 
                          playClick(); 
                          setActiveWinStreakTip(activeWinStreakTip === stat.id ? null : stat.id);
                          if (activeWinStreakTip !== stat.id) {
                            setTimeout(() => setActiveWinStreakTip(null), 3000);
                          }
                        }}
                        className="p-1 hover:bg-zinc-800 rounded-lg text-zinc-600 hover:text-emerald-500 transition-all border border-transparent hover:border-emerald-500/20"
                        title="Win Streak Info"
                      >
                        <Info className="w-3 h-3" />
                      </button>
                    </div>

                    <AnimatePresence>
                      {activeWinStreakTip === stat.id && (
                        <motion.div 
                          initial={{ opacity: 0, y: 5, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 5, scale: 0.95 }}
                          className="absolute bottom-full right-0 mb-2 z-20 w-48 p-3 glass rounded-xl border border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <Zap className="w-3 h-3 text-emerald-500" />
                            <span className="text-[10px] font-mono text-emerald-500 font-bold uppercase">Win Streak</span>
                          </div>
                          <p className="text-[10px] text-zinc-400 leading-tight">
                            Awarded for winning 3 or more matches consecutively.
                          </p>
                          <div className="absolute top-full right-4 w-2 h-2 bg-[#18181b] border-r border-b border-emerald-500/30 rotate-45 -translate-y-1" />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="flex flex-wrap gap-2">
                      {stat.badges && stat.badges.length > 0 ? (
                        stat.badges.map((badge, bi) => (
                          <div 
                            key={bi}
                            className="px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2 group/badge"
                          >
                            <Zap className="w-3 h-3 text-emerald-500" />
                            <span className="text-[10px] font-mono text-emerald-500 font-bold uppercase tracking-tighter">{badge}</span>
                          </div>
                        ))
                      ) : (
                        <span className="text-[10px] font-mono text-zinc-700 uppercase italic">No badges earned yet</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex justify-between items-end">
                      <div>
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Win Rate</p>
                        <p className="text-xl font-bold text-white">
                          {Math.round((stat.wins / (stat.games_played || 1)) * 100)}%
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Total Points</p>
                        <p className="text-xl font-bold text-white">{stat.total_points}</p>
                      </div>
                    </div>
                    <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" 
                        style={{ width: `${(stat.wins / (stat.games_played || 1)) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-6 border-t border-zinc-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <History className="w-3 h-3 text-zinc-600" />
                      <span className="text-[10px] font-mono text-zinc-600 uppercase">Games Played: {stat.games_played}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[...Array(5)].map((_, j) => (
                        <div 
                          key={j} 
                          className={cn(
                            "w-1.5 h-1.5 rounded-full",
                            j < stat.wins ? "bg-emerald-500" : "bg-zinc-800"
                          )} 
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Badge Info Modal */}
      <AnimatePresence>
        {showBadgeInfo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowBadgeInfo(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg glass rounded-3xl p-8 neon-border overflow-hidden"
            >
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-500/10 rounded-lg">
                    <Trophy className="w-5 h-5 text-emerald-500" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white tracking-tight">Badge Guide</h2>
                    <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Neural Achievement Criteria</p>
                  </div>
                </div>
                <button 
                  onClick={() => { playClick(); setShowBadgeInfo(false); }}
                  className="p-2 hover:bg-zinc-800 rounded-lg transition-colors text-zinc-500 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                {AVAILABLE_BADGES.map((badge, i) => (
                  <div key={i} className="flex items-start gap-4 p-4 rounded-2xl bg-zinc-900/50 border border-zinc-800 group hover:border-emerald-500/30 transition-all">
                    <div className="mt-1 p-1.5 rounded-lg bg-emerald-500/5 text-emerald-500 group-hover:bg-emerald-500/10 transition-all">
                      <Zap className="w-3 h-3" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-1">{badge.name}</h3>
                      <p className="text-xs text-zinc-500 leading-relaxed">{badge.description}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-8 pt-6 border-t border-zinc-800 text-center">
                <p className="text-[10px] font-mono text-zinc-600 uppercase tracking-widest">
                  Badges are awarded automatically upon match submission
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
