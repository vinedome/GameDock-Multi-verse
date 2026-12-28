import { useEffect, useMemo, useState } from "react";
import { supabase, backendReady } from "./lib/supabase";
import { Gamepad2, MessageCircle, Trophy, UserRound, Search, Users, Sparkles, Send, ChevronRight, Menu, X, CircleHelp, ShieldCheck } from "lucide-react";

type Category = {id:string;name:string;description:string;icon:string;gradient:string};
type Profile = {id:string;username:string;avatar_url:string|null;created_at?:string;};
type ChatMessage = {id:string;content:string;created_at:string;profiles?:{username:string;avatar_url:string|null}};
const categories:Category[] = [
 {id:"arcade",name:"Arcade",description:"Fast-paced action, reflex challenges and pick-up-and-play experiences.",icon:"🕹️",gradient:"arcade"},
 {id:"cards",name:"Card Games",description:"Classic and original multiplayer card experiences.",icon:"🃏",gradient:"cards"},
 {id:"board",name:"Board Games",description:"Tactical turns, friendly rivalries and tabletop-inspired play.",icon:"♟️",gradient:"board"},
 {id:"strategy",name:"Strategy",description:"Plan together, outthink opponents and coordinate your next move.",icon:"♜",gradient:"strategy"},
 {id:"trivia",name:"Trivia & Quiz",description:"Test what you know with friends and other players.",icon:"🧠",gradient:"trivia"},
 {id:"party",name:"Party Games",description:"Group games, quick rounds and chaotic fun.",icon:"🎉",gradient:"party"},
 {id:"social",name:"Social Games",description:"Conversation-led games, icebreakers and Truth or Dare-style play.",icon:"💬",gradient:"social"},
 {id:"sports",name:"Sports",description:"Competitive sports-inspired multiplayer games.",icon:"🏆",gradient:"sports"},
 {id:"challenges",name:"Multiplayer Challenges",description:"Cooperative and head-to-head community challenges.",icon:"⚡",gradient:"challenges"},
 {id:"experimental",name:"Experimental",description:"Fresh ideas and unusual games from the community.",icon:"🧪",gradient:"experimental"}
];
const initials=(s:string)=>s.slice(0,2).toUpperCase();
export default function App(){
 const [tab,setTab]=useState("Home"),[category,setCategory]=useState<Category|null>(null),[profile,setProfile]=useState<Profile|null>(null);
 const [username,setUsername]=useState(""),[messages,setMessages]=useState<ChatMessage[]>([]),[chatText,setChatText]=useState("");
 const [players,setPlayers]=useState<Record<string,number>>({}),[gameCounts,setGameCounts]=useState<Record<string,number>>({});
 const [search,setSearch]=useState(""),[menuOpen,setMenuOpen]=useState(false),[notice,setNotice]=useState("");
 const [rankings,setRankings]=useState<any[]>([]);
 const [stats,setStats]=useState<any>({played:0,wins:0,losses:0});
 const [loading,setLoading]=useState(false);
 useEffect(()=>{ if(!supabase)return; let active=true;
   (async()=>{try{
    const {data:sessionData,error:sessionError}=await supabase!.auth.getSession();
    if(sessionError) throw sessionError;
    let session=sessionData.session;
    if(!session){
      const {data,error}=await supabase!.auth.signInAnonymously();
      if(error) throw error;
      session=data.session;
    }
    if(!active||!session?.user)return;
    const {data:p,error:profileError}=await supabase!.from("profiles").select("*").eq("id",session.user.id).maybeSingle();
    if(profileError) throw profileError;
    if(p){setProfile(p);setUsername(p.username);setNotice("");}
    else {setNotice("Your player session is connected. Choose a username to finish creating your profile.");}
    const {data:cats,error:catsError}=await supabase!.from("game_categories").select("id,slug,display_name,description").eq("is_active",true);
    if(catsError) console.warn("GameDock categories:",catsError.message);
    if(cats){setGameCounts(Object.fromEntries(cats.map((c:any)=>[c.slug,0])));}
    await refreshStats(session.user.id);
   }catch(error:any){if(active){console.error("GameDock startup:",error);setNotice(`Connection issue: ${error?.message||"Unable to load your player session."}`);}}
   })();
   const channel=supabase!.channel("grand-gist").on("postgres_changes",{event:"INSERT",schema:"public",table:"grand_gist_messages"},async payload=>{
      const {data:m}=await supabase!.from("grand_gist_messages").select("id,content,created_at,profiles(username,avatar_url)").eq("id",payload.new.id).maybeSingle();
      if(m)setMessages(prev=>[...prev,m as any].slice(-80));
   }).subscribe();
   return()=>{active=false;supabase!.removeChannel(channel)};
 },[]);
 async function refreshStats(id:string){if(!supabase)return;const {data}=await supabase.from("player_stats").select("*").eq("player_id",id).maybeSingle();if(data)setStats(data);}
 async function saveUsername(){if(!supabase)return;const clean=username.trim().replace(/^@/,"");if(!/^[A-Za-z0-9_]{3,20}$/.test(clean)){setNotice("Use 3–20 letters, numbers or underscores.");return;}
   setLoading(true);
   try{
    const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
    if(sessionError) throw sessionError;
    const session=sessionData.session;
    if(!session?.user) throw new Error("Your player session is missing. Refresh the page and try again.");
    const {data,error}=await supabase.from("profiles").upsert({id:session.user.id,username:clean},{onConflict:"id"}).select("*").single();
    if(error) throw error;
    setProfile(data);setNotice("Your player profile is ready.");setTab("Profile");
   }catch(error:any){
    console.error("GameDock profile save:",error);
    const message=error?.message||"Profile creation failed.";
    setNotice(/duplicate key|unique constraint|profiles_username_lower_unique/i.test(message)?"That username is already registered. If this is your existing username, it may belong to a different player session.":`Could not save profile: ${message}`);
   }finally{setLoading(false);}
 }
 async function loadChat(){if(!supabase)return;const {data}=await supabase.from("grand_gist_messages").select("id,content,created_at,profiles(username,avatar_url)").order("created_at",{ascending:false}).limit(60);setMessages((data||[]).reverse() as any);}
 useEffect(()=>{if(tab==="Grand Gist")loadChat()},[tab]);
 async function sendMessage(){const content=chatText.trim();if(!supabase||!profile||!content||content.length>250)return;
   const recent=messages.filter(m=>m.profiles?.username===profile.username && Date.now()-new Date(m.created_at).getTime()<15000);
   if(recent.length>=3){setNotice("Please pause briefly before sending more messages.");return;}
   const {error}=await supabase.from("grand_gist_messages").insert({player_id:profile.id,content});
   if(error)setNotice(error.message);else setChatText("");
 }
 async function loadCounts(slug:string){if(!supabase)return;const {data}=await supabase.from("game_catalog").select("id,status").eq("category_slug",slug).eq("status","approved");setGameCounts(v=>({...v,[slug]:data?.length||0}));}
 async function loadPlayerCounts(){if(!supabase)return;const {data}=await supabase.from("room_presence").select("category_slug");const counts:Record<string,number>={};(data||[]).forEach((x:any)=>counts[x.category_slug]=(counts[x.category_slug]||0)+1);setPlayers(counts);}
 useEffect(()=>{if(backendReady){loadPlayerCounts();const t=setInterval(loadPlayerCounts,30000);return()=>clearInterval(t)}},[]);
 async function openCategory(c:Category){setCategory(c);setTab("Rooms");await loadCounts(c.id);}
 async function loadLeaderboard(){if(!supabase)return;const {data}=await supabase.from("player_stats").select("player_id,wins,played,profiles(username,avatar_url)").order("wins",{ascending:false}).limit(25);setRankings(data||[]);}
 useEffect(()=>{if(tab==="Leaderboard")loadLeaderboard()},[tab]);
 const filtered=useMemo(()=>categories.filter(c=>c.name.toLowerCase().includes(search.toLowerCase())),[search]);
 const nav=[["Home",Gamepad2],["Rooms",Users],["Grand Gist",MessageCircle],["Leaderboard",Trophy],["Profile",UserRound]] as const;
 return <div className="app-shell">
  <aside className={`sidebar ${menuOpen?"show":""}`}><div className="brand"><div className="brand-mark"><Gamepad2 size={23}/></div><div><b>GameDock</b><small>MULTI-VERSE</small></div><button className="icon-btn mobile-close" onClick={()=>setMenuOpen(false)}><X/></button></div>
   <div className="side-label">YOUR SPACE</div>{nav.map(([name,Icon])=><button key={name} className={`nav-link ${tab===name?"active":""}`} onClick={()=>{setTab(name);setCategory(null);setMenuOpen(false)}}><Icon size={18}/><span>{name}</span>{name==="Grand Gist"&&<i className="live-dot"/>}</button>)}
   <div className="side-bottom"><div className="online-pill"><i/> Community is live</div><div className="side-note">A universe of games.<br/>One place to play.</div><span>GAMEDOCK • v1.0</span></div>
  </aside>
  {menuOpen&&<div className="scrim" onClick={()=>setMenuOpen(false)}/>}
  <main className="main-area"><header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMenuOpen(true)}><Menu/></button><div className="crumb">MULTIVERSE <ChevronRight size={13}/><b>{category?.name||tab}</b></div><div className="top-actions"><div className="online-pill"><i/> Live community</div><button className="avatar-mini" onClick={()=>setTab("Profile")}>{profile?.avatar_url?<img src={profile.avatar_url}/>:initials(profile?.username||"GD")}</button></div></header>
   {!backendReady&&<div className="setup-banner"><CircleHelp size={17}/> Add your Supabase URL and anon key to <code>.env</code>, then run the SQL migration in <code>supabase/migrations</code>.</div>}
   {notice&&<div className="notice" onClick={()=>setNotice("")}>{notice}<button>×</button></div>}
   {tab==="Home"&&<section className="page"><div className="hero"><div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> YOUR NEXT GAME STARTS HERE</div><h1>Find your people.<br/><span>Enter the game.</span></h1><p>Discover community-built multiplayer games, join a room and make every session count.</p><div className="hero-buttons"><button className="primary-btn" onClick={()=>setTab("Rooms")}>Explore rooms <ChevronRight size={17}/></button><button className="ghost-btn" onClick={()=>setTab("Grand Gist")}>Visit Grand Gist <MessageCircle size={16}/></button></div></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-core"><Gamepad2 size={76}/><span>GD</span></div><div className="float-chip chip-a">✦ PLAY TOGETHER</div><div className="float-chip chip-b">◉ MULTIPLAYER</div><div className="float-chip chip-c">∞ POSSIBILITIES</div></div></div>
    <div className="section-heading"><div><div className="eyebrow">EXPLORE THE MULTIVERSE</div><h2>Game rooms</h2><p>Choose a universe. Find your next game.</p></div><button className="text-btn" onClick={()=>setTab("Rooms")}>View all <ChevronRight size={16}/></button></div>
    <div className="category-grid">{categories.slice(0,6).map(c=><CategoryCard key={c.id} c={c} players={players[c.id]||0} games={gameCounts[c.id]||0} onClick={()=>openCategory(c)}/>)}</div>
    <div className="bottom-promo"><div><span className="eyebrow">THE COMMUNITY HUB</span><h3>Got something to say?</h3><p>Meet players and find your next lobby in Grand Gist.</p></div><button className="primary-btn" onClick={()=>setTab("Grand Gist")}>Open Grand Gist <ChevronRight size={17}/></button></div>
   </section>}
   {tab==="Rooms"&&<section className="page"><div className="page-title"><div className="eyebrow">PICK YOUR PLAYGROUND</div><h1>{category?category.name+" Room":"Explore game rooms"}</h1><p>{category?category.description:"Each room is a category containing approved community-submitted games."}</p></div>{category?<><button className="back-link" onClick={()=>setCategory(null)}>← All rooms</button><div className="room-summary"><div className={`room-icon ${category.gradient}`}>{category.icon}</div><div><h2>{category.name}</h2><p>{category.description}</p></div><div className="room-metrics"><b>{players[category.id]||0}<small>PLAYERS</small></b><b>{gameCounts[category.id]||0}<small>GAMES</small></b></div></div><div className="section-heading"><div><h2>Games in this room</h2><p>Only approved developer submissions appear here.</p></div></div><div className="empty-state"><div className="empty-icon">🎮</div><h3>No games available yet</h3><p>This room is ready for its first community-built game.</p></div></>:<><div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a room..."/></div><div className="category-grid">{filtered.map(c=><CategoryCard key={c.id} c={c} players={players[c.id]||0} games={gameCounts[c.id]||0} onClick={()=>openCategory(c)}/>)}</div></>}</section>}
   {tab==="Grand Gist"&&<section className="page chat-page"><div className="page-title"><div className="eyebrow">THE COMMUNITY LOUNGE</div><h1>Grand Gist <span className="live-tag"><i/> LIVE</span></h1><p>Talk games, meet players and call people into your lobby.</p></div><div className="chat-panel"><div className="chat-head"><div><b><MessageCircle size={17}/> Grand Gist</b><small>Keep it friendly. 250 characters max.</small></div><span className="online-pill"><i/> Public chat</span></div><div className="chat-messages">{messages.length?messages.map(m=><div className="chat-message" key={m.id}><div className="chat-avatar">{initials(m.profiles?.username||"??")}</div><div><b>{m.profiles?.username||"Player"} <small>{new Date(m.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</small></b><p>{m.content}</p></div></div>):<div className="empty-state compact"><div className="empty-icon">💬</div><h3>It's quiet in here</h3><p>Start the conversation when you're ready.</p></div>}</div><div className="chat-compose"><input value={chatText} maxLength={250} onChange={e=>setChatText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendMessage()} placeholder={profile?"Say something to the community…":"Create a player profile to chat"} disabled={!profile}/><span>{chatText.length}/250</span><button className="send-btn" onClick={sendMessage} disabled={!profile||!chatText.trim()}><Send size={17}/></button></div></div></section>}
   {tab==="Leaderboard"&&<section className="page"><div className="page-title"><div className="eyebrow">THE TOP PLAYERS</div><h1>Leaderboard</h1><p>Wins are counted only for games configured as competitive.</p></div><div className="leader-list">{rankings.length?rankings.map((r,i)=><div className="leader-row" key={r.player_id}><strong>#{i+1}</strong><div className="leader-avatar">{initials(r.profiles?.username||"??")}</div><b>{r.profiles?.username||"Player"}</b><span>{r.wins||0} wins</span></div>):<div className="empty-state"><h3>No rankings yet</h3><p>Competitive game results will appear here.</p></div>}</div></section>}
   {tab==="Profile"&&<section className="page"><div className="page-title"><div className="eyebrow">YOUR PLAYER IDENTITY</div><h1>Player profile</h1><p>Your identity, play history and achievements across GameDock.</p></div><div className="profile-panel">{profile?<><div className="profile-top"><div className="profile-avatar">{profile.avatar_url?<img src={profile.avatar_url}/>:initials(profile.username)}</div><div><h2>{profile.username}</h2><span className="online-pill"><i/> Player account</span></div></div><div className="stats-grid"><Stat label="Games played" value={stats.played||0}/><Stat label="Wins" value={stats.wins||0}/><Stat label="Losses" value={stats.losses||0}/></div><p className="muted">Profile picture upload and 30-day username-change controls are prepared for the connected profile workflow.</p></>:<div className="profile-create"><div className="profile-avatar large"><UserRound size={35}/></div><h2>Create your player identity</h2><p>No email or password needed. Choose a unique username to be recognized in rooms and chat.</p><input value={username} onChange={e=>setUsername(e.target.value)} maxLength={20} placeholder="Choose username (3–20 characters)"/><button className="primary-btn" disabled={loading||!backendReady} onClick={saveUsername}>{loading?"Saving…":"Create profile"} <ChevronRight size={17}/></button></div>}</div></section>}
   <footer>© {new Date().getFullYear()} GAMEDOCK MULTI-VERSE <span>PLAY • CONNECT • REPEAT</span></footer>
  </main>
 </div>
}
function CategoryCard({c,players,games,onClick}:{c:Category;players:number;games:number;onClick:()=>void}){return <button className="category-card" onClick={onClick}><div className={`category-art ${c.gradient}`}><span>{c.icon}</span><div className="card-glow"/></div><div className="category-info"><div><h3>{c.name}</h3><p>{c.description}</p></div><ChevronRight size={18}/></div><div className="category-stats"><span><Users size={14}/>{players.toLocaleString()} players</span><span><Gamepad2 size={14}/>{games} games</span><b>ENTER ROOM</b></div></button>}
function Stat({label,value}:{label:string;value:number}){return <div className="stat-card"><strong>{value.toLocaleString()}</strong><span>{label}</span></div>}
