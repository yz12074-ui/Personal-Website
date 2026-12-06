/* v0.28 · 选店卡片点开 → 半屏店铺详情（照片、评分、营业、菜、订位/官网/电话/地图），底部直接 Eat here。
   评分和订位信息来自 getPhoto 那一次 Google 搜索（INFO），外地店来自 p.g，不多发请求。
   ponytail: 不显示具体可订时段——Resy/OpenTable/Seated 没有公开的空位接口，只能跳 Google 地图的订位入口。 */
let DT=null;
function detailHTML(p,i){
  const g=p.g||INFO[p.n]||{},open=isOpen(p),r=REST.find(x=>x.n===p.n);
  const menu=[...new Set([...dishesAt(p.n).map(d=>d.n),...(r?r.menu:[])])].slice(0,6);
  const maps=g.uri||`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.n}, ${p.a}${cityOf(p)}`)}`;
  const link=(u,t,cls="")=>`<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`;
  return `<div class="grab"></div>
  <div class="store dt-photos" data-gallery="${esc(p.n)}"></div>
  <div class="dt-head"><h3>${esc(p.n)}</h3>${favBtn(p.n)}</div>
  <p class="dt-meta">${g.rating?`<b>★ ${g.rating}</b> (${g.count}) · `:""}${price(p.price)} · ${esc(KIND[p.kinds[0]]?.name||g.type||"")}</p>
  <p class="dt-meta">${p.walk!=null?`${p.walk} min walk · `:""}${open?'<i class="livedot"></i>Open now':"Closed now"}${todayText(p)?` · ${esc(todayText(p))}`:""}</p>
  <p class="dt-meta">${esc(p.a)}${cityOf(p)}</p>
  ${p.tip?`<p class="dt-tip">${esc(p.tip)}</p>`:""}
  ${menu.length?`<div class="dt-menu">${menu.map(m=>`<span>${esc(m)}</span>`).join("")}</div>`:""}
  <div class="acts2">${g.book?link(maps,"Reserve"):g.web?link(g.web,"Website"):""}${p.ph?`<a href="tel:${esc(p.ph.replace(/[^+\d]/g,""))}">Call</a>`:""}${link(maps,"Google Maps")}</div>
  <button class="pill pri press dt-eat" data-dteat="${i}">Eat here</button>`}
function openDetail(i){const h=S.hand[i];if(!h||!h.p)return;DT=i;$("sheet").innerHTML=detailHTML(h.p,i);$("sheet").scrollTop=0;openSheet();loadPhotos();
  const v=getPhoto(h.p.n);if(v&&v.then)v.then(()=>{if(DT===i&&$("sroot").classList.contains("open")&&S.hand[i]===h){$("sheet").innerHTML=detailHTML(h.p,i);loadPhotos()}})}
/* 点地点卡 = 看详情；划卡、Skip/Keep、收藏照旧 */
{const _sel=selectCard;selectCard=function(card){const i=card?+card.dataset.i:-1,h=S.hand?.[i];
  if(!h||!h.p||card.classList.contains("out"))return _sel(card);openDetail(i)}
 $("sheet").addEventListener("click",e=>{const b=e.target.closest("[data-dteat]");if(!b)return;const card=document.querySelector(`.dcard[data-i="${b.dataset.dteat}"]`);
  closeSheet();DT=null;if(!card)return;card.querySelector(".confirm").click()})}
