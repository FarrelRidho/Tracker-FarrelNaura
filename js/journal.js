/* Daily check-in: everyone can see THAT someone wrote today, only the person with the code can read WHAT.
   The text is encrypted in this browser (AES-256-GCM) before it is saved. The secret code is never saved or sent.
   Each person has one random key that encrypts their entries. That key is itself locked with their code (PBKDF2, 600,000 rounds),
   so changing the code only re-locks the key. Without the code nobody can open the entries, and the code cannot be recovered. */
const Journal = (() => {
  const ROUNDS = 600000, MIN = 8, PAD = 1024, enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = a => { let s = ""; for(const x of new Uint8Array(a)) s += String.fromCharCode(x); return btoa(s); };
  const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  const ready = () => !!globalThis.crypto?.subtle;
  const gcm = (iv,about) => ({name:"AES-GCM", iv, additionalData:enc.encode("dash2027|"+about)});

  async function codeKey(code, salt){
    const k = await crypto.subtle.importKey("raw", enc.encode(code.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({name:"PBKDF2", hash:"SHA-256", salt, iterations:ROUNDS}, k, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
  }
  const useKey = bytes => crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt","decrypt"]);
  async function lockKey(p, bytes, code){
    const salt = rand(16), iv = rand(12), k = await codeKey(code, salt);
    return {person:p, salt:b64(salt), iv:b64(iv), locked_key:b64(await crypto.subtle.encrypt(gcm(iv,"key|"+p), k, bytes))};
  }
  async function unlockKey(row, code){   // throws when the code is wrong
    const k = await codeKey(code, raw(row.salt));
    return new Uint8Array(await crypto.subtle.decrypt(gcm(raw(row.iv),"key|"+row.person), k, raw(row.locked_key)));
  }
  /* text is padded to blocks of 1 KB, so its length gives little away */
  async function seal(p, day, text){
    const t = enc.encode(text), n = new Uint8Array(Math.ceil((t.length+4)/PAD)*PAD); new DataView(n.buffer).setUint32(0, t.length); n.set(t,4);
    const iv = rand(12); return {iv:b64(iv), secret:b64(await crypto.subtle.encrypt(gcm(iv,p+"|"+day), open.key, n))};
  }
  async function unseal(r){
    const n = await crypto.subtle.decrypt(gcm(raw(r.iv),r.person+"|"+r.day), open.key, raw(r.secret));
    return dec.decode(new Uint8Array(n, 4, new DataView(n).getUint32(0)));
  }

  let open = null;   // {p, bytes, key}: lives only while the box is open
  const box = () => $("#box"), today = () => iso(new Date());
  const keyRow = p => db.journal_keys.find(r => r.person===p);
  const entry = (p,day) => db.journal.find(r => r.person===p && r.day===day);
  const nice = (day,o={weekday:"long",day:"numeric",month:"long"}) => parse(day).toLocaleDateString("en-GB",o);

  /* ---------- the card on "This week" ---------- */
  /* a tulip for every day written: pink for Naura, yellow for Farrel */
  const tulip = p => { const [c,d] = p==="Naura" ? ["#E58BA2","#CF6783"] : ["#F2C25E","#DDA032"];
    return `<svg viewBox="0 0 34 34"><path d="M17 18 V31" stroke="#6E9468" stroke-width="2.2" stroke-linecap="round"/><path d="M17 30 C10 29 7.5 24.5 7.5 19.5 C13 21 16.5 25 17 30Z M17 30 C24 29 26.5 25.5 26.5 21 C21 22 17.5 25.5 17 30Z" fill="#86AB7C"/><path d="M9.5 6 C12 7 13.5 8.5 14 10 C14.5 7.5 15.5 5 17 3 C18.5 5 19.5 7.5 20 10 C20.5 8.5 22 7 24.5 6 C26 13 24 20 17 20 C10 20 8 13 9.5 6Z" fill="${c}"/><path d="M17 3 C13.3 8 13 15 17 20 C21 15 20.7 8 17 3Z" fill="${d}"/></svg>`; };
  function card(){
    const now = today(), mon = monday(new Date());
    return PEOPLE.map(p => { const done = !!entry(p,now), any = db.journal.some(r => r.person===p);
      const days = [0,1,2,3,4,5,6].map(i => { const d = addDays(mon,i), on = !!entry(p,d); return `<li class="${on?"on":""}${d===now?" now":""}"><i aria-hidden="true">${on?tulip(p):""}</i><span aria-hidden="true">${"MTWTFSS"[i]}</span><span class="sr">${nice(d)}: ${on?"checked in":d>now?"still to come":"no check-in"}</span></li>`; }).join("");
      return `<section class="card daily ${p.toLowerCase()}"><div class="row"><h3>${p}</h3><span class="muted">${done?"Checked in today":"Not yet today"}</span></div><ul class="days">${days}</ul>
        <div class="acts"><button type="button" data-daily="${p}|write">${done?"Edit today":"Write today"}</button>${any?`<button type="button" class="ghost" data-daily="${p}|read">Read</button>`:""}</div></section>`; }).join("");
  }

  /* ---------- the boxes ---------- */
  const code = (name,text,min) => `<label class="field">${text}<input name="${name}" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" ${min?`minlength="${MIN}"`:""} required></label>`;
  const show = `<label class="showcode"><input type="checkbox" data-showcode> Show the code</label>`;
  const end = (save,extra="") => boxActions(save,extra);
  const form = (step,p,then,inner) => { openBox(`<form data-vault="${step}" data-person="${p}" data-then="${then}">${inner}</form>`); box().querySelector("textarea,input:not([type=checkbox])")?.focus(); };
  function go(p, then){
    if(!ready()) return openBox(`<h3>${p}’s check-in</h3><p>This browser cannot lock text safely, so the check-in is switched off here. Open the dashboard from its https address in an up-to-date browser.</p><div class="row actions"><span class="row"><button type="button" data-close>Close</button></span></div>`);
    if(open?.p===p) return then==="read" ? read(p) : then==="change" ? change(p) : compose(p);
    if(!keyRow(p)) return setup(p);
    form("unlock",p,then,`<h3>${p}’s secret code</h3><p class="muted">${then==="read"?"Enter it to read your entries.":"Enter it to write about today."}</p>${code("code","Secret code")}${show}${end("Unlock",`<button type="button" class="ghost" data-forgot="${p}">Forgot it?</button>`)}`);
  }
  const setup = p => form("setup",p,"write",`<h3>Choose ${p}’s secret code</h3><p>Your entries are locked with this code. Others only see that you checked in.</p><p><strong>Keep it somewhere safe.</strong> Nobody can recover it, so without it your entries can’t be opened again.</p>${code("code",`Secret code, at least ${MIN} characters`,1)}${code("again","Type it again",1)}${show}<p class="muted">A few words together are harder to guess than a date or a PIN.</p>${end("Lock with this code")}`);
  const change = p => form("change",p,"read",`<h3>Change ${p}’s secret code</h3><p class="muted">Your entries stay. Only the new code will open them.</p>${code("code",`New code, at least ${MIN} characters`,1)}${code("again","Type it again",1)}${show}${end("Change code")}`);
  const forgot = p => form("wipe",p,"write",`<h3>Forgot the code?</h3><p>It can’t be recovered, and ${p}’s entries can’t be opened without it. You can only delete all of ${p}’s check-ins and start again with a new code.</p><label class="field">To do that, type DELETE<input name="sure" type="text" autocomplete="off" required></label>${end("Delete all and start again")}`);
  async function compose(p){
    const day = today(), r = entry(p,day); let text = "";
    if(r) try{ text = await unseal(r); }catch(e){ return broken(p); }
    if(open?.p!==p) return;
    form("write",p,"write",`<h3>${nice(day)}</h3><label class="field">How was today, ${p}?<textarea name="text" class="long" maxlength="10000" required></textarea></label><p class="muted">Locked with your code before it is saved.</p>${end(r?"Save":"Check in",`<button type="button" class="ghost" data-daily="${p}|read">Past entries</button>`)}`);
    const t = box().querySelector("textarea"); t.value = t.defaultValue = text; box().querySelector("form").dataset.day = day;
  }
  async function read(p){
    const rows = db.journal.filter(r => r.person===p).sort((a,b) => b.day.localeCompare(a.day));
    const texts = await Promise.all(rows.map(r => unseal(r).catch(() => null))); if(open?.p!==p) return;
    openBox(`<h3>${p}’s entries</h3><div class="entries">${rows.length ? rows.map((r,i) => `<article><div class="row"><strong>${nice(r.day)}</strong><button type="button" class="x" data-daily-del="${esc(r.id)}" aria-label="Delete ${nice(r.day)}" title="Delete">✕</button></div><p>${texts[i]===null ? '<span class="muted">This entry can’t be opened with this code.</span>' : esc(texts[i])}</p></article>`).join("") : '<p class="muted">Nothing written yet.</p>'}</div>
      <div class="row actions"><button type="button" class="ghost" data-daily="${p}|change">Change code</button><span class="row"><button type="button" class="ghost" data-daily="${p}|write">Write today</button><button type="button" data-close>Lock and close</button></span></div>`);
    box().scrollTop = 0;
  }
  const broken = p => openBox(`<h3>Can’t open today’s entry</h3><p>It was not locked with ${p}’s current code, so it is left untouched.</p><div class="row actions"><span class="row"><button type="button" data-daily="${p}|read">Past entries</button></span></div>`);

  async function submit(f){
    const d = Object.fromEntries(new FormData(f)), {vault:step, person:p, then} = f.dataset, b = f.querySelector("button:not([type=button])"), label = b.textContent;
    const stop = m => { b.disabled = false; b.textContent = label; return fail(f,m); };
    const c = (d.code||"").trim(); fail(f,"");
    if(step==="setup" || step==="change"){
      if(c.length<MIN) return stop(`Use at least ${MIN} characters.`);
      if(c!==(d.again||"").trim()) return stop("The two codes are not the same.");
    }
    if(step==="wipe" && d.sure.trim()!=="DELETE") return stop("Type DELETE in capital letters to go on.");
    if(step==="write" && !d.text.trim()) return stop("Write something first.");
    b.disabled = true; b.textContent = step==="unlock" ? "Unlocking…" : "Saving…";
    const here = () => f.isConnected && box().open;
    if(step==="unlock"){
      let bytes; try{ bytes = await unlockKey(keyRow(p), c); }catch(e){ return here() && stop("That code is not right."); }
      if(!here()) return; open = {p, bytes, key:await useKey(bytes)}; return go(p, then);
    }
    const ok = await attempt(async () => {
      if(step==="setup"){ const bytes = rand(32), row = await lockKey(p,bytes,c); await write("insert","journal_keys",row); if(here()) open = {p, bytes, key:await useKey(bytes)}; }
      if(step==="change") await write("update","journal_keys",await lockKey(p,open.bytes,c),keyRow(p).id);
      if(step==="wipe") await wipe(p);
      if(step==="write"){ const day = f.dataset.day, old = entry(p,day), row = await seal(p,day,d.text.trim()); await (old ? write("update","journal",row,old.id) : write("insert","journal",{person:p,day,...row})); }
    });
    if(!here()) return;
    if(!ok) return stop("Not saved. Check your connection and try again.");
    if(step==="write"){ f.reset(); return box().close(); }
    go(p, then);
  }
  async function wipe(p){
    if(sb) for(const t of ["journal","journal_keys"]){ const {error} = await sb.from(t).delete().eq("person",p); if(error) throw error; }
    else { for(const t of ["journal","journal_keys"]) db[t] = db[t].filter(r => r.person!==p); saveLocal(); }
    open = null; await reload();
  }
  const dirty = () => { const t = box().querySelector("form[data-vault=write] textarea"); return !!t && t.value!==t.defaultValue; };
  /* returns true when the click was for the check-in */
  function click(ev){
    const at = k => ev.target.closest(`[data-${k}]`);
    if(at("daily")){ const [p,then] = at("daily").dataset.daily.split("|"); leave(() => go(p,then)); return true; }
    if(at("forgot")){ forgot(at("forgot").dataset.forgot); return true; }
    if(at("close") && dirty()){ leave(closeBox); return true; }
    if(at("daily-del")){ const r = db.journal.find(x => x.id===at("daily-del").dataset.dailyDel), p = r.person;
      ask(`Delete your entry for ${nice(r.day)}? This cannot be undone.`,"Delete").then(async yes => { if(yes && await attempt(() => write("delete","journal",null,r.id)) && open?.p===p) read(p); }); return true; }
    return false;
  }
  async function leave(next){ if(!dirty() || await ask("Leave without saving what you wrote?","Leave")) next(); }
  function init(){
    box().addEventListener("close", () => { open = null; box().innerHTML = ""; });   // closing the box locks it again
    box().addEventListener("cancel", ev => { if(dirty()){ ev.preventDefault(); leave(closeBox); } });
    box().addEventListener("change", ev => { if(ev.target.matches("[data-showcode]")) box().querySelectorAll("[name=code],[name=again]").forEach(i => i.type = ev.target.checked ? "text" : "password"); });
    let day = today(); setInterval(() => { if(day!==today()){ day = today(); if(!$("#app").hidden && !document.querySelector("dialog[open]")) render(); } }, 60000);
  }
  return {card, submit, click, init};
})();
