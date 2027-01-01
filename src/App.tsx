import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, backendReady } from "./lib/supabase";
import ChessRoom from "./ChessRoom";
import { Gamepad2, MessageCircle, Trophy, UserRound, Search, Users, Sparkles, Send, ChevronRight, Menu, X, CircleHelp, Settings, LogOut, Camera, Copy, Mail, KeyRound, ShieldCheck, Trash2, Pencil, Volume2, VolumeX, Music2 } from "lucide-react";

type Category = {id:string;name:string;description:string;icon:string;gradient:string};
type Profile = {id:string;username:string;avatar_url:string|null;created_at?:string;contact_email?:string|null;contact_email_verified_at?:string|null;};
type ChatMessage = {id:string;content:string;created_at:string;edited_at?:string|null;player_id?:string|null;profiles?:{username:string;avatar_url:string|null;contact_email_verified_at?:string|null}};
type Submission = {id:string;title:string;description:string;category_slug:string;status:string;created_at:string;creator_id:string;storage_path:string;profiles?:{username:string}};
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
 const routeToTab=(path:string)=>path==="/admin"?"Admin":path==="/submit-game"?"Submit Game":"Home";
 const [tab,setTab]=useState(()=>routeToTab(window.location.pathname)),[category,setCategory]=useState<Category|null>(null),[profile,setProfile]=useState<Profile|null>(null);
 const [chessOpen,setChessOpen]=useState(false);
 const navigate=(nextTab:string)=>{
   const path=nextTab==="Admin"?"/admin":nextTab==="Submit Game"?"/submit-game":"/";
   if(window.location.pathname!==path)window.history.pushState({}, "", path);
   setTab(nextTab);if(nextTab!=="Rooms")setCategory(null);setMenuOpen(false);
 };
 const [username,setUsername]=useState(""),[messages,setMessages]=useState<ChatMessage[]>([]),[chatText,setChatText]=useState("");
 const [players,setPlayers]=useState<Record<string,number>>({}),[gameCounts,setGameCounts]=useState<Record<string,number>>({board:1});
 const [search,setSearch]=useState(""),[menuOpen,setMenuOpen]=useState(false),[notice,setNotice]=useState("");
 const [rankings,setRankings]=useState<any[]>([]);
 const [stats,setStats]=useState<any>({played:0,wins:0,losses:0});
 const [loading,setLoading]=useState(false),[sendingMessage,setSendingMessage]=useState(false);
 const [profileMenuOpen,setProfileMenuOpen]=useState(false),[editingUsername,setEditingUsername]=useState(false),[avatarUploading,setAvatarUploading]=useState(false);
 const musicTracks=["/music/crab_audio-luxury-apartments-300581.mp3","/music/danyvin-this-is-luxury-real-estate-634726.mp3","/music/gamedock_multiverse_signature_beat_40s.wav","/music/gamedock_lobby_beat_loop.wav","/music/gamedock_lobby_anthem_40s.wav"];
 const [settingsOpen,setSettingsOpen]=useState(false),[openMessageMenu,setOpenMessageMenu]=useState<string|null>(null),[viewingProfile,setViewingProfile]=useState<Profile|null>(null),[fullProfile,setFullProfile]=useState<Profile|null>(null),[expandedPlayerAvatar,setExpandedPlayerAvatar]=useState<Profile|null>(null),[publicStats,setPublicStats]=useState<any>({played:0,wins:0,losses:0});
 const [musicEnabled,setMusicEnabled]=useState(()=>{try{return localStorage.getItem("gamedock-lobby-music-enabled")!=="false"}catch{return false}});
 const [musicVolume,setMusicVolume]=useState(()=>{try{const n=Number(localStorage.getItem("gamedock-lobby-music-volume"));return Number.isFinite(n)&&n>=0&&n<=1?n:0.35}catch{return 0.35}});
 const [musicTrack,setMusicTrack]=useState(0),[musicNeedsGesture,setMusicNeedsGesture]=useState(false);
 const musicAudioRef=useRef<HTMLAudioElement>(null);

 const avatarInputRef=useRef<HTMLInputElement>(null);
 const explicitProfileSaveRef=useRef(false);
 const [accountAction,setAccountAction]=useState<""|"setup-pin"|"change-pin"|"login"|"recover"|"delete"|"email">("");
 const [accountValue,setAccountValue]=useState(""),[accountValue2,setAccountValue2]=useState(""),[recoveryCode,setRecoveryCode]=useState("");
 const [accountBusy,setAccountBusy]=useState(false),[emailCodeRequested,setEmailCodeRequested]=useState(false),[pinReady,setPinReady]=useState(false);
 const [accountFeedback,setAccountFeedback]=useState(""),[avatarPreviewOpen,setAvatarPreviewOpen]=useState(false);
 const [isAdmin,setIsAdmin]=useState(false),[adminCode,setAdminCode]=useState(""),[adminBusy,setAdminBusy]=useState(false);
 const [submissions,setSubmissions]=useState<Submission[]>([]),[submissionTitle,setSubmissionTitle]=useState(""),[submissionDescription,setSubmissionDescription]=useState(""),[submissionCategory,setSubmissionCategory]=useState("arcade"),[submissionFile,setSubmissionFile]=useState<File|null>(null);
 useEffect(()=>{ if(!supabase)return; let active=true;
   (async()=>{try{
    const {data:sessionData,error:sessionError}=await supabase!.auth.getSession();
    if(sessionError) throw sessionError;
    const session=sessionData.session;
    if(!active)return;
    // Never create an anonymous player just because someone opened the site or profile page.
    // A new anonymous auth identity is created only after the visitor presses Create Profile.
    if(session?.user){
      const {data:p,error:profileError}=await supabase!.from("profiles").select("*").eq("id",session.user.id).maybeSingle();
      if(profileError) throw profileError;
      if(p){setProfile(p);setUsername(p.username);setNotice("");
        const {data:accountStatus,error:statusError}=await supabase!.functions.invoke("player-account",{body:{action:"status"}});
        if(statusError) console.warn("GameDock account status:",statusError.message);
        setPinReady(!!accountStatus?.has_pin);
        const {data:adminRow}=await supabase!.from("gamedock_admins").select("user_id").eq("user_id",session.user.id).maybeSingle();
        setIsAdmin(!!adminRow);
      } else {setNotice("Choose Create Profile to create a player identity, or Sign In if you already have an account.");}
      await refreshStats(session.user.id);
    }
    const {data:cats,error:catsError}=await supabase!.from("game_categories").select("id,slug,display_name,description").eq("is_active",true);
    if(catsError) console.warn("GameDock categories:",catsError.message);
    if(cats){setGameCounts({...Object.fromEntries(cats.map((c:any)=>[c.slug,c.slug==="board"?1:0])),board:1});}
   }catch(error:any){if(active){console.error("GameDock startup:",error);setNotice(`Connection issue: ${error?.message||"Unable to load your player session."}`);}}
   })();
   const channel=supabase!.channel("grand-gist-live").on("postgres_changes",{event:"INSERT",schema:"public",table:"grand_gist_messages"},async payload=>{
      // Realtime may arrive before the sender's insert request resolves. Merge by id.
      const {data:m,error}=await supabase!.from("grand_gist_messages").select("id,player_id,content,created_at,edited_at,profiles(username,avatar_url,contact_email_verified_at)").eq("id",payload.new.id).maybeSingle();
      if(error){console.error("Grand Gist realtime lookup:",error.message);return;}
      if(m)setMessages(prev=>prev.some(x=>x.id===m.id)?prev:[...prev,m as any].slice(-80));
   }).subscribe((status,error)=>{
      if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.error("Grand Gist realtime subscription:",status,error);
   });
   return()=>{active=false;supabase!.removeChannel(channel)};
 },[]);
 useEffect(()=>{try{localStorage.setItem("gamedock-lobby-music-enabled",String(musicEnabled));localStorage.setItem("gamedock-lobby-music-volume",String(musicVolume));}catch{}},[musicEnabled,musicVolume]);
 useEffect(()=>{const audio=musicAudioRef.current;if(!audio)return;audio.volume=musicVolume;if(musicEnabled){audio.play().then(()=>setMusicNeedsGesture(false)).catch(()=>setMusicNeedsGesture(true));}else{audio.pause();setMusicNeedsGesture(false);}},[musicEnabled,musicVolume,musicTrack]);
 async function enableLobbyMusic(){setMusicEnabled(true);const audio=musicAudioRef.current;if(audio){audio.volume=musicVolume;try{await audio.play();setMusicNeedsGesture(false)}catch{setMusicNeedsGesture(true)}}}
 function toggleLobbyMusic(){if(musicEnabled){setMusicEnabled(false);musicAudioRef.current?.pause()}else void enableLobbyMusic();}
 async function refreshStats(id:string){if(!supabase)return;const {data}=await supabase.from("player_stats").select("*").eq("player_id",id).maybeSingle();if(data)setStats(data);}
 async function saveUsername(){if(!explicitProfileSaveRef.current)return;explicitProfileSaveRef.current=false;if(!supabase)return;const clean=username.trim().replace(/^@/,"");if(!/^[A-Za-z0-9_]{3,20}$/.test(clean)){setNotice("Use 3–20 letters, numbers or underscores.");return;}
   setLoading(true);
   try{
    const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
    if(sessionError) throw sessionError;
    let session=sessionData.session;
    // Explicit account creation is the only place that may create an anonymous auth identity.
    if(!session?.user){
      const {data:created,error:createError}=await supabase.auth.signInAnonymously();
      if(createError) throw createError;
      session=created.session;
    }
    if(!session?.user) throw new Error("Could not start your new player account. Please try again.");
    const {data,error}=await supabase.from("profiles").upsert({id:session.user.id,username:clean},{onConflict:"id"}).select("*").single();
    if(error) throw error;
    setProfile(data);setNotice("Your player profile is ready.");navigate("Profile");
   }catch(error:any){
    console.error("GameDock profile save:",error);
    const message=error?.message||"Profile creation failed.";
    setNotice(/duplicate key|unique constraint|profiles_username_lower_unique/i.test(message)?"That username is already registered. If this is your existing username, it may belong to a different player session.":`Could not save profile: ${message}`);
   }finally{setLoading(false);}
 }
 async function copyUsername(){if(!profile)return;try{await navigator.clipboard.writeText(profile.username);setNotice("Username copied.");}catch{setNotice(`Your username is @${profile.username}`);}setProfileMenuOpen(false);}
 async function uploadProfileAvatar(file:File){
   if(!supabase||!profile)return;
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setNotice("Choose a JPEG, PNG or WebP image.");return;}
   if(file.size>5*1024*1024){setNotice("Profile pictures must be 5 MB or smaller.");return;}
   setAvatarUploading(true);
   try{
     const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");
     const path=`${profile.id}/${crypto.randomUUID()}.${ext}`;
     const {error:uploadError}=await supabase.storage.from("profile-avatars").upload(path,file,{upsert:false,contentType:file.type});
     if(uploadError)throw uploadError;
     const {data:{publicUrl}}=supabase.storage.from("profile-avatars").getPublicUrl(path);
     const {data,error}=await supabase.from("profiles").update({avatar_url:publicUrl}).eq("id",profile.id).select("*").single();
     if(error){await supabase.storage.from("profile-avatars").remove([path]);throw error;}
     setProfile(data as Profile);setNotice("Profile picture updated.");
   }catch(e:any){setNotice(e?.message||"Could not upload profile picture.");}
   finally{setAvatarUploading(false);}
 }
 async function runAccountAction(){
   if(!supabase||!accountAction)return;
   setAccountBusy(true);setNotice("");setAccountFeedback("");
   try{
     if(accountAction==="setup-pin"){
       if(!/^[A-Za-z0-9]{8,32}$/.test(accountValue))throw new Error("Choose an 8–32 character PIN using letters and numbers.");
       const {data,error}=await supabase.functions.invoke("player-account",{body:{action:"setup-pin",pin:accountValue}});if(error)throw error;
       setPinReady(true);setRecoveryCode(data.recovery_code||"");setAccountValue("");setAccountValue2("");setAccountFeedback("PIN created successfully. Save the recovery code shown below before closing this window.");
     }else if(accountAction==="change-pin"){
       if(!/^[A-Za-z0-9]{8,32}$/.test(accountValue)||!/^[A-Za-z0-9]{8,32}$/.test(accountValue2))throw new Error("Enter your current PIN and a new 8–32 character alphanumeric PIN.");
       const {data,error}=await supabase.functions.invoke("player-account",{body:{action:"change-pin",current_pin:accountValue,new_pin:accountValue2}});if(error)throw error;
       setRecoveryCode(data.recovery_code||"");setAccountValue("");setAccountValue2("");setAccountFeedback("PIN changed successfully. Save your new recovery code below.");
     }else if(accountAction==="login"){
       const name=accountValue.trim().replace(/^@/,"");
       if(!name||!accountValue2)throw new Error("Enter your username and PIN.");
       const {data,error}=await supabase.functions.invoke("player-account",{body:{action:"login",username:name,pin:accountValue2}});if(error)throw error;
       const {error:verifyError}=await supabase.auth.verifyOtp({token_hash:data.token_hash,type:"magiclink"});if(verifyError)throw verifyError;
       const {data:sessionData}=await supabase.auth.getSession();
       if(sessionData.session){const {data:p,error:pErr}=await supabase.from("profiles").select("*").eq("id",sessionData.session.user.id).single();if(pErr)throw pErr;setProfile(p);setUsername(p.username);}
       setAccountAction("");setAccountValue("");setAccountValue2("");setNotice("Welcome back to GameDock.");
     }else if(accountAction==="recover"){
       if(!accountValue.trim()||!accountValue2||!/^[A-Za-z0-9]{8,32}$/.test(recoveryCode))throw new Error("Enter your username, recovery code and a new 8–32 character alphanumeric PIN.");
       const {data,error}=await supabase.functions.invoke("player-account",{body:{action:"recover",username:accountValue.trim().replace(/^@/,""),recovery_code:accountValue2,new_pin:recoveryCode}});if(error)throw error;
       const {error:verifyError}=await supabase.auth.verifyOtp({token_hash:data.token_hash,type:"magiclink"});if(verifyError)throw verifyError;
       const {data:sessionData}=await supabase.auth.getSession();if(sessionData.session){const {data:p,error:pErr}=await supabase.from("profiles").select("*").eq("id",sessionData.session.user.id).single();if(pErr)throw pErr;setProfile(p);setUsername(p.username);}
       setRecoveryCode(data.recovery_code||"");setAccountAction("");setAccountValue("");setAccountValue2("");setNotice("PIN recovered. Save your new recovery code.");
     }else if(accountAction==="delete"){
       if(accountValue2!=="DELETE")throw new Error('Type DELETE to confirm permanent account deletion.');
       if(!/^[A-Za-z0-9]{8,32}$/.test(accountValue))throw new Error("Enter your current 8–32 character alphanumeric PIN.");
       const {error}=await supabase.functions.invoke("player-account",{body:{action:"delete",pin:accountValue}});if(error)throw error;
       await supabase.auth.signOut();setProfile(null);setAccountAction("");setAccountValue("");setAccountValue2("");setNotice("Your GameDock account was deleted.");navigate("Home");
     }else if(accountAction==="email"){
       if(emailCodeRequested){
         const {data,error}=await supabase.functions.invoke("player-account",{body:{action:"verify-email",email:accountValue.trim(),code:accountValue2.trim()}});if(error)throw error;
         const {data:p}=await supabase.from("profiles").select("*").eq("id",profile?.id||"").maybeSingle();if(p)setProfile(p as Profile);
         setAccountFeedback(data.message||"Email verified successfully.");setNotice(data.message||"Email verified.");setAccountAction("");setAccountValue("");setAccountValue2("");setEmailCodeRequested(false);
       }else{
         const {data,error}=await supabase.functions.invoke("player-account",{body:{action:"request-email",email:accountValue.trim()}});if(error)throw error;
         setEmailCodeRequested(true);setAccountFeedback(data.message||"Verification code sent. Check your inbox and spam folder.");
       }
     }
   }catch(e:any){const message=e?.context?.message||e?.message||"Account action failed.";setAccountFeedback(message);setNotice(message);}
   finally{setAccountBusy(false);}
 }
 async function signOutPlayer(){
   if(!supabase){setNotice("GameDock is not connected to its account service.");return;}
   setProfileMenuOpen(false);
   try{const {error}=await supabase.auth.signOut();if(error)throw error;
     setProfile(null);setPinReady(false);setUsername("");setIsAdmin(false);setMessages([]);setChatText("");
     setAccountAction("");setAccountValue("");setAccountValue2("");setNotice("You have signed out of GameDock.");navigate("Home");
   }catch(error:any){setNotice(error?.message||"Sign out failed. Please try again.");}
 }
 async function openPlayerProfile(playerId?:string|null){
   if(!playerId||!supabase)return;
   if(profile?.id===playerId){navigate("Profile");return;}
   const {data,error}=await supabase.from("profiles").select("id,username,avatar_url,created_at,contact_email_verified_at").eq("id",playerId).maybeSingle();
   if(error||!data){setNotice(error?.message||"This player profile is unavailable.");return;}
   setViewingProfile(data as Profile);
   const {data:record}=await supabase.from("player_stats").select("played,wins,losses").eq("player_id",playerId).maybeSingle();
   setPublicStats(record||{played:0,wins:0,losses:0});
 }
 async function claimAdminAccess(){
   if(!adminCode.trim())return;setAdminBusy(true);
   try{const {error}=await supabase.rpc("gamedock_claim_primary_admin",{p_code:adminCode.trim()});if(error)throw error;
    setIsAdmin(true);setAdminCode("");setNotice("Administrator access activated.");await loadSubmissions();
   }catch(e:any){setNotice(e?.message||"Administrator activation failed.");}finally{setAdminBusy(false);}
 }
 async function loadSubmissions(){
   if(!supabase)return;const {data,error}=await supabase.from("gamedock_game_submissions").select("id,title,description,category_slug,status,created_at,creator_id,storage_path,profiles(username)").order("created_at",{ascending:false});
   if(error){setNotice(error.message);return;}setSubmissions((data||[]) as any);
 }
 async function downloadSubmission(path:string){
   const {data,error}=await supabase.storage.from("gamedock-game-quarantine").createSignedUrl(path,60);
   if(error){setNotice(error.message);return;}
   if(data?.signedUrl)window.open(data.signedUrl,"_blank","noopener,noreferrer");
 }
 async function reviewSubmission(id:string,decision:"approved"|"rejected"){
   const {error}=await supabase.rpc("gamedock_review_submission",{p_submission_id:id,p_decision:decision});
   if(error){setNotice(error.message);return;}setNotice(decision==="approved"?"Game submission approved.":"Game submission rejected.");await loadSubmissions();
 }
 async function submitGame(){
   if(!supabase||!profile||!submissionFile||!submissionTitle.trim())return;setAdminBusy(true);
   try{
    if(submissionFile.size>100*1024*1024)throw new Error("Game ZIP must be 100 MB or smaller.");
    if(!submissionFile.name.toLowerCase().endsWith(".zip"))throw new Error("Upload your game as a ZIP file.");
    const path=`${profile.id}/${crypto.randomUUID()}-${submissionFile.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
    const {error:uploadError}=await supabase.storage.from("gamedock-game-quarantine").upload(path,submissionFile,{upsert:false,contentType:"application/zip"});
    if(uploadError)throw uploadError;
    const {error}=await supabase.from("gamedock_game_submissions").insert({creator_id:profile.id,title:submissionTitle.trim(),description:submissionDescription.trim(),category_slug:submissionCategory,storage_path:path});
    if(error){await supabase.storage.from("gamedock-game-quarantine").remove([path]);throw error;}
    setSubmissionTitle("");setSubmissionDescription("");setSubmissionFile(null);setNotice("Your game ZIP has been submitted for review.");
   }catch(e:any){setNotice(e?.message||"Game submission failed.");}finally{setAdminBusy(false);}
 }
 async function loadChat(){
   if(!supabase)return;
   const {data,error}=await supabase.from("grand_gist_messages").select("id,player_id,content,created_at,edited_at,profiles(username,avatar_url,contact_email_verified_at)").order("created_at",{ascending:false}).limit(60);
   if(error){console.error("Grand Gist load:",error.message);setNotice(`Could not load Grand Gist messages: ${error.message}`);return;}
   setMessages((data||[]).reverse() as any);
 }
 useEffect(()=>{if(tab==="Grand Gist")loadChat()},[tab]);
 async function sendMessage(){
   const content=chatText.trim();
   if(!supabase||!profile||!content||content.length>250||sendingMessage)return;
   const recent=messages.filter(m=>m.profiles?.username===profile.username && Date.now()-new Date(m.created_at).getTime()<15000);
   if(recent.length>=3){setNotice("Please pause briefly before sending more messages.");return;}
   setSendingMessage(true);setNotice("");
   const temporaryId=`pending-${crypto.randomUUID()}`;
   const optimistic:ChatMessage={id:temporaryId,player_id:profile.id,content,created_at:new Date().toISOString(),profiles:{username:profile.username,avatar_url:profile.avatar_url}};
   setMessages(prev=>[...prev,optimistic].slice(-80));
   setChatText("");
   try{
     const {data,error}=await supabase.from("grand_gist_messages").insert({player_id:profile.id,content}).select("id,player_id,content,created_at,edited_at,profiles(username,avatar_url,contact_email_verified_at)").single();
     if(error)throw error;
     setMessages(prev=>[...prev.filter(m=>m.id!==temporaryId&&m.id!==data.id),data as any].slice(-80));
   }catch(e:any){
     setMessages(prev=>prev.filter(m=>m.id!==temporaryId));
     setChatText(current=>current||content);
     console.error("Grand Gist send:",e);
     setNotice(`Message was not saved: ${e?.message||"Please try again."}`);
   }finally{setSendingMessage(false);}
 }
 async function loadCounts(slug:string){if(slug==="board"){setGameCounts(v=>({...v,board:1}));return;}if(!supabase)return;const {data}=await supabase.from("game_catalog").select("id,status").eq("category_slug",slug).eq("status","approved");setGameCounts(v=>({...v,[slug]:data?.length||0}));}
 async function loadPlayerCounts(){if(!supabase)return;const {data}=await supabase.from("room_presence").select("category_slug");const counts:Record<string,number>={};(data||[]).forEach((x:any)=>counts[x.category_slug]=(counts[x.category_slug]||0)+1);setPlayers(counts);}
 useEffect(()=>{if(backendReady){loadPlayerCounts();const t=setInterval(loadPlayerCounts,30000);return()=>clearInterval(t)}},[]);
 async function openCategory(c:Category){setChessOpen(false);setCategory(c);navigate("Rooms");await loadCounts(c.id);}
 async function loadLeaderboard(){if(!supabase)return;const {data}=await supabase.from("player_stats").select("player_id,wins,played,profiles(username,avatar_url,contact_email_verified_at)").order("wins",{ascending:false}).limit(25);setRankings(data||[]);}
 useEffect(()=>{if(tab==="Leaderboard")loadLeaderboard();if(tab==="Admin"&&isAdmin)loadSubmissions()},[tab,isAdmin]);
 const filtered=useMemo(()=>categories.filter(c=>c.name.toLowerCase().includes(search.toLowerCase())),[search]);
 const nav=[["Home",Gamepad2],["Rooms",Users],["Grand Gist",MessageCircle],["Leaderboard",Trophy],["Profile",UserRound] ] as const;
 useEffect(()=>{const onPop=()=>{setTab(routeToTab(window.location.pathname));setCategory(null)};window.addEventListener("popstate",onPop);return()=>window.removeEventListener("popstate",onPop)},[]);
 return <div className="app-shell">
  <aside className={`sidebar ${menuOpen?"show":""}`}><div className="brand"><div className="brand-mark"><Gamepad2 size={23}/></div><div><b>GameDock</b><small>MULTI-VERSE</small></div><button className="icon-btn mobile-close" onClick={()=>setMenuOpen(false)}><X/></button></div>
   <div className="side-label">YOUR SPACE</div>{nav.map(([name,Icon])=><button key={name} className={`nav-link ${tab===name?"active":""}`} onClick={()=>navigate(name)}><Icon size={18}/><span>{name}</span>{name==="Grand Gist"&&<i className="live-dot"/>}</button>)}
   <div className="side-bottom"><div className="online-pill"><i/> Community is live</div><div className="side-note">A universe of games.<br/>One place to play.</div><span>GAMEDOCK • v1.0</span></div>
  </aside>
  {menuOpen&&<div className="scrim" onClick={()=>setMenuOpen(false)}/>}
  <main className="main-area"><header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMenuOpen(true)}><Menu/></button><div className="crumb">MULTIVERSE <ChevronRight size={13}/><b>{category?.name||tab}</b></div><div className="top-actions"><div className="online-pill"><i/> Live community</div><div className="profile-menu-wrap"><button className="avatar-mini" aria-label="Open account menu" aria-expanded={profileMenuOpen} onClick={()=>setProfileMenuOpen(v=>!v)}>{profile?.avatar_url?<img src={profile.avatar_url} alt="Your profile"/>:initials(profile?.username||"GD")}</button>{profileMenuOpen&&<div className="profile-dropdown"><div className="profile-dropdown-head"><b>{profile?.username||"Player account"}</b><small>{profile?"Signed in":"Profile not created"}</small></div><button onClick={()=>{navigate("Profile");setProfileMenuOpen(false)}}><UserRound size={16}/> My Profile</button><button onClick={copyUsername} disabled={!profile}><Copy size={16}/> Copy username</button><button onClick={()=>{setSettingsOpen(true);setProfileMenuOpen(false)}}><Settings size={16}/> Settings</button>{!profile?<><button onClick={()=>{navigate("Profile");setProfileMenuOpen(false)}}><UserRound size={16}/> Create Profile</button><button onClick={()=>{setAccountAction("login");setAccountValue("");setAccountValue2("");setProfileMenuOpen(false)}}><KeyRound size={16}/> Sign In</button></>:<><button onClick={()=>{setAccountAction("email");setAccountValue("");setAccountValue2("");setEmailCodeRequested(false);setProfileMenuOpen(false)}}><Mail size={16}/> Add / Change Email</button><button onClick={()=>{setAccountAction(pinReady?"change-pin":"setup-pin");setAccountValue("");setAccountValue2("");setProfileMenuOpen(false)}}><KeyRound size={16}/> Set / Change PIN</button><button onClick={()=>{setAccountAction("recover");setAccountValue("");setAccountValue2("");setProfileMenuOpen(false)}}><KeyRound size={16}/> Recover PIN</button><button onClick={()=>{setAccountAction("delete");setAccountValue2("");setProfileMenuOpen(false)}} className="dropdown-danger"><Trash2 size={16}/> Delete Account</button><button className="dropdown-danger" onClick={signOutPlayer}><LogOut size={16}/> Sign Out</button></>}</div>}</div></div></header>
   {!backendReady&&<div className="setup-banner"><CircleHelp size={17}/> Add your Supabase URL and anon key to <code>.env</code>, then run the SQL migration in <code>supabase/migrations</code>.</div>}
   {notice&&<div className="notice" onClick={()=>setNotice("")}>{notice}<button>×</button></div>}
   <audio ref={musicAudioRef} src={musicTracks[musicTrack]} preload="auto" onEnded={()=>setMusicTrack(i=>(i+1)%musicTracks.length)} onError={()=>setMusicNeedsGesture(true)} />
   {settingsOpen&&<div className="account-modal-backdrop" onClick={()=>setSettingsOpen(false)}><div className="account-modal music-settings-modal" role="dialog" aria-modal="true" aria-labelledby="music-settings-title" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSettingsOpen(false)}>×</button><div className="eyebrow"><Music2 size={14}/> GAMEDOCK PREFERENCES</div><h2 id="music-settings-title">Settings</h2><p>Control the music that plays around the GameDock lobby.</p><div className="music-setting-row"><div className="music-setting-copy"><b>Lobby music</b><small>{musicEnabled?"Music is enabled":"Music is turned off"}</small></div><button className={`music-toggle ${musicEnabled?"is-on":""}`} onClick={toggleLobbyMusic} aria-pressed={musicEnabled}>{musicEnabled?<Volume2 size={17}/>:<VolumeX size={17}/>}{musicEnabled?"ON":"OFF"}</button></div><label className="music-volume-label">Volume <b>{Math.round(musicVolume*100)}%</b></label><input className="music-volume-slider" type="range" min="0" max="1" step="0.01" value={musicVolume} onChange={e=>setMusicVolume(Number(e.target.value))} /><small className="music-hint">{musicNeedsGesture?"Tap Enable music to allow playback in this browser.":"Tracks play in sequence. Your music and volume preferences are saved on this device."}</small>{musicNeedsGesture&&<button className="primary-btn" onClick={()=>void enableLobbyMusic()}>Enable music</button>}<button className="ghost-btn music-done" onClick={()=>setSettingsOpen(false)}>Done</button></div></div>}

   {viewingProfile&&<div className="account-modal-backdrop" onClick={()=>setViewingProfile(null)}><div className="account-modal public-player-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setViewingProfile(null)}>×</button><div className="eyebrow">GAMER PROFILE</div><button className="public-player-avatar public-avatar-expand" aria-label="Expand profile picture" onClick={()=>setExpandedPlayerAvatar(viewingProfile)}>{viewingProfile.avatar_url?<img src={viewingProfile.avatar_url} alt=""/>:initials(viewingProfile.username)}</button><h2 className="public-player-name">{viewingProfile.username}{viewingProfile.contact_email_verified_at&&<img className="verified-badge-image verified-badge-quick" src="/images/gamedock-verified-badge.png" alt="Verified" title="Verified player"/>}</h2><p>GameDock community player</p><small>Player since {viewingProfile.created_at?new Date(viewingProfile.created_at).toLocaleDateString():"—"}</small><button className="primary-btn public-full-profile-btn" onClick={()=>{setFullProfile(viewingProfile);setViewingProfile(null);setTab("Gamer Profile");window.history.pushState({}, "", "/");}}>View full profile <ChevronRight size={16}/></button><button className="ghost-btn" onClick={()=>setViewingProfile(null)}>Close</button></div></div>}
   {expandedPlayerAvatar&&<div className="account-modal-backdrop avatar-expanded-backdrop" onClick={()=>setExpandedPlayerAvatar(null)}><div className="expanded-player-avatar-card" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setExpandedPlayerAvatar(null)}>×</button>{expandedPlayerAvatar.avatar_url?<img src={expandedPlayerAvatar.avatar_url} alt={`${expandedPlayerAvatar.username} profile picture`}/>:<strong>{initials(expandedPlayerAvatar.username)}</strong>}<b>{expandedPlayerAvatar.username}</b></div></div>}
   {tab==="Gamer Profile"&&fullProfile&&<section className="page full-public-profile"><button className="ghost-btn" onClick={()=>{setFullProfile(null);setTab("Grand Gist");window.history.pushState({}, "", "/");}}>← Back to Grand Gist</button><div className="page-title"><div className="eyebrow">GAMER PROFILE</div><h1>Full player profile</h1><p>Public gaming identity and recorded achievements.</p></div><div className="profile-panel"><div className="profile-top"><button className="public-player-avatar full-profile-avatar public-avatar-expand" onClick={()=>setExpandedPlayerAvatar(fullProfile)}>{fullProfile.avatar_url?<img src={fullProfile.avatar_url} alt=""/>:initials(fullProfile.username)}</button><div><div className="profile-name-row"><h2>{fullProfile.username}</h2>{fullProfile.contact_email_verified_at&&<img className="verified-badge-image" src="/images/gamedock-verified-badge.png" alt="Verified" title="Verified player"/>}</div><small className="muted">GameDock community player · Player since {fullProfile.created_at?new Date(fullProfile.created_at).toLocaleDateString():"—"}</small></div></div><h3 className="public-records-heading">Gaming records</h3><div className="stats-grid"><div className="stat-card"><strong>{publicStats.played||0}</strong><span>Games played</span></div><div className="stat-card"><strong>{publicStats.wins||0}</strong><span>Wins</span></div><div className="stat-card"><strong>{publicStats.losses||0}</strong><span>Losses</span></div></div><p className="public-record-note">These figures show recorded GameDock statistics. Additional game history and favourites will appear when those records are available.</p></div></section>}
   {accountAction&&<div className="account-modal-backdrop"><div className="account-modal"><button className="modal-close" onClick={()=>setAccountAction("")}>×</button><div className="eyebrow">GAMEDOCK ACCOUNT SECURITY</div><h2>{accountAction==="setup-pin"?"Set your player PIN":accountAction==="change-pin"?"Change your player PIN":accountAction==="login"?"Player sign in":accountAction==="recover"?"Recover your account":accountAction==="delete"?"Delete your account":"Add or change email"}</h2>
    {accountAction==="setup-pin"&&<><p>Create an 8–32 character alphanumeric PIN. A one-time recovery code will be generated after setup.</p><input type="password" autoComplete="new-password" value={accountValue} onChange={e=>setAccountValue(e.target.value)} placeholder="New alphanumeric PIN"/><button className="primary-btn" disabled={accountBusy} onClick={runAccountAction}>{accountBusy?"Saving…":"Create PIN"}</button></>}
    {accountAction==="change-pin"&&<><p>Confirm your current PIN and choose a new 8–32 character alphanumeric PIN. A new recovery code will be generated.</p><input type="password" autoComplete="current-password" value={accountValue} onChange={e=>setAccountValue(e.target.value)} placeholder="Current PIN"/><input type="password" autoComplete="new-password" value={accountValue2} onChange={e=>setAccountValue2(e.target.value)} placeholder="New PIN"/><button className="primary-btn" disabled={accountBusy} onClick={runAccountAction}>{accountBusy?"Saving…":"Change PIN"}</button></>}
    {accountAction==="login"&&<><p>Use the username and PIN you previously registered.</p><input value={accountValue} onChange={e=>setAccountValue(e.target.value)} placeholder="Username"/><input type="password" value={accountValue2} onChange={e=>setAccountValue2(e.target.value)} placeholder="PIN"/><button className="primary-btn" disabled={accountBusy} onClick={runAccountAction}>Sign in</button></>}
    {accountAction==="recover"&&<><p>Enter your username, saved recovery code and a new alphanumeric PIN.</p><input value={accountValue} onChange={e=>setAccountValue(e.target.value)} placeholder="Username"/><input value={accountValue2} onChange={e=>setAccountValue2(e.target.value)} placeholder="Recovery code"/><input type="password" value={recoveryCode} onChange={e=>setRecoveryCode(e.target.value)} placeholder="New PIN (8–32 letters/numbers)"/><button className="primary-btn" disabled={accountBusy} onClick={runAccountAction}>Recover PIN</button></>}
    {accountAction==="delete"&&<><p>This permanently deletes your GameDock account and player profile. Enter your current PIN and type DELETE to confirm. This cannot be undone.</p><input type="password" autoComplete="current-password" value={accountValue} onChange={e=>setAccountValue(e.target.value)} placeholder="Current alphanumeric PIN"/><input value={accountValue2} onChange={e=>setAccountValue2(e.target.value)} placeholder="Type DELETE"/><button className="primary-btn danger-btn" disabled={accountBusy} onClick={runAccountAction}>Permanently delete account</button></>}
    {accountAction==="email"&&<><p>Add an email address and verify it to receive the blue verified badge. You can still use your username and PIN to sign in.</p><input type="email" value={accountValue} onChange={e=>setAccountValue(e.target.value)} placeholder="Your email address"/>{emailCodeRequested&&<input value={accountValue2} onChange={e=>setAccountValue2(e.target.value)} placeholder="6-digit verification code"/>}<button className="primary-btn" disabled={accountBusy} onClick={runAccountAction}>{accountBusy?"Please wait…":emailCodeRequested?"Verify email":"Send verification code"}</button></>}{accountFeedback&&<p className="account-feedback" role="status">{accountFeedback}</p>}{recoveryCode&&<div className="recovery-code-panel"><b>Your one-time recovery code</b><code>{recoveryCode}</code><button className="text-btn" onClick={()=>{navigator.clipboard?.writeText(recoveryCode);setAccountFeedback("Recovery code copied.")}}>Copy recovery code</button><small>Keep this private. It can be used to recover your account.</small></div>}
   </div></div>}
   {recoveryCode&&<div className="recovery-banner"><ShieldCheck size={18}/><div><b>Save your one-time recovery code</b><code>{recoveryCode}</code><small>Store it privately. It will not be shown again.</small></div><button onClick={()=>{navigator.clipboard?.writeText(recoveryCode);setNotice("Recovery code copied.");}}>Copy</button><button onClick={()=>setRecoveryCode("")}>I've saved it</button></div>}
   {tab==="Home"&&<section className="page"><div className="hero"><div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> YOUR NEXT GAME STARTS HERE</div><h1>Find your people.<br/><span>Enter the game.</span></h1><p>Discover community-built multiplayer games, join a room and make every session count.</p><div className="hero-buttons"><button className="primary-btn" onClick={()=>navigate("Rooms")}>Explore rooms <ChevronRight size={17}/></button><button className="ghost-btn" onClick={()=>navigate("Grand Gist")}>Visit Grand Gist <MessageCircle size={16}/></button></div></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-core"><Gamepad2 size={76}/><span>GD</span></div><div className="float-chip chip-a">✦ PLAY TOGETHER</div><div className="float-chip chip-b">◉ MULTIPLAYER</div><div className="float-chip chip-c">∞ POSSIBILITIES</div></div></div>
    <div className="section-heading"><div><div className="eyebrow">EXPLORE THE MULTIVERSE</div><h2>Game rooms</h2><p>Choose a universe. Find your next game.</p></div><button className="text-btn" onClick={()=>navigate("Rooms")}>View all <ChevronRight size={16}/></button></div>
    <div className="category-grid">{categories.slice(0,6).map(c=><CategoryCard key={c.id} c={c} players={players[c.id]||0} games={gameCounts[c.id]||0} onClick={()=>openCategory(c)}/>)}</div>
    <div className="bottom-promo"><div><span className="eyebrow">THE COMMUNITY HUB</span><h3>Got something to say?</h3><p>Meet players and find your next lobby in Grand Gist.</p></div><button className="primary-btn" onClick={()=>navigate("Grand Gist")}>Open Grand Gist <ChevronRight size={17}/></button></div>
   </section>}
   {tab==="Rooms"&&<section className="page"><div className="page-title"><div className="eyebrow">PICK YOUR PLAYGROUND</div><h1>{category?category.name+" Room":"Explore game rooms"}</h1><p>{category?category.description:"Each room is a category containing approved community-submitted games."}</p></div>{category?<><button className="back-link" onClick={()=>setCategory(null)}>← All rooms</button><div className="room-summary"><div className={`room-icon ${category.gradient}`}>{category.icon}</div><div><h2>{category.name}</h2><p>{category.description}</p></div><div className="room-metrics"><b>{players[category.id]||0}<small>PLAYERS</small></b><b>{gameCounts[category.id]||0}<small>GAMES</small></b></div></div><div className="section-heading"><div><h2>Games in this room</h2><p>{category.id==="board"?"1 built-in game is available in this room.":"Only approved developer submissions appear here."}</p></div></div>{category.id==="board"?(chessOpen&&profile?<ChessRoom profile={profile} onExit={()=>setChessOpen(false)}/>:<div className="board-game-list"><article className="board-game-card"><div className="board-game-art">♟</div><div className="board-game-copy"><span className="eyebrow">FEATURED BOARD GAME</span><h3>GameDock Chess</h3><p>Challenge a friend in a private room or find an opponent with quick matchmaking. Includes legal chess moves, live clocks, move history and match results.</p><div className="board-game-meta"><span>♟ 2 PLAYERS</span><span>◷ 1–30 MIN</span><span>● ONLINE MULTIPLAYER</span></div></div><button className="primary-btn" onClick={()=>profile?setChessOpen(true):setNotice("Create a GameDock profile or sign in before playing Chess.")}>Play Chess <ChevronRight size={17}/></button></article></div>):<div className="empty-state"><div className="empty-icon">🎮</div><h3>No games available yet</h3><p>This room is ready for its first community-built game.</p></div>}</>:<><div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a room..."/></div><div className="category-grid">{filtered.map(c=><CategoryCard key={c.id} c={c} players={players[c.id]||0} games={gameCounts[c.id]||0} onClick={()=>openCategory(c)}/>)}</div></>}</section>}
   {avatarPreviewOpen&&profile?.avatar_url&&<div className="avatar-preview-backdrop" role="dialog" aria-modal="true" aria-label="Profile picture preview" onClick={()=>setAvatarPreviewOpen(false)}><button className="avatar-preview-close" onClick={()=>setAvatarPreviewOpen(false)} aria-label="Close preview">×</button><img src={profile.avatar_url} alt={`${profile.username} profile picture`} onClick={e=>e.stopPropagation()}/></div>}
   {tab==="Grand Gist"&&<section className="page chat-page"><div className="page-title"><div className="eyebrow">THE COMMUNITY LOUNGE</div><h1>Grand Gist <span className="live-tag"><i/> LIVE</span></h1><p>Talk games, meet players and call people into your lobby.</p></div><div className="chat-panel"><div className="chat-head"><div><b><MessageCircle size={17}/> Grand Gist</b><small>Keep it friendly. 250 characters max.</small></div><span className="online-pill"><i/> Public chat</span></div><div className="chat-messages">{messages.length?messages.map(m=>{const own=m.player_id===profile?.id;return <div className={`chat-message ${own?"own-message":"other-message"}`} key={m.id}><button className="chat-avatar" onClick={()=>void openPlayerProfile(m.player_id)} aria-label={`View ${m.profiles?.username||"player"} profile`}>{m.profiles?.avatar_url?<img src={m.profiles.avatar_url} alt=""/>:initials(m.profiles?.username||"??")}{m.profiles?.contact_email_verified_at&&<img className="chat-verified-badge" src="/images/gamedock-verified-badge.png" alt="Verified" title="Verified player"/>}</button><div className="chat-bubble">{!own&&<button className="chat-sender" onClick={()=>void openPlayerProfile(m.player_id)}>{m.profiles?.username||"Player"}</button>}<small className="chat-time">{new Date(m.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}{m.edited_at?" · edited":""}</small><p>{m.content}</p>{own&&!m.id.startsWith("pending-")&&<div className="message-menu-wrap"><button className="message-menu-trigger" aria-label="Message options" aria-expanded={openMessageMenu===m.id} onClick={()=>setOpenMessageMenu(v=>v===m.id?null:m.id)}>⋯</button>{openMessageMenu===m.id&&<div className="message-menu"><button onClick={async()=>{setOpenMessageMenu(null);const next=window.prompt("Edit your message",m.content);if(next===null)return;const value=next.trim();if(!value||value.length>250)return setNotice("Message must be 1–250 characters.");const {error}=await supabase!.from("grand_gist_messages").update({content:value,edited_at:new Date().toISOString()}).eq("id",m.id).eq("player_id",profile?.id??"");if(error)setNotice(error.message);else setMessages(prev=>prev.map(x=>x.id===m.id?{...x,content:value,edited_at:new Date().toISOString()}:x));}}>Edit</button><button className="danger" onClick={async()=>{setOpenMessageMenu(null);if(!window.confirm("Delete this message?"))return;const {error}=await supabase!.from("grand_gist_messages").delete().eq("id",m.id).eq("player_id",profile?.id??"");if(error)setNotice(error.message);else setMessages(prev=>prev.filter(x=>x.id!==m.id));}}>Delete</button></div>}</div>}</div></div>}) : <div className="empty-state compact"><div className="empty-icon">💬</div><h3>It's quiet in here</h3><p>Start the conversation when you're ready.</p></div>}</div><div className="chat-compose"><input value={chatText} maxLength={250} onChange={e=>setChatText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendMessage()} placeholder={profile?"Say something to the community…":"Create a player profile to chat"} disabled={!profile}/><span>{chatText.length}/250</span><button className="send-btn" onClick={sendMessage} disabled={!profile||!chatText.trim()||sendingMessage}><Send size={17}/></button></div></div></section>}
   {tab==="Leaderboard"&&<section className="page"><div className="page-title"><div className="eyebrow">THE TOP PLAYERS</div><h1>Leaderboard</h1><p>Wins are counted only for games configured as competitive.</p></div><div className="leader-list">{rankings.length?rankings.map((r,i)=><div className="leader-row" key={r.player_id}><strong>#{i+1}</strong><div className="leader-avatar">{initials(r.profiles?.username||"??")}</div><b>{r.profiles?.username||"Player"}</b><span>{r.wins||0} wins</span></div>):<div className="empty-state"><h3>No rankings yet</h3><p>Competitive game results will appear here.</p></div>}</div></section>}
   {tab==="Profile"&&<section className="page"><div className="page-title"><div className="eyebrow">YOUR PLAYER IDENTITY</div><h1>MY PROFILE</h1><p>Your identity, play history and achievements across GameDock.</p></div><div className="profile-panel">{profile?<><div className="profile-top"><div className="profile-avatar profile-avatar-edit" title="View profile picture" onClick={()=>profile.avatar_url&&setAvatarPreviewOpen(true)}>{profile.avatar_url?<img src={profile.avatar_url} alt="Profile"/>:initials(profile.username)}<button type="button" className="avatar-camera-btn" aria-label="Edit profile picture" title="Edit profile picture" onClick={e=>{e.stopPropagation();avatarInputRef.current?.click()}}><Camera size={15}/></button></div><input ref={avatarInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{const f=e.target.files?.[0];if(f)uploadProfileAvatar(f)}}/><div><div className="profile-name-row"><h2>{profile.username}</h2>{profile.contact_email_verified_at&&<img className="verified-badge-image" src="/images/gamedock-verified-badge.png" alt="Verified email" title="Verified email"/>}<button className="text-btn" onClick={()=>setEditingUsername(v=>!v)}> {editingUsername?"Cancel":<Pencil size={14} aria-label="Edit username"/>}</button></div>{avatarUploading&&<small className="muted">Uploading picture…</small>}</div></div>{editingUsername&&<div className="profile-edit-row"><input value={username} onChange={e=>setUsername(e.target.value)} maxLength={20} placeholder="New username"/><button type="button" className="primary-btn" disabled={loading} onClick={()=>{explicitProfileSaveRef.current=true;void saveUsername();}}>{loading?"Saving…":"Save username"}</button></div>}<div className="stats-grid"><Stat label="Games played" value={stats.played||0} onClick={()=>setNotice(`Games played: ${stats.played||0}. Detailed match history will appear when game-result tracking is connected.`)}/><Stat label="Wins" value={stats.wins||0} onClick={()=>setNotice(`Wins: ${stats.wins||0}. Match details require game-result records.`)}/><Stat label="Losses" value={stats.losses||0} onClick={()=>setNotice(`Losses: ${stats.losses||0}. Match details require game-result records.`)}/></div><p className="muted">Tap your picture to view it. Use the camera icon to change it. Your account menu is available from the avatar in the top-right corner.</p></>:<div className="profile-create"><div className="profile-avatar large"><UserRound size={35}/></div><h2>Create your player identity</h2><p>No email or password needed. Choose a unique username to be recognized in rooms and chat.</p><input value={username} onChange={e=>setUsername(e.target.value)} maxLength={20} placeholder="Choose username (3–20 characters)"/><button type="button" className="primary-btn" disabled={loading||!backendReady} onClick={()=>{explicitProfileSaveRef.current=true;void saveUsername();}}>{loading?"Saving…":"Create profile"} <ChevronRight size={17}/></button><button className="text-btn" onClick={()=>{setAccountAction("login");setAccountValue("");setAccountValue2("")}}>Already have a player account? Sign in</button></div>}</div></section>}
   {tab==="Admin"&&<section className="page"><div className="page-title"><div className="eyebrow">PLATFORM CONTROL</div><h1>Admin dashboard</h1><p>Review community game submissions and manage publication.</p></div>{!isAdmin?<div className="profile-panel"><h2>Activate primary administrator</h2><p className="muted">Enter the one-time administrator activation code configured in your Supabase migration.</p><input className="admin-input" value={adminCode} onChange={e=>setAdminCode(e.target.value)} placeholder="Administrator activation code"/><button className="primary-btn" disabled={adminBusy||!adminCode.trim()} onClick={claimAdminAccess}>{adminBusy?"Checking…":"Activate administrator access"}</button></div>:<><div className="admin-toolbar"><div><b>{submissions.filter(s=>s.status==="pending").length}</b><span> Pending reviews</span></div><button className="ghost-btn" onClick={loadSubmissions}>Refresh submissions</button></div><div className="admin-list">{submissions.length?submissions.map(s=><article className="admin-submission" key={s.id}><div><span className={`admin-status ${s.status}`}>{s.status}</span><h3>{s.title}</h3><p>{s.description||"No description provided."}</p><small>Category: {s.category_slug} · Submitted by {s.profiles?.username||"Player"} · {new Date(s.created_at).toLocaleDateString()}</small><small>ZIP stored securely: {s.storage_path.split("/").pop()}</small></div>{s.status==="pending"&&<div className="admin-actions"><button className="ghost-btn" onClick={()=>downloadSubmission(s.storage_path)}>Download ZIP</button><button className="primary-btn" onClick={()=>reviewSubmission(s.id,"approved")}>Approve</button><button className="ghost-btn" onClick={()=>reviewSubmission(s.id,"rejected")}>Reject</button></div>}</article>):<div className="empty-state"><h3>No submissions yet</h3><p>New game submissions will appear here for review.</p></div>}</div></>}</section>}
   {tab==="Submit Game"&&<section className="page"><div className="page-title"><div className="eyebrow">COMMUNITY CONTRIBUTIONS</div><h1>Submit a game</h1><p>Upload a ZIP package for administrator review.</p></div><div className="profile-panel game-submit-form"><label>Game title<input value={submissionTitle} onChange={e=>setSubmissionTitle(e.target.value)} maxLength={70} placeholder="Your game title"/></label><label>Description<textarea value={submissionDescription} onChange={e=>setSubmissionDescription(e.target.value)} maxLength={500} placeholder="Tell players about your game"/></label><label>Category<select value={submissionCategory} onChange={e=>setSubmissionCategory(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Game ZIP file<input type="file" accept=".zip,application/zip" onChange={e=>setSubmissionFile(e.target.files?.[0]||null)}/><small>Maximum 100 MB. Include an index.html entry file and your game assets.</small></label><button className="primary-btn" disabled={adminBusy||!profile||!submissionTitle.trim()||!submissionFile} onClick={submitGame}>{adminBusy?"Uploading…":"Submit for review"}</button></div></section>}
   <footer>© {new Date().getFullYear()} GAMEDOCK MULTI-VERSE <span>PLAY • CONNECT • REPEAT</span></footer>
  </main>
 </div>
}
function CategoryCard({c,players,games,onClick}:{c:Category;players:number;games:number;onClick:()=>void}){return <button className="category-card" onClick={onClick}><div className={`category-art ${c.gradient}`}><span>{c.icon}</span><div className="card-glow"/></div><div className="category-info"><div><h3>{c.name}</h3><p>{c.description}</p></div><ChevronRight size={18}/></div><div className="category-stats"><span><Users size={14}/>{players.toLocaleString()} players</span><span><Gamepad2 size={14}/>{games} games</span><b>ENTER ROOM</b></div></button>}
function Stat({label,value,onClick}:{label:string;value:number;onClick:()=>void}){return <button type="button" className="stat-card" onClick={onClick}><strong>{value.toLocaleString()}</strong><span>{label}</span></button>}
