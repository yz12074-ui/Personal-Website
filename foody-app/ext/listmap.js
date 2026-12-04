/* v0.28 · 榜单的 List / Map：成对图标、左右滑动切换、Google 真实地图（加载失败保留手绘图） */
const LIST_IC=`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>`;
const listBody=(l,top)=>`${S.view==="map"?listMap(top):`<div>${top.map(entry).join("")}</div>`}<p class="hint" style="margin-top:14px">${l.why}</p>`;
LIST=function(){const l=LD(S.list),top=listTop(l),map=S.view==="map";
  return `<div class="navbar"><button class="ib" data-act="back" aria-label="Back">${ic("back")}</button><h2>${listTitle(l)}</h2><button class="ib" data-act="sharelist" aria-label="Share">${ic("share",22)}</button></div>
   <div class="seg2 slide" role="group" aria-label="View" data-on="${map?"map":"list"}"><span class="knob"></span><button data-lview="list" aria-pressed="${!map}">${LIST_IC}List</button><button data-lview="map" aria-pressed="${map}">${ic("location",15)}Map</button></div>
   <div class="lbody"><div class="lpane">${listBody(l,top)}</div></div>`};

/* List → Map：地图从右向左滑入；Map → List：反向。只动内容区 */
$("view").addEventListener("click",e=>{const b=e.target.closest("[data-lview]");if(!b||S.view===b.dataset.lview)return;
  S.view=b.dataset.lview;const seg=b.parentElement;seg.dataset.on=S.view;
  seg.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));
  const box=document.querySelector(".lbody");box.querySelectorAll(".lpane.leaving").forEach(x=>x.remove());
  const old=box.querySelector(".lpane"),neu=document.createElement("div"),l=LD(S.list),dir=S.view==="map"?1:-1;
  neu.className="lpane";neu.innerHTML=listBody(l,listTop(l));old.classList.add("leaving");box.append(neu);
  $("view").scrollTo({top:0});after();
  if(REDUCED.matches||!neu.animate)return old.remove();
  const o={duration:380,easing:"cubic-bezier(.3,.8,.3,1)"};
  neu.animate([{transform:`translateX(${dir*100}%)`},{transform:"none"}],o);
  old.animate([{transform:"none"},{transform:`translateX(${-dir*100}%)`}],{...o,fill:"forwards"}).finished.then(()=>old.remove(),()=>old.remove())});

async function mountListMap(){const el=document.querySelector("#view .lpane:not(.leaving) .lmap");if(!el||el.dataset.gm)return;el.dataset.gm=1;
  const top=listTop(LD(S.list)).filter(p=>p.lat!=null);let gm;try{gm=await loadGMaps()}catch(e){return}if(!el.isConnected||!top.length)return;
  const me=mapOrigin(),map=makeMap(gm,el,{gestureHandling:"greedy",center:me,zoom:15});
  const b=new gm.LatLngBounds();b.extend(me);top.forEach(p=>b.extend(p));map.fitBounds(b,{top:60,bottom:30,left:30,right:30});
  htmlMark(gm,map,me,`<i class="gme"></i><span class="gmyou">${esc(youLabel())}</span>`,"gk-me");
  top.forEach((p,i)=>htmlMark(gm,map,{lat:p.lat,lng:p.lng},`<button class="mpin" style="--i:${i}" data-place="${esc(p.n)}" aria-label="${i+1}. ${esc(p.n)}"><span>${i+1}</span></button>`,"gk-num"));
  gm.event.addListenerOnce(map,"tilesloaded",()=>el.classList.add("live"))}
{const _a=after;after=function(){_a();if(S.tab==="home"&&S.screen==="list"&&S.view==="map")mountListMap()}}
