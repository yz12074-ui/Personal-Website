/* v0.28 · 收藏：所有餐厅的收藏按钮 + 收藏页。数据沿用 U.liked（店名）和 U.gp（Google 店）。 */
function favBtn(n,cls=""){const on=isSaved(n);return `<button class="favbtn press ${cls}" data-save="${esc(n)}" aria-pressed="${on}" aria-label="${on?"Remove from saved":"Save"}">${ic("saved",20)}</button>`}

/* 一个入口处理所有收藏按钮（页面和弹层），只更新按钮，不整页重画 */
document.addEventListener("click",e=>{const b=e.target.closest("[data-save]");if(!b)return;e.stopPropagation();e.preventDefault();
  const n=b.dataset.save,i=U.liked.indexOf(n);i<0?U.liked.push(n):U.liked.splice(i,1);
  const p=PLACE[n]||(typeof SQ!=="undefined"&&SQ.g.find(x=>x.n===n));if(i<0&&p&&p.g)registerG(p);save();
  document.querySelectorAll("[data-save]").forEach(x=>{if(x.dataset.save!==n)return;const on=i<0;x.setAttribute("aria-pressed",on);
    if(x.parentElement.classList.contains("acts2"))x.lastChild.textContent=on?"Saved":"Save";else x.setAttribute("aria-label",on?"Remove from saved":"Save")});
  jelly(b);toast(i<0?"Saved":"Removed from saved");if(S.tab==="home"&&S.screen==="favs")render()},true);

const FAV={cu:null,price:new Set(),open:false,near:false};
const favPlaces=()=>U.liked.map(n=>PLACE[n]).filter(Boolean);
const favCuisine=p=>L1OFKIND(p.kinds[0]);
const favOpen=p=>p.h==null&&p.g?p.g.open!==false:isOpen(p);
function FAVS(){const all=favPlaces(),cus=[...new Set(all.map(favCuisine))];if(FAV.cu&&!cus.includes(FAV.cu))FAV.cu=null;
  const n=FAV.price.size+FAV.open+FAV.near;
  const list=all.filter(p=>(!FAV.cu||favCuisine(p)===FAV.cu)&&(!FAV.price.size||FAV.price.has(p.price))&&(!FAV.open||favOpen(p))&&(!FAV.near||p.walk<=10));
  return `<div class="backrow">${backBtn()}</div><h1 style="margin-top:12px">Saved places</h1>
  ${all.length?`<div class="fchips"><button class="fchip press${n?" on":""}" data-favfilter>${FILTER_IC}Filter${n?" · "+n:""}</button>${cus.map(c=>`<button class="fchip press${FAV.cu===c?" on":""}" data-favcu="${esc(c)}" aria-pressed="${FAV.cu===c}">${esc(c)}</button>`).join("")}</div>
   ${list.length?`<div>${list.map(p=>entry(p,null)).join("")}</div>`:`<div class="empty">No saved places match.<br><button class="link" data-favclear style="margin-top:8px">Clear filters</button></div>`}`
  :`<div class="empty">Nothing saved yet.<br>Tap the bookmark on any restaurant.<br><button class="link" data-act="lists" style="margin-top:8px">Browse lists</button></div>`}`}

function favSheet(){const chip=(k,v,on,t)=>`<button class="fchip press${on?" on":""}" data-favset="${k}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  $("sheet").innerHTML=`<div class="grab"></div><h3>Filter</h3>
  <div class="srow"><span>Price</span><span class="favprices">${[1,2,3,4].map(v=>chip("price",v,FAV.price.has(v),"$".repeat(v))).join("")}</span></div>
  <div class="srow"><span>Open now</span>${chip("open","",FAV.open,FAV.open?"On":"Off")}</div>
  <div class="srow"><span>10 min walk or less</span>${chip("near","",FAV.near,FAV.near?"On":"Off")}</div>
  <button class="pill pri press" style="margin-top:12px" data-close>Show results</button>`;openSheet()}
$("sheet").addEventListener("click",e=>{const b=e.target.closest("[data-favset]");if(!b)return;const k=b.dataset.favset;
  if(k==="price"){const v=+b.dataset.v;FAV.price.has(v)?FAV.price.delete(v):FAV.price.add(v)}else FAV[k]=!FAV[k];render();favSheet()});
$("view").addEventListener("click",e=>{const t=e.target;let b;
  if(t.closest("[data-favs]")){S.tab="home";S.stack=["me"];S.screen="favs";render();return $("view").scrollTo({top:0})}
  if(t.closest("[data-favfilter]"))return favSheet();
  if(b=t.closest("[data-favcu]")){FAV.cu=FAV.cu===b.dataset.favcu?null:b.dataset.favcu;return render()}
  if(t.closest("[data-favclear]")){FAV.cu=null;FAV.price.clear();FAV.open=FAV.near=false;return render()}});

/* ---- 把收藏按钮放到每个出现餐厅的地方 ---- */
{const _c=cardHTML;cardHTML=function(h,i){const s=_c(h,i);return h.p?s.replace("</article>",favBtn(h.p.n,"oncard")+"</article>"):s}}
{const _cf=CONFIRM;CONFIRM=function(){return _cf().replace('<div class="csheet"><div class="grab"></div>',m=>m+favBtn(S.target.n,"oncorner"))}}
{const _r=result;result=function(t){_r(t);$("sheet").querySelector(".grab").insertAdjacentHTML("afterend",favBtn(t.n,"oncorner"))}}
{const _s=srow;srow=function(p,l,o,i){return `<div class="srwrap">${_s(p,l,o,i)}${favBtn(p.n,"onrow")}</div>`}}
{const _pc=placeCard;placeCard=function(pl){const h=_pc(pl),own=inFoody(pl.name);return own?h.replace('<div class="aplace">',m=>m+favBtn(own.n,"oncorner")):h}}
