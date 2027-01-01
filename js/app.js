const SUPABASE_URL = (window.DASHBOARD_CONFIG?.supabaseUrl || "").trim();
const SUPABASE_KEY = (window.DASHBOARD_CONFIG?.supabaseKey || "").trim();
const PEOPLE = ["Naura","Farrel"];
const isFurther = name => name.trim().toLowerCase()==="to look further";
const COLOR = {Naura:"#D15A7C", Farrel:"#C98316"};
const TABLES = ["activities","books","goals","goal_entries","journal","journal_keys"];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const parse = s => new Date(s + "T12:00:00");
const addDays = (s,n) => { const d = parse(s); d.setDate(d.getDate()+n); return iso(d); };
const monday = d => addDays(iso(d), -((d.getDay()+6)%7));
const FIRST = "2026-12-28", LAST = "2027-12-27";   // Monday of the first and last week of 2027
const clampWeek = w => w < FIRST ? FIRST : w > LAST ? LAST : w;
const thisWeek = () => clampWeek(monday(new Date()));

let week = thisWeek(), db = {activities:[],books:[],goals:[],goal_entries:[],journal:[],journal_keys:[]}, sb = null;

/* ---------- storage: Supabase, or a local preview until it is configured ---------- */
const seed = () => [
  ["Both","Bucket list","Sign up to a 5K run","check",null],
  ["Both","Bucket list","Trekking at 4 places","count",4],
  ["Naura","Reading","Read 25 books","books",25,15,10],
  ["Naura","Learning","DELF A1","check",null],
  ["Naura","Learning","DELF A2","check",null],
  ["Naura","Learning","IELTS Band 8.0","check",null],
  ["Naura","Learning","Finish 5 courses","count",5],
  ["Naura","Self project","Upload 20 videos @readcarnations","count",20],
  ["Naura","To look further","Look for opportunities to volunteer in the education sector","check",null]
].map(([person,section,title,type,target,target_en=null,target_id=null],i) => ({id:"seed"+i,person,section,title,type,target,target_en,target_id,done:false}));

function saveLocal(){ try{ localStorage.setItem("dash2027", JSON.stringify(db)); }catch(e){} }
function loadLocal(){
  try{
    const v = JSON.parse(localStorage.getItem("dash2027"));
    if(v){ v.journal ??= []; v.journal_keys ??= []; if(!v.further){ v.further = 1; v.goals.push(...seed().filter(g => isFurther(g.section))); } return v; }
  }catch(e){}
  return {activities:[],books:[],goals:seed(),goal_entries:[],journal:[],journal_keys:[],further:1};
}
async function fetchAll(table){
  let rows = [];
  for(let from=0;;from+=1000){
    const {data,error} = await sb.from(table).select("*").order("created_at").order("id").range(from, from+999);
    if(error) throw error;
    rows = rows.concat(data);
    if(data.length < 1000) return rows;
  }
}
async function reload(){
  if(sb){
    const results = await Promise.all(TABLES.map(fetchAll));
    TABLES.forEach((t,i) => db[t] = results[i]);
  }
  render();
}
async function write(op, table, row, id){
  if(sb){
    const q = sb.from(table);
    const {error} = await (op==="insert" ? q.insert(row) : op==="update" ? q.update(row).eq("id",id) : q.delete().eq("id",id));
    if(error) throw error;
  } else {
    if(op==="insert") db[table].push({id:crypto.randomUUID?.() ?? String(Date.now()+Math.random()), done:false, ...row});
    if(op==="update") Object.assign(db[table].find(r => r.id===id), row);
    if(op==="delete"){
      db[table] = db[table].filter(r => r.id!==id);
      if(table==="goals") db.goal_entries = db.goal_entries.filter(e => e.goal_id!==id);
    }
    saveLocal();
  }
  await reload();
}
function banner(msg){ $("#banner").textContent = msg; $("#banner").hidden = !msg; }
const attempt = async fn => { try{ await fn(); return true; }catch(e){ banner("Something went wrong: " + e.message); return false; } };

/* ---------- renaming: custom names are saved as goals rows with person "_label" ---------- */
const labelRow = key => db.goals.filter(g => g.person==="_label" && g.section===key).at(-1);
const label = (key,def) => labelRow(key)?.title ?? def;
const named = (key,def) => `<span>${esc(label(key,def))}</span><button type="button" class="pen" data-pen="${esc(key)}" data-default="${esc(def)}" aria-label="Rename ${esc(label(key,def))}" title="Rename">✎</button>`;
/* ---------- goals: the same themes and the same form for everyone ---------- */
const THEMES = [["Reading","Read 12 books"],["Learning","Finish 3 courses"],["Career","Submit 2 applications"],["Health","Sleep before 11 pm for 30 days"],["Hobby","Visit 5 museums"],["Other","Save for a trip"]];
const isSelf = name => name.trim().toLowerCase()==="self project";
const themeName = t => label("theme|"+t, t);
const themeOf = g => {
  const s = g.section.trim(), known = THEMES.find(([t]) => t.toLowerCase()===s.toLowerCase())?.[0];
  return known ?? (/^hobby \+ learning$/i.test(s) ? (g.type==="books" ? "Reading" : "Learning") : s);
};
/* fixed themes, then the ones you two wrote yourselves, then Other */
function allThemes(){
  const fixed = THEMES.map(([t]) => t).filter(t => t!=="Other"), own = new Map();
  db.goals.filter(g => PEOPLE.includes(g.person) && !isSelf(g.section) && !isFurther(g.section)).map(themeOf)
    .filter(t => t!=="Other" && !fixed.includes(t)).forEach(t => own.has(t.toLowerCase()) || own.set(t.toLowerCase(), t));
  return [...fixed, ...[...own.values()].sort((a,b) => a.localeCompare(b)), "Other"];
}
const sameTheme = (a,b) => a.toLowerCase()===b.toLowerCase();
const split = g => /15 English, 10 Indonesian/.test(g.title) ? [15,10] : [g.target_en, g.target_id];   // older previews kept the split in the title
const openLists = new Set();

function openGoal(box, person, id){
  const g = id && db.goals.find(x => x.id===id), f = $("#goalForm"), d = $("#goalBox");
  f.reset(); f.dataset.id = id||""; f.dataset.box = box; f.dataset.person = person; f.dataset.touched = id ? "1" : "";
  const what = {goal:"goal",self:"project",bucket:"bucket list item"}[box];
  $("#goalTitle").textContent = g ? "Edit "+what : `Add a ${what}`+(person==="Both" ? "" : " for "+person);
  $("#themes").innerHTML = allThemes().map(t => `<label class="chip"><input type="radio" name="theme" value="${esc(t)}" required><span>${esc(themeName(t))}</span></label>`).join("");
  $("#themeSet").hidden = $("#themeSet").disabled = box!=="goal";
  $("#booksTrack").hidden = box!=="goal";
  f.querySelector("[name=type][value=check]").checked = true;
  if(g){
    const [en,idn] = split(g);
    f.title.value = g.title; f.target.value = g.target ?? ""; f.target_en.value = en ?? ""; f.target_id.value = idn ?? "";
    if(box==="goal") [...f.querySelectorAll("[name=theme]")].find(x => sameTheme(x.value, themeOf(g))).checked = true;
    f.querySelector(`[name=type][value=${g.type}]`).checked = true;
  }
  $("#goalDelete").hidden = !g; $("#goalError").textContent = ""; $("#goalSave").textContent = g ? "Save" : "Add "+what; $("#goalSave").disabled = false;
  goalFields(); if(!d.open) d.showModal(); if(!g) f.title.focus();
}
function goalFields(){
  $("#goalError").textContent = "";
  const f = $("#goalForm"), type = f.type.value, theme = f.theme?.value;
  $("#targetRow").hidden = f.target.disabled = type==="check";
  $("#langRow").hidden = f.target_en.disabled = f.target_id.disabled = type!=="books";
  $("#ownRow").hidden = f.own_theme.disabled = f.dataset.box!=="goal" || theme!=="Other";
  $("#targetText").textContent = type==="books" ? "How many books in total?" : "How many?";
  f.title.placeholder = "e.g. " + (f.dataset.box==="self" ? "Upload 20 videos" : f.dataset.box==="bucket" ? "Trekking at 4 places" : THEMES.find(([t]) => t===theme)?.[1] ?? "Finish 3 courses");
}
async function saveGoal(f){
  const v = Object.fromEntries(new FormData(f)), box = f.dataset.box, type = v.type, n = k => v[k] ? +v[k] : null;
  const fail = m => { $("#goalError").textContent = m; };
  if(!v.title.trim()) return fail("Type a name first.");
  if(type==="books" && (n("target_en")||0)+(n("target_id")||0) > n("target")) return fail("English and Indonesian together are more than the total.");
  const row = {title:v.title.trim(), type, target:n("target"), target_en:n("target_en"), target_id:n("target_id")};
  if(box==="goal"){
    const own = (v.own_theme||"").trim().replace(/\s+/g," ");
    if(isSelf(own) || isFurther(own)) return fail(`“${own}” already has its own box. Pick another theme name.`);
    row.section = v.theme==="Other" && own ? allThemes().find(t => sameTheme(t,own) || sameTheme(themeName(t),own)) ?? own : v.theme;
  }
  const id = f.dataset.id; if(!id){ row.person = f.dataset.person; row.section ??= box==="self" ? "Self project" : "Bucket list"; }
  $("#goalSave").disabled = true;
  if(await attempt(() => id ? write("update","goals",row,id) : write("insert","goals",row))) $("#goalBox").close();
  else { fail("Not saved. Check your connection and try again."); $("#goalSave").disabled = false; }
}

/* ---------- skipped weeks: saved as goals rows with person "_skip", so the tables stay as they are ---------- */
const skipKey = (p,kind) => p+"|"+kind+"|"+week;
const skipRows = key => db.goals.filter(g => g.person==="_skip" && g.section===key);
const cardioMode = {Naura:"run", Farrel:"run"};   // which cardio form is showing
let chartMode = "min";   // progress chart: "min" = all cardio, "km" = running only
const mins = a => +(a.minutes ?? a.note?.match(/\((\d+) min\)$/)?.[1] ?? 0);   // early preview entries kept minutes in the note
const isRun = a => a.kind==="cardio" && !a.note;   // other cardio keeps its activity name in "note"

/* ---------- weeks, steps and streaks ---------- */
const KINDS = ["cardio","strength","reading","learning"], KNAME = {cardio:"Cardio",strength:"Strength",reading:"Reading",learning:"Learning"}, READ_GOAL = 150;
const logsOf = (p,k,w=week) => db.activities.filter(a => a.person===p && a.kind===k && a.week_start===w);
const sum = (rows,f) => rows.reduce((s,a) => s + f(a), 0);
const isMet = (p,k,w=week) => k==="reading" ? sum(logsOf(p,k,w),a => +a.amount)>=READ_GOAL : logsOf(p,k,w).length>0;
const isSkipped = (p,k,w=week) => db.goals.some(g => g.person==="_skip" && g.section===p+"|"+k+"|"+w);
const weekDone = (p,w) => KINDS.every(k => isMet(p,k,w) || isSkipped(p,k,w)) && KINDS.some(k => isMet(p,k,w));
function steps(p){ let n=0; for(let w=FIRST; w<=LAST; w=addDays(w,7)) n += weekDone(p,w); return n; }
function streak(p){ let w = thisWeek(), n = 0; if(!weekDone(p,w)) w = addDays(w,-7); while(w>=FIRST && weekDone(p,w)){ n++; w = addDays(w,-7); } return n; }
const noteRow = p => db.goals.filter(g => g.person==="_note" && g.section===p+"|"+week).at(-1);

/* in-page question, used instead of the browser's confirm() */
function ask(msg, yes="Remove"){
  const d = $("#ask"); d.querySelector("p").textContent = msg; d.querySelector("[value=yes]").textContent = yes; d.showModal();
  return new Promise(done => {
    const end = v => { d.onclick = d.oncancel = null; d.close(); done(v); };
    d.onclick = e => { const b = e.target.closest("button"); if(b) end(b.value==="yes"); };
    d.oncancel = e => { e.preventDefault(); end(false); };
  });
}

/* ---------- rendering ---------- */
const pill = (ok,text) => `<span class="pill ${ok?"ok":""}">${ok?"✓ ":""}${esc(text)}</span>`;
const bar = (v,max) => `<div class="bar"><i style="width:${Math.min(100, max? v/max*100 : 0)}%"></i></div>`;
const del = (table,id,label) => `<button type="button" class="x" data-del="${table}" data-id="${esc(id)}" aria-label="Delete ${esc(label)}" title="Delete">✕</button>`;
const step = (attr,id,sign,what,off) => `<button type="button" class="step" data-${attr}="${esc(id)}" data-sign="${sign}" aria-label="${sign>0?"Add":"Remove"} one: ${esc(what)}" ${off?"disabled":""}>${sign>0?"+":"−"}</button>`;
const entryList = (rows,text) => `<ul>${rows.map(r => `<li><span>${esc(text(r))}</span>${del("activities",r.id,text(r))}</li>`).join("")}</ul>`;

const entryText = a => a.kind==="cardio" ? [(a.note ? a.note.replace(/ \(\d+ min\)$/,"") : "Run")+":", [mins(a) && mins(a)+" min", a.amount && a.amount+" km"].filter(Boolean).join(", ")].join(" ").replace(/: $/,"")
  : a.kind==="reading" ? a.amount+" pages"+(db.books.find(b => b.id===a.book_id)?.title ? ", "+db.books.find(b => b.id===a.book_id).title : "") : a.note || "Strength session";
function habitCard(p){
  const c = p.toLowerCase(), st = streak(p);
  return `<section class="card ${c}"><div class="row"><h3>${named("box|"+p+"|habit", p)}</h3><span class="muted"><i class="key" style="background:${p==="Naura"?"#C9557A":"#F0BE62"}"></i>Step ${steps(p)} of 52${st>1?`<span class="wide">, ${st} weeks in a row</span>`:""}</span></div><div class="tiles">${KINDS.map(k => {
    const rows = logsOf(p,k), met = isMet(p,k), skip = !met && isSkipped(p,k), pages = sum(rows,a => +a.amount), frac = met ? 1 : k==="reading" ? pages/READ_GOAL : 0;
    const min = sum(rows,mins), km = sum(rows,a => +a.amount||0);
    const value = skip ? "Skipped this week" : k==="reading" ? pages+" of "+READ_GOAL+" pages" : !rows.length ? "Not yet"
      : k==="cardio" ? [min && min+" min", km && +km.toFixed(2)+" km"].filter(Boolean).join(", ")+(rows.length>1 ? ` in ${rows.length} sessions` : rows[0].note ? " "+rows[0].note.replace(/ \(\d+ min\)$/,"").toLowerCase() : " run")
      : k==="strength" ? rows.length+(rows.length>1?" sessions":" session") : rows.at(-1).note;
    const col = met ? `var(--ring${p[0]})` : `var(--ring${p[0]})`, verb = {cardio:"Log cardio",reading:"Add pages",learning:"Log learning",strength:"Log session"}[k];
    const skipB = `<button type="button" class="ghost" data-skip="${p}|${k}" aria-label="${skip?"Undo skip":"Skip"}: ${KNAME[k]}, ${p}">${skip?"Undo skip":"Skip"}</button>`;
    return `<div class="tile ${c}${met?" done":""}${skip?" skipd":""}"><div class="in"><svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="19" fill="none" stroke="${met?"transparent":"var(--track)"}" stroke-width="5"/><circle class="ring" cx="23" cy="23" r="19" fill="none" stroke="${frac?col:"none"}" stroke-width="5" stroke-linecap="round" stroke-dasharray="119.4" stroke-dashoffset="${119.4*(1-frac)}" transform="rotate(-90 23 23)"/>${met||skip?`<path d="${met?"M15 24 L21 30 L32 18":"M16 23 H30"}" fill="none" stroke="${col}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`:""}</svg><div><b>${KNAME[k]}</b><small>${esc(value)}</small></div></div>
      <div class="acts">${skip ? skipB : (k==="strength" && rows.length ? step("strength",p,-1,"strength session")+step("strength",p,1,"strength session")+`<button type="button" data-open="${p}|${k}">View</button>` : `<button type="button" data-open="${p}|${k}">${met?"View or add":verb}</button>`)+(met?"":skipB)}</div></div>`; }).join("")}</div></section>`;
}
function extras(){
  const met = PEOPLE.flatMap(p => KINDS.map(k => [p, isMet(p,k) ? 1 : isSkipped(p,k) ? 2 : 0])), d = met.filter(m => m[1]===1).length, s = met.filter(m => m[1]===2).length;
  return `<section class="card"><h3>Together this week</h3><div class="muted">${d} of 8 habits done${s?`, ${s} skipped`:""}</div><div class="blocks">${met.map(([p,v]) => `<i style="background:${v===1?(p==="Naura"?"#DB8299":"#F0C67A"):v===2?"var(--line)":""}"></i>`).join("")}</div></section>
  <section class="card"><h3>Notes to each other</h3>${PEOPLE.map(p => `<div class="row"><div><strong>From ${p}</strong><p class="note">${noteRow(p) ? esc(noteRow(p).title) : '<span class="muted">Nothing yet this week</span>'}</p></div><button type="button" class="pen" data-note="${p}" aria-label="Write a note from ${p}" title="Write a note">✎</button></div>`).join("")}</section>`;
}
const lastRun = new Set();
function paintScene(){
  const open = Object.fromEntries(PEOPLE.map(p => [p, KINDS.map(k => isMet(p,k))])), flat = PEOPLE.flatMap(p => KINDS.filter(k => isMet(p,k)).map(k => p+k+week));
  const fresh = lastRun.week===week && flat.some(x => !lastRun.has(x)); lastRun.clear(); flat.forEach(x => lastRun.add(x)); lastRun.week = week;
  Scene.update(open, Object.fromEntries(PEOPLE.map(p => [p, steps(p)]))); if(fresh && page()==="week") Scene.petals(2);
  const left = PEOPLE.flatMap(p => KINDS.filter(k => !isMet(p,k) && !isSkipped(p,k))).length, no = Math.round((parse(week)-parse(FIRST))/6048e5)+1;
  $("#weekText").textContent = `Week ${no} of 52. ` + (left ? `${left} habit${left>1?"s":""} still to go.` : "Everything is done.");
}

function goalHtml(g, box){
  const edit = `<button type="button" class="pen" data-goal-edit="${esc(g.id)}" data-box="${box}" data-person="${esc(g.person)}" aria-label="Edit ${esc(g.title)}" title="Edit">✎</button>`;
  const row = (left,right,rest="") => `<div class="habit goal"><div class="row"><span class="name">${left}</span><span class="row">${right}${edit}</span></div>${rest}</div>`;
  if(g.type==="check")
    return row(`<label><input type="checkbox" data-check="${esc(g.id)}" ${g.done?"checked":""}> <span class="${g.done?"done":""}">${esc(g.title)}</span></label>`,"");
  if(g.type==="books"){
    const mine = db.books.filter(b => b.person===g.person && finished(b));
    const count = (l,n) => step("book", g.person+"|"+l, n, l==="Other" ? "book" : l+" book", n<0 && !mine.some(b => l==="Other" || b.language===l));
    const langs = [["English",split(g)[0]],["Indonesian",split(g)[1]]].filter(([,max]) => max);
    const total = pill(mine.length>=g.target, mine.length+" / "+g.target);
    return row(esc(g.title.replace(/ \(15 English, 10 Indonesian\)$/,"")), langs.length ? total : count("Other",-1)+total+count("Other",1),
      langs.length ? langs.map(([l,max]) => { const n = mine.filter(b => b.language===l).length;
        return `<div class="row langrow"><span class="muted">${l}</span><span class="row">${count(l,-1)}${pill(n>=max, n+" / "+max)}${count(l,1)}</span></div>${bar(n,max)}`; }).join("") : bar(mine.length,g.target));
  }
  const entries = db.goal_entries.filter(e => e.goal_id===g.id), names = entries.filter(e => e.title);
  return row(esc(g.title), step("count",g.id,-1,g.title,!entries.length)+pill(entries.length>=g.target, entries.length+" / "+g.target)+step("count",g.id,1,g.title), `${bar(entries.length,g.target)}
    <details data-list="${esc(g.id)}" ${openLists.has(g.id)?"open":""}><summary>Notes${names.length ? " ("+names.length+")" : ""}</summary>
    <ul>${names.map(e => `<li><span>${esc(e.title)}</span>${del("goal_entries",e.id,e.title)}</li>`).join("")}</ul>
    <form data-entry="${esc(g.id)}"><input name="title" type="text" placeholder="Name one, and count it" aria-label="Name one for ${esc(g.title)}" required><button>Add</button></form></details>`);
}
const addButton = (box,person,text) => `<button type="button" class="add" data-goal-add="${box}" data-person="${person}">+ ${text}</button>`;
const byMade = (a,b) => String(a.created_at||"").localeCompare(String(b.created_at||""));

function goalCard(p){
  const goals = db.goals.filter(g => g.person===p && !isSelf(g.section) && !isFurther(g.section));
  return `<div class="card ${p.toLowerCase()}"><h3>${named("box|"+p+"|main", p+"’s goals")}</h3>
    ${allThemes().map(t => { const list = goals.filter(g => sameTheme(themeOf(g),t)).sort(byMade); return list.length ? `<h4>${named("theme|"+t, t)}</h4>${list.map(g => goalHtml(g,"goal")).join("")}` : ""; }).join("") || '<div class="muted">No goals yet. Add one, pick a theme, and choose how to track it.</div>'}
    ${addButton("goal",p,"Add goal")}</div>`;
}
function projectCard(p){
  const list = db.goals.filter(g => g.person===p && isSelf(g.section)).sort(byMade);
  return `<div class="card self ${p.toLowerCase()}"><h3>${named("box|"+p+"|self", p+"’s self project")}</h3>
    ${list.map(g => goalHtml(g,"self")).join("") || '<div class="muted">No projects yet.</div>'}${addButton("self",p,"Add project")}</div>`;
}

function furtherColumn(p){
  const list = db.goals.filter(g => g.person===p && isFurther(g.section));
  return `<div class="card ideas ${p.toLowerCase()}"><h3>${named("box|"+p+"|further", p+"’s list")}</h3>
    <ul>${list.map(g => `<li><span>${esc(g.title)}</span>${del("goals",g.id,g.title)}</li>`).join("") || '<li class="muted">Nothing here yet.</li>'}</ul>
    <form data-goal="${p}" data-box="further"><input type="hidden" name="section" value="To look further">
    <input name="title" type="text" placeholder="Something to explore" aria-label="Add to ${p}’s list" required><button>+ Add</button></form></div>`;
}

const bookDay = () => { const t = iso(new Date()); return t < "2027-01-01" ? "2027-01-01" : t > "2027-12-31" ? "2027-12-31" : t; };
/* ---------- library: one bookcase, a shelf for each person ---------- */
const finished = b => b.status!=="reading" && !!b.finished_on?.startsWith("2027");
const BOOKCOL = [["#E7A6B2","#43182B"],["#F3DDB0","#43182B"],["#8FA9B8","#22303A"],["#F7EEDF","#43182B"],["#B8C6A6","#2C3A26"],["#C9708A","#fff"],["#E8B58F","#43182B"],["#7C86A8","#fff"]];
const hash = s => [...String(s)].reduce((h,c) => (h*31+c.charCodeAt(0))>>>0, 7);
const bookCol = b => BOOKCOL[(db.books.findIndex(x => x.id===b.id)*3+1)%BOOKCOL.length];   // neighbours get different colours
function cover(b){ const [bg,ink] = bookCol(b), long = Math.max(...(b.title||"Untitled book").split(/\s+/).map(w => w.length)); return `<div class="cover" style="background:${bg};color:${ink};font-size:${Math.max(11, Math.min(18, Math.floor(140/long)))}px">${esc(b.title||"Untitled book")}</div>`; }
const VASE = `<svg class="vase" width="62" height="128" viewBox="0 0 62 128" role="img" aria-label="A vase with a tulip and lily of the valley"><path d="M29 82 C27 58 25 42 23 32 M32 82 C32 62 36 46 44 44 C51 43 54 50 55 58" stroke="#A9BF94" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M29 80 C16 68 12 54 14 42 C23 52 28 66 29 80Z" fill="#9AB286"/><path d="M12 12 C11 26 16 33 23 33 C30 33 35 26 34 12 L28 18 L23 9 L18 18Z" fill="#EFA3B5"/><g fill="#FFF9EE"><circle cx="41" cy="50" r="4"/><circle cx="48" cy="52" r="4"/><circle cx="54" cy="61" r="4"/></g><path d="M25 78 H37 V86 C48 92 50 108 44 128 H18 C12 108 14 92 25 86Z" fill="#F6EBD6"/></svg>`;
let newSpine = null;
function library(){
  const sm = innerWidth<760, W = ($("#library").clientWidth || Math.min(innerWidth,1172)-40) - 56;
  $("#reading").innerHTML = PEOPLE.map(p => { const now = db.books.filter(b => b.person===p && b.status==="reading");
    return `<section class="card">${now.map(b => `<div class="reading"><button type="button" class="bare" data-book-view="${esc(b.id)}" aria-label="Open ${esc(b.title||"untitled book")}">${cover(b)}</button><div><div class="muted">${p} is reading</div><strong>${esc(b.title||"Untitled book")}</strong><div>Page ${b.page_now||0}${b.pages_total?" of "+b.pages_total:""}</div>${b.pages_total?`<div class="bar ${p.toLowerCase()}"><i style="width:${Math.min(100,(b.page_now||0)/b.pages_total*100)}%"></i></div>`:""}<button type="button" class="soft" data-pages="${esc(b.id)}">Update page</button></div></div>`).join("") || `<div class="muted">${p} has no book in progress.</div><button type="button" class="soft" data-book-add="${p}">Start a book</button>`}</section>`; }).join("");
  $("#library").innerHTML = PEOPLE.map(p => {
    const done = db.books.filter(b => b.person===p && finished(b)).sort((a,b) => a.finished_on.localeCompare(b.finished_on)||byMade(a,b)), goal = db.goals.find(g => g.person===p && g.type==="books"), vase = p==="Naura";
    // spines slim down a little for a big goal, so a whole year fits on one board
    const space = W-(vase?78:0), slot = Math.max(33, Math.min(44, Math.floor(space/Math.max(goal?.target||0, done.length, 1)))), boards = [[]]; let used = 0;
    done.forEach((b,i) => { const w = slot-3-(slot>35 ? [0,3,1,4,2][i%5] : i%2), [bg,ink] = bookCol(b), h = Math.min(166,Math.max([146,134,152,140,128,150,138][hash(b.id)%7],(b.title||"").length*7.4+24));
      if(!sm && used+w+3>space){ boards.push([]); used = 0; } used += w+3;
      boards.at(-1).push(`<button type="button" class="sp${newSpine===b.id?" new":""}" data-book-view="${esc(b.id)}" aria-label="${esc(b.title||"Untitled book")}${b.review?", with a review":""}" title="${esc(b.title||"Untitled book")}" style="width:${sm?Math.max(w,37):w}px;height:${h}px;background:${bg};color:${ink}"><span>${esc(b.title||"Untitled")}</span></button>`); });
    if(vase) boards[0].push(VASE);
    return `<div class="plate"><h3>${named("box|"+p+"|books", p)}</h3><span>${done.length}${goal?" of "+goal.target:""} book${(goal?.target??done.length)===1?"":"s"}</span><button type="button" data-book-add="${p}">Add book</button></div>${boards.map((b,i) => `<div class="board">${b.join("") || '<span class="none">Finished books will stand here.</span>'}</div><div class="plank"></div>`).join("")}`;
  }).join("");
  newSpine = null;
}

/* ---------- small dialogs ---------- */
const boxActions = (save,del="") => `<p class="err" role="alert"></p><div class="row actions">${del}<span class="row"><button type="button" class="ghost" data-close>Cancel</button><button>${save}</button></span></div>`;
function openBox(html){ const d = $("#box"); d.innerHTML = html; if(!d.open) d.showModal(); d.querySelector("input[type=text],input[type=number],textarea")?.focus(); }
const closeBox = () => $("#box").open && $("#box").close();
function openHabit(p,k){
  const rows = logsOf(p,k), other = cardioMode[p]==="other", now = db.books.filter(b => b.person===p && b.status==="reading");
  const mode = (m,t) => `<button type="button" data-cardio="${p}|${m}" aria-pressed="${cardioMode[p]===m}">${t}</button>`;
  const num = (name,text,extra) => `<label class="field">${text}<input name="${name}" type="number" ${extra}></label>`;
  const fields = k==="cardio" ? `<div class="seg" role="group" aria-label="Type of cardio">${mode("run","Run")}${mode("other","Other cardio")}</div>${other?'<label class="field">Activity<input name="note" type="text" maxlength="60" placeholder="Aerobics, cycling…" required></label>':""}<div class="langs">${num("minutes","Minutes",'min="1" step="1" required')}${num("amount",other?"Km (optional)":"Km",`min="0.01" step="0.01" ${other?"":"required"}`)}</div>`
    : k==="reading" ? num("amount","Pages read",'min="1" step="1" required')+(now.length?`<label class="field">Book<select name="book_id">${now.map(b => `<option value="${esc(b.id)}">${esc(b.title||"Untitled book")}</option>`).join("")}<option value="">Not on the shelf</option></select></label>`:"")
    : k==="strength" ? '<label class="field">What did you train? (optional)<input name="note" type="text" maxlength="200"></label>'
    : '<label class="field">What did you learn or make?<input name="note" type="text" maxlength="300" required></label>';
  openBox(`<form data-box="log" data-person="${p}" data-kind="${k}"><h3>${KNAME[k]}, ${p}</h3>${rows.length?`<ul class="logs">${rows.map(a => `<li><span>${esc(entryText(a))}</span>${del("activities",a.id,entryText(a))}</li>`).join("")}</ul>`:""}${fields}${boxActions({cardio:other?"Log cardio":"Log run",strength:"Log session",reading:"Add pages",learning:"Log learning"}[k])}</form>`);
}
function openNote(p){ openBox(`<form data-box="note" data-person="${p}"><h3>A note from ${p}</h3><label class="field">Note for this week<textarea name="text" maxlength="280" placeholder="Good luck this week!">${esc(noteRow(p)?.title||"")}</textarea></label>${boxActions("Save note")}</form>`); }
function openPages(id){ const b = db.books.find(x => x.id===id);
  openBox(`<form data-box="pages" data-id="${esc(id)}"><h3>${esc(b.title||"Untitled book")}</h3><label class="field">What page are you on now?<input name="page" type="number" min="1" ${b.pages_total?`max="${b.pages_total}"`:""} step="1" value="${b.page_now||""}" required></label><p class="muted" style="margin:0 0 14px">New pages also count toward this week’s ${READ_GOAL}.</p>${boxActions("Save page",`<button type="button" class="ghost" data-finish="${esc(id)}">I finished it</button>`)}</form>`); }
function openBook(p, id, finish){
  const b = id ? db.books.find(x => x.id===id) : {person:p,status:"reading",language:"English",title:""}, reading = b.status==="reading" && !finish;
  openBox(`<form data-box="book" data-person="${b.person}" data-id="${id||""}" data-finish="${finish?1:""}"><h3>${finish?"You finished it":id?"Edit book":"Add a book for "+p}</h3>
   <label class="field">Title<input name="title" type="text" maxlength="200" value="${esc(b.title)}" required></label>
   <fieldset><legend>Status</legend><div class="chips">${[["reading","Reading now"],["finished","Finished"]].map(([v,t]) => `<label class="chip"><input type="radio" name="status" value="${v}" ${(v==="reading")===reading?"checked":""}><span>${t}</span></label>`).join("")}</div></fieldset>
   <div class="langs"><label class="field">Language<select name="language">${["English","Indonesian","Other"].map(l => `<option ${l===b.language?"selected":""}>${l}</option>`).join("")}</select></label><label class="field">Total pages (optional)<input name="pages_total" type="number" min="1" step="1" value="${b.pages_total||""}"></label></div>
   <label class="field" data-when="reading">Page you are on<input name="page_now" type="number" min="0" step="1" value="${b.page_now||0}"></label>
   <div data-when="finished"><label class="field">Finished on<input name="finished_on" type="date" min="2027-01-01" max="2027-12-31" value="${b.finished_on||bookDay()}"></label>
   <fieldset><legend>Rating (optional)</legend><div class="stars">${[1,2,3,4,5].map(n => `<label>★<input type="radio" name="rating" value="${n}" aria-label="${n} star${n>1?"s":""}" ${+b.rating===n?"checked":""}></label>`).join("")}</div></fieldset>
   <label class="field">Review (optional)<textarea name="review" maxlength="3000" placeholder="What stayed with you?">${esc(b.review||"")}</textarea></label></div>
   ${boxActions(id?"Save":"Add book", id&&!finish?`<button type="button" class="ghost" data-del="books" data-id="${esc(id)}">Delete</button>`:"")}</form>`);
  bookFields();
}
function bookFields(){ const f = $("#box form"), s = f.status.value; f.querySelectorAll("[data-when]").forEach(e => { e.hidden = e.dataset.when!==s; }); f.querySelectorAll("[data-when] :is(input,textarea)").forEach(e => e.disabled = e.closest("[data-when]").hidden); }
function viewBook(id){ const b = db.books.find(x => x.id===id); if(!b) return; const day = b.finished_on && parse(b.finished_on).toLocaleDateString("en-GB",{day:"numeric",month:"long"});
  openBox(`<div class="rev">${cover(b)}<div><h3 style="margin:0">${esc(b.title||"Untitled book")}</h3><div class="muted">${b.person}, ${esc(b.language)}${b.pages_total?`, ${b.pages_total} pages`:""}</div><div class="muted">${b.status==="reading"?`Reading, page ${b.page_now||0}`:"Finished "+day}</div>${b.rating?`<div class="gold" role="img" aria-label="${b.rating} of 5 stars">${"★".repeat(b.rating)}${"☆".repeat(5-b.rating)}</div>`:""}${b.status==="reading"?"":`<p>${b.review?esc(b.review):'<span class="muted">No review yet.</span>'}</p>`}</div></div><div class="row actions"><span class="row"><button type="button" class="ghost" data-close>Close</button><button type="button" data-book-edit="${esc(b.id)}">${b.status==="reading"?"Edit":b.review?"Edit review":"Write a review"}</button></span></div>`); }
const fail = (f,m) => { f.querySelector(".err").textContent = m; return false; };
async function saveBox(f){
  const d = Object.fromEntries(new FormData(f)), p = f.dataset.person, n = k => d[k] ? +d[k] : null, t = k => (d[k]||"").trim();
  let job;
  if(f.dataset.box==="log"){
    const k = f.dataset.kind; if("note" in d && !t("note") && k!=="strength") return fail(f,"Type something first.");
    const b = d.book_id && db.books.find(x => x.id===d.book_id);
    job = async () => { const over = b && b.pages_total && (b.page_now||0)+n("amount")>b.pages_total;
      await write("insert","activities",{person:p,kind:k,week_start:week,amount:n("amount"),minutes:n("minutes"),note:t("note")||null,book_id:b?b.id:null});
      if(b) await write("update","books",{page_now:over?b.pages_total:(b.page_now||0)+n("amount")},b.id);
      if(b && b.pages_total && db.books.find(x => x.id===b.id).page_now>=b.pages_total) return b.id; };
  } else if(f.dataset.box==="note"){
    const old = noteRow(p); job = async () => { if(old && !t("text")) await write("delete","goals",null,old.id); else if(old) await write("update","goals",{title:t("text")},old.id); else if(t("text")) await write("insert","goals",{person:"_note",section:p+"|"+week,title:t("text"),type:"check",target:null}); };
  } else if(f.dataset.box==="pages"){
    const b = db.books.find(x => x.id===f.dataset.id), diff = n("page")-(b.page_now||0);
    job = async () => { await write("update","books",{page_now:n("page")},b.id); if(diff>0) await write("insert","activities",{person:b.person,kind:"reading",week_start:thisWeek(),amount:diff,minutes:null,note:null,book_id:b.id}); if(b.pages_total && n("page")>=b.pages_total) return b.id; };
  } else {
    if(!t("title")) return fail(f,"Type the title first.");
    const read = d.status==="reading", total = n("pages_total"); if(read && total && n("page_now")>total) return fail(f,"The page you are on is past the last page.");
    const old = db.books.find(x => x.id===f.dataset.id), row = {title:t("title"),language:d.language,status:d.status,pages_total:total,page_now:read?n("page_now")||0:total||old?.page_now||0,finished_on:read?null:d.finished_on||bookDay(),rating:read?old?.rating??null:n("rating"),review:read?old?.review??null:t("review")||null};
    const rest = f.dataset.finish && old && total ? total-(old.page_now||0) : 0;
    job = async () => { if(old){ newSpine = old.status==="reading" && !read ? old.id : null; await write("update","books",row,old.id); if(rest>0) await write("insert","activities",{person:old.person,kind:"reading",week_start:thisWeek(),amount:rest,minutes:null,note:null,book_id:old.id}); } else await write("insert","books",{person:p,...row}); };
  }
  const b = f.querySelector("button:not([type=button])"); b.disabled = true; let done;
  if(await attempt(async () => { done = await job(); })) done ? openBook(null,done,true) : closeBox();
  else { fail(f,"Not saved. Check your connection and try again."); b.disabled = false; }
}

/* ---------- charts ---------- */
const legend = totals => `<div class="legend">${PEOPLE.map(p => `<span><i class="key" style="background:${COLOR[p]}"></i>${p} ${totals[p]}</span>`).join("")}</div>`;
const niceMax = v => { const step = 10 ** Math.floor(Math.log10(Math.max(v,1))); return Math.max(4, Math.ceil(v/step)*step); };
const H=210, L=40, B=24, T=10; let W=460;
const fit = el => { W = Math.max(280, Math.min(620, el.clientWidth-36 || 460)); };
const grid = (max,whole) => [0,.5,1].filter(f => !whole || Number.isInteger(max*f)).map(f => { const y = H-B-f*(H-B-T); return `<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" stroke="var(--line)" opacity=".6"/><text x="${L-5}" y="${y+4}" text-anchor="end">${+(max*f).toFixed(1)}</text>`; }).join("");
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const MONTHNAMES = "January February March April May June July August September October November December".split(" ");
/* A week belongs to the month that holds most of its days; the year's first and last weeks stay in January and December. */
const monthOfWeek = w => w===FIRST ? 0 : w===LAST ? 11 : parse(addDays(w,3)).getMonth();
const weeksIn = m => { const out = []; for(let w=FIRST; w<=LAST; w=addDays(w,7)) if(monthOfWeek(w)===m) out.push(w); return out; };
let period = String(monthOfWeek(thisWeek()));   // "year" or a month number
const shortDay = d => parse(d).toLocaleDateString("en-GB",{day:"numeric",month:"short"});
/* weekly bars for one month: values[person][week] */
function weekBars(weeks, values, unit, name){
  const max = niceMax(Math.max(...values.flat())), slot = (W-L)/weeks.length, bw = Math.min(34,(slot-18)/2), B2 = 24, base = H-B2, y = v => v/max*(base-T-14);
  const marks = [0,.5,1].filter(f => unit!=="" || Number.isInteger(max*f)).map(f => { const yy = base-y(max*f); return `<line x1="${L}" x2="${W}" y1="${yy}" y2="${yy}" stroke="var(--line)" opacity=".6"/><text x="${L-7}" y="${yy+4}" text-anchor="end">${+(max*f).toFixed(1)}</text>`; }).join("");
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${name} by week, ${MONTHNAMES[+period]}">${marks}${weeks.map((w,i) => { const mid = L+(i+.5)*slot, now = w===thisWeek();
    return PEOPLE.map((p,j) => { const v = values[j][i], h = y(v), x = mid+(j?2:-bw-2); return v ? `<path d="M${x} ${base}V${base-h+4}q0 -4 4 -4H${x+bw-4}q4 0 4 4V${base}Z" fill="${COLOR[p]}"><title>${p}, week ${i+1}, ${shortDay(w)} to ${shortDay(addDays(w,6))}: ${+v.toFixed(2)}${unit}</title></path><text x="${x+bw/2}" y="${base-h-5}" text-anchor="middle">${+v.toFixed(1)}</text>` : ""; }).join("")
      +`<text x="${mid}" y="${H-5}" text-anchor="middle" ${now?'style="font-weight:700;fill:var(--ink)"':""}>Week ${i+1}</text>`; }).join("")}</svg>`;
}

function cardioChart(){
  fit($("#kmChart"));
  const byKm = chartMode==="km", unit = byKm ? " km" : " min", value = a => byKm ? +a.amount : mins(a);
  const rows = db.activities.filter(a => a.kind==="cardio" && (!byKm || isRun(a)) && a.week_start>=FIRST && a.week_start<=LAST && (period==="year" || monthOfWeek(a.week_start)===+period));
  const weeks = []; for(let w=FIRST; w<=LAST; w=addDays(w,7)) weeks.push(w);
  const lastLogged = rows.reduce((m,a) => a.week_start>m ? a.week_start : m, thisWeek());
  const series = PEOPLE.map(p => { let sum=0; return weeks.filter(w => w<=lastLogged).map(w => sum += rows.filter(a => a.person===p && a.week_start===w).reduce((s,a) => s + value(a), 0)); });
  const totals = Object.fromEntries(PEOPLE.map((p,i) => [p, +(series[i].at(-1)||0).toFixed(1)+unit]));
  const total = series.reduce((s,a) => s+(a.at(-1)||0), 0);
  const max = niceMax(Math.max(...series.flat()));
  const x = i => L+4 + i*(W-L-10)/(weeks.length-1), y = v => H-B - v/max*(H-B-T);
  const month = period!=="year" && weeksIn(+period);
  const chart = month ? weekBars(month, PEOPLE.map(p => month.map(w => rows.filter(a => a.person===p && a.week_start===w).reduce((s,a) => s + value(a), 0))), unit, byKm ? "Running distance" : "Cardio minutes") : `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative${unit}: Naura ${totals.Naura}, Farrel ${totals.Farrel}">${grid(max)}
    ${series.map((s,i) => `<polyline fill="none" stroke="${COLOR[PEOPLE[i]]}" stroke-width="3" stroke-linejoin="round" ${i?'stroke-dasharray="7 4"':""} points="${s.map((v,j) => x(j)+","+y(v)).join(" ")}"/>` + s.map((v,j) => `<circle cx="${x(j)}" cy="${y(v)}" r="3" fill="${COLOR[PEOPLE[i]]}"><title>${PEOPLE[i]}, week of ${weeks[j]}: ${+v.toFixed(2)}${unit}</title></circle>`).join("")).join("")}
    ${MONTHS.map((m,i) => `<text x="${L+4+(i+.5)*(W-L-10)/12}" y="${H-5}" text-anchor="middle">${m}</text>`).join("")}</svg>`;
  $("#kmChart").innerHTML = `<div class="chead"><h3>Cardio</h3><div class="seg" role="group" aria-label="What the chart shows">${[["min","Minutes"],["km","Running km"]].map(([m,t]) => `<button type="button" data-chart="${m}" aria-pressed="${chartMode===m}">${t}</button>`).join("")}</div></div>
    <div class="big">${+total.toFixed(1)}${unit}</div>${legend(totals)}<div class="muted">${PEOPLE.map(p => { const n = rows.filter(a => a.person===p).length; return `${p}: ${n} ${byKm?"run":"session"}${n===1?"":"s"}`; }).join(", ")}</div>
    ${chart}`;
}

function bookChart(){
  fit($("#bookChart"));
  const month = period!=="year" && weeksIn(+period), weekOf = b => clampWeek(monday(parse(b.finished_on)));
  const all = db.books.filter(finished), list = month ? all.filter(b => month.includes(weekOf(b))) : all;
  const counts = PEOPLE.map(p => MONTHS.map((_,m) => list.filter(b => b.person===p && +b.finished_on.slice(5,7)===m+1).length));
  const totals = Object.fromEntries(PEOPLE.map((p,i) => [p, counts[i].reduce((a,b) => a+b)]));
  const max = niceMax(Math.max(...MONTHS.map((_,m) => counts[0][m]+counts[1][m])));
  const step = (W-L)/12, unit = (H-B-T)/max;
  const chart = month ? weekBars(month, PEOPLE.map(p => month.map(w => list.filter(b => b.person===p && weekOf(b)===w).length)), "", "Books completed") : `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Books per month: Naura ${totals.Naura}, Farrel ${totals.Farrel}">${grid(max,true)}
    ${MONTHS.map((m,i) => { let top = H-B; return PEOPLE.map((p,j) => { const h = counts[j][i]*unit; top -= h; return h ? `<rect x="${L+i*step+7}" y="${top}" width="${step-14}" height="${h}" fill="${COLOR[p]}"><title>${p}, month ${i+1}: ${counts[j][i]}</title></rect>` : ""; }).join("") + `<text x="${L+(i+.5)*step}" y="${H-5}" text-anchor="middle">${m}</text>`; }).join("")}</svg>`;
  $("#bookChart").innerHTML = `<div class="chead"><h3>Books completed</h3></div><div class="big">${list.length} book${list.length===1?"":"s"}</div>${legend(totals)}<div class="muted">${PEOPLE.map(p => { const g = db.goals.find(x => x.person===p && x.type==="books"); return `${p}: ${g ? `${Math.max(0,g.target-all.filter(b => b.person===p).length)} to go` : "no goal yet"}`; }).join(", ")}</div>
    ${chart}`;
}

function render(){
  const fmt = s => parse(s).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
  $("#today").hidden = week===thisWeek();
  $("#weekLabel").textContent = `${fmt(week)} – ${fmt(addDays(week,6))}`;
  // Keep anything half-typed when the page redraws
  const key = f => JSON.stringify(f.dataset);
  const drafts = {};
  document.querySelectorAll("#app form").forEach(f => drafts[key(f)] = [...f.elements].map(e => e.value));
  $("#daily").innerHTML = Journal.card();
  $("#habits").innerHTML = PEOPLE.map(habitCard).join("");
  const bucket = db.goals.filter(g => g.person==="Both");
  $("#bucket").innerHTML = bucket.sort(byMade).map(g => goalHtml(g,"bucket")).join("") + addButton("bucket","Both","Add bucket list item");
  $("#goals").innerHTML = PEOPLE.map(goalCard).join("") + PEOPLE.map(projectCard).join("");
  $("#further").innerHTML = PEOPLE.map(furtherColumn).join("");
  $("#extras").innerHTML = extras();
  library(); paintScene();
  document.querySelectorAll("#app form").forEach(f => drafts[key(f)]?.forEach((v,i) => { const e=f.elements[i]; if(e && e.type!=="hidden" && v) e.value=v; }));
  document.querySelectorAll("[data-label]").forEach(h => h.innerHTML = named(h.dataset.label, h.dataset.default));
  cardioChart(); bookChart();
}

/* ---------- pages and night colours ---------- */
const PAGES = ["week","goals","books","progress"], page = () => PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : "week";
function showPage(){ const p = page(); document.querySelectorAll("[data-page]").forEach(s => s.hidden = s.dataset.page!==p); document.querySelectorAll("#tabs a").forEach(a => a.hash==="#"+p ? a.setAttribute("aria-current","page") : a.removeAttribute("aria-current")); }
addEventListener("hashchange", () => { showPage(); if(!$("#app").hidden) render(); scrollTo(0,0); });
let lastW = innerWidth; addEventListener("resize", () => { if(innerWidth!==lastW){ lastW = innerWidth; if(!$("#app").hidden) render(); } });
/* Each person's own clock picks the scene; the menu can hold one still. */
const timeNow = () => { const d = new Date(), h = d.getHours()+d.getMinutes()/60; return h>=5 && h<10 ? "morning" : h>=10 && h<16 ? "day" : h>=16 && h<18.5 ? "sunset" : "night"; };
let held = "auto"; try{ held = localStorage.getItem("dash2027-scene") || "auto"; }catch(e){}
if(!["auto","morning","day","sunset","night"].includes(held)) held = "auto";
const sceneTime = () => held==="auto" ? timeNow() : held;
function setTime(){ const t = sceneTime(); document.body.classList.toggle("night", t==="night"); Scene.sky(t); $("#greet").textContent = {morning:"Good morning",day:"Good afternoon",sunset:"Good afternoon",night:"Good evening"}[t]+", you two"; }
$("#period").innerHTML = '<option value="year">Whole year</option>'+MONTHNAMES.map((m,i) => `<option value="${i}">${m}</option>`).join(""); $("#period").value = period;
$("#period").onchange = ev => { period = ev.target.value; cardioChart(); bookChart(); };
$("#sceneTime").value = held;
$("#sceneTime").onchange = ev => { held = ev.target.value; try{ localStorage.setItem("dash2027-scene", held); }catch(e){} setTime(); };
setTime(); setInterval(setTime, 60000);
document.addEventListener("visibilitychange", () => { if(!document.hidden) setTime(); });
$("#box").addEventListener("change", ev => { if(ev.target.name==="status") bookFields(); });

/* ---------- events ---------- */
document.addEventListener("submit", async ev => {
  ev.preventDefault();
  if(ev.target.id==="goalForm") return saveGoal(ev.target);
  if(ev.target.dataset.vault) return Journal.submit(ev.target);
  if(ev.target.dataset.box && ev.target.closest("#box")) return saveBox(ev.target);
  const f = ev.target, d = Object.fromEntries(new FormData(f));
  for(const k in d) d[k] = d[k].trim?.() ?? d[k];
  if(f.id==="login"){
    const {error} = await sb.auth.signInWithPassword(d);
    return error ? banner(error.message) : start();
  }
  if(f.dataset.rename){
    const key = f.dataset.rename, old = labelRow(key), name = d.name;
    const reset = !name || name===f.dataset.default;
    if(reset && !old) return render();
    await attempt(() => reset ? write("delete","goals",null,old.id)
      : old ? write("update","goals",{title:name},old.id)
      : write("insert","goals",{person:"_label", section:key, title:name, type:"check", target:null}));
    return;
  }
  let table, row;
  if(f.dataset.entry){ if(!d.title) return; table="goal_entries"; row={goal_id:f.dataset.entry, title:d.title}; }
  else if(f.dataset.goal){ if(!d.title || !d.section) return; table="goals"; row={person:f.dataset.goal, section:d.section, title:d.title, type:"check", target:null}; }
  else return;
  const button = f.querySelector("button:not([type=button])"); button.disabled = true;
  const sent = [...f.elements].map(e => e.value);
  f.reset();
  if(!await attempt(() => write("insert", table, row))){
    [...f.elements].forEach((e,i) => e.value = sent[i]); button.disabled = false;
  }
});
document.addEventListener("click", async ev => {
  const pen = ev.target.closest("[data-pen]");
  if(pen){
    const key = pen.dataset.pen, def = pen.dataset.default;
    pen.parentElement.innerHTML = `<form data-rename="${esc(key)}" data-default="${esc(def)}"><input name="name" type="text" maxlength="60" value="${esc(label(key,def))}" aria-label="New name"><button>Save</button><button type="button" data-cancel>Cancel</button></form>`;
    return document.querySelector(`form[data-rename="${CSS.escape(key)}"] input`).select();
  }
  const hit = k => ev.target.closest(`[data-${k}]`);
  if(Journal.click(ev)) return;
  if(hit("close")) return closeBox();
  if(hit("open")) return openHabit(...hit("open").dataset.open.split("|"));
  if(hit("note")) return openNote(hit("note").dataset.note);
  if(hit("pages")) return openPages(hit("pages").dataset.pages);
  if(hit("finish") && hit("finish").matches("button")) return openBook(null,hit("finish").dataset.finish,true);
  if(hit("book-add")) return openBook(hit("book-add").dataset.bookAdd);
  if(hit("book-view")) return viewBook(hit("book-view").dataset.bookView);
  if(hit("book-edit")) return openBook(null,hit("book-edit").dataset.bookEdit);
  if(ev.target.closest("[data-cancel]")) return render();
  const mode = ev.target.closest("[data-cardio]");
  if(mode){ const [p,m] = mode.dataset.cardio.split("|"); cardioMode[p] = m; return openHabit(p,"cardio"); }
  const add = ev.target.closest("[data-goal-add]"), edit = ev.target.closest("[data-goal-edit]");
  if(add) return openGoal(add.dataset.goalAdd, add.dataset.person);
  if(edit) return openGoal(edit.dataset.box, edit.dataset.person, edit.dataset.goalEdit);
  if(ev.target.id==="goalCancel") return $("#goalBox").close();
  if(ev.target.id==="goalDelete"){
    const id = $("#goalForm").dataset.id, g = db.goals.find(x => x.id===id); $("#goalBox").close();
    if(g && await ask(`Delete “${g.title}” and its progress?`)) attempt(() => write("delete","goals",null,id));
    return;
  }
  const view = ev.target.closest("[data-chart]");
  if(view){ chartMode = view.dataset.chart; cardioChart(); return document.querySelector(`[data-chart="${chartMode}"]`).focus(); }
  const sk = ev.target.closest("[data-skip]");
  if(sk){
    sk.disabled = true;
    const key = skipKey(...sk.dataset.skip.split("|")), rows = skipRows(key);
    const ok = await attempt(async () => {
      if(!rows.length) await write("insert","goals",{person:"_skip", section:key, title:"Skipped", type:"check", target:null});
      for(const r of rows) await write("delete","goals",null,r.id);
    });
    if(!ok) sk.disabled = false;
    return;
  }
  const s = ev.target.closest(".step");
  if(s?.dataset.book){
    const [p,lang] = s.dataset.book.split("|");
    if(+s.dataset.sign > 0) return attempt(() => write("insert","books",{person:p, title:"", language:lang, status:"finished", finished_on:bookDay()}));
    const rows = db.books.filter(b => b.person===p && finished(b) && (lang==="Other" || b.language===lang));
    const last = rows.filter(b => !b.title).at(-1) ?? rows.at(-1);
    if(last && (!last.title || await ask(`Remove “${last.title}”?`))) attempt(() => write("delete","books",null,last.id));
    return;
  }
  if(s){
    const add = +s.dataset.sign > 0, id = s.dataset.count, p = s.dataset.strength;
    const table = id ? "goal_entries" : "activities";
    if(add) return attempt(() => write("insert", table, id ? {goal_id:id, title:""} : {person:p, kind:"strength", week_start:week, amount:null, minutes:null, note:null}));
    const rows = db[table].filter(r => id ? r.goal_id===id : r.person===p && r.kind==="strength" && r.week_start===week);
    const last = rows.filter(r => !(r.title || r.note)).at(-1) ?? rows.at(-1);
    const text = last?.title || last?.note;
    if(last && (!text || await ask(`Remove “${text}”?`))) attempt(() => write("delete", table, null, last.id));
    return;
  }
  const b = ev.target.closest("[data-del]");
  if(b && await ask("Delete this item?")){
    const {del:table,id} = b.dataset, a = table==="activities" && db.activities.find(x => x.id===id), bk = a?.book_id && db.books.find(x => x.id===a.book_id);
    if(await attempt(async () => { await write("delete",table,null,id); if(bk?.status==="reading") await write("update","books",{page_now:Math.max(0,(bk.page_now||0)-a.amount)},bk.id); }) && $("#box").open) a ? openHabit(a.person,a.kind) : closeBox();
  }
});
$("#goalForm").addEventListener("input", () => { $("#goalError").textContent = ""; });
$("#goalForm").addEventListener("change", ev => {
  const f = ev.currentTarget;
  if(ev.target.name==="type") f.dataset.touched = "1";
  if(ev.target.name==="theme" && !f.dataset.touched) f.querySelector(`[name=type][value=${ev.target.value==="Reading" ? "books" : "check"}]`).checked = true;
  goalFields();
  if(ev.target.name==="theme" && ev.target.value==="Other") f.own_theme.focus();
});
document.addEventListener("toggle", ev => { const id = ev.target.dataset?.list; if(id) ev.target.open ? openLists.add(id) : openLists.delete(id); }, true);
document.addEventListener("change", ev => {
  const id = ev.target.dataset?.check;
  if(id) attempt(() => write("update","goals",{done:ev.target.checked},id));
});
$("#prev").onclick = () => { week = clampWeek(addDays(week,-7)); render(); };
$("#next").onclick = () => { week = clampWeek(addDays(week,7)); render(); };
$("#today").onclick = () => { week = thisWeek(); render(); };
$("#logout").onclick = async () => { await sb.auth.signOut(); location.reload(); };
document.addEventListener("visibilitychange", () => { if(!document.hidden && sb && !$("#app").hidden && !$("form[data-rename]") && !document.querySelector("dialog[open]")) attempt(reload); });

async function start(){
  banner("");
  if(!SUPABASE_URL || !SUPABASE_KEY){
    db = loadLocal(); $("#app").hidden = false; render();
    return banner("Preview mode: Supabase is not connected yet, so entries stay in this browser only and may not be kept.");
  }
  if(SUPABASE_KEY.startsWith("sb_secret_")) return banner("That is a secret key. Use the publishable key instead.");
  if(!window.supabase) return banner("Could not load the Supabase library. Check your internet connection and refresh.");
  sb = sb || window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const {data:{session}} = await sb.auth.getSession();
  $("#login").hidden = !!session; $("#logout").hidden = !session; $("#app").hidden = !session;
  if(session) await attempt(async () => {
    await reload();
    if(!db.goals.some(g => !g.person.startsWith("_"))) banner(`Signed in as ${session.user.email}, but no goals were found. Check that this email is the one written in setup.sql and that the script has been run.`);
  });
}
Journal.init();
showPage();
start();
