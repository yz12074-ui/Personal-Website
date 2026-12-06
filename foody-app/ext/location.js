/* v0.28 · 定位：左上角位置、Set your location 页、离内置店太远时全流程改用 Google 数据 */

/* pure */
/* 当地时间（按 UTC 偏移分钟），结构同 nyNow() */
function offsetNow(off,ms=Date.now()){const d=new Date(ms+off*60000),h=d.getUTCHours();return {d:(d.getUTCDay()+6)%7,m:h*60+d.getUTCMinutes(),h}}
/* 去掉重复店：同 id 一条；同名留最近的；和内置店重名的加街道区分 */
function tidyPlaces(list,localNames){const ids=new Set(),names=new Map();
  for(const p of [...list].sort((a,b)=>a.km-b.km)){if(ids.has(p.g.id))continue;ids.add(p.g.id);
    if(localNames.has(p.n.toLowerCase()))p.n=`${p.n} (${p.a.split(",")[0]})`;if(!names.has(p.n))names.set(p.n,p)}
  return [...names.values()]}
/* end pure */

const FAR_M=4500,SAME_AREA_M=1500,KEEP_MS=30*864e5; /* Google 数据本地最多留 30 天，长期只靠 place ID */
const LOCAL={places:PLACES.slice(),dishes:DISHES.slice(),rest:REST.slice(),lists:LISTDEF.slice()};
const LOCAL_NAMES=new Set(LOCAL.places.map(p=>p.n.toLowerCase()));
const AREA={remote:false,state:"ok",center:null,off:null,cache:[],seq:0};
const G_FIELDS="places.id,places.displayName,places.shortFormattedAddress,places.location,places.priceLevel,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.regularOpeningHours.periods,places.primaryType,places.primaryTypeDisplayName,places.types,places.photos,places.googleMapsUri,places.websiteUri,places.nationalPhoneNumber,places.businessStatus,places.utcOffsetMinutes";

const hasFix=()=>!!(LIVE.pt||U.loc);
const areaName=()=>!FOODY_PLACES_KEY?"Downtown Brooklyn":U.place?U.place.name:hasFix()?"Current location":"Downtown Brooklyn";
fromWhere=()=>!FOODY_PLACES_KEY?"Downtown Brooklyn":U.place?U.place.name:hasFix()?"you":"Downtown Brooklyn";
youLabel=()=>U.place?"start":hasFix()?"you":"370 Jay St";
/* 没有 Google key（如网站上的演示版）时用不了外地数据：离得远就固定在 Downtown Brooklyn */
const nearLocal=o=>LOCAL.places.some(p=>p.lat!=null&&distM(o,p)<=FAR_M);
mapOrigin=function(){const o=U.place||LIVE.pt||U.loc||JAY;return FOODY_PLACES_KEY||nearLocal(o)?{lat:o.lat,lng:o.lng}:{lat:JAY.lat,lng:JAY.lng}};

/* 营业时间按所在地时区算。ponytail: 收藏的异时区店会按当前地区时间判断 */
{const _n=nyNow;nyNow=function(){return AREA.off==null?_n():offsetNow(AREA.off)}}
{const _o=isOpen;isOpen=function(p,now){return p&&p.h==null&&p.g?p.g.open!==false:_o(p,now)}}

/* 固定地点时实时定位不改距离，因为起点来自 mapOrigin() */
applyDistances=function(){const o=mapOrigin();
  for(const p of new Set([...Object.values(PLACE),...LOCAL.places]))if(p.lat!=null){const m=distM(o,p);p.walk=Math.max(1,Math.round(m*1.25/80));if(p.g)p.km=m/1000}
  LOCAL.rest.forEach(r=>{const p=PLACE[r.n];if(p)r.walk=p.walk});
  LOCAL.dishes.forEach(d=>{const w=d.places.map(n=>PLACE[n]&&PLACE[n].walk).filter(x=>x!=null);if(w.length)d.walk=Math.min(...w)});
  syncArea()};

/* ---------- 外地数据 ---------- */
const swap=(arr,v)=>{arr.length=0;arr.push(...v)};
function setData(places,dishes,rest,lists){swap(PLACES,places);swap(DISHES,dishes);swap(REST,rest);swap(LISTDEF,lists)}
function remoteLists(){const near=(a,b)=>a.walk-b.walk,rated=(a,b)=>(b.g.rating||0)-(a.g.rating||0)||near(a,b);
  const L=(id,t,cover,ok,sort,why)=>({id,t,cover,rank:()=>PLACES.filter(ok).sort(sort),why});
  return [L("overall","Top 10\noverall","pizza",()=>true,(a,b)=>placeScore(b)-placeScore(a),"Your taste first, then closest."),
    L("rated","Top 10\nrated","chophouse",p=>p.g.count>=20,rated,"Highest Google rating first."),
    L("noodles","Top 10\nnoodles","ramen",p=>/ramen|noodle|viet|thai|pasta/.test(p.kinds[0]),rated,"Noodle spots, best rated first."),
    L("seafood","Top 10\nseafood","sushi",p=>/sushi|poke|seafood/i.test(p.kinds[0]+" "+p.g.type),rated,"Sushi, poke and seafood, best rated first."),
    L("spicy","Top 10\nspicy","sichuan",p=>(KIND_FL[p.kinds[0]]||"").includes("spicy"),rated,"Cuisines known for heat, best rated first."),
    L("cheap","Top 10\ncheap eats","taco",p=>p.price===1&&p.walk<=15,near,"One $ and 15 minutes or less, closest first."),
    L("sweet","Sweet\ntooth","dessert",p=>p.kinds[0]==="dessert",rated,"Desserts and cafés, best rated first.")]}
const NOT_EATERY=/grocery|supermarket|convenience|gas_station|liquor|lodging|hotel|pharmacy|market$/;
async function fetchArea(o){
  const runs=await Promise.allSettled(["restaurants","cheap eats","dessert and coffee"].map(textQuery=>
    placesSearch({textQuery,maxResultCount:20,locationBias:{circle:{center:{latitude:o.lat,longitude:o.lng},radius:2000}}},G_FIELDS)));
  const ok=runs.filter(r=>r.status==="fulfilled");if(!ok.length)throw new Error("places unavailable");
  const raw=ok.flatMap(r=>r.value).filter(g=>g.businessStatus!=="CLOSED_PERMANENTLY"&&!NOT_EATERY.test(g.primaryType||""));
  const all=raw.map(fromG).filter(p=>p.lat!=null),close=all.filter(p=>p.km<=2.5); /* 周边店少时放宽到 10 km */
  const list=tidyPlaces(close.length>=15?close:all.filter(p=>p.km<=10),LOCAL_NAMES);
  return {center:o,off:raw.find(g=>g.utcOffsetMinutes!=null)?.utcOffsetMinutes??null,list}}
function fillArea(c){AREA.state="ok";AREA.off=c.off;
  c.list.forEach(p=>{PLACE[p.n]=p;if(PHOTO[p.n]==null){const ph=gPhotoSet(p);if(ph)PHOTO[p.n]=ph}});
  setData(c.list,[],[],remoteLists());swap(LISTDEF,LISTDEF.filter(l=>l.id==="overall"||l.rank().length>=3))}
/* 换地区后，旧地区的手牌、榜单、聊天卡片都作废 */
function resetFlow(){Object.assign(S,{hand:[],queue:[],seen:new Set(),chosen:null,l1:null,l2:null,l3:null,step:1,cstep:1,dish:null,dishHand:null,chat:[],chatPlace:null,list:null});
  SQ.cache={};SQ.g=[];if(S.tab==="home"&&["cards","decide","budget","list","lists"].includes(S.screen)){S.screen="home";S.stack=[]}}
function syncArea(force){const o=mapOrigin(),far=Math.min(...LOCAL.places.filter(p=>p.lat!=null).map(p=>distM(o,p)))>FAR_M;
  if(!far){if(!AREA.remote)return;AREA.seq++;Object.assign(AREA,{remote:false,state:"ok",center:null,off:null});
    setData(LOCAL.places,LOCAL.dishes,LOCAL.rest,LOCAL.lists);resetFlow();return render()}
  if(!force&&AREA.remote&&distM(o,AREA.center)<SAME_AREA_M)return;
  const hit=!force&&AREA.cache.find(c=>distM(o,c.center)<SAME_AREA_M),seq=++AREA.seq;
  AREA.remote=true;AREA.center=o;resetFlow();
  if(hit){fillArea(hit);applyDistances();return render()}
  AREA.state="loading";AREA.off=null;setData([],[],[],[]);render();
  fetchArea(o).then(c=>{if(seq!==AREA.seq)return;if(c.list.length){AREA.cache.push(c);fillArea(c)}else AREA.state="empty";render()},
    ()=>{if(seq!==AREA.seq)return;AREA.state="error";render()})}
const areaNote=()=>AREA.state==="loading"?`<div class="empty" role="status"><span class="sspin"></span><br>Finding places near ${esc(fromWhere())}…</div>`
  :`<div class="empty">${AREA.state==="error"?"Couldn't load places here. Check your connection.":"No restaurants found around this spot."}<br><button class="link" data-arearetry>Try again</button> <button class="link" data-loc>Change location</button></div>`;
const areaReady=()=>!AREA.remote||AREA.state==="ok";

/* ---------- 外地时各页面的差别：没有菜单，所以直接选店 ---------- */
{const _h=HOME;HOME=function(){let h=_h().replace('<div class="topbar stg">',()=>`<button class="locbar press" data-loc aria-label="Change location"><i></i><b>${esc(areaName())}</b><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="topbar stg">`);
  return areaReady()?h:h.replace('<div class="picks stg"></div>',areaNote)}}
{const _l=LISTS;LISTS=function(){return areaReady()?_l():`<div class="backrow">${backBtn()}</div><h1 style="margin-top:12px">Pick for you</h1>${areaNote()}`}}
{const _d=draw;draw=function(){if(!AREA.remote)return _d();
  const used=new Set([...S.seen,...S.hand.map(h=>h.p&&h.p.n)]),b=S.budget;
  const top=PLACES.filter(p=>!used.has(p.n)&&(!b||!p.price||(p.price<=b&&(b<3||p.price>=b-1)))&&(!S.openOnly||isOpen(p)))
    .map(p=>({p,s:placeScore(p)+(p.g.rating||0)+Math.random()*1.2})).sort((x,y)=>y.s-x.s).slice(0,6);
  if(!top.length)return null;const p=rnd(top).p;S.seen.add(p.n);
  return {p,rel:`${p.g.type}${p.g.rating?` · ★ ${p.g.rating.toFixed(1)}`:""}`,st:"live",fresh:true}}}
{const _g=goPlaces;goPlaces=function(i){return AREA.remote?eatHere(i):_g(i)}}
{const _e=eatHere;eatHere=function(i){const p=S.hand[i].p;if(!AREA.remote)return _e(i);
  registerG(p);const r=rarityOf({n:p.n,kind:p.kinds[0]});
  gacha({img:kindImg(p.kinds[0]),title:p.n,place:p.n,sub:`${p.g.type} · ${p.walk} min walk`,rarity:r,label:RLABEL[r]},()=>{
    S.target={n:p.n,a:p.a,walk:p.walk,price:p.price,path:p.g.type,menu:[],dish:"",h:p.h,lat:p.lat,lng:p.lng};
    S.fromCards=true;S.travel=p.km>4.5?"drive":"walk";S.stack=["cards"];show("confirm")})}}
{const _c=CARDS;CARDS=function(){return AREA.remote?_c().replace("No more dishes match right now.","No more places match. Try turning off Open now."):_c()}}
{const _b=BUDGET;BUDGET=function(){return AREA.remote?_b().replace("deal dishes","deal places"):_b()}}
{const _dc=DECIDE;DECIDE=function(){if(!AREA.remote)return _dc();
  const back=`<div class="ftop">${backBtn()}</div>`,l1=p=>KIND[p.kinds[0]].l1;
  if(!S.l1)return `${back}<div class="stage"><h2>What are you craving?</h2><div class="grid stg">${[...new Set(PLACES.map(l1))].map((id,i)=>`<button class="tile press" style="--i:${i};background-image:url(${IMG}c-${L1IMG[id]}.jpg)" data-l1="${id}"><b>${nameL1(L1(id))}</b></button>`).join("")}
    <button class="tile any press" data-act="cards"><b>Anything</b><small>Surprise me</small><span class="n">${PLACES.length} places</span></button></div></div>`;
  const list=PLACES.filter(p=>l1(p)===S.l1).sort((a,b)=>a.walk-b.walk);
  return `${back}<div class="stage"><button class="link" data-crumb="1">‹ All cuisines</button><h2>${list.length} ${list.length===1?"place":"places"} to go</h2><p class="hint">Closest first.</p>${list.map(p=>entry(p,null)).join("")}</div>`}}
{const _s=sresHTML;sresHTML=function(){return AREA.remote?_s().replace("<h3>On Foody</h3>","<h3>Near here</h3>"):_s()}}
{const _an=answer;answer=function(q){if(!AREA.remote||S.chatPlace)return _an(q);
  const p=PLACES.filter(p=>isOpen(p)).sort((a,b)=>placeScore(b)-placeScore(a))[0];
  return {text:p?`Try ${p.n}, ${p.walk} min walk. Ask me what to order once you pick it.`:"I don't have open places around this spot yet."}}}
{const _x=aiContext;aiContext=function(){const c=_x();
  if(U.place)c.user_location={lat:+U.place.lat.toFixed(5),lng:+U.place.lng.toFixed(5),accuracy_m:null,source:"a spot the user picked in the app, not necessarily where they are now",area:`${U.place.name}${U.place.addr?", "+U.place.addr:""}`};
  else if(AREA.remote)c.user_location.area="near the user's current location";
  if(c.restaurant&&PLACE[S.chatPlace]?.g)c.restaurant.address=PLACE[S.chatPlace].a;
  if(AREA.off!=null){const n=nyNow();c.local_time=`${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][n.d]} ${fmtMin(n.m)}`}
  return c}}

/* ---------- Set your location ---------- */
const LP={q:"",res:[],busy:false,err:false,adding:null,saved:false,addr:"",seq:0,t:0,map:null};
const PIN_ROW=n=>`<i>${ic(n,18)}</i>`;
const lrow=(attr,icon,title,sub,on)=>`<button class="lrow press" ${attr}${on?' aria-current="true"':""}>${PIN_ROW(icon)}<span><b>${esc(title)}</b>${sub?`<small>${esc(sub)}</small>`:""}</span>${on?ic("check",18):""}</button>`;
const KINDNAME={home:"Home",work:"Work"};
function locRows(){
  if(LP.q.trim().length>1){
    if(LP.res.length)return LP.res.map((p,i)=>lrow(`data-lpick="${i}"`,"location",p.name,p.addr)).join("");
    return `<p class="hint" role="status">${LP.busy?"Searching…":LP.err?"Search isn't working right now. Check your connection and try again.":"No matches. Try a street, area or city."}</p>`}
  if(LP.saved){const l=favPlaces().filter(p=>p.lat!=null);
    return l.length?l.map(p=>lrow(`data-lsaved="${esc(p.n)}"`,"saved",p.n,p.a)).join(""):`<p class="hint">No saved places yet. Tap the bookmark on any restaurant.</p>`}
  const cur=U.place;
  return lrow("data-lnow","location","Current location",LP.addr||(hasFix()?"Use your phone's location":"Turn on location to use this"),!cur)
    +["home","work"].filter(k=>U[k]).map(k=>`<div class="lrow2">${lrow(`data-lkind="${k}"`,"location",KINDNAME[k],U[k].addr||U[k].name,cur&&cur.name===KINDNAME[k])}<button class="link" data-ledit="${k}" aria-label="Change ${KINDNAME[k]}">Edit</button></div>`).join("")
    +(U.places||[]).map((p,i)=>lrow(`data-lrecent="${i}"`,"time",p.name,p.addr,cur&&cur.name===p.name)).join("")
    +lrow("data-lmap","location","Set location on map","Drag the map to your spot")}
function LOCPAGE(){return `<div class="navbar"><button class="ib" data-act="back" aria-label="Back">${ic("back")}</button><h2>${LP.adding?"Add "+KINDNAME[LP.adding]:"Set your location"}</h2><span class="ib"></span></div>
  <label class="sfield locfield">${ic("search",20)}<input id="locq" type="search" autocomplete="off" enterkeyhint="search" value="${esc(LP.q)}" placeholder="${LP.adding?`Your ${LP.adding} address`:"Search an address or area"}"></label>
  ${LP.adding?"":`<div class="fchips">${["home","work"].map(k=>`<button class="fchip press" data-lkind="${k}">${U[k]?KINDNAME[k]:"Add "+KINDNAME[k]}</button>`).join("")}<button class="fchip press${LP.saved?" on":""}" data-lsavedtab aria-pressed="${LP.saved}">Saved places</button></div>`}
  <div id="locres">${locRows()}</div>`}
function LOCMAP(){return `<div class="navbar"><button class="ib" data-act="back" aria-label="Back">${ic("back")}</button><h2>Set location on map</h2><span class="ib"></span></div>
  <div class="pickmap"><span class="cpin">${PIN_SVG}</span></div>
  <p class="hint" id="pickaddr" role="status">Loading map…</p><button class="pill pri press" data-luse disabled>Use this spot</button>`}
const lpaint=()=>{const r=$("locres");if(r)r.innerHTML=locRows()};
async function addrOf(pt){try{const r=await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${pt.lat},${pt.lng}&key=${FOODY_PLACES_KEY}`);return (await r.json()).results?.[0]?.formatted_address||""}catch(e){return ""}}
async function lsearch(){const q=LP.q.trim(),seq=++LP.seq;if(q.length<2){LP.res=[];LP.busy=false;return lpaint()}
  const o=mapOrigin();
  try{const r=await placesSearch({textQuery:q,maxResultCount:8,locationBias:{circle:{center:{latitude:o.lat,longitude:o.lng},radius:50000}}},"places.id,places.displayName,places.formattedAddress,places.location");
    if(seq!==LP.seq)return;LP.res=r.filter(g=>g.location).map(g=>({id:g.id,name:g.displayName?.text||g.formattedAddress,addr:g.formattedAddress||"",lat:g.location.latitude,lng:g.location.longitude,t:Date.now()}));LP.err=false}
  catch(e){if(seq!==LP.seq)return;LP.res=[];LP.err=true}
  LP.busy=false;lpaint()}
/* pl=null 表示回到实时定位 */
function useSpot(pl,recent){U.place=pl;if(pl&&recent)U.places=[pl,...(U.places||[]).filter(x=>x.name!==pl.name)].slice(0,5);
  save();S.tab="home";S.screen="home";S.stack=[];applyDistances();render();$("view").scrollTo({top:0})}
/* 选中搜索结果或地图点：在添加 Home/Work 时存下来再使用 */
function picked(pl){const k=LP.adding;if(k){U[k]=pl;return useSpot({...pl,name:KINDNAME[k]})}useSpot(pl,true)}
function openLoc(){closeSheet();Object.assign(LP,{q:"",res:[],busy:false,err:false,adding:null,saved:false,addr:""});
  if(S.screen!=="loc")S.stack.push(S.tab==="profile"?"me":S.screen);S.tab="home";show("loc");
  locate().then(async pt=>{if(!pt)return lpaint();LP.addr=await addrOf(pt);lpaint()})}
async function mountPickMap(){const el=document.querySelector("#view .pickmap");if(!el||el.dataset.gm)return;el.dataset.gm=1;
  const say=t=>{if(el.isConnected)$("pickaddr").textContent=t},fail=()=>say("The map isn't available right now. Go back and search for the address instead.");
  let gm;try{gm=await loadGMaps()}catch(e){return fail()}if(!el.isConnected)return;
  const map=makeMap(gm,el,{gestureHandling:"greedy",center:mapOrigin(),zoom:16}),timer=setTimeout(fail,8000);let seq=0;
  gm.event.addListenerOnce(map,"tilesloaded",()=>{clearTimeout(timer);
    const settle=async()=>{const c=map.getCenter(),pt={lat:c.lat(),lng:c.lng()},n=++seq;LP.map={...pt,addr:""};
      document.querySelector("[data-luse]")?.removeAttribute("disabled");say("Finding the address…");
      const a=await addrOf(pt);if(n!==seq)return;LP.map.addr=a;say(a||"Pinned location")};
    map.addListener("idle",settle);settle()})}
{const _a=after;after=function(){_a();if(S.tab==="home"&&S.screen==="locmap")mountPickMap()}}

document.addEventListener("click",e=>{const t=e.target;let b;
  if(t.closest("[data-loc]"))return FOODY_PLACES_KEY?openLoc():toast("This demo stays in Downtown Brooklyn");
  if(t.closest("[data-arearetry]"))return syncArea(true);
  if(!areaReady()&&t.closest('[data-act="start"],[data-act="cards"]')){e.stopPropagation();return toast(AREA.state==="loading"?"Still finding places near you":"No places loaded here yet")}
  if(!["loc","locmap"].includes(S.screen))return;
  /* 拿不到定位也要能退出手选地点，回到默认位置 */
  if(t.closest("[data-lnow]")){toast("Finding you…");return locate().then(pt=>{useSpot(null);if(!pt)toast("Couldn't get your location. Check it's on in your phone's Settings.")})}
  if(b=t.closest("[data-lpick]"))return picked(LP.res[+b.dataset.lpick]);
  if(b=t.closest("[data-lrecent]"))return useSpot(U.places[+b.dataset.lrecent],true);
  if(b=t.closest("[data-lsaved]")){const p=PLACE[b.dataset.lsaved];return picked({id:p.g?.id,name:p.n,addr:p.a,lat:p.lat,lng:p.lng,t:Date.now()})}
  if(b=t.closest("[data-ledit]")){LP.adding=b.dataset.ledit;LP.q="";render();return $("locq").focus()}
  if(b=t.closest("[data-lkind]")){const k=b.dataset.lkind;if(U[k])return useSpot({...U[k],name:KINDNAME[k]});LP.adding=k;render();return $("locq").focus()}
  if(t.closest("[data-lsavedtab]")){LP.saved=!LP.saved;LP.q="";return render()}
  if(t.closest("[data-lmap]")){S.stack.push("loc");return show("locmap")}
  if(t.closest("[data-luse]")&&LP.map){const a=LP.map.addr;return picked({name:a?a.split(",")[0]:"Pinned location",addr:a,lat:LP.map.lat,lng:LP.map.lng,t:Date.now()})}
},true);
$("view").addEventListener("input",e=>{if(e.target.id!=="locq")return;LP.q=e.target.value;LP.res=[];LP.busy=true;LP.err=false;lpaint();clearTimeout(LP.t);LP.t=setTimeout(lsearch,450)});

/* 超过 30 天的 Google 数据按 place ID 重新取；没有 ID 的地图点只保留用户自己放的坐标 */
async function refreshStale(){const old=x=>x&&Date.now()-(x.t||0)>KEEP_MS;
  const get=(id,mask)=>fetch(`https://places.googleapis.com/v1/places/${id}`,{headers:{"X-Goog-Api-Key":FOODY_PLACES_KEY,"X-Goog-FieldMask":mask}}).then(r=>r.ok?r.json():Promise.reject());
  for(const x of [U.place,U.home,U.work,...(U.places||[])].filter(old)){
    if(!x.id){x.addr="";if(!Object.values(KINDNAME).includes(x.name))x.name="Pinned location";x.t=Date.now();continue}
    try{const g=await get(x.id,"formattedAddress,location");x.addr=g.formattedAddress||"";x.lat=g.location.latitude;x.lng=g.location.longitude;x.t=Date.now()}catch(e){}}
  for(const [n,p] of Object.entries(U.gp||{})){if(!p.g.at){p.g.at=Date.now();continue}if(Date.now()-p.g.at<KEEP_MS)continue;
    try{const g=await get(p.g.id,G_FIELDS.replace(/places\./g,""));const f=fromG(g);f.n=n;delete PLACE[n];registerG(f)}catch(e){}}
  save()}

applyDistances();
refreshStale();
