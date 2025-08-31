import React, { useEffect, useMemo, useRef, useState } from "react";
import Papa from "papaparse";

/**
 * NFL Fantasy Draft Board — Pro (Rank + CSV)
 * - Bye-week yığılma uyarısı kaldırıldı
 * - Geniş ve ferah board (max-w 2100, hücre h-32)
 * - Tier etiketi yalnıza CSV'de gerçek Tier varsa (T4 bug fix)
 * - Logo dosyaları: public/logos/<Full_Team_Name_With_Underscores>.svg
 * - JAX: Jacksonville_Jaguars
 * - Takım rengi çerçeveleri kalın
 * - Açık tema gri/beyaz ağırlıklı
 */

function classNames(...xs){ return xs.filter(Boolean).join(" "); }
function snakeTeamForPick(ix, teams){ const r=Math.floor(ix/teams); const pos=ix%teams; return r%2===0?pos:teams-1-pos; }
function useLocalStorage(key, initialValue){
  const [v,setV]=useState(()=>{ try{const s=localStorage.getItem(key); return s?JSON.parse(s):initialValue;}catch{return initialValue;}});
  useEffect(()=>{ localStorage.setItem(key, JSON.stringify(v)); },[key,v]);
  return [v,setV];
}

/** Takım renkleri ve ABBR -> tam isim map’i */
const TEAM_COLORS = {
  ARI:["#97233F","#000000"], ATL:["#A71930","#000000"], BAL:["#241773","#9E7C0C"],
  BUF:["#00338D","#C60C30"], CAR:["#0085CA","#101820"], CHI:["#0B162A","#C83803"],
  CIN:["#FB4F14","#000000"], CLE:["#311D00","#FF3C00"], DAL:["#041E42","#869397"],
  DEN:["#FB4F14","#002244"], DET:["#0076B6","#B0B7BC"], GB:["#203731","#FFB612"],
  HOU:["#03202F","#A71930"], IND:["#002C5F","#A2AAAD"], JAX:["#006778","#9F792C"],
  KC:["#E31837","#FFB81C"], LAC:["#0080C6","#FFC20E"], LAR:["#003594","#FFA300"],
  LV:["#A5ACAF","#000000"], MIA:["#008E97","#FC4C02"], MIN:["#4F2683","#FFC62F"],
  NE:["#002244","#C60C30"], NO:["#D3BC8D","#101820"], NYG:["#0B2265","#A71930"],
  NYJ:["#125740","#000000"], PHI:["#004C54","#A5ACAF"], PIT:["#FFB612","#101820"],
  SF:["#AA0000","#B3995D"], SEA:["#002244","#69BE28"], TB:["#D50A0A","#34302B"],
  TEN:["#0C2340","#4B92DB"], WAS:["#5A1414","#FFB612"]
};
/** ABBR -> FullName_With_Underscores (logo dosya adı) */
const TEAM_NAME_FILE = {
  ARI:"Arizona_Cardinals", ATL:"Atlanta_Falcons", BAL:"Baltimore_Ravens",
  BUF:"Buffalo_Bills", CAR:"Carolina_Panthers", CHI:"Chicago_Bears",
  CIN:"Cincinnati_Bengals", CLE:"Cleveland_Browns", DAL:"Dallas_Cowboys",
  DEN:"Denver_Broncos", DET:"Detroit_Lions", GB:"Green_Bay_Packers",
  HOU:"Houston_Texans", IND:"Indianapolis_Colts", JAX:"Jacksonville_Jaguars",
  KC:"Kansas_City_Chiefs", LAC:"Los_Angeles_Chargers", LAR:"Los_Angeles_Rams",
  LV:"Las_Vegas_Raiders", MIA:"Miami_Dolphins", MIN:"Minnesota_Vikings",
  NE:"New_England_Patriots", NO:"New_Orleans_Saints", NYG:"New_York_Giants",
  NYJ:"New_York_Jets", PHI:"Philadelphia_Eagles", PIT:"Pittsburgh_Steelers",
  SF:"San_Francisco_49ers", SEA:"Seattle_Seahawks", TB:"Tampa_Bay_Buccaneers",
  TEN:"Tennessee_Titans", WAS:"Washington_Commanders"
};
function teamStyle(abbr){
  const [a,b] = TEAM_COLORS[abbr] || ["#64748b","#334155"];
  return { primary:a, secondary:b };
}
function logoUrl(abbr){
  const full = TEAM_NAME_FILE[abbr];
  if (!full) return "";
  return `/logos/${full}.svg`;
}

/** Stars/Tier parse */
function parseStars(raw){
  if (!raw) return 0;
  if (typeof raw === "number") return Math.max(0, Math.min(5, Math.round(raw)));
  const s = String(raw);
  const digits = s.match(/(\d+)/);
  if (s.toLowerCase().includes("tier")){
    const n = Number(digits?.[1] ?? 5);
    return Math.max(0, Math.min(5, 6 - n)); // T1->5★, T2->4★...
  }
  if (digits) return Math.max(0, Math.min(5, Number(digits[1])));
  const cnt = (s.match(/★|⭐/g) || []).length;
  return Math.max(0, Math.min(5, cnt));
}
function parseTier(starsRaw, tierRaw){
  // HATA DÜZELTME: yalnıza gerçek bir Tier kolonu varsa sayı döndür, yoksa null
  if (tierRaw){
    const m = String(tierRaw).match(/(\d+)/);
    if (m) return Number(m[1]);
  }
  return null; // stars'tan türetme YOK -> "T4" yayılma hatası biter
}

/** drag image */
function makeDragImage(text, color="#16a34a"){
  const c=document.createElement("canvas"); const ctx=c.getContext("2d");
  const pad=8, fs=12, w=Math.min(280,Math.max(120,text.length*7))+pad*2, h=28;
  c.width=w; c.height=h;
  ctx.fillStyle="#0f172a"; ctx.fillRect(0,0,w,h);
  ctx.strokeStyle=color; ctx.lineWidth=2; ctx.strokeRect(0.5,0.5,w-1,h-1);
  ctx.fillStyle="#e2e8f0"; ctx.font=`${fs}px system-ui, sans-serif`;
  ctx.fillText(text, pad, 18);
  return c;
}

export default function App(){
  const [theme, setTheme] = useLocalStorage("db_theme", "dark"); // "dark" | "light"
  const isDark = theme==="dark";

  const [teams, setTeams] = useLocalStorage("db_teams", 12);
  const [rounds, setRounds] = useLocalStorage("db_rounds", 15);
  const [mySlot, setMySlot] = useLocalStorage("db_myslot", 10);
  const totalPicks = teams * rounds;

  const [benchTargets, setBenchTargets] = useLocalStorage("db_bench_targets", { QB:2, RB:4, WR:5, TE:2, K:1, DST:1 });
  const starterConfig = useMemo(()=>({ QB:1, RB:2, WR:2, TE:1, FLEX:1, K:1, DST:1 }),[]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [rows, setRows] = useState([]);
  const [players, setPlayers] = useState([]);

  const [picks, setPicks] = useLocalStorage("db_picks", Array(totalPicks).fill(null));
  const [history, setHistory] = useLocalStorage("db_hist", []);
  const [histIdx, setHistIdx] = useLocalStorage("db_hist_i", -1);

  const [hoverIndex, setHoverIndex] = useState(null);
  const [mobileSel, setMobileSel] = useState(null);
  const mobileTimer = useRef(null);

  function handleCSV(file){
    Papa.parse(file, { header:true, skipEmptyLines:true, complete:(res)=>setRows(res.data||[]) });
  }

  useEffect(()=>{
    if (!rows.length){ setPlayers([]); return; }
    const seen=new Set();
    const norm = rows.map((r,idx)=>{
      const name = r["PLAYER NAME"]||r["Player"]||r["Name"]||r["PLAYER"]||"";
      const team = r["TEAM"]||r["Team"]||r["NFL Team"]||"";
      let pos = (r["POS"]||r["Position"]||"").toString().replace(/\d+$/,"");
      if (pos==="DEF") pos="DST";
      const bye = r["BYE WEEK"]||r["ByeWeek"]||r["Bye"]||r["Bye Week"]||"";
      const rk  = Number(r["RK"] ?? r["Rank"] ?? r["ECR"] ?? 9999);

      const fppg = [r["FPTS/G"],r["AVG"],r["FPPG"],r["PTS/G"],r["Fantasy Pts/G"]].map(Number).find(v=>!Number.isNaN(v));
      let avg=fppg;
      if (avg===undefined){
        const tot=[r["FPTS"],r["PTS"],r["PROJ"],r["Fantasy Pts"]].map(Number).find(v=>!Number.isNaN(v));
        if (tot!==undefined) avg=tot/17;
      }
      if (avg===undefined) avg=NaN;

      const adp = Number(r["ADP"] ?? r["AVG ADP"] ?? r["ADP AVG"]);
      const starsRaw = r["STARS"] ?? r["Stars"] ?? r["★"] ?? r["⭐"];
      const tierRaw  = r["Tier"] ?? r["ECR Tier"]; // yalnızca varsa kullanılacak
      const stars = parseStars(starsRaw || tierRaw);
      const tier  = parseTier(starsRaw, tierRaw);
      const news  = r["NEWS"] ?? r["News"] ?? r["Injury"] ?? "";

      return { id:`${name}|${team}|${idx}`, name, team, pos, bye:String(bye||""), rk:Number.isFinite(rk)?rk:9999,
        avgPts:avg, adp:Number.isFinite(adp)?adp:null, stars, tier, news:news||null };
    })
    .filter(p=>p.name && p.team)
    .filter(p=>{ const k=`${p.name}|${p.team}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a,b)=> a.rk - b.rk || (Number.isFinite(b.avgPts)-Number.isFinite(a.avgPts)) || (b.avgPts - a.avgPts))
    .slice(0,600);

    setPlayers(norm);
  },[rows]);

  useEffect(()=>{
    const need=teams*rounds;
    setPicks(prev=>{
      const cp=[...prev];
      if (cp.length>need) return cp.slice(0,need);
      if (cp.length<need) return [...cp,...Array(need-cp.length).fill(null)];
      return cp;
    });
  },[teams,rounds]);

  useEffect(()=>{ if (histIdx===-1){ const first=Array(totalPicks).fill(null); setPicks(first); setHistory([first]); setHistIdx(0);} },[]);

  function pushHistory(next){ setHistory(h=>{ const cut=h.slice(0,histIdx+1); cut.push(next); setHistIdx(cut.length-1); return cut; }); }
  function undo(){ if (histIdx>0){ const i=histIdx-1; setHistIdx(i); setPicks(history[i]); } }
  function resetAll(){ if (confirm("Tüm seçimleri sıfırlamak istiyor musun?")){ const blank=Array(totalPicks).fill(null); setPicks(blank); pushHistory(blank); } }

  function teamCounts(teamIndex){
    const c={QB:0,RB:0,WR:0,TE:0,K:0,DST:0};
    for(let i=0;i<picks.length;i++){
      if (snakeTeamForPick(i,teams)!==teamIndex) continue;
      const pid=picks[i]; if(!pid) continue;
      const pl=players.find(p=>p.id===pid); if(!pl) continue;
      const pos=pl.pos==="DEF"?"DST":pl.pos;
      if (c[pos]!=null) c[pos]++;
    }
    return c;
  }
  const myCounts = useMemo(()=> teamCounts(mySlot-1), [picks,teams,mySlot,players]);

  // filters
  const [search,setSearch]=useState("");
  const [posFilter,setPosFilter]=useState("ALL");
  const [teamFilter,setTeamFilter]=useState("ALL");
  const teamOptions = useMemo(()=>["ALL", ...Array.from(new Set(players.map(p=>p.team))).sort()], [players]);

  const takenSet = useMemo(()=> new Set(picks.filter(Boolean)), [picks]);
  const available = useMemo(()=> players.filter(p=>!takenSet.has(p.id)), [players,takenSet]);

  const filtered = useMemo(()=> available.filter(p =>
    (posFilter==="ALL" || p.pos===posFilter) &&
    (teamFilter==="ALL" || p.team===teamFilter) &&
    (search==="" || p.name.toLowerCase().includes(search.toLowerCase()) || p.team.toLowerCase().includes(search.toLowerCase()))
  ), [available,posFilter,teamFilter,search]);

  // predicted
  const currentPickIndex = useMemo(()=>{ const i=picks.findIndex(x=>x===null); return i===-1?totalPicks:i; },[picks,totalPicks]);
  const myNextPickIndex = useMemo(()=>{ for(let i=currentPickIndex;i<totalPicks;i++){ if (snakeTeamForPick(i,teams)===(mySlot-1) && picks[i]===null) return i; } return -1; }, [currentPickIndex,totalPicks,teams,mySlot,picks]);
  const picksUntilMe = myNextPickIndex===-1?Infinity:(myNextPickIndex-currentPickIndex+1);
  const predictedPlayer = picksUntilMe<=filtered.length? filtered[picksUntilMe-1] : null;

  // UI helpers
  function Stars({ n }){ 
    // Yıldızlar net görünür; 0 ise hiçbir şey göstermeyelim (Tier varsa ayrıca gösterilecek)
    if(!n) return null;
    return <span className="ml-1">{Array.from({length:Math.min(5,n)},(_,i)=><span key={i} className="text-yellow-400">★</span>)}</span>;
  }
  function TierBadge({t}){ if (t==null) return null; return <span className="ml-1 text-[11px] rounded px-1 border border-indigo-500 text-indigo-300">T{t}</span>; }

  function SuggestChips(){
    // görsel öneri (chip bar)
    const deficit=[];
    for(const pos of ["RB","WR","TE","QB","K","DST"]) {
      const have=myCounts[pos]||0;
      const need=starterConfig[pos]||0;
      const target=Math.max(need, benchTargets[pos]||0);
      if (have<need) deficit.push({pos,pri:2});
      else if (have<target) deficit.push({pos,pri:1});
    }
    const early = (currentPickIndex/teams)+1 <= 7;
    const list = deficit
      .filter(x=> early ? (x.pos!=="K" && x.pos!=="DST") : true)
      .sort((a,b)=> b.pri - a.pri)
      .slice(0,3);

    if (!list.length) return <div className="text-xs opacity-70">Öneri: Best available</div>;

    return (
      <div className="flex gap-2">
        {list.map(({pos,pri})=>(
          <div key={pos}
               className={classNames(
                 "px-3 py-1.5 rounded-full text-xs font-semibold border shadow-sm",
                 "transition-colors",
                 pri===2
                  ? (isDark?"bg-emerald-600 text-white border-emerald-700":"bg-emerald-500 text-white border-emerald-600")
                  : (isDark?"bg-amber-500/20 text-amber-300 border-amber-500":"bg-amber-100 text-amber-700 border-amber-300")
               )}>
            {pos}{pri===2?" (yüksek öncelik)":" (orta)"}
          </div>
        ))}
      </div>
    );
  }

  // dnd
  function onCardDragStart(e, payload, label, color="#22c55e"){ e.dataTransfer.setData("text/plain", JSON.stringify(payload)); const img=makeDragImage(label,color); e.dataTransfer.setDragImage(img,0,0); }
  function onCellDragOver(e, ix){ e.preventDefault(); setHoverIndex(ix); }
  function onCellDragLeave(){ setHoverIndex(null); }
  function onCellDrop(e, ix){
    e.preventDefault(); setHoverIndex(null);
    try{ const data=JSON.parse(e.dataTransfer.getData("text/plain")); if(data.type==="fromList") assignToIndex(data.playerId, ix); else if(data.type==="fromCell") movePick(data.fromIndex, ix); }catch{}
  }
  function onCardTouchStart(p){ if (mobileTimer.current) clearTimeout(mobileTimer.current); mobileTimer.current=setTimeout(()=>setMobileSel(p.id),400); }
  function onCardTouchEnd(){ if (mobileTimer.current){ clearTimeout(mobileTimer.current); mobileTimer.current=null; } }

  // assign/move/clear (bye-check KALDIRILDI)
  function assignToIndex(playerId, targetPickIndex){
    setPicks(prev=>{ if(prev[targetPickIndex]!==null) return prev; if(prev.includes(playerId)) return prev; const next=[...prev]; next[targetPickIndex]=playerId; pushHistory(next); return next; });
  }
  function movePick(fromIndex, toIndex){
    setPicks(prev=>{ if(fromIndex===toIndex) return prev; const next=[...prev]; const pid=next[fromIndex]; if(!pid) return prev; if(next[toIndex]!==null) return prev; next[fromIndex]=null; next[toIndex]=pid; pushHistory(next); return next; });
  }
  function clearPick(ix){ setPicks(prev=>{ if(prev[ix]==null) return prev; const next=[...prev]; next[ix]=null; pushHistory(next); return next; }); }

  function PlayerCard({p, highlight}){
    const t=teamStyle(p.team);
    const predicted = highlight==="pred";
    return (
      <div
        key={p.id}
        draggable
        onDragStart={(e)=>onCardDragStart(e,{type:"fromList",playerId:p.id}, `${p.name} (${p.team}·${p.pos})`, t.primary)}
        onTouchStart={()=>onCardTouchStart(p)}
        onTouchEnd={onCardTouchEnd}
        className={classNames(
          "rounded-lg p-3 mb-2 shadow cursor-grab active:cursor-grabbing",
          isDark ? "bg-slate-800 text-slate-100 border-slate-600" : "bg-white text-slate-900 border-slate-300",
          "border-2", // çerçeve kalın
          predicted ? "ring-4 ring-green-400" : ""
        )}
        style={{ borderColor:t.primary }}
      >
        {predicted && <div className={classNames("mb-1 text-[11px] font-semibold", isDark?"text-green-300":"text-green-700")}>Tahmini gelecek oyuncu</div>}
        <div className="flex items-start gap-3">
          {/* solid two stripes */}
          <div className="flex rounded overflow-hidden">
            <div className="w-1.5 h-10" style={{background:t.primary}}/>
            <div className="w-1.5 h-10" style={{background:t.secondary}}/>
          </div>
          <div className="flex-1">
            <div className="text-sm font-semibold flex items-center flex-wrap gap-1">
              <img src={logoUrl(p.team)} onError={(e)=>{e.currentTarget.style.display='none';}} alt="" className="inline-block w-4 h-4 mr-1" />
              #{p.rk} · {p.name} <span className={isDark?"text-slate-300":"text-slate-500"}>({p.team})</span>
              <Stars n={p.stars}/>
              <TierBadge t={p.tier}/>
            </div>
            <div className={classNames("mt-1 text-xs", isDark?"text-slate-300":"text-slate-600")}>
              {p.pos} · Bye {p.bye}
              {Number.isFinite(p.avgPts) && <> · Avg {p.avgPts.toFixed(2)}</>}
              {p.adp!==null && <> · ADP {p.adp}</>}
              {p.news && <span className={classNames("ml-1", isDark?"text-yellow-400":"text-yellow-700")}> · News</span>}
            </div>
            <div className="mt-2 flex gap-2">
              <button className={classNames("text-xs border px-2 py-1 rounded", isDark?"hover:bg-slate-700 border-slate-600":"hover:bg-slate-100 border-slate-300")}
                      onClick={()=>assignToIndex(p.id, currentPickIndex)} disabled={currentPickIndex>=totalPicks}>
                Oyuncuyu Seç
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function PickCell({index}){
    const pid = picks[index];
    const teamIdx = snakeTeamForPick(index, teams);
    const r=Math.floor(index/teams)+1; const c=teamIdx+1;
    const assigned = pid? players.find(x=>x.id===pid):null;
    const t = assigned? teamStyle(assigned.team) : null;

    const isHover = hoverIndex===index;
    return (
      <div
        onDrop={(e)=>onCellDrop(e,index)}
        onDragOver={(e)=>onCellDragOver(e,index)}
        onDragLeave={onCellDragLeave}
        onClick={()=>{ if(mobileSel){ assignToIndex(mobileSel,index); setMobileSel(null); } }}
        className={classNames(
          "h-32 border-2 rounded-lg p-2 transition-colors", // kalın çerçeve + daha yüksek hücre
          isDark ? "bg-slate-900 text-slate-200" : "bg-slate-50 text-slate-800",
          isHover ? "ring-2 ring-green-400" : "ring-0"
        )}
        style={{ borderColor: assigned ? t.primary : (isDark ? "#334155" : "#cbd5e1") }}
      >
        <div className={classNames("text-[11px] flex justify-between", isDark?"text-slate-400":"text-slate-500")}>
          <span>R{r} · T{c}</span>
          {assigned && <button className={classNames("text-[10px] px-1 rounded border", isDark?"border-slate-600 hover:bg-slate-700":"border-slate-300 hover:bg-slate-100")} onClick={()=>clearPick(index)}>Sil</button>}
        </div>
        {assigned ? (
          <div
            draggable
            onDragStart={(e)=>onCardDragStart(e,{type:"fromCell",fromIndex:index}, `${assigned.name} (${assigned.team}·${assigned.pos})`, t.primary)}
            className="mt-1 text-xs font-semibold cursor-grab active:cursor-grabbing"
          >
            <img src={logoUrl(assigned.team)} onError={(e)=>{e.currentTarget.style.display='none';}} alt="" className="inline-block w-3 h-3 mr-1" />
            {assigned.name} <span className={isDark?"text-slate-200":"text-slate-600"}>({assigned.team}·{assigned.pos})</span>
          </div>
        ) : (
          <div className={classNames("mt-5 text-[11px]", isDark?"text-slate-500":"text-slate-400")}>{mobileSel? "Buraya dokun" : "Buraya bırak"}</div>
        )}
      </div>
    );
  }

  // team popover + my roster
  const [hoverTeam, setHoverTeam] = useState(null);
  function teamPicks(idx){
    return picks.map((pid,i)=>({pid,i}))
      .filter(x=>x.pid && snakeTeamForPick(x.i,teams)===idx)
      .map(({pid,i})=>({ ...(players.find(p=>p.id===pid)||{}), i}))
      .filter(Boolean);
  }
  const myRoster = useMemo(()=> teamPicks(mySlot-1), [picks,mySlot,teams,players]);

  // tema sınıfları (açık: gri/beyaz)
  const bgApp = isDark ? "bg-slate-950 text-slate-100" : "bg-neutral-50 text-neutral-900";
  const bgHeader = isDark ? "bg-slate-900 border-slate-700" : "bg-white border-neutral-200";
  const panel = isDark ? "bg-slate-900 border-slate-700" : "bg-white border-neutral-300";
  const subPanel = isDark ? "bg-slate-900 border-slate-700" : "bg-neutral-50 border-neutral-200";

  return (
    <div className={classNames("min-h-screen", bgApp)}>
      <header className={classNames("sticky top-0 border-b z-10", bgHeader)}>
        <div className="max-w-[2100px] mx-auto px-6 py-3 flex gap-4 items-center">
          <h1 className="text-2xl font-bold">Fantasy Draft Board · Rank Bazlı</h1>

          <div className="flex items-center gap-3 text-sm">
            <label>Takım <input type="number" value={teams} onChange={(e)=>setTeams(Number(e.target.value)||12)} className={classNames("w-16 rounded px-2 py-1 border", isDark?"bg-slate-800 border-slate-600":"bg-white border-neutral-300")}/></label>
            <label>Tur <input type="number" value={rounds} onChange={(e)=>setRounds(Number(e.target.value)||15)} className={classNames("w-16 rounded px-2 py-1 border", isDark?"bg-slate-800 border-slate-600":"bg-white border-neutral-300")}/></label>
            <label>Snake sıra <input type="number" value={mySlot} onChange={(e)=>setMySlot(Number(e.target.value)||1)} className={classNames("w-16 rounded px-2 py-1 border", isDark?"bg-slate-800 border-slate-600":"bg-white border-neutral-300")}/></label>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2">
              <SuggestChips />
            </div>
            <button className={classNames("text-sm border px-3 py-1 rounded", isDark?"border-slate-600 hover:bg-slate-800":"border-neutral-300 hover:bg-neutral-100")} onClick={undo}>Geri Al</button>
            <button className={classNames("text-sm border px-3 py-1 rounded", isDark?"border-slate-600 hover:bg-slate-800":"border-neutral-300 hover:bg-neutral-100")} onClick={resetAll}>Sıfırla</button>
            <button className={classNames("text-sm border px-3 py-1 rounded", isDark?"border-slate-600 hover:bg-slate-800":"border-neutral-300 hover:bg-neutral-100")} onClick={()=>setSettingsOpen(v=>!v)}>⚙️ Ayarlar</button>
            <button className={classNames("text-sm border px-3 py-1 rounded", isDark?"border-slate-600 hover:bg-slate-800":"border-neutral-300 hover:bg-neutral-100")}
                    onClick={()=>setTheme(t=>t==="dark"?"light":"dark")}>
              Tema: {isDark?"Koyu":"Açık"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[2100px] mx-auto px-6 py-4 grid grid-cols-12 gap-6">
        {/* SOL LİSTE */}
        <section className="col-span-4 flex flex-col min-h-[78vh]">
          <div className={classNames("rounded-xl p-3 border mb-3", panel)}>
            <div className="text-sm font-semibold mb-2">CSV Yükle (FantasyPros)</div>
            <input type="file" accept=".csv,text/csv" onChange={(e)=>{const f=e.target.files?.[0]; if(f) handleCSV(f);}} className="w-full mb-2 text-sm"/>
            <div className={classNames("text-xs", isDark?"text-slate-400":"text-neutral-600")}>
              Sıralama <code>RK/Rank/ECR</code>. Kartlarda ⭐, ADP, Avg, News görünür.
            </div>
          </div>

          <div className={classNames("rounded-xl p-3 border flex-1 min-h-0 flex flex-col", panel)}>
            <div className="grid grid-cols-3 gap-2 mb-2">
              <input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Oyuncu/Team ara"
                     className={classNames("col-span-2 px-3 py-2 rounded border", isDark?"bg-slate-800 border-slate-600":"bg-white border-neutral-300")}/>
              <select value={posFilter} onChange={(e)=>setPosFilter(e.target.value)} className={classNames("rounded border", isDark?"bg-slate-800 border-slate-600":"bg-white border-neutral-300")}>
                <option value="ALL">Pos</option><option value="RB">RB</option><option value="WR">WR</option><option value="QB">QB</option><option value="TE">TE</option><option value="K">K</option><option value="DST">DST</option>
              </select>
              <select value={teamFilter} onChange={(e)=>setTeamFilter(e.target.value)} className={classNames("col-span-3 rounded border", isDark?"bg-slate-800 border-slate-600":"bg-white border-neutral-300")}>
                {teamOptions.map(t=><option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            {predictedPlayer && <PlayerCard p={predictedPlayer} highlight="pred" />}
            <div className="overflow-y-auto pr-1" style={{maxHeight:"calc(100vh - 360px)"}}>
              {filtered.map(p=> <PlayerCard key={p.id} p={p}/> )}
            </div>
          </div>
        </section>

        {/* ORTA: BOARD */}
        <section className="col-span-6">
          <div className={classNames("rounded-xl p-3 border", panel)}>
            {/* Team headers */}
            <div className="grid" style={{gridTemplateColumns:`repeat(${teams}, minmax(0,1fr))`}}>
              {Array.from({length:teams},(_,i)=>{
                const counts=teamCounts(i); const picked=teamPicks(i);
                return (
                  <div key={i}
                       className={classNames("relative p-2 text-xs font-semibold text-center border-b", isDark?"border-slate-700":"border-neutral-200")}
                       onMouseEnter={()=>setHoverTeam(i)} onMouseLeave={()=>setHoverTeam(null)}>
                    <div className="flex items-center justify-center gap-2 text-sm">
                      {picked[0]?.team && <img src={logoUrl(picked[0].team)} onError={(e)=>{e.currentTarget.style.display='none';}} alt="" className="w-5 h-5" />}
                      <span className={classNames("px-2 py-0.5 rounded", isDark?"bg-slate-800":"bg-neutral-50")}>
                        Team {i+1}{(i+1)===mySlot?" (Ben)":""}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap justify-center gap-1 text-[10px]">
                      {["QB","RB","WR","TE","K","DST"].map(pos=>{
                        const have=counts[pos]||0;
                        const target=Math.max(starterConfig[pos]||0, benchTargets[pos]||0);
                        const cls = have===0 ? (isDark?"bg-rose-900/30 border-rose-500":"bg-rose-100 border-rose-300")
                                 : have<target ? (isDark?"bg-amber-900/30 border-amber-500":"bg-amber-100 border-amber-300")
                                 : (isDark?"bg-emerald-900/30 border-emerald-500":"bg-emerald-100 border-emerald-300");
                        return <span key={pos} className={classNames("px-1 rounded border", cls)}>{pos}:{have}</span>;
                      })}
                    </div>

                    {hoverTeam===i && picked.length>0 && (
                      <div className={classNames("absolute left-1/2 -translate-x-1/2 mt-2 z-20 w-64 rounded-lg border p-2 shadow-xl",
                                                isDark?"border-slate-600 bg-slate-800":"border-neutral-300 bg-white")}>
                        <div className="text-[11px] font-semibold mb-1">Seçimler</div>
                        <div className="max-h-48 overflow-y-auto">
                          {picked.map(p=>(
                            <div key={p.id} className="text-[11px] py-0.5">
                              R{Math.floor(p.i/teams)+1}-P{(p.i%teams)+1} · {p.name} <span className={isDark?"text-slate-300":"text-neutral-600"}>({p.team}·{p.pos})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Grid picks */}
            <div className="overflow-y-auto mt-3" style={{maxHeight:"calc(100vh - 260px)"}}>
              <div className="grid gap-3" style={{gridTemplateColumns:`repeat(${teams}, minmax(0,1fr))`}}>
                {Array.from({length:totalPicks},(_,i)=> <PickCell key={i} index={i} />)}
              </div>
            </div>
          </div>
        </section>

        {/* SAĞ: Benim Roster'ım */}
        <aside className="col-span-2">
          <div className={classNames("rounded-xl p-3 border sticky top-[76px]", subPanel)} style={{maxHeight:"calc(100vh - 100px)", overflowY:"auto"}}>
            <div className="text-sm font-semibold mb-2">Benim Roster'ım</div>
            {["QB","RB","WR","TE","K","DST"].map(pos=>{
              const list = myRoster.filter(p=>p.pos===pos);
              return (
                <div key={pos} className="mb-2">
                  <div className={classNames("text-xs font-semibold mb-1", isDark?"text-slate-300":"text-neutral-600")}>{pos}</div>
                  {list.length? list.map(p=>(
                    <div key={p.id} className={classNames("text-[11px] rounded border-2 px-2 py-1 mb-1",
                      isDark?"border-slate-600 bg-slate-800":"border-neutral-300 bg-white")}>
                      {p.name} <span className={isDark?"text-slate-300":"text-neutral-600"}>({p.team})</span>
                    </div>
                  )) : <div className={classNames("text-[11px]", isDark?"text-slate-500":"text-neutral-400")}>—</div>}
                </div>
              );
            })}
          </div>
        </aside>
      </main>

      {/* SETTINGS */}
      {settingsOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className={classNames("w-[560px] rounded-xl border p-4", panel)}>
            <div className="flex items-center justify-between">
              <div className="font-semibold">Ayarlar</div>
              <button className={classNames("text-sm border px-2 py-1 rounded", isDark?"border-slate-600 hover:bg-slate-800":"border-neutral-300 hover:bg-neutral-100")} onClick={()=>setSettingsOpen(false)}>Kapat</button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
              {["QB","RB","WR","TE","K","DST"].map(pos=>(
                <label key={pos} className={classNames("flex items-center justify-between rounded px-2 py-1",
                  isDark?"bg-slate-800 border border-slate-600":"bg-neutral-50 border border-neutral-300")}>
                  <span>{pos} hedefi</span>
                  <input type="number" min={0} className={classNames("w-16 rounded px-2 py-1 border", isDark?"bg-slate-900 border-slate-700":"bg-white border-neutral-300")}
                         value={benchTargets[pos]??0}
                         onChange={(e)=>setBenchTargets({...benchTargets,[pos]:Number(e.target.value)||0})}/>
                </label>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between">
              <span className={classNames("text-sm", isDark?"text-slate-300":"text-neutral-600")}>Tema</span>
              <button className={classNames("text-sm border px-3 py-1 rounded", isDark?"border-slate-600 hover:bg-slate-800":"border-neutral-300 hover:bg-neutral-100")}
                      onClick={()=>setTheme(t=>t==="dark"?"light":"dark")}>
                {isDark?"Koyu":"Açık"}
              </button>
            </div>

            <div className={classNames("text-[12px] mt-3", isDark?"text-slate-400":"text-neutral-600")}>
              Not: Gösterge renkleri bench hedeflerine göre otomatik güncellenir. Starter config: QB1, RB2, WR2, TE1, FLEX1, K1, DST1.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
