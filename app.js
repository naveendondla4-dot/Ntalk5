const app = document.getElementById("app");
const cfg = window.NTALK_CONFIG || {};
const hasSupabase = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
const sb = hasSupabase ? window.supabase.createClient(cfg.SUPABASE_URL.replace(/\/rest\/v1\/?$/,""), cfg.SUPABASE_ANON_KEY) : null;
let recoveryMode = location.hash.includes("type=recovery");
if(sb) sb.auth.onAuthStateChange(ev=>{ if(ev==="PASSWORD_RECOVERY"){ recoveryMode=true; render(); } });

const state = {
  user: JSON.parse(localStorage.getItem("ntalk_user") || "null"),
  page: "chats",
  activeChat: null,
  chatTab: "chats",
  chats: [],
  people: [],
  messages: [],
  channel: null,
  presence: null,
  signal: null,
  typingTimer: null,
  theme: localStorage.getItem("ntalk_theme") || "dark",
  call: null
};
let peer = null, localStream = null, remoteStream = null, pendingIce = [];

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const uid = () => state.user?.id || "";
const meName = () => state.user?.name || "NTalk User";
const saveUser = () => localStorage.setItem("ntalk_user", JSON.stringify(state.user));
const avatarName = n => (String(n || "N").trim()[0] || "N").toUpperCase();
const fmt = d => d ? new Date(d).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "";

function ico(name,filled){
  const p={
    mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    bookmark:'<path d="M6 4h12v17l-6-4-6 4Z"/>',
    minimize:'<path d="M4 14h6v6M20 10h-6V4M10 14l-6 6M14 10l6-6"/>',
    chat:'<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-9.5A7.5 7.5 0 0 1 10.5 4h2A7.5 7.5 0 0 1 20 11.5Z"/>',
    phone:'<path d="M7 4h3l1.5 4-2 1.5a15 15 0 0 0 5 5l1.5-2 4 1.5v3c0 1-1 1.5-2 1.5C11 18.5 5.5 13 5.5 6c0-1 .5-2 1.5-2Z"/>',
    video:'<rect x="3" y="6" width="12" height="12" rx="3"/><path d="m15 10 6-3v10l-6-3Z"/>',
    users:'<path d="M16 20v-1.5A3.5 3.5 0 0 0 12.5 15h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3"/><path d="M17 11a3 3 0 1 0-1-5.8M17 15h1.5A3.5 3.5 0 0 1 22 18.5V20"/>',
    user:'<circle cx="12" cy="8" r="3"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    search:'<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
    more:'<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
    smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
    attach:'<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
    send:'<path d="m4 4 17 8-17 8 3-8-3-8Z"/><path d="M7 12h14"/>',
    mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
    camera:'<path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3"/>',
    x:'<path d="m6 6 12 12M18 6 6 18"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    theme:'<path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
    download:'<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'
  };
  return `<svg class="ui-icon${filled?" filled":""}" viewBox="0 0 24 24" aria-hidden="true">${p[name] || EXTRA_ICONS[name] || p.chat}</svg>`;
}

async function forgotPassword(){
 if(!hasSupabase)return alert("Supabase configuration missing.");
 const typed=document.getElementById("email")?.value.trim()||"";
 const email=(prompt("Enter your account email:",typed)||"").trim();
 if(!email)return;
 const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
 if(error)return alert(error.message);
 alert("If this email has an account, a password reset link was sent. Open the link on this device.");
}
function resetView(){
 return `<main class="auth"><section class="auth-card">
 <div class="brand"><div class="logo">N</div><div><h1>NTalk</h1><p>Set a new password</p></div></div>
 <label>New password</label><input id="newPass" type="password" autocomplete="new-password" placeholder="At least 6 characters">
 <label>Confirm password</label><input id="newPass2" type="password" autocomplete="new-password" placeholder="Repeat password">
 <button class="primary wide" onclick="doResetPassword()">Save new password</button>
 </section></main>`;
}
async function doResetPassword(){
 const p1=document.getElementById("newPass").value,p2=document.getElementById("newPass2").value;
 if(p1.length<6)return alert("Password must be at least 6 characters.");
 if(p1!==p2)return alert("Passwords do not match.");
 const {error}=await sb.auth.updateUser({password:p1});
 if(error)return alert(error.message);
 recoveryMode=false;
 history.replaceState(null,"",location.pathname);
 const {data}=await sb.auth.getSession();
 if(data.session){await loadProfile(data.session.user);await initBackend()}
 alert("Password updated.");
 render();
}
async function doLogin(){
 const email=document.getElementById("email").value.trim(), password=document.getElementById("password").value;
 if(!email||!password)return alert("Enter email and password.");
 if(!hasSupabase)return alert("Supabase is not configured.");
 const {data,error}=await sb.auth.signInWithPassword({email,password});
 if(error)return alert(error.message);
 await loadProfile(data.user); await initBackend(); render();
}
async function doRegister(){
 const name=document.getElementById("name").value.trim()||"NTalk User";
 const username=(document.getElementById("username").value.trim()||"ntalkuser").replace(/^@/,"").toLowerCase();
 const email=document.getElementById("email").value.trim(), password=document.getElementById("password").value;
 if(!email||password.length<6)return alert("Enter a valid email and a password of 6+ characters.");
 if(!/^[a-z0-9_.]{3,24}$/.test(username))return alert("Username: 3-24 characters, letters, numbers, _ or . only.");
 {const av=await sb.rpc("username_available",{u:username});if(!av.error&&av.data===false)return alert("This username is already taken. Please choose another.")}
 const {data,error}=await sb.auth.signUp({email,password,options:{data:{full_name:name,display_name:name,username}}});
 if(error)return alert(error.message);
 if(!data.user)return;
 const {error:pe}=await sb.from("profiles").upsert({id:data.user.id,username,full_name:name});
 if(pe)return alert(pe.message);
 if(data.session){await loadProfile(data.user);await initBackend();render();}
 else alert("Account created. Email confirmation is currently enabled in Supabase, so confirm the email before login.");
}
async function loadProfile(user){
 const {data}=await sb.from("profiles").select("*").eq("id",user.id).maybeSingle();
 state.user={id:user.id,email:user.email,name:data?.display_name||data?.full_name||user.user_metadata?.full_name||user.user_metadata?.name||user.user_metadata?.display_name||user.email.split("@")[0],username:"@"+(data?.username||user.user_metadata?.username||"user"),avatar_url:data?.avatar_url||user.user_metadata?.avatar_url||null,needsSetup:!!data?.needs_setup};
 saveUser();
}
async function logout(){
 try{if(state.channel)await sb.removeChannel(state.channel);if(state.presence)await sb.removeChannel(state.presence);if(state.signal)await sb.removeChannel(state.signal);if(state.typingCh)await sb.removeChannel(state.typingCh);await unregisterPush();await sb.auth.signOut();}catch{}
 clearInterval(state.lsTimer);state.lsTimer=null;state.pushActive=false;state.replyTo=null;state.statuses=[];state.statusMine=null;stopRing();
 state.channel=null;state.channelUser=null;state.typingCh=null;state.typingUser=null;state.presence=null;state.signal=null;state.activeChat=null;state.page="chats";state.chatTab="chats";
 state.user=null; state.chats=[]; state.people=[]; state.messages=[]; localStorage.removeItem("ntalk_user"); endCall(false); leaveGroupCall(false); dismissGroupInvite(); state.loginStep="home"; state.callLogs=[]; state.prefs=new Map(); state.notes=new Map(); state.secretIds=new Set(); state.secretUnlocked=false; state.secretOpen=false; state.hasSecretPin=null; state.following=null;state.followingLoaded=false;state.followStats=null;state.pfGridHtml=null;state.pfGridAt=0; state.shortsMounted=false; state.searchResults=[]; state.peopleQuery=""; render();
}
function setTheme(t){state.theme=t;localStorage.setItem("ntalk_theme",t);render()}
function toggleTheme(){setTheme(state.theme==="dark"?"light":"dark")}

function sidebar(){
 return `<aside class="sidebar"><div class="side-brand"><div class="logo small">N</div><b>NTalk</b><button class="icon-btn" onclick="toggleTheme()">${ico("theme")}</button></div>
 <nav>
 <button class="${state.page==="chats"?"selected":""}" onclick="state.page='chats';state.activeChat=null;render()">${ico("chat")}<span>Chats</span></button>
 <button class="${state.page==="calls"?"selected":""}" onclick="state.page='calls';state.activeChat=null;render()">${ico("phone")}<span>Calls</span></button>
 <button class="${state.page==="groups"?"selected":""}" onclick="state.page='groups';state.activeChat=null;render()">${ico("users")}<span>Groups</span></button>
 <button class="${state.page==="shorts"?"selected":""}" onclick="openShorts()">${ico("film")}<span>Reels</span></button>
 <button class="${state.page==="profile"?"selected":""}" onclick="state.page='profile';state.activeChat=null;render()">${ico("user")}<span>Profile</span></button>
 </nav>
 <div class="side-user">${avatarBox(meName(),state.user?.avatar_url)}<div><b>${esc(meName())}</b><small>${esc(state.user?.username||"@user")}</small></div></div></aside>`;
}

function visibleChats(){return state.chats.filter(c=>!c.is_group&&c.hasMsg&&!isSecret(c.id)&&!prefOf(c.id).archived)}
const normProfile=r=>({id:r.id,username:r.username,full_name:r.full_name,display_name:r.full_name||r.username,avatar_url:r.avatar_url||null,online:(state.onlineUsers||[]).includes(r.id)});
function personRow(p){
 const existing=state.chats.find(c=>!c.is_group&&c.user_id===p.id&&c.hasMsg);
 return `<button class="chat-row${state.notes&&state.notes.has(p.id)?" has-note":""}" onclick="startChatWith('${p.id}')">${state.notes&&state.notes.has(p.id)?noteBubble(p.id):""}${avatarBox((nickOf(p.id)||p.display_name||p.username),p.avatar_url,p.online?"online":"")}<div class="chat-info"><b>${esc((nickOf(p.id)||p.display_name||p.username))}</b><span>@${esc(p.username)}${p.online?" · Online":""}</span></div><div class="chat-meta"><small>${existing?"Chat":"New"}</small></div></button>`;
}
function peopleBody(){
 const q=(state.peopleQuery||"").trim();
 if(q.length<2)return `<div class="empty-small">Search by name or username to find people.<br>Nobody is shown until you search.</div>`;
 if(state.searching)return `<div class="empty-small">Searching…</div>`;
 const rows=(state.searchResults||[]).map(personRow).join("");
 return rows||`<div class="empty-small">No users found for “${esc(q)}”.</div>`;
}
let peopleTimer=null;
function filterDirectory(v){state.dirQuery=v;const el=document.getElementById("directoryRows");if(el)el.innerHTML=directoryHtml()}
async function refreshDirectory(){await loadPeople();await loadChats();render()}
async function loadPeople(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("profiles").select("*").neq("id",uid());
 if(error){console.warn(error);return;}
 state.people=(data||[]).map(p=>({...p,display_name:p.display_name||p.full_name||p.username,online:false})).sort((x,y)=>(x.display_name||"").localeCompare(y.display_name||""));
 updatePresenceFlags();
}
async function loadChats(){
 if(!hasSupabase||!uid())return;
 await loadPeople();
 const [pc,gc]=await Promise.all([sb.rpc("my_chats"),sb.rpc("my_groups")]);
 if(pc.error)console.warn(pc.error);
 const dsr=(pc.data&&pc.data.length)?await sb.from("chats").select("id,disappear_seconds").in("id",pc.data.map(r=>r.chat_id)):{data:[]};
 const dmap=new Map((dsr.data||[]).map(r=>[r.id,r.disappear_seconds||0]));
 if(gc.error)console.warn(gc.error);
 const old=new Map(state.chats.map(c=>[c.id,c]));
 const lastMsg=async id=>{let q=sb.from("messages").select("content,message_type,created_at").eq("chat_id",id);const ca=prefOf(id).cleared_at;if(ca)q=q.gt("created_at",ca);const {data}=await q.order("created_at",{ascending:false}).limit(1).maybeSingle();return data};
 const label=l=>l?((isPoll(l.content)?"📊 Poll":l.content)||(l.message_type==="image"?"Photo":l.message_type==="video"?"Video":l.message_type==="audio"?"🎤 Voice message":"File")):"";
 const seen=new Set(), priv=[];
 for(const r of (pc.data||[])){if(seen.has(r.other_user_id))continue;seen.add(r.other_user_id);priv.push(r)}
 const groups=gc.data||[];
 const lasts=await Promise.all([...priv.map(r=>lastMsg(r.chat_id)),...groups.map(g=>lastMsg(g.chat_id))]);
 const result=[];
 priv.forEach((r,i)=>{
   const person=state.people.find(p=>p.id===r.other_user_id), last=lasts[i], o=old.get(r.chat_id);
   result.push({id:r.chat_id,is_group:false,user_id:r.other_user_id,avatar_url:person?.avatar_url||null,name:nickOf(r.other_user_id)||person?.display_name||"NTalk User",username:person?"@"+person.username:"",online:false,msg:label(last)||"Tap to chat",time:last?.created_at||"",hasMsg:!!last||!!o?.hasMsg||!!prefOf(r.chat_id).cleared_at,unread:o?.unread||0,disappear:dmap.get(r.chat_id)||0});
 });
 groups.forEach((g,gi)=>{
   const last=lasts[priv.length+gi], o=old.get(g.chat_id);
   result.push({id:g.chat_id,is_group:true,name:g.name,members:Number(g.member_count)||0,created_by:g.created_by,msg:label(last)||"Group created",time:last?.created_at||"",hasMsg:true,unread:o?.unread||0});
 });
 result.sort((a,b)=>(prefOf(b.id).pinned?1:0)-(prefOf(a.id).pinned?1:0)||String(b.time||"").localeCompare(String(a.time||"")));
 const activeId=state.chats[state.activeChat]?.id;
 state.chats=result;
 if(activeId){const k=result.findIndex(c=>c.id===activeId);state.activeChat=k>=0?k:null}
 updatePresenceFlags();updateBadge();
}
function updatePresenceFlags(){
 const online=new Set(state.onlineUsers||[]);
 state.chats.forEach(c=>c.online=online.has(c.user_id));
 state.people.forEach(p=>p.online=online.has(p.id));
}
async function startChatWith(userId){
 let c=state.chats.find(x=>!x.is_group&&x.user_id===userId);
 if(c&&isSecret(c.id)&&!state.secretUnlocked){const ok=await unlockSecret();if(!ok)return}
 if(!c){
   const found=state.people.find(x=>x.id===userId)||(state.searchResults||[]).find(x=>x.id===userId)||(state.callCandidates||[]).find(x=>x.id===userId);
   const {data:chatId,error}=await sb.rpc("get_or_create_private_chat",{other_user:userId});
   if(error)return alert(error.message);
   await loadPeople();
   const p=state.people.find(x=>x.id===userId)||found;
   c=state.chats.find(x=>x.id===chatId);
   if(!c){
     c={id:chatId,is_group:false,user_id:userId,avatar_url:p?.avatar_url||null,name:p?.display_name||"NTalk User",username:p?"@"+p.username:"",online:p?.online||false,msg:"Tap to chat",time:"",hasMsg:false,unread:0};
     state.chats.unshift(c);
   }
 }
 state.page="chats";
 state.activeChat=state.chats.indexOf(c);
 state.chatTab="chats";
 state.replyTo=null;state.forceScroll=true;state.stickUntil=Date.now()+2500;
 await loadMessages(c);
 fetchLastSeen(c);
 subscribeMessageChannel();
 render(); scrollMessages();
}
async function openChat(i){const c=state.chats[i];if(!c)return;c.unread=0;state.activeChat=i;state.replyTo=null;state.forceScroll=true;state.stickUntil=Date.now()+2500;await loadMessages(c);fetchLastSeen(c);subscribeMessageChannel();updateBadge();render();scrollMessages()}
function openChatById(id){const i=state.chats.findIndex(c=>c.id===id);if(i<0)return;if(isSecret(id)&&!state.secretUnlocked){unlockSecret().then(ok=>{if(ok)openChatById(id)});return}state.page=state.chats[i].is_group?"groups":"chats";state.chatTab="chats";openChat(i)}
const avatarBox=(name,url,cls="")=>`<div class="avatar ${cls}">${url?`<img src="${esc(url)}" alt="" loading="lazy">`:esc(avatarName(name))}</div>`;
const senderName=id=>state.people.find(p=>p.id===id)?.display_name||"Member";

function conversation(){
 const c=state.chats[state.activeChat];
 if(!c)return `<div class="empty"><div class="logo">N</div><h2>Choose a chat</h2><p>Open People to start a private chat.</p></div>`;
 const sub=convStatusText(c);
 const calls=c.is_group?`<button onclick="startGroupCall('voice')" title="Group voice call">${ico("phone")}</button><button onclick="startGroupCall('video')" title="Group video call">${ico("video")}</button>`:`<button onclick="startCall('voice')">${ico("phone")}</button><button onclick="startCall('video')">${ico("video")}</button>`;
 const fbtn=(!c.is_group&&c.user_id&&state.followingLoaded&&!isFollowing(c.user_id))?`<button class="ig-btn mini" data-fuid="${c.user_id}" onclick="event.stopPropagation();toggleFollow('${c.user_id}')">Follow</button>`:"";
 const gate=isBlockedChat(c)?blockGate(c):msgLocked(c)?`<div class="follow-gate"><span>Follow <b>${esc(c.name)}</b> to send messages</span><button class="ig-btn" data-fuid="${c.user_id}" onclick="toggleFollow('${c.user_id}')">Follow</button></div>`:null;
 const rb=state.replyTo?`<div class="reply-bar"><div class="rb-body"><b>${esc(state.replyTo.name)}</b><span>${esc(state.replyTo.text)}</span></div><button type="button" onclick="cancelReply()">✕</button></div>`:"";
 return `<section class="conversation"><header class="chat-head" onclick="headClick(event)"><button class="mobile-back" onclick="state.activeChat=null;render()">‹</button>
 ${c.is_group?`<div class="avatar group">${ico("users")}</div>`:avatarBox(c.name,c.avatar_url,c.online?"online":"")}<div class="hd-name"><b>${esc(c.name)}${c.disappear?` <span class="vanish-badge">⏱ ${disappearLabel(c.disappear)}</span>`:""}</b><small>${esc(sub)}</small></div>
 <div class="head-actions">${fbtn}${calls}<button onclick="chatInfo()">${ico("more")}</button></div></header>
 <div id="messages" class="messages" style="${wallStyle(c.id)}">${state.messages.map(messageBubble).join("")||`<div class="empty-chat">No messages yet. Say hello 👋</div>`}${typingBubble(c)}</div>
 ${rb}${gate||`<form class="composer" onsubmit="sendMessage(event)"><button type="button" onclick="emoji()">${ico("smile")}</button><input id="msg" autocomplete="off" placeholder="Type a message..." oninput="typingChanged(this.value)"><button type="button" class="mic-btn" onclick="toggleRecord()" title="Voice message">${ico("mic")}</button><label class="attach" title="Attach">${ico("attach")}<input id="file" type="file" hidden onchange="uploadMedia(this.files[0])"></label><button class="send" type="submit">${ico("send")}</button></form>`}
 </section>`;
}
function messageBubble(m){
 const mine=m.sender_id===uid();
 const c=state.chats[state.activeChat];
 if(m.deleted_at)return `<div class="bubble ${mine?"me":"them"} deleted" data-mid="${m.id}"><i>🚫 This message was deleted</i><small>${fmt(m.created_at)}</small></div>`;
 let body=mentionHtml(esc(m.content||"")).replace(/https?:\/\/[^\s<]*[?&]reel=([0-9a-fA-F-]{36})/g,(u,rid)=>`<a href="${u}" class="reel-link" onclick="openReelById('${rid}');return false">▶ Watch reel</a>`);
 if(m.file_path){
   const label=esc(m.file_name||"Attachment"), mime=m.mime_type||"";
   if(!m._url) body=`<button class="media-load" onclick="loadMedia('${m.id}')">⚠ ${label}<small>Tap to load</small></button>`;
   else if(mime.startsWith("image/")) body=`<img class="media" src="${esc(m._url)}" alt="${label}" onclick="openMedia('${m.id}')" onload="imgLoaded()" onerror="refreshMedia('${m.id}')">`;
   else if(mime.startsWith("video/")) body=`<video class="media" src="${esc(m._url)}" controls playsinline preload="metadata"></video>`;
   else if(mime.startsWith("audio/")) body=`<audio controls src="${esc(m._url)}"></audio>`;
   else body=`<a href="${esc(m._url)}" target="_blank" rel="noopener" download="${label}">${ico("attach")} ${label}</a>`;
 }
 if(isPoll(m.content))body=pollHtml(m);
 const who=(!mine&&c?.is_group)?`<b class="sender-name">${esc(senderName(m.sender_id))}</b>`:"";
 let quote="";
 if(m.reply_to){
   const o=state.messages.find(x=>x.id===m.reply_to);
   quote=`<div class="quote" onclick="jumpToMsg('${m.reply_to}')"><b>${o?esc(o.sender_id===uid()?"You":senderName(o.sender_id)):"Message"}</b><span>${o?esc(msgSnippet(o)):"Original message unavailable"}</span></div>`;
 }
 let tick="";
 if(mine)tick=c?.is_group?`<span class="tick">✓</span>`:m.seen_at?`<span class="tick seen">✓✓</span>`:m.delivered_at?`<span class="tick">✓✓</span>`:`<span class="tick">✓</span>`;
 return `<div class="bubble ${mine?"me":"them"}" data-mid="${m.id}">${who}${quote}${body}<small>${m.disappear_after?'<span class="vanish-ic">⏱</span>':""}${state.starred&&state.starred.has(m.id)?'<span class="star-ic">★</span>':""}${fmt(m.created_at)}${tick}</small>${reactChips(m)}</div>`;
}
async function loadMedia(id){
 const m=state.messages.find(x=>x.id===id);if(!m)return;
 m._url=await signedUrl(m.file_path);
 if(!m._url)alert("Could not load this file. The 'ntalk-media' storage bucket may be missing (run supabase_ntalk_final.sql).");
 render();
}
async function refreshMedia(id){
 const m=state.messages.find(x=>x.id===id);if(!m||m._retried)return;
 m._retried=true;m._url=await signedUrl(m.file_path);render();
}
function openMedia(id){
 const m=state.messages.find(x=>x.id===id);if(!m?._url)return;
 document.getElementById("mediaView")?.remove();
 document.body.insertAdjacentHTML("beforeend",`<div id="mediaView" class="media-view" onclick="if(event.target===this)closeMedia()"><button class="mv-close" onclick="closeMedia()">✕</button><img src="${esc(m._url)}" alt=""><a class="mv-save" href="${esc(m._url)}" download="${esc(m.file_name||"photo")}" target="_blank" rel="noopener">Download</a></div>`);
}
function closeMedia(){document.getElementById("mediaView")?.remove()}
async function signedUrl(path){
 const {data,error}=await sb.storage.from("ntalk-media").createSignedUrl(path,3600);
 return error?null:data?.signedUrl||null;
}
async function loadMessages(c){
 if(!hasSupabase||!c)return;
 let q=sb.from("messages").select("*").eq("chat_id",c.id);const ca=prefOf(c.id).cleared_at;if(ca)q=q.gt("created_at",ca);const {data,error}=await q.order("created_at",{ascending:true});
 if(error){console.warn(error);state.messages=[];return;}
 state.messages=(data||[]).filter(m=>!isExpired(m));if((data||[]).some(isExpired))purgeChatSoon(c.id);
 await Promise.all(state.messages.filter(m=>m.file_path).map(async m=>{m._url=await signedUrl(m.file_path)}));
 if(!c.is_group)markSeen(c.id);
 probeChannels();loadExtras();loadVotes();
}
async function sendMessage(e){
 e.preventDefault();
 const input=document.getElementById("msg"), text=input.value.trim(), c=state.chats[state.activeChat];
 if(!text||!c)return;
 if(msgLocked(c)){alert("Follow "+c.name+" to send messages");return}
 if(isBlockedChat(c)){alert("Messaging is not available with this user.");return}
 const reply=state.replyTo;
 const {data,error}=await sb.from("messages").insert({chat_id:c.id,sender_id:uid(),receiver_id:c.is_group?null:c.user_id,content:text,message_type:"text",reply_to:reply?reply.id:null}).select().single();
 if(error)return alert(error.message);
 state.replyTo=null;state.forceScroll=true;
 state.messages.push(data); c.msg=text;c.time=data.created_at;c.hasMsg=true;input.value="";
 await notifyTyping(false);render();scrollMessages();
 pushNotify({type:"message",message_id:data.id});
}
function scrollMessages(){setTimeout(()=>{const m=document.getElementById("messages");if(m)m.scrollTop=m.scrollHeight},40)}
function emoji(){const i=document.getElementById("msg");if(i){i.value+=" 😊";i.focus();typingChanged(i.value)}}

async function uploadMedia(file){
 const c=state.chats[state.activeChat];if(!file||!c)return;
 if(msgLocked(c)){alert("Follow "+c.name+" to send messages");return}
 if(isBlockedChat(c)){alert("Messaging is not available with this user.");return}
 const path=`${uid()}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
 const {error}=await sb.storage.from("ntalk-media").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});
 if(error)return alert(error.message);
 const type=file.type.startsWith("image/")?"image":file.type.startsWith("video/")?"video":file.type.startsWith("audio/")?"audio":"file";
 const reply=state.replyTo;
 const {data,error:me}=await sb.from("messages").insert({chat_id:c.id,sender_id:uid(),receiver_id:c.is_group?null:c.user_id,content:"",message_type:type,file_path:path,file_name:file.name,file_size:file.size,mime_type:file.type,reply_to:reply?reply.id:null}).select().single();
 if(me)return alert(me.message);
 state.replyTo=null;state.forceScroll=true;state.stickUntil=Date.now()+2500;
 data._url=await signedUrl(path);state.messages.push(data);c.msg=type==="image"?"Photo":type==="video"?"Video":type==="audio"?"🎤 Voice message":"File";c.time=data.created_at;c.hasMsg=true;render();scrollMessages();
 pushNotify({type:"message",message_id:data.id});
}
async function subscribeMessageChannel(){
 if(!hasSupabase||!uid())return;
 if(state.channel&&state.channelUser===uid())return;
 if(state.channel)await sb.removeChannel(state.channel);
 state.channelUser=uid();
 state.channel=sb.channel("ntalk-messages-"+uid())
 .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},onNewMessage)
 .on("postgres_changes",{event:"UPDATE",schema:"public",table:"messages"},onMessageUpdate)
 .on("postgres_changes",{event:"INSERT",schema:"public",table:"statuses"},()=>{
   clearTimeout(state._stT);
   state._stT=setTimeout(async()=>{await loadStatuses();if(state.page==="chats"&&!state.story)render()},400);
 })
 .on("postgres_changes",{event:"*",schema:"public",table:"notes"},()=>{
   clearTimeout(state._ntT);
   state._ntT=setTimeout(async()=>{await loadNotes();if(state.page==="chats")render()},400);
 })
 .on("postgres_changes",{event:"DELETE",schema:"public",table:"messages"},payload=>{
   const id=payload.old&&payload.old.id;if(!id)return;
   const i=state.messages.findIndex(x=>x.id===id);
   if(i>=0){state.messages.splice(i,1);render()}
 })
 .on("postgres_changes",{event:"UPDATE",schema:"public",table:"chats"},payload=>{
   const n=payload.new,c=state.chats.find(x=>x.id===n.id);
   if(!c||c.is_group)return;
   const nv=n.disappear_seconds||0;if((c.disappear||0)===nv)return;
   c.disappear=nv;
   showToast("Disappearing messages",nv?`Messages vanish ${disappearLabel(nv)} after they are seen`:"Turned off","");
   render();
 })
 .on("postgres_changes",{event:"DELETE",schema:"public",table:"chats"},payload=>{
   const id=payload.old&&payload.old.id;if(!id)return;
   const k=state.chats.findIndex(c=>c.id===id);if(k<0)return;
   const wasOpen=state.activeChat===k;
   state.chats.splice(k,1);
   if(wasOpen){state.activeChat=null;state.messages=[]}else if(state.activeChat!==null&&state.activeChat>k)state.activeChat--;
   loadPeople().then(()=>render());
 })
 .subscribe();
}
async function onNewMessage(payload){
 const m=payload.new;
 if(m.sender_id===uid())return;
 let c=state.chats.find(x=>x.id===m.chat_id);
 if(!c){await loadChats();c=state.chats.find(x=>x.id===m.chat_id)}
 if(!c)return;
 c.hasMsg=true;c.typing=false;
 const isOpen=state.activeChat!==null&&state.chats[state.activeChat]?.id===c.id;
 const visible=isOpen&&!document.hidden;
 if(m.file_path)m._url=await signedUrl(m.file_path);
 if(isOpen&&!state.messages.some(x=>x.id===m.id))state.messages.push(m);
 c.msg=reelPrev(m.content)||(m.message_type==="image"?"Photo":m.message_type==="video"?"Video":m.message_type==="audio"?"🎤 Voice message":"File");
 c.time=m.created_at;
 if(!c.is_group){
   const now=new Date().toISOString();
   if(visible)markSeen(c.id);else sb.from("messages").update({delivered_at:now}).eq("id",m.id).then(()=>{},()=>{});
 }
 if(!visible){c.unread=(c.unread||0)+1;notifyIncoming(c,m)}
 updateBadge();render();
}
async function setupTyping(){
 if(!hasSupabase||!uid())return;
 if(state.typingCh&&state.typingUser===uid())return;
 if(state.typingCh)await sb.removeChannel(state.typingCh);
 state.typingUser=uid();
 state.typingCh=sb.channel("ntalk-typing",{config:{broadcast:{self:false}}})
 .on("broadcast",{event:"typing"},({payload})=>{
   if(!payload||payload.from===uid())return;
   const c=state.chats.find(x=>x.id===payload.chat_id&&!x.is_group);
   if(!c)return;
   c.typing=!!payload.value;
   clearTimeout(c._tt);if(c.typing)c._tt=setTimeout(()=>{c.typing=false;if(state.chats[state.activeChat]?.id===c.id)render()},3000);
   if(state.activeChat!==null&&state.chats[state.activeChat]?.id===c.id)render();
 })
 .subscribe();
}
async function notifyTyping(value){
 if(hideTyping())return;
 const c=state.chats[state.activeChat];if(!state.typingCh||!c||c.is_group)return;
 try{await state.typingCh.send({type:"broadcast",event:"typing",payload:{from:uid(),chat_id:c.id,value}})}catch{}
}
function typingChanged(v){clearTimeout(state.typingTimer);notifyTyping(!!v);if(v)state.typingTimer=setTimeout(()=>notifyTyping(false),1200)}

/* ---------- notifications ---------- */
function updateBadge(){const n=state.chats.reduce((t,c)=>t+(isSecret(c.id)?0:(c.unread||0)),0);document.title=(n?`(${n}) `:"")+"NTalk"}
function playBeep(){try{const a=new (window.AudioContext||window.webkitAudioContext)();const o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);o.frequency.value=880;g.gain.setValueAtTime(.15,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.25);o.start();o.stop(a.currentTime+.25)}catch{}}
function showToast(title,body,chatId){
 document.getElementById("ntToast")?.remove();
 const t=document.createElement("div");t.id="ntToast";t.className="toast";
 t.innerHTML=`<b>${esc(title)}</b><span>${esc(body)}</span>`;
 t.onclick=()=>{t.remove();openChatById(chatId)};
 document.body.appendChild(t);setTimeout(()=>t.remove(),5000);
}
async function notifyIncoming(c,m){
 if(prefOf(c.id).muted)return;
 const sec=isSecret(c.id);
 const who=sec?"NTalk":(c.is_group?`${senderName(m.sender_id)} · ${c.name}`:c.name);
 const body=sec?"New message":(reelPrev(m.content)||(m.message_type==="image"?"📷 Photo":m.message_type==="video"?"🎥 Video":"📎 File"));
 if(document.hidden&&state.pushActive)return;
 playBeep();
 if(document.hidden&&"Notification" in window&&Notification.permission==="granted"){
   try{
     const reg=await navigator.serviceWorker?.getRegistration();
     if(reg)reg.showNotification(who,{body,icon:"icon.svg",badge:"icon.svg",tag:c.id,renotify:true,data:{chat_id:c.id}});
     else new Notification(who,{body,icon:"icon.svg"});
   }catch{}
 }else showToast(who,body,c.id);
}
async function enableNotifications(){
 if(!("Notification" in window))return alert("This browser does not support notifications.");
 if(Notification.permission==="denied")return alert("Notifications are blocked. Enable them in the browser's site settings.");
 if(Notification.permission!=="granted"){
   const r=await Notification.requestPermission();
   if(r!=="granted"){render();return alert("Notifications not enabled.")}
 }
 const ok=await registerPush();
 alert(ok?"Notifications enabled. You will get messages and calls even when the app is closed.":"Notifications are enabled while the app is open. Background push is not ready yet (VAPID key / send-push function missing).");
 render();
}
const notifStatus=()=>!("Notification" in window)?"Unsupported":Notification.permission==="granted"?"On":Notification.permission==="denied"?"Blocked":"Off";

/* ---------- groups ---------- */
function groupsView(){
 const rows=state.archOpen==="group"?archivedHtml("group"):archivedRow("group")+state.chats.map((c,i)=>c.is_group&&!isSecret(c.id)&&!prefOf(c.id).archived?groupRow(c,i):"").join("");
 return `<section class="chat-list"><header class="list-head"><div><h2>Groups</h2><p>Chat with many people</p></div><button class="round" onclick="openGroupModal()" title="New group">${ico("plus")}</button></header><div id="directoryRows">${rows||`<div class="empty-small">No groups yet. Tap <b>+</b> to create one.</div>`}</div></section>`;
}
function closeModal(){document.getElementById("modalRoot")?.remove()}
/* ---------- member picker (contacts + search) ---------- */
function pickInit(exclude=[]){
 const ex=new Set(exclude);
 state.pick={items:new Map(),selected:new Set(),exclude:ex};
 state.people.forEach(p=>{if(!ex.has(p.id))state.pick.items.set(p.id,p)});
}
function pickRowsHtml(){
 const pk=state.pick;if(!pk)return "";
 const rows=[...pk.items.values()].sort((a,b)=>(a.display_name||"").localeCompare(b.display_name||"")).map(p=>`<label class="pick-row"><input type="checkbox" value="${p.id}" ${pk.selected.has(p.id)?"checked":""} onchange="pickToggle('${p.id}',this.checked)">${avatarBox((nickOf(p.id)||p.display_name||p.username),p.avatar_url,"sm")}<span>${esc((nickOf(p.id)||p.display_name||p.username))}<small class="muted"> @${esc(p.username)}</small></span></label>`).join("");
 return rows||`<div class="empty-small">Search by name or username to add people.</div>`;
}
function pickToggle(id,on){const pk=state.pick;if(!pk)return;if(on)pk.selected.add(id);else pk.selected.delete(id)}
let pickTimer=null;
function pickSearch(q){
 clearTimeout(pickTimer);
 pickTimer=setTimeout(async()=>{
  const pk=state.pick;if(!pk)return;
  if(q.trim().length>=2){
   const {data,error}=await sb.rpc("search_profiles",{q:q.trim()});
   if(error)console.warn(error);
   else(data||[]).forEach(r=>{if(!pk.exclude.has(r.id)&&!pk.items.has(r.id))pk.items.set(r.id,normProfile(r))});
  }
  const el=document.getElementById("pickList");if(el)el.innerHTML=pickRowsHtml();
 },350);
}
function openGroupModal(){
 closeModal();pickInit([]);
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>New group</h3><input id="groupName" class="m-input" maxlength="60" placeholder="Group name"><input class="m-input" placeholder="Search name or username to add" oninput="pickSearch(this.value)" autocomplete="off"><div id="pickList" class="pick-list">${pickRowsHtml()}</div><div class="modal-actions"><button class="m-cancel" onclick="closeModal()">Cancel</button><button class="m-ok" onclick="createGroup()">Create</button></div></div></div>`);
}
async function createGroup(){
 const name=document.getElementById("groupName").value.trim();
 const ids=[...(state.pick?.selected||[])];
 if(!name)return alert("Enter a group name.");
 if(!ids.length)return alert("Select at least one member.");
 const {data:gid,error}=await sb.rpc("create_group",{group_name:name,member_ids:ids});
 if(error)return alert(error.message);
 closeModal();
 await loadChats();
 state.page="groups";
 const i=state.chats.findIndex(c=>c.id===gid);
 if(i>=0)await openChat(i);else render();
}
async function groupInfo(){
 const c=state.chats[state.activeChat];if(!c||!c.is_group)return;
 const {data,error}=await sb.rpc("group_members",{cid:c.id});
 if(error)return alert(error.message);
 const admin=c.created_by===uid();
 state._gm=data||[];
 const rows=state._gm.map(m=>`<div class="pick-row"><div class="avatar sm">${esc(avatarName(m.full_name||m.username))}</div><span class="grow">${esc(m.full_name||m.username)}${m.user_id===uid()?" (You)":""}${m.user_id===c.created_by?" · Admin":""}</span>${admin&&m.user_id!==uid()?`<button class="m-danger" onclick="removeMember('${m.user_id}')">Remove</button>`:""}</div>`).join("");
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>${esc(c.name)}${admin?` <button class="m-link" onclick="renameGroup()">Rename</button>`:""}</h3><p class="muted">${state._gm.length} members</p>${admin?`<button class="m-add" onclick="addMembersModal()">＋ Add members</button>`:""}<div class="pick-list">${rows}</div><div class="modal-actions"><button class="m-danger" onclick="leaveGroup()">Leave group</button><button class="m-ok" onclick="closeModal()">Close</button></div></div></div>`);
}
async function addMembersModal(){
 const c=state.chats[state.activeChat];if(!c)return;
 pickInit((state._gm||[]).map(m=>m.user_id));
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Add members</h3><input class="m-input" placeholder="Search name or username" oninput="pickSearch(this.value)" autocomplete="off"><div id="pickList" class="pick-list">${pickRowsHtml()}</div><div class="modal-actions"><button class="m-cancel" onclick="groupInfo()">Back</button><button class="m-ok" onclick="doAddMembers()">Add</button></div></div></div>`);
}
async function doAddMembers(){
 const c=state.chats[state.activeChat];if(!c)return;
 const ids=[...(state.pick?.selected||[])];
 if(!ids.length)return alert("Select at least one person.");
 const {error}=await sb.rpc("add_group_members",{cid:c.id,member_ids:ids});
 if(error)return alert(error.message);
 await loadChats();render();groupInfo();
}
async function removeMember(userId){
 const c=state.chats[state.activeChat];if(!c)return;
 if(!confirm("Remove this member from the group?"))return;
 const {error}=await sb.rpc("remove_group_member",{cid:c.id,member:userId});
 if(error)return alert(error.message);
 await loadChats();render();groupInfo();
}
async function renameGroup(){
 const c=state.chats[state.activeChat];if(!c)return;
 const name=(prompt("New group name:",c.name)||"").trim();
 if(!name||name===c.name)return;
 const {error}=await sb.rpc("rename_group",{cid:c.id,new_name:name});
 if(error)return alert(error.message);
 await loadChats();render();groupInfo();
}
async function leaveGroup(){
 const c=state.chats[state.activeChat];if(!c)return;
 if(!confirm("Leave this group?"))return;
 const {error}=await sb.rpc("leave_group",{cid:c.id});
 if(error)return alert(error.message);
 closeModal();state.activeChat=null;state.messages=[];
 await loadChats();render();
}

async function initPresence(){
 if(!hasSupabase||!uid())return;
 if(state.presence)await sb.removeChannel(state.presence);
 const ch=sb.channel("ntalk-presence",{config:{presence:{key:uid()}}});
 ch.on("presence",{event:"sync"},()=>{const ps=ch.presenceState();state.onlineUsers=Object.keys(ps);updatePresenceFlags();if(state.page==="chats")render()})
 .on("presence",{event:"join"},({key})=>{state.onlineUsers=[...(state.onlineUsers||[]),key];updatePresenceFlags();render()})
 .on("presence",{event:"leave"},({key})=>{state.onlineUsers=(state.onlineUsers||[]).filter(x=>x!==key);updatePresenceFlags();render();setTimeout(()=>{const c=state.chats[state.activeChat];if(c&&c.user_id===key)fetchLastSeen(c)},1500)});
 await ch.subscribe(async status=>{if(status==="SUBSCRIBED")await ch.track({online_at:new Date().toISOString()})});
 state.presence=ch;
}

const fmtDur=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")};
function fmtCallTime(ts){
 const d=new Date(ts),n=new Date(),y=new Date(n);y.setDate(n.getDate()-1);
 const t=d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
 if(d.toDateString()===n.toDateString())return "Today, "+t;
 if(d.toDateString()===y.toDateString())return "Yesterday, "+t;
 return d.toLocaleDateString([],{day:"numeric",month:"short"})+", "+t;
}
async function loadCallLogs(){
 if(!hasSupabase||!uid())return;
 state.callLogsAt=Date.now();
 const {data,error}=await sb.from("call_logs").select("*").order("started_at",{ascending:false}).limit(60);
 state.callLogsLoading=false;
 if(error){console.warn("call_logs",error);return}
 state.callLogs=data||[];
 await loadPeople();
 if(state.page==="calls")render();
}
function callRow(l){
 const mine=l.caller_id===uid();
 let name,avatar=null,otherId=null;
 if(l.is_group){const c=state.chats.find(x=>x.id===l.chat_id);name=c?c.name:"Group call"}
 else{otherId=mine?l.callee_id:l.caller_id;const p=state.people.find(x=>x.id===otherId);name=p?.display_name||p?.username||"NTalk user";avatar=p?.avatar_url}
 const ok=l.status==="completed";
 let label,cls;
 if(mine){label=ok?"Outgoing":l.status==="declined"?"Declined":l.status==="busy"?"Busy":l.status==="failed"?"Failed":"No answer";cls=ok?"out":"bad"}
 else{label=ok?"Incoming":"Missed";cls=ok?"in":"missed"}
 const kind=l.call_type==="video"?"Video":"Voice";
 const dur=ok?` · ${fmtDur(l.duration_seconds)}`:"";
 const btn=l.is_group?"":`<div class="call-actions"><button onclick="startCall('${l.call_type}','${otherId}')" title="Call again">${ico(l.call_type==="video"?"video":"phone")}</button></div>`;
 return `<div class="chat-row call-row">${l.is_group?`<div class="avatar group">${ico("users")}</div>`:avatarBox(name,avatar)}<div class="chat-info"><b>${esc(name)}</b><span class="cl ${cls}">${mine?"↗":"↙"} ${label} · ${kind}${dur}</span><span>${esc(fmtCallTime(l.started_at))}</span></div>${btn}</div>`;
}
function callsView(){
 if(!state.callLogsLoading&&Date.now()-(state.callLogsAt||0)>15000){state.callLogsLoading=true;loadCallLogs()}
 const rows=(state.callLogs||[]).map(callRow).join("");
 return `<section class="full-page"><header><h2>Calls</h2><button class="round" onclick="openCallSearch()" title="New call">${ico("plus")}</button></header>${rows||`<div class="empty-small">No calls yet.<br>Tap + to call someone, or use the call buttons inside a chat.</div>`}</section>`;
}
function openCallSearch(){
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>New call</h3><input id="callQ" class="m-input" placeholder="Search name or username" oninput="callSearch(this.value)" autocomplete="off"><div id="callRes" class="pick-list"><div class="empty-small">Type at least 2 letters.</div></div><div class="modal-actions"><button class="m-ok" onclick="closeModal()">Close</button></div></div></div>`);
 document.getElementById("callQ")?.focus();
}
let callQTimer=null;
function callSearch(v){
 clearTimeout(callQTimer);
 const q=v.trim(),box=()=>document.getElementById("callRes");
 if(q.length<2){if(box())box().innerHTML=`<div class="empty-small">Type at least 2 letters.</div>`;return}
 callQTimer=setTimeout(async()=>{
  const {data,error}=await sb.rpc("search_profiles",{q});
  if(!box())return;
  if(error||!data||!data.length){box().innerHTML=`<div class="empty-small">No users found.</div>`;return}
  const list=data.map(normProfile);state.callCandidates=list;
  box().innerHTML=list.map(p=>`<div class="pick-row">${avatarBox(p.display_name,p.avatar_url,"sm")}<span class="grow">${esc(p.display_name)}<small class="muted"> @${esc(p.username)}</small></span><button class="call-mini" onclick="callFromSearch('voice','${p.id}')">${ico("phone")}</button><button class="call-mini" onclick="callFromSearch('video','${p.id}')">${ico("video")}</button></div>`).join("");
 },350);
}
function callFromSearch(type,id){const p=(state.callCandidates||[]).find(x=>x.id===id);closeModal();startCall(type,id,p?.display_name)}
function resizeImage(file,size=320){return new Promise((res,rej)=>{const img=new Image(),u=URL.createObjectURL(file);img.onload=()=>{const m=Math.min(img.width,img.height),cv=document.createElement("canvas");cv.width=cv.height=size;cv.getContext("2d").drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,size,size);URL.revokeObjectURL(u);cv.toBlob(b=>b?res(b):rej(new Error("Image error")),"image/jpeg",.85)};img.onerror=()=>rej(new Error("Cannot read this image"));img.src=u})}
async function changeAvatar(file){
 if(!file||!hasSupabase)return;
 if(!file.type.startsWith("image/"))return alert("Please choose an image.");
 try{
  const blob=await resizeImage(file);
  const path=`${uid()}/avatar-${Date.now()}.jpg`;
  const up=await sb.storage.from("ntalk-avatars").upload(path,blob,{contentType:"image/jpeg",upsert:false});
  if(up.error)return alert("Photo upload failed: "+up.error.message+"\nRun supabase_profile_avatars.sql in Supabase first.");
  const url=sb.storage.from("ntalk-avatars").getPublicUrl(path).data.publicUrl;
  const {error}=await sb.from("profiles").update({avatar_url:url}).eq("id",uid());
  if(error)return alert(error.message);
  state.user.avatar_url=url;saveUser();render();
 }catch(e){alert(e.message)}
}
function editProfile(){
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Edit profile</h3><p class="muted">Display name</p><input id="epName" class="m-input" maxlength="40" value="${esc(state.user?.name||"")}"><p class="muted">Username (letters, numbers, _ or .)</p><input id="epUser" class="m-input" maxlength="24" value="${esc((state.user?.username||"").replace(/^@/,""))}"><div class="modal-actions"><button class="m-cancel" onclick="closeModal()">Cancel</button><button class="m-ok" onclick="saveProfile()">Save</button></div></div></div>`);
}
async function saveProfile(){
 const name=document.getElementById("epName").value.trim();
 const username=document.getElementById("epUser").value.trim().replace(/^@/,"").toLowerCase();
 if(!name)return alert("Enter a display name.");
 if(!/^[a-z0-9_.]{3,24}$/.test(username))return alert("Username must be 3-24 characters: letters, numbers, _ or .");
 const {error}=await sb.from("profiles").update({full_name:name,username}).eq("id",uid());
 if(error)return alert(error.code==="23505"?"This username is already taken.":error.message);
 state.user.name=name;state.user.username="@"+username;saveUser();closeModal();render();
}

/* ---- ring tones (generated with WebAudio, no sound files needed) ---- */
let audioCtx=null, ringTimer=null;
function getAudio(){try{if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume();return audioCtx}catch{return null}}
function tone(freqs,dur,vol=.15){
 const a=getAudio();if(!a)return;
 const g=a.createGain();g.connect(a.destination);const t=a.currentTime;
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.03);
 g.gain.setValueAtTime(vol,t+Math.max(.04,dur-.06));g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 freqs.forEach(f=>{const o=a.createOscillator();o.type="sine";o.frequency.value=f;o.connect(g);o.start(t);o.stop(t+dur+.03)});
}
function stopRing(){clearInterval(ringTimer);ringTimer=null;try{navigator.vibrate&&navigator.vibrate(0)}catch{}}
function startRing(kind){
 stopRing();
 const play=kind==="in"
  ?()=>{tone([880],.18);setTimeout(()=>tone([1175],.18),230);setTimeout(()=>tone([880],.18),760);setTimeout(()=>tone([1175],.18),990);try{navigator.vibrate&&navigator.vibrate([350,150,350])}catch{}}
  :()=>tone([440,480],1.4,.12);
 play();ringTimer=setInterval(play,kind==="in"?2600:4000);
}
["pointerdown","keydown","touchstart"].forEach(ev=>document.addEventListener(ev,()=>{getAudio()},{once:true,passive:true}));

function rtcConfig(){
 const ice=[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}];
 if(cfg.TURN_URL){const urls=String(cfg.TURN_URL).split(",").map(x=>x.trim()).filter(Boolean);ice.push({urls,username:cfg.TURN_USERNAME,credential:cfg.TURN_CREDENTIAL})}
 return {iceServers:ice};
}
async function setupSignaling(){
 if(!hasSupabase||!state.user)return;
 if(state.signal)await sb.removeChannel(state.signal);
 state.signalReady=new Promise(res=>{
   state.signal=sb.channel("ntalk-call-signal",{config:{broadcast:{self:false}}});
   state.signal.on("broadcast",{event:"call"},async({payload})=>{if(payload.to===uid())await onSignal(payload)}).subscribe(st=>{if(st==="SUBSCRIBED")res(true)});
 });
}
async function signal(payload){if(state.signal)await state.signal.send({type:"broadcast",event:"call",payload:{...payload,from:uid(),fromName:meName()}})}
function callTarget(){return state.chats[state.activeChat]?.user_id}
async function startCall(type,userId,nameHint){
 if(state.call||state.gcall||state.ginvite)return;
 const to=userId||callTarget();if(!to)return alert("Open a chat first.");
 if(isBlockedUser(to))return alert("You can't call this user.");
 const person=state.people.find(p=>p.id===to);const otherName=nameHint||person?.display_name||(state.chats[state.activeChat]?.user_id===to?state.chats[state.activeChat].name:"")||"NTalk user";
 if(!navigator.mediaDevices?.getUserMedia)return alert("Microphone/camera access is unavailable. Use HTTPS.");
 getAudio();
 try{localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:type==="video"});}catch(e){return alert("Permission denied or device media is unavailable: "+e.message)}
 if(state.call){localStream.getTracks().forEach(t=>t.stop());localStream=null;return}
 state.call={role:"caller",type,to,otherName,status:"Calling…",answered:false,startedAt:Date.now(),answeredAt:null,cache:{offer:null,ice:[]}};
 showCallOverlay();startRing("out");
 const pc=new RTCPeerConnection(rtcConfig());peer=pc;
 localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));
 pc.onicecandidate=e=>{if(!e.candidate)return;const c=state.call;if(c&&peer===pc){c.cache.ice.push(e.candidate);signal({kind:"ice",to,candidate:e.candidate})}};
 pc.ontrack=e=>attachRemote(e.streams[0]);
 pc.onconnectionstatechange=()=>updateCallStatus(pc.connectionState);
 try{
  const offer=await pc.createOffer();await pc.setLocalDescription(offer);
  if(!state.call||peer!==pc)return;
  const msg={kind:"offer",to,type,offer:{type:offer.type,sdp:offer.sdp}};
  state.call.cache.offer=msg;
  await signal(msg);
  pushNotify({type:"call",to,call_type:type});
  const cc=state.call;
  if(cc)cc.timeout=setTimeout(()=>{if(state.call===cc&&!cc.answered){showToast("Call","No answer","");endCall(true)}},45000);
 }catch(e){console.warn("startCall",e);if(state.call){showToast("Call","Could not start the call","");endCall(false)}}
}
async function onSignal(p){
 if(typeof p.kind==="string"&&p.kind.indexOf("g_")===0)return onGroupSignal(p);
 if(p.kind==="offer"){
   if(isBlockedUser(p.from))return;
   if(state.call||state.gcall||state.ginvite){
     if(state.call&&state.call.role==="callee"&&state.call.to===p.from)signal({kind:"ringing",to:p.from});
     else signal({kind:"busy",to:p.from});
     return;
   }
   state.call={role:"callee",type:p.type,to:p.from,otherName:p.fromName||"NTalk user",status:"Incoming call",offer:p.offer,accepted:false};
   renderIncomingCall();signal({kind:"ringing",to:p.from});
 }
 else if(p.kind==="ringing"){
   const c=state.call;
   if(c&&c.role==="caller"&&c.to===p.from&&!c.answered&&c.status==="Calling…"){c.status="Ringing…";const e=document.getElementById("callStatus");if(e)e.textContent=c.status}
 }
 else if(p.kind==="ready"){
   const c=state.call;
   if(c&&c.role==="caller"&&c.to===p.from&&!c.answered&&c.cache&&c.cache.offer){
     await signal(c.cache.offer);
     for(const cand of c.cache.ice)await signal({kind:"ice",to:c.to,candidate:cand});
   }
 }
 else if(p.kind==="answer"){
   const c=state.call;
   if(!c||!peer||c.role!=="caller"||peer.signalingState!=="have-local-offer")return;
   c.answered=true;stopRing();clearTimeout(c.timeout);
   await peer.setRemoteDescription(p.answer);await flushIce();
 }
 else if(p.kind==="ice"){
   try{if(peer&&peer.remoteDescription)await peer.addIceCandidate(p.candidate);else pendingIce.push(p.candidate)}catch(e){console.warn("ice",e)}
 }
 else if(p.kind==="creact"){
   if(state.call&&state.call.to===p.from)floatEmoji(p.emoji);
 }
 else if(p.kind==="busy"){
   const c=state.call;if(c&&c.role==="caller"&&c.to===p.from){showToast("Call","User is busy on another call","");endCall(false,"busy")}
 }
 else if(p.kind==="reject"){
   const c=state.call;if(c&&c.to===p.from){showToast("Call","Call declined","");endCall(false,"declined")}
 }
 else if(p.kind==="hangup"){
   const c=state.call;
   if(c&&c.to===p.from){if(c.role==="callee"&&!c.accepted)showMissedCall(c);endCall(false)}
 }
}
async function acceptCall(){
 const c=state.call;if(!c||c.role!=="callee"||c.accepted)return;
 stopRing();c.accepted=true;
 try{localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:c.type==="video"});}
 catch(e){c.accepted=false;startRing("in");return alert(e.message)}
 if(state.call!==c){localStream.getTracks().forEach(t=>t.stop());localStream=null;return}
 const pc=new RTCPeerConnection(rtcConfig());peer=pc;
 localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));
 pc.onicecandidate=e=>e.candidate&&signal({kind:"ice",to:c.to,candidate:e.candidate});
 pc.ontrack=e=>attachRemote(e.streams[0]);
 pc.onconnectionstatechange=()=>updateCallStatus(pc.connectionState);
 c.status="Connecting…";showCallOverlay();
 try{
  await pc.setRemoteDescription(c.offer);await flushIce();
  const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
  if(state.call!==c)return;
  await signal({kind:"answer",to:c.to,answer:{type:answer.type,sdp:answer.sdp}});
 }catch(e){console.warn("acceptCall",e);if(state.call===c){showToast("Call","Could not connect the call","");endCall(true)}}
}
async function flushIce(){while(pendingIce.length)await peer.addIceCandidate(pendingIce.shift())}
function attachRemote(stream){if(stream)remoteStream=stream;const v=document.getElementById("remoteVideo");if(v&&remoteStream){v.srcObject=remoteStream;v.play?.().catch(()=>{});if(remoteStream.getVideoTracks().length)document.getElementById("remoteAvatar")?.classList.add("hidden")}}
function updateCallStatus(s){
 const c=state.call;if(!c)return;
 if(s==="connected"){c.status="Connected";c.answered=true;c.answeredAt=c.answeredAt||Date.now();stopRing();clearTimeout(c.timeout)}
 else if(s==="failed"){c.status="Connection failed";stopRing()}
 const e=document.getElementById("callStatus");if(e)e.textContent=c.status;
}
function showCallOverlay(){
 pauseShorts();
 document.querySelector(".call-overlay")?.remove();const c=state.call,video=c.type==="video";
 document.body.insertAdjacentHTML("beforeend",`<div class="call-overlay ${video?"video":""}"><button class="close-call" onclick="endCall(true)">${ico("x")}</button><div class="call-main">${video?`<video id="remoteVideo" class="remote-video" autoplay playsinline></video><div id="remoteAvatar" class="video-avatar">${esc(avatarName(c.otherName))}</div><video id="localVideo" class="local-video" autoplay muted playsinline></video>`:`<audio id="remoteVideo" autoplay playsinline></audio><div id="remoteAvatar" class="call-avatar">${esc(avatarName(c.otherName))}</div>`}<div class="call-title"><h1>${video?"Video Call":"Voice Call"}</h1><h2>${esc(c.otherName)}</h2><p id="callStatus">${esc(c.status)}</p></div><div class="call-controls"><button onclick="toggleMute(this)">${ico("mic")}</button>${video?`<button onclick="toggleCamera(this)">${ico("camera")}</button>`:""}<button onclick="toggleSpeaker(this)" title="Speaker">${ico("speaker")}</button><button onclick="callReactMenu()" title="React">😊</button><button onclick="minimizeCall()" title="Minimize">${ico("minimize")}</button><button class="end" onclick="endCall(true)">${ico("phone")}</button></div></div></div>`);
 if(video&&localStream){const v=document.getElementById("localVideo");v.srcObject=localStream;v.play?.().catch(()=>{})}
 attachRemote();
}
function renderIncomingCall(){
 pauseShorts();
 document.querySelector(".call-overlay")?.remove();const c=state.call;
 document.body.insertAdjacentHTML("beforeend",`<div class="call-overlay incoming"><div class="incoming-card"><div class="call-avatar">${esc(avatarName(c.otherName))}</div><h2>${esc(c.otherName)}</h2><p>Incoming ${c.type==="video"?"video":"voice"} call</p><div class="incoming-actions"><button class="reject" onclick="rejectCall()">${ico("x")}</button><button class="accept" onclick="acceptCall()">${ico("check")}</button></div></div></div>`);
 startRing("in");
}
async function rejectCall(){const c=state.call;stopRing();if(c)await signal({kind:"reject",to:c.to});endCall(false)}
async function endCall(send=true,outcome){
 const c=state.call;
 stopRing();if(c?.timeout)clearTimeout(c.timeout);
 if(send&&c?.to){
   try{await signal({kind:"hangup",to:c.to})}catch{}
   if(c.role==="caller"&&!c.answered)pushNotify({type:"missed_call",to:c.to});
 }
 if(c&&c.role==="caller")logCall(c,outcome);
 try{peer?.close()}catch{}
 peer=null;localStream?.getTracks().forEach(t=>t.stop());localStream=null;remoteStream=null;pendingIce=[];state.call=null;
 document.querySelector(".call-overlay")?.remove();
 syncCallMini();
}
function logCall(c,outcome){
 if(!hasSupabase||!uid())return;
 const ok=!!c.answeredAt;
 const status=outcome||(ok?"completed":(c.status==="Connection failed"?"failed":"missed"));
 const dur=ok?Math.max(0,Math.round((Date.now()-c.answeredAt)/1000)):0;
 sb.from("call_logs").insert({caller_id:uid(),callee_id:c.to,is_group:false,call_type:c.type,status,started_at:new Date(c.startedAt||Date.now()).toISOString(),answered_at:ok?new Date(c.answeredAt).toISOString():null,duration_seconds:dur})
  .then(r=>{if(r.error)console.warn("call log",r.error);else{state.callLogsAt=0;if(state.page==="calls")loadCallLogs()}},()=>{});
}
function toggleMute(btn){const t=localStream?.getAudioTracks()[0];if(t){t.enabled=!t.enabled;btn.classList.toggle("muted",!t.enabled)}}
function toggleCamera(btn){const t=localStream?.getVideoTracks()[0];if(t){t.enabled=!t.enabled;btn.classList.toggle("muted",!t.enabled)}}

/* =====================  MINIMIZE CALL  ===================== */
// The call screen is only restyled, never removed, so audio/video keep running.
function callScreen(){return document.getElementById("gcallView")||document.querySelector(".call-overlay:not(.incoming)")}
function isCallMini(){return !!callScreen()?.classList.contains("mini")}
function callBlocksBack(){return !isCallMini()&&!!(state.call||state.gcall||state.ginvite||document.getElementById("gcallView"))}
function minimizeCall(){
 const el=callScreen(),c=state.gcall||state.call;if(!el||!c||el.classList.contains("mini"))return;
 el.classList.add("mini",c.type==="video"?"mini-video":"mini-bar");
 el.insertAdjacentHTML("beforeend",`<div class="mini-ui" title="Return to call"><div class="mini-info"><b class="mini-name">${esc(state.gcall?c.name:c.otherName)}</b><small class="mini-status"></small></div><button class="mini-end" title="End call">${ico("phone")}</button></div>`);
 bindMiniCall(el);
 if(state.page==="shorts"){state.shortsMuted=true;state.shortsBlocked=false;document.querySelectorAll(".short-video").forEach(v=>{v.muted=true});paintShortSound()}
 clearInterval(state.miniTimer);state.miniTimer=setInterval(syncCallMini,500);
 syncCallMini();syncNav();
}
function expandCall(){
 const el=callScreen();if(!el||!el.classList.contains("mini"))return;
 document.activeElement?.blur?.();
 el.classList.remove("mini","mini-video","mini-bar");el.removeAttribute("style");el.querySelector(".mini-ui")?.remove();
 pauseShorts();
 syncCallMini();syncNav();
}
function syncCallMini(){
 const el=callScreen(),mini=!!el&&el.classList.contains("mini");
 document.body.classList.toggle("call-bar",mini&&el.classList.contains("mini-bar"));
 if(!mini){clearInterval(state.miniTimer);state.miniTimer=null;return}
 const g=state.gcall,c=g||state.call,out=el.querySelector(".mini-status");if(!c||!out)return;
 const live=g?[...g.peers.values()].some(e=>e.state==="connected"):c.status==="Connected";
 let text=g?(document.getElementById("gcStatus")?.textContent||""):c.status;
 if(live&&c.answeredAt){const t=Math.max(0,Math.floor((Date.now()-c.answeredAt)/1000));text=String(Math.floor(t/60)).padStart(2,"0")+":"+String(t%60).padStart(2,"0")}
 if(out.textContent!==text)out.textContent=text;
}
function placeMiniCall(el,left,top){
 el.style.left=Math.max(4,Math.min(window.innerWidth-el.offsetWidth-4,left))+"px";
 el.style.top=Math.max(4,Math.min(window.innerHeight-el.offsetHeight-4,top))+"px";
 el.style.right="auto";
}
function bindMiniCall(el){
 const ui=el.querySelector(".mini-ui"),end=ui.querySelector(".mini-end");
 let drag=null,moved=false;
 end.addEventListener("pointerdown",e=>e.stopPropagation());
 end.addEventListener("click",e=>{e.stopPropagation();if(state.gcall)leaveGroupCall(true);else endCall(true)});
 ui.addEventListener("pointerdown",e=>{
  moved=false;if(!el.classList.contains("mini-video"))return;
  const r=el.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,l:r.left,t:r.top};ui.setPointerCapture?.(e.pointerId);
 });
 ui.addEventListener("pointermove",e=>{
  if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!moved&&Math.hypot(dx,dy)<8)return;
  moved=true;placeMiniCall(el,drag.l+dx,drag.t+dy);
 });
 ui.addEventListener("pointerup",()=>{drag=null});
 ui.addEventListener("pointercancel",()=>{drag=null});
 ui.addEventListener("click",()=>{if(!moved)expandCall();moved=false});
}
window.addEventListener("resize",()=>{const el=callScreen();if(el&&el.classList.contains("mini-video")&&el.style.left)placeMiniCall(el,parseFloat(el.style.left),parseFloat(el.style.top))});

/* =====================  BATCH 1: reactions, star, forward, search, archive, wallpaper, mention  ===================== */
const SQL_HINT="\nRun supabase_new_features.sql in Supabase SQL Editor once.";
const reactsOf=id=>(state.reacts&&state.reacts.get(id))||[];
async function loadExtras(){
 if(!hasSupabase||!uid())return;
 const cid=state.chats[state.activeChat]?.id,ids=(state.messages||[]).map(m=>m.id);
 if(!ids.length)return;
 const reacts=new Map(),starred=new Set();let ok=true;
 for(let i=0;i<ids.length&&ok;i+=150){
  const part=ids.slice(i,i+150);
  const r=await sb.from("message_reactions").select("message_id,user_id,emoji").in("message_id",part);
  if(r.error){ok=false;break}
  (r.data||[]).forEach(x=>{if(!reacts.has(x.message_id))reacts.set(x.message_id,[]);reacts.get(x.message_id).push({user_id:x.user_id,emoji:x.emoji})});
  const q=await sb.from("starred_messages").select("message_id").eq("user_id",uid()).in("message_id",part);
  if(!q.error)(q.data||[]).forEach(x=>starred.add(x.message_id));
 }
 state.reactOK=ok;if(!ok)return;
 if(state.chats[state.activeChat]?.id!==cid)return;
 state.reacts=reacts;state.starred=starred;
 ensureReactChannel();
 if(reacts.size||starred.size)render();
}
function ensureReactChannel(){
 // separate channel: if the table is missing it can never break the message channel
 if(state.reactCh&&state.reactChUser===uid())return;
 try{if(state.reactCh)sb.removeChannel(state.reactCh)}catch{}
 state.reactChUser=uid();
 state.reactCh=sb.channel("ntalk-reacts-"+uid()).on("postgres_changes",{event:"*",schema:"public",table:"message_reactions"},onReactChange).subscribe();
}
function onReactChange(p){
 const row=(p.new&&p.new.message_id)?p.new:p.old;if(!row||!row.message_id||!row.user_id)return;
 if(!(state.messages||[]).some(m=>m.id===row.message_id))return;
 if(!state.reacts)state.reacts=new Map();
 const arr=reactsOf(row.message_id).filter(r=>r.user_id!==row.user_id);
 if(p.eventType!=="DELETE"&&p.new&&p.new.emoji)arr.push({user_id:row.user_id,emoji:p.new.emoji});
 state.reacts.set(row.message_id,arr);render();
}
function reactChips(m){
 const arr=reactsOf(m.id);if(!arr.length)return"";
 const g=new Map();arr.forEach(r=>{const o=g.get(r.emoji)||{n:0,me:false};o.n++;if(r.user_id===uid())o.me=true;g.set(r.emoji,o)});
 return `<div class="react-row">${[...g].map(([e,o])=>`<button class="rc${o.me?" mine":""}" onclick="toggleReact('${m.id}','${e}')">${e}${o.n>1?`<i>${o.n}</i>`:""}</button>`).join("")}</div>`;
}
async function toggleReact(id,emoji){
 closeModal();
 if(!state.reacts)state.reacts=new Map();
 const mine=reactsOf(id).find(r=>r.user_id===uid()),same=!!mine&&mine.emoji===emoji;
 const arr=reactsOf(id).filter(r=>r.user_id!==uid());if(!same)arr.push({user_id:uid(),emoji});
 state.reacts.set(id,arr);render();
 const q=same?sb.from("message_reactions").delete().eq("message_id",id).eq("user_id",uid()):sb.from("message_reactions").upsert({message_id:id,user_id:uid(),emoji},{onConflict:"message_id,user_id"});
 const {error}=await q;
 if(error){alert(error.message+SQL_HINT);loadExtras()}
}
async function toggleStar(id){
 closeModal();
 if(!state.starred)state.starred=new Set();
 const was=state.starred.has(id);
 if(was)state.starred.delete(id);else state.starred.add(id);
 render();
 const {error}=await(was?sb.from("starred_messages").delete().eq("message_id",id).eq("user_id",uid()):sb.from("starred_messages").upsert({message_id:id,user_id:uid()},{onConflict:"user_id,message_id"}));
 if(error){if(was)state.starred.add(id);else state.starred.delete(id);render();alert(error.message+SQL_HINT)}
}
async function openStarred(cid){
 closeModal();
 const {data,error}=await sb.from("starred_messages").select("message_id,created_at,messages!inner(id,chat_id,sender_id,content,file_name,mime_type,created_at,deleted_at)").eq("user_id",uid()).eq("messages.chat_id",cid).order("created_at",{ascending:false});
 if(error)return alert(error.message+SQL_HINT);
 const rows=(data||[]).filter(r=>r.messages&&!r.messages.deleted_at).map(r=>{const m=r.messages;
  return `<button class="menu-btn star-item" onclick="gotoStar('${cid}','${m.id}')"><b>${m.sender_id===uid()?"You":esc(senderName(m.sender_id))}</b> <small>${esc(new Date(m.created_at).toLocaleDateString())}</small><span>${esc(msgSnippet(m))}</span></button>`}).join("");
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>★ Starred messages</h3><div class="pick-list">${rows||`<div class="empty-small">No starred messages in this chat.<br>Long-press a message and tap Star.</div>`}</div><button class="menu-btn" onclick="closeModal()">Close</button></div></div>`);
}
async function gotoStar(cid,mid){
 closeModal();
 const k=state.chats.findIndex(c=>c.id===cid);if(k<0)return;
 if(state.chats[state.activeChat]?.id!==cid)await openChat(k);
 setTimeout(()=>jumpToMsg(mid),200);
}
/* forward */
function openForward(id){
 closeModal();
 const list=state.chats.filter(c=>!isSecret(c.id)&&!msgLocked(c));
 const rows=list.map(c=>`<button class="pick-row fw-row" onclick="sendForward('${id}','${c.id}')">${c.is_group?`<div class="avatar sm group">${ico("users")}</div>`:avatarBox(c.name,c.avatar_url,"sm")}<span class="grow">${esc(c.name)}</span></button>`).join("");
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Forward to…</h3><div class="pick-list">${rows||`<div class="empty-small">No chats to forward to.</div>`}</div><button class="menu-btn" onclick="closeModal()">Cancel</button></div></div>`);
}
async function sendForward(mid,cid){
 closeModal();
 const m=state.messages.find(x=>x.id===mid),c=state.chats.find(x=>x.id===cid);
 if(!m||!c||m.deleted_at)return;
 const row={chat_id:c.id,sender_id:uid(),receiver_id:c.is_group?null:c.user_id,content:m.content||"",message_type:m.message_type||"text"};
 if(m.file_path){
  const path=`${uid()}/${crypto.randomUUID()}-${String(m.file_name||"file").replace(/[^a-zA-Z0-9._-]/g,"_")}`;
  const cp=await sb.storage.from("ntalk-media").copy(m.file_path,path);
  if(cp.error)return alert("Could not forward this file: "+cp.error.message);
  Object.assign(row,{file_path:path,file_name:m.file_name,file_size:m.file_size,mime_type:m.mime_type});
 }
 const {data,error}=await sb.from("messages").insert(row).select().single();
 if(error)return alert(error.message);
 c.msg=m.content||msgSnippet(m);c.time=data.created_at;c.hasMsg=true;
 if(state.chats[state.activeChat]?.id===c.id){if(data.file_path)data._url=await signedUrl(data.file_path);state.messages.push(data);state.forceScroll=true}
 resortChats();render();
 pushNotify({type:"message",message_id:data.id});
 showToast("Forwarded","Sent to "+c.name,c.id);
}
/* search in chat */
async function openChatSearch(id){
 closeModal();
 const k=state.chats.findIndex(c=>c.id===id);if(k<0)return;
 if(state.chats[state.activeChat]?.id!==id)await openChat(k);
 state.csOpen=true;state.csQ="";state.csI=0;drawChatSearch(true);
}
function csHits(){const q=String(state.csQ||"").trim().toLowerCase();if(!q)return[];return(state.messages||[]).filter(m=>!m.deleted_at&&String(m.content||m.file_name||"").toLowerCase().includes(q)).map(m=>m.id)}
function drawChatSearch(focus){
 if(!state.csOpen)return;
 const conv=document.querySelector(".conversation");if(!conv){state.csOpen=false;return}
 const old=document.getElementById("csIn"),had=focus||(old&&document.activeElement===old),pos=old?old.selectionStart:0;
 document.getElementById("chatSearch")?.remove();
 conv.querySelector(".chat-head")?.insertAdjacentHTML("afterend",`<div id="chatSearch" class="cs-bar"><input id="csIn" autocomplete="off" placeholder="Search in this chat…" value="${esc(state.csQ||"")}" oninput="csRun(this.value)"><small id="csCount"></small><button type="button" onclick="csStep(-1)">▲</button><button type="button" onclick="csStep(1)">▼</button><button type="button" onclick="closeChatSearch()">✕</button></div>`);
 const inp=document.getElementById("csIn");if(inp&&had){inp.focus();try{inp.setSelectionRange(pos,pos)}catch{}}
 csPaint();
}
function csPaint(){
 document.querySelectorAll(".bubble.cs-hit,.bubble.cs-cur").forEach(b=>b.classList.remove("cs-hit","cs-cur"));
 const cnt=document.getElementById("csCount");
 if(!state.csOpen){if(cnt)cnt.textContent="";return}
 const hits=csHits();if(state.csI>=hits.length||state.csI<0)state.csI=Math.max(0,hits.length-1);
 hits.forEach((id,i)=>document.querySelector(`.bubble[data-mid="${id}"]`)?.classList.add(i===state.csI?"cs-cur":"cs-hit"));
 if(cnt)cnt.textContent=String(state.csQ||"").trim()?(hits.length?`${state.csI+1}/${hits.length}`:"0"):"";
}
function csRun(v){state.csQ=v;state.csI=1e9;csPaint();const h=csHits();if(h.length)jumpToMsg(h[state.csI])}
function csStep(d){const h=csHits();if(!h.length)return;state.csI=(state.csI+d+h.length)%h.length;csPaint();jumpToMsg(h[state.csI])}
function closeChatSearch(){state.csOpen=false;state.csQ="";document.getElementById("chatSearch")?.remove();csPaint()}
/* archive */
function archLayer(){return (state.archOpen==="chat"&&state.page==="chats")||(state.archOpen==="group"&&state.page==="groups")}
function archivedList(kind){return state.chats.filter(c=>!!prefOf(c.id).archived&&!isSecret(c.id)&&(kind==="group"?c.is_group:!c.is_group))}
function archivedRow(kind){
 const l=archivedList(kind);if(!l.length)return"";
 const u=l.reduce((t,c)=>t+(c.unread||0),0);
 return `<button class="chat-row arch-row" onclick="openArchived('${kind}')"><div class="avatar sm">🗄</div><div class="chat-info"><b>Archived</b><span>${l.length} ${kind==="group"?"group":"chat"}${l.length>1?"s":""}${u?` · ${u} unread`:""}</span></div></button>`;
}
function archivedHtml(kind){
 const l=archivedList(kind);
 return `<button class="chat-row arch-row" onclick="closeArchived()"><div class="avatar sm">‹</div><div class="chat-info"><b>Archived</b><span>Tap to go back</span></div></button>`+
  (l.map(c=>kind==="group"?groupRow(c,state.chats.indexOf(c)):chatRow(c,state.chats.indexOf(c))).join("")||`<div class="empty-small">Nothing archived.</div>`);
}
function openArchived(kind){state.archOpen=kind;render()}
function closeArchived(){state.archOpen=null;render()}
async function toggleArchive(id){
 closeModal();
 const want=!prefOf(id).archived;
 if(!(await setPref(id,{archived:want})))return;
 if(want&&state.chats[state.activeChat]?.id===id){state.activeChat=null;state.messages=[]}
 render();
 showToast(want?"Archived":"Unarchived",want?"Find it under Archived at the top of the list":"Chat is back in the list","");
}
/* wallpaper */
const WALLS={none:["Default",""],rose:["Rose","linear-gradient(160deg,#3a0f2c,#7a1f55)"],night:["Night","linear-gradient(160deg,#0b1026,#1b2a5c)"],forest:["Forest","linear-gradient(160deg,#07241a,#14573a)"],sunset:["Sunset","linear-gradient(160deg,#3b1244,#c2410c)"],ocean:["Ocean","linear-gradient(160deg,#062a3b,#0e7490)"],black:["Black","#000"]};
function wallStyle(id){const w=WALLS[prefOf(id).wallpaper];return w&&w[1]?`background:${w[1]}`:""}
function openWallpaper(id){
 closeModal();
 const cur=prefOf(id).wallpaper||"none";
 const sw=Object.entries(WALLS).map(([k,[n,g]])=>`<button class="wp-sw${k===cur?" on":""}" style="${g?`background:${g}`:""}" onclick="setWallpaper('${id}','${k}')"><span>${n}</span></button>`).join("");
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Chat wallpaper</h3><p class="muted">Only you see this wallpaper.</p><div class="wp-grid">${sw}</div><button class="menu-btn" onclick="closeModal()">Cancel</button></div></div>`);
}
async function setWallpaper(id,key){
 closeModal();
 if(!(await setPref(id,{wallpaper:key==="none"?null:key})))return;
 render();
}
/* @mention (groups) */
function mentionHtml(h){
 const c=state.chats[state.activeChat];if(!c||!c.is_group||h.indexOf("@")<0)return h;
 const me=String(state.user?.username||"").toLowerCase();
 return h.replace(/(^|\s)@([A-Za-z0-9_.]+)/g,(all,sp,u)=>{
  const l=u.toLowerCase();
  if(l===me)return `${sp}<span class="mention me">@${u}</span>`;
  return state.people.some(p=>String(p.username||"").toLowerCase()===l)?`${sp}<span class="mention">@${u}</span>`:all;
 });
}
function closeMentionBox(){document.getElementById("mentionBox")?.remove()}
function mentionCheck(inp){
 const c=state.chats[state.activeChat];
 const m=c&&c.is_group?/(^|\s)@([\w.]*)$/.exec(inp.value.slice(0,inp.selectionStart||0)):null;
 if(!m){closeMentionBox();return}
 if(!c._mem){c._mem=[];sb.rpc("group_members",{cid:c.id}).then(r=>{c._mem=(r.data||[]).filter(x=>x.user_id!==uid());mentionCheck(inp)});return}
 const q=m[2].toLowerCase();
 const list=c._mem.filter(x=>String(x.username||"").toLowerCase().startsWith(q)||String(x.full_name||"").toLowerCase().startsWith(q)).slice(0,5);
 closeMentionBox();if(!list.length)return;
 document.querySelector(".conversation")?.insertAdjacentHTML("beforeend",`<div id="mentionBox" class="mention-box">${list.map(x=>`<button type="button" onpointerdown="event.preventDefault();pickMention('${esc(x.username)}')"><b>${esc(x.full_name||x.username)}</b><small>@${esc(x.username)}</small></button>`).join("")}</div>`);
}
function pickMention(u){
 const inp=document.getElementById("msg");if(!inp)return;
 const pos=inp.selectionStart||inp.value.length,before=inp.value.slice(0,pos).replace(/@[\w.]*$/,"@"+u+" ");
 inp.value=before+inp.value.slice(pos);inp.focus();inp.setSelectionRange(before.length,before.length);
 closeMentionBox();typingChanged(inp.value);
}
document.addEventListener("input",e=>{if(e.target&&e.target.id==="msg")mentionCheck(e.target)});

/* =====================  BATCH 2-4: voice, polls, block/report, privacy, backup, shorts extras, calls, app lock  ===================== */
/* ---- voice messages ---- */
async function toggleRecord(){
 if(state.rec){stopRecord(true);return}
 const c=state.chats[state.activeChat];if(!c)return;
 if(state.call||state.gcall)return alert("Finish the call first.");
 if(isBlockedChat(c)||msgLocked(c))return;
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||typeof MediaRecorder==="undefined")return alert("Voice recording is not supported on this device.");
 let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){return alert("Microphone permission denied: "+e.message)}
 const mime=["audio/webm;codecs=opus","audio/webm","audio/mp4","audio/ogg"].find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t))||"";
 let mr;try{mr=new MediaRecorder(stream,mime?{mimeType:mime}:undefined)}catch(e){stream.getTracks().forEach(t=>t.stop());return alert("Could not start recording: "+e.message)}
 const r={mr,stream,chunks:[],chatId:c.id,t0:Date.now(),mime:mr.mimeType||mime||"audio/webm"};
 mr.ondataavailable=e=>{if(e.data&&e.data.size)r.chunks.push(e.data)};
 state.rec=r;mr.start(250);
 r.timer=setInterval(()=>{const t=Math.floor((Date.now()-r.t0)/1000),el=document.getElementById("recTime");if(el)el.textContent=Math.floor(t/60)+":"+String(t%60).padStart(2,"0");if(t>=300)stopRecord(true)},250);
 drawRecBar();
}
function drawRecBar(){
 const r=state.rec;if(!r)return;
 const conv=document.querySelector(".conversation");
 if(!conv||state.chats[state.activeChat]?.id!==r.chatId){stopRecord(false);return}
 if(document.getElementById("recBar"))return;
 conv.classList.add("is-rec");
 conv.insertAdjacentHTML("beforeend",`<div id="recBar" class="rec-bar"><span class="rec-dot"></span><b id="recTime">0:00</b><span class="grow muted">Recording…</span><button type="button" onclick="stopRecord(false)" title="Discard">🗑</button><button type="button" class="send" onclick="stopRecord(true)" title="Send">${ico("send")}</button></div>`);
}
function stopRecord(send){
 const r=state.rec;if(!r)return;
 state.rec=null;clearInterval(r.timer);
 document.getElementById("recBar")?.remove();document.querySelector(".conversation")?.classList.remove("is-rec");
 r.mr.onstop=async()=>{
  r.stream.getTracks().forEach(t=>t.stop());
  if(!send)return;
  if(Date.now()-r.t0<800){showToast("Voice message","Hold on a little longer","");return}
  if(state.chats[state.activeChat]?.id!==r.chatId){showToast("Voice message","Chat changed, not sent","");return}
  const base=String(r.mime||"audio/webm").split(";")[0],ext=base.includes("mp4")?"m4a":base.includes("ogg")?"ogg":"webm";
  await uploadMedia(new File([new Blob(r.chunks,{type:base})],`voice-${Date.now()}.${ext}`,{type:base}));
 };
 try{r.mr.stop()}catch{r.stream.getTracks().forEach(t=>t.stop())}
}
/* realtime channels are opened only after we know the tables exist (so a missing table can never affect chat) */
async function probeChannels(){
 if(!hasSupabase||!uid()||state.probed===uid())return;
 state.probed=uid();
 const a=await sb.from("message_reactions").select("message_id").limit(1);if(!a.error)ensureReactChannel();
 const b=await sb.from("poll_votes").select("message_id").limit(1);if(!b.error)ensurePollChannel();
}
/* ---- polls ---- */
const POLL_TAG="[[ntalk-poll]]";
const isPoll=t=>typeof t==="string"&&t.startsWith(POLL_TAG);
function pollOf(m){try{const p=JSON.parse(String(m.content).slice(POLL_TAG.length));return p&&p.q&&Array.isArray(p.o)?p:null}catch{return null}}
const votesOf=id=>(state.votes&&state.votes.get(id))||[];
function pollHtml(m){
 const p=pollOf(m);if(!p)return esc(m.content);
 const v=votesOf(m.id),total=v.length,mine=v.find(x=>x.user_id===uid());
 return `<div class="poll"><b class="poll-q">📊 ${esc(p.q)}</b>${p.o.map((o,i)=>{const n=v.filter(x=>x.opt===i).length,pct=total?Math.round(n*100/total):0;return `<button type="button" class="poll-opt${mine&&mine.opt===i?" on":""}" onclick="votePoll('${m.id}',${i})"><i style="width:${pct}%"></i><span>${esc(o)}</span><em>${n}</em></button>`}).join("")}<small>${total} vote${total===1?"":"s"}</small></div>`;
}
async function loadVotes(){
 if(!hasSupabase||!uid())return;
 const cid=state.chats[state.activeChat]?.id,ids=(state.messages||[]).filter(m=>isPoll(m.content)).map(m=>m.id);
 if(!ids.length)return;
 const {data,error}=await sb.from("poll_votes").select("message_id,user_id,option_idx").in("message_id",ids);
 if(error)return;
 if(state.chats[state.activeChat]?.id!==cid)return;
 const map=new Map();(data||[]).forEach(r=>{if(!map.has(r.message_id))map.set(r.message_id,[]);map.get(r.message_id).push({user_id:r.user_id,opt:r.option_idx})});
 state.votes=map;ensurePollChannel();render();
}
function ensurePollChannel(){
 if(state.pollCh&&state.pollChUser===uid())return;
 try{if(state.pollCh)sb.removeChannel(state.pollCh)}catch{}
 state.pollChUser=uid();
 state.pollCh=sb.channel("ntalk-polls-"+uid()).on("postgres_changes",{event:"*",schema:"public",table:"poll_votes"},p=>{
  const row=(p.new&&p.new.message_id)?p.new:p.old;if(!row||!row.message_id||!row.user_id)return;
  if(!(state.messages||[]).some(m=>m.id===row.message_id))return;
  if(!state.votes)state.votes=new Map();
  const arr=votesOf(row.message_id).filter(x=>x.user_id!==row.user_id);
  if(p.eventType!=="DELETE"&&p.new&&p.new.option_idx!=null)arr.push({user_id:row.user_id,opt:p.new.option_idx});
  state.votes.set(row.message_id,arr);render();
 }).subscribe();
}
async function votePoll(mid,i){
 if(!state.votes)state.votes=new Map();
 const mine=votesOf(mid).find(x=>x.user_id===uid()),same=!!mine&&mine.opt===i;
 const arr=votesOf(mid).filter(x=>x.user_id!==uid());if(!same)arr.push({user_id:uid(),opt:i});
 state.votes.set(mid,arr);render();
 const {error}=await(same?sb.from("poll_votes").delete().eq("message_id",mid).eq("user_id",uid()):sb.from("poll_votes").upsert({message_id:mid,user_id:uid(),option_idx:i},{onConflict:"message_id,user_id"}));
 if(error){alert(error.message+SQL_HINT);loadVotes()}
}
function openPollCreate(cid){
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>📊 Create poll</h3><input id="pollQ" class="m-input" maxlength="120" placeholder="Ask a question" autocomplete="off"><div id="pollOpts"><input class="m-input poll-in" maxlength="60" placeholder="Option 1" autocomplete="off"><input class="m-input poll-in" maxlength="60" placeholder="Option 2" autocomplete="off"></div><button class="menu-btn" type="button" onclick="addPollOpt()">+ Add option</button><div class="modal-actions"><button class="menu-btn" onclick="closeModal()">Cancel</button><button class="menu-btn" onclick="sendPoll('${cid}')">Send poll</button></div></div></div>`);
}
function addPollOpt(){const box=document.getElementById("pollOpts");if(!box||box.children.length>=6)return;box.insertAdjacentHTML("beforeend",`<input class="m-input poll-in" maxlength="60" placeholder="Option ${box.children.length+1}" autocomplete="off">`)}
async function sendPoll(cid){
 const q=(document.getElementById("pollQ")?.value||"").trim();
 const o=[...new Set([...document.querySelectorAll(".poll-in")].map(i=>i.value.trim()).filter(Boolean))];
 if(!q)return alert("Write a question.");
 if(o.length<2)return alert("Add at least 2 different options.");
 const c=state.chats.find(x=>x.id===cid);if(!c)return;
 if(msgLocked(c)){alert("Follow "+c.name+" to send messages");return}
 if(isBlockedChat(c)){alert("Messaging is not available with this user.");return}
 closeModal();
 const {data,error}=await sb.from("messages").insert({chat_id:c.id,sender_id:uid(),receiver_id:c.is_group?null:c.user_id,content:POLL_TAG+JSON.stringify({q,o}),message_type:"text"}).select().single();
 if(error)return alert(error.message);
 c.msg="📊 Poll: "+q;c.time=data.created_at;c.hasMsg=true;
 if(state.chats[state.activeChat]?.id===c.id){state.messages.push(data);state.forceScroll=true}
 resortChats();render();pushNotify({type:"message",message_id:data.id});
}
/* ---- block / report ---- */
const isBlockedUser=id=>!!id&&((state.blocked&&state.blocked.has(id))||(state.blockedBy&&state.blockedBy.has(id)));
const isBlockedChat=c=>!!c&&!c.is_group&&isBlockedUser(c.user_id);
function blockGate(c){
 if(state.blocked&&state.blocked.has(c.user_id))return `<div class="follow-gate"><span>You blocked <b>${esc(c.name)}</b></span><button class="ig-btn" onclick="toggleBlock('${c.user_id}')">Unblock</button></div>`;
 return `<div class="follow-gate"><span>Messaging is not available</span></div>`;
}
async function loadBlocks(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("blocks").select("blocker_id,blocked_id");
 if(error)return;
 const a=new Set((data||[]).filter(r=>r.blocker_id===uid()).map(r=>r.blocked_id)),b=new Set((data||[]).filter(r=>r.blocked_id===uid()).map(r=>r.blocker_id));
 const changed=String([...a])!==String([...(state.blocked||[])])||String([...b])!==String([...(state.blockedBy||[])]);
 state.blocked=a;state.blockedBy=b;
 if(changed&&state.activeChat!==null)render();
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&state.user)loadBlocks()});
async function toggleBlock(id){
 closeModal();
 if(!state.blocked)state.blocked=new Set();
 const was=state.blocked.has(id),name=state.people.find(p=>p.id===id)?.display_name||"this user";
 if(!was&&!confirm("Block "+name+"? They won't be able to message or call you, and you won't be able to message or call them."))return;
 if(was)state.blocked.delete(id);else state.blocked.add(id);
 render();
 const {error}=await(was?sb.from("blocks").delete().eq("blocker_id",uid()).eq("blocked_id",id):sb.from("blocks").upsert({blocker_id:uid(),blocked_id:id},{onConflict:"blocker_id,blocked_id"}));
 if(error){if(was)state.blocked.add(id);else state.blocked.delete(id);render();alert(error.message+SQL_HINT)}
}
function openBlockedList(){
 closeModal();
 const rows=[...(state.blocked||[])].map(id=>{const p=state.people.find(x=>x.id===id);return `<div class="pick-row">${avatarBox(p?.display_name||"User",p?.avatar_url,"sm")}<span class="grow">${esc(p?.display_name||p?.username||"User")}</span><button class="ig-btn" onclick="toggleBlock('${id}');openBlockedList()">Unblock</button></div>`}).join("");
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Blocked users</h3><div class="pick-list">${rows||`<div class="empty-small">You have not blocked anyone.</div>`}</div><button class="menu-btn" onclick="closeModal()">Close</button></div></div>`);
}
const REPORT_REASONS=["Spam","Harassment or bullying","Inappropriate content","Fake account","Something else"];
function openReport(cid){
 closeModal();state.rep={cid,reason:""};
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Report user</h3>${REPORT_REASONS.map(r=>`<button class="menu-btn rep-r" onclick="pickReason(this,'${r}')">${r}</button>`).join("")}<input id="repDetails" class="m-input" maxlength="300" placeholder="Details (optional)" autocomplete="off"><div class="modal-actions"><button class="menu-btn" onclick="closeModal()">Cancel</button><button class="menu-btn" onclick="submitReport()">Send report</button></div></div></div>`);
}
function pickReason(b,r){state.rep.reason=r;document.querySelectorAll(".rep-r").forEach(x=>x.classList.remove("on"));b.classList.add("on")}
async function submitReport(){
 const rp=state.rep,c=state.chats.find(x=>x.id===rp?.cid);if(!rp||!c)return;
 if(!rp.reason)return alert("Choose a reason.");
 const {error}=await sb.from("reports").insert({reporter_id:uid(),reported_user_id:c.user_id,chat_id:c.id,reason:rp.reason,details:(document.getElementById("repDetails")?.value||"").trim()||null});
 if(error)return alert(error.message+SQL_HINT);
 closeModal();alert("Report sent. Thank you. You can also block this user from the same menu.");
}
/* ---- privacy: hide typing ---- */
const hideTyping=()=>{try{return localStorage.getItem("ntalk_hide_typing")==="1"}catch{return false}};
function toggleHideTyping(){try{localStorage.setItem("ntalk_hide_typing",hideTyping()?"0":"1")}catch{}render()}
/* ---- export / backup ---- */
async function chatExportText(c){
 let q=sb.from("messages").select("*").eq("chat_id",c.id);const ca=prefOf(c.id).cleared_at;if(ca)q=q.gt("created_at",ca);
 const {data,error}=await q.order("created_at",{ascending:true});
 if(error)throw error;
 const lines=(data||[]).map(m=>{
  const who=m.sender_id===uid()?meName():(c.is_group?senderName(m.sender_id):c.name);
  let t;
  if(m.deleted_at)t="(deleted message)";
  else if(isPoll(m.content)){const p=pollOf(m);t=p?`[Poll] ${p.q} — ${p.o.join(" / ")}`:"[Poll]"}
  else if(m.file_path){const k=(m.mime_type||"").split("/")[0];t=`[${k==="image"?"Photo":k==="video"?"Video":k==="audio"?"Voice/Audio":"File"}] ${m.file_name||""}`}
  else t=m.content||"";
  return `[${new Date(m.created_at).toLocaleString()}] ${who}: ${t}`;
 });
 return `NTalk chat: ${c.name}\n${lines.join("\n")||"(no messages)"}\n`;
}
async function deliverTextFile(name,text){
 const file=new File([text],name,{type:"text/plain"});
 if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e&&e.name==="AbortError")return}}
 if(window.Capacitor&&navigator.clipboard){try{await navigator.clipboard.writeText(text);showToast("Copied","Chat text copied. Paste it into Notes or any app to keep it.","");return}catch{}}
 const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
 showToast("Saved","Check your Downloads","");
}
async function exportChat(id){
 closeModal();const c=state.chats.find(x=>x.id===id);if(!c)return;
 try{showToast("Export","Preparing…","");await deliverTextFile(`NTalk-${c.name.replace(/[^\w.-]+/g,"_")}.txt`,await chatExportText(c))}catch(e){alert("Export failed: "+(e.message||e))}
}
async function backupAllChats(){
 try{
  showToast("Backup","Preparing… (secret chats are not included)","");
  const parts=[];
  for(const c of state.chats.filter(x=>!isSecret(x.id)))parts.push(await chatExportText(c));
  await deliverTextFile(`NTalk-backup-${new Date().toISOString().slice(0,10)}.txt`,parts.join("\n----------------------------------------\n\n"));
 }catch(e){alert("Backup failed: "+(e.message||e))}
}
/* ---- shorts: save, hashtags, double-tap like, progress bar ---- */
const isSaved=id=>!!(state.savedShorts&&state.savedShorts.has(id));
function paintSaved(){document.querySelectorAll("[data-sv]").forEach(b=>{const on=isSaved(b.dataset.sv),sp=b.querySelector("span");b.classList.toggle("on",on);b.innerHTML=ico("bookmark",on)+(sp?"<span>Save</span>":"")})}
async function loadSaved(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("saved_shorts").select("short_id").eq("user_id",uid());
 if(error)return;
 state.savedShorts=new Set((data||[]).map(r=>r.short_id));paintSaved();
}
async function toggleSaveShort(id){
 if(!state.savedShorts)state.savedShorts=new Set();
 const was=state.savedShorts.has(id);
 if(was)state.savedShorts.delete(id);else state.savedShorts.add(id);
 paintSaved();if(!was)showToast("Saved","Find it in Profile → Settings → Saved reels","");
 const {error}=await(was?sb.from("saved_shorts").delete().eq("short_id",id).eq("user_id",uid()):sb.from("saved_shorts").upsert({user_id:uid(),short_id:id},{onConflict:"user_id,short_id"}));
 if(error){if(was)state.savedShorts.add(id);else state.savedShorts.delete(id);paintSaved();alert(error.message+SQL_HINT)}
}
async function openSavedReels(){
 closeModal();
 const {data,error}=await sb.from("saved_shorts").select("short_id,created_at,shorts!inner(id,caption,created_at)").eq("user_id",uid()).order("created_at",{ascending:false});
 if(error)return alert(error.message+SQL_HINT);
 const rows=(data||[]).filter(r=>r.shorts).map(r=>`<button class="menu-btn star-item" onclick="closeModal();openReelById('${r.shorts.id}')">🎬 <small>${esc(new Date(r.shorts.created_at).toLocaleDateString())}</small><span>${esc(r.shorts.caption||"Reel")}</span></button>`).join("");
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Saved reels</h3><div class="pick-list">${rows||`<div class="empty-small">Nothing saved yet.<br>Tap the bookmark on a reel.</div>`}</div><button class="menu-btn" onclick="closeModal()">Close</button></div></div>`);
}
function hashHtml(h){return String(h).replace(/(^|\s)#([\p{L}\p{N}_]{1,40})/gu,(a,sp,t)=>`${sp}<a class="hashtag" onclick="event.stopPropagation();openHashtag('${t}')">#${t}</a>`)}
async function openHashtag(tag){
 closeModal();
 const {data,error}=await sb.from("shorts").select("id,caption,created_at").ilike("caption","%#"+tag.replace(/_/g,"\\_")+"%").order("created_at",{ascending:false}).limit(40);
 if(error)return alert(error.message);
 const re=new RegExp("#"+tag.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?![\\p{L}\\p{N}_])","iu");
 const rows=(data||[]).filter(r=>re.test(r.caption||"")).map(r=>`<button class="menu-btn star-item" onclick="closeModal();openReelById('${r.id}')">🎬 <small>${esc(new Date(r.created_at).toLocaleDateString())}</small><span>${esc(r.caption||"")}</span></button>`).join("");
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>#${esc(tag)}</h3><div class="pick-list">${rows||`<div class="empty-small">No reels with this hashtag yet.</div>`}</div><button class="menu-btn" onclick="closeModal()">Close</button></div></div>`);
}
document.addEventListener("click",e=>{
 const v=e.target&&e.target.closest?e.target.closest(".short .short-video,.rf-media .short-video"):null;if(!v)return;
 e.stopImmediatePropagation();e.preventDefault();
 const sid=(v.closest("[data-sid]")||{dataset:{}}).dataset.sid,now=Date.now();
 if(v._tapT&&now-v._tapAt<320){clearTimeout(v._tapT);v._tapT=null;doubleTapLike(v,sid,e);return}
 v._tapAt=now;
 v._tapT=setTimeout(()=>{v._tapT=null;if(v.closest(".short"))toggleShortPlay(v);else openReelViewer(sid)},300);
},true);
function doubleTapLike(v,sid,e){
 const r=(state.shortsList||[]).find(x=>x.id===sid);
 if(r&&!r.liked)likeShort(sid);
 const host=v.parentElement,b=host.getBoundingClientRect();
 host.insertAdjacentHTML("beforeend",`<span class="heart-burst" style="left:${Math.round((e.clientX||b.left+b.width/2)-b.left)}px;top:${Math.round((e.clientY||b.top+b.height/2)-b.top)}px">❤️</span>`);
 const el=host.lastElementChild;setTimeout(()=>el.remove(),800);
}
document.addEventListener("timeupdate",e=>{
 const v=e.target;if(!v||!v.classList||!v.classList.contains("short-video")||!v.duration)return;
 const host=v.parentElement;let bar=host.querySelector(":scope>.short-prog");
 if(!bar){host.insertAdjacentHTML("beforeend",`<div class="short-prog"><i></i></div>`);bar=host.querySelector(":scope>.short-prog");bindProg(bar,v)}
 if(!bar._drag)bar.firstElementChild.style.width=(v.currentTime/v.duration*100)+"%";
},true);
function bindProg(bar,v){
 const seek=e=>{const r=bar.getBoundingClientRect(),p=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));if(v.duration)v.currentTime=p*v.duration;bar.firstElementChild.style.width=(p*100)+"%"};
 bar.addEventListener("pointerdown",e=>{e.stopPropagation();bar._drag=true;bar.classList.add("drag");try{bar.setPointerCapture(e.pointerId)}catch{}seek(e)});
 bar.addEventListener("pointermove",e=>{if(bar._drag)seek(e)});
 const end=()=>{bar._drag=false;bar.classList.remove("drag")};
 bar.addEventListener("pointerup",end);bar.addEventListener("pointercancel",end);
 bar.addEventListener("click",e=>e.stopPropagation());
}
/* ---- calls: missed-call callback, reactions ---- */
function showMissedCall(c){
 document.getElementById("ntToast")?.remove();
 const t=document.createElement("div");t.id="ntToast";t.className="toast";
 t.innerHTML=`<b>Missed ${c.type==="video"?"video ":""}call</b><span>From ${esc(c.otherName)}</span><button class="ig-btn tb" type="button">Call back</button>`;
 t.querySelector("button").onclick=e=>{e.stopPropagation();t.remove();startCall(c.type,c.to,c.otherName)};
 document.body.appendChild(t);setTimeout(()=>t.remove(),12000);
}
const CALL_EMOJI=["❤️","😂","👍","😮","🎉","🙏"];
function callReactMenu(){
 const ov=document.querySelector(".call-overlay:not(.incoming)");if(!ov)return;
 const old=document.getElementById("callReactTray");if(old){old.remove();return}
 ov.insertAdjacentHTML("beforeend",`<div id="callReactTray" class="react-tray">${CALL_EMOJI.map(e=>`<button type="button" onclick="sendCallReact('${e}')">${e}</button>`).join("")}</div>`);
}
function sendCallReact(e){
 document.getElementById("callReactTray")?.remove();
 const c=state.call;if(!c||!CALL_EMOJI.includes(e))return;
 signal({kind:"creact",to:c.to,emoji:e});floatEmoji(e);
}
function floatEmoji(e){
 if(!CALL_EMOJI.includes(e))return;
 const el=document.createElement("span");el.className="float-emoji";el.textContent=e;el.style.left=(15+Math.random()*60)+"%";
 document.body.appendChild(el);setTimeout(()=>el.remove(),2200);
}
/* ---- app lock (PIN) ---- */
const LOCK_KEY="ntalk_applock";
function lockCfg(){try{return JSON.parse(localStorage.getItem(LOCK_KEY)||"null")}catch{return null}}
async function pinHash(pin,salt){
 const t=salt+":"+pin;
 try{if(window.crypto&&crypto.subtle){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}}catch{}
 let h1=0xdeadbeef,h2=0x41c6ce57;for(let i=0;i<t.length;i++){const k=t.charCodeAt(i);h1=Math.imul(h1^k,2654435761);h2=Math.imul(h2^k,1597334677)}
 return "f"+(h1>>>0).toString(16)+(h2>>>0).toString(16);
}
function showLock(){
 if(document.getElementById("appLock")||!lockCfg())return;
 document.body.insertAdjacentHTML("beforeend",`<div id="appLock" class="app-lock"><div class="al-box"><div class="al-ic">🔒</div><h2>NTalk is locked</h2><input id="alPin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="Enter PIN" onkeydown="if(event.key==='Enter')tryUnlock()"><div id="alErr" class="al-err"></div><button class="al-go" type="button" onclick="tryUnlock()">Unlock</button><button class="al-out" type="button" onclick="lockLogout()">Forgot PIN? Log out</button></div></div>`);
 setTimeout(()=>document.getElementById("alPin")?.focus(),100);
}
async function tryUnlock(){
 const cfg=lockCfg(),inp=document.getElementById("alPin"),err=document.getElementById("alErr");if(!cfg||!inp)return;
 const until=Number(localStorage.getItem("ntalk_lock_until")||0);
 if(Date.now()<until){err.textContent="Too many tries. Wait "+Math.ceil((until-Date.now())/1000)+" s.";return}
 if(await pinHash(inp.value,cfg.salt)===cfg.hash){state.lockFails=0;document.getElementById("appLock")?.remove();return}
 state.lockFails=(state.lockFails||0)+1;inp.value="";
 if(state.lockFails>=5){state.lockFails=0;try{localStorage.setItem("ntalk_lock_until",String(Date.now()+30000))}catch{}err.textContent="Too many tries. Wait 30 s."}else err.textContent="Wrong PIN";
}
function lockLogout(){if(!confirm("Log out? App lock will be turned off on this device."))return;try{localStorage.removeItem(LOCK_KEY)}catch{}document.getElementById("appLock")?.remove();logout()}
function openAppLock(){
 closeModal();const on=!!lockCfg();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>App lock</h3><p class="muted">${on?"Locked with a PIN on this phone.":"Ask for a PIN when NTalk is opened or comes back after being in the background."}</p>${on?`<input id="alCur" class="m-input" type="password" inputmode="numeric" maxlength="6" placeholder="Current PIN" autocomplete="off">`:""}<input id="alNew" class="m-input" type="password" inputmode="numeric" maxlength="6" placeholder="${on?"New PIN (4-6 digits)":"Choose a PIN (4-6 digits)"}" autocomplete="off"><input id="alNew2" class="m-input" type="password" inputmode="numeric" maxlength="6" placeholder="Repeat PIN" autocomplete="off"><div class="modal-actions"><button class="menu-btn" onclick="closeModal()">Cancel</button><button class="menu-btn" onclick="saveAppLock()">${on?"Change PIN":"Turn on"}</button></div>${on?`<button class="menu-btn" onclick="turnOffAppLock()">Turn off app lock</button>`:""}</div></div>`);
}
async function checkCurPin(){const cfg=lockCfg();if(!cfg)return true;return await pinHash(document.getElementById("alCur")?.value||"",cfg.salt)===cfg.hash}
async function saveAppLock(){
 if(!(await checkCurPin()))return alert("Current PIN is wrong.");
 const a=document.getElementById("alNew").value,b=document.getElementById("alNew2").value;
 if(!/^\d{4,6}$/.test(a))return alert("PIN must be 4 to 6 digits.");
 if(a!==b)return alert("PINs do not match.");
 const salt=crypto.randomUUID?crypto.randomUUID():String(Math.random());
 try{localStorage.setItem(LOCK_KEY,JSON.stringify({salt,hash:await pinHash(a,salt)}))}catch{return alert("Could not save the PIN on this device.")}
 closeModal();showToast("App lock","Turned on","");render();
}
async function turnOffAppLock(){
 if(!(await checkCurPin()))return alert("Current PIN is wrong.");
 try{localStorage.removeItem(LOCK_KEY)}catch{}
 closeModal();showToast("App lock","Turned off","");render();
}
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){state.lockHiddenAt=Date.now();return}
 if(lockCfg()&&state.lockHiddenAt&&Date.now()-state.lockHiddenAt>15000)showLock();
});
showLock();

/* =====================  OWNER: delete any account  ===================== */
const OWNER_EMAIL="naveendondla4@gmail.com";
const isOwner=()=>String(state.user?.email||"").toLowerCase()===OWNER_EMAIL;
let adminQT=null;
function openAdminUsers(){
 if(!isOwner())return;
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Admin: manage users</h3><input id="admQ" class="m-input" placeholder="Search name, username or email" autocomplete="off" oninput="adminSearch(this.value)"><div id="admList" class="pick-list"><div class="empty-small">Loading…</div></div><button class="menu-btn" onclick="closeModal()">Close</button></div></div>`);
 adminLoad("");
}
function adminSearch(v){clearTimeout(adminQT);adminQT=setTimeout(()=>adminLoad(v.trim()),300)}
async function adminLoad(q){
 const box=()=>document.getElementById("admList");
 const {data,error}=await sb.rpc("admin_list_users",{q:q||null});
 if(!box())return;
 if(error){box().innerHTML=`<div class="empty-small">${esc(error.message)}<br>Run supabase_admin_delete.sql in Supabase first.</div>`;return}
 state.admUsers=data||[];
 box().innerHTML=state.admUsers.map(u=>{
  const me=u.id===uid()||String(u.email||"").toLowerCase()===OWNER_EMAIL,nm=u.full_name||u.username||"User";
  return `<div class="pick-row">${avatarBox(nm,u.avatar_url,"sm")}<span class="grow"><b>${esc(nm)}</b>${u.username?` <small class="muted">@${esc(u.username)}</small>`:""}<br><small class="muted">${esc(u.email||"")}</small></span>${me?`<small class="muted">You</small>`:`<button class="ig-btn adm-del" onclick="openAdminDelete('${u.id}')">Delete</button>`}</div>`;
 }).join("")||`<div class="empty-small">No users found.</div>`;
}
function openAdminDelete(id){
 const u=(state.admUsers||[]).find(x=>x.id===id);if(!u||!isOwner())return;
 const nm=u.full_name||u.username||u.email;
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Delete ${esc(nm)}?</h3><p class="muted">${esc(u.email||"")}<br>This cannot be undone.<br>• Account, profile and photo are removed.<br>• <b>All their messages are deleted for everyone</b>, and their private chats are deleted.<br>• Their reels, statuses, notes, comments and likes are deleted.<br>• <b>All their files in storage (photos, videos, voice, reels) are deleted.</b></p><p class="muted">Type <b>DELETE</b> to confirm.</p><input id="admConfirm" class="m-input" autocomplete="off" autocapitalize="characters" placeholder="DELETE" oninput="document.getElementById('admGo').disabled=this.value.trim()!=='DELETE'"><div class="modal-actions"><button class="menu-btn" onclick="openAdminUsers()">Cancel</button><button id="admGo" class="menu-btn danger" disabled onclick="adminDeleteNow('${u.id}')">Delete forever</button></div></div></div>`);
}
async function deleteUserFiles(id){
 let removed=0;
 for(const bucket of ["ntalk-media","ntalk-avatars"]){
  for(let i=0;i<100;i++){
   const {data,error}=await sb.storage.from(bucket).list(id,{limit:100});
   if(error)throw new Error("Could not list files in "+bucket+": "+error.message);
   const files=(data||[]).filter(f=>f&&f.name&&f.name!==".emptyFolderPlaceholder");
   if(!files.length)break;
   const r=await sb.storage.from(bucket).remove(files.map(f=>`${id}/${f.name}`));
   if(r&&r.error)throw new Error("Could not delete files in "+bucket+": "+r.error.message);
   removed+=files.length;
  }
 }
 return removed;
}
async function adminDeleteNow(id){
 if(!isOwner())return;
 const t=document.getElementById("admConfirm");if(!t||t.value.trim()!=="DELETE")return;
 const btn=document.getElementById("admGo");if(btn){btn.disabled=true;btn.textContent="Deleting…"}
 try{
  const n=await deleteUserFiles(id);
  const {error}=await sb.rpc("admin_delete_user",{target:id});
  if(error)throw error;
  closeModal();
  showToast("Deleted","Account removed"+(n?` · ${n} file${n===1?"":"s"} deleted`:""),"");
  openAdminUsers();
 }catch(e){
  if(btn){btn.disabled=false;btn.textContent="Delete forever"}
  alert("Not fully deleted: "+(e.message||e)+"\nRun supabase_admin_delete.sql in Supabase SQL Editor, then try again.");
 }
}

let deferredPrompt=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e});
async function installApp(){if(deferredPrompt){deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null}else alert("Use the browser menu → Install app / Add to Home screen.")}

/* =====================  LAST SEEN (WhatsApp style)  ===================== */
function fmtLastSeen(ts){
 const d=new Date(ts),n=new Date(),y=new Date(n);y.setDate(n.getDate()-1);
 const time=d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
 if(d.toDateString()===n.toDateString())return `last seen today at ${time}`;
 if(d.toDateString()===y.toDateString())return `last seen yesterday at ${time}`;
 return `last seen ${d.toLocaleDateString([],{day:"numeric",month:"short"})} at ${time}`;
}
async function fetchLastSeen(c){
 if(!hasSupabase||!c||c.is_group||!c.user_id)return;
 const {data,error}=await sb.rpc("get_last_seen",{target:c.user_id});
 if(error){console.warn("last seen",error);return}
 c.lastSeen=(typeof data==="string"&&!isNaN(new Date(data).getTime()))?data:null;
 if(state.chats[state.activeChat]?.id===c.id)render();
}
const rawTouch=()=>{if(hasSupabase&&uid())sb.rpc("touch_last_seen").then(()=>{},()=>{})};
function startLastSeen(){
 if(state.lsTimer)clearInterval(state.lsTimer);
 rawTouch();
 state.lsTimer=setInterval(()=>{if(!document.hidden)rawTouch()},60000);
}
async function loadPrivacy(){
 if(!hasSupabase||!uid())return;
 const {data}=await sb.from("user_privacy").select("share_last_seen").eq("user_id",uid()).maybeSingle();
 state.shareLastSeen=data?data.share_last_seen!==false:true;
 if(state.page==="profile")render();
}
async function toggleLastSeen(){
 const cur=state.shareLastSeen!==false,next=!cur;
 const msg=next?"Show your last seen to others? You will also be able to see theirs.":"Hide your last seen? You also will not be able to see other people's last seen.";
 if(!confirm(msg))return;
 const {error}=await sb.rpc("set_share_last_seen",{share:next});
 if(error)return alert(error.message);
 state.shareLastSeen=next;
 const c=state.chats[state.activeChat];if(c)fetchLastSeen(c);
 render();
}
function convStatusText(c){
 if(c.is_group)return `${c.members||""} members`;
 if(c.typing)return "typing…";
 if(c.online)return "● Online";
 return c.lastSeen?fmtLastSeen(c.lastSeen):"Offline";
}

/* =====================  PROFILE CARD (other user)  ===================== */
function headClick(e){
 if(e.target.closest("button"))return;
 if(!e.target.closest(".avatar,.hd-name"))return;
 const c=state.chats[state.activeChat];if(!c)return;
 if(c.is_group)groupInfo();else openContactPage(c.user_id);
}
function openPhotoUrl(url){
 document.getElementById("mediaView")?.remove();
 document.body.insertAdjacentHTML("beforeend",`<div id="mediaView" class="media-view" onclick="if(event.target===this)closeMedia()"><button class="mv-close" onclick="closeMedia()">✕</button><img src="${esc(url)}" alt=""></div>`);
}
async function openProfileCard(){
 const c=state.chats[state.activeChat];if(!c||c.is_group)return;
 await fetchLastSeen(c);
 const p=state.people.find(x=>x.id===c.user_id)||{};
 const url=p.avatar_url||c.avatar_url||"";
 const name=nickOf(c.user_id)||p.display_name||c.name;
 const nt=state.notes&&state.notes.get(c.user_id);let ntUrl="";if(nt&&nt.audio_path)ntUrl=(await signedUrl(nt.audio_path))||"";
 const ntHtml=nt?`<div class="note-card"><span class="note-bub inline">${esc(noteText(nt))}</span>${ntUrl?`<audio controls src="${esc(ntUrl)}"></audio>`:""}</div>`:"";
 const status=c.online?"● Online":(c.lastSeen?fmtLastSeen(c.lastSeen):"Offline");
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal">${url?`<img class="pc-photo" src="${esc(url)}" alt="" onclick="openPhotoUrl(this.src)">`:`<div class="pc-letter">${esc(avatarName(name))}</div>`}<h3 class="pc-name">${esc(name)}</h3><p class="pc-sub">@${esc(p.username||String(c.username||"").replace(/^@/,""))}</p><p class="pc-seen">${esc(status)}</p>${ntHtml}<div class="modal-actions" style="justify-content:center"><button class="m-cancel" onclick="editNickname('${c.user_id}')">✎ Edit name</button></div><div class="modal-actions"><button class="m-ok" onclick="closeModal()">Close</button></div></div></div>`);
}

/* =====================  READ RECEIPTS  ===================== */
async function markSeen(chatId){
 if(!hasSupabase||!uid())return;
 const {error}=await sb.rpc("mark_chat_seen",{p_chat:chatId});
 if(!error)return;
 const now=new Date().toISOString();
 try{
  await sb.from("messages").update({delivered_at:now}).eq("chat_id",chatId).neq("sender_id",uid()).is("delivered_at",null);
  await sb.from("messages").update({seen_at:now}).eq("chat_id",chatId).neq("sender_id",uid()).is("seen_at",null);
 }catch(e){console.warn("markSeen",e)}
}
async function markDeliveredAll(){
 if(!hasSupabase||!uid())return;
 try{await sb.from("messages").update({delivered_at:new Date().toISOString()}).neq("sender_id",uid()).is("delivered_at",null)}catch(e){console.warn(e)}
}

/* =====================  REPLY  ===================== */
function msgSnippet(m){
 if(m.deleted_at)return "🚫 Deleted message";
 if(isPoll(m.content)){const p=pollOf(m);return "📊 Poll: "+(p?p.q:"")}
 if(m.content)return m.content;
 const t=m.mime_type||"";
 return t.startsWith("image/")?"📷 Photo":t.startsWith("video/")?"🎥 Video":t.startsWith("audio/")?"🎤 Audio":"📎 "+(m.file_name||"File");
}
async function copyMsg(id){
 const m=state.messages.find(x=>x.id===id);closeModal();if(!m||!m.content)return;
 try{await navigator.clipboard.writeText(m.content)}
 catch{const t=document.createElement("textarea");t.value=m.content;document.body.appendChild(t);t.select();try{document.execCommand("copy")}catch{}t.remove()}
}
function replyToMsg(id){
 const m=state.messages.find(x=>x.id===id);if(!m)return;
 closeModal();
 state.replyTo={id:m.id,name:m.sender_id===uid()?"You":senderName(m.sender_id),text:msgSnippet(m)};
 render();document.getElementById("msg")?.focus();
}
function cancelReply(){state.replyTo=null;render()}
function jumpToMsg(id){
 const el=document.querySelector(`.bubble[data-mid="${id}"]`);if(!el)return;
 el.scrollIntoView({block:"center",behavior:"smooth"});
 el.classList.add("flash");setTimeout(()=>el.classList.remove("flash"),1300);
}
function imgLoaded(){if(Date.now()<(state.stickUntil||0))scrollMessages()}
function setupMsgGestures(){
 let t=null,sx=0,sy=0,id=null,fired=false;
 const clear=()=>{clearTimeout(t);t=null};
 document.addEventListener("pointerdown",e=>{
   const b=e.target.closest?.(".bubble[data-mid]");
   if(!b||e.target.closest("a,video,audio,button,.quote")){id=null;return}
   id=b.dataset.mid;sx=e.clientX;sy=e.clientY;fired=false;clear();
   t=setTimeout(()=>{t=null;fired=true;openMsgMenu(id)},500);
 });
 document.addEventListener("pointermove",e=>{if(id&&(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10))clear()});
 document.addEventListener("pointerup",e=>{
   if(!id)return;
   const dx=e.clientX-sx,dy=e.clientY-sy;clear();
   if(!fired&&dx>70&&Math.abs(dy)<40)replyToMsg(id);
   id=null;
 });
 document.addEventListener("pointercancel",()=>{clear();id=null});
 document.addEventListener("contextmenu",e=>{const b=e.target.closest?.(".bubble[data-mid]");if(b){e.preventDefault();clear();fired=true;openMsgMenu(b.dataset.mid)}});
}

/* =====================  PUSH NOTIFICATIONS  ===================== */
const urlB64=s=>{const pad="=".repeat((4-s.length%4)%4);const raw=atob((s+pad).replace(/-/g,"+").replace(/_/g,"/"));const out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out};
async function registerPush(){
 if(!hasSupabase||!uid()||!cfg.VAPID_PUBLIC_KEY)return false;
 if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)||Notification.permission!=="granted")return false;
 try{
  const reg=await navigator.serviceWorker.ready;
  const key=urlB64(cfg.VAPID_PUBLIC_KEY);
  let sub=await reg.pushManager.getSubscription();
  if(!sub){
    try{sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})}
    catch(e){
      if(e&&e.name==="InvalidStateError"){const old=await reg.pushManager.getSubscription();if(old)await old.unsubscribe();sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})}
      else throw e;
    }
  }
  const j=sub.toJSON();
  if(!j.endpoint||!j.keys)return false;
  const {error}=await sb.rpc("register_push",{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});
  if(error){console.warn("register_push",error);return false}
  state.pushActive=true;return true;
 }catch(e){console.warn("push setup failed",e);return false}
}
async function unregisterPush(){
 try{const reg=await navigator.serviceWorker?.getRegistration();const sub=await reg?.pushManager.getSubscription();if(sub)await sb.rpc("unregister_push",{p_endpoint:sub.endpoint})}catch{}
}
function pushNotify(body){
 if(!hasSupabase||!cfg.VAPID_PUBLIC_KEY)return;
 try{sb.functions.invoke("send-push",{body}).then(r=>{if(r&&r.error)console.warn("send-push",r.error)},()=>{})}catch{}
}
async function announceReady(callerId){
 if(!state.user||!callerId)return;
 try{await (state.signalReady||Promise.resolve());await signal({kind:"ready",to:callerId})}catch(e){console.warn(e)}
}
function handleLaunchParams(){
 const q=new URLSearchParams(location.search);
 const call=q.get("call"),chat=q.get("chat"),gcall=q.get("gcall"),from=q.get("from"),t=Number(q.get("t")||0),reel=q.get("reel"),prof=q.get("profile");
 if(!call&&!chat&&!gcall&&!reel&&!prof)return;
 history.replaceState(null,"",location.pathname+location.hash);
 if(chat)openChatById(chat);
 if(reel&&/^[0-9a-fA-F-]{36}$/.test(reel))openReelById(reel);
 if(prof&&/^[0-9a-fA-F-]{36}$/.test(prof))openIgProfile(prof);
 if(call&&Date.now()-t<60000)announceReady(call);
 if(gcall&&from&&Date.now()-t<60000)announceGroupReady(from,gcall);
}

/* =====================  STATUS / STORY  ===================== */
const STATUS_COLORS=["#128c7e","#7c5cff","#e11d48","#0ea5e9","#f59e0b","#16a34a","#475569"];
const safeColor=c=>/^#[0-9a-fA-F]{6}$/.test(c||"")?c:STATUS_COLORS[0];
function timeAgo(ts){
 const s=(Date.now()-new Date(ts).getTime())/1000;
 if(s<60)return "just now";if(s<3600)return Math.floor(s/60)+" min ago";if(s<86400)return Math.floor(s/3600)+" h ago";
 return new Date(ts).toLocaleDateString([],{day:"numeric",month:"short"});
}
async function loadStatuses(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("statuses").select("*").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:true});
 if(error){console.warn("statuses",error);return}
 const rows=data||[],seen=new Set();
 if(rows.length){
   const v=await sb.from("status_views").select("status_id").eq("viewer_id",uid()).in("status_id",rows.map(r=>r.id));
   (v.data||[]).forEach(r=>seen.add(r.status_id));
 }
 const by=new Map();
 for(const s of rows){s._seen=s.user_id===uid()||seen.has(s.id);if(!by.has(s.user_id))by.set(s.user_id,[]);by.get(s.user_id).push(s)}
 const groups=[...by.entries()].map(([user_id,items])=>({user_id,items,allSeen:items.every(i=>i._seen),latest:items[items.length-1].created_at}));
 state.statusMine=groups.find(g=>g.user_id===uid())||null;
 state.statuses=groups.filter(g=>g.user_id!==uid()).sort((a,b)=>(Number(a.allSeen)-Number(b.allSeen))||String(b.latest).localeCompare(String(a.latest)));
}
async function cleanupMyStatuses(){
 if(!hasSupabase||!uid())return;
 try{
  const {data}=await sb.from("statuses").select("id,media_path").eq("user_id",uid()).lte("expires_at",new Date().toISOString());
  if(!data||!data.length)return;
  const paths=data.map(r=>r.media_path).filter(Boolean);
  if(paths.length)await sb.storage.from("ntalk-media").remove(paths);
  await sb.from("statuses").delete().in("id",data.map(r=>r.id));
 }catch(e){console.warn("cleanup",e)}
}
function statusRow(){
 const mine=state.statusMine;
 const me=`<div class="st-item" onclick="${mine?`openStory('${uid()}')`:"openStatusComposer()"}"><div class="st-ring ${mine?"unseen":""}">${avatarBox(meName(),state.user?.avatar_url)}</div><span class="st-plus" onclick="event.stopPropagation();openStatusComposer()">+</span><span class="nm">My status</span></div>`;
 const others=(state.statuses||[]).map(g=>{
   const p=state.people.find(x=>x.id===g.user_id);if(!p)return "";
   return `<div class="st-item" onclick="openStory('${g.user_id}')"><div class="st-ring ${g.allSeen?"seen":"unseen"}">${avatarBox((nickOf(p.id)||p.display_name||p.username),p.avatar_url)}</div><span class="nm">${esc((nickOf(p.id)||p.display_name||p.username))}</span></div>`;
 }).join("");
 const mn=state.notes&&state.notes.get(uid());
 const noteTile=`<div class="st-item has-note" onclick="openNoteComposer()"><span class="note-bub ${mn?"":"add"}" ${mn?`onclick="event.stopPropagation();showNote('${uid()}')"`:""}>${mn?esc(noteText(mn)):"Add note"}</span><div class="st-ring ${mn?"unseen":""}">${avatarBox(meName(),state.user?.avatar_url)}</div><span class="st-plus" onclick="event.stopPropagation();openNoteComposer()">+</span><span class="nm">My note</span></div>`;
 return `<div class="st-row">${me}${noteTile}${others}</div>`;
}
/* ---- composer ---- */
function openStatusComposer(){state.stDraft={mode:"choose",color:STATUS_COLORS[0],text:""};renderStatusModal()}
function renderStatusModal(){
 const d=state.stDraft;if(!d)return;
 closeModal();
 let inner="";
 if(d.mode==="choose")inner=`<h3>New status</h3><div class="st-choose"><label class="st-big">${ico("camera")}<span>Photo</span><input type="file" accept="image/*" hidden onchange="stagePhoto(this.files[0])"></label><label class="st-big">${ico("film")}<span>Video</span><input type="file" accept="video/*" hidden onchange="stageVideo(this.files[0])"></label><button class="st-big" onclick="stageText()">${ico("chat")}<span>Text</span></button></div><div class="modal-actions"><button class="m-cancel" onclick="closeStatusModal()">Cancel</button></div>`;
 else if(d.mode==="video")inner=`<h3>Video status</h3><video class="st-preview" src="${esc(d.url)}" controls playsinline></video><input id="stCaption" class="m-input" maxlength="120" placeholder="Add a caption..."><div class="modal-actions"><button class="m-cancel" onclick="openStatusComposer()">Back</button><button class="m-ok" onclick="postStatus()">Post</button></div>`;
 else if(d.mode==="photo")inner=`<h3>Photo status</h3><img class="st-preview" src="${esc(d.url)}" alt=""><input id="stCaption" class="m-input" maxlength="120" placeholder="Add a caption..."><div class="modal-actions"><button class="m-cancel" onclick="openStatusComposer()">Back</button><button class="m-ok" onclick="postStatus()">Post</button></div>`;
 else inner=`<h3>Text status</h3><textarea id="stText" class="st-textarea" maxlength="200" placeholder="Type a status" style="background:${safeColor(d.color)}">${esc(d.text||"")}</textarea><div class="st-colors">${STATUS_COLORS.map(c=>`<button class="st-dot ${c===d.color?"on":""}" style="background:${c}" onclick="pickStatusColor('${c}')"></button>`).join("")}</div><div class="modal-actions"><button class="m-cancel" onclick="openStatusComposer()">Back</button><button class="m-ok" onclick="postStatus()">Post</button></div>`;
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeStatusModal()"><div class="modal">${inner}</div></div>`);
}
function closeStatusModal(){const d=state.stDraft;if(d?.url)URL.revokeObjectURL(d.url);state.stDraft=null;closeModal()}
function stagePhoto(file){
 if(!file)return;
 if(!file.type.startsWith("image/"))return alert("Please choose an image.");
 const d=state.stDraft||{};if(d.url)URL.revokeObjectURL(d.url);
 state.stDraft={mode:"photo",file,url:URL.createObjectURL(file),color:d.color||STATUS_COLORS[0],text:""};
 renderStatusModal();
}
function stageText(){state.stDraft={...state.stDraft,mode:"text"};renderStatusModal()}
function pickStatusColor(c){const d=state.stDraft;if(!d)return;d.text=document.getElementById("stText")?.value||"";d.color=c;renderStatusModal();document.getElementById("stText")?.focus()}
function resizeMax(file,max=1080){
 return new Promise((res,rej)=>{
  const img=new Image(),u=URL.createObjectURL(file);
  img.onload=()=>{
    const k=Math.min(1,max/Math.max(img.width,img.height));
    const cv=document.createElement("canvas");cv.width=Math.round(img.width*k);cv.height=Math.round(img.height*k);
    cv.getContext("2d").drawImage(img,0,0,cv.width,cv.height);URL.revokeObjectURL(u);
    cv.toBlob(b=>b?res(b):rej(new Error("Image error")),"image/jpeg",.82);
  };
  img.onerror=()=>rej(new Error("Cannot read this image"));img.src=u;
 });
}
async function postStatus(){
 const d=state.stDraft;if(!d||!hasSupabase)return;
 const btn=document.querySelector("#modalRoot .m-ok"),reset=()=>{if(btn){btn.disabled=false;btn.textContent="Post"}};
 if(btn){btn.disabled=true;btn.textContent="Posting…"}
 try{
  let row;
  if(d.mode==="video"){
    const ext=(d.file.type.split("/")[1]||"mp4").replace(/[^a-z0-9]/gi,"").slice(0,5)||"mp4";
    const path=`${uid()}/status-${crypto.randomUUID()}.${ext}`;
    const up=await sb.storage.from("ntalk-media").upload(path,d.file,{contentType:d.file.type||"video/mp4",upsert:false});
    if(up.error)throw up.error;
    row={user_id:uid(),kind:"video",media_path:path,caption:(document.getElementById("stCaption")?.value||"").trim()||null,duration_seconds:Math.round(d.duration*10)/10};
  }else if(d.mode==="photo"){
    const blob=await resizeMax(d.file,1080);
    const path=`${uid()}/status-${crypto.randomUUID()}.jpg`;
    const up=await sb.storage.from("ntalk-media").upload(path,blob,{contentType:"image/jpeg",upsert:false});
    if(up.error)throw up.error;
    row={user_id:uid(),kind:"image",media_path:path,caption:(document.getElementById("stCaption")?.value||"").trim()||null};
  }else{
    const text=(document.getElementById("stText")?.value||"").trim();
    if(!text){reset();return alert("Type something first.")}
    row={user_id:uid(),kind:"text",text_content:text,bg_color:safeColor(d.color)};
  }
  const {error}=await sb.from("statuses").insert(row);
  if(error)throw error;
  closeStatusModal();
  await loadStatuses();render();
 }catch(e){reset();alert("Could not post status: "+(e.message||e)+"\nMake sure supabase_features.sql was run.")}
}
/* ---- viewer ---- */
async function openStory(userId){
 const g=userId===uid()?state.statusMine:(state.statuses||[]).find(x=>x.user_id===userId);
 if(!g||!g.items.length)return;
 const items=g.items.slice();
 await Promise.all(items.filter(i=>i.kind!=="text"&&!i._url).map(async i=>{i._url=await signedUrl(i.media_path)}));
 let start=items.findIndex(i=>!i._seen);if(start<0)start=0;
 state.story={userId,items,i:start,own:userId===uid(),views:{},paused:false,held:false};
 drawStory();
}
function drawStory(){
 const s=state.story;if(!s)return;
 const it=s.items[s.i];if(!it)return closeStory();
 document.getElementById("storyView")?.remove();
 const p=s.own?{display_name:"My status",avatar_url:state.user?.avatar_url}:(state.people.find(x=>x.id===s.userId)||{});
 const bars=s.items.map((_,k)=>`<div class="sbar"><div class="sfill ${k<s.i?"done":k===s.i?"run":""}" ${k===s.i?`style="animation-duration:${storyDur(it)}s"`:""}></div></div>`).join("");
 const body=it.kind==="video"?(it._url?`<video src="${esc(it._url)}" playsinline autoplay></video>`:`<div class="story-text" style="background:#222"><p>Could not load video</p></div>`):it.kind==="image"
  ?(it._url?`<img src="${esc(it._url)}" alt="">`:`<div class="story-text" style="background:#222"><p>Could not load photo</p></div>`)
  :`<div class="story-text" style="background:${safeColor(it.bg_color)}"><p>${esc(it.text_content||"")}</p></div>`;
 const cap=it.kind!=="text"&&it.caption?`<div class="story-cap">${esc(it.caption)}</div>`:"";
 const seenBtn=s.own?`<button class="story-seen" onclick="showStatusViewers()"><span id="storySeenBtn">👁 Seen by ${(s.views[it.id]||[]).length}</span></button>`:"";
 document.body.insertAdjacentHTML("beforeend",`<div id="storyView" class="story${s.paused?" paused":""}"><div class="story-bars">${bars}</div><div class="story-head">${avatarBox(p.display_name||"N",p.avatar_url)}<div class="who"><b>${esc(s.own?"My status":(p.display_name||"User"))}</b><small>${esc(timeAgo(it.created_at))}</small></div>${s.own?`<button onclick="deleteStory()" title="Delete">🗑</button>`:""}<button onclick="closeStory()">✕</button></div><div class="story-body">${body}</div>${cap}<div class="story-hit" onpointerdown="storyDown(event)" onpointerup="storyUp(event)" onpointerleave="storyCancel()" onpointercancel="storyCancel()"></div>${seenBtn}</div>`);
 const run=document.querySelector("#storyView .sfill.run");
 if(run)run.addEventListener("animationend",nextStory,{once:true});
 const sv=document.querySelector("#storyView video");if(sv){const pp=sv.play();if(pp&&pp.catch)pp.catch(()=>{sv.muted=true;const q2=sv.play();if(q2&&q2.catch)q2.catch(()=>{})})}
 markStoryViewed(it);
 if(s.own)loadStoryViews(it);
}
function pauseStory(on){const s=state.story;if(!s)return;s.paused=on;document.getElementById("storyView")?.classList.toggle("paused",on);const sv=document.querySelector("#storyView video");if(sv){if(on)sv.pause();else{const pp=sv.play();if(pp&&pp.catch)pp.catch(()=>{})}}}
function storyDown(){const s=state.story;if(!s)return;s.held=false;clearTimeout(s.holdT);s.holdT=setTimeout(()=>{s.held=true;pauseStory(true)},220)}
function storyUp(e){
 const s=state.story;if(!s)return;
 clearTimeout(s.holdT);
 if(s.held){s.held=false;pauseStory(false);return}
 if(e.clientX/window.innerWidth<.33)prevStory();else nextStory();
}
function storyCancel(){const s=state.story;if(!s)return;clearTimeout(s.holdT);if(s.held){s.held=false;pauseStory(false)}}
function nextStory(){const s=state.story;if(!s)return;if(s.i<s.items.length-1){s.i++;s.paused=false;drawStory()}else closeStory()}
function prevStory(){const s=state.story;if(!s)return;if(s.i>0)s.i--;s.paused=false;drawStory()}
function closeStory(){
 const s=state.story;
 document.getElementById("storyView")?.remove();
 clearTimeout(s?.holdT);state.story=null;
 (state.statuses||[]).forEach(g=>{g.allSeen=g.items.every(i=>i._seen)});
 state.statuses=(state.statuses||[]).slice().sort((a,b)=>(Number(a.allSeen)-Number(b.allSeen))||String(b.latest).localeCompare(String(a.latest)));
 render();
}
function markStoryViewed(it){
 const s=state.story;if(!s||s.own||it._seen)return;
 it._seen=true;
 sb.from("status_views").upsert({status_id:it.id,viewer_id:uid()},{onConflict:"status_id,viewer_id",ignoreDuplicates:true}).then(()=>{},()=>{});
}
async function loadStoryViews(it){
 const s=state.story;if(!s)return;
 const {data}=await sb.from("status_views").select("viewer_id,viewed_at").eq("status_id",it.id).order("viewed_at",{ascending:false});
 if(!state.story||state.story!==s)return;
 s.views[it.id]=data||[];
 const b=document.getElementById("storySeenBtn");if(b&&s.items[s.i]?.id===it.id)b.textContent=`👁 Seen by ${s.views[it.id].length}`;
}
function showStatusViewers(){
 const s=state.story;if(!s)return;
 const it=s.items[s.i],v=s.views[it.id]||[];
 pauseStory(true);closeModal();
 const rows=v.map(r=>{const p=state.people.find(x=>x.id===r.viewer_id);return `<div class="pick-row">${avatarBox(p?.display_name||"?",p?.avatar_url,"sm")}<span class="grow">${esc(p?.display_name||"User")}</span><small class="muted">${esc(fmt(r.viewed_at))}</small></div>`}).join("")||`<div class="empty-small">No views yet.</div>`;
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeViewers()"><div class="modal"><h3>Seen by ${v.length}</h3><div class="pick-list">${rows}</div><div class="modal-actions"><button class="m-ok" onclick="closeViewers()">Close</button></div></div></div>`);
}
function closeViewers(){closeModal();pauseStory(false)}
async function deleteStory(){
 const s=state.story;if(!s||!s.own)return;
 const it=s.items[s.i];pauseStory(true);
 if(!confirm("Delete this status?")){pauseStory(false);return}
 const {error}=await sb.from("statuses").delete().eq("id",it.id);
 if(error){pauseStory(false);return alert(error.message)}
 if(it.media_path)sb.storage.from("ntalk-media").remove([it.media_path]).then(()=>{},()=>{});
 s.items.splice(s.i,1);
 if(state.statusMine){state.statusMine.items=state.statusMine.items.filter(x=>x.id!==it.id);if(!state.statusMine.items.length)state.statusMine=null}
 if(!s.items.length){closeStory();return}
 s.i=Math.min(s.i,s.items.length-1);s.paused=false;drawStory();
}

/* =====================  GROUP CALLS (mesh, up to 4 people)  ===================== */
const GROUP_MAX=4;
async function startGroupCall(type){
 const c=state.chats[state.activeChat];
 if(!c||!c.is_group)return;
 if(state.call||state.gcall||state.ginvite)return alert("You are already in a call.");
 if(!navigator.mediaDevices?.getUserMedia)return alert("Microphone/camera access is unavailable. Use HTTPS.");
 getAudio();
 const {data,error}=await sb.rpc("group_members",{cid:c.id});
 if(error)return alert(error.message);
 const members=(data||[]).map(m=>m.user_id).filter(id=>id!==uid());
 if(!members.length)return alert("There is nobody else in this group.");
 try{localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:type==="video"})}
 catch(e){return alert("Permission denied or device media is unavailable: "+e.message)}
 if(state.call||state.gcall||state.ginvite){localStream.getTracks().forEach(t=>t.stop());localStream=null;return}
 const g=state.gcall={room:c.id,type,name:c.name,role:"initiator",members,peers:new Map(),early:{},startedAt:Date.now(),answeredAt:null};
 showGroupCall();startRing("out");
 members.forEach(m=>signal({kind:"g_invite",to:m,room:c.id,type,name:c.name}));
 pushNotify({type:"call",chat_id:c.id,call_type:type});
 g.timeout=setTimeout(()=>{if(state.gcall===g&&!g.answeredAt){showToast("Call","No one joined","");leaveGroupCall(true)}},45000);
}
function onGroupSignal(p){
 const g=state.gcall;
 if(p.kind==="g_invite"){
   if(state.call||state.gcall||state.ginvite)return;
   const inv={room:p.room,type:p.type,name:p.name||"Group",from:p.from,fromName:p.fromName||"Someone"};
   inv.timer=setTimeout(()=>{if(state.ginvite===inv){dismissGroupInvite();showToast("Missed group call",inv.name,"")}},45000);
   state.ginvite=inv;renderGroupIncoming();return;
 }
 if(p.kind==="g_cancel"){
   if(state.ginvite&&state.ginvite.room===p.room&&state.ginvite.from===p.from){const n=state.ginvite.name;dismissGroupInvite();showToast("Missed group call",n,"")}
   return;
 }
 if(p.kind==="g_ready"){
   if(g&&g.role==="initiator"&&g.room===p.room)signal({kind:"g_invite",to:p.from,room:g.room,type:g.type,name:g.name});
   return;
 }
 if(!g||g.room!==p.room)return;
 if(p.kind==="g_join"){
   if(!g.peers.has(p.from)&&1+g.peers.size>=GROUP_MAX){signal({kind:"g_full",to:p.from,room:g.room});return}
   ensureGroupPeer(p.from,p.fromName);
   offerToGroupPeer(p.from);
 }
 else if(p.kind==="g_full"){showToast("Call","This call is full (maximum 4 people)","");leaveGroupCall(false)}
 else if(p.kind==="g_offer")onGroupOffer(p);
 else if(p.kind==="g_answer")onGroupAnswer(p);
 else if(p.kind==="g_ice")onGroupIce(p);
 else if(p.kind==="g_leave")removeGroupPeer(p.from);
}
function renderGroupIncoming(){
 pauseShorts();
 document.querySelector(".call-overlay")?.remove();const inv=state.ginvite;
 document.body.insertAdjacentHTML("beforeend",`<div class="call-overlay incoming"><div class="incoming-card"><div class="call-avatar">${esc(avatarName(inv.name))}</div><h2>${esc(inv.name)}</h2><p>${esc(inv.fromName)} · Incoming group ${inv.type==="video"?"video":"voice"} call</p><div class="incoming-actions"><button class="reject" onclick="dismissGroupInvite()">${ico("x")}</button><button class="accept" onclick="acceptGroupInvite()">${ico("check")}</button></div></div></div>`);
 startRing("in");
}
function dismissGroupInvite(){
 const inv=state.ginvite;if(inv)clearTimeout(inv.timer);
 state.ginvite=null;stopRing();document.querySelector(".call-overlay.incoming")?.remove();
}
async function acceptGroupInvite(){
 const inv=state.ginvite;if(!inv)return;
 stopRing();clearTimeout(inv.timer);
 if(state.call||state.gcall){dismissGroupInvite();return}
 let lm;
 try{lm=await navigator.mediaDevices.getUserMedia({audio:true,video:inv.type==="video"})}
 catch(e){dismissGroupInvite();return alert(e.message)}
 localStream=lm;
 const {data}=await sb.rpc("group_members",{cid:inv.room});
 const members=(data||[]).map(m=>m.user_id).filter(id=>id!==uid());
 document.querySelector(".call-overlay.incoming")?.remove();state.ginvite=null;
 const g=state.gcall={room:inv.room,type:inv.type,name:inv.name,role:"member",members,peers:new Map(),early:{},startedAt:Date.now(),answeredAt:null};
 showGroupCall();
 members.forEach(m=>signal({kind:"g_join",to:m,room:g.room}));
}
function ensureGroupPeer(userId,name){
 const g=state.gcall;if(!g)return null;
 let e=g.peers.get(userId);if(e)return e;
 const pc=new RTCPeerConnection(rtcConfig());
 e={pc,userId,name:name||senderName(userId),polite:uid()>userId,makingOffer:false,ignoreOffer:false,pending:g.early[userId]||[],stream:null,state:"connecting"};
 delete g.early[userId];
 g.peers.set(userId,e);
 localStream?.getTracks().forEach(t=>pc.addTrack(t,localStream));
 pc.onicecandidate=ev=>{if(ev.candidate&&state.gcall===g)signal({kind:"g_ice",to:userId,room:g.room,candidate:ev.candidate})};
 pc.ontrack=ev=>{e.stream=ev.streams[0];attachGroupStream(userId)};
 pc.onconnectionstatechange=()=>{
   e.state=pc.connectionState;
   if(pc.connectionState==="connected")onGroupConnected();
   if(pc.connectionState==="failed")showToast("Call","Connection to "+e.name+" failed","");
   updateGroupTile(userId);updateGroupStatus();
 };
 addGroupTile(userId,e.name);
 return e;
}
async function offerToGroupPeer(userId){
 const g=state.gcall;if(!g)return;const e=g.peers.get(userId);if(!e)return;
 try{
  e.makingOffer=true;
  const offer=await e.pc.createOffer();
  if(e.pc.signalingState!=="stable")return;
  await e.pc.setLocalDescription(offer);
  await signal({kind:"g_offer",to:userId,room:g.room,offer:{type:offer.type,sdp:offer.sdp}});
 }catch(err){console.warn("group offer",err)}
 finally{e.makingOffer=false}
}
async function onGroupOffer(p){
 const g=state.gcall;if(!g)return;
 if(!g.peers.has(p.from)&&1+g.peers.size>=GROUP_MAX){signal({kind:"g_full",to:p.from,room:g.room});return}
 const e=ensureGroupPeer(p.from,p.fromName);if(!e)return;
 const pc=e.pc;
 const collision=e.makingOffer||pc.signalingState!=="stable";
 e.ignoreOffer=!e.polite&&collision;
 if(e.ignoreOffer)return;
 try{
  await pc.setRemoteDescription(p.offer);
  await flushGroupIce(e);
  const answer=await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await signal({kind:"g_answer",to:p.from,room:g.room,answer:{type:answer.type,sdp:answer.sdp}});
 }catch(err){console.warn("group offer handle",err)}
}
async function onGroupAnswer(p){
 const g=state.gcall;const e=g?.peers.get(p.from);if(!e)return;
 try{
  if(e.pc.signalingState==="have-local-offer"){await e.pc.setRemoteDescription(p.answer);e.ignoreOffer=false;await flushGroupIce(e)}
 }catch(err){console.warn("group answer",err)}
}
async function onGroupIce(p){
 const g=state.gcall;if(!g)return;
 const e=g.peers.get(p.from);
 if(!e){(g.early[p.from]=g.early[p.from]||[]).push(p.candidate);return}
 if(e.ignoreOffer)return;
 if(e.pc.remoteDescription){try{await e.pc.addIceCandidate(p.candidate)}catch(err){console.warn("group ice",err)}}
 else e.pending.push(p.candidate);
}
async function flushGroupIce(e){while(e.pending.length){try{await e.pc.addIceCandidate(e.pending.shift())}catch{}}}
function showGroupCall(){
 const g=state.gcall;document.getElementById("gcallView")?.remove();
 const video=g.type==="video";
 document.body.insertAdjacentHTML("beforeend",`<div id="gcallView" class="gcall"><div class="gc-top"><b>${esc(g.name)}</b><small id="gcStatus">Calling…</small></div><div id="gcGrid" class="gc-grid"></div><div class="gc-controls"><button onclick="toggleMute(this)">${ico("mic")}</button>${video?`<button onclick="toggleCamera(this)">${ico("camera")}</button>`:""}<button onclick="toggleSpeaker(this)" title="Speaker">${ico("speaker")}</button><button onclick="minimizeCall()" title="Minimize">${ico("minimize")}</button><button class="end" onclick="leaveGroupCall(true)">${ico("phone")}</button></div></div>`);
 addGroupTile(uid(),"You",true);
 g.peers.forEach(e=>addGroupTile(e.userId,e.name));
 updateGroupStatus();
}
function addGroupTile(userId,name,local=false){
 const grid=document.getElementById("gcGrid");
 if(!grid||document.getElementById("gt-"+userId))return;
 const video=state.gcall?.type==="video";
 grid.insertAdjacentHTML("beforeend",`<div class="gc-tile ${local&&video?"has-video":""}" id="gt-${userId}"><video id="gv-${userId}" ${local?"muted":""} autoplay playsinline></video><div class="gc-av">${esc(avatarName(name))}</div><div class="gc-name">${esc(name)}<small id="gs-${userId}">${local?"":"Connecting…"}</small></div></div>`);
 if(local){const v=document.getElementById("gv-"+userId);if(v){v.muted=true;v.srcObject=localStream;v.play?.().catch(()=>{})}}
 grid.dataset.n=String(grid.children.length);
}
function attachGroupStream(userId){
 const e=state.gcall?.peers.get(userId);const v=document.getElementById("gv-"+userId);
 if(v&&e?.stream){v.srcObject=e.stream;v.play?.().catch(()=>{});document.getElementById("gt-"+userId)?.classList.toggle("has-video",e.stream.getVideoTracks().length>0)}
}
function updateGroupTile(userId){
 const e=state.gcall?.peers.get(userId);const s=document.getElementById("gs-"+userId);
 if(s&&e)s.textContent=e.state==="connected"?"":e.state==="failed"?"Failed":"Connecting…";
}
function removeGroupPeer(userId){
 const g=state.gcall;if(!g)return;
 const e=g.peers.get(userId);if(e){try{e.pc.close()}catch{}g.peers.delete(userId)}
 document.getElementById("gt-"+userId)?.remove();
 const grid=document.getElementById("gcGrid");if(grid)grid.dataset.n=String(grid.children.length);
 updateGroupStatus();
}
function onGroupConnected(){
 const g=state.gcall;if(!g)return;
 if(!g.answeredAt){g.answeredAt=Date.now();stopRing();clearTimeout(g.timeout)}
 updateGroupStatus();
}
function updateGroupStatus(){
 const g=state.gcall;const s=document.getElementById("gcStatus");if(!g||!s)return;
 const n=[...g.peers.values()].filter(e=>e.state==="connected").length;
 s.textContent=n?`${n+1} in call`:(g.answeredAt?"Waiting for others…":(g.role==="initiator"?"Calling…":"Joining…"));
}
function leaveGroupCall(send=true){
 const g=state.gcall;if(!g)return;
 stopRing();clearTimeout(g.timeout);
 if(send){
   g.peers.forEach(e=>signal({kind:"g_leave",to:e.userId,room:g.room}));
   if(g.role==="initiator"&&!g.answeredAt){
     g.members.forEach(m=>signal({kind:"g_cancel",to:m,room:g.room}));
     pushNotify({type:"missed_call",chat_id:g.room});
   }
 }
 if(g.role==="initiator")logGroupCall(g);
 g.peers.forEach(e=>{try{e.pc.close()}catch{}});
 localStream?.getTracks().forEach(t=>t.stop());localStream=null;
 state.gcall=null;document.getElementById("gcallView")?.remove();
 syncCallMini();
}
function logGroupCall(g){
 if(!hasSupabase||!uid())return;
 const ok=!!g.answeredAt;
 sb.from("call_logs").insert({caller_id:uid(),callee_id:null,chat_id:g.room,is_group:true,call_type:g.type,status:ok?"completed":"missed",started_at:new Date(g.startedAt).toISOString(),answered_at:ok?new Date(g.answeredAt).toISOString():null,duration_seconds:ok?Math.max(0,Math.round((Date.now()-g.answeredAt)/1000)):0})
  .then(r=>{if(r.error)console.warn("group call log",r.error);else{state.callLogsAt=0;if(state.page==="calls")loadCallLogs()}},()=>{});
}
async function announceGroupReady(from,room){
 if(!state.user||!from||!room)return;
 try{await (state.signalReady||Promise.resolve());await signal({kind:"g_ready",to:from,room})}catch(e){console.warn(e)}
}
const GOOGLE_SVG=`<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>`;
async function googleLogin(){
 if(!hasSupabase)return alert("Supabase configuration missing.");
 const {error}=await sb.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin+location.pathname}});
 if(error)alert(error.message);
}
function setupView(){
 const u=state.user||{};
 return `<main class="auth"><section class="auth-card"><div class="brand"><div class="logo">N</div><div><h1>NTalk</h1><p>Set up your profile</p></div></div>
 <label>Display name</label><input id="suName" maxlength="40" value="${esc(u.name||"")}">
 <label>Username</label><input id="suUser" maxlength="24" value="${esc((u.username||"").replace(/^@/,""))}">
 <p class="muted">Other people find you by this name or username.</p>
 <button class="primary wide" onclick="saveSetup()">Continue</button></section></main>`;
}
async function saveSetup(){
 const name=document.getElementById("suName").value.trim();
 const username=document.getElementById("suUser").value.trim().replace(/^@/,"").toLowerCase();
 if(!name)return alert("Enter your name.");
 if(!/^[a-z0-9_.]{3,24}$/.test(username))return alert("Username must be 3-24 characters: letters, numbers, _ or .");
 const {error}=await sb.from("profiles").update({full_name:name,username,needs_setup:false}).eq("id",uid());
 if(error)return alert(error.code==="23505"?"This username is already taken.":error.message);
 state.user.name=name;state.user.username="@"+username;state.user.needsSetup=false;saveUser();
 render();
}
/* =====================  CONTACT NAMES (private nicknames)  ===================== */
function nickOf(id){return (state.nicknames&&state.nicknames[id])||""}
async function loadNicknames(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("contact_names").select("target_id,nickname").eq("owner_id",uid());
 if(error){console.warn("contact names",error);return}
 state.nicknames={};
 (data||[]).forEach(r=>{state.nicknames[r.target_id]=r.nickname});
}
async function saveNickname(targetId,raw){
 const name=String(raw||"").trim().slice(0,40);
 if(!name){
   const {error}=await sb.from("contact_names").delete().eq("owner_id",uid()).eq("target_id",targetId);
   if(error)return alert(error.message);
   delete state.nicknames[targetId];
 }else{
   const {error}=await sb.from("contact_names").upsert({owner_id:uid(),target_id:targetId,nickname:name,updated_at:new Date().toISOString()});
   if(error)return alert(error.message);
   state.nicknames[targetId]=name;
 }
 await loadChats();
 render();
}
function editNickname(targetId){
 closeModal();
 const p=state.people.find(x=>x.id===targetId)||{};
 const cur=nickOf(targetId);
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Contact name</h3><p class="muted">Only you see this name. ${esc((nickOf(p.id)||p.display_name||p.username)||"")} will not know about it.</p><input id="nickIn" class="m-input" maxlength="40" value="${esc(cur)}" placeholder="${esc((nickOf(p.id)||p.display_name||p.username)||"Name")}"><div class="modal-actions">${cur?`<button class="m-danger" onclick="saveNicknameFromModal('${targetId}',true)">Remove</button>`:""}<button class="m-cancel" onclick="closeModal()">Cancel</button><button class="m-ok" onclick="saveNicknameFromModal('${targetId}',false)">Save</button></div></div></div>`);
 document.getElementById("nickIn")?.focus();
}
function saveNicknameFromModal(targetId,remove){
 const v=remove?"":(document.getElementById("nickIn")?.value||"");
 closeModal();
 saveNickname(targetId,v).then(()=>{if(document.getElementById("contactPage"))openContactPage(targetId)});
}
/* =====================  ICONS (extra)  ===================== */
const EXTRA_ICONS={
 speaker:'<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
 mute:'<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="m17 9 4 6M21 9l-4 6"/>',
 lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',film:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m10 9 5 3-5 3V9Z"/>',
 heart:'<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
 comment:'<path d="M20 12a8 8 0 0 1-8 8H5l1.5-3A8 8 0 1 1 20 12Z"/>',
 trash:'<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
 note:'<path d="M6 3h9l4 4v14H6V3Z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>',
 music:'<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'
};

/* =====================  CHAT LIST: search icon, + button, secret title  ===================== */
function focusSearch(){setTimeout(()=>document.getElementById("dirSearch")?.focus(),50)}
function toggleSearch(){state.searchOpen=!state.searchOpen;if(!state.searchOpen)state.dirQuery="";render();if(state.searchOpen)focusSearch()}
function newChatPlus(){state.chatTab="chats";state.searchOpen=true;state.secretOpen=false;render();focusSearch()}
function setChatTab(t){state.chatTab=t;state.secretOpen=false;state.searchOpen=(t==="people");render();if(t==="people")focusSearch()}
function matchesQuery(name,username,q){
 const t=String(q||"").trim().toLowerCase();if(!t)return true;
 return String(name||"").toLowerCase().includes(t)||String(username||"").toLowerCase().includes(t);
}
function directoryHtml(){
 const q=state.dirQuery||"";
 const shown=visibleChats();
 const chats=shown.filter(c=>matchesQuery(c.name,String(c.username||"").replace(/^@/,""),q));
 const chatUsers=new Set(shown.map(c=>c.user_id));
 const nm=p=>nickOf(p.id)||p.display_name||p.username||"";
 const users=state.people.filter(p=>!chatUsers.has(p.id)&&matchesQuery(nm(p),p.username,q)).sort((a,b)=>nm(a).localeCompare(nm(b)));
 if(state.archOpen==="chat")return archivedHtml("chat");
 let h=String(q).trim()?"":archivedRow("chat");
 if(chats.length)h+=`<div class="sec-title">Chats</div>`+chats.map(c=>chatRow(c,state.chats.indexOf(c))).join("");
 if(users.length)h+=`<div class="sec-title">All users</div>`+users.map(personRow).join("");
 if(!h)h=`<div class="empty-small">${String(q).trim()?"No users or chats found.":"No other users have joined yet."}</div>`;
 return h;
}
function chatList(){
 if(state.secretOpen)return secretList();
 const showSearch=state.searchOpen||!!String(state.dirQuery||"").trim();
 return `<section class="chat-list">
 <header class="list-head"><div><h2 class="tap" onclick="openSecret()">Chats</h2><p>Your chats and all users</p></div><div class="lh-actions"><button class="round" onclick="openMemos('chats')" title="Notes">${ico("note")}</button><button class="round" onclick="toggleSearch()" title="Search">${ico("search")}</button><button class="round" onclick="newChatPlus()" title="Find people">${ico("plus")}</button></div></header>
 ${showSearch?`<div class="search">${ico("search")}<input id="dirSearch" autocomplete="off" placeholder="Search name or username..." value="${esc(state.dirQuery||"")}" oninput="filterDirectory(this.value)"></div>`:""}
 ${statusRow()}
 <div id="directoryRows">${directoryHtml()}</div>
 </section>`;
}

/* =====================  SECRET CHATS  ===================== */
const isSecret=id=>!!(state.secretIds&&state.secretIds.has(id));
async function loadSecretMeta(){
 if(!hasSupabase||!uid())return;
 const [a,b]=await Promise.all([sb.from("secret_chats").select("chat_id").eq("owner_id",uid()),sb.rpc("secret_has_pin")]);
 state.secretIds=new Set((a.data||[]).map(r=>r.chat_id));
 state.hasSecretPin=b.error?false:!!b.data;
 updateBadge();render();
}
function secretModal(html){closeModal();document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)secretCancel()"><div class="modal">${html}</div></div>`);setTimeout(()=>document.getElementById("spA")?.focus(),60)}
let secretResolve=null;
function unlockSecret(){
 if(state.secretUnlocked)return Promise.resolve(true);
 return new Promise(res=>{
  secretResolve=res;
  if(!state.hasSecretPin)secretModal(`<h3>Create secret password</h3><p class="muted">Secret chats are hidden. You need this password to open them. If you forget it you can reset it, but the secret chats then become normal chats again.</p><input id="spA" type="password" class="m-input" placeholder="New password (4-32 characters)" autocomplete="new-password"><input id="spB" type="password" class="m-input" placeholder="Repeat password" autocomplete="new-password"><div class="modal-actions"><button class="m-cancel" onclick="secretCancel()">Cancel</button><button class="m-ok" onclick="secretCreate()">Create</button></div>`);
  else secretModal(`<h3>Secret chats</h3><p class="muted">Enter your secret password.</p><input id="spA" type="password" class="m-input" placeholder="Password" autocomplete="current-password"><div class="modal-actions"><button class="m-link" onclick="secretForgot()">Forgot?</button><button class="m-cancel" onclick="secretCancel()">Cancel</button><button class="m-ok" onclick="secretCheck()">Open</button></div>`);
 });
}
function secretDone(ok){closeModal();const r=secretResolve;secretResolve=null;if(ok)state.secretUnlocked=true;if(r)r(ok)}
function secretCancel(){secretDone(false)}
async function secretCreate(){
 const a=document.getElementById("spA").value,b=document.getElementById("spB").value;
 if(a.length<4||a.length>32)return alert("Password must be 4 to 32 characters.");
 if(a!==b)return alert("Passwords do not match.");
 const {error}=await sb.rpc("secret_set_pin",{new_pin:a,old_pin:null});
 if(error)return alert(error.message);
 state.hasSecretPin=true;secretDone(true);
}
async function secretCheck(){
 const v=document.getElementById("spA").value;
 if(!v)return;
 const {data,error}=await sb.rpc("secret_verify",{pin:v});
 if(error)return alert(error.message);
 if(!data){document.getElementById("spA").value="";return alert("Wrong password.")}
 secretDone(true);
}
async function secretForgot(){
 if(!confirm("Reset the secret password? Your secret chats will become normal chats again (nothing is deleted)."))return;
 const {error}=await sb.rpc("secret_reset");
 if(error)return alert(error.message);
 state.secretIds=new Set();state.hasSecretPin=false;state.secretUnlocked=false;state.secretOpen=false;
 secretDone(false);render();
}
async function openSecret(){
 const ok=await unlockSecret();if(!ok)return;
 state.page="chats";state.secretOpen=true;state.chatTab="chats";state.activeChat=null;render();
}
function lockSecret(){state.secretUnlocked=false;state.secretOpen=false;if(state.user){if(state.activeChat!==null&&isSecret(state.chats[state.activeChat]?.id))state.activeChat=null;render()}}
function secretList(){
 const rows=state.chats.map((c,i)=>isSecret(c.id)?(c.is_group?groupRow(c,i):chatRow(c,i)):"").join("");
 return `<section class="chat-list"><header class="list-head"><div><h2>Secret chats</h2><p>Only you can open these</p></div><div class="lh-actions"><button class="round" onclick="changeSecretPassword()" title="Change password">${ico("lock")}</button><button class="round" onclick="lockSecret()" title="Lock and close">${ico("x")}</button></div></header><div id="directoryRows">${rows||`<div class="empty-small">No secret chats yet.<br>Open a chat, tap <b>⋯</b> and choose <b>Move to secret chats</b>.</div>`}</div></section>`;
}
function changeSecretPassword(){
 secretResolve=null;
 secretModal(`<h3>Change secret password</h3><input id="spA" type="password" class="m-input" placeholder="Current password" autocomplete="current-password"><input id="spB" type="password" class="m-input" placeholder="New password (4-32 characters)" autocomplete="new-password"><div class="modal-actions"><button class="m-cancel" onclick="closeModal()">Cancel</button><button class="m-ok" onclick="doChangeSecret()">Change</button></div>`);
}
async function doChangeSecret(){
 const o=document.getElementById("spA").value,n=document.getElementById("spB").value;
 if(n.length<4||n.length>32)return alert("New password must be 4 to 32 characters.");
 const {error}=await sb.rpc("secret_set_pin",{new_pin:n,old_pin:o});
 if(error)return alert(error.message);
 closeModal();showToast("Secret chats","Password changed","");
}
async function toggleSecretChat(id){
 closeModal();
 if(isSecret(id)){
  const {error}=await sb.from("secret_chats").delete().eq("owner_id",uid()).eq("chat_id",id);
  if(error)return alert(error.message);
  state.secretIds.delete(id);render();showToast("Secret chats","Moved back to normal chats","");return;
 }
 const ok=await unlockSecret();if(!ok)return;
 const {error}=await sb.from("secret_chats").insert({owner_id:uid(),chat_id:id});
 if(error)return alert(error.message);
 state.secretIds.add(id);state.activeChat=null;state.messages=[];state.secretOpen=false;
 render();showToast("Secret chats","Moved. Tap the “Chats” title to open secret chats.","");
}

/* =====================  SPEAKER  ===================== */
async function toggleSpeaker(btn){
 const els=[...document.querySelectorAll("#remoteVideo, #gcallView video")].filter(v=>v.id!=="gv-"+uid());
 if(!els.length||typeof els[0].setSinkId!=="function"){showToast("Speaker","This browser cannot switch the speaker. Use the phone volume or Bluetooth.","");return}
 let outs=[];
 try{outs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audiooutput")}catch{}
 const isSpk=d=>/speaker/i.test(d.label),isEar=d=>/earpiece|receiver|handset|phone/i.test(d.label)&&!isSpk(d);
 const spk=outs.find(isSpk),ear=outs.find(isEar);
 if(!spk||!ear){showToast("Speaker","This phone does not let the browser switch between speaker and earpiece.","");return}
 state.speakerOn=!state.speakerOn;
 try{await Promise.all(els.map(e=>e.setSinkId((state.speakerOn?spk:ear).deviceId)));btn.classList.toggle("on",state.speakerOn)}
 catch(e){state.speakerOn=!state.speakerOn;showToast("Speaker","Could not switch: "+e.message,"")}
}

/* =====================  VIDEO STATUS helpers  ===================== */
function videoMeta(file){
 return new Promise((res,rej)=>{
  const v=document.createElement("video"),u=URL.createObjectURL(file);v.preload="metadata";
  v.onloadedmetadata=()=>{const d=v.duration;URL.revokeObjectURL(u);res({duration:isFinite(d)?d:0})};
  v.onerror=()=>{URL.revokeObjectURL(u);rej(new Error("This video format cannot be read by the browser."))};
  v.src=u;
 });
}
const storyDur=it=>it.kind==="video"?Math.max(3,Math.min(121,Number(it.duration_seconds)||15)):5;
async function stageVideo(file){
 if(!file)return;
 if(!file.type.startsWith("video/"))return alert("Please choose a video.");
 if(file.size>50*1024*1024)return alert("This video is larger than 50 MB. Choose a smaller or shorter video.");
 try{
  const m=await videoMeta(file);
  if(m.duration>121)return alert("Status videos can be up to 2 minutes.");
  const d=state.stDraft||{};if(d.url)URL.revokeObjectURL(d.url);
  state.stDraft={mode:"video",file,url:URL.createObjectURL(file),duration:m.duration,color:d.color||STATUS_COLORS[0],text:""};
  renderStatusModal();
 }catch(e){alert(e.message)}
}

/* =====================  SHORTS  ===================== */
const shortsMuted=()=>state.shortsMuted===true;
function openShorts(){state.page="shorts";state.activeChat=null;state.shortsMounted=false;state.shortsMuted=!!(state.call||state.gcall);state.shortsBlocked=false;render()}
const reelTab=()=>state.reelTab==="following"?"following":"foryou";
const reelTabsHTML=()=>{const t=reelTab();return `<div class="reel-tabs"><button class="rt-tab ${t==="foryou"?"on":""}" data-t="foryou" onclick="setReelTab('foryou')">For You</button><button class="rt-tab ${t==="following"?"on":""}" data-t="following" onclick="setReelTab('following')">Following</button></div>`};
const paintReelTabs=()=>document.querySelectorAll(".rt-tab").forEach(b=>b.classList.toggle("on",b.dataset.t===reelTab()));
function shortsView(){return `<section class="shorts reels-home"><header class="shorts-head"><button class="round" onclick="leaveShorts()" title="Back">‹</button>${reelTabsHTML()}<button class="round" onclick="openShortUpload()" title="Upload a reel">${ico("plus")}</button></header><div id="reelGrid" class="reel-feed"></div><div id="reelMore" class="reel-more"></div><div id="reelViewer" class="reel-viewer"><div class="rv-top"><button class="round" onclick="closeReelViewer()" title="Back">‹</button></div><div id="shortsScroll" class="shorts-scroll"></div></div></section>`}
const isFollowing=id=>!!(state.following&&state.following.has(id));
async function loadFollowing(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("follows").select("following_id").eq("follower_id",uid());
 if(error){console.warn("follows",error);return}
 state.following=new Set((data||[]).map(r=>r.following_id));state.followingLoaded=true;
}
async function initShorts(){
 const gen=state.reelGen=(state.reelGen||0)+1;
 closeReelViewer();
 if(state.feedObs){state.feedObs.disconnect();state.feedObs=null}
 state.feedScroll=0;
 state.shortsList=[];state.shortsEnd=false;state.shortsLoading=false;state.shortsCursor=null;
 const grid=document.getElementById("reelGrid");if(!grid)return;
 grid.innerHTML=`<div class="reel-empty">Loading reels…</div>`;
 await loadFollowing();loadSaved();
 if(gen!==state.reelGen)return;
 await loadMoreShorts(true);
 setupGridObserver();
}
const reelCard=r=>{
 const name=r.full_name||r.username||"NTalk",f=isFollowing(r.user_id),liked=!!r.liked;
 const head=r.user_id!==uid()?`<button class="ig-btn rf-follow ${f?"on":""}" data-fuid="${r.user_id}" onclick="toggleFollow('${r.user_id}')">${f?"Following":"Follow"}</button>`:`<button class="rf-del" onclick="deleteShort('${r.id}')" title="Delete">${ico("trash")}</button>`;
 return `<article class="rf-card" data-sid="${r.id}"><header class="rf-head"><span class="su-link" onclick="openIgProfile('${r.user_id}')">${avatarBox(name,r.avatar_url,"sm")}<b>${esc(name)}</b></span>${head}</header><div class="rf-media"><video class="short-video rf-video" src="${esc(r._url||"")}" loop playsinline muted preload="metadata" onclick="openReelViewer('${r.id}')" onerror="shortVideoError('${r.id}')"></video><button class="short-sound rf-sound" onclick="toggleShortSound()">${ico(shortsSilent()?"mute":"speaker")}</button></div><div class="rf-actions"><button id="fl-${r.id}" class="${liked?"liked":""}" onclick="likeShort('${r.id}')">${ico("heart",liked)}<span>${r.likes||0}</span></button><button onclick="openShortComments('${r.id}')">${ico("comment")}<span id="fc-${r.id}">${r.comments||0}</span></button><button onclick="openReelShare('${r.id}')">${ico("send")}</button><button class="sv" data-sv="${r.id}" onclick="toggleSaveShort('${r.id}')">${ico("bookmark",isSaved(r.id))}</button></div>${r.caption?`<p class="rf-cap"><b>${esc(name)}</b> ${hashHtml(esc(r.caption))}</p>`:""}</article>`;
};
function setupFeedObserver(){
 const root=document.querySelector(".reels-home");if(!root)return;
 if(!state.feedObs){
  state.feedObs=new IntersectionObserver(es=>{es.forEach(e=>{
   const v=e.target.querySelector("video");if(!v)return;
   if(state.reelMode==="viewer"){v.pause();return}
   if(e.isIntersecting&&e.intersectionRatio>=.6)playShort(v);else v.pause();
  })},{root,threshold:[0,.6]});
 }
 document.querySelectorAll(".rf-card .rf-media").forEach(el=>{if(!el._fobs){el._fobs=true;state.feedObs.observe(el)}});
}
function setupGridObserver(){
 const root=document.querySelector(".reels-home"),sen=document.getElementById("reelMore");if(!root||!sen)return;
 if(state.gridObs)state.gridObs.disconnect();
 state.gridObs=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting))loadMoreShorts()},{root,rootMargin:"600px"});
 state.gridObs.observe(sen);
}
function reelFill(){
 const sen=document.getElementById("reelMore"),root=document.querySelector(".reels-home");
 if(!sen||!root||state.shortsEnd||state.shortsLoading||state.page!=="shorts")return;
 if(sen.getBoundingClientRect().top<root.getBoundingClientRect().bottom+500)loadMoreShorts();
}
function openReelViewer(id){
 const v=document.getElementById("reelViewer"),box=document.getElementById("shortsScroll");if(!v||!box)return;
 const idx=(state.shortsList||[]).findIndex(r=>r.id===id);if(idx<0)return;
 if(state.shortsObs){state.shortsObs.disconnect();state.shortsObs=null}
 box.innerHTML=state.shortsList.map(shortItem).join("");
 pauseShorts();
 const pg=document.querySelector(".reels-home");if(pg){state.feedScroll=pg.scrollTop;pg.scrollTop=0;pg.classList.add("rv-open")}
 v.classList.add("show");state.reelMode="viewer";
 box.scrollTop=idx*box.clientHeight;
 setupShortsObserver();
 syncNav();
}
function closeReelViewer(){
 const v=document.getElementById("reelViewer"),was=!!(v&&v.classList.contains("show"));
 pauseShorts();
 if(state.shortsObs){state.shortsObs.disconnect();state.shortsObs=null}
 const box=document.getElementById("shortsScroll");if(box)box.innerHTML="";
 if(v)v.classList.remove("show");
 {const pg=document.querySelector(".reels-home");if(pg&&pg.classList.contains("rv-open")){pg.classList.remove("rv-open");pg.scrollTop=state.feedScroll||0}}
 state.reelMode="grid";
 if(was)syncNav();
}
function setReelTab(t){
 if(reelTab()===t)return;
 state.reelTab=t;paintReelTabs();
 pauseShorts();initShorts();
}
async function fetchReelRow(id){
 try{
  const {data:s0}=await sb.from("shorts").select("id,user_id,video_path,caption,created_at").eq("id",id).maybeSingle();
  if(!s0)return null;
  const [pr,lk,cm,me]=await Promise.all([
   sb.from("profiles").select("full_name,display_name,username,avatar_url").eq("id",s0.user_id).maybeSingle(),
   sb.from("short_likes").select("short_id",{count:"exact",head:true}).eq("short_id",id),
   sb.from("short_comments").select("id",{count:"exact",head:true}).eq("short_id",id),
   sb.from("short_likes").select("short_id").eq("short_id",id).eq("user_id",uid()).maybeSingle()]);
  const p=pr.data||{};
  return {...s0,full_name:p.display_name||p.full_name||null,username:p.username||"user",avatar_url:p.avatar_url||null,likes:lk.count||0,comments:cm.count||0,liked:!!me.data};
 }catch(e){console.warn("reel",e);return null}
}
async function loadMoreShorts(first=false){
 if(state.shortsLoading||state.shortsEnd||!hasSupabase)return;
 const gen=state.reelGen,fol=reelTab()==="following",size=fol?30:8;
 state.shortsLoading=true;
 let rows=[],cursor=state.shortsCursor||null,error=null,done=false,guard=0;
 while(!done&&guard++<10){
  const {data,error:e}=await sb.rpc("shorts_feed",{p_limit:size,p_before:cursor});
  if(gen!==state.reelGen)return;
  if(e){error=e;break}
  const batch=data||[];
  if(batch.length<size)state.shortsEnd=true;
  if(batch.length)cursor=batch[batch.length-1].created_at;
  rows=rows.concat(fol?batch.filter(r=>isFollowing(r.user_id)):batch);
  if(!fol||rows.length>=8||state.shortsEnd)done=true;
 }
 state.shortsCursor=cursor;
 state.shortsLoading=false;
 const grid=document.getElementById("reelGrid");if(!grid||state.page!=="shorts")return;
 if(error){if(first)grid.innerHTML=`<div class="reel-empty">Could not load reels.<br><small>${esc(error.message)}</small></div>`;return}
 let autoOpen=null;
 if(first&&state.reelFocus&&!fol){
  const fid=state.reelFocus;state.reelFocus=null;autoOpen=fid;
  const fr=await fetchReelRow(fid);
  if(gen!==state.reelGen)return;
  if(fr){rows=rows.filter(r=>r.id!==fid);rows.unshift(fr)}
 }
 await Promise.all(rows.map(async r=>{r._url=await signedUrl(r.video_path)}));
 if(gen!==state.reelGen)return;
 if(first)grid.innerHTML="";
 if(first&&!rows.length){grid.innerHTML=fol?`<div class="reel-empty">No reels from people you follow yet.<br>Follow people from the For You tab.</div>`:`<div class="reel-empty">No reels yet.<br>Tap + to upload the first one.</div>`;return}
 const box=document.getElementById("shortsScroll"),inViewer=state.reelMode==="viewer"&&box;
 rows.forEach(r=>{state.shortsList.push(r);grid.insertAdjacentHTML("beforeend",reelCard(r));if(inViewer)box.insertAdjacentHTML("beforeend",shortItem(r))});
 if(inViewer)setupShortsObserver();
 setupFeedObserver();
 if(autoOpen)openReelViewer(autoOpen);
 setTimeout(reelFill,60);
}
/* ---- follow ---- */
const REQUIRE_FOLLOW_TO_MESSAGE=true;
const msgLocked=c=>REQUIRE_FOLLOW_TO_MESSAGE&&!!c&&!c.is_group&&!!c.user_id&&!!state.followingLoaded&&!isFollowing(c.user_id);
function paintFollow(id){document.querySelectorAll(`[data-fuid="${id}"]`).forEach(b=>{const f=isFollowing(id);b.classList.toggle("on",f);b.textContent=f?"Following":"Follow"})}
function chatRefresh(id){const c=state.chats[state.activeChat];if(c&&!c.is_group&&c.user_id===id&&state.page==="chats")render()}
async function toggleFollow(id){
 if(!id||id===uid())return;
 if(!state.following)state.following=new Set();
 const want=!state.following.has(id);
 if(want)state.following.add(id);else state.following.delete(id);
 paintFollow(id);state.followStatsAt=0;chatRefresh(id);
 const {error}=want?await sb.from("follows").insert({follower_id:uid(),following_id:id}):await sb.from("follows").delete().eq("follower_id",uid()).eq("following_id",id);
 if(error&&error.code!=="23505"){
  if(want)state.following.delete(id);else state.following.add(id);
  paintFollow(id);chatRefresh(id);console.warn(error);alert("Could not update follow: "+error.message);return;
 }
 afterFollowChange();
}
async function afterFollowChange(){
 if(document.getElementById("igPage")&&state.igUser){const st=await igLoadCounts(state.igUser);paintStats("igo-",st)}
 if(state.page==="profile")loadFollowStats();
}
/* ---- instagram-style profile + follow pages ---- */
async function igLoadCounts(id){
 const [a,b,c]=await Promise.all([
  sb.from("shorts").select("id",{count:"exact",head:true}).eq("user_id",id),
  sb.from("follows").select("follower_id",{count:"exact",head:true}).eq("following_id",id),
  sb.from("follows").select("following_id",{count:"exact",head:true}).eq("follower_id",id)]);
 return {reels:a.count||0,followers:b.count||0,following:c.count||0,err:!!(a.error&&b.error&&c.error)};
}
async function igLoadGrid(id){
 let rows;
 const {data,error}=await sb.from("shorts").select("id,user_id,video_path,created_at").eq("user_id",id).order("created_at",{ascending:false}).limit(60);
 if(!error)rows=data||[];
 else{
  rows=[];let cur=null;
  for(let i=0;i<5;i++){
   const {data:d,error:e}=await sb.rpc("shorts_feed",{p_limit:30,p_before:cur});
   if(e||!d||!d.length)break;
   cur=d[d.length-1].created_at;rows=rows.concat(d.filter(r=>r.user_id===id));
   if(d.length<30)break;
  }
 }
 await Promise.all(rows.map(async r=>{r._url=await signedUrl(r.video_path)}));
 return rows;
}
const igTile=r=>`<div class="rg-tile" onclick="igOpenReel('${r.id}')"><video src="${esc(r._url||"")}#t=0.1" muted playsinline preload="metadata"></video><span class="rg-play">${ico("film")}</span></div>`;
const igGridHTML=rows=>rows.length?`<div class="reel-grid ig-grid">${rows.map(igTile).join("")}</div>`:`<div class="reel-empty">No reels yet</div>`;
function igOpenReel(id){closeIgAll();openReelById(id)}
const igStatsHTML=(pre,id,st)=>`<div class="ig-stats"><div><b id="${pre}reels">${st?st.reels:"–"}</b><span>Reels</span></div><div onclick="openFollowPage('${id}','followers')"><b id="${pre}followers">${st?st.followers:"–"}</b><span>Followers</span></div><div onclick="openFollowPage('${id}','following')"><b id="${pre}following">${st?st.following:"–"}</b><span>Following</span></div></div>`;
function paintStats(pre,st){if(!st)return;["reels","followers","following"].forEach(k=>{const e=document.getElementById(pre+k);if(e)e.textContent=st[k]})}
async function loadFollowStats(){
 if(!hasSupabase||!uid())return;
 paintStats("igs-",state.followStats);
 if(Date.now()-(state.followStatsAt||0)<30000)return;
 state.followStatsAt=Date.now();
 const st=await igLoadCounts(uid());
 if(st.err){state.followStatsAt=0;return}
 state.followStats=st;paintStats("igs-",st);
}
async function loadProfileGrid(){
 if(state.pfTab==="settings"||!hasSupabase||!uid())return;
 const el=document.getElementById("pfGrid");if(!el)return;
 if(state.pfGridAt&&Date.now()-state.pfGridAt<60000)return;
 state.pfGridAt=Date.now();
 const rows=await igLoadGrid(uid());
 state.pfGridHtml=igGridHTML(rows);
 const e2=document.getElementById("pfGrid");if(e2)e2.innerHTML=state.pfGridHtml;
}
function setPfTab(t){state.pfTab=t;render()}
function profileLink(id){return reelLink("x").replace(/\?reel=x$/,"?profile="+id)}
function shareMyProfile(){
 const u=state.user||{},link=profileLink(uid()),text="Follow "+(u.username||"me")+" on NTalk";
 if(navigator.share){navigator.share({title:"NTalk",text,url:link}).catch(()=>{});return}
 try{navigator.clipboard.writeText(link);showToast("Profile","Link copied","")}catch{alert(link)}
}
function closeIgPage(){
 document.getElementById("igPage")?.remove();state.igUser=null;
 const v=state.igResume;state.igResume=null;
 if(v&&v.isConnected&&state.page==="shorts"&&state.reelMode==="viewer"&&!document.getElementById("fpPage"))playShort(v);
}
function closeFollowPage(){document.getElementById("fpPage")?.remove();state.fpUser=null}
function closeIgAll(){closeFollowPage();document.getElementById("igPage")?.remove();state.igUser=null;state.igResume=null}
function topIgLayer(){
 const a=document.getElementById("fpPage"),b=document.getElementById("igPage");
 if(a&&b)return (a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)?"ig":"fp";
 return a?"fp":b?"ig":null;
}
function igMessage(id){
 if(msgLocked({user_id:id})){showToast("Follow first","Follow this person to send messages","");return}
 closeIgAll();closeReelViewer();startChatWith(id);
}
async function openIgProfile(id){
 if(!id)return;
 if(id===uid()){closeIgAll();closeReelViewer();pauseShorts();state.pfTab="reels";state.page="profile";state.activeChat=null;state.shortsMounted=false;render();return}
 document.getElementById("igPage")?.remove();
 let p=(state.people||[]).find(x=>x.id===id);
 if(!p){const {data}=await sb.from("profiles").select("*").eq("id",id).maybeSingle();p=data?{...data,display_name:data.display_name||data.full_name||data.username}:null}
 if(!p)return alert("Profile not found");
 state.igUser=id;
 const pv=[...document.querySelectorAll(".short-video")].find(v=>!v.paused);if(pv)state.igResume=pv;
 pauseShorts();
 const name=p.display_name||p.full_name||p.username||"User";
 const photo=p.avatar_url?`<img src="${esc(p.avatar_url)}" alt="">`:esc(avatarName(name));
 const fol=isFollowing(id);
 document.body.insertAdjacentHTML("beforeend",`<div id="igPage" class="igp"><header class="cp-head"><button class="cp-back" onclick="closeIgPage()" aria-label="Back">‹</button><b>${esc(p.username||name)}</b></header><div class="igp-body"><div class="ig-head"><div class="pf-photo ig-photo">${photo}</div>${igStatsHTML("igo-",id,null)}</div><div class="ig-name">${esc(name)}</div><div class="ig-actions"><button class="ig-btn ${fol?"on":""}" data-fuid="${id}" onclick="toggleFollow('${id}')">${fol?"Following":"Follow"}</button><button class="ig-btn ig-msg" onclick="igMessage('${id}')">Message</button></div><div class="ig-tabs"><button class="on">${ico("film")}</button></div><div id="igoGrid"><div class="reel-empty">Loading…</div></div></div></div>`);
 const [st,rows]=await Promise.all([igLoadCounts(id),igLoadGrid(id)]);
 if(state.igUser!==id||!document.getElementById("igPage"))return;
 paintStats("igo-",st);
 const g=document.getElementById("igoGrid");if(g)g.innerHTML=igGridHTML(rows);
}
async function openFollowPage(id,tab){
 document.getElementById("fpPage")?.remove();
 state.fpUser=id;state.fpTab=tab||"followers";
 const own=id===uid(),pr=own?null:(state.people||[]).find(x=>x.id===id);
 const uname=own?(state.user.username||""):("@"+((pr&&pr.username)||""));
 const T=(k,l)=>`<button id="fp-${k}" onclick="setFpTab('${k}')">${k==="people"?"":`<b id="fpc-${k}">·</b> `}${l}</button>`;
 document.body.insertAdjacentHTML("beforeend",`<div id="fpPage" class="igp fp"><header class="cp-head"><button class="cp-back" onclick="closeFollowPage()" aria-label="Back">‹</button><b>${esc(uname)}</b></header><div class="ig-tabs fp-tabs">${T("followers","Followers")}${T("following","Following")}${own?T("people","Suggested"):""}</div><div id="fpList" class="fp-list"></div></div>`);
 setFpTab(state.fpTab);
 igLoadCounts(id).then(st=>{if(state.fpUser!==id)return;const a=document.getElementById("fpc-followers"),b=document.getElementById("fpc-following");if(a)a.textContent=st.followers;if(b)b.textContent=st.following});
}
function setFpTab(t){state.fpTab=t;["followers","following","people"].forEach(k=>document.getElementById("fp-"+k)?.classList.toggle("on",k===t));renderFpList()}
async function renderFpList(){
 const id=state.fpUser,tab=state.fpTab,el=document.getElementById("fpList");if(!el)return;
 el.innerHTML=`<div class="reel-empty">Loading…</div>`;
 let ids=[];
 if(tab==="people")ids=(state.people||[]).map(x=>x.id).filter(x=>!isFollowing(x));
 else{
  const q=tab==="followers"?sb.from("follows").select("follower_id").eq("following_id",id):sb.from("follows").select("following_id").eq("follower_id",id);
  const {data,error}=await q;
  if(state.fpTab!==tab||state.fpUser!==id||!document.getElementById("fpList"))return;
  if(error){el.innerHTML=`<div class="reel-empty">${esc(error.message)}<br>Run supabase_reels.sql first.</div>`;return}
  ids=(data||[]).map(r=>tab==="followers"?r.follower_id:r.following_id);
 }
 const byId=new Map((state.people||[]).map(x=>[x.id,x]));
 if(state.user)byId.set(uid(),{id:uid(),display_name:meName(),username:String(state.user.username||"").replace(/^@/,""),avatar_url:state.user.avatar_url});
 const rows=ids.map(x=>byId.get(x)).filter(Boolean).map(x=>{
  const n=x.display_name||x.full_name||x.username||"User",me=x.id===uid();
  const btn=me?"":`<button class="ig-btn ${isFollowing(x.id)?"on":""}" data-fuid="${x.id}" onclick="event.stopPropagation();toggleFollow('${x.id}')">${isFollowing(x.id)?"Following":"Follow"}</button>`;
  return `<div class="fp-row" onclick="openIgProfile('${x.id}')">${avatarBox(n,x.avatar_url,"sm")}<span class="grow"><b>${esc(x.username||n)}</b><small>${esc(n)}</small></span>${btn}</div>`;
 }).join("");
 el.innerHTML=rows||`<div class="reel-empty">${tab==="followers"?"No followers yet":tab==="following"?"Not following anyone yet":"No suggestions"}</div>`;
}
/* ---- share ---- */
function reelLink(id){
 const web=/^https?:$/.test(location.protocol)&&location.hostname!=="localhost"&&location.hostname!=="127.0.0.1";
 return (web?location.origin+location.pathname:"https://naveendondla4-dot.github.io/Ntalk5/")+"?reel="+id;
}
function reelShareText(r){
 const name=r.full_name||r.username||"NTalk";
 return `🎬 Reel by ${name}${r.caption?": "+String(r.caption).slice(0,60):""}\n${reelLink(r.id)}`;
}
const reelPrev=t=>isPoll(t)?"📊 Poll":(typeof t==="string"&&/[?&]reel=[0-9a-fA-F-]{36}/.test(t))?"🎬 Reel":t;
function openReelById(id){
 state.reelFocus=id;state.reelTab="foryou";state.activeChat=null;closeIgAll();
 if(state.page==="shorts"&&state.shortsMounted){paintReelTabs();initShorts()}
 else openShorts();
}
function openReelShare(id){
 const r=(state.shortsList||[]).find(x=>x.id===id);if(!r)return;
 closeModal();
 const rows=(state.chats||[]).map((c,i)=>isSecret(c.id)?"":`<div class="pick-row"><span class="grow"><b>${esc(c.name||"Chat")}</b></span><button class="m-ok" id="rsb-${i}" onclick="sendReelToChat('${id}',${i})">Send</button></div>`).join("")||`<div class="empty-small">No chats yet.</div>`;
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Share reel</h3><div class="pick-list">${rows}</div><div class="modal-actions"><button class="m-cancel" onclick="copyReelLink('${id}')">Copy link</button>${navigator.share?`<button class="m-cancel" onclick="nativeShareReel('${id}')">More…</button>`:""}<button class="m-ok" onclick="closeModal()">Done</button></div></div></div>`);
}
async function sendReelToChat(id,idx){
 const c=state.chats[idx],r=(state.shortsList||[]).find(x=>x.id===id);if(!c||!r)return;
 if(msgLocked(c)){showToast("Follow first","Follow "+c.name+" to send messages","");return}
 const btn=document.getElementById("rsb-"+idx);if(btn){btn.disabled=true;btn.textContent="Sending…"}
 const {data,error}=await sb.from("messages").insert({chat_id:c.id,sender_id:uid(),receiver_id:c.is_group?null:c.user_id,content:reelShareText(r),message_type:"text"}).select().single();
 if(error){if(btn){btn.disabled=false;btn.textContent="Send"}return alert(error.message)}
 c.msg="🎬 Reel";c.time=data.created_at;c.hasMsg=true;
 if(btn)btn.textContent="Sent ✓";
 pushNotify({type:"message",message_id:data.id});
}
async function copyReelLink(id){
 const t=reelLink(id);
 try{await navigator.clipboard.writeText(t)}catch{const x=document.createElement("textarea");x.value=t;document.body.appendChild(x);x.select();try{document.execCommand("copy")}catch{}x.remove()}
 showToast("Reels","Link copied","");
}
function nativeShareReel(id){
 const r=(state.shortsList||[]).find(x=>x.id===id);if(!r)return;
 navigator.share({title:"NTalk Reel",text:reelShareText(r).split("\n")[0],url:reelLink(id)}).catch(()=>{});
}
function shortItem(r){
 const name=r.full_name||r.username;
 return `<div class="short" data-sid="${r.id}"><video class="short-video" src="${esc(r._url||"")}" loop playsinline preload="metadata" onclick="toggleShortPlay(this)" onerror="shortVideoError('${r.id}')"></video><div class="short-shade"></div><div class="short-info"><div class="short-user"><span class="su-link" onclick="openIgProfile('${r.user_id}')">${avatarBox(name,r.avatar_url,"sm")}<b>${esc(name)}</b></span>${r.user_id!==uid()?`<button class="reel-follow ${isFollowing(r.user_id)?"on":""}" data-fuid="${r.user_id}" onclick="toggleFollow('${r.user_id}')">${isFollowing(r.user_id)?"Following":"Follow"}</button>`:""}</div>${r.caption?`<p>${hashHtml(esc(r.caption))}</p>`:""}</div><div class="short-actions"><button id="sl-${r.id}" class="${r.liked?"liked":""}" onclick="likeShort('${r.id}')">${ico("heart",!!r.liked)}<span>${r.likes}</span></button><button onclick="openShortComments('${r.id}')">${ico("comment")}<span id="sc-${r.id}">${r.comments}</span></button><button onclick="openReelShare('${r.id}')">${ico("send")}<span>Share</span></button><button class="sv" data-sv="${r.id}" onclick="toggleSaveShort('${r.id}')">${ico("bookmark",isSaved(r.id))}<span>Save</span></button><button class="short-sound" onclick="toggleShortSound()">${ico(shortsSilent()?"mute":"speaker")}</button>${r.user_id===uid()?`<button onclick="deleteShort('${r.id}')">${ico("trash")}</button>`:""}</div></div>`;
}
function setupShortsObserver(){
 const box=document.getElementById("shortsScroll");if(!box)return;
 if(!state.shortsObs){
  state.shortsObs=new IntersectionObserver(es=>{
   es.forEach(e=>{
    const v=e.target.querySelector("video");if(!v)return;
    if(e.isIntersecting&&e.intersectionRatio>=.7){
     playShort(v);
     const items=[...box.children];if(items.indexOf(e.target)>=items.length-3)loadMoreShorts();
    }else v.pause();
   });
  },{root:box,threshold:[0,.7]});
 }
 box.querySelectorAll(".short").forEach(el=>{if(!el._obs){el._obs=true;state.shortsObs.observe(el)}});
}
const shortsSilent=()=>shortsMuted()||!!state.shortsBlocked;
function paintShortSound(){document.querySelectorAll(".short-sound").forEach(b=>{b.innerHTML=ico(shortsSilent()?"mute":"speaker")})}
function playShort(v){
 v.muted=shortsMuted();v.volume=1;
 const p=v.play();if(!p||!p.catch)return;
 p.then(()=>{if(!v.muted&&state.shortsBlocked){state.shortsBlocked=false;paintShortSound()}}).catch(err=>{
  // only when the browser blocks sound: play muted, the next tap turns sound on
  if(!err||err.name!=="NotAllowedError"||v.muted)return;
  state.shortsBlocked=true;v.muted=true;paintShortSound();
  const q=v.play();if(q&&q.catch)q.catch(()=>{});
 });
}
function pauseShorts(){document.querySelectorAll(".short-video").forEach(v=>v.pause())}
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){state.shortsResume=[...document.querySelectorAll(".short-video")].find(v=>!v.paused)||null;pauseShorts()}
 else{const v=state.shortsResume;state.shortsResume=null;if(v&&v.isConnected&&!state.call&&!state.gcall&&!state.ginvite)playShort(v)}
});
function toggleShortPlay(v){
 if(state.shortsBlocked&&!shortsMuted()){state.shortsBlocked=false;v.muted=false;paintShortSound();if(v.paused)playShort(v);return}
 if(v.paused)playShort(v);else v.pause()
}
function toggleShortSound(){
 state.shortsMuted=!shortsSilent();
 state.shortsBlocked=false;
 document.querySelectorAll(".short-video").forEach(v=>{v.muted=state.shortsMuted;v.volume=1;if(!state.shortsMuted&&v.paused&&v.isConnected&&state.reelMode==="viewer"&&v.closest(".short")&&v.dataset.manual!=="1")playShort(v)});
 paintShortSound();
}
function paintLike(r){["sl-","fl-"].forEach(pre=>{const b=document.getElementById(pre+r.id);if(b){b.classList.toggle("liked",!!r.liked);b.innerHTML=`${ico("heart",!!r.liked)}<span>${r.likes}</span>`}})}
async function likeShort(id){
 const r=(state.shortsList||[]).find(x=>x.id===id);if(!r)return;
 const want=!r.liked;r.liked=want;r.likes=Math.max(0,Number(r.likes)+(want?1:-1));paintLike(r);
 const q=want?sb.from("short_likes").insert({short_id:id,user_id:uid()}):sb.from("short_likes").delete().eq("short_id",id).eq("user_id",uid());
 const {error}=await q;
 if(error){r.liked=!want;r.likes=Math.max(0,Number(r.likes)+(want?-1:1));paintLike(r);console.warn(error)}
}
async function openShortComments(id){
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Comments</h3><div id="cmList" class="pick-list"><div class="empty-small">Loading…</div></div><div class="cm-row"><input id="cmIn" class="m-input" maxlength="300" placeholder="Add a comment..." autocomplete="off"><button class="m-ok" onclick="postShortComment('${id}')">Send</button></div></div></div>`);
 await refreshComments(id);
}
async function refreshComments(id){
 const {data,error}=await sb.rpc("short_comments_list",{p_short:id});
 const el=document.getElementById("cmList");if(!el)return;
 if(error){el.innerHTML=`<div class="empty-small">${esc(error.message)}</div>`;return}
 const r=(state.shortsList||[]).find(x=>x.id===id),owner=r&&r.user_id===uid();
 el.innerHTML=(data||[]).map(c=>`<div class="pick-row">${avatarBox(c.full_name||c.username,c.avatar_url,"sm")}<span class="grow"><b>${esc(c.full_name||c.username)}</b><br>${esc(c.body)}</span>${(c.user_id===uid()||owner)?`<button class="m-danger" onclick="deleteShortComment('${c.id}','${id}')">✕</button>`:""}</div>`).join("")||`<div class="empty-small">No comments yet. Be the first.</div>`;
 if(r){r.comments=(data||[]).length;["sc-","fc-"].forEach(pre=>{const n=document.getElementById(pre+id);if(n)n.textContent=r.comments})}
 el.scrollTop=el.scrollHeight;
}
async function postShortComment(id){
 const inp=document.getElementById("cmIn"),body=(inp?.value||"").trim();if(!body)return;
 inp.value="";
 const {error}=await sb.from("short_comments").insert({short_id:id,user_id:uid(),body});
 if(error)return alert(error.message);
 await refreshComments(id);
}
async function deleteShortComment(cid,id){
 const {error}=await sb.from("short_comments").delete().eq("id",cid);
 if(error)return alert(error.message);
 await refreshComments(id);
}
async function deleteShort(id){
 const r=(state.shortsList||[]).find(x=>x.id===id);if(!r||r.user_id!==uid())return;
 if(!confirm("Delete this reel?"))return;
 const {error}=await sb.from("shorts").delete().eq("id",id);
 if(error)return alert(error.message);
 sb.storage.from("ntalk-media").remove([r.video_path]).then(()=>{},()=>{});
 document.querySelector(`.short[data-sid="${id}"]`)?.remove();document.querySelector(`.rf-card[data-sid="${id}"]`)?.remove();state.pfGridAt=0;
 state.shortsList=state.shortsList.filter(x=>x.id!==id);
 if(!state.shortsList.length)initShorts();
}
async function shortVideoError(id){
 const r=(state.shortsList||[]).find(x=>x.id===id);if(!r||r._retried)return;
 r._retried=true;const u=await signedUrl(r.video_path);
 const v=document.querySelector(`.short[data-sid="${id}"] video, .rf-card[data-sid="${id}"] video`);if(v&&u){v.src=u;v.load()}
}
function openShortUpload(){
 closeModal();state.shUp=null;
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeShortUpload()"><div class="modal"><h3>New reel</h3><label class="st-big">${ico("film")}<span id="shFileName">Choose a video</span><input type="file" accept="video/*" hidden onchange="stageShort(this.files[0])"></label><video id="shPrev" class="st-preview" controls playsinline style="display:none"></video><input id="shCap" class="m-input" maxlength="150" placeholder="Write a caption..."><p id="shStatus" class="muted" style="display:none"></p><p class="muted">Up to 2 minutes and 50 MB.</p><div class="modal-actions"><button class="m-cancel" onclick="closeShortUpload()">Cancel</button><button id="shPost" class="m-ok" onclick="postShort()">Post</button></div></div></div>`);
}
function closeShortUpload(){if(state.shUp&&state.shUp.url)URL.revokeObjectURL(state.shUp.url);state.shUp=null;closeModal()}
function setShStatus(msg,isErr){const el=document.getElementById("shStatus");if(!el)return;el.textContent=msg||"";el.style.display=msg?"block":"none";el.style.color=isErr?"var(--danger)":"var(--muted)"}
function videoMimeOf(file){
 if(file.type&&file.type.startsWith("video/"))return file.type;
 const ext=(file.name.split(".").pop()||"").toLowerCase();
 return {mp4:"video/mp4",m4v:"video/mp4",mov:"video/quicktime",webm:"video/webm","3gp":"video/3gpp",mkv:"video/x-matroska"}[ext]||"";
}
async function stageShort(file){
 if(!file)return;
 const mime=videoMimeOf(file);
 if(!mime)return setShStatus("This file is not a video. Choose a video file.",true);
 if(file.size>50*1024*1024)return setShStatus("This video is larger than 50 MB. Choose a smaller or shorter video.",true);
 setShStatus("Reading video…");
 let duration=0,note="Ready. Tap Post.";
 try{
  const m=await videoMeta(file);
  duration=m.duration;
  if(duration>121)return setShStatus("Reels can be up to 2 minutes. This one is "+Math.round(duration)+" s.",true);
 }catch(e){note="Preview not available on this phone, but you can still tap Post."}
 if(state.shUp&&state.shUp.url)URL.revokeObjectURL(state.shUp.url);
 const url=URL.createObjectURL(file);
 state.shUp={file,url,duration,mime};
 const pv=document.getElementById("shPrev");if(pv){pv.src=url;pv.style.display="block"}
 const fn=document.getElementById("shFileName");if(fn)fn.textContent=file.name;
 setShStatus(note);
}
async function postShort(){
 const u=state.shUp;
 if(!u)return setShStatus("Choose a video first.",true);
 const btn=document.getElementById("shPost");
 const reset=()=>{if(btn){btn.disabled=false;btn.textContent="Post"}};
 if(btn){btn.disabled=true;btn.textContent="Posting…"}
 try{
  const ext=(u.file.name.split(".").pop()||"mp4").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,5)||"mp4";
  const path=`${uid()}/short-${crypto.randomUUID()}.${ext}`;
  setShStatus("Uploading video… please wait, do not close the app.");
  const up=await sb.storage.from("ntalk-media").upload(path,u.file,{contentType:u.mime,upsert:false});
  if(up.error)throw new Error("Upload failed: "+up.error.message);
  setShStatus("Saving reel…");
  const caption=(document.getElementById("shCap")?.value||"").trim()||null;
  const {error}=await sb.from("shorts").insert({user_id:uid(),video_path:path,caption});
  if(error){sb.storage.from("ntalk-media").remove([path]).then(()=>{},()=>{});throw new Error("Save failed: "+error.message)}
  closeShortUpload();state.pfGridAt=0;state.followStatsAt=0;
  showToast("Reels","Posted","");
  initShorts();
 }catch(e){reset();setShStatus(e.message||String(e),true)}
}
const EYE_ON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 7.6A16.6 16.6 0 0 0 2 12s3.6 6 10 6a9.7 9.7 0 0 0 4-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
function addPwToggles(){
 document.querySelectorAll('input[type="password"]:not([data-pw])').forEach(inp=>{
  inp.dataset.pw="1";
  const w=document.createElement("span");w.className="pw-wrap";
  inp.parentNode.insertBefore(w,inp);w.appendChild(inp);
  const b=document.createElement("button");b.type="button";b.className="pw-eye";
  b.setAttribute("aria-label","Show password");b.innerHTML=EYE_ON;
  b.onclick=()=>{
   const show=inp.type==="password";
   inp.type=show?"text":"password";
   b.innerHTML=show?EYE_OFF:EYE_ON;
   b.setAttribute("aria-label",show?"Hide password":"Show password");
  };
  w.appendChild(b);
 });
}
function setupPwToggles(){
 addPwToggles();
 new MutationObserver(()=>addPwToggles()).observe(document.body,{childList:true,subtree:true});
}

/* =====================  NOTES (text + song, 24 h)  ===================== */
const noteText=n=>(n.audio_path?"♪ ":"")+(n.body||n.audio_title||"Song");
function noteBubble(userId,extra=""){
 const n=state.notes&&state.notes.get(userId);if(!n)return "";
 return `<span class="note-bub ${extra}" onclick="event.stopPropagation();showNote('${userId}')">${esc(noteText(n))}</span>`;
}
async function loadNotes(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("notes").select("*").gt("expires_at",new Date().toISOString());
 if(error){console.warn("notes",error);return}
 state.notes=new Map((data||[]).map(n=>[n.user_id,n]));
}
async function cleanupMyNote(){
 if(!hasSupabase||!uid())return;
 try{
  const {data}=await sb.from("notes").select("audio_path").eq("user_id",uid()).lte("expires_at",new Date().toISOString());
  if(!data||!data.length)return;
  if(data[0].audio_path)await sb.storage.from("ntalk-media").remove([data[0].audio_path]);
  await sb.from("notes").delete().eq("user_id",uid());
 }catch(e){console.warn("note cleanup",e)}
}
function audioMeta(file){
 return new Promise((res,rej)=>{
  const a=document.createElement("audio"),u=URL.createObjectURL(file);a.preload="metadata";
  a.onloadedmetadata=()=>{const d=a.duration;URL.revokeObjectURL(u);res({duration:isFinite(d)?d:0})};
  a.onerror=()=>{URL.revokeObjectURL(u);rej(new Error("This audio format cannot be read by the browser."))};
  a.src=u;
 });
}
async function showNote(userId){
 const n=state.notes&&state.notes.get(userId);if(!n)return;
 const mine=userId===uid();
 const p=mine?{display_name:meName(),avatar_url:state.user?.avatar_url}:(state.people.find(x=>x.id===userId)||{});
 const name=mine?"Your note":(nickOf(userId)||p.display_name||p.username||"Note");
 let url="";if(n.audio_path)url=(await signedUrl(n.audio_path))||"";
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal note-modal">${avatarBox(p.display_name||name,p.avatar_url)}<h3 class="pc-name">${esc(name)}</h3>${n.body?`<div class="note-big">${esc(n.body)}</div>`:""}${n.audio_path?`<div class="note-song">♪ ${esc(n.audio_title||"Song")}</div>${url?`<audio controls autoplay src="${esc(url)}"></audio>`:`<p class="pc-sub">Could not load the song.</p>`}`:""}<p class="pc-sub">${esc(timeAgo(n.created_at))}</p><div class="modal-actions">${mine?`<button class="m-danger" onclick="deleteNote()">Delete</button><button class="m-cancel" onclick="openNoteComposer()">Edit</button>`:""}<button class="m-ok" onclick="closeModal()">Close</button></div></div></div>`);
}
function openNoteComposer(){
 closeModal();
 const cur=state.notes&&state.notes.get(uid());
 state.noteDraft={file:null,removeAudio:false};
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>${cur?"Edit note":"New note"}</h3><input id="noteText" class="m-input" maxlength="60" placeholder="Share a thought..." value="${esc(cur?.body||"")}"><label class="st-big">${ico("music")}<span id="noteFileName">${cur&&cur.audio_path?esc("♪ "+(cur.audio_title||"Song")+" (tap to change)"):"Add a song (up to 2 min, 5 MB)"}</span><input type="file" accept="audio/*" hidden onchange="stageNoteAudio(this.files[0])"></label>${cur&&cur.audio_path?`<button id="noteRmSong" class="m-danger" onclick="removeNoteSong()">Remove song</button>`:""}<audio id="notePrev" controls style="display:none;width:100%"></audio><p class="muted">Your note stays for 24 hours. Only people you chat with can see it.</p><div class="modal-actions"><button class="m-cancel" onclick="closeModal()">Cancel</button><button id="notePost" class="m-ok" onclick="postNote()">Share</button></div></div></div>`);
}
async function stageNoteAudio(file){
 if(!file)return;
 if(!file.type.startsWith("audio/"))return alert("Please choose an audio file (mp3, m4a, wav...).");
 if(file.size>5*1024*1024)return alert("This song is larger than 5 MB. Choose a shorter clip.");
 try{
  const m=await audioMeta(file);
  if(m.duration>121)return alert("The song clip can be up to 2 minutes.");
  state.noteDraft={file,removeAudio:false};
  const pv=document.getElementById("notePrev");
  if(pv){if(pv.dataset.u)URL.revokeObjectURL(pv.dataset.u);const u=URL.createObjectURL(file);pv.dataset.u=u;pv.src=u;pv.style.display="block"}
  const fn=document.getElementById("noteFileName");if(fn)fn.textContent="♪ "+file.name;
 }catch(e){alert(e.message)}
}
function removeNoteSong(){
 state.noteDraft={file:null,removeAudio:true};
 const fn=document.getElementById("noteFileName");if(fn)fn.textContent="Add a song (up to 2 min, 5 MB)";
 document.getElementById("noteRmSong")?.remove();
}
async function postNote(){
 const text=(document.getElementById("noteText")?.value||"").trim();
 const d=state.noteDraft||{},cur=state.notes&&state.notes.get(uid());
 let audioPath=cur?cur.audio_path||null:null,audioTitle=cur?cur.audio_title||null:null,newPath=null;
 if(d.removeAudio){audioPath=null;audioTitle=null}
 if(!text&&!audioPath&&!d.file)return alert("Write something or add a song.");
 const btn=document.getElementById("notePost");if(btn){btn.disabled=true;btn.textContent="Sharing…"}
 const reset=()=>{if(btn){btn.disabled=false;btn.textContent="Share"}};
 try{
  if(d.file){
   const ext=(d.file.type.split("/")[1]||"mp3").replace(/[^a-z0-9]/gi,"").slice(0,5)||"mp3";
   newPath=`${uid()}/note-${crypto.randomUUID()}.${ext}`;
   const up=await sb.storage.from("ntalk-media").upload(newPath,d.file,{contentType:d.file.type||"audio/mpeg",upsert:false});
   if(up.error)throw up.error;
   audioPath=newPath;audioTitle=d.file.name.replace(/\.[^.]+$/,"").slice(0,40);
  }
  const {error}=await sb.rpc("set_note",{p_body:text||null,p_audio_path:audioPath,p_audio_title:audioTitle});
  if(error){if(newPath)sb.storage.from("ntalk-media").remove([newPath]).then(()=>{},()=>{});throw error}
  if(cur&&cur.audio_path&&cur.audio_path!==audioPath)sb.storage.from("ntalk-media").remove([cur.audio_path]).then(()=>{},()=>{});
  closeModal();await loadNotes();render();
 }catch(e){reset();alert("Could not share the note: "+(e.message||e)+"\nRun supabase_notes.sql in Supabase first.")}
}
async function deleteNote(){
 const cur=state.notes&&state.notes.get(uid());if(!cur)return;
 if(!confirm("Delete your note?"))return;
 const {error}=await sb.from("notes").delete().eq("user_id",uid());
 if(error)return alert(error.message);
 if(cur.audio_path)sb.storage.from("ntalk-media").remove([cur.audio_path]).then(()=>{},()=>{});
 closeModal();await loadNotes();render();
}
/* =====================  PHONE BACK BUTTON (layers)  ===================== */
const APP_VERSION="2026-12-01-a";
const nav={depth:0,guard:false,busy:false,timer:null,noClickUntil:0,native:false};
function nativeApp(){
 try{const C=window.Capacitor;if(C&&typeof C.isNativePlatform==="function"&&C.isNativePlatform()&&C.Plugins&&C.Plugins.App)return C.Plugins.App}catch{}
 return null;
}
function layerCount(){
 let n=0;
 if(!state.user&&(state.loginStep==="signin"||state.loginStep==="register"))n++;
 if(document.getElementById("mediaView"))n++;
 if(document.getElementById("storyView"))n++;
 if(document.getElementById("modalRoot"))n++;
 if(document.getElementById("memoEditor"))n++;
 if(document.getElementById("reelViewer")&&document.getElementById("reelViewer").classList.contains("show"))n++;
 if(document.getElementById("igPage"))n++;
 if(document.getElementById("fpPage"))n++;
 if(document.getElementById("contactPage"))n++;
 if(callBlocksBack())n++;
 if(state.user&&state.activeChat!==null&&(state.page==="chats"||state.page==="groups"))n++;
 if(state.user&&state.secretOpen)n++;
 if(state.user&&archLayer())n++;
 if(state.user&&state.page!=="chats")n++;
 if(state.user&&state.page==="memos"&&state.memoFrom==="profile")n++;
 return n;
}
function topLayerClose(){
 if(!state.user&&state.loginStep&&state.loginStep!=="home"){state.loginStep="home";render();return true}
 if(document.getElementById("mediaView")){closeMedia();return true}
 if(document.getElementById("storyView")){closeStory();return true}
 if(document.getElementById("modalRoot")){if(secretResolve)secretCancel();else closeModal();return true}
 {const t=topIgLayer();if(t==="fp"){closeFollowPage();return true}if(t==="ig"){closeIgPage();return true}}
 if(document.getElementById("reelViewer")&&document.getElementById("reelViewer").classList.contains("show")){closeReelViewer();return true}
 if(document.getElementById("memoEditor")){closeMemoEditor();return true}
 if(document.getElementById("contactPage")){closeContactPage();return true}
 if(callBlocksBack()){minimizeCall();return true}
 if(state.activeChat!==null&&(state.page==="chats"||state.page==="groups")){state.activeChat=null;state.messages=[];render();return true}
 if(state.secretOpen){state.secretOpen=false;render();return true}
 if(archLayer()){state.archOpen=null;render();return true}
 if(state.page!=="chats"){state.page=(state.page==="memos"&&state.memoFrom==="profile")?"profile":"chats";state.shortsMounted=false;render();return true}
 return false;
}
function ensureGuard(){
 if(nav.native||!state.user||nav.guard)return;
 try{history.pushState({nt:"guard"},"");nav.guard=true}catch(e){console.warn("nav guard",e)}
}
function syncNav(){
 if(nav.native||nav.busy)return;
 const want=layerCount();
 try{
  if(nav.depth<want){
   ensureGuard();
   while(nav.depth<want){history.pushState({nt:nav.depth+1},"");nav.depth++}
  }else if(nav.depth>want){
   const k=nav.depth-want;nav.depth=want;nav.busy=true;
   clearTimeout(nav.timer);nav.timer=setTimeout(()=>{nav.busy=false;syncNav()},900);
   history.go(-k);
  }
 }catch(e){console.warn("nav",e)}
}
function showExitDialog(){
 if(document.getElementById("exitDlg"))return;
 document.body.insertAdjacentHTML("beforeend",`<div id="exitDlg" class="modal-back over-story"><div class="modal"><h3>Exit NTalk?</h3><p class="muted">Press back again or tap Yes to close the app.</p><div class="modal-actions"><button class="m-cancel" onclick="exitNo()">No</button><button class="m-ok" onclick="exitYes()">Yes</button></div></div></div>`);
}
function exitNo(){document.getElementById("exitDlg")?.remove();ensureGuard()}
function exitYes(){document.getElementById("exitDlg")?.remove();const NA=nativeApp();if(NA&&NA.exitApp){NA.exitApp();return}nav.guard=false;history.back();setTimeout(()=>{try{window.close()}catch{}},250)}
function setupBackNav(){
 const NA=nativeApp();
 if(NA&&typeof NA.addListener==="function"){
  nav.native=true;
  NA.addListener("backButton",()=>{
   if(document.getElementById("exitDlg")){NA.exitApp();return}
   if(topLayerClose())return;
   showExitDialog();
  });
  return;
 }
 window.addEventListener("popstate",()=>{
  if(nav.busy){nav.busy=false;clearTimeout(nav.timer);syncNav();return}
  if(nav.depth>0){nav.depth--;topLayerClose();syncNav();return}
  if(nav.guard){nav.guard=false;if(state.user)showExitDialog()}
 });
 document.addEventListener("pointerdown",()=>{if(document.getElementById("exitDlg"))return;ensureGuard()},{passive:true});
 new MutationObserver(()=>syncNav()).observe(document.body,{childList:true});
}
function leaveShorts(){closeReelViewer();state.page="chats";state.shortsMounted=false;render()}
async function forceUpdate(){
 try{
  if("serviceWorker" in navigator){const rs=await navigator.serviceWorker.getRegistrations();await Promise.all(rs.map(r=>r.unregister()))}
  if(window.caches){const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)))}
 }catch(e){console.warn(e)}
 location.reload();
}
function injectCriticalCss(){
 if(document.getElementById("ntCritical"))return;
 const st=document.createElement("style");st.id="ntCritical";
 st.textContent=`
 .st-row{align-items:flex-start}
 .st-row .st-item{padding-top:26px}
 .st-row .st-item .note-bub{position:absolute;top:0;left:50%;transform:translateX(-50%);max-width:84px;z-index:2}
 .st-row .st-item .st-plus{top:62px}
 body.in-chat .sidebar{display:none !important}
 @media(max-width:520px){body.in-chat .main{height:100dvh !important}}
 `;
 document.head.appendChild(st);
}

/* =====================  CHAT OPTIONS (pin, mute, clear, long-press menu)  ===================== */
const prefOf=id=>(state.prefs&&state.prefs.get(id))||{};
async function loadPrefs(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("chat_prefs").select("*").eq("owner_id",uid());
 if(error){console.warn("chat_prefs",error);if(!state.prefs)state.prefs=new Map();return}
 state.prefs=new Map((data||[]).map(r=>[r.chat_id,{pinned:r.pinned,muted:r.muted,cleared_at:r.cleared_at,archived:!!r.archived,wallpaper:r.wallpaper||null}]));
 loadBlocks();
}
async function setPref(chatId,patch){
 const cur=prefOf(chatId);
 const {error}=await sb.from("chat_prefs").upsert({owner_id:uid(),chat_id:chatId,...patch,updated_at:new Date().toISOString()},{onConflict:"owner_id,chat_id"});
 if(error){alert(error.message+"\nRun supabase_new_features.sql in Supabase SQL Editor once.");return false}
 if(!state.prefs)state.prefs=new Map();
 state.prefs.set(chatId,{...cur,...patch});return true;
}
function resortChats(){
 const activeId=state.chats[state.activeChat]?.id;
 state.chats.sort((a,b)=>(prefOf(b.id).pinned?1:0)-(prefOf(a.id).pinned?1:0)||String(b.time||"").localeCompare(String(a.time||"")));
 if(activeId){const k=state.chats.findIndex(c=>c.id===activeId);state.activeChat=k>=0?k:null}
}
async function togglePin(id){closeModal();if(await setPref(id,{pinned:!prefOf(id).pinned})){resortChats();render()}}
async function toggleChatMute(id){closeModal();if(await setPref(id,{muted:!prefOf(id).muted}))render()}
function markChatRead(id){closeModal();const c=state.chats.find(x=>x.id===id);if(c){c.unread=0;updateBadge();if(!c.is_group)markSeen(id)}render()}
async function clearChat(id){
 closeModal();
 if(!confirm("Clear this chat? Messages are removed only for you."))return;
 if(!(await setPref(id,{cleared_at:new Date().toISOString()})))return;
 const c=state.chats.find(x=>x.id===id);
 if(c){c.msg="";c.unread=0;c.hasMsg=true}
 if(state.chats[state.activeChat]?.id===id)state.messages=[];
 updateBadge();render();
}
function rowFlags(c){const p=prefOf(c.id);return `${p.pinned?'<span class="rf">📌</span>':""}${p.muted?'<span class="rf">🔇</span>':""}`}
function chatRow(c,i){
 const hasNote=!c.is_group&&state.notes&&state.notes.has(c.user_id);
 const prev=(c.typing&&!c.is_group)?`<span class="typing-pv">typing…</span>`:`<span>${esc(c.msg||"Tap to chat")}</span>`;
 return `<button class="chat-row${hasNote?" has-note":""}" data-cid="${c.id}" onclick="openChat(${i})">${hasNote?noteBubble(c.user_id):""}${avatarBox(c.name,c.avatar_url,c.online?"online":"")}<div class="chat-info"><b>${esc(c.name)}</b>${prev}</div><div class="chat-meta"><small>${esc(fmt(c.time)||"")}</small>${rowFlags(c)}${c.unread?`<em>${c.unread}</em>`:""}</div></button>`;
}
function groupRow(c,i){
 return `<button class="chat-row" data-cid="${c.id}" onclick="openChat(${i})"><div class="avatar group">${ico("users")}</div><div class="chat-info"><b>${esc(c.name)}</b><span>${esc(c.msg||"Group created")}</span></div><div class="chat-meta"><small>${esc(fmt(c.time)||"")}</small>${rowFlags(c)}${c.unread?`<em>${c.unread}</em>`:""}</div></button>`;
}
function chatMenuFor(id){
 const c=state.chats.find(x=>x.id===id);if(!c)return;
 closeModal();
 const p=prefOf(id),sec=isSecret(id);
 const it=(fn,label,icon)=>`<button class="menu-btn" onclick="${fn}">${ico(icon)} ${label}</button>`;
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>${esc(c.name)}</h3>${it(`closeModal();openContactFor('${id}')`,c.is_group?"Group info":"Contact info","user")}${!c.is_group?it(`openDisappearPicker('${id}')`,"Disappearing messages"+(c.disappear?": "+disappearLabel(c.disappear):""),"check"):""}${it(`togglePin('${id}')`,p.pinned?"Unpin chat":"Pin chat","check")}${it(`toggleChatMute('${id}')`,p.muted?"Unmute notifications":"Mute notifications",p.muted?"speaker":"mute")}${c.unread?it(`markChatRead('${id}')`,"Mark as read","check"):""}${it(`toggleSecretChat('${id}')`,sec?"Remove from secret chats":"Move to secret chats","lock")}${it(`openChatSearch('${id}')`,"Search in chat","search")}${it(`openStarred('${id}')`,"★ Starred messages","check")}${it(`openWallpaper('${id}')`,"Chat wallpaper","film")}${it(`toggleArchive('${id}')`,p.archived?"Unarchive chat":"Archive chat","note")}${it(`openPollCreate('${id}')`,"📊 Create poll","check")}${it(`exportChat('${id}')`,"Export chat (text file)","download")}${!c.is_group?it(`toggleBlock('${c.user_id}')`,state.blocked&&state.blocked.has(c.user_id)?"Unblock user":"Block user","lock")+it(`openReport('${id}')`,"Report user","trash"):""}${it(`clearChat('${id}')`,"Clear chat","trash")}<button class="menu-btn" onclick="closeModal()">Cancel</button></div></div>`);
}
function chatInfo(){const c=state.chats[state.activeChat];if(c)chatMenuFor(c.id)}
async function openContactFor(id){
 const c=state.chats.find(x=>x.id===id);if(!c)return;
 if(c.is_group){await openChat(state.chats.indexOf(c));groupInfo();return}
 openContactPage(c.user_id);
}
function setupRowGestures(){
 let t=null,sx=0,sy=0,cid=null;
 const clear=()=>{clearTimeout(t);t=null};
 document.addEventListener("pointerdown",e=>{
  const r=e.target.closest?.(".chat-row[data-cid]");
  if(!r||e.target.closest(".note-bub")){cid=null;return}
  cid=r.dataset.cid;sx=e.clientX;sy=e.clientY;clear();
  t=setTimeout(()=>{t=null;nav.noClickUntil=Date.now()+700;chatMenuFor(cid)},480);
 });
 document.addEventListener("pointermove",e=>{if(cid&&(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10))clear()});
 ["pointerup","pointercancel"].forEach(ev=>document.addEventListener(ev,()=>{clear();cid=null}));
 document.addEventListener("contextmenu",e=>{const r=e.target.closest?.(".chat-row[data-cid]");if(r){e.preventDefault();clear();nav.noClickUntil=Date.now()+700;chatMenuFor(r.dataset.cid)}});
 document.addEventListener("click",e=>{if(Date.now()<nav.noClickUntil&&e.target.closest?.(".chat-row")){e.stopPropagation();e.preventDefault()}},true);
}

/* =====================  TYPING DOTS  ===================== */
const typingBubble=c=>(c&&c.typing&&!c.is_group)?`<div class="bubble them typing-bub"><span class="dots"><i></i><i></i><i></i></span></div>`:"";

/* =====================  CONTACT INFO PAGE  ===================== */
async function fetchChatMedia(chatId){
 let q=sb.from("messages").select("id,file_path,mime_type,file_name,created_at").eq("chat_id",chatId).not("file_path","is",null);
 const ca=prefOf(chatId).cleared_at;if(ca)q=q.gt("created_at",ca);
 const {data}=await q.order("created_at",{ascending:false}).limit(24);
 return data||[];
}
function openVideoUrl(url){
 document.getElementById("mediaView")?.remove();
 document.body.insertAdjacentHTML("beforeend",`<div id="mediaView" class="media-view" onclick="if(event.target===this)closeMedia()"><button class="mv-close" onclick="closeMedia()">✕</button><video src="${esc(url)}" controls autoplay playsinline style="max-width:100%;max-height:88dvh"></video></div>`);
}
function closeContactPage(){document.getElementById("contactPage")?.remove()}
async function openContactPage(userId){
 const p=state.people.find(x=>x.id===userId)||{};
 const c=state.chats.find(x=>!x.is_group&&x.user_id===userId);
 if(c)await fetchLastSeen(c);
 const nick=nickOf(userId),name=nick||p.display_name||p.username||"User";
 const url=p.avatar_url||(c&&c.avatar_url)||"";
 const nt=state.notes&&state.notes.get(userId);let ntUrl="";
 if(nt&&nt.audio_path)ntUrl=(await signedUrl(nt.audio_path))||"";
 const online=(state.onlineUsers||[]).includes(userId);
 const status=online?"Online":(c&&c.lastSeen?fmtLastSeen(c.lastSeen):"Offline");
 let media=[];
 if(c){
  const act=state.chats[state.activeChat];
  const all=(act&&act.id===c.id)?state.messages.filter(m=>m.file_path):await fetchChatMedia(c.id);
  media=all.filter(m=>/^(image|video)\//.test(m.mime_type||"")).slice(-12).reverse();
  await Promise.all(media.map(async m=>{if(!m._url)m._url=await signedUrl(m.file_path)}));
 }
 closeContactPage();
 const tile=m=>(m.mime_type||"").startsWith("video/")?`<div class="cp-tile" onclick="openVideoUrl('${esc(m._url||"")}')"><video src="${esc(m._url||"")}" muted playsinline preload="metadata"></video><span class="cp-play">▶</span></div>`:`<div class="cp-tile" onclick="openPhotoUrl('${esc(m._url||"")}')"><img src="${esc(m._url||"")}" alt=""></div>`;
 document.body.insertAdjacentHTML("beforeend",`<div id="contactPage" class="cpage"><header class="cp-head"><button class="cp-back" onclick="closeContactPage()" aria-label="Back">‹</button><b>Contact info</b></header><div class="cp-body"><div class="cp-hero"><div class="cp-photo" ${url?`onclick="openPhotoUrl('${esc(url)}')"`:""}>${url?`<img src="${esc(url)}" alt="">`:esc(avatarName(name))}</div><h2>${esc(name)}</h2><p class="cp-user">@${esc(p.username||"")}</p><p class="cp-status ${online?"on":""}">${esc(status)}</p><div class="cp-actions"><button onclick="cpMessage('${userId}')">${ico("chat")}<span>Message</span></button><button onclick="cpCall('voice','${userId}')">${ico("phone")}<span>Voice</span></button><button onclick="cpCall('video','${userId}')">${ico("video")}<span>Video</span></button></div></div>${nt?`<div class="cp-card"><div class="cp-label">Note</div><div class="note-big sm">${esc(noteText(nt))}</div>${ntUrl?`<audio controls src="${esc(ntUrl)}" style="width:100%"></audio>`:""}</div>`:""}<div class="cp-card"><button class="cp-row" onclick="editNickname('${userId}')"><span>✎ Edit contact name</span><small>${nick?esc(nick):"Only you can see this"}</small></button>${c?`<button class="cp-row" onclick="openDisappearPicker('${c.id}')"><span>⏱ Disappearing messages</span><small>${c.disappear?disappearLabel(c.disappear):"Off"}</small></button>`:""}${c?`<button class="cp-row" onclick="toggleSecretChat('${c.id}')"><span>${ico("lock")} ${isSecret(c.id)?"Remove from secret chats":"Move to secret chats"}</span></button>`:""}</div>${media.length?`<div class="cp-card"><div class="cp-label">Media</div><div class="cp-media">${media.map(tile).join("")}</div></div>`:""}</div></div>`);
}
function cpMessage(userId){closeContactPage();startChatWith(userId)}
function cpCall(type,userId){closeContactPage();startCall(type,userId)}

/* =====================  PROFILE PAGE (professional)  ===================== */
function profileView(){
 const u=state.user||{};
 const photo=u.avatar_url?`<img src="${esc(u.avatar_url)}" alt="">`:esc(avatarName(meName()));
 const row=(fn,icon,title,sub)=>`<button class="pf-row" onclick="${fn}"><span class="pf-ic">${ico(icon)}</span><span class="pf-tx"><b>${title}</b>${sub?`<small>${sub}</small>`:""}</span><span class="pf-chev">›</span></button>`;
 const tab=state.pfTab==="settings"?"settings":"reels";
 const settings=`<div class="pf-card">${row("openNoteComposer()","music","Note","Voice note on your profile")}${row("openStatusComposer()","camera","Status","Photo, video or text status")}${row("openMemos('profile')","note","My notes","Private notes only you can see")}${row("toggleLastSeen()","user","Last seen &amp; online",state.shareLastSeen===false?"Nobody":"Everyone")}${row("enableNotifications()","chat","Notifications",notifStatus())}${row("openSecret()","lock","Secret chats","Hidden chats with your password")}${row("openAppLock()","lock","App lock",lockCfg()?"On (PIN)":"Off")}${row("toggleHideTyping()","chat","Typing indicator",hideTyping()?"Hidden":"Visible")}${row("openBlockedList()","user","Blocked users",state.blocked&&state.blocked.size?state.blocked.size+" blocked":"None")}${row("openSavedReels()","film","Saved reels","Reels you bookmarked")}${row("backupAllChats()","download","Backup all chats","Save your chats as a text file")}${isOwner()?row("openAdminUsers()","user","Admin: manage users","Delete any account completely"):""}</div><div class="pf-card">${row("toggleTheme()","theme","Appearance",state.theme==="dark"?"Dark":"Light")}${row("installApp()","download","Install app","Add NTalk to your home screen")}${row("forceUpdate()","download","Update app","Version "+APP_VERSION)}${row("alert('Email: '+state.user.email)","user","Account",esc(u.email||""))}</div><button class="pf-logout" onclick="logout()">Log out</button><button class="pf-delete" onclick="openDeleteAccount()">Delete account</button>`;
 return `<section class="full-page profile pf ig-own"><div class="ig-top"><b>${esc(u.username||"@user")}</b></div><div class="ig-head"><label class="pf-photo ig-photo" title="Change photo">${photo}<span class="pf-cam">${ico("camera")}</span><input type="file" accept="image/*" hidden onchange="changeAvatar(this.files[0])"></label>${igStatsHTML("igs-",uid(),state.followStats)}</div><div class="ig-name">${esc(meName())}</div><div class="ig-actions"><button class="ig-btn" onclick="editProfile()">Edit profile</button><button class="ig-btn" onclick="shareMyProfile()">Share profile</button></div><div class="ig-tabs"><button class="${tab==="reels"?"on":""}" onclick="setPfTab('reels')" title="Reels">${ico("film")}</button><button class="${tab==="settings"?"on":""}" onclick="setPfTab('settings')" title="Settings">${ico("gear")}</button></div>${tab==="reels"?`<div id="pfGrid">${state.pfGridHtml||`<div class="reel-empty">Loading…</div>`}</div>`:settings}</section>`;
}
/* =====================  DISAPPEARING MESSAGES + DELETE FOR EVERYONE  ===================== */
const DISAPPEAR_OPTS=[[0,"Off"],[5,"5 seconds"],[10,"10 seconds"],[300,"5 minutes"],[86400,"24 hours"]];
const disappearLabel=s=>{const o=DISAPPEAR_OPTS.find(x=>x[0]===s);return o?o[1].replace("seconds","s").replace("minutes","min").replace("hours","h"):s+" s"};
const expTimers=new Map();
const msgExpiryMs=m=>(m&&m.disappear_after&&m.seen_at&&!m.deleted_at)?new Date(m.seen_at).getTime()+m.disappear_after*1000:0;
const isExpired=m=>{const t=msgExpiryMs(m);return !!t&&t<=Date.now()};
function scheduleDisappear(){
 const open=!!state.user&&state.activeChat!==null&&(state.page==="chats"||state.page==="groups");
 if(!open){expTimers.forEach(t=>clearTimeout(t));expTimers.clear();return}
 const live=new Set();
 (state.messages||[]).forEach(m=>{
  const t=msgExpiryMs(m);if(!t)return;
  live.add(m.id);
  if(expTimers.has(m.id))return;
  expTimers.set(m.id,setTimeout(()=>expireMessage(m.id),Math.max(0,t-Date.now())));
 });
 expTimers.forEach((tm,id)=>{if(!live.has(id)){clearTimeout(tm);expTimers.delete(id)}});
}
function expireMessage(id){
 expTimers.delete(id);
 document.querySelector(`.bubble[data-mid="${id}"]`)?.classList.add("vanish");
 setTimeout(()=>{
  const i=(state.messages||[]).findIndex(x=>x.id===id);
  if(i>=0&&isExpired(state.messages[i])){state.messages.splice(i,1);render()}
  const c=state.chats[state.activeChat];if(c)purgeChatSoon(c.id);
 },350);
}
let purgeT=null;
function purgeChatSoon(chatId){
 clearTimeout(purgeT);
 purgeT=setTimeout(async()=>{
  const {data,error}=await sb.rpc("purge_expired_messages",{p_chat:chatId});
  if(error){console.warn("purge",error);return}
  const paths=(data||[]).map(r=>r.file_path).filter(Boolean);
  if(paths.length)sb.storage.from("ntalk-media").remove(paths).then(()=>{},()=>{});
 },800);
}
function openDisappearPicker(chatId){
 const c=state.chats.find(x=>x.id===chatId);if(!c)return;
 if(c.is_group)return alert("Disappearing messages work in private chats only.");
 closeModal();
 const cur=c.disappear||0;
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Disappearing messages</h3><p class="muted">New messages disappear after the other person has seen them. The timer starts when they see it, and messages vanish while the chat is open.</p>${DISAPPEAR_OPTS.map(([s,l])=>`<label class="pick-row"><input type="radio" name="dis" ${s===cur?"checked":""} onchange="setDisappear('${chatId}',${s})"><span>${l}</span></label>`).join("")}<div class="modal-actions"><button class="m-ok" onclick="closeModal()">Close</button></div></div></div>`);
}
async function setDisappear(chatId,s){
 const {error}=await sb.rpc("set_disappearing",{p_chat:chatId,p_seconds:s});
 if(error)return alert(error.message+"\nRun supabase_disappearing.sql in Supabase first.");
 const c=state.chats.find(x=>x.id===chatId);if(c)c.disappear=s;
 closeModal();
 showToast("Disappearing messages",s?`Messages vanish ${disappearLabel(s)} after they are seen`:"Turned off","");
 render();
}
async function deleteForEveryone(id){
 closeModal();
 const m=(state.messages||[]).find(x=>x.id===id);
 if(!m||m.sender_id!==uid()||m.deleted_at)return;
 if(!confirm("Delete this message for everyone?"))return;
 const path=m.file_path;
 const {error}=await sb.from("messages").update({deleted_at:new Date().toISOString(),content:null,file_path:null,file_name:null,file_size:null,mime_type:null}).eq("id",id).eq("sender_id",uid());
 if(error)return alert(error.message);
 if(path)sb.storage.from("ntalk-media").remove([path]).then(()=>{},()=>{});
 Object.assign(m,{deleted_at:new Date().toISOString(),content:null,file_path:null,file_name:null,file_size:null,mime_type:null,_url:null});
 render();
}
function openMsgMenu(id){
 const m=state.messages.find(x=>x.id===id);if(!m||m.deleted_at)return;
 closeModal();
 const mine=((state.reacts&&state.reacts.get(id))||[]).find(r=>r.user_id===uid());
 const pick=["👍","❤️","😂","😮","😢","🙏"].map(e=>`<button class="rp${mine&&mine.emoji===e?" on":""}" onclick="toggleReact('${m.id}','${e}')">${e}</button>`).join("");
 const starred=!!(state.starred&&state.starred.has(id));
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal"><div class="react-pick">${pick}</div><button class="menu-btn" onclick="replyToMsg('${m.id}')">↩ Reply</button>${m.content&&!isPoll(m.content)?`<button class="menu-btn" onclick="copyMsg('${m.id}')">⧉ Copy</button>`:""}<button class="menu-btn" onclick="toggleStar('${m.id}')">${starred?"★ Unstar":"☆ Star"}</button><button class="menu-btn" onclick="openForward('${m.id}')">↪ Forward</button>${m.sender_id===uid()?`<button class="menu-btn" onclick="deleteForEveryone('${m.id}')">🗑 Delete for everyone</button>`:""}<button class="menu-btn" onclick="closeModal()">Cancel</button></div></div>`);
}
function onMessageUpdate(payload){
 const m=payload.new;
 const i=state.messages.findIndex(x=>x.id===m.id);
 if(i<0)return;
 const o=state.messages[i];
 if(o.delivered_at===m.delivered_at&&o.seen_at===m.seen_at&&o.deleted_at===m.deleted_at)return;
 state.messages[i]={...o,delivered_at:m.delivered_at,seen_at:m.seen_at,deleted_at:m.deleted_at,disappear_after:(m.disappear_after!==undefined?m.disappear_after:o.disappear_after),...(m.deleted_at?{content:null,file_path:null,file_name:null,mime_type:null,_url:null}:{})};
 render();
}
/* =====================  PRIVATE NOTES PAGE (memos)  ===================== */
const MEMO_COLORS=[["default","Default"],["yellow","Yellow"],["green","Green"],["blue","Blue"],["pink","Pink"],["gray","Gray"]];
function fmtMemoDate(ts){
 const d=new Date(ts);if(isNaN(d.getTime()))return "";
 return d.toDateString()===new Date().toDateString()?d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):d.toLocaleDateString([],{day:"numeric",month:"short"});
}
function sortMemos(){state.memos.sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||String(b.updated_at||"").localeCompare(String(a.updated_at||"")))}
function upsertLocalMemo(row){
 if(!state.memos)state.memos=[];
 const i=state.memos.findIndex(x=>x.id===row.id);
 if(i>=0)state.memos[i]={...state.memos[i],...row};else state.memos.push(row);
 sortMemos();refreshMemoList();
}
function removeLocalMemo(id){state.memos=(state.memos||[]).filter(x=>x.id!==id);refreshMemoList()}
async function loadMemos(){
 if(!hasSupabase||!uid())return;
 const {data,error}=await sb.from("memos").select("*").eq("owner_id",uid()).order("pinned",{ascending:false}).order("updated_at",{ascending:false});
 if(error){console.warn("memos",error);state.memosError=error.message;refreshMemoList();return}
 state.memosError="";state.memos=data||[];refreshMemoList();
}
function openMemos(from){state.memoFrom=from==="profile"?"profile":"chats";state.page="memos";state.activeChat=null;state.secretOpen=false;state.memoQuery="";render();loadMemos()}
function memosBack(){state.page=state.memoFrom==="profile"?"profile":"chats";render()}
function memoListHtml(){
 if(state.memosError)return `<div class="empty-small">Could not load your notes.<br><small>${esc(state.memosError)}</small><br>Run supabase_memos.sql in Supabase first.</div>`;
 const q=String(state.memoQuery||"").trim().toLowerCase();
 const all=(state.memos||[]).filter(m=>!q||String(m.title||"").toLowerCase().includes(q)||String(m.body||"").toLowerCase().includes(q));
 if(!all.length)return `<div class="empty-small">${q?"No notes found.":"No notes yet.<br>Tap + to write your first note."}</div>`;
 const card=m=>`<button class="mm-card mc-${esc(m.color||"default")}" onclick="openMemo('${m.id}')"><b>${esc(m.title||"Untitled")}</b><span>${esc(String(m.body||"").slice(0,220))}</span><small>${m.pinned?"📌 ":""}${esc(fmtMemoDate(m.updated_at))}</small></button>`;
 const pinned=all.filter(m=>m.pinned),others=all.filter(m=>!m.pinned);
 return (pinned.length?`<div class="sec-title">Pinned</div>${pinned.map(card).join("")}`:"")+(others.length?(pinned.length?`<div class="sec-title">Others</div>`:"")+others.map(card).join(""):"");
}
function refreshMemoList(){const el=document.getElementById("memoList");if(el)el.innerHTML=memoListHtml()}
function memosView(){
 return `<section class="full-page memos"><header class="mm-head"><button class="cp-back" onclick="memosBack()" aria-label="Back">‹</button><h2>Notes</h2><button class="round" onclick="newMemo()" title="New note">${ico("plus")}</button></header><div class="search">${ico("search")}<input id="memoSearch" autocomplete="off" placeholder="Search notes..." value="${esc(state.memoQuery||"")}" oninput="state.memoQuery=this.value;refreshMemoList()"></div><div id="memoList" class="mm-list">${memoListHtml()}</div></section>`;
}
/* ---- editor (you save it yourself) ---- */
function newMemo(){openMemoEditor({id:null,title:"",body:"",color:"default",pinned:false})}
function openMemo(id){const m=(state.memos||[]).find(x=>x.id===id);if(m)openMemoEditor({...m})}
function openMemoEditor(m){
 document.getElementById("memoEditor")?.remove();
 state.memoEdit={id:m.id||null,title:m.title||"",body:m.body||"",color:m.color||"default",pinned:!!m.pinned,dirty:false,saving:false,rev:0};
 document.body.insertAdjacentHTML("beforeend",`<div id="memoEditor" class="mpage mc-${esc(state.memoEdit.color)}"><header class="mp-head"><button class="cp-back" onclick="closeMemoEditor()" aria-label="Back">‹</button><span id="mpStatus" class="mp-status"></span><button id="mpPin" class="mp-ic" onclick="toggleMemoPin()" title="Pin">📌</button><button class="mp-ic" onclick="openMemoColors()" title="Colour">🎨</button><button class="mp-ic" onclick="deleteMemoFromEditor()" title="Delete">${ico("trash")}</button><button id="mpSave" class="mp-save" onclick="saveMemoClick()" disabled>Save</button></header><div class="mp-body"><input id="mpTitle" class="mp-title" maxlength="120" placeholder="Title" value="${esc(state.memoEdit.title)}" oninput="memoChanged()"><textarea id="mpBody" class="mp-text" maxlength="20000" placeholder="Write your note..." oninput="memoChanged()">${esc(state.memoEdit.body)}</textarea></div></div>`);
 paintMemoPin();updateMemoUi();
 if(!m.id)document.getElementById("mpTitle")?.focus();
}
function paintMemoPin(){const b=document.getElementById("mpPin"),e=state.memoEdit;if(b&&e)b.classList.toggle("on",!!e.pinned)}
function setMemoStatus(t){const el=document.getElementById("mpStatus");if(el)el.textContent=t||""}
function updateMemoUi(){
 const e=state.memoEdit;if(!e)return;
 const b=document.getElementById("mpSave");
 if(b){b.disabled=!e.dirty||e.saving;b.textContent=e.saving?"Saving…":"Save"}
 setMemoStatus(e.saving?"":e.dirty?"Unsaved changes":(e.id?"Saved ✓":""));
}
function readMemoFields(){
 const e=state.memoEdit;if(!e)return;
 const t=document.getElementById("mpTitle"),b=document.getElementById("mpBody");
 if(t)e.title=t.value;if(b)e.body=b.value;
}
function memoChanged(){const e=state.memoEdit;if(!e)return;readMemoFields();e.dirty=true;e.rev++;updateMemoUi()}
async function saveMemoClick(){
 const e=state.memoEdit;
 const ok=await saveMemoNow();
 if(!ok&&e&&e.dirty&&state.memoEdit===e)setMemoStatus("Not saved. Check your connection");
}
async function saveMemoNow(){
 const e=state.memoEdit;if(!e||e.saving)return false;
 readMemoFields();
 const title=String(e.title||"").trim(),body=String(e.body||"").trim();
 if(!title&&!body){alert("Write something first.");return false}
 e.saving=true;updateMemoUi();
 const rev=e.rev,row={title:title||null,body:body||null,color:e.color||"default",pinned:!!e.pinned};
 let res;
 try{
  res=e.id
   ?await sb.from("memos").update(row).eq("id",e.id).eq("owner_id",uid()).select().single()
   :await sb.from("memos").insert({...row,owner_id:uid()}).select().single();
 }catch(err){res={error:err}}
 e.saving=false;
 if(res.error){console.warn("memo",res.error);if(state.memoEdit===e)updateMemoUi();return false}
 e.id=res.data.id;e.dirty=(e.rev!==rev);
 upsertLocalMemo(res.data);
 if(state.memoEdit===e)updateMemoUi();
 return true;
}
function toggleMemoPin(){const e=state.memoEdit;if(!e)return;e.pinned=!e.pinned;e.dirty=true;e.rev++;paintMemoPin();updateMemoUi()}
function openMemoColors(){
 const e=state.memoEdit;if(!e)return;
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Colour</h3><div class="mm-colors">${MEMO_COLORS.map(([k,l])=>`<button class="mm-dot mc-${k} ${k===e.color?"on":""}" onclick="setMemoColor('${k}')" title="${l}" aria-label="${l}"></button>`).join("")}</div><div class="modal-actions"><button class="m-ok" onclick="closeModal()">Done</button></div></div></div>`);
}
function setMemoColor(k){
 const e=state.memoEdit;if(!e)return;
 e.color=k;e.dirty=true;e.rev++;
 const el=document.getElementById("memoEditor");if(el)el.className="mpage mc-"+k;
 closeModal();updateMemoUi();
}
function closeMemoEditor(force){
 const e=state.memoEdit;
 if(e)readMemoFields();
 if(e&&e.dirty&&!force&&(String(e.title||"").trim()||String(e.body||"").trim())){askSaveMemo();return}
 document.getElementById("memoEditor")?.remove();
 state.memoEdit=null;
}
function askSaveMemo(){
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Save changes?</h3><p class="muted">This note has changes that are not saved yet.</p><div class="modal-actions"><button class="m-danger" onclick="memoDiscard()">Discard</button><button class="m-ok" onclick="memoSaveAndClose()">Save</button></div></div></div>`);
}
function memoDiscard(){closeModal();closeMemoEditor(true)}
async function memoSaveAndClose(){
 const ok=await saveMemoNow();
 closeModal();
 if(ok)closeMemoEditor(true);else alert("Could not save the note. Check your connection.");
}
async function deleteMemoFromEditor(){
 const e=state.memoEdit;if(!e)return;
 if(!confirm("Delete this note?"))return;
 document.getElementById("memoEditor")?.remove();
 state.memoEdit=null;
 if(e.id){
  const {error}=await sb.from("memos").delete().eq("id",e.id).eq("owner_id",uid());
  if(error)alert(error.message);else removeLocalMemo(e.id);
 }
}
/* =====================  DELETE ACCOUNT  ===================== */
function openDeleteAccount(){
 closeModal();
 document.body.insertAdjacentHTML("beforeend",`<div id="modalRoot" class="modal-back over-story" onclick="if(event.target===this)closeModal()"><div class="modal"><h3>Delete account?</h3><p class="muted">This cannot be undone.<br>• Your account, profile and photo are removed.<br>• <b>All your messages are deleted for everyone.</b><br>• Your private chats are deleted.<br>• You are removed from all groups.<br>• Your statuses, notes, shorts and files are deleted.</p><p class="muted">Type <b>DELETE</b> to confirm.</p><input id="delConfirm" class="m-input" autocomplete="off" autocapitalize="characters" placeholder="DELETE" oninput="document.getElementById('delGo').disabled=this.value.trim()!=='DELETE'"><div class="modal-actions"><button class="m-cancel" onclick="closeModal()">Cancel</button><button id="delGo" class="m-danger" disabled onclick="deleteAccountNow()">Delete forever</button></div></div></div>`);
}
async function deleteMyFiles(){
 for(const bucket of ["ntalk-media","ntalk-avatars"]){
  for(let i=0;i<20;i++){
   const {data,error}=await sb.storage.from(bucket).list(uid(),{limit:100});
   if(error||!data||!data.length)break;
   const paths=data.filter(f=>f&&f.name).map(f=>`${uid()}/${f.name}`);
   if(!paths.length)break;
   const r=await sb.storage.from(bucket).remove(paths);
   if(r&&r.error)break;
  }
 }
}
async function deleteAccountNow(){
 const typed=document.getElementById("delConfirm");
 if(!typed||typed.value.trim()!=="DELETE")return;
 const btn=document.getElementById("delGo");
 if(btn){btn.disabled=true;btn.textContent="Deleting…"}
 try{
  try{await deleteMyFiles()}catch(e){console.warn("file clean-up",e)}
  const {error}=await sb.rpc("delete_my_account");
  if(error)throw error;
  closeModal();
  await logout();
  try{Object.keys(localStorage).filter(k=>k.startsWith("sb-")||k.startsWith("ntalk_")).forEach(k=>localStorage.removeItem(k))}catch{}
  alert("Your account has been deleted.");
 }catch(e){
  if(btn){btn.disabled=false;btn.textContent="Delete forever"}
  alert("Could not delete the account: "+(e.message||e)+"\nRun supabase_delete_account.sql in Supabase first.");
 }
}
/* =====================  LOGIN PAGES (3D)  ===================== */
function cubeHtml(){
 return `<div class="cube-scene" aria-hidden="true"><div class="cube"><div class="cf f1">N</div><div class="cf f2">N</div><div class="cf f3">N</div><div class="cf f4">N</div><div class="cf f5">N</div><div class="cf f6">N</div></div></div>`;
}
function loginView(){
 return `<main class="auth auth3d"><section class="auth-card card3d">
 ${cubeHtml()}
 <h1 class="auth-title">NTalk</h1><p class="auth-sub">Private. Real-time. Simple.</p>
 <input id="homeEmail" class="email-trigger" type="email" readonly placeholder="Email" aria-label="Email" onfocus="openSignin()" onclick="openSignin()">
 <div class="auth-or">or</div>
 <button class="ghost wide g-btn btn3d" onclick="googleLogin()">${GOOGLE_SVG}<span>Continue with Google</span></button>
 <button class="ghost wide btn3d" onclick="demoLogin()">Demo login</button>
 <p class="home-links"><button class="link-small" type="button" onclick="registerMode()">Create account</button></p>
 <p class="muted center">${hasSupabase?"Connected to NTalk backend":"Supabase configuration missing"}</p>
 </section></main>`;
}
function signinView(){
 return `<main class="auth auth3d"><section class="auth-card card3d">
 <button class="auth-back" type="button" onclick="goLoginHome()" aria-label="Back">‹</button>
 <h1 class="auth-title">Welcome back</h1><p class="auth-sub">Login with your email</p>
 <label>Email</label><input id="email" type="email" autocomplete="email" placeholder="you@example.com">
 <label>Password</label><input id="password" type="password" autocomplete="current-password" placeholder="Your password" onkeydown="if(event.key==='Enter')doLogin()">
 <button class="primary wide btn3d" onclick="doLogin()">Login</button>
 <p class="home-links"><button class="link-small" type="button" onclick="forgotPassword()">Forgot password?</button></p>
 </section></main>`;
}
function registerView(){
 return `<main class="auth auth3d"><section class="auth-card card3d">
 <button class="auth-back" type="button" onclick="goLoginHome()" aria-label="Back">‹</button>
 <h1 class="auth-title">Create account</h1><p class="auth-sub">Join NTalk</p>
 <label>Display name</label><input id="name" placeholder="Your name">
 <label>Username</label><input id="username" placeholder="@yourname">
 <label>Email</label><input id="email" type="email" placeholder="you@example.com">
 <label>Password</label><input id="password" type="password" placeholder="At least 6 characters">
 <button class="primary wide btn3d" onclick="doRegister()">Create account</button>
 <div class="auth-or">or</div>
 <button class="ghost wide g-btn btn3d" onclick="googleLogin()">${GOOGLE_SVG}<span>Continue with Google</span></button>
 </section></main>`;
}
function registerMode(){state.loginStep="register";render()}
function goLoginHome(){state.loginStep="home";render()}
function openSignin(){
 if(state.loginStep==="signin")return;
 state.loginStep="signin";render();
 setTimeout(()=>document.getElementById("email")?.focus(),60);
}
async function demoLogin(){
 if(!hasSupabase)return alert("Supabase is not configured.");
 const em=cfg.DEMO_EMAIL,pw=cfg.DEMO_PASSWORD;
 if(!em||!pw)return alert("The demo account is not set up yet.\n\n1) Supabase → Authentication → Users → Add user (tick Auto Confirm User).\n2) Put DEMO_EMAIL and DEMO_PASSWORD in config.js.");
 const {data,error}=await sb.auth.signInWithPassword({email:em,password:pw});
 if(error)return alert("Demo login failed: "+error.message);
 state.loginStep="home";
 await loadProfile(data.user);await initBackend();render();
}
function setupTilt(){
 document.addEventListener("pointermove",e=>{
  if(e.pointerType==="touch"||state.user)return;
  const c=document.querySelector(".card3d");if(!c)return;
  const r=c.getBoundingClientRect(),x=(e.clientX-(r.left+r.width/2))/r.width,y=(e.clientY-(r.top+r.height/2))/r.height;
  c.style.setProperty("--rx",(-y*8).toFixed(2)+"deg");c.style.setProperty("--ry",(x*10).toFixed(2)+"deg");
 },{passive:true});
}
async function initBackend(){ await loadNicknames(); await loadPrefs(); await loadFollowing();
 await loadPeople();await loadChats();
 await subscribeMessageChannel();await setupTyping();await initPresence();await setupSignaling();
 loadPrivacy();loadSecretMeta();startLastSeen();loadNotes().then(()=>{if(state.page==="chats")render()});cleanupMyNote();markDeliveredAll();
 loadStatuses().then(()=>{cleanupMyStatuses();if(state.page==="chats"&&!state.story)render()});
 if("Notification" in window&&Notification.permission==="granted")registerPush();
 handleLaunchParams();
}
function render(){
 if(state.page==="shorts"&&state.shortsMounted&&state.user&&!recoveryMode&&!state.user.needsSetup)return;
 const _k=document.getElementById("msg"),_kv=_k?_k.value:"",_kf=!!_k&&document.activeElement===_k;
 const _m=document.getElementById("messages"),_st=_m?_m.scrollTop:0,_near=!_m||(_m.scrollHeight-_m.scrollTop-_m.clientHeight<140);
 const _d=document.getElementById("dirSearch"),_dv=_d?_d.value:null,_df=!!_d&&document.activeElement===_d,_ds=_d?_d.selectionStart:0;
 document.body.dataset.theme=state.theme;
 const hideNav=!!state.user&&(state.activeChat!==null&&(state.page==="chats"||state.page==="groups"));
 document.body.classList.toggle("in-chat",hideNav);
 if(recoveryMode){app.innerHTML=resetView();return}
 if(!state.user){app.innerHTML=state.loginStep==="signin"?signinView():state.loginStep==="register"?registerView():loginView();syncNav();return}
 if(state.user.needsSetup){app.innerHTML=setupView();return}
 if(state.page!=="chats")state.secretOpen=false;
 const center=state.page==="calls"?callsView():state.page==="groups"?groupsView():state.page==="profile"?profileView():state.page==="shorts"?shortsView():state.page==="memos"?memosView():chatList();
 app.innerHTML=`<div class="shell">${sidebar()}<main class="main">${center}${(state.page==="chats"||state.page==="groups")&&state.activeChat!==null?conversation():state.page==="groups"?`<div class="empty"><div class="logo">N</div><h2>Select a group</h2><p>Or tap <b>+</b> to create a new one.</p></div>`:state.page==="chats"?`<div class="empty"><div class="logo">N</div><h2>Select a chat</h2><p>Open <b>People</b> to see all registered NTalk users.</p></div>`:""}</main></div>`;
 const _n=document.getElementById("msg");if(_n&&_kv){_n.value=_kv;if(_kf)_n.focus()}
 const _dn=document.getElementById("dirSearch");if(_dn&&_dv!==null){if(_dn.value!==_dv)_dn.value=_dv;if(_df){_dn.focus();try{_dn.setSelectionRange(_ds,_ds)}catch{}}}
 const _mm=document.getElementById("messages");if(_mm){if(_near||state.forceScroll)_mm.scrollTop=_mm.scrollHeight;else _mm.scrollTop=_st}
 {const small=window.matchMedia&&window.matchMedia("(max-width:700px)").matches;const sbEl=app.querySelector(".sidebar"),mnEl=app.querySelector(".main"),shEl=app.querySelector(".shorts");if(sbEl)sbEl.style.display=(hideNav&&small)?"none":"";if(mnEl)mnEl.style.height=(hideNav&&small)?"100dvh":"";if(shEl)shEl.style.height="100dvh"}
 if(state.page==="shorts"){if(!state.shortsMounted){state.shortsMounted=true;initShorts()}}else state.shortsMounted=false;
 if(state.page==="profile"){loadFollowStats();loadProfileGrid()}
 state.forceScroll=false;
 if(state.csOpen)drawChatSearch();
 if(state.rec)drawRecBar();
 scheduleDisappear();
 syncNav();
}
window.addEventListener("load",async()=>{
 if("serviceWorker" in navigator){navigator.serviceWorker.register("./sw.js").catch(()=>{});navigator.serviceWorker.addEventListener("message",e=>{const d=e.data||{};if(d.type==="open_chat")openChatById(d.chat_id);else if(d.type==="call_ready"&&Date.now()-Number(d.ts||0)<60000)announceReady(d.from);else if(d.type==="gcall_ready"&&Date.now()-Number(d.ts||0)<60000)announceGroupReady(d.from,d.chat_id)})}
 document.addEventListener("click",()=>{if("Notification" in window&&Notification.permission==="default")Notification.requestPermission().then(r=>{if(r==="granted")registerPush()}).catch(()=>{})},{once:true});
 setupMsgGestures();
 setupRowGestures();
 setupPwToggles();
 setupTilt();
 setupBackNav();
 injectCriticalCss();
 document.addEventListener("visibilitychange",()=>{if(!state.user)return;rawTouch();if(document.hidden){clearTimeout(state._lockT);state._lockT=setTimeout(()=>{if(state.secretUnlocked||state.secretOpen)lockSecret()},60000)}else clearTimeout(state._lockT);if(!document.hidden){const c=state.chats[state.activeChat];if(c){c.unread=0;if(!c.is_group)markSeen(c.id)}updateBadge()}});
 window.addEventListener("pagehide",()=>{if(state.user)rawTouch()});
 const _lp=new URLSearchParams(location.search),_fromLink=!!(_lp.get("call")||_lp.get("chat")||_lp.get("gcall")||_lp.get("reel")||_lp.get("profile"));
 if(hasSupabase){const {data}=await sb.auth.getSession();if(data.session&&!recoveryMode){await loadProfile(data.session.user);await initBackend()}}
 if(state.user&&!recoveryMode&&!state.user.needsSetup&&!_fromLink&&state.activeChat===null){state.page="shorts";state.shortsMounted=false;state.shortsMuted=!!(state.call||state.gcall);state.shortsBlocked=false}
 render();
});
