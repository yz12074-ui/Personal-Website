/* v0.28 · 吃完点评 → 感谢页 → 解锁 10 道菜推荐。点评只存本机：U.reviews / U.due */

/* pure */
const words=s=>String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>2&&!["and","the","with","set"].includes(w));
/* 从点评里算口味：菜系和菜名词加减分；同一家店以最新一条决定要不要排除 */
function tasteFrom(reviews){const t={kind:{},l1:{},word:{},bad:new Set(),eaten:new Set()};
  for(const r of [...reviews].sort((a,b)=>a.at-b.at)){const w=(r.like?1:-1)+(r.again?.5:-.5);
    if(r.kind)t.kind[r.kind]=(t.kind[r.kind]||0)+w;if(r.l1)t.l1[r.l1]=(t.l1[r.l1]||0)+w*.5;
    r.dishes.forEach(d=>{t.eaten.add(d.toLowerCase());if(r.like)words(d).forEach(x=>t.word[x]=1)});
    if(!r.like||!r.again)t.bad.add(r.n);else t.bad.delete(r.n)}
  return t}
const clamp=(v,m)=>Math.max(-m,Math.min(m,v));
function boostFor(t,name,kind,l1){return clamp(t.kind[kind]||0,3)+clamp(t.l1[l1]||0,1.5)+Math.min(2,words(name).filter(w=>t.word[w]).length)*.6}
/* 分数从高到低，每个类型最多 per 个；类型不够多时放宽补齐 */
function pickTop(items,n=10,per=2){const sorted=[...items].sort((a,b)=>b.s-a.s),out=[],count={};
  for(const x of sorted){if(out.length<n&&(count[x.kind]||0)<per){out.push(x);count[x.kind]=(count[x.kind]||0)+1}}
  for(const x of sorted){if(out.length<n&&!out.includes(x))out.push(x)}
  return out}
/* end pure */

const REVIEW_ID=4201,HOUR=36e5;
const reviews=()=>U.reviews||[];
let TASTE=null;const taste=()=>TASTE||(TASTE=tasteFrom(reviews()));
const reviewed=h=>reviews().some(r=>r.n===h.n&&r.t===h.t);

/* ---------- 提醒：Let's go 时就排好（App 在后台也能收到），到店后改成到店 1 小时后 ---------- */
async function remind(due){try{const LN=NATIVE&&Capacitor.Plugins.LocalNotifications;if(!LN)return;
  await LN.cancel({notifications:[{id:REVIEW_ID}]});if(!due)return;
  const p=await LN.requestPermissions();if(p.display!=="granted"||U.due!==due)return;
  await LN.schedule({notifications:[{id:REVIEW_ID,title:"How was it?",body:`Tell Foody about ${due.n}.`,schedule:{at:new Date(due.at)},extra:{review:true}}]})}catch(e){}}
function setDue(due){if(due)U.due=due;else delete U.due;save();remind(U.due)}
{const _s=startTrip;startTrip=function(t){_s(t);if(t._restored)return;if(PLACE[t.n]&&PLACE[t.n].g)registerG(PLACE[t.n]);
  const min=(S.travel==="drive"&&t.drive)||t.walk||10;setDue({n:t.n,t:Date.now(),at:Date.now()+min*6e4+HOUR})}}
{const _a=arrive;arrive=function(){const t=S.trip,first=t&&!t.shown;_a();if(!first)return;
  const h=U.history.find(h=>h.n===t.n);setDue({n:t.n,t:h?h.t:Date.now(),at:Date.now()+HOUR,there:true})}}
/* 用户自己取消行程（还没到店）就不提醒 */
document.addEventListener("click",e=>{if(e.target.closest('[data-act="endtrip"],[data-ts="end"]')&&U.due&&!U.due.there)setDue(null)},true);

/* ---------- 点评页 ---------- */
let RV=null;
const DONE_ART=`<svg class="rvdone" viewBox="0 0 160 160" fill="none" stroke="#1C241F" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path pathLength="1" style="--i:0" d="M44 28 C36 29 32 34 32 42 L31 132 C31 139 36 143 43 143 L112 142 C120 142 123 137 123 130 L124 41 C124 33 119 29 111 28"/>
  <path pathLength="1" style="--i:1" d="M58 20 L98 19 C101 19 102 22 102 25 L101 36 L56 37 L55 25 C55 22 56 20 58 20Z"/>
  <path pathLength="1" style="--i:2" d="M49 62 L55 68 L65 55 M77 63 L106 62"/>
  <path pathLength="1" style="--i:3" d="M49 89 L55 95 L65 82 M77 90 L103 89"/>
  <path pathLength="1" style="--i:4" d="M77 116 L90 115"/>
  <path pathLength="1" style="--i:5" stroke="#D8432F" stroke-width="7" d="M86 120 L108 142 L148 94"/></svg>`;
const choice=(key,val,label)=>`<button class="rvopt press" data-rv="${key}" data-v="${val}" aria-pressed="${RV[key]===!!val}">${label}</button>`;
const rvReady=()=>RV.like!=null&&RV.again!=null&&(RV.dishes.length||RV.draft.trim());
function rvDishes(){return RV.dishes.map((d,i)=>`<button class="fchip press on" data-rvdel="${i}" aria-label="Remove ${esc(d)}">${esc(d)} ${ic("close",14)}</button>`).join("")}
function rvPaint(){const root=$("rvroot");if(!root)return;
  root.querySelectorAll("[data-rv]").forEach(b=>b.setAttribute("aria-pressed",RV[b.dataset.rv]===!!+b.dataset.v));
  root.querySelector(".rvdishes").innerHTML=rvDishes();root.querySelector("[data-rvsend]").disabled=!rvReady()}
function openReview(n,t){if($("rvroot")||$("authroot")||$("quizroot").innerHTML)return;closeSheet();
  RV={n,t,like:null,again:null,dishes:[],draft:""};
  if(PLACE[n]&&PLACE[n].g)registerG(PLACE[n]); /* 外地店存下来，重启后点评仍知道它的菜系 */
  const p=PLACE[n],root=document.createElement("div");root.id="rvroot";root.className="review";root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label",`Review ${n}`);
  root.innerHTML=`<div class="rvtop"><button class="cbtn press" data-rvskip aria-label="Skip">${ic("close")}</button>${p?favBtn(n):""}</div>
    <div class="rvbody">${p?`<img class="rvimg" src="${kindImg(p.kinds[0])}" alt="" data-photo="${esc(n)}">`:""}
    <h2>How was ${esc(n)}?</h2>
    <h3>Did you like it?</h3><div class="rvrow">${choice("like",1,"Liked it")}${choice("like",0,"Not for me")}</div>
    <h3>Would you eat there again?</h3><div class="rvrow">${choice("again",1,"Yes")}${choice("again",0,"No")}</div>
    <h3><label for="rvdish">What did you eat?</label></h3>
    <div class="rvadd"><input id="rvdish" type="text" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="Type a dish"><button class="pill sec press" data-rvadd>Add</button></div>
    <div class="rvdishes"></div></div>
    <div class="rvfoot"><button class="pill pri press" data-rvsend disabled>Send review</button><small class="rvneed">Answer all three to send</small>
    ${U.due&&U.due.n===n&&!U.due.there?`<button class="link" data-rvnot>I didn't go</button>`:`<button class="link" data-rvskip>Skip for now</button>`}</div>`;
  $("phone").append(root);loadPhotos()}
function addDish(){const i=$("rvdish"),v=i.value.trim();if(!v)return;
  if(RV.dishes.length>=12)return toast("That's plenty. 12 dishes max.");
  if(!RV.dishes.some(d=>d.toLowerCase()===v.toLowerCase()))RV.dishes.push(v);i.value=RV.draft="";rvPaint()}
const closeReview=()=>{$("rvroot")?.remove();RV=null;render()};
function sendReview(){addDish();if(!rvReady())return;
  const {n,t,like,again,dishes}=RV,p=PLACE[n],kind=p?p.kinds[0]:null;
  U.reviews=[{n,t,at:Date.now(),like,again,dishes,kind,l1:kind?KIND[kind].l1:null},...reviews().filter(r=>!(r.n===n&&r.t===t))];TASTE=null;
  let h=U.history.find(h=>h.n===n&&h.t===t);if(!h){h={n,t};U.history.unshift(h);U.history.sort((a,b)=>b.t-a.t)}h.dish=dishes.join(", ");
  if(U.due&&U.due.n===n)setDue(null);else save();
  $("rvroot").innerHTML=`<div class="rvthanks">${DONE_ART}<h2>You helped us to know you better!</h2><p>Your feed will be more accurate.</p></div>
    <div class="rvfoot"><button class="pill pri press" data-rvten>See your 10 dishes</button><button class="link" data-rvclose>Done</button></div>`;
  $("rvroot").querySelector("[data-rvten]").focus()}

/* ---------- 10 道菜 ---------- */
function tenPicks(){const t=taste(),pr=prefs(),base=kind=>(pr.cu.some(c=>CU2L1[c]===KIND[kind].l1)?.6:0)+pr.fl.filter(f=>KIND_FL[kind].includes(f)).length*.3;
  const why=(kind,name)=>t.kind[kind]>0?`You liked ${KIND[kind].name.toLowerCase()}`:words(name).some(w=>t.word[w])?"Like something you ordered"
    :t.l1[KIND[kind].l1]>0?`More ${L1OFKIND(kind)} food, which you liked`:base(kind)>0?"Matches your taste quiz":"Something new nearby";
  if(AREA.remote)return pickTop(PLACES.filter(p=>!t.bad.has(p.n)).map(p=>{const k=p.kinds[0];
    return {s:boostFor(t,"",k,KIND[k].l1)+base(k)+((p.g&&p.g.rating)||0)/2-p.walk/30,kind:k,name:KIND[k].name,p,why:why(k,"")}}),10,1);
  return pickTop(DISHES.filter(d=>dishOk(d,pr)&&d.places.some(n=>!t.bad.has(n))).map(d=>({
    s:boostFor(t,d.n,d.kind,KIND[d.kind].l1)+base(d.kind)-d.walk/30-(t.eaten.has(d.n.toLowerCase())?.8:0),kind:d.kind,name:d.n,d,p:closest(d),why:why(d.kind,d.n)})))}
let TEN_LIST=[];
function TEN(){TEN_LIST=reviews().length&&areaReady()?tenPicks():[];const n=reviews().length;
  return `<div class="backrow">${backBtn()}</div><h1 style="margin-top:12px">Your ${TEN_LIST.length||10} ${AREA.remote?"picks":"dishes"}</h1>
  <p class="hint">Based on ${n} ${n===1?"review":"reviews"} and your taste quiz.${AREA.remote?" No menus here yet, so these are kinds of food and where to get them.":""}</p>
  ${!areaReady()?areaNote():TEN_LIST.length?`<div class="slist" style="margin-top:14px">${TEN_LIST.map((x,i)=>`<button class="srow press" data-tenpick="${i}"><img src="${kindImg(x.kind)}" alt=""><span class="tx"><b>${i+1}. ${esc(x.name)}</b><span class="l2">${esc(x.p.n)} · ${x.p.walk} min walk</span><span class="l3">${esc(x.why)}</span></span></button>`).join("")}</div>`
    :`<div class="empty">Nothing fits your diet settings here. Try another location or retake the quiz.</div>`}`}
const LOCK=`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="3"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>`;
{const _h=HOME;HOME=function(){const n=reviews().length;
  return `${_h()}<button class="tenrow press${n?"":" locked"}" data-tenopen><i>${n?ic("food",22):LOCK}</i><span><b>Your 10 dishes</b><small>${n?`From your ${n} ${n===1?"review":"reviews"}`:"Review one meal to unlock"}</small></span><em aria-hidden="true">›</em></button>`}}

/* 点评影响选卡：加减分，不喜欢的店尽量不出现 */
{const _d=dishScore;dishScore=function(d,p){const t=taste();return _d(d,p)+boostFor(t,d.n,d.kind,KIND[d.kind].l1)-(d.places.every(n=>t.bad.has(n))?3:0)}}
{const _c=closest;closest=function(d){const ok=d.places.filter(n=>!taste().bad.has(n));return _c(ok.length?{...d,places:ok}:d)}}
{const _q=placeQueue;placeQueue=function(d){const q=_q(d),ok=q.filter(c=>!taste().bad.has(c.p.n));return ok.length?ok:q}}
{const _dr=draw;draw=function(){if(AREA.remote)taste().bad.forEach(n=>S.seen.add(n));return _dr()}}

/* History 里每一条都能补评 */
{const _sl=sheetList;sheetList=function(title,rows){
  if(title==="History"&&U.history.length)rows=U.history.map((h,i)=>`<div class="srow"><span>${esc(h.dish||h.n)}<br><small>${h.dish?esc(h.n)+" · ":""}${new Date(h.t).toLocaleDateString("en-US",{month:"short",day:"numeric"})}</small></span>${reviewed(h)?"<small>Reviewed</small>":`<button class="fchip press" data-review="${i}">Rate</button>`}</div>`).join("");
  return _sl(title,rows)}}

document.addEventListener("click",e=>{const t=e.target;let b;
  if(b=t.closest("[data-review]")){const h=U.history[+b.dataset.review];return openReview(h.n,h.t)}
  if(t.closest("[data-tenopen]")){if(reviews().length){S.stack=["home"];return show("ten")}
    const h=U.history.find(h=>!reviewed(h));return h?openReview(h.n,h.t):toast("Eat somewhere, then rate it to unlock your 10 dishes")}
  if(b=t.closest("[data-tenpick]")){const x=TEN_LIST[+b.dataset.tenpick],p=x.p;
    if(!x.d){S.place=p.n;S.allDishes=false;return nav("place")}
    return result({n:p.n,a:p.a,walk:p.walk,price:p.price,path:`${KIND[x.kind].name} · ${x.d.n}`,menu:[x.d.n],dish:x.d.n,img:kindImg(x.kind),h:p.h})}
  if(!RV&&!t.closest("[data-rvclose],[data-rvten]"))return;
  if(b=t.closest("[data-rv]")){RV[b.dataset.rv]=!!+b.dataset.v;return rvPaint()}
  if(t.closest("[data-rvadd]")){addDish();return $("rvdish").focus()}
  if(b=t.closest("[data-rvdel]")){RV.dishes.splice(+b.dataset.rvdel,1);return rvPaint()}
  if(t.closest("[data-rvsend]"))return sendReview();
  if(t.closest("[data-rvnot]")){setDue(null);return closeReview()}
  if(t.closest("[data-rvskip]")){if(U.due&&U.due.n===RV.n)setDue(null);return closeReview()}
  if(t.closest("[data-rvten]")){closeReview();S.tab="home";S.stack=["home"];return show("ten")}
  if(t.closest("[data-rvclose]"))return closeReview()});
document.addEventListener("input",e=>{if(e.target.id==="rvdish"&&RV){RV.draft=e.target.value;rvPaint()}});
document.addEventListener("keydown",e=>{if(e.target.id==="rvdish"&&e.key==="Enter"&&!e.isComposing){e.preventDefault();addDish()}});

/* 到时间了：下次打开 App 弹点评页；点通知也打开 */
const dueCheck=()=>{if(U.due&&Date.now()>=U.due.at)openReview(U.due.n,U.due.t)};
setTimeout(dueCheck,3200);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)setTimeout(dueCheck,400)});
try{NATIVE&&Capacitor.Plugins.LocalNotifications.addListener("localNotificationActionPerformed",e=>{if(e.notification?.extra?.review&&U.due)setTimeout(()=>openReview(U.due.n,U.due.t),300)})}catch(e){}
