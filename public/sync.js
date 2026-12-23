/* Saved data and account syncing, shared by the basic page (app.html) and the new one (app/(spun)).
   Signed out: everything stays in this browser.
   Signed in: only what changed is sent, and the server merges it with what other devices sent.
   Unsent changes are remembered in localStorage until the server confirms them, so a failed save or a closed tab loses nothing:
     sync:dirty   = {key: stamp}  changed list/used/day/got keys
     sync:pending = {id: event}   new or changed spins
     sync:owner   = email of the account this browser's data belongs to */
import { MODES, ORDER, POOL, POOL_START, POOL_WEEKLY } from "./topics.js";

const SYNC_KEYS=/^(list|used|day|got):[a-z]+$/;
export const store={
  get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},
  put(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}, // this browser only
  set(k,v){this.put(k,v); if(SYNC_KEYS.test(k)) sync.touch(k);}       // this browser + account
};
const HIST_MAX=1000;
export const uid=()=>Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10);
export const sync={
  user:null,failed:false,busy:false,_t:null,_again:false,_wait:5000,_on:false,
  onStatus(){}, // each page draws its own account button
  onData(){},   // each page redraws after the store changed underneath it
  dirty(){return store.get("sync:dirty",{});},
  pending(){return store.get("sync:pending",{});},
  touch(k){const d=this.dirty();d[k]=uid();store.put("sync:dirty",d);this.schedule();},
  touchEvent(e){const p=this.pending();p[e.id]=e;store.put("sync:pending",p);this.schedule();},
  keys(){return Object.keys(localStorage).filter(k=>SYNC_KEYS.test(k));},
  schedule(ms=800){if(!this.user)return;clearTimeout(this._t);this._t=setTimeout(()=>this.run(),ms);},
  async call(body){
    const opt=body?{method:"PUT",headers:{"content-type":"application/json"},body,keepalive:body.length<20000}:{cache:"no-store"};
    const r=await fetch("/api/state",opt);
    if(r.status===401){this.user=null;throw new Error("signed out");}
    if(!r.ok)throw new Error("sync "+r.status);
    return r.json();
  },
  /* First contact between this browser's data and an account. */
  async link(){
    const email=this.user.email,owner=store.get("sync:owner",null);
    if(owner===email)return;
    const data=await this.call();
    if(owner){ // data left behind by a different account: never mix the two
      this.keys().concat("sync:dirty","sync:pending",...ORDER.map(m=>"hist:"+m)).forEach(k=>localStorage.removeItem(k));
    }else{
      const d=data.exists?this.dirty():Object.fromEntries(this.keys().map(k=>[k,uid()]));
      if(data.exists)Object.keys(d).forEach(k=>{if(!k.startsWith("day:"))delete d[k];}); // the account's lists win
      store.put("sync:dirty",d);
    }
    store.put("sync:owner",email);
    this.apply(data);
  },
  async run(){
    if(!this.user)return;
    if(this.busy){this._again=true;return;}
    this.busy=true;clearTimeout(this._t);this.onStatus();
    try{
      await this.link();
      let more;
      do{
        const dirty=this.dirty(),events=Object.values(this.pending()).slice(0,200),keys=Object.keys(dirty);
        const state={};keys.forEach(k=>state[k]=store.get(k,null));
        const data=await this.call(keys.length||events.length?JSON.stringify({state,events}):null);
        // confirmed: forget what was sent, unless it changed again meanwhile
        const d=this.dirty(),p=this.pending();
        keys.forEach(k=>{if(d[k]===dirty[k])delete d[k];}); events.forEach(e=>{if(p[e.id]&&p[e.id].u===e.u)delete p[e.id];});
        store.put("sync:dirty",d);store.put("sync:pending",p);
        this.apply(data); more=Object.keys(p).length>0;
      }while(more);
      this.failed=false;this._wait=5000;
    }catch(e){
      this.failed=true; this.schedule(this._wait);this._wait=Math.min(this._wait*2,300000);
    }
    this.busy=false;this.onStatus();
    if(this._again){this._again=false;if(!this.failed)this.schedule();}
  },
  /* Take the server's copy, except for anything changed here that it hasn't seen yet. */
  apply({state,events}){
    const dirty=this.dirty(),byId=new Map(events.map(e=>[e.id,e]));
    this.keys().forEach(k=>{if(!(k in state)&&!dirty[k])localStorage.removeItem(k);});
    for(const [k,v] of Object.entries(state))if(!dirty[k])store.put(k,v);
    for(const e of Object.values(this.pending())){const s=byId.get(e.id);if(!s||e.u>s.u)byId.set(e.id,e);}
    const all=[...byId.values()].sort((a,b)=>b.at-a.at);
    ORDER.forEach(m=>store.put("hist:"+m,all.filter(e=>e.mode===m).slice(0,HIST_MAX)));
    this.onData();
  },
  /* Old history entries had no id. Build the same ids the server does, so nothing is counted twice. */
  upgrade(){
    const p=this.pending();
    ORDER.forEach(m=>{const h=store.get("hist:"+m,[]);if(!h.some(e=>!e.id))return;
      store.put("hist:"+m,h.map((e,i)=>e.id?e:(p["old:"+m+":"+e.t.slice(0,500)]={id:"old:"+m+":"+e.t.slice(0,500),mode:m,item:e.t,status:e.s||null,date:e.d||"",at:(Date.parse(e.d)||0)+h.length-i,u:0})));});
    store.put("sync:pending",p);
  },
  async init(){
    if(!this._on){
      this._on=true;
      addEventListener("online",()=>this.run());
      document.addEventListener("visibilitychange",()=>{ // coming back: pick up other devices' changes; leaving: send ours
        if(!document.hidden||Object.keys(this.dirty()).length||Object.keys(this.pending()).length)this.run();
      });
    }
    try{const r=await fetch("/api/me",{cache:"no-store"});if(!r.ok)throw new Error("me "+r.status);this.user=(await r.json()).user||null;}
    catch(e){setTimeout(()=>this.init(),this._wait);this._wait=Math.min(this._wait*2,300000);return;}
    this.onStatus(); await this.run();
  }
};

/* ================= TOPICS ================= */
/* A mode's list, after unlocking this week's new topics. `added` = how many just came in.
   got:<mode> = how many POOL items were already added, so topics you delete stay deleted. */
export function readTopics(m){
  let topics=store.get("list:"+m,MODES[m].list);
  const open=Math.min(POOL[m].length,(Math.floor((Date.now()-POOL_START)/6048e5)+1)*POOL_WEEKLY),got=store.get("got:"+m,0);
  if(open<=got)return {topics,added:0};
  const add=POOL[m].slice(got,open).filter(t=>!topics.includes(t)); topics=[...topics,...add];
  store.put("list:"+m,topics);store.put("got:"+m,open); // not synced: every device works this out the same way
  return {topics,added:add.length};
}
/* Items may end with " · Tag" when their mode has tags. */
export function splitItem(m,t){ const g=(MODES[m].tags||[]).find(g=>t.endsWith(" · "+g)); return g?{text:t.slice(0,-(g.length+3)),tag:g}:{text:t,tag:null}; }

/* ================= DAY + STREAK (per mode) ================= */
export const isoDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; // local date, not UTC
export const addDays=(date,n)=>{const d=new Date(date+"T12:00");d.setDate(d.getDate()+n);return isoDate(d);};
export const today=()=>isoDate(new Date());
export const getDay=m=>store.get("day:"+m,{n:1,last:null,streak:0});
/* n = day number of the last day with a Done, so until today's Done, today is n+1 */
export const dayNumber=m=>{const d=getDay(m);return d.last&&d.last!==today()?d.n+1:d.n;};
export const streak=m=>{const d=getDay(m);return d.last===today()||d.last===addDays(today(),-1)?d.streak||0:0;};
export function bumpDay(m,date=today()){ // called on Done, not on spin
  const d=getDay(m); if(d.last&&d.last>=date)return;
  if(d.last) d.n++;
  d.streak = d.last===addDays(date,-1) ? (d.streak||0)+1 : 1;
  d.last=date;
  store.set("day:"+m,d);
}

/* ================= HISTORY ================= */
export function saveEvent(e){
  const h=store.get("hist:"+e.mode,[]);
  store.put("hist:"+e.mode,[e,...h.filter(x=>x.id!==e.id)].sort((a,b)=>b.at-a.at).slice(0,HIST_MAX)); sync.touchEvent(e);
}
